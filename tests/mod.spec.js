// 게임 안 연결 모드 검사. 제일 중요한 약속: 내가 밝힌 땅만 읽고, 게임은 아무것도 안 바꿔요.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { world, play, MOD } = require('./fake-game.js');
const { reader, watchLink } = require('../overlay/link-reader.js');
const mod = require('../overlay/mod-folder.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'omt-'));
const rows = Array(12).fill('g'.repeat(20));
const start = { rows, see: [[9, 5, 2]], me: { units: [{ type: 'SETTLER', x: 9, y: 5, left: 2, max: 2 }] } };

test('안 밝힌 땅과 남의 정보는 묻지도 적지도 않는다', async () => {
  const w = world({ ...start, tiles: { '15,5': { resource: 'RESOURCE_WINE' }, '9,6': { resource: 'RESOURCE_IRON', hidden: true } }, others: [{ major: true, cities: [{ x: 16, y: 5 }] }, { major: false, cities: [{ x: 10, y: 6 }] }], recommended: [[9, 5], [15, 6]] });
  const g = await play(w), lines = await g.lines(), r = reader(); lines.forEach(l => r.line(l));
  expect(await g.cheats()).toBe('');
  expect(lines.join('\n')).not.toMatch(/WINE|IRON|15,|16,/); // 안개 속 와인, 아직 못 찾은 철, 안개 속 도시와 추천 자리
  expect(Object.keys(r.state.plots)).toHaveLength(19); expect(r.state.others).toEqual([[10, 6, 0]]); expect(r.state.rec).toEqual([[9, 5]]); expect(r.state.errors).toEqual([]);
  // 걸어가서 밝히면 그때부터 보여요
  await g.change(world({ ...start, see: [[9, 5, 2], [14, 5, 2]], tiles: { '15,5': { resource: 'RESOURCE_WINE' } }, others: [{ major: true, cities: [{ x: 16, y: 5 }] }] }), 'fire("UnitMoveComplete", 0, 1, 14, 5)');
  for (const l of await g.lines()) r.line(l);
  expect(r.state.plots['15,5']).toMatchObject({ r: 'WINE', c: 'L' }); expect(r.state.others).toEqual([[16, 5, 1]]); expect(await g.cheats()).toBe('');
});
test('게임을 바꾸는 명령이 하나도 없다', () => {
  const code = MOD.replace(/--.*$/gm, '');
  expect(code).not.toMatch(/RequestOperation|RequestCommand|RequestPlayerOperation|UI\.|LuaEvents|ExposedMembers|SetProperty|UnitManager|CityManager|\bNetwork\b|include\(|:Set(?!Hide|Update|Shutdown)/);
});
test('바뀐 게 없으면 안 적고, 바뀐 것만 적는다', async () => {
  const g = await play(world(start)); await g.lines();
  await g.wait(); expect(await g.lines()).toEqual([]);
  await g.change(world(start)); expect(await g.lines()).toEqual([]);
  await g.change(world({ ...start, turn: 2 })); expect((await g.lines()).map(l => l.split('|')[2])).toEqual(['B', 'E']);
  await g.change(world({ ...start, turn: 2, me: { ...start.me, gold: 30 } }), 'fire("TreasuryChanged", 0)'); expect((await g.lines()).map(l => l.split('|')[2])).toEqual(['B', 'M', 'E']);
  await g.change(world({ ...start, turn: 2, me: { ...start.me, gold: 50 } }), 'fire("TreasuryChanged", 3)'); expect(await g.lines()).toEqual([]); // 남의 돈 소식에는 안 움직여요
});
test('멀티플레이에서도 내 화면에 보이는 것만 읽는다', async () => {
  const g = await play(world({ ...start, multiplayer: true, others: [{ major: true, cities: [{ x: 16, y: 5 }] }] })), r = reader(); for (const l of await g.lines()) r.line(l);
  expect(r.state).toMatchObject({ on: true, mp: true, others: [], errors: [] }); expect(r.state.units).toHaveLength(1); expect(await g.cheats()).toBe('');
});
test('안개 속에 새로 생긴 도시는, 가서 볼 때까지 모른다', async () => {
  const city = [{ major: true, cities: [{ x: 14, y: 5 }] }], r = reader(), fog = [[14, 5, 2]], own = { '14,5': { owner: 1, improvement: 'IMPROVEMENT_PLANTATION', district: true, city: true } };
  const g = await play(world({ ...start, fog, others: city, tiles: own })), read = async () => { for (const l of await g.lines()) r.line(l); return r.state; };
  expect(await read()).toMatchObject({ others: [], errors: [] }); expect(r.state.plots['14,5']).toMatchObject({ o: '', i: '', fl: '' }); expect(await g.cheats()).toBe('');
  // 정찰병이 가서 보면 알게 되고, 떠난 뒤에도 기억해요
  await g.change(world({ ...start, see: [...start.see, [14, 5, 1]], fog, others: city, tiles: own })); expect((await read()).others).toEqual([[14, 5, 1]]); expect(r.state.plots['14,5']).toMatchObject({ o: 'o', i: 'PLANTATION' });
  await g.change(world({ ...start, fog, others: [], tiles: {} })); expect((await read()).others).toEqual([[14, 5, 1]]);
  // 다시 가서 없어진 걸 봐야 지워요
  await g.change(world({ ...start, see: [...start.see, [14, 5, 1]], fog, others: [], tiles: {} })); expect((await read()).others).toEqual([]); expect(r.state.plots['14,5'].o).toBe(''); expect(await g.cheats()).toBe('');
});
test('이번 판의 설정을 읽는다', async () => {
  const read = async o => { const g = await play(world({ ...start, ...o })), r = reader(); for (const l of await g.lines()) r.line(l); return r.state; };
  expect(await read({})).toMatchObject({ mp: false, last: 500, first: 1, era: 'ANCIENT', calm: false, modes: [], vic: ['TECHNOLOGY', 'CULTURE', 'CONQUEST', 'RELIGIOUS', 'DIPLOMATIC', 'SCORE'] });
  expect(await read({ victories: ['CULTURE'], last: 0, first: 50, turn: 50, era: 'MEDIEVAL', settings: { GAME_NO_BARBARIANS: true, GAMEMODE_HEROES: true, GAMEMODE_APOCALYPSE: false, GAMEMODE_TREE_RANDOMIZER: 1 } }))
    .toMatchObject({ last: 0, first: 50, era: 'MEDIEVAL', calm: true, modes: ['HEROES', 'TREE_RANDOMIZER'], vic: ['CULTURE'] });
  expect((await read({ victories: [] })).vic).toEqual(['NONE']);
});
test('놓치기 쉬운 내 일을 읽는다: 교역로, 사절, 총독, 종교관, 시대 점수', async () => {
  const read = async (needs, o = {}) => { const g = await play(world({ ...start, ...o, me: { ...start.me, needs } })), r = reader(); for (const l of await g.lines()) r.line(l); expect(r.state.errors).toEqual([]); expect(await g.cheats()).toBe(''); return r.state.needs; };
  expect(await read(undefined)).toEqual({ trade: 0, envoy: 0, gov: '', god: false, era: null });
  expect(await read({ routes: [3, 1], envoys: 2, governor: 'appoint', faith: true, era: { score: 7, dark: 11, golden: 22, countdown: 8 } })).toEqual({ trade: 2, envoy: 2, gov: 'appoint', god: true, era: { score: 7, dark: 11, golden: 22, left: 9 } });
  // 줄 도시국가를 아직 못 만났거나, 종교관을 이미 골랐거나, 마지막 시대면 말하지 않아요. 시대가 언제 끝날지 모르면 제일 이른 때를 적어요
  expect(await read({ envoys: 2, nobody: true, governor: 'promote', pantheon: 4, faith: true, era: { score: 7, dark: 11, golden: 22, final: true } })).toEqual({ trade: 0, envoy: 0, gov: 'promote', god: false, era: null });
  expect((await read({ era: { score: 7, dark: 11, golden: 22, min: 60 } }, { turn: 20 })).era.left).toBe(40); expect((await read({ era: { score: 7, dark: 11, golden: 22, min: 60 } }, { turn: 70 })).era.left).toBe(10);
});
const seoul = { key: 'LOC_SEOUL', name: '서울', x: 9, y: 5, pop: 5, housing: 7, amenity: 1, capital: true, has: ['BUILDING_PALACE', 'DISTRICT_SEOWON', 'BUILDING_MONUMENT'], can: ['BUILDING_LIBRARY', 'PROJECT_TEST', 'PROJECT_LAUNCH_EARTH_SATELLITE'], later: ['DISTRICT_SPACEPORT'] };
const readAll = async (me, o = {}) => { const g = await play(world({ ...start, ...o, me: { ...start.me, ...me } })), r = reader(); for (const l of await g.lines()) r.line(l); expect(r.state.errors).toEqual([]); expect(await g.cheats()).toBe(''); return { g, r, s: r.state }; };
test('내 도시가 가진 것과 지금 만들 수 있는 것을 읽는다', async () => {
  const { g, r, s } = await readAll({ cities: [seoul] });
  // 서원은 캠퍼스로 세고, 궁전처럼 안내에 안 쓰는 것과 아직 못 놓는 우주 공항은 빼요
  expect(s.detail).toEqual([{ x: 9, y: 5, has: [['CAMPUS', 'SEOWON'], ['MONUMENT']], can: { LIBRARY: '', LAUNCH_EARTH_SATELLITE: '' } }]);
  await g.change(world({ ...start, me: { ...start.me, cities: [{ ...seoul, has: [...seoul.has, 'BUILDING_LIBRARY'], can: ['BUILDING_MADRASA'] }] } }), 'fire("BuildingAddedToMap")'); for (const l of await g.lines()) r.line(l);
  expect(r.state.detail[0]).toMatchObject({ has: [['CAMPUS', 'SEOWON'], ['MONUMENT'], ['LIBRARY']], can: { UNIVERSITY: 'MADRASA' } });
});
test('특수지구를 놓을 수 있는 내 칸과, 게임이 보여 주는 보너스를 읽는다', async () => {
  const c = { ...seoul, has: [], can: ['DISTRICT_SEOWON'], later: ['DISTRICT_SPACEPORT'], spots: { DISTRICT_SEOWON: [[10, 5, 4], [8, 5, 1.5], [12, 5, 9]], DISTRICT_SPACEPORT: [[10, 5, 0]] } };
  const { g, r, s } = await readAll({ cities: [c] });
  expect(s.spots).toEqual([{ x: 9, y: 5, base: 'CAMPUS', own: 'SEOWON', at: [[8, 5, 1.5], [10, 5, 4]] }]); // (12,5)는 내 땅이 아니에요. 우주 공항은 아직 못 지어요
  await g.change(world({ ...start, me: { ...start.me, cities: [{ ...c, can: [] }] } }), 'fire("CityProductionChanged")'); for (const l of await g.lines()) r.line(l); expect(r.state.spots).toEqual([]);
});
test('지금 눈에 보이는 적만 읽는다. 안개 속, 숨은 유닛, 전쟁 중이 아닌 나라는 안 적는다', async () => {
  const others = [{ major: false, barbarian: true, cities: [] }, { major: true, war: true, cities: [] }, { major: true, cities: [] }];
  const foes = [{ x: 10, y: 5, type: 'WARRIOR', hurt: 30 }, { x: 15, y: 5, type: 'HORSEMAN' }, { x: 8, y: 5, type: 'HORSEMAN', hidden: true }, { x: 9, y: 6, type: 'ARCHER', owner: 2, power: 15, ranged: 25 }, { x: 9, y: 4, type: 'WARRIOR', owner: 3 }, { x: 8, y: 4, type: 'SETTLER', owner: 2, power: 0 }];
  const { g, r, s } = await readAll({}, { others, foes });
  expect(s.foes).toEqual([{ x: 10, y: 5, type: 'WARRIOR', who: 'b', power: 20, ranged: 0, hp: 70 }, { x: 9, y: 6, type: 'ARCHER', who: 'w', power: 15, ranged: 25, hp: 100 }]); expect(s.policy.war).toBe(1);
  await g.change(world({ ...start, others })); for (const l of await g.lines()) r.line(l); expect(r.state.foes).toEqual([]); // 떠나면 지워요
});
test('쓸 수 있는 정책 카드와 칸, 정부를 읽는다', async () => {
  const policy = { gov: 'GOVERNMENT_CHIEFDOM', govs: ['GOVERNMENT_CHIEFDOM', 'GOVERNMENT_OLIGARCHY'], slots: [['SLOT_MILITARY', 'POLICY_SURVEY'], ['SLOT_ECONOMIC']], cards: ['POLICY_SURVEY', 'POLICY_GOD_KING', 'POLICY_INSPIRATION'], old: ['POLICY_GOD_KING'] };
  const { s } = await readAll({ policy }); expect(s.policy).toEqual({ slots: [{ type: 'M', card: 'SURVEY' }, { type: 'E', card: '' }], cards: [['SURVEY', 'M'], ['INSPIRATION', 'G']], gov: 'CHIEFDOM', govs: ['CHIEFDOM', 'OLIGARCHY'], free: true, newgov: false, war: 0 });
  expect((await readAll({ policy: { ...policy, civic: true } })).s.policy).toMatchObject({ free: true, newgov: true }); expect((await readAll({ policy: { ...policy, civic: true, changed: true } })).s.policy.free).toBe(false);
  expect((await readAll({ policy: { ...policy, slots: [['SLOT_MILITARY', 'POLICY_SURVEY']] } })).s.policy.free).toBe(false); // 빈칸도 없고 막 끝낸 제도도 없으면 못 바꿔요
});
test('승리까지 얼마나 왔는지와 턴마다 얻는 것을 읽는다', async () => {
  const { s } = await readAll({ cities: [seoul, { ...seoul, key: 'B', x: 9, y: 4, capital: false, taken: 1 }], yields: [31.24, 12, 4.5], tourists: 14, religion: 2, stats: { done: { PROJECT_LAUNCH_EARTH_SATELLITE: 1 }, light: 12, per: 3, dip: 6, follow: 4 } }, { others: [{ major: true, home: 20, cities: [] }, { major: true, home: 33, cities: [] }, { major: false, home: 99, cities: [] }] });
  expect(s.win).toEqual({ done: { LAUNCH_EARTH_SATELLITE: 1 }, light: 12, lightNeed: 50, lightPer: 3, dip: 6, tour: 14, tourNeed: 34, caps: 1, faith: true, follow: 4 });
  expect(s.yields).toEqual({ sci: 31.2, cul: 12, fai: 4.5 });
  expect((await readAll({})).s).toMatchObject({ win: { done: {}, caps: 0, faith: false }, yields: { sci: 0, cul: 0, fai: 0 } });
});
test('목표까지 가는 길은 게임에 물어보고, 게임이 숨긴 것은 안 적는다', async () => {
  const paths = { TECH_WRITING: ['TECH_WRITING'], TECH_EDUCATION: ['TECH_MINING', 'TECH_WRITING', 'TECH_EDUCATION'], TECH_SMART_MATERIALS: ['TECH_WRITING', 'TECH_SMART_MATERIALS'], CIVIC_FOREIGN_TRADE: ['CIVIC_CODE_OF_LAWS', 'CIVIC_FOREIGN_TRADE'], CIVIC_COLD_WAR: ['CIVIC_FOREIGN_TRADE', 'CIVIC_COLD_WAR'] };
  const { s } = await readAll({ paths, techs: ['TECH_MINING'], unseen: ['TECH_SMART_MATERIALS'], blocked: ['TECH_EDUCATION'], civics: ['CIVIC_CODE_OF_LAWS'] });
  expect(s.ways).toEqual({ T: { WRITING: 'WRITING', EDUCATION: 'WRITING' }, C: { FOREIGN_TRADE: 'FOREIGN_TRADE', COLD_WAR: 'FOREIGN_TRADE' } });
  expect((await readAll({ paths, techs: ['TECH_MINING', 'TECH_WRITING', 'TECH_EDUCATION', 'TECH_SMART_MATERIALS'] })).s.ways.T).toEqual({});
});
test('이기거나 지면 바로 안다', async () => {
  for (const [signal, over] of [['fire("TeamVictory", 0, 0)', { won: true, what: 'TECHNOLOGY' }], ['fire("TeamVictory", 3, 1)', { won: false, what: 'CULTURE' }], ['fire("PlayerDefeat", 0)', { won: false, what: 'DEFEAT' }], ['fire("PlayerDefeat", 2)', null]]) {
    const { g, r } = await readAll({}); await g.run(signal); for (const l of await g.lines()) r.line(l); // 게임이 멈춰도 알 수 있게 그 자리에서 적어요
    expect(r.state.over).toEqual(over);
  }
});
test('시작 화면으로 나가면 판이 끝난 걸 안다', async () => {
  const g = await play(world(start)), r = reader(), feed = async () => { let hit = false; for (const l of await g.lines()) hit = r.line(l) || hit; return hit; };
  await feed(); expect(r.state.units).toHaveLength(1); expect(r.menu).toBe(false);
  await g.run('shutdown()'); expect(await feed()).toBe(true); expect(r.state).toBe(null); expect(r.menu).toBe(true);
  expect(r.line('JoiningRoom: OnFinishedGameplayContentConfigure() g_waitingForContentConfigure=true')).toBe(false); // 이미 알아요
  // 모드가 마지막 줄을 못 적어도, 시작 화면이 적는 줄로 알아요. 내 도시나 다른 글에 그 말이 있어도 안 속아요
  const n = await play(world(start)); for (const l of await n.lines()) r.line(l); expect(r.menu).toBe(false); expect(r.state.units).toHaveLength(1);
  expect(r.line('Map Script: MainMenu: 1')).toBe(false); expect(r.state.units).toHaveLength(1);
  expect(r.line('AdvancedSetup: Building Game Setup')).toBe(true); expect(r.state).toBe(null);
  // 모드 없이 하는 판도 게임 화면이 열리면 다시 기다려요
  expect(r.line('InGame: Loading InGame UI - x')).toBe(true); expect(r.menu).toBe(false); expect(r.state).toBe(null);
});
test('번갈아 하는 판에서는 꺼져 있고, 게임을 끄면 깨끗이 빠진다', async () => {
  const off = await play(world({ ...start, hotseat: true })), lines = await off.lines(), r = reader();
  expect(lines).toHaveLength(1); r.line(lines[0]); expect(r.state.on).toBe(false);
  const on = await play(world(start)); expect(await on.run('return listening()')).toBeGreaterThan(8); await on.run('shutdown()'); expect(await on.run('return listening()')).toBe(0);
});
test('게임 기능 하나가 없어도 나머지는 적고, 이유를 남긴다', async () => {
  const g = await play(world(start)); await g.lines();
  await g.change(world({ ...start, turn: 2, me: { ...start.me, gold: 99 } }), 'Map.GetContinentPlotsWaterAvailability = nil fire("LocalPlayerTurnBegin")');
  const r = reader(), lines = await g.lines(); lines.forEach(l => r.line(l));
  expect(r.state.gold).toBe(99); expect(r.state.errors.join()).toContain('lens');
});
test('작은 것 하나를 못 읽어도 말없이 넘어가지 않고, 한 번만 적고, 다시 읽히면 지운다', async () => {
  const c = { ...seoul, has: [], can: ['DISTRICT_SEOWON'], spots: { DISTRICT_SEOWON: [[10, 5, 4]] } }, w = o => world({ ...start, ...o, me: { ...start.me, cities: [c], needs: { routes: [2, 1], envoys: 1 } } });
  const g = await play(w({})), r = reader(), feed = async () => { const l = await g.lines(); l.forEach(x => r.line(x)); return l; }; await feed(); expect(r.state.errors).toEqual([]); expect(r.state.got).toMatchObject({ G: 1, N: 1, H: 1, O: 1 });
  await g.run('REAL = { Players, Map.GetCityPlots, Game.IsVictoryEnabled } Map.GetCityPlots = nil Game.IsVictoryEnabled = nil Players = setmetatable({}, { __index = function(_, id) local p = REAL[1][id] if p and id == 0 then p.GetInfluence = nil p.GetTechs = function() error("gone|;now") end end return p end })');
  await g.change(w({ turn: 2 })); await feed(); const names = r.state.errors.map(e => e.split(' ')[0]).sort();
  expect(names).toEqual(['detail.spots', 'game.vic', 'needs.envoy', 'techs', 'ways', 'yields.sci']); expect(r.state.needs).toMatchObject({ trade: 1, envoy: 0 }); expect(r.state.detail[0].can).toEqual({ CAMPUS: 'SEOWON' });
  await g.change(w({ turn: 3 })); expect((await feed()).map(l => l.split('|')[2])).toEqual(['B', 'E']);
  await g.run('Players, Map.GetCityPlots, Game.IsVictoryEnabled = REAL[1], REAL[2], REAL[3]'); await g.change(w({ turn: 4 })); await feed(); expect(r.state.errors).toEqual([]); expect(r.state.needs.envoy).toBe(1); expect(r.state.vic).toHaveLength(6);
});
test('한 줄이 너무 길지 않고, 넓은 땅도 빠짐없이 읽는다', async () => {
  const g = await play(world({ rows: Array(30).fill('p'.repeat(44)), see: [[20, 15, 30]], me: start.me })), lines = await g.lines(), r = reader(); lines.forEach(l => r.line(l));
  expect(Math.max(...lines.map(l => l.length))).toBeLessThan(1200);
  expect(Object.keys(r.state.plots)).toHaveLength(44 * 30); expect(Object.values(r.state.plots).every(q => q.l)).toBe(true);
});

test('게임이 적는 중에도 이어 읽고, 게임을 새로 켜면 처음부터 읽는다', async () => {
  const f = path.join(tmp(), 'Lua.log'), got = [], id = watchLink(s => got.push(s && { turn: s.turn, name: s.cities[0]?.name }), [f], 20);
  const say = t => fs.appendFileSync(f, t);
  say('Runtime: 다른 글\nOneMoreTurnLink: OMT|1|S|0|on\n'); await expect.poll(() => got.length).toBe(1);
  say('X: OMT|1|B|1|7\nX: OMT|1|C|1|LOC_CITY_NAME_BOGOTA,보고타,1,2,3,5,0,1,UNIT_SCOUT,4\nX: OMT|1|'); await new Promise(r => setTimeout(r, 80)); expect(got).toHaveLength(1); // 보고가 끝나야 알려 줘요
  say('E|1|1\r\n'); await expect.poll(() => got.at(-1)).toEqual({ turn: 7, name: '보고타' });
  fs.writeFileSync(f, 'X: OMT|1|S|0|on\n'); await expect.poll(() => got.at(-1)).toEqual({ turn: 0, name: undefined });
  clearInterval(id);
});

test('모드는 우리 폴더에만 넣고, 빼면 흔적이 없다', () => {
  const docs = tmp(), game = path.join(docs, 'My Games', "Sid Meier's Civilization VI"), other = path.join(game, 'Mods', '다른 모드');
  expect(mod.state(mod.homes(docs, {}, docs))).toBe('nofolder');
  fs.mkdirSync(other, { recursive: true }); fs.writeFileSync(path.join(other, 'a.modinfo'), '그대로');
  const at = mod.homes(docs, {}, docs); expect(at).toEqual([game]); expect(mod.state(at)).toBe('none');
  mod.install(at); expect(mod.state(at)).toBe('ok'); expect(fs.readdirSync(path.join(game, 'Mods')).sort()).toEqual(['one-more-turn-link', '다른 모드'].sort());
  fs.appendFileSync(path.join(game, 'Mods', mod.NAME, mod.FILES[2]), '-- old'); expect(mod.state(at)).toBe('old'); mod.install(at); expect(mod.state(at)).toBe('ok');
  mod.remove(at); expect(mod.state(at)).toBe('none'); expect(fs.readdirSync(path.join(game, 'Mods'))).toEqual(['다른 모드']); expect(fs.readFileSync(path.join(other, 'a.modinfo'), 'utf8')).toBe('그대로');
  fs.mkdirSync(path.join(docs, 'My Games', "Sid Meier's Civilization VI (Epic)")); expect(mod.homes(docs, {}, docs)).toHaveLength(2);
});
test('모드 안내 파일에 적힌 파일이 다 있다', () => {
  const at = path.resolve('mod', mod.NAME), info = fs.readFileSync(path.join(at, mod.FILES[0]), 'utf8');
  const listed = [...info.match(/<Files>[\s\S]*<\/Files>/)[0].matchAll(/<File>(.+?)<\/File>/g)].map(m => m[1]);
  for (const f of listed) expect(fs.existsSync(path.join(at, f))).toBe(true);
  expect(listed.sort()).toEqual(mod.FILES.slice(1).map(f => f.split(path.sep).join('/')).sort());
  expect(info).toContain('<AffectsSavedGames>0<'); expect(info).toContain('<SupportsMultiplayer>1<');
});
