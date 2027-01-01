const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { logDirs, parse, people, watch } = require('../overlay/log-reader.js');
const { gate, isOn } = require('../overlay/game-on.js');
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
  expect(parse(STATS, QUEUE)).toMatchObject({ civ: 'ROME', turn: 12, cities: 1, pop: 2, gold: 87, goldPer: 7, speed: 'standard', newTech: false, built: { UNIT_SCOUT: 1 }, making: [{ city: 'ROME', item: 'UNIT_SETTLER', left: 10 }] });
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
  for (const t of ['', HEAD, 'a,b\n1,2', HEAD + '\n망가진 줄']) expect(parse(t, t)).toBeNull();
});
test('로마가 아니어도 내 도시만 골라 읽는다', () => {
  const stats = [HEAD, ...[1, 2, 3, 4, 5].flatMap(t => [row(t, 'GRAN_COLOMBIA', t > 3 ? 2 : t > 1 ? 1 : 0), row(t, 'VIETNAM', t > 1 ? 1 : 0)])].join('\n');
  const q = [QHEAD, make(2, 'BOGOTA', 'UNIT_SCOUT', 6, 30), make(2, 'HA_NOI', 'UNIT_WARRIOR', 7, 40), make(3, 'HA_NOI', 'UNIT_BUILDER', 50, 50), make(4, 'BOGOTA', 'UNIT_SCOUT', 30, 30), make(4, 'CALI', 'BUILDING_MONUMENT', 2, 60), make(4, 'HA_NOI', 'UNIT_BUILDER', 9, 50), make(5, 'BOGOTA', 'UNIT_SLINGER', 5, 35), make(5, 'CALI', 'BUILDING_MONUMENT', 4, 60), make(5, 'HA_NOI', 'UNIT_BUILDER', 15, 50)].join('\n');
  const g = parse(stats, q); // 3턴에는 내 줄이 빠져서 하노이가 맨 앞이지만, 그래도 내 도시로 착각하지 않아요
  expect(g).toMatchObject({ civ: 'GRAN_COLOMBIA', cities: 2, built: { UNIT_SCOUT: 1 } }); expect(g.making.map(m => m.city)).toEqual(['BOGOTA', 'CALI']); expect(JSON.stringify(g)).not.toMatch(/HA_NOI|BUILDER|VIETNAM/);
  // 막 편 도시는 이름이 아직 확실하지 않아서 한 턴 기다려요. 연결 모드가 이름을 알려 주면 바로 읽어요.
  const two = [HEAD, row(1, 'EGYPT', 0), row(2, 'EGYPT', 1)].join('\n'), q2 = [QHEAD, make(2, 'RA_KEDET', 'UNIT_SCOUT', 6, 30)].join('\n');
  expect(parse(two, q2).making).toEqual([]); expect(parse(two, q2, ['LOC_CITY_NAME_RA_KEDET']).making).toHaveLength(1);
});
test('멀티플레이에서는 방장이 아니라 내 기록만 읽는다', async () => {
  const stats = [HEAD, row(8, 'EGYPT', 3, { gold: 999 }), row(8, 'KOREA', 1, { gold: 12 }), row(8, 'ROME', 2)].join('\n'), q = [QHEAD, make(8, 'RA_KEDET', 'UNIT_BUILDER', 6, 50), make(8, 'SEOUL', 'UNIT_SCOUT', 6, 30)].join('\n');
  const mine = parse(stats, q, ['LOC_CITY_NAME_SEOUL'], 'KOREA'); expect(mine).toMatchObject({ civ: 'KOREA', cities: 1, gold: 12 }); expect(mine.making.map(m => m.city)).toEqual(['SEOUL']); expect(JSON.stringify(mine)).not.toMatch(/EGYPT|999|KEDET/);
  expect(parse(stats, q, [], 'JAPAN')).toBeNull(); expect(parse([HEAD, row(8, 'KOREA', 3), row(8, 'KOREA', 1)].join('\n'), '', [], 'KOREA')).toBeNull(); // 같은 문명이 둘이면 누가 나인지 몰라요
  // 사람이 둘 이상인데 모드가 내 문명을 안 알려 줬으면 아무것도 안 읽어요
  const dir = tmp(), seat = n => ({ type: 'x', value: { SLOT_STATUS: { type: 'x', value: n } } }), config = (...s) => fs.writeFileSync(path.join(dir, 'GameCoreAppConfig.log'), 'Config x\r\n' + JSON.stringify(Object.fromEntries(s.map((n, i) => ['PLAYER_' + i, seat(n)]))) + '\r\n');
  expect(people(dir)).toBe(0); config(3, 1, 1, 2); expect(people(dir)).toBe(1); config(3, 3, 1, 2); expect(people(dir)).toBe(2);
  let who = ''; const got = [], id = watch(g => got.push(g.civ), [dir], 20, () => [], () => who); fs.writeFileSync(path.join(dir, 'Player_Stats.csv'), stats);
  await new Promise(r => setTimeout(r, 120)); expect(got).toEqual([]); who = 'KOREA'; await expect.poll(() => got).toEqual(['KOREA']); clearInterval(id);
});
test('패치 번호가 프로그램 버전과 같다', () => {
  const PATCH = new Function(fs.readFileSync('web/data/patch.js', 'utf8') + ';return PATCH')(), v = f => JSON.parse(fs.readFileSync(f, 'utf8')).version;
  expect(PATCH.version).toBe(v('package.json')); expect(v('package-lock.json')).toBe(v('package.json')); expect(PATCH.no).toBeGreaterThan(7);
});
test('파일이 바뀌면 다시 알려 준다', async () => {
  const dir = tmp(), f = path.join(dir, 'Player_Stats.csv'), got = [];
  const id = watch(g => got.push(g.turn), [dir], 30);
  fs.writeFileSync(f, [HEAD, row(5, 'ROME', 1)].join('\n')); await expect.poll(() => got).toEqual([5]);
  fs.appendFileSync(f, '\n' + row(6, 'ROME', 1)); await expect.poll(() => got).toEqual([5, 6]);
  clearInterval(id);
});
test('게임을 새로 켰는데 아직 판을 시작하지 않았으면, 지난번 기록은 안 읽는다', async () => {
  const dir = tmp(), f = path.join(dir, 'Player_Stats.csv'), got = [];
  fs.writeFileSync(f, HEAD + '\n' + row(40, 'ROME', 3)); const before = new Date(Date.now() - 3600e3); fs.utimesSync(f, before, before);
  fs.writeFileSync(path.join(dir, 'Lua.log'), ''); // 게임을 켜면 새로 생기는 파일이에요
  const id = watch(g => got.push(g.turn), [dir], 20); await new Promise(r => setTimeout(r, 120)); expect(got).toEqual([]);
  fs.writeFileSync(f, HEAD + '\n' + row(1, 'ROME', 1)); await expect.poll(() => got).toEqual([1]); clearInterval(id);
});
test('게임이 꺼져 있으면 지난 판 기록을 안 보여 주고, 켜져 있으면 바로 보여 준다', async () => {
  const make = (...answers) => { const sent = []; let i = 0; return { sent, ...gate((k, x) => sent.push([k, x]), async () => answers[Math.min(i++, answers.length - 1)]) }; };
  const old = { turn: 40 }, now = { turn: 1 };
  const off = make(false, true, false, false); // 꺼짐 → 켜짐 → 꺼짐
  off.tell('game', old); off.again(); expect(off.sent).toEqual([]); // 켜졌는지 알기 전에는 기다려요
  await off.check(); off.again(); expect(off.sent.filter(([, x]) => x)).toEqual([]); expect(off.last.game).toBeUndefined();
  await off.check(); expect(off.sent.filter(([, x]) => x)).toEqual([]); // 게임을 켰다고 옛날 기록이 살아나지 않아요
  await off.tell('game', now); expect(off.sent.at(-1)).toEqual(['game', now]);
  await off.check(); expect(off.sent.at(-1)).toEqual(['game', null]);
  await off.tell('game', now); expect(off.sent.at(-1)).toEqual(['game', null]); // 게임이 꺼지면서 마지막으로 적은 기록
  const on = make(true); on.tell('land', now); on.tell('game', now); await on.check(); expect(on.sent).toEqual([['land', now], ['game', now]]);
  const unknown = make(null); unknown.tell('game', now); await unknown.check(); expect(unknown.sent).toEqual([['game', now]]); // 확인을 못 하면 막지 않아요
  const missed = make(false); missed.tell('game', old); await missed.check(); await missed.tell('game', now); expect(missed.sent.at(-1)).toEqual(['game', now]); // 게임 이름이 달라도 새 기록이 생기면 켜진 거예요
});
test('게임이 켜지고 꺼지는 순간을 한 번씩만 알려 준다', async () => {
  const answers = [false, false, true, true, null, true, false, false], turns = []; const g = gate(() => {}, async () => answers.shift(), (on, was) => turns.push([on, was]));
  while (answers.length) await g.check();
  expect(turns).toEqual([[false, false], [true, false], [false, true]]); expect(g.on).toBe(false); // 잠깐 확인을 못 해도(null) 꺼진 걸로 안 봐요
});
test('켜져 있는 프로그램을 진짜로 찾아낸다', async () => {
  const [name, args] = process.platform === 'win32' ? ['ping', ['-n', '20', '127.0.0.1']] : ['sleep', ['20']], p = spawn(name, args, { stdio: 'ignore' });
  try { await expect.poll(() => isOn(name)).toBe(true); expect(await isOn('omt-no-such-game')).toBe(false); } finally { p.kill(); }
});
test('윈도우와 맥, 스팀판과 에픽판의 기록 폴더를 다 찾아본다', () => {
  const at = logDirs({ LOCALAPPDATA: 'L' }, 'H').map(f => f.split(path.sep).join('/'));
  for (const d of ["L/Firaxis Games/Sid Meier's Civilization VI/Logs", "L/Firaxis Games/Sid Meier's Civilization VI (Epic)/Logs", "H/Documents/My Games/Sid Meier's Civilization VI/Logs", "H/Library/Application Support/Sid Meier's Civilization VI/Firaxis Games/Sid Meier's Civilization VI/Logs"]) expect(at).toContain(d);
});

// ── 설치 파일과 자동 업데이트 ──
const { EventEmitter } = require('node:events');
const { updater, after } = require('../overlay/updater.js');
function fakeUpdater(o = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), a = new EventEmitter(), log = [], it = { free: false, looks: 0, note: path.join(dir, 'after.json'), log, a };
  a.checkForUpdates = () => { it.looks++; return Promise.resolve(); }; a.quitAndInstall = (...x) => log.push(['install', ...x]);
  it.u = updater(() => a, { packaged: true, platform: 'win32', app: '0.6.0', note: it.note, later: f => { it.again = f; }, tell: x => log.push(x.state), free: () => it.free, leave: on => log.push('leave ' + on), ...o }); return it;
}
test('새 버전은 조용히 받고, 게임을 하는 동안에는 안 바꾼다', () => {
  const t = fakeUpdater(); expect(t.looks).toBe(1); t.a.emit('update-available', { version: '0.7.0' }); t.a.emit('update-downloaded', { version: '0.7.0' });
  expect(t.log).toEqual(['down', 'ready']); t.u.idle(); expect(t.log).toHaveLength(2); t.again(); expect(t.looks).toBe(1); // 받아 둔 게 있으면 또 안 봐요
  t.free = true; t.u.idle(); t.u.idle(); expect(t.log.slice(2)).toEqual(['leave true', ['install', true, true]]); // 한 번만
  expect(after(t.note, '0.7.0')).toMatchObject({ show: false }); expect(after(t.note, '0.7.0')).toBe(null);
});
test('지금 바꾸기를 누르면 바꾸고 다시 보여 준다. 실패하면 쓰던 버전 그대로다', () => {
  const t = fakeUpdater(); t.u.install(true); expect(t.log).toEqual([]); // 받은 게 없으면 아무 일도 없어요
  t.a.emit('error', new Error('인터넷 없음')); expect(t.u.now().state).toBe('fail'); t.again(); expect(t.looks).toBe(2);
  t.a.emit('update-downloaded', { version: '0.7.0' }); t.u.install(true); expect(t.log.at(-1)).toEqual(['install', true, true]);
  t.a.emit('error', new Error('설치 실패')); expect(t.log.slice(-2)).toEqual(['leave false', 'fail']); expect(after(t.note, '0.6.0')).toBe(null); // 버전이 그대로면 평소처럼 창을 띄워요
  fs.writeFileSync(t.note, JSON.stringify({ show: false, from: '0.6.0', at: Date.now() - 3600e3 })); expect(after(t.note, '0.7.0')).toBe(null);
});
test('개발용으로 켰거나 맥이면 새 버전을 안 찾는다', () => {
  for (const [o, state] of [[{ packaged: false }, 'off'], [{ platform: 'darwin' }, 'manual']]) { const t = fakeUpdater(o); expect(t.looks).toBe(0); expect(t.u.now().state).toBe(state); }
});
test('테스트용과 운영용 프로그램은 이름, 설치 자리, 새 버전 받는 곳이 모두 다르다', () => {
  const load = target => { const was = process.env.TARGET; process.env.TARGET = target; delete require.cache[require.resolve('../overlay/builder.cjs')]; const c = require('../overlay/builder.cjs'); if (was === undefined) delete process.env.TARGET; else process.env.TARGET = was; return c; }, a = load('test'), b = load('prod');
  for (const f of [c => c.appId, c => c.productName, c => c.extraMetadata.name, c => c.publish.url, c => c.nsis.shortcutName, c => c.nsis.artifactName]) expect(f(a)).not.toBe(f(b));
  expect(b.publish.url).toMatch(/\/app-prod$/); expect(a.publish.url).toMatch(/\/app-test$/);
  // 지울 때 시작 목록에서 빼는 이름이 프로그램이 쓰는 이름과 같아야 해요
  const nsh = fs.readFileSync('overlay/installer.nsh', 'utf8'); expect(nsh).toContain(`"${b.productName}"`); for (const c of [a, b]) expect(nsh).toContain(`"${c.extraMetadata.name}-updater"`); for (const e of ['prod', 'test']) expect(nsh).toContain(`"one-more-turn-${e}"`); expect(fs.readFileSync('overlay/auto-start.js', 'utf8')).toContain('one-more-turn-');
});
test('설치 파일은 그 서버 확인이 끝난 다음에만 만든다', () => {
  const flow = f => fs.readFileSync(`.github/workflows/${f}.yml`, 'utf8');
  for (const [f, t] of [['2-test', 'test'], ['3-prod', 'prod']]) expect(flow(f).replace(/\r/g, '')).toMatch(new RegExp(`needs: ${t}\\n[\\s\\S]*_app\\.yml\\n    with: \\{ target: ${t} \\}`));
  expect(flow('1-dev')).not.toContain('_app.yml'); const app = flow('_app'); expect(app.indexOf('-setup.exe')).toBeGreaterThan(0); expect(app.indexOf('-setup.exe --clobber')).toBeLessThan(app.indexOf('latest.yml --clobber'));
  expect(flow('3-prod')).toMatch(/on:\s+workflow_dispatch/); // 운영은 사람이 누를 때만
});
