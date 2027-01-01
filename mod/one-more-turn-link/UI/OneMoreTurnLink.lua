-- ===========================================================================
-- One More Turn Link
--
-- A read-only helper for the One More Turn overlay (a beginner guide).
-- It prints what the local player can ALREADY SEE to Lua.log:
--   * tiles that player has revealed (never the fog of war)
--   * that player's own units, cities, gold and research
--   * cities of others that player has in sight, or had since the game was loaded
--     (only where they are)
--   * the settings of this game that its own screens show (victories, game modes)
-- It never changes the game and never gives orders. In multiplayer it reads only
-- this player's own view. It stays off in hotseat, where players share a screen.
--
-- Lines look like:  OMT|1|<kind>|<report number>|<text>
--   S start (on/off) or end of this game   B report begins, with the turn   E report ends
--   G game facts       M gold, gold per turn
--   N things waiting for this player: free trade routes, envoys, governors, pantheon, era score
--   U own units        C own cities      F other cities
--   R the game's own recommended settle spots
--   P map tiles        L settler lens colour of tiles
--   T current tech     K known techs     I current civic   J known civics
--   X something could not be read, and why
-- A kind is left out of a report when nothing changed since the last one.
-- ===========================================================================

local TAG = "OMT|1|"
local MAX_LINE = 1100 -- the game may cut very long printed lines
local MIN_GAP = 0.5 -- seconds between two reports
local MAX_SPOTS = 5 -- settle spots to ask for, as many as the game itself shows

local m_sent = {} -- plot index -> text printed for it last time
local m_cities = {} -- plot index -> city of another player, as last seen
local m_lens = {} -- plot index -> lens letter printed for it last time
local m_last = {} -- kind -> text printed for it last time
local m_lines = {} -- lines of the report being written
local m_report = 0 -- report number
local m_turn = -1 -- turn of the last report
local m_dirty = true -- something changed, report soon
local m_wait = MIN_GAP
local m_watching = {} -- events to let go of when the game closes

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

local function out(kind, text)
	m_lines[#m_lines + 1] = TAG .. kind .. "|" .. m_report .. "|" .. text
end

-- Free text must not contain the characters that separate fields.
local function clean(value)
	return (string.gsub(tostring(value), "[|;,=%c]", " "))
end

local function strip(name, prefix)
	if string.sub(name, 1, string.len(prefix)) == prefix then
		return string.sub(name, string.len(prefix) + 1)
	end
	return name
end

local function short(number)
	return tostring(math.floor(number * 10 + 0.5) / 10)
end

-- Writes items joined with ";" over as many lines as needed.
local function list(kind, items)
	local line, size = {}, 0
	for _, item in ipairs(items) do
		if size + string.len(item) + 1 > MAX_LINE and size > 0 then
			out(kind, table.concat(line, ";"))
			line, size = {}, 0
		end
		line[#line + 1] = item
		size = size + string.len(item) + 1
	end
	if size > 0 then
		out(kind, table.concat(line, ";"))
	end
end

-- Like list(), but only when the whole content differs from last time.
local function listIfNew(kind, items)
	local all = table.concat(items, ";")
	if m_last[kind] == all then
		return
	end
	m_last[kind] = all
	if all == "" then
		out(kind, "")
	else
		list(kind, items)
	end
end

-- One part of a report. A part that fails is reported and does not stop the rest.
local function section(name, fn, me)
	local ok, err = pcall(fn, me)
	local text = ok and "" or name .. " " .. string.sub(clean(err), 1, 200)
	if not ok and m_last["X" .. name] ~= text then
		out("X", text)
	end
	m_last["X" .. name] = text
end

-- A value that may be missing in some versions of the game.
local function try(fn, default)
	local ok, value = pcall(fn)
	if ok and value ~= nil then
		return value
	end
	return default
end

-- ---------------------------------------------------------------------------
-- What the player knows
-- ---------------------------------------------------------------------------

local VICTORIES = { "TECHNOLOGY", "CULTURE", "CONQUEST", "RELIGIOUS", "DIPLOMATIC", "SCORE" }
local MODES = { "APOCALYPSE", "BARBARIAN_CLANS", "DRAMATICAGES", "HEROES", "MONOPOLIES", "SECRETSOCIETIES", "TOWERDEFENSE", "TREE_RANDOMIZER" }

local function isSet(key)
	local value = GameConfiguration.GetValue(key)
	return value == true or value == 1
end

local function reportGame(me)
	local config = PlayerConfigurations[me]
	local facts = {}
	local function add(key, fn)
		local value = try(fn, nil)
		if value ~= nil then
			facts[#facts + 1] = key .. "=" .. clean(value)
		end
	end
	add("civ", function() return config:GetCivilizationTypeName() end)
	add("leader", function() return config:GetLeaderTypeName() end)
	add("speed", function() return GameInfo.GameSpeeds[GameConfiguration.GetGameSpeedType()].GameSpeedType end)
	add("diff", function()
		local wanted = config:GetHandicapTypeID()
		for row in GameInfo.Difficulties() do
			if row.Hash == wanted or try(function() return GameConfiguration.MakeHash(row.DifficultyType) end, 0) == wanted then
				return row.DifficultyType
			end
		end
		return nil
	end)
	-- The name of a Settler on screen tells the overlay the game's language.
	add("settler", function() return Locale.Lookup("LOC_UNIT_SETTLER_NAME") end)
	add("rules", function()
		if GameInfo.Districts["DISTRICT_CANAL"] ~= nil then return "gs" end
		if GameInfo.Districts["DISTRICT_GOVERNMENT"] ~= nil then return "rf" end
		return "base"
	end)
	add("size", function()
		local w, h = Map.GetGridSize()
		return w .. " " .. h
	end)
	-- Which way is up-right on this grid: dx, dy and the row's parity.
	add("ne", function()
		local w, h = Map.GetGridSize()
		local x, y = math.floor(w / 2), math.floor(h / 2)
		local plot = Map.GetAdjacentPlot(x, y, DirectionTypes.DIRECTION_NORTHEAST)
		return (plot:GetX() - x) .. " " .. (plot:GetY() - y) .. " " .. (y % 2)
	end)
	add("mp", function() return GameConfiguration.IsAnyMultiplayer() and 1 or 0 end)
	-- Which victories are switched on, as in the game's World Rankings.
	add("vic", function()
		local on = {}
		for _, name in ipairs(VICTORIES) do
			if Game.IsVictoryEnabled("VICTORY_" .. name) then on[#on + 1] = name end
		end
		return #on > 0 and table.concat(on, " ") or "NONE"
	end)
	-- The game counts the turn after the last one. 0 or less means no limit.
	add("last", function() return math.max(0, Game.GetGameEndTurn() - 1) end)
	add("first", function() return GameConfiguration.GetStartTurn() end)
	add("era", function() return strip(GameInfo.Eras[GameConfiguration.GetStartEra()].EraType, "ERA_") end)
	add("calm", function() return isSet("GAME_NO_BARBARIANS") and 1 or 0 end)
	add("modes", function()
		local on = {}
		for _, name in ipairs(MODES) do
			if isSet("GAMEMODE_" .. name) then on[#on + 1] = name end
		end
		return #on > 0 and table.concat(on, " ") or nil
	end)
	listIfNew("G", facts)
end

local function reportMoney(me)
	local treasury = Players[me]:GetTreasury()
	local perTurn = treasury:GetGoldYield() - treasury:GetTotalMaintenance()
	listIfNew("M", { short(treasury:GetGoldBalance()) .. "," .. short(perTurn) })
end

-- Things that wait for this player's click and are easy to miss. Each one is
-- also on the game's own screens (trade overview, city-states, governors, era).
local function reportNeeds(me)
	local player = Players[me]
	local facts = {}
	local function add(key, fn)
		local value = try(fn, nil)
		if value ~= nil then
			facts[#facts + 1] = key .. "=" .. clean(value)
		end
	end
	add("trade", function()
		local trade = player:GetTrade()
		local free = trade:GetOutgoingRouteCapacity() - trade:GetNumOutgoingRoutes()
		return free > 0 and free or nil
	end)
	add("envoy", function()
		local influence = player:GetInfluence()
		local count = influence:GetTokensToGive()
		return influence:CanGiveInfluence() and count > 0 and count or nil
	end)
	add("gov", function()
		local governors = player:GetGovernors()
		return governors:CanAppoint() and "appoint" or governors:CanPromote() and "promote" or nil
	end)
	add("god", function()
		local religion = player:GetReligion()
		return religion:GetPantheon() < 0 and religion:CanCreatePantheon() and 1 or nil
	end)
	-- score, score that avoids a dark age, score for a golden age, turns left (at least)
	add("era", function()
		local eras = Game.GetEras()
		if eras:GetCurrentEra() == eras:GetFinalEra() then
			return nil
		end
		local left = eras:GetNextEraCountdown() + 1
		if left <= 0 then
			left = math.max(eras:GetCurrentEraMinimumEndTurn() - Game.GetCurrentGameTurn(), 10)
		end
		return eras:GetPlayerCurrentScore(me) .. " " .. eras:GetPlayerDarkAgeThreshold(me) .. " " .. eras:GetPlayerGoldenAgeThreshold(me) .. " " .. left
	end)
	listIfNew("N", facts)
end

local function unitRow(unit)
	local row = try(function() return GameInfo.Units[unit:GetUnitType()] end, nil)
	return row or try(function() return GameInfo.Units[unit:GetType()] end, nil)
end

-- type,x,y,moves left,moves per turn,1 if it founds cities,build charges
local function reportUnits(me)
	local items = {}
	for _, unit in Players[me]:GetUnits():Members() do
		local row = unitRow(unit)
		if row ~= nil and unit:GetX() >= 0 and unit:GetY() >= 0 then
			local founds = (row.FoundCity == true or row.FoundCity == 1) and "1" or "0"
			items[#items + 1] = table.concat({
				strip(row.UnitType, "UNIT_"), unit:GetX(), unit:GetY(), short(unit:GetMovesRemaining()), short(unit:GetMaxMoves()), founds,
				try(function() return unit:GetBuildCharges() end, 0),
			}, ",")
		end
	end
	listIfNew("U", items)
end

-- What a city is making and in how many turns it is done.
local function making(city)
	local queue = city:GetBuildQueue()
	local hash = queue:GetCurrentProductionTypeHash()
	if hash == nil or hash == 0 then
		return ""
	end
	for kind, key in pairs({ Units = "UnitType", Buildings = "BuildingType", Districts = "DistrictType", Projects = "ProjectType" }) do
		local row = GameInfo[kind][hash]
		if row ~= nil then
			return row[key] .. "," .. math.floor(try(function() return queue:GetTurnsLeft() end, -1))
		end
	end
	return ""
end

-- name key,name on screen,x,y,population,housing,spare amenities,1 if capital,making,turns left
local function reportCities(me)
	local items = {}
	for _, city in Players[me]:GetCities():Members() do
		local growth = city:GetGrowth()
		local capital = city:IsCapital() and "1" or "0"
		items[#items + 1] = table.concat({
			clean(city:GetName()), clean(Locale.Lookup(city:GetName())), city:GetX(), city:GetY(), city:GetPopulation(),
			short(growth:GetHousing()), short(growth:GetAmenities() - growth:GetAmenitiesNeeded()), capital,
			try(function() return making(city) end, ""),
		}, ",")
	end
	listIfNew("C", items)
end

-- Only where they stand, and only once this player has them in sight. A city
-- founded in the fog is not printed until someone looks at it. x,y,1 if a full civilization
local function reportOtherCities(me)
	local vis = PlayersVisibility[me]
	local now, items = {}, {}
	for id = 0, 62 do
		local player = Players[id]
		if id ~= me and player ~= nil and player:IsAlive() then
			for _, city in player:GetCities():Members() do
				local plot = Map.GetPlot(city:GetX(), city:GetY())
				if plot ~= nil and vis:IsVisible(plot:GetIndex()) then
					now[plot:GetIndex()] = city:GetX() .. "," .. city:GetY() .. "," .. (player:IsMajor() and "1" or "0")
				end
			end
		end
	end
	for index in pairs(m_cities) do
		if vis:IsVisible(index) then
			m_cities[index] = nil -- looked again, so what is there now counts
		end
	end
	for index, text in pairs(now) do
		m_cities[index] = text
	end
	for _, text in pairs(m_cities) do
		items[#items + 1] = text
	end
	table.sort(items)
	listIfNew("F", items)
end

-- The same spots the game marks with a city icon when a Settler is selected.
local function reportRecommended(me)
	local vis = PlayersVisibility[me]
	local items = {}
	for _, spot in pairs(Players[me]:GetGrandStrategicAI():GetSettlementRecommendations(MAX_SPOTS)) do
		local plot = Map.GetPlotByIndex(spot.SettlingLocation)
		if plot ~= nil and vis:IsRevealed(plot:GetIndex()) then
			items[#items + 1] = plot:GetX() .. "," .. plot:GetY()
		end
	end
	table.sort(items)
	listIfNew("R", items)
end

local function reportTechs(me)
	local techs = Players[me]:GetTechs()
	local known = {}
	for row in GameInfo.Technologies() do
		if techs:HasTech(row.Index) then
			known[#known + 1] = strip(row.TechnologyType, "TECH_")
		end
	end
	listIfNew("K", known)
	local now = techs:GetResearchingTech()
	local row = now ~= nil and now >= 0 and GameInfo.Technologies[now] or nil
	listIfNew("T", { row ~= nil and strip(row.TechnologyType, "TECH_") or "" })
end

local function reportCivics(me)
	local culture = Players[me]:GetCulture()
	local known = {}
	for row in GameInfo.Civics() do
		if culture:HasCivic(row.Index) then
			known[#known + 1] = strip(row.CivicType, "CIVIC_")
		end
	end
	listIfNew("J", known)
	local now = culture:GetProgressingCivic()
	local row = now ~= nil and now >= 0 and GameInfo.Civics[now] or nil
	listIfNew("I", { row ~= nil and strip(row.CivicType, "CIVIC_") or "" })
end

-- ---------------------------------------------------------------------------
-- The map
-- ---------------------------------------------------------------------------

-- The resource the game shows this player on a tile. Strategic resources that
-- the player has not discovered yet are not shown, so they are not printed.
local function resourceAt(plot, index, me)
	local ok, id = pcall(function()
		return PlayerVisibilityManager.GetPlayerVisibility(me):GetLayerValue(VisibilityLayerTypes.RESOURCES, index)
	end)
	if not ok then
		id = plot:GetResourceType()
		local row = id ~= nil and id >= 0 and GameInfo.Resources[id] or nil
		if row ~= nil and row.PrereqTech ~= nil then
			local tech = GameInfo.Technologies[row.PrereqTech]
			if tech == nil or not Players[me]:GetTechs():HasTech(tech.Index) then
				return ""
			end
		end
	end
	if id == nil or id < 0 or GameInfo.Resources[id] == nil then
		return ""
	end
	local row = GameInfo.Resources[id]
	return strip(row.ResourceType, "RESOURCE_") .. ":" .. string.sub(strip(row.ResourceClassType or "", "RESOURCECLASS_"), 1, 1)
end

-- x,y,terrain letter,feature,resource:class,flags,food/production/gold,owner,improvement
-- flags: h hill  m mountain  z cannot be entered  w water  k lake  r river  f fresh water  c coast
--        x city  n district  1 river on the east side  2 south-east  3 south-west
-- What people built or own is left out when the tile is not in sight right now.
local function describe(plot, index, me, seen)
	local terrain = GameInfo.Terrains[plot:GetTerrainType()]
	local letter = terrain ~= nil and string.lower(string.sub(strip(terrain.TerrainType, "TERRAIN_"), 1, 1)) or "x"
	local feature = GameInfo.Features[plot:GetFeatureType()]
	local improvement = seen and GameInfo.Improvements[plot:GetImprovementType()] or nil
	local flags = ""
	if plot:IsHills() then flags = flags .. "h" end
	if plot:IsMountain() then flags = flags .. "m" end
	if try(function() return plot:IsImpassable() end, false) then flags = flags .. "z" end
	if plot:IsWater() then flags = flags .. "w" end
	if plot:IsLake() then flags = flags .. "k" end
	if plot:IsRiver() then flags = flags .. "r" end
	if plot:IsFreshWater() then flags = flags .. "f" end
	if plot:IsCoastalLand() then flags = flags .. "c" end
	if seen and plot:IsCity() then flags = flags .. "x" end
	if seen and plot:GetDistrictType() >= 0 then flags = flags .. "n" end
	if plot:IsRiver() then
		if try(function() return plot:IsWOfRiver() end, false) then flags = flags .. "1" end
		if try(function() return plot:IsNWOfRiver() end, false) then flags = flags .. "2" end
		if try(function() return plot:IsNEOfRiver() end, false) then flags = flags .. "3" end
	end
	local owner = seen and plot:GetOwner() or -1
	return table.concat({
		plot:GetX(), plot:GetY(), letter,
		feature ~= nil and strip(feature.FeatureType, "FEATURE_") or "",
		resourceAt(plot, index, me), flags,
		plot:GetYield(0) .. "/" .. plot:GetYield(1) .. "/" .. plot:GetYield(2),
		owner == me and "m" or (owner ~= nil and owner >= 0 and "o" or "-"),
		improvement ~= nil and strip(improvement.ImprovementType, "IMPROVEMENT_") or "",
	}, ",")
end

-- A tile in the fog keeps what was printed when it was last in sight,
-- just like the map on the screen.
local function reportMap(me)
	local vis = PlayersVisibility[me]
	local w, h = Map.GetGridSize()
	local items = {}
	for index = 0, w * h - 1 do
		local seen = vis:IsVisible(index)
		if vis:IsRevealed(index) and (m_sent[index] == nil or seen) then
			local plot = Map.GetPlotByIndex(index)
			if plot ~= nil then
				local text = describe(plot, index, me, seen)
				if m_sent[index] ~= text then
					m_sent[index] = text
					items[#items + 1] = text
				end
			end
		end
	end
	list("P", items)
end

-- The colours the game paints when a Settler is selected.
-- x,y,letter: f fresh water, c coast, n no water, x cannot settle here
local function reportLens(me)
	local vis = PlayersVisibility[me]
	local full, coast, dry, never = Map.GetContinentPlotsWaterAvailability()
	local now, items = {}, {}
	for letter, plots in pairs({ f = full, c = coast, n = dry, x = never }) do
		for _, index in ipairs(plots) do
			if vis:IsRevealed(index) then
				now[index] = letter
			end
		end
	end
	for index, letter in pairs(now) do
		if m_lens[index] ~= letter then
			local plot = Map.GetPlotByIndex(index)
			items[#items + 1] = plot:GetX() .. "," .. plot:GetY() .. "," .. letter
		end
	end
	m_lens = now
	list("L", items)
end

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------

-- Returns false when the game is not ready yet.
local function report()
	local me = try(function() return Game.GetLocalPlayer() end, -1)
	if type(me) ~= "number" or me < 0 or Players[me] == nil then
		return false
	end
	local turn = Game.GetCurrentGameTurn()
	m_report = m_report + 1
	m_lines = {}
	section("game", reportGame, me)
	section("money", reportMoney, me)
	section("needs", reportNeeds, me)
	section("units", reportUnits, me)
	section("cities", reportCities, me)
	section("others", reportOtherCities, me)
	section("recommended", reportRecommended, me)
	section("techs", reportTechs, me)
	section("civics", reportCivics, me)
	section("map", reportMap, me)
	section("lens", reportLens, me)
	if #m_lines > 0 or turn ~= m_turn then
		m_turn = turn
		print(TAG .. "B|" .. m_report .. "|" .. turn)
		for _, line in ipairs(m_lines) do
			print(line)
		end
		print(TAG .. "E|" .. m_report .. "|" .. #m_lines)
	end
	return true
end

local function mark()
	m_dirty = true
end

local function markMine(player)
	if player == Game.GetLocalPlayer() then
		m_dirty = true
	end
end

-- Several things happen at once in a turn, so reports are gathered up a little.
local function onUpdate(seconds)
	m_wait = m_wait + (tonumber(seconds) or 0)
	if m_dirty and m_wait >= MIN_GAP then
		m_wait = 0
		m_dirty = not report()
	end
end

local function watch(names, fn)
	for _, name in ipairs(names) do
		if pcall(function() Events[name].Add(fn) end) then
			m_watching[#m_watching + 1] = { name, fn }
		end
	end
end

local function onShutdown()
	for _, pair in ipairs(m_watching) do
		pcall(function() Events[pair[1]].Remove(pair[2]) end)
	end
	m_watching = {}
	print(TAG .. "S|0|end") -- back to the main menu, or another save is loading
end

local function start()
	-- Players of a hotseat game share one screen and would read each other's map.
	if try(function() return GameConfiguration.IsHotseat() end, false) == true then
		print(TAG .. "S|0|off hotseat")
		return
	end
	print(TAG .. "S|0|on")
	watch({ "LoadGameViewStateDone", "LocalPlayerTurnBegin", "CityAddedToMap", "ImprovementAddedToMap", "InfluenceChanged", "TradeRouteActivityChanged" }, mark)
	watch({ "UnitMoveComplete", "UnitAddedToMap", "UnitRemovedFromMap", "UnitChargesChanged", "CityProductionChanged", "CityMadePurchase", "ResearchChanged", "CivicChanged", "TreasuryChanged" }, markMine)
	watch({ "GovernorPointsChanged", "GovernorAppointed", "GovernorPromoted", "PantheonFounded" }, markMine)
	pcall(function() ContextPtr:SetShutdown(onShutdown) end)
	-- A context added by a mod starts hidden, and a hidden context gets no
	-- update ticks. There is nothing to draw, so showing it changes nothing.
	ContextPtr:SetHide(false)
	ContextPtr:SetUpdate(onUpdate)
end

start()
