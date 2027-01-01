-- A pretend Civilization VI: only what the link mod uses, with the same names as the real game.
-- WORLD comes from fake-game.js. Looking at a tile the player has not revealed is written down in CHEATS.
LINES, CHEATS = {}, {}
function print(text) LINES[#LINES + 1] = tostring(text) end

local function info(key, rows)
	local byKey = {}
	for i, row in ipairs(rows) do
		row.Index = i - 1
		row.Hash = 1000000 + i
		byKey[row[key]] = row
	end
	return setmetatable({}, {
		__index = function(_, k)
			if type(k) == "string" then return byKey[k] end
			for _, row in ipairs(rows) do
				if row.Index == k or row.Hash == k then return row end
			end
			return nil
		end,
		__call = function()
			local i = 0
			return function() i = i + 1 return rows[i] end
		end,
	})
end
local function named(key, names)
	local rows = {}
	for i, name in ipairs(names) do rows[i] = { [key] = name } end
	return info(key, rows)
end

GameInfo = {
	Terrains = named("TerrainType", WORLD.names.terrains),
	Features = named("FeatureType", WORLD.names.features),
	Improvements = named("ImprovementType", WORLD.names.improvements),
	Resources = info("ResourceType", WORLD.names.resources),
	Units = info("UnitType", WORLD.names.units),
	Buildings = named("BuildingType", { "BUILDING_MONUMENT", "BUILDING_LIBRARY", "BUILDING_PALACE", "BUILDING_MADRASA", "BUILDING_UNIVERSITY", "BUILDING_WALLS" }),
	Districts = named("DistrictType", { "DISTRICT_CITY_CENTER", "DISTRICT_CAMPUS", "DISTRICT_GOVERNMENT", "DISTRICT_CANAL", "DISTRICT_SEOWON", "DISTRICT_SPACEPORT" }),
	Projects = named("ProjectType", { "PROJECT_TEST", "PROJECT_LAUNCH_EARTH_SATELLITE", "PROJECT_ORBITAL_LASER" }),
	DistrictReplaces = info("CivUniqueDistrictType", { { CivUniqueDistrictType = "DISTRICT_SEOWON", ReplacesDistrictType = "DISTRICT_CAMPUS" } }),
	BuildingReplaces = info("CivUniqueBuildingType", { { CivUniqueBuildingType = "BUILDING_MADRASA", ReplacesBuildingType = "BUILDING_UNIVERSITY" } }),
	Policies = info("PolicyType", WORLD.names.policies),
	GovernmentSlots = named("GovernmentSlotType", { "SLOT_MILITARY", "SLOT_ECONOMIC", "SLOT_DIPLOMATIC", "SLOT_GREAT_PERSON", "SLOT_WILDCARD" }),
	Governments = named("GovernmentType", { "GOVERNMENT_CHIEFDOM", "GOVERNMENT_OLIGARCHY", "GOVERNMENT_CLASSICAL_REPUBLIC", "GOVERNMENT_MONARCHY" }),
	Victories = named("VictoryType", { "VICTORY_TECHNOLOGY", "VICTORY_CULTURE", "VICTORY_CONQUEST" }),
	Technologies = named("TechnologyType", WORLD.names.techs),
	Civics = named("CivicType", { "CIVIC_CODE_OF_LAWS", "CIVIC_CRAFTSMANSHIP", "CIVIC_FOREIGN_TRADE", "CIVIC_COLD_WAR" }),
	GameSpeeds = named("GameSpeedType", { "GAMESPEED_MARATHON", "GAMESPEED_STANDARD", "GAMESPEED_ONLINE" }),
	Eras = named("EraType", { "ERA_ANCIENT", "ERA_CLASSICAL", "ERA_MEDIEVAL", "ERA_RENAISSANCE" }),
	Difficulties = named("DifficultyType", { "DIFFICULTY_SETTLER", "DIFFICULTY_CHIEFTAIN", "DIFFICULTY_PRINCE" }),
}
for name in pairs({ UnitType = 1 }) do
	for i, row in ipairs(WORLD.names.units) do row.Hash = 2000000 + i end
end
-- Hashes must not repeat between tables: a build queue takes any of them.
local base = 3000000
for _, name in ipairs({ "Buildings", "Districts", "Projects" }) do
	for row in GameInfo[name]() do base = base + 1 row.Hash = base end
end
local function within(list, name) for _, n in ipairs(list or {}) do if n == name then return true end end return false end
local function indexOf(tableName, name)
	local row = GameInfo[tableName][name]
	return row and row.Index or -1
end

VisibilityLayerTypes = { RESOURCES = 1 }
DirectionTypes = { DIRECTION_NORTHEAST = 0 }

-- Tiles -------------------------------------------------------------------
local plots = {}
local function tile(index) return WORLD.tiles[index + 1] end
local function guarded(index, fn)
	return function()
		if not tile(index).revealed then CHEATS[#CHEATS + 1] = "tile " .. index end
		return fn(tile(index))
	end
end
-- What people built or own may only be read while the tile is in sight.
local function insight(index, fn)
	return function()
		if not tile(index).visible then CHEATS[#CHEATS + 1] = "fog " .. index end
		return fn(tile(index))
	end
end
local function plotAt(index)
	if index == nil or index < 0 or index >= WORLD.w * WORLD.h then return nil end
	if plots[index] == nil then
		local get = function(fn) return guarded(index, fn) end
		local look = function(fn) return insight(index, fn) end
		plots[index] = {
			GetIndex = function() return index end,
			GetX = function() return index % WORLD.w end,
			GetY = function() return math.floor(index / WORLD.w) end,
			GetTerrainType = get(function(t) return indexOf("Terrains", t.terrain) end),
			GetFeatureType = get(function(t) return indexOf("Features", t.feature) end),
			GetImprovementType = look(function(t) return indexOf("Improvements", t.improvement) end),
			GetDistrictType = look(function(t) return t.district and 0 or -1 end),
			GetResourceType = get(function(t) CHEATS[#CHEATS + 1] = "raw resource" return indexOf("Resources", t.resource) end),
			IsHills = get(function(t) return t.hills == true end),
			IsMountain = get(function(t) return t.mountain == true end),
			IsImpassable = get(function(t) return t.mountain == true end),
			IsWater = get(function(t) return t.water == true end),
			IsLake = get(function(t) return t.lake == true end),
			IsRiver = get(function(t) return t.river ~= nil end),
			IsFreshWater = get(function(t) return t.fresh == true end),
			IsCoastalLand = get(function(t) return t.coastal == true end),
			IsCity = look(function(t) return t.city == true end),
			IsWOfRiver = get(function(t) return t.river ~= nil and string.find(t.river, "1") ~= nil end),
			IsNWOfRiver = get(function(t) return t.river ~= nil and string.find(t.river, "2") ~= nil end),
			IsNEOfRiver = get(function(t) return t.river ~= nil and string.find(t.river, "3") ~= nil end),
			GetOwner = look(function(t) return t.owner or -1 end),
		}
		-- Where a district may go and the bonus there: WORLD.players[1].cities[id].spots
		local function spot(city, district)
			for _, s in ipairs(((WORLD.players[1].cities[city] or {}).spots or {})[GameInfo.Districts[district].DistrictType] or {}) do
				if s[1] == index % WORLD.w and s[2] == math.floor(index / WORLD.w) then return s[3] end
			end
		end
		plots[index].CanHaveDistrict = function(_, district, owner, city) if owner ~= 0 then CHEATS[#CHEATS + 1] = "district of " .. owner end return spot(city, district) ~= nil end
		plots[index].GetAdjacencyYield = function(_, owner, city, district, kind) if owner ~= 0 then CHEATS[#CHEATS + 1] = "bonus of " .. owner end return kind == 3 and spot(city, district) or 0 end
		plots[index].GetYield = function(_, kind)
			if not tile(index).revealed then CHEATS[#CHEATS + 1] = "yield " .. index end
			return tile(index).yields[kind + 1]
		end
	end
	return plots[index]
end
Map = {
	GetGridSize = function() return WORLD.w, WORLD.h end,
	GetPlotByIndex = plotAt,
	GetPlot = function(x, y) return plotAt(y * WORLD.w + x) end,
	GetAdjacentPlot = function(x, y)
		local up = WORLD.north
		return plotAt((y + up) * WORLD.w + x + (y % 2 == WORLD.odd and 1 or 0))
	end,
	GetCityPlots = function() return { GetPurchasedPlots = function(_, city)
		local out = {}
		for index = 0, WORLD.w * WORLD.h - 1 do
			if tile(index).owner == 0 and math.abs(index % WORLD.w - city:GetX()) < 5 then out[#out + 1] = index end
		end
		return out
	end } end,
	GetContinentPlotsWaterAvailability = function() return WORLD.lens.f, WORLD.lens.c, WORLD.lens.n, WORLD.lens.x end,
}

-- Players -----------------------------------------------------------------
local function members(list)
	return { Members = function()
		local i = 0
		return function() i = i + 1 if list[i] ~= nil then return i, list[i] end end
	end }
end
local function unitOf(u)
	return {
		GetUnitType = function() return GameInfo.Units["UNIT_" .. u.type].Index end,
		GetX = function() return u.x end, GetY = function() return u.y end,
		GetMovesRemaining = function() return u.left end, GetMaxMoves = function() return u.max end,
		GetBuildCharges = function() return u.charges or 0 end,
	}
end
local function cityOf(c, mine, id)
	local city = { GetX = function() return c.x end, GetY = function() return c.y end }
	if not mine then
		return setmetatable(city, { __index = function(_, k) CHEATS[#CHEATS + 1] = "other city " .. k return function() return 0 end end })
	end
	city.GetID = function() return id end
	city.GetName = function() return c.key end
	city.GetPopulation = function() return c.pop end
	city.IsCapital = function() return c.capital == true end
	city.GetGrowth = function() return { GetHousing = function() return c.housing end, GetAmenities = function() return c.amenity end, GetAmenitiesNeeded = function() return 0 end } end
	city.GetBuildQueue = function() return {
		GetCurrentProductionTypeHash = function() return c.making and GameInfo.Units[c.making].Hash or 0 end,
		GetTurnsLeft = function() return c.turns or -1 end,
		-- Like the real one: the first answer is "may it be listed", the second "can it start right now".
		CanProduce = function(_, hash, listed, now)
			for _, kind in ipairs({ { "Buildings", "BuildingType" }, { "Districts", "DistrictType" }, { "Projects", "ProjectType" } }) do
				local row = GameInfo[kind[1]][hash]
				if row ~= nil and row.Hash == hash then return within(c.can, row[kind[2]]) or (not now and within(c.later, row[kind[2]])) end
			end
			return false
		end,
	} end
	city.GetDistricts = function() return { HasDistrict = function(_, i) return within(c.has, GameInfo.Districts[i].DistrictType) end } end
	city.GetBuildings = function() return { HasBuilding = function(_, i) return within(c.has, GameInfo.Buildings[i].BuildingType) end } end
	city.IsOriginalCapital = function() return c.capital == true or c.taken ~= nil end
	city.GetOriginalOwner = function() return c.taken or 0 end
	return city
end
local function playerOf(data, mine)
	local units, cities = {}, {}
	for i, u in ipairs(data.units or {}) do units[i] = unitOf(u) end
	for i, c in ipairs(data.cities or {}) do cities[i] = cityOf(c, mine, i) end
	local player = {
		IsAlive = function() return true end,
		IsMajor = function() return data.major ~= false end,
		GetCities = function() return members(cities) end,
	}
	if not mine then
		player.IsBarbarian = function() return data.barbarian == true end
		-- World Rankings shows everyone's domestic tourists. Nothing else of theirs may be read.
		player.GetCulture = function() return setmetatable({ GetStaycationers = function() return data.home or 0 end }, { __index = function(_, k) CHEATS[#CHEATS + 1] = "other culture " .. k end }) end
		return setmetatable(player, { __index = function(_, k) CHEATS[#CHEATS + 1] = "other player " .. k end })
	end
	player.GetUnits = function() return members(units) end
	local need = data.needs or {}
	player.GetTrade = function() return { GetOutgoingRouteCapacity = function() return (need.routes or { 0, 0 })[1] end, GetNumOutgoingRoutes = function() return (need.routes or { 0, 0 })[2] end } end
	player.GetInfluence = function() return { GetTokensToGive = function() return need.envoys or 0 end, CanGiveInfluence = function() return need.nobody ~= true end } end
	player.GetGovernors = function() return { CanAppoint = function() return need.governor == "appoint" end, CanPromote = function() return need.governor ~= nil end } end
	player.GetReligion = function() return { GetPantheon = function() return need.pantheon or -1 end, CanCreatePantheon = function() return need.faith == true end, GetReligionTypeCreated = function() return data.religion or -1 end, GetFaithYield = function() return (data.yields or { 0, 0, 0 })[3] end } end
	player.GetTreasury = function() return { GetGoldBalance = function() return data.gold end, GetGoldYield = function() return data.goldPer end, GetTotalMaintenance = function() return 0 end } end
	player.GetGrandStrategicAI = function() return { GetSettlementRecommendations = function(_, count)
		if type(count) ~= "number" then error("how many recommendations?") end -- the real game's own screen always says how many
		local out = {}
		for i, index in ipairs(WORLD.recommended) do if i <= count then out[i] = { SettlingLocation = index } end end
		return out
	end } end
	local function knows(list, name) for _, n in ipairs(list) do if n == name then return true end end return false end
	local function path(rows, key, hash)
		local out = {}
		for i, name in ipairs((data.paths or {})[GameInfo[rows][hash][key]] or {}) do out[i] = GameInfo[rows][name].Index end
		return out
	end
	player.GetTechs = function() return {
		HasTech = function(_, i) return knows(data.techs, GameInfo.Technologies[i].TechnologyType) end,
		IsTechRevealed = function(_, i) return not knows(data.unseen or {}, GameInfo.Technologies[i].TechnologyType) end,
		CanResearch = function(_, i) return not knows(data.blocked or {}, GameInfo.Technologies[i].TechnologyType) end,
		GetResearchPath = function(_, hash) return path("Technologies", "TechnologyType", hash) end,
		GetScienceYield = function() return (data.yields or { 0, 0, 0 })[1] end,
		GetResearchingTech = function() return data.tech and indexOf("Technologies", data.tech) or -1 end,
	} end
	player.GetCulture = function() return {
		HasCivic = function(_, i) return knows(data.civics, GameInfo.Civics[i].CivicType) end,
		IsCivicRevealed = function(_, i) return not knows(data.unseen or {}, GameInfo.Civics[i].CivicType) end,
		CanProgress = function(_, i) return not knows(data.blocked or {}, GameInfo.Civics[i].CivicType) end,
		GetCivicPath = function(_, hash) return path("Civics", "CivicType", hash) end,
		GetNumPolicySlots = function() return #(data.policy or { slots = {} }).slots end,
		GetSlotType = function(_, i) return indexOf("GovernmentSlots", data.policy.slots[i + 1][1]) end,
		GetSlotPolicy = function(_, i) return data.policy.slots[i + 1][2] and indexOf("Policies", data.policy.slots[i + 1][2]) or -1 end,
		GetNumPolicySlotsOpen = function() local n = 0 for _, s in ipairs((data.policy or { slots = {} }).slots) do if not s[2] then n = n + 1 end end return n end,
		IsPolicyUnlocked = function(_, hash) return knows((data.policy or {}).cards or {}, GameInfo.Policies[hash].PolicyType) end,
		IsPolicyObsolete = function(_, hash) return knows((data.policy or {}).old or {}, GameInfo.Policies[hash].PolicyType) end,
		IsGovernmentUnlocked = function(_, hash) return knows((data.policy or {}).govs or {}, GameInfo.Governments[hash].GovernmentType) end,
		GetCurrentGovernment = function() return (data.policy or {}).gov and indexOf("Governments", data.policy.gov) or -1 end,
		CivicCompletedThisTurn = function() return (data.policy or {}).civic == true end,
		PolicyChangeMade = function() return (data.policy or {}).changed == true end, GovernmentChangeMade = function() return false end,
		CanChangeGovernmentAtAll = function() return data.policy ~= nil end,
		GetCultureYield = function() return (data.yields or { 0, 0, 0 })[2] end,
		GetTouristsTo = function() return data.tourists or 0 end,
		GetProgressingCivic = function() return data.noCivic and -1 or 1 end,
	} end
	player.GetTeam = function() return 0 end
	player.IsBarbarian = function() return false end
	player.GetDiplomacy = function() return { IsAtWarWith = function(_, id) return WORLD.players[id + 1].war == true end } end
	local stat = data.stats or {}
	player.GetStats = function() return {
		GetNumProjectsAdvanced = function(_, i) return (stat.done or {})[GameInfo.Projects[i].ProjectType] or 0 end,
		GetScienceVictoryPoints = function() return stat.light or 0 end, GetScienceVictoryPointsTotalNeeded = function() return 50 end, GetScienceVictoryPointsPerTurn = function() return stat.per or 0 end,
		GetDiplomaticVictoryPoints = function() return stat.dip or 0 end, GetNumCitiesFollowingReligion = function() return stat.follow or 0 end,
	} end
	return player
end
Players = setmetatable({}, { __index = function(_, id)
	local data = WORLD.players[id + 1]
	return data and playerOf(data, id == 0) or nil
end })
MapLayers = { ANY = 1 }
Units = { GetUnitsInPlotLayerID = function(x, y)
	if not tile(y * WORLD.w + x).visible then CHEATS[#CHEATS + 1] = "units in fog" end
	local out = {}
	for _, f in ipairs(WORLD.foes or {}) do
		if f.x == x and f.y == y then
			local function seen(value) return function() if f.hidden then CHEATS[#CHEATS + 1] = "hidden unit" end return value end end
			out[#out + 1] = { hidden = f.hidden, GetOwner = function() return f.owner end, GetUnitType = seen(GameInfo.Units["UNIT_" .. f.type].Index), GetCombat = seen(f.power or 20), GetRangedCombat = seen(f.ranged or 0), GetDamage = seen(f.hurt or 0) }
		end
	end
	return out
end }
PlayersVisibility = { [0] = {
	IsUnitVisible = function(_, unit) return not unit.hidden end,
	IsRevealed = function(_, index) return tile(index).revealed == true end,
	IsVisible = function(_, index) return tile(index).visible == true end,
} }
PlayerVisibilityManager = { GetPlayerVisibility = function(id)
	return { GetLayerValue = function(_, _, index)
		local t = tile(index)
		if id ~= 0 or not t.revealed then CHEATS[#CHEATS + 1] = "resource " .. index end
		return (t.resource and not t.hidden) and indexOf("Resources", t.resource) or -1
	end }
end }
PlayerConfigurations = { [0] = {
	GetCivilizationTypeName = function() return "CIVILIZATION_" .. WORLD.civ end,
	GetLeaderTypeName = function() return "LEADER_TEST" end,
	GetHandicapTypeID = function() return GameInfo.Difficulties["DIFFICULTY_" .. WORLD.diff].Hash end,
} }

-- The game itself ---------------------------------------------------------
Game = { GetLocalPlayer = function() return 0 end, GetCurrentGameTurn = function() return WORLD.turn end,
	GetGameEndTurn = function() return WORLD.last + 1 end,
	GetEras = function()
		local era = (WORLD.players[1].needs or {}).era
		if era == nil then return nil end -- the base game has no era score
		local function mine(value) return function(_, id) if id ~= 0 then CHEATS[#CHEATS + 1] = "era of " .. tostring(id) end return value end end
		return {
			GetCurrentEra = function() return era.final and 8 or 0 end, GetFinalEra = function() return 8 end,
			GetNextEraCountdown = function() return era.countdown or -1 end, GetCurrentEraMinimumEndTurn = function() return era.min or 0 end,
			GetPlayerCurrentScore = mine(era.score), GetPlayerDarkAgeThreshold = mine(era.dark), GetPlayerGoldenAgeThreshold = mine(era.golden),
		}
	end,
	IsVictoryEnabled = function(name) for _, v in ipairs(WORLD.victories) do if "VICTORY_" .. v == name then return true end end return false end,
}
GameConfiguration = {
	GetGameSpeedType = function() return indexOf("GameSpeeds", "GAMESPEED_" .. WORLD.speed) end,
	MakeHash = function(text) return GameInfo.Difficulties[text].Hash end,
	IsAnyMultiplayer = function() return WORLD.multiplayer == true or WORLD.hotseat == true end,
	IsHotseat = function() return WORLD.hotseat == true end,
	GetValue = function(key) return WORLD.settings[key] end,
	GetStartEra = function() return GameInfo.Eras["ERA_" .. WORLD.era].Hash end,
	GetStartTurn = function() return WORLD.first end,
}
Locale = { Lookup = function(key)
	if key == "LOC_UNIT_SETTLER_NAME" then return WORLD.settlerName end
	for _, c in ipairs(WORLD.players[1].cities or {}) do if c.key == key then return c.name end end
	return key
end }
local handlers = {}
Events = setmetatable({}, { __index = function(_, name)
	handlers[name] = handlers[name] or {}
	return { Add = function(fn) table.insert(handlers[name], fn) end, Remove = function(fn) for i, f in ipairs(handlers[name]) do if f == fn then table.remove(handlers[name], i) end end end }
end })
function fire(name, ...) for _, fn in ipairs(handlers[name] or {}) do fn(...) end end
local tick, closing
SHOWN = false
ContextPtr = {
	SetHide = function(_, hide) SHOWN = not hide end,
	SetUpdate = function(_, fn) tick = fn end,
	SetShutdown = function(_, fn) closing = fn end,
}
function update(seconds) if SHOWN and tick then tick(seconds) end end
function shutdown() if closing then closing() end end
function listening() local n = 0 for _, list in pairs(handlers) do n = n + #list end return n end
