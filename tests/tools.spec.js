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

const HEAD = 'Game Turn, Player, Num Cities, Population, Techs, Civics, TILES: Owned, BALANCE: Gold, YIELDS: Science, Culture';
const row = (t, who, c, s, k) => `${t}, CIVILIZATION_${who}, ${c}, 9, 5, 4, 20, 100, ${s}, ${k}`;

test('게임 기록에서 턴과 앞섬, 뒤처짐을 읽는다', () => {
  const g = parse([HEAD, row(41, 'ROME', 3, 10, 9), row(42, 'EGYPT', 4, 20, 4), row(42, 'JAPAN', 2, 18, 5), row(42, 'ROME', 4, 9, 9)].join('\r\n'));
  expect(g).toEqual({ turn: 42, cities: 4, answers: { sci: 2, cul: 0 } });
  expect(JSON.stringify(g)).not.toMatch(/EGYPT|JAPAN/);
});
test('지난 판 기록, 빈 파일, 이상한 파일에도 안 멈춘다', () => {
  expect(parse([HEAD, row(200, 'ROME', 9, 99, 99), row(1, 'ROME', 1, 2, 1), row(2, 'ROME', 1, 2, 1)].join('\n'))).toEqual({ turn: 2, cities: 1, answers: {} });
  expect(parse([HEAD, row(30, 'EGYPT', 2, 5, 5)].join('\n'))).toEqual({ turn: 30, cities: null, answers: {} });
  for (const t of ['', HEAD, 'a,b\n1,2', HEAD + '\n망가진 줄']) expect(parse(t)).toBeNull();
});
test('파일이 바뀌면 다시 알려 준다', async () => {
  const f = path.join(tmp(), 'Player_Stats.csv'), got = [];
  const id = watch(g => got.push(g.turn), [f], 30);
  fs.writeFileSync(f, [HEAD, row(5, 'ROME', 1, 2, 1)].join('\n')); await expect.poll(() => got).toEqual([5]);
  fs.appendFileSync(f, '\n' + row(6, 'ROME', 1, 2, 1)); await expect.poll(() => got).toEqual([5, 6]);
  clearInterval(id);
});
test('윈도우와 맥의 기록 폴더를 둘 다 찾아본다', () => {
  const at = logFiles({ LOCALAPPDATA: 'L' }, 'H').map(f => f.split(path.sep).join('/'));
  expect(at).toContain("L/Firaxis Games/Sid Meier's Civilization VI/Logs/Player_Stats.csv");
  expect(at).toContain("H/Documents/My Games/Sid Meier's Civilization VI/Logs/Player_Stats.csv");
  expect(at).toContain("H/Library/Application Support/Sid Meier's Civilization VI/Firaxis Games/Sid Meier's Civilization VI/Logs/Player_Stats.csv");
});
