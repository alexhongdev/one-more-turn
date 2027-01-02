-- ===========================================================================
-- Fate 6 Link (this folder keeps its first name, One More Turn Link, so that
-- the game still knows the mod and keeps it switched on)
--
-- A read-only helper for the Fate 6 overlay (a beginner guide).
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
--   H enemies in sight right now: barbarians and players at war with this player
--   O this player's government, policy slots and the cards that can be used
--   R the game's own recommended settle spots
--   P map tiles        L settler lens colour of tiles
--   D what each own city has and can build (only things the guide talks about)
--   A tiles where a city can place a district now, with the bonus the game shows there
--   V how far this player is towards each victory, as in World Rankings
--   Y science, culture and faith per turn
--   T current tech     K known techs     I current civic   J known civics
--   W next step towards a tech or civic, as in the game's own trees
--   Z the game was won or lost
--   X something could not be read, and why. Only the name: it can be read again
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
local m_cityDirty = true -- a city or what it can build may have changed
local m_goods = nil -- what the guide talks about, looked up once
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

-- Prints a problem once, and its name alone once it is gone. No problem: err is nil.
local function note(name, err)
	local text = err == nil and "" or name .. " " .. string.sub(clean(err), 1, 200)
	if (m_last["X" .. name] or "") ~= text then
		out("X", text == "" and name or text)
	end
	m_last["X" .. name] = text
end

-- Like pcall, for the first value only, and a failure is noted.
local function ask(name, fn, ...)
	local ok, value = pcall(fn, ...)
	note(name, not ok and tostring(value) or nil)
	if ok then
		return value
	end
	return nil
end

-- One part of a report. A part that fails is reported and does not stop the rest.
local function section(name, fn, me)
	ask(name, fn, me)
end

-- Gathers key=value facts. One that fails is noted as part.key, the rest go on.
local function asker(part, facts)
	return function(key, fn)
		local value = ask(part .. "." .. key, fn)
		if value ~= nil then
			facts[#facts + 1] = key .. "=" .. clean(value)
		end
	end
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
	local add = asker("game", facts)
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
	local add = asker("needs", facts)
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
		local eras = Game.GetEras ~= nil and Game.GetEras() or nil
		if eras == nil then
			return nil -- the base game has no era score
		end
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
	local items, problem = {}, nil
	for _, city in Players[me]:GetCities():Members() do
		local ok, now = pcall(making, city)
		if not ok then
			problem = problem or tostring(now)
			now = ""
		end
		local growth = city:GetGrowth()
		local capital = city:IsCapital() and "1" or "0"
		items[#items + 1] = table.concat({
			clean(city:GetName()), clean(Locale.Lookup(city:GetName())), city:GetX(), city:GetY(), city:GetPopulation(),
			short(growth:GetHousing()), short(growth:GetAmenities() - growth:GetAmenitiesNeeded()), capital,
			now,
		}, ",")
	end
	note("cities.making", problem)
	listIfNew("C", items)
end

local DISTRICTS = { "CAMPUS", "THEATER", "HOLY_SITE", "ENCAMPMENT", "COMMERCIAL_HUB", "HARBOR", "INDUSTRIAL_ZONE", "AQUEDUCT", "SPACEPORT" }
local BUILDINGS = { "MONUMENT", "GRANARY", "WALLS", "LIBRARY", "UNIVERSITY", "RESEARCH_LAB", "AMPHITHEATER", "MUSEUM_ART", "MUSEUM_ARTIFACT", "BROADCAST_CENTER", "SHRINE", "TEMPLE", "BARRACKS", "STABLE", "MARKET", "BANK", "LIGHTHOUSE", "WORKSHOP", "FACTORY", "MAHABODHI_TEMPLE", "POTALA_PALACE", "STATUE_LIBERTY" }
local PROJECTS = { "LAUNCH_EARTH_SATELLITE", "LAUNCH_MOON_LANDING", "LAUNCH_MARS_BASE", "LAUNCH_MARS_REACTOR", "LAUNCH_MARS_HABITATION", "LAUNCH_MARS_HYDROPONICS", "LAUNCH_EXOPLANET_EXPEDITION", "ORBITAL_LASER", "TERRESTRIAL_LASER" }

-- Every row that counts as one of the names, with a civilization's own version
-- of it too (a Seowon is a Campus). Printed as CAMPUS or CAMPUS:SEOWON.
local function goods()
	if m_goods ~= nil then
		return m_goods
	end
	local out_ = { districts = {}, buildings = {}, projects = {} }
	local function gather(into, names, rows, key, prefix, replaces, unique, base)
		local wanted, instead = {}, {}
		for _, name in ipairs(names) do wanted[prefix .. name] = name end
		pcall(function()
			for row in replaces() do instead[row[unique]] = row[base] end
		end)
		for row in rows() do
			local type_ = row[key]
			if wanted[type_] ~= nil then
				into[#into + 1] = { row = row, text = wanted[type_] }
			elseif instead[type_] ~= nil and wanted[instead[type_]] ~= nil then
				into[#into + 1] = { row = row, text = wanted[instead[type_]] .. ":" .. strip(type_, prefix) }
			end
		end
	end
	gather(out_.districts, DISTRICTS, GameInfo.Districts, "DistrictType", "DISTRICT_", GameInfo.DistrictReplaces, "CivUniqueDistrictType", "ReplacesDistrictType")
	gather(out_.buildings, BUILDINGS, GameInfo.Buildings, "BuildingType", "BUILDING_", GameInfo.BuildingReplaces, "CivUniqueBuildingType", "ReplacesBuildingType")
	gather(out_.projects, PROJECTS, GameInfo.Projects, "ProjectType", "PROJECT_", nil)
	m_goods = out_
	return out_
end

-- cityX,cityY,district,x y bonus x y bonus ...
-- The same answers the game's own placement view gives: where it may go, and
-- the number shown on the tile. Own tiles only.
local function spots(me, city, item)
	local found = { city:GetX() .. "," .. city:GetY() .. "," .. item.text .. "," }
	for _, index in ipairs(Map.GetCityPlots():GetPurchasedPlots(city)) do
		local plot = Map.GetPlotByIndex(index)
		if plot ~= nil and not plot:IsCity() and plot:GetDistrictType() < 0 and plot:CanHaveDistrict(item.row.Index, me, city:GetID()) then
			local bonus = 0
			for yield = 0, 5 do
				bonus = bonus + math.max(0, plot:GetAdjacencyYield(me, city:GetID(), item.row.Index, yield))
			end
			found[#found + 1] = plot:GetX() .. " " .. plot:GetY() .. " " .. short(bonus)
		end
	end
	return #found > 1 and found[1] .. table.concat(found, " ", 2) or nil
end

-- x,y,things it has,things it can start now
local function reportDetail(me)
	if not m_cityDirty then
		return
	end
	local all, items, places, problem = goods(), {}, {}, nil
	for _, city in Players[me]:GetCities():Members() do
		local has, can = {}, {}
		local districts, buildings, queue = city:GetDistricts(), city:GetBuildings(), city:GetBuildQueue()
		local function start(item)
			if queue:CanProduce(item.row.Hash, true) and queue:CanProduce(item.row.Hash, false, true) then
				can[#can + 1] = item.text
				return true
			end
		end
		for _, item in ipairs(all.districts) do
			if districts:HasDistrict(item.row.Index, true) then
				has[#has + 1] = item.text
			elseif start(item) then
				local ok, place = pcall(spots, me, city, item)
				if ok then
					places[#places + 1] = place
				else
					problem = problem or tostring(place)
				end
			end
		end
		for _, item in ipairs(all.buildings) do
			if buildings:HasBuilding(item.row.Index) then has[#has + 1] = item.text else start(item) end
		end
		for _, item in ipairs(all.projects) do start(item) end
		items[#items + 1] = city:GetX() .. "," .. city:GetY() .. "," .. table.concat(has, " ") .. "," .. table.concat(can, " ")
	end
	m_cityDirty = false
	note("detail.spots", problem)
	listIfNew("D", items)
	listIfNew("A", places)
end

-- This player's own line of the World Rankings screen.
local function reportProgress(me)
	local player = Players[me]
	local stats = player:GetStats()
	local facts = {}
	local add = asker("progress", facts)
	add("done", function()
		local done = {}
		for _, item in ipairs(goods().projects) do
			local count = stats:GetNumProjectsAdvanced(item.row.Index)
			if count > 0 then done[#done + 1] = item.text .. ":" .. count end
		end
		return #done > 0 and table.concat(done, " ") or nil
	end)
	add("light", function()
		return stats:GetScienceVictoryPoints() .. " " .. stats:GetScienceVictoryPointsTotalNeeded() .. " " .. short(stats:GetScienceVictoryPointsPerTurn())
	end)
	add("dip", function() return stats:GetDiplomaticVictoryPoints() end)
	-- Foreign tourists visiting, and how many are needed to win.
	add("tour", function()
		local need = 1
		for id = 0, 62 do
			local other = Players[id]
			if id ~= me and other ~= nil and other:IsAlive() and other:IsMajor() then
				need = math.max(need, other:GetCulture():GetStaycationers() + 1)
			end
		end
		return player:GetCulture():GetTouristsTo() .. " " .. need
	end)
	add("caps", function()
		local count = 0
		for _, city in player:GetCities():Members() do
			if city:IsOriginalCapital() and city:GetOriginalOwner() ~= me and Players[city:GetOriginalOwner()]:IsMajor() then count = count + 1 end
		end
		return count
	end)
	add("faith", function() return player:GetReligion():GetReligionTypeCreated() > 0 and 1 or 0 end)
	add("follow", function() return stats:GetNumCitiesFollowingReligion() end)
	listIfNew("V", facts)
end

local function reportYields(me)
	local player = Players[me]
	local function rate(key, fn)
		return short(ask("yields." .. key, fn) or 0)
	end
	listIfNew("Y", { rate("sci", function() return player:GetTechs():GetScienceYield() end) .. "," .. rate("cul", function() return player:GetCulture():GetCultureYield() end) .. "," .. rate("fai", function() return player:GetReligion():GetFaithYield() end) })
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

-- x,y,type,b barbarian or w at war,strength,ranged strength,health left
-- Only tiles in sight are looked at, one by one, so a hidden unit is never asked about.
local function reportEnemies(me)
	local vis, items = PlayersVisibility[me], {}
	local diplomacy = Players[me]:GetDiplomacy()
	local w, h = Map.GetGridSize()
	for index = 0, w * h - 1 do
		if vis:IsVisible(index) then
			local plot = Map.GetPlotByIndex(index)
			for _, unit in ipairs(Units.GetUnitsInPlotLayerID(plot:GetX(), plot:GetY(), MapLayers.ANY) or {}) do
				local owner = unit:GetOwner()
				if owner ~= me and vis:IsUnitVisible(unit) then
					local who = Players[owner]:IsBarbarian() and "b" or (diplomacy:IsAtWarWith(owner) and "w" or nil)
					local row = who ~= nil and GameInfo.Units[unit:GetUnitType()] or nil
					if row ~= nil and unit:GetCombat() > 0 then
						items[#items + 1] = table.concat({ plot:GetX(), plot:GetY(), strip(row.UnitType, "UNIT_"), who, unit:GetCombat(), try(function() return unit:GetRangedCombat() end, 0), 100 - try(function() return unit:GetDamage() end, 0) }, ",")
					end
				end
			end
		end
	end
	listIfNew("H", items)
end

local function slotLetter(name)
	return string.sub(strip(name or "", "SLOT_"), 1, 1)
end

-- What the government screen shows. Nothing is changed here.
local function reportPolicies(me)
	local culture, facts = Players[me]:GetCulture(), {}
	local slots, cards, govs = {}, {}, {}
	for i = 0, culture:GetNumPolicySlots() - 1 do
		local row = GameInfo.Policies[culture:GetSlotPolicy(i)]
		slots[#slots + 1] = slotLetter(GameInfo.GovernmentSlots[culture:GetSlotType(i)].GovernmentSlotType) .. ":" .. (row ~= nil and strip(row.PolicyType, "POLICY_") or "")
	end
	for row in GameInfo.Policies() do
		if culture:IsPolicyUnlocked(row.Hash) and not culture:IsPolicyObsolete(row.Hash) then
			cards[#cards + 1] = strip(row.PolicyType, "POLICY_") .. ":" .. slotLetter(row.GovernmentSlotType)
		end
	end
	for row in GameInfo.Governments() do
		if culture:IsGovernmentUnlocked(row.Hash) then govs[#govs + 1] = strip(row.GovernmentType, "GOVERNMENT_") end
	end
	local civic = culture:CivicCompletedThisTurn()
	local now = GameInfo.Governments[culture:GetCurrentGovernment()]
	local wars = 0
	for id = 0, 62 do
		local other = Players[id]
		if id ~= me and other ~= nil and other:IsAlive() and not other:IsBarbarian() and Players[me]:GetDiplomacy():IsAtWarWith(id) then wars = wars + 1 end
	end
	facts[#facts + 1] = "slots=" .. table.concat(slots, " ")
	facts[#facts + 1] = "gov=" .. (now ~= nil and strip(now.GovernmentType, "GOVERNMENT_") or "")
	facts[#facts + 1] = "govs=" .. table.concat(govs, " ")
	facts[#facts + 1] = "free=" .. ((civic or culture:GetNumPolicySlotsOpen() > 0) and not culture:PolicyChangeMade() and 1 or 0)
	facts[#facts + 1] = "newgov=" .. (culture:CanChangeGovernmentAtAll() and not culture:GovernmentChangeMade() and (now == nil or civic) and 1 or 0)
	facts[#facts + 1] = "war=" .. wars
	local part = {}
	for i, card in ipairs(cards) do
		part[#part + 1] = card
		if #part == 30 or i == #cards then
			facts[#facts + 1] = "cards=" .. table.concat(part, " ")
			part = {}
		end
	end
	listIfNew("O", facts)
end

local WAY_TECHS = { "WRITING", "ASTROLOGY", "CURRENCY", "BRONZE_WORKING", "IRON_WORKING", "ENGINEERING", "APPRENTICESHIP", "MACHINERY", "EDUCATION", "GUNPOWDER", "METAL_CASTING", "ASTRONOMY", "INDUSTRIALIZATION", "STEEL", "CHEMISTRY", "RADIO", "ADVANCED_FLIGHT", "ROCKETRY", "SATELLITES", "ROBOTICS", "NANOTECHNOLOGY", "NUCLEAR_FUSION", "SMART_MATERIALS", "OFFWORLD_MISSION", "SEASTEADS" }
local WAY_CIVICS = { "FOREIGN_TRADE", "POLITICAL_PHILOSOPHY", "DRAMA_POETRY", "THEOLOGY", "HUMANISM", "CIVIL_ENGINEERING", "NATURAL_HISTORY", "CONSERVATION", "COLD_WAR", "GLOBAL_WARMING_MITIGATION" }

-- Target and the first thing to pick on the way there. The game shuffles some
-- trees, so the way is never guessed, and what its trees still hide is left out.
local function reportWays(me)
	local items = {}
	local function ways(mark_, names, rows, prefix, key, shown, has, path, ready)
		for _, name in ipairs(names) do
			local goal = rows[prefix .. name]
			if goal ~= nil and not has(goal.Index) and shown(goal.Index) then
				for _, step in ipairs(path(goal.Hash) or {}) do
					local row = rows[step]
					if row ~= nil and not has(row.Index) and shown(row.Index) and ready(row.Index) then
						items[#items + 1] = mark_ .. "," .. name .. "," .. strip(row[key], prefix)
						break
					end
				end
			end
		end
	end
	local techs, culture = Players[me]:GetTechs(), Players[me]:GetCulture()
	ask("ways.T", function()
		ways("T", WAY_TECHS, GameInfo.Technologies, "TECH_", "TechnologyType",
			function(i) return techs.IsTechRevealed == nil or techs:IsTechRevealed(i) end, function(i) return techs:HasTech(i) end,
			function(hash) return techs:GetResearchPath(hash) end, function(i) return techs:CanResearch(i) end)
	end)
	ask("ways.C", function()
		ways("C", WAY_CIVICS, GameInfo.Civics, "CIVIC_", "CivicType",
			function(i) return culture.IsCivicRevealed == nil or culture:IsCivicRevealed(i) end, function(i) return culture:HasCivic(i) end,
			function(hash) return culture:GetCivicPath(hash) end, function(i) return culture:CanProgress(i) end)
	end)
	listIfNew("W", items)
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
	section("detail", reportDetail, me)
	section("progress", reportProgress, me)
	section("yields", reportYields, me)
	section("others", reportOtherCities, me)
	section("recommended", reportRecommended, me)
	section("techs", reportTechs, me)
	section("civics", reportCivics, me)
	section("ways", reportWays, me)
	section("enemies", reportEnemies, me)
	section("policies", reportPolicies, me)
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

local function markCities()
	m_dirty = true
	m_cityDirty = true
end

-- The end of the game is printed at once, because the game may stop ticking.
local function over(text)
	m_report = m_report + 1
	print(TAG .. "B|" .. m_report .. "|" .. Game.GetCurrentGameTurn())
	print(TAG .. "Z|" .. m_report .. "|" .. text)
	print(TAG .. "E|" .. m_report .. "|1")
end

local function onTeamVictory(team, victory)
	pcall(function()
		local won = team == Players[Game.GetLocalPlayer()]:GetTeam()
		local row = GameInfo.Victories[victory]
		over((won and "win" or "lose") .. "," .. (row ~= nil and strip(row.VictoryType, "VICTORY_") or ""))
	end)
end

local function onPlayerDefeat(player)
	pcall(function()
		if player == Game.GetLocalPlayer() then over("lose,DEFEAT") end
	end)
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
	watch({ "LoadGameViewStateDone", "LocalPlayerTurnBegin", "CityAddedToMap", "ImprovementAddedToMap", "InfluenceChanged", "TradeRouteActivityChanged", "UnitVisibilityChanged", "DiplomacyDeclareWar", "DiplomacyMakePeace", "CivicCompleted", "GovernmentChanged", "GovernmentPolicyChanged", "GovernmentPolicyObsoleted" }, mark)
	watch({ "LocalPlayerTurnBegin", "CityAddedToMap", "CityProductionChanged", "CityProductionCompleted", "ResearchCompleted", "CivicCompleted", "DistrictAddedToMap", "DistrictBuildProgressChanged", "BuildingAddedToMap", "CityTileOwnershipChanged", "ImprovementAddedToMap", "FeatureRemovedFromMap" }, markCities)
	watch({ "TeamVictory" }, onTeamVictory)
	watch({ "PlayerDefeat" }, onPlayerDefeat)
	watch({ "UnitMoveComplete", "UnitAddedToMap", "UnitRemovedFromMap", "UnitChargesChanged", "CityProductionChanged", "CityMadePurchase", "ResearchChanged", "CivicChanged", "TreasuryChanged" }, markMine)
	watch({ "GovernorPointsChanged", "GovernorAppointed", "GovernorPromoted", "PantheonFounded" }, markMine)
	pcall(function() ContextPtr:SetShutdown(onShutdown) end)
	-- A context added by a mod starts hidden, and a hidden context gets no
	-- update ticks. There is nothing to draw, so showing it changes nothing.
	ContextPtr:SetHide(false)
	ContextPtr:SetUpdate(onUpdate)
end

start()
