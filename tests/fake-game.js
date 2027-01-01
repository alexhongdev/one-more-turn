// 가짜 문명 6을 켜고 연결 모드를 돌려요. 진짜 게임 없이도 모드가 적는 줄을 그대로 받아 볼 수 있어요.
// 지도는 글자로 그려요 (맨 윗줄이 북쪽):
//   g 초원  p 평원  d 사막  t 툰드라  대문자는 언덕  f 숲  ^ 산  ~ 바다  o 호수
const fs = require('node:fs'), path = require('node:path');
const { LuaFactory } = require('wasmoon');
const MOD = fs.readFileSync(path.join(__dirname, '..', 'mod', 'one-more-turn-link', 'UI', 'OneMoreTurnLink.lua'), 'utf8');
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-game.lua'), 'utf8');

const KIND = { COTTON: 'LUXURY', WINE: 'LUXURY', STONE: 'BONUS', FISH: 'BONUS', WHEAT: 'BONUS', HORSES: 'STRATEGIC', IRON: 'STRATEGIC' };
const GIVES = { COTTON: [0, 0, 3], WINE: [1, 0, 1], STONE: [0, 1, 0], FISH: [1, 0, 0], WHEAT: [1, 0, 0], HORSES: [1, 1, 0], IRON: [0, 0, 0] };
const names = {
  terrains: ['GRASS', 'PLAINS', 'DESERT', 'TUNDRA'].flatMap(t => ['', '_HILLS', '_MOUNTAIN'].map(k => `TERRAIN_${t}${k}`)).concat('TERRAIN_COAST'),
  features: ['FEATURE_FOREST'], improvements: ['IMPROVEMENT_GOODY_HUT', 'IMPROVEMENT_BARBARIAN_CAMP', 'IMPROVEMENT_PLANTATION', 'IMPROVEMENT_MINE'],
  resources: Object.entries(KIND).map(([r, k]) => ({ ResourceType: 'RESOURCE_' + r, ResourceClassType: 'RESOURCECLASS_' + k })),
  units: ['SETTLER', 'WARRIOR', 'SCOUT', 'BUILDER', 'SLINGER', 'TRADER', 'ARCHER', 'HORSEMAN', 'BARBARIAN_HORSEMAN', 'GALLEY'].map(u => ({ UnitType: 'UNIT_' + u, FoundCity: u === 'SETTLER' })),
  policies: Object.entries({ MILITARY: ['DISCIPLINE', 'SURVEY', 'AGOGE', 'BASTIONS'], ECONOMIC: ['GOD_KING', 'URBAN_PLANNING', 'ILKUM', 'COLONIZATION', 'NATURAL_PHILOSOPHY'], DIPLOMATIC: ['CHARISMATIC_LEADER'], GREAT_PERSON: ['INSPIRATION'], WILDCARD: ['GOV_TEST'] }).flatMap(([s, l]) => l.map(p => ({ PolicyType: 'POLICY_' + p, GovernmentSlotType: 'SLOT_' + s }))),
  techs: ['TECH_MINING', 'TECH_POTTERY', 'TECH_IRRIGATION', 'TECH_ANIMAL_HUSBANDRY', 'TECH_WRITING', 'TECH_EDUCATION', 'TECH_SMART_MATERIALS', 'TECH_ARCHERY'],
};

// north: 위쪽이 +1 인지 -1 인지, odd: 반 칸 밀린 줄이 홀수 줄(1)인지 짝수 줄(0)인지
function world({ rows, north = 1, odd = 1, see = [], fog = [], tiles = {}, me = {}, others = [], recommended = [], ...o }) {
  const h = rows.length, w = rows[0].length, at = (x, y) => y * w + x, list = [];
  const half = y => (((y % 2) + 2) % 2 === odd ? 1 : 0);
  const near = (x, y, n) => { const out = []; for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { let dx = Math.abs(2 * a + half(b) - 2 * x - half(y)); dx = Math.min(dx, 2 * w - dx); const dy = Math.abs(b - y); if (dy + Math.max(0, (dx - dy) / 2) <= n) out.push([a, b]); } return out; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[north > 0 ? h - 1 - y : y][x], l = c.toLowerCase(), water = c === '~' || c === 'o', hills = c !== l, more = tiles[`${x},${y}`] || {};
    const ground = { g: 'GRASS', p: 'PLAINS', d: 'DESERT', t: 'TUNDRA', f: 'GRASS', '^': 'GRASS' }[l], base = { g: [2, 0, 0], p: [1, 1, 0], d: [0, 0, 0], t: [1, 0, 0], f: [2, 1, 0], '^': [0, 0, 0], '~': [1, 0, 1], o: [1, 0, 1] }[l];
    const plus = GIVES[more.resource?.replace('RESOURCE_', '')] || [0, 0, 0];
    list.push({
      terrain: water ? 'TERRAIN_COAST' : `TERRAIN_${ground}${c === '^' ? '_MOUNTAIN' : hills ? '_HILLS' : ''}`, feature: l === 'f' ? 'FEATURE_FOREST' : undefined,
      mountain: c === '^', hills, water, lake: c === 'o', yields: base.map((n, i) => n + plus[i] + (i === 1 && hills ? 1 : 0)), ...more,
    });
  }
  for (const [x, y, n] of see) for (const [a, b] of near(x, y, n)) Object.assign(list[at(a, b)], { revealed: true, visible: true });
  for (const [x, y, n] of fog) for (const [a, b] of near(x, y, n)) list[at(a, b)].revealed = true; // 전에 봤지만 지금은 안개에 가린 땅
  const cities = [...(me.cities || []), ...others.flatMap(p => p.cities)], lens = { f: [], c: [], n: [], x: [] };
  for (const c of me.cities || []) { for (const [a, b] of near(c.x, c.y, c.wide || 1)) list[at(a, b)].owner = 0; Object.assign(list[at(c.x, c.y)], { city: true, district: true }); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = list[at(x, y)], side = near(x, y, 1).map(([a, b]) => list[at(a, b)]);
    t.fresh = !t.water && (!!t.river || side.some(s => s.lake)); t.coastal = !t.water && side.some(s => s.water && !s.lake);
    if (t.water || t.mountain) continue;
    const close = cities.some(c => near(c.x, c.y, 3).some(([a, b]) => a === x && b === y));
    lens[close ? 'x' : t.fresh ? 'f' : t.coastal ? 'c' : 'n'].push(at(x, y));
  }
  return {
    w, h, north, odd, tiles: list, lens, names, civ: 'GRAN_COLOMBIA', diff: 'PRINCE', speed: 'STANDARD', turn: 1, first: 1, last: 500, era: 'ANCIENT', settings: {}, victories: ['TECHNOLOGY', 'CULTURE', 'CONQUEST', 'RELIGIOUS', 'DIPLOMATIC', 'SCORE'], settlerName: 'Settler', ...o,
    recommended: recommended.map(([x, y]) => at(x, y)),
    foes: (o.foes || []).map(f => ({ owner: 1, ...f })),
    players: [{ gold: 10, goldPer: 5, techs: [], civics: [], ...me }, ...others],
  };
}

const lua = v => v == null ? 'nil' : Array.isArray(v) ? `{${v.map(lua).join(',')}}` : typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x != null).map(([k, x]) => `[${JSON.stringify(k)}]=${lua(x)}`).join(',')}}` : typeof v === 'string' ? JSON.stringify(v) : String(v);

// 게임 켜기. lines() 는 지금까지 새로 적힌 줄, change() 는 세상을 바꾸고 게임 신호를 보내요.
async function play(w) {
  const e = await new LuaFactory().createEngine();
  const step = async (code = '') => { await e.doString(code); await e.doString('update(1)'); };
  await e.doString(`WORLD = ${lua(w)}`); await e.doString(FAKE); await e.doString(MOD); await step();
  return {
    lines: async () => { const t = await e.doString('local t = table.concat(LINES, "\\n") LINES = {} return t'); return t ? t.split('\n').map(l => 'OneMoreTurnLink: ' + l) : []; },
    cheats: () => e.doString('return table.concat(CHEATS, ", ")'),
    change: (next, signal = 'fire("LocalPlayerTurnBegin")') => step(`WORLD = ${lua(next)} ${signal}`),
    run: code => e.doString(code), wait: () => step(), close: () => e.global.close(),
  };
}
module.exports = { world, play, lua, MOD, FAKE };
