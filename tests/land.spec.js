// 땅을 보고 하는 추천이 말이 되는지 봐요. 가짜 게임에서 연결 모드를 진짜로 돌려서 나온 줄로 계산해요.
const { test, expect } = require('@playwright/test');
const { world, play } = require('./fake-game.js');
const { reader } = require('../overlay/link-reader.js');
const { grid, lookAtLand } = require('../web/land.js');

const read = async w => { const g = await play(w), r = reader(); for (const l of await g.lines()) r.line(l); expect(await g.cheats()).toBe(''); g.close(); return r.state; };
const plain = (w = 20, h = 12, c = 'g') => Array(h).fill(c.repeat(w));
const put = (rows, list) => { const out = rows.map(r => [...r]); for (const [x, y, c] of list) out[rows.length - 1 - y][x] = c; return out.map(r => r.join('')); }; // 왼쪽 아래가 0,0
const settler = (x, y, more = {}) => ({ type: 'SETTLER', x, y, left: 2, max: 2, ...more });
const city = (x, y, more = {}) => ({ key: 'LOC_CITY_NAME_BOGOTA', name: 'Bogotá', x, y, pop: 2, housing: 5, amenity: 0, capital: true, making: 'UNIT_SCOUT', turns: 3, ...more });
const first = async (o, r) => lookAtLand(await read(world(o)), r).settle[0];

test('어떤 지도 모양이어도 거리와 방향을 맞게 말한다', async () => {
  for (const north of [1, -1]) for (const odd of [0, 1]) {
    const s = await read(world({ rows: plain(20, 12), north, odd, see: [[9, 5, 2]], me: { units: [settler(9, 5)] } })), g = grid(s);
    expect([s.north, s.odd]).toEqual([north, odd]);
    const half = y => (y % 2 === odd ? 1 : 0);
    const go = { '오른쪽': ([x, y]) => [x + 1, y], '왼쪽': ([x, y]) => [x - 1, y], '오른쪽 위': ([x, y]) => [x + half(y), y + north], '왼쪽 위': ([x, y]) => [x + half(y) - 1, y + north], '오른쪽 아래': ([x, y]) => [x + half(y), y - north], '왼쪽 아래': ([x, y]) => [x + half(y) - 1, y - north] };
    const walk = (...ways) => ways.reduce((p, w) => go[w](p), [9, 5]), say = (...ways) => g.say([9, 5], walk(...ways));
    expect(say('오른쪽 위', '오른쪽 위')).toBe('오른쪽 위로 2칸');
    expect(say('왼쪽')).toBe('왼쪽으로 1칸');
    expect(say('오른쪽', '오른쪽 아래', '오른쪽')).toBe('오른쪽으로 2칸, 오른쪽 아래로 1칸');
    expect(say('왼쪽 위', '오른쪽 위', '왼쪽 위')).toBe('왼쪽 위로 2칸, 오른쪽 위로 1칸');
    expect(g.say([0, 5], [19, 5])).toBe('왼쪽으로 1칸'); // 지도는 옆으로 이어져 있어요
    // 한 칸씩 걸어가서 잰 거리와 계산한 거리가 늘 같아요
    const seen = { '9,5': 0 }; let edge = [[9, 5]];
    for (let d = 1; d < 6; d++) edge = edge.flatMap(p => Object.values(go).map(f => f(p))).filter(([x, y]) => x >= 0 && x < 20 && y >= 0 && y < 12 && seen[`${x},${y}`] === undefined && (seen[`${x},${y}`] = d));
    for (const k in seen) expect(g.dist([9, 5], k.split(',').map(Number))).toBe(seen[k]);
    expect(g.around([9, 5], 2)).toHaveLength(19);
  }
});

test('좋은 자리에 서 있으면 바로 펴라고 한다', async () => {
  const t = await first({ rows: put(plain(), [[10, 5, 'o'], [8, 6, 'G']]), see: [[9, 5, 3]], me: { units: [settler(9, 5)] }, tiles: { '8,5': { resource: 'RESOURCE_COTTON' } } });
  expect(t).toMatchObject({ stay: true, t: '지금 자리에 바로 도시를 펴요' });
  expect(t.why).toContain('강이나 호수 옆'); expect(t.why).toContain('[목화|Cotton]');
});
test('물이 없으면 가까운 물 옆으로 옮기라고 하고, 턴 수가 맞는다', async () => {
  const o = { rows: put(plain(), [[12, 5, 'o']]), see: [[9, 5, 3]], me: { units: [settler(9, 5)] } };
  // 이동력 2로 평지 두 칸을 가면 이동력이 0이라 다음 턴에 펴요. 3이면 이번 턴에 펼 수 있어요.
  expect(await first(o)).toMatchObject({ t: '개척자를 오른쪽으로 2칸 옮겨서 도시를 펴요', turns: 1 });
  expect(await first({ ...o, me: { units: [settler(9, 5, { left: 3, max: 3 })] } })).toMatchObject({ to: [11, 5], turns: 0 });
  // 숲 언덕은 더 오래 걸려요
  expect((await first({ ...o, tiles: { '10,5': { feature: 'FEATURE_FOREST', hills: true }, '11,5': { feature: 'FEATURE_FOREST', hills: true } } })).turns).not.toBe(0);
});
test('첫 도시는 비슷하면 제자리에, 세 턴 넘게 걸리는 곳은 안 간다', async () => {
  const me = { units: [settler(9, 5)] };
  expect((await first({ rows: put(plain(), [[10, 6, 'G'], [11, 6, 'G']]), see: [[9, 5, 4]], me })).stay).toBe(true);
  const far = await first({ rows: put(plain(), [[18, 5, 'o']]), see: [[12, 5, 7]], me, tiles: { '17,4': { resource: 'RESOURCE_WINE' }, '17,6': { resource: 'RESOURCE_COTTON' } } });
  expect(far.turns).toBeLessThanOrEqual(3); expect(far.to[0]).toBeLessThan(16);
});
test('느린 속도에서는 한두 턴 더 걷는 걸 덜 아까워한다', async () => {
  const s = await read(world({ rows: put(plain(), [[13, 5, 'o']]), see: [[9, 5, 5]], me: { units: [settler(9, 5)] } }));
  const fast = lookAtLand(s, .5).settle[0], slow = lookAtLand(s, 3).settle[0];
  expect(fast.turns).toBeLessThan(slow.turns);
});
test('두 번째 도시는 네 칸 넘게 떨어진, 둘레를 아는 자리만 고른다', async () => {
  const s = await read(world({ rows: put(plain(24), [[14, 5, 'o'], [3, 9, 'o']]), turn: 20, see: [[9, 5, 6]], me: { cities: [city(8, 5)], units: [settler(8, 5)] } })), g = grid(s), t = lookAtLand(s).settle[0];
  expect(g.dist([8, 5], t.to)).toBeGreaterThanOrEqual(4); expect(g.dist([14, 5], t.to)).toBe(1); // 호수 바로 옆
  expect(t.how).toContain('지킬 유닛');
});
test('개척자가 둘이면 서로 다른 자리를 준다', async () => {
  const s = await read(world({ rows: put(plain(24), [[14, 5, 'o']]), turn: 20, see: [[10, 5, 8]], me: { cities: [city(8, 5)], units: [settler(8, 5), settler(9, 5)] } }));
  const [a, b] = lookAtLand(s).settle; expect(grid(s).dist(a.to, b.to)).toBeGreaterThanOrEqual(4);
});
test('개척자를 만드는 동안 갈 자리를 미리 알려 준다', async () => {
  const s = await read(world({ rows: put(plain(24), [[14, 5, 'o']]), turn: 20, see: [[10, 5, 7]], me: { cities: [city(8, 5, { making: 'UNIT_SETTLER', turns: 4 })] } })), l = lookAtLand(s);
  expect(l.settle).toEqual([]); expect(l.plan.t).toMatch(/^다음 도시는 Bogotá에서 오른쪽/); expect(l.plan.how).toContain('약 4턴 뒤');
});
test('야만인 전초기지나 다른 나라가 가까우면 피하거나 조심하라고 한다', async () => {
  const o = { rows: put(plain(24), [[14, 5, 'o']]), turn: 20, see: [[10, 5, 8]], me: { cities: [city(8, 5)], units: [settler(8, 5)] } };
  expect((await first({ ...o, others: [{ major: true, cities: [{ x: 17, y: 5 }] }] })).why).toContain('다른 나라 도시가 가까워요');
  const calm = await first(o), s = await read(world({ ...o, tiles: { [calm.to.map((n, i) => n + (i ? 0 : 1)).join()]: { improvement: 'IMPROVEMENT_BARBARIAN_CAMP' } } })), t = lookAtLand(s).settle[0];
  expect(t.to.join() !== calm.to.join() || t.why.includes('전초기지')).toBe(true);
});
test('펼 자리가 안 보이면 솔직하게 말한다', async () => {
  const t = await first({ rows: plain(20, 12, '~').map((r, i) => i === 6 ? r.slice(0, 9) + '^' + r.slice(10) : r), see: [[9, 5, 3]], me: { units: [settler(9, 6)] } });
  expect(t.id).toBe('look'); expect(t.map).toBeUndefined();
});
test('마야는 물 대신 땅을 보고 고른다', async () => {
  const o = { rows: put(plain(), [[12, 5, 'o']]), see: [[9, 5, 3]], me: { units: [settler(9, 5)] } };
  expect((await first(o)).stay).toBe(false);
  const maya = await first({ ...o, civ: 'MAYA' }); expect(maya.stay).toBe(true); expect(maya.why).toContain('마야는'); expect(maya.why).not.toContain('물이 없는 자리');
});

test('건설자는 지을 수 있는 사치 자원부터 간다', async () => {
  const o = { rows: put(plain(), [[7, 5, 'G']]), turn: 15, see: [[8, 5, 4]], tiles: { '9,5': { resource: 'RESOURCE_COTTON' } }, me: { cities: [city(8, 5)], units: [{ type: 'BUILDER', x: 8, y: 5, left: 2, max: 2, charges: 3 }], techs: ['TECH_MINING'] } };
  const before = lookAtLand(await read(world(o))).build; expect(before.t).toContain('광산을 지어요'); expect(before.to).toEqual([7, 5]); // 관개를 모르면 목화는 아직이에요
  const after = lookAtLand(await read(world({ ...o, me: { ...o.me, techs: ['TECH_MINING', 'TECH_IRRIGATION'] } }))).build;
  expect(after.t).toBe('건설자를 오른쪽으로 1칸 보내서 [목화|Cotton] 칸에 재배지를 지어요');
  const done = lookAtLand(await read(world({ ...o, tiles: { '9,5': { resource: 'RESOURCE_COTTON', improvement: 'IMPROVEMENT_PLANTATION' } }, me: { ...o.me, techs: ['TECH_MINING', 'TECH_IRRIGATION'] } }))).build;
  expect(done.to).not.toEqual([9, 5]); expect(done.why).toContain('지금 1칸');
});
test('보이는 부족 마을로 가까운 유닛을 보낸다', async () => {
  const s = await read(world({ rows: plain(), see: [[9, 5, 4]], tiles: { '12,5': { improvement: 'IMPROVEMENT_GOODY_HUT' } }, me: { cities: [city(6, 5)], units: [{ type: 'WARRIOR', x: 6, y: 5, left: 2, max: 2 }, { type: 'SCOUT', x: 9, y: 5, left: 3, max: 3 }] } }));
  expect(lookAtLand(s).hut.t).toBe('정찰병을 오른쪽으로 3칸 보내요');
});
test('시작 땅 질문에 대신 답한다', async () => {
  const s = await read(world({ rows: put(plain(), [[10, 5, 'o'], [8, 6, '^']]), see: [[9, 5, 3]], me: { units: [settler(9, 5)] }, tiles: { '8,5': { resource: 'RESOURCE_COTTON' } } }));
  expect(lookAtLand(s).start).toEqual({ water: 0, land: 1, res: 2, mtn: 0 });
  const snow = await read(world({ rows: plain(20, 12, 't'), see: [[9, 5, 3]], me: { cities: [city(9, 5)] }, others: [{ major: true, cities: [{ x: 12, y: 5 }] }], turn: 30 }));
  expect(lookAtLand(snow).start).toMatchObject({ water: 2, land: 2, mtn: 1, near: 0 });
});

// ── 특수지구 자리 ──
const campus = (spots, more = {}) => ({ ...city(9, 5, { making: undefined, wide: 3, has: [], can: Object.keys(spots), spots }), ...more });
const places = async (o, ...cs) => lookAtLand(await read(world({ rows: plain(20, 12), see: [[9, 5, 5]], me: { cities: cs }, ...o }))).places;
test('특수지구는 보너스가 큰 칸에 놓고, 방향과 이유를 말한다', async () => {
  const rows = put(plain(20, 12), [[12, 5, '^'], [11, 6, '^']]), [p] = await places({ rows }, campus({ DISTRICT_CAMPUS: [[11, 5, 2], [8, 5, 0], [9, 6, 1]] }));
  expect(p).toMatchObject({ base: 'CAMPUS', to: [11, 5], n: 2, say: '오른쪽으로 2칸', note: '' }); expect(p.why).toBe('산 2칸 옆이라 과학이 턴마다 2 더 나와요'); expect(p.map.tiles.length).toBeGreaterThan(10);
});
test('보너스가 비슷하면 잃는 땅이 적은 칸을 고르고, 왜 숫자가 작은지 말한다', async () => {
  const [p] = await places({ tiles: { '11,5': { improvement: 'IMPROVEMENT_MINE', yields: [2, 4, 1] } } }, campus({ DISTRICT_CAMPUS: [[11, 5, 3], [8, 5, 2]] }));
  expect(p.to).toEqual([8, 5]); expect(p.note).toContain('+3인 칸도 있지만');
  const [q] = await places({}, campus({ DISTRICT_CAMPUS: [[11, 5, 0], [8, 5, 0]] })); expect(q.to).toEqual([8, 5]); expect(q.why).toContain('보너스가 있는 칸이 없어서'); // 못 지어낸 이유를 꾸미지 않아요
});
test('다른 특수지구에 훨씬 좋은 칸은 남겨 둔다', async () => {
  const two = await places({}, campus({ DISTRICT_CAMPUS: [[10, 5, 5], [8, 5, 1]], DISTRICT_SEOWON: [[10, 5, 2], [8, 5, 2]] }));
  expect(two.map(p => [p.own, p.to.join()])).toEqual([['', '10,5'], ['SEOWON', '8,5']]);
  expect(await places({}, campus({ DISTRICT_CAMPUS: [[10, 5, 5]] }, { can: [] }))).toEqual([]);
});

// ── 위험 알림 ──
const barb = [{ major: false, barbarian: true, cities: [] }, { major: true, war: true, cities: [] }], home = (more = {}) => city(9, 5, { wide: 2, ...more }), warrior = (x, y) => ({ type: 'WARRIOR', x, y, left: 2, max: 2 });
const risk = async (me, foes, o = {}) => lookAtLand(await read(world({ rows: plain(20, 12), see: [[9, 5, 6]], others: barb, me, foes, turn: 20, ...o })));
test('혼자 있는 개척자 가까이에 적이 보이면, 안전한 칸으로 피하라고 한다', async () => {
  const far = { cities: [home()], units: [settler(12, 5)] }, r = await risk(far, [{ x: 14, y: 5, type: 'WARRIOR' }]);
  expect(r.danger.unit).toMatchObject({ id: 'danger', to: [9, 5], t: '개척자를 왼쪽으로 3칸 피해요' }); expect(r.danger.unit.why).toContain('야만인 [전사|Warrior]가 2칸 거리에'); expect(r.settle).toEqual([]); // 위험한데 새 자리로 가라고 하지 않아요
  for (const [me, foes] of [[far, [{ x: 17, y: 5, type: 'WARRIOR' }]], [{ ...far, units: [settler(12, 5), warrior(12, 5)] }, [{ x: 14, y: 5, type: 'WARRIOR' }]], [{ ...far, units: [settler(9, 5)] }, [{ x: 11, y: 5, type: 'WARRIOR' }]]]) expect((await risk(me, foes)).danger.unit).toBe(null); // 멀거나, 군대와 같이 있거나, 도시 안
  const first = await risk({ units: [settler(9, 5)] }, [{ x: 11, y: 5, type: 'WARRIOR' }]); expect(first.danger.unit).toBe(null); expect(first.settle[0].stay).toBe(true); // 바로 펼 수 있으면 펴는 게 제일 안전해요
  const lost = await risk({ units: [settler(13, 5), warrior(7, 5)] }, [{ x: 14, y: 5, type: 'WARRIOR' }], { rows: put(plain(20, 12, 'd'), [[10, 5, 'g']]) }); expect(lost.danger.unit?.t || lost.settle[0]?.t).toBeTruthy(); // 도시가 없어도 멈추지 않아요
});
test('도시 가까이에 적이 오면 가진 군대에 맞게 할 일을 말한다', async () => {
  const foes = [{ x: 12, y: 5, type: 'WARRIOR' }, { x: 11, y: 6, type: 'BARBARIAN_HORSEMAN' }];
  const bare = (await risk({ cities: [home()], units: [] }, foes)).danger.city; expect(bare).toMatchObject({ urgent: true, t: 'Bogotá 가까이에 적이 2명 있어요' }); expect(bare.how).toContain('투석병을 만들거나'); expect(bare.why).toContain('내 군대는 0명');
  expect((await risk({ cities: [home()], units: [], techs: ['TECH_ARCHERY'] }, foes)).danger.city.how).toContain('[궁수|Archer]를 만들거나');
  const safe = (await risk({ cities: [home()], units: [{ type: 'ARCHER', x: 10, y: 5, left: 2, max: 2 }, warrior(8, 5), warrior(9, 6)] }, foes)).danger.city; expect(safe.urgent).toBe(false); expect(safe.how).toBe('[궁수|Archer]를 도시 안에 넣고, 가까이 온 적을 쏴요.');
  const war = (await risk({ cities: [home({ has: [], can: ['BUILDING_WALLS'] })], units: [] }, [{ x: 12, y: 5, type: 'WARRIOR', owner: 2 }])).danger.city; expect(war.how).toContain('성벽을 먼저'); expect(war.why).toContain('적 [전사|Warrior] 1명');
  expect((await risk({ cities: [home()], units: [] }, [{ x: 14, y: 5, type: 'WARRIOR' }])).danger.city).toBe(null);
});
test('도시를 본 야만인 정찰병을 잡으라고 한다', async () => {
  const r = (await risk({ cities: [home()], units: [warrior(9, 5)] }, [{ x: 11, y: 5, type: 'SCOUT' }])).danger; expect(r.scout).toMatchObject({ to: [11, 5], how: '[전사|Warrior]를 오른쪽으로 2칸 쪽으로 보내서 공격해요. {별}' }); expect(r.city).toBe(null);
  expect((await risk({ cities: [home()], units: [] }, [{ x: 11, y: 5, type: 'SCOUT' }])).danger.scout).toBe(null);
});
