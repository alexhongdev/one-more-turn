const { test, expect } = require('@playwright/test');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { logFiles, parse, watch } = require('../overlay/log-reader.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'omt-'));

test('테스트 서버를 통과하지 않으면 운영에 못 올린다', async () => {
  const { pick, build, verify } = await import('../tools/server.mjs');
  const site = tmp();
  expect(() => pick('test', site, 'a')).toThrow(/개발 서버/);
  expect(() => pick('prod', site, 'a')).toThrow(/2번/);
  build('dev', site, 'aaaaaaaa');
  expect(pick('test', site, 'zzz')).toBe('aaaaaaaa'); // 지금 코드가 아니라 개발 서버에 있던 그 버전
  build('test', site, 'aaaaaaaa');
  expect(() => pick('prod', site, 'a')).toThrow(/통과/);
  verify(site, 'aaaaaaaa'); expect(pick('prod', site, 'zzz')).toBe('aaaaaaaa');
  build('prod', site, 'aaaaaaaa');
  expect(() => pick('prod', site, 'a', true)).toThrow(/이전/);
  build('dev', site, 'bbbbbbbb'); build('test', site, 'bbbbbbbb'); // 새 버전을 올리면 도장이 사라져요
  expect(() => pick('prod', site, 'a')).toThrow(/통과/);
  verify(site, 'bbbbbbbb'); build('prod', site, 'bbbbbbbb');
  expect(pick('prod', site, 'zzz', true)).toBe('aaaaaaaa');
});

test('한 서버에 올려도 다른 서버 파일은 안 바뀐다', async () => {
  const { build } = await import('../tools/server.mjs');
  const site = tmp(), see = d => fs.readFileSync(path.join(site, d, 'version.json'), 'utf8');
  for (const t of ['prod', 'test', 'dev']) build(t, site, 'old1111');
  build('test', site, 'new2222');
  expect(see('.')).toContain('old1111'); expect(see('dev')).toContain('old1111'); expect(see('test')).toContain('new2222');
  build('prod', site, 'new3333');
  expect(see('test')).toContain('new2222'); expect(see('dev')).toContain('old1111');
});

// 진짜 문명 6 기록과 똑같은 모양이에요 (같은 이름의 칸이 두 번 나와요)
const HEAD = 'Game Turn, Player, Num Cities, Population, Techs, Civics, Land Units, corps, Armies, Naval Units, TILES: Owned, Improved, BALANCE: Gold, Faith, YIELDS: Science, Culture, Gold, Faith, Production, Food';
const QHEAD = 'Game Turn, City, Production Added, Current Item, Current Production, Production Needed, Overflow';
const row = (t, who, c, o = {}) => `${t}, CIVILIZATION_${who}, ${c}, ${o.pop ?? 2}, ${o.tech ?? 1}, ${o.civic ?? 1}, ${o.unit ?? 2}, 0, 0, 0, 9, ${o.imp ?? 0}, ${o.gold ?? 87}, 0, 3, 3, ${o.per ?? 7}, 0, 6, 6`;
const make = (t, city, item, have, need, add = 6) => `${t}, LOC_CITY_NAME_${city}, ${add}.0, ${item}, ${have}.0, ${need}, 0.0`;
const STATS = [HEAD, row(10, 'ROME', 1, { tech: 0 }), row(10, 'EGYPT', 1), row(11, 'ROME', 1), row(11, 'EGYPT', 1), row(12, 'ROME', 1), ''].join('\r\n');
const QUEUE = [QHEAD, make(9, 'ROME', 'UNIT_SCOUT', 33, 30, 5), make(9, 'PARIS', 'UNIT_BUILDER', 28, 50), make(11, 'ROME', 'UNIT_SETTLER', 15, 80), make(12, 'ROME', 'UNIT_SETTLER', 21, 80), ''].join('\r\n');

test('내 문명 기록을 제대로 읽는다', () => {
  expect(parse(STATS, QUEUE)).toMatchObject({ turn: 12, cities: 1, pop: 2, units: 2, gold: 87, goldPer: 7, speed: 'standard', newTech: false, built: { UNIT_SCOUT: 1 }, making: [{ city: 'ROME', item: 'UNIT_SETTLER', have: 21, need: 80, left: 10 }] });
  expect(parse(STATS)).toMatchObject({ turn: 12, making: [], built: {}, speed: null }); // 생산 기록이 없어도 괜찮아요
});
test('다른 문명 기록은 결과에 전혀 영향을 주지 않는다', () => {
  const mine = parse(STATS, QUEUE);
  const s2 = STATS.replace(/CIVILIZATION_EGYPT, 1, 2/g, 'CIVILIZATION_EGYPT, 9, 77'), q2 = QUEUE.replace('UNIT_BUILDER, 28.0', 'UNIT_BUILDER, 50.0');
  expect(s2 + q2).not.toBe(STATS + QUEUE);
  expect(parse(s2, q2)).toEqual(mine);
  expect(JSON.stringify(mine)).not.toMatch(/EGYPT|PARIS/);
});
test('새 판, 불러온 판, 빈 파일, 이상한 파일에도 안 멈춘다', () => {
  expect(parse([HEAD, row(200, 'ROME', 9), row(1, 'ROME', 0), row(2, 'ROME', 1)].join('\n'), [QHEAD, make(150, 'ROME', 'UNIT_SLINGER', 35, 35), make(2, 'ROME', 'UNIT_SCOUT', 4, 15, 4)].join('\n'))).toMatchObject({ turn: 2, cities: 1, built: {}, speed: 'online' });
  for (const t of ['', HEAD, 'a,b\n1,2', HEAD + '\n망가진 줄', HEAD + '\n' + row(30, 'EGYPT', 2)]) expect(parse(t, t)).toBeNull();
});
test('파일이 바뀌면 다시 알려 준다', async () => {
  const f = path.join(tmp(), 'Player_Stats.csv'), got = [];
  const id = watch(g => got.push(g.turn), [f], 30);
  fs.writeFileSync(f, [HEAD, row(5, 'ROME', 1)].join('\n')); await expect.poll(() => got).toEqual([5]);
  fs.appendFileSync(f, '\n' + row(6, 'ROME', 1)); await expect.poll(() => got).toEqual([5, 6]);
  clearInterval(id);
});
test('윈도우와 맥의 기록 폴더를 둘 다 찾아본다', () => {
  const at = logFiles({ LOCALAPPDATA: 'L' }, 'H').map(f => f.split(path.sep).join('/'));
  expect(at).toContain("L/Firaxis Games/Sid Meier's Civilization VI/Logs/Player_Stats.csv");
  expect(at).toContain("H/Documents/My Games/Sid Meier's Civilization VI/Logs/Player_Stats.csv");
  expect(at).toContain("H/Library/Application Support/Sid Meier's Civilization VI/Firaxis Games/Sid Meier's Civilization VI/Logs/Player_Stats.csv");
});
