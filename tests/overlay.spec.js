// 오버레이 프로그램을 실제로 켜서, 가짜 게임 기록을 읽는지 봐요.
const { test, expect, _electron } = require('@playwright/test');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { world, play } = require('./fake-game.js');
// CIV6_EXE: 이 이름의 프로그램이 켜져 있으면 게임이 켜진 걸로 봐요. 오버레이 자신(electron)은 늘 켜져 있어요.
const open = (dir, env = {}, more = []) => _electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), path.resolve('overlay/main.js'), ...more], env: { ...process.env, CIV6_LOGS: dir, CIV6_EXE: 'electron', CIV6_HOME: path.join(dir, 'game'), OMT_DATA: path.join(dir, 'data'), ...env } });

test('모드를 넣고 게임을 켜면, 땅을 보고 개척자 자리를 바로 알려 준다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), log = path.join(dir, 'Lua.log'); fs.mkdirSync(path.join(dir, 'game'));
  const app = await open(dir), page = await app.firstWindow(), live = page.locator('#live');
  // 버튼을 누르기 전에는 게임 폴더에 아무것도 안 넣어요
  await expect(page.locator('#linkbox')).toContainText('땅도 자동으로 봐 드릴까요?'); expect(fs.readdirSync(path.join(dir, 'game'))).toEqual([]);
  await page.click('[data-mod=install]'); await expect(page.locator('#linkbox')).toContainText('Fate 6 Link');
  const file = path.join(dir, 'game', 'Mods', 'one-more-turn-link', 'UI', 'OneMoreTurnLink.lua'); expect(fs.readFileSync(file, 'utf8')).toBe(fs.readFileSync(path.resolve('mod/one-more-turn-link/UI/OneMoreTurnLink.lua'), 'utf8'));
  // 그 모드를 가짜 게임에서 진짜로 돌리고, 적은 줄을 게임처럼 Lua.log 에 이어 써요
  const land = { rows: ['gggggggggggggggggggg', 'ggggffggggggggPPgggg', 'ggggPgg^gggpgggGpggg', 'gggggpgPggggogggpggg', 'ggggggfgggppgggGgggg', 'gggggggggggggggggggg', 'gggggggggggggggggggg', 'gggggggggggggggggggg'], see: [[9, 4, 3], [12, 4, 2]], tiles: { '12,5': { resource: 'RESOURCE_COTTON' }, '10,5': { resource: 'RESOURCE_STONE' } } };
  const unit = (type, x, left = 3) => ({ type, x, y: 4, left, max: 3 });
  const game = await play(world({ ...land, me: { units: [unit('SETTLER', 9), unit('WARRIOR', 8)] } })), write = async () => fs.appendFileSync(log, (await game.lines()).join('\r\n') + '\r\n');
  await write();
  await expect(live).toContainText('개척자(Settler)를 오른쪽으로 2칸 옮겨서 도시를 펴요', { timeout: 8000 }); await expect(live).toContainText('이번 턴에 바로 펼 수 있어요'); await expect(live.locator('.lm svg')).toBeVisible();
  await expect(page.locator('#link')).toContainText('땅도 보는 중'); await expect(page.locator('#linkbox')).toBeEmpty();
  if (process.env.SHOT3) await page.screenshot({ path: process.env.SHOT3 });
  await game.change(world({ ...land, me: { units: [unit('SETTLER', 11, 1), unit('WARRIOR', 8)] } }), 'fire("UnitMoveComplete", 0, 1, 11, 4)'); await write(); await expect(live).toContainText('지금 자리에 바로 도시를 펴요', { timeout: 8000 });
  await game.change(world({ ...land, me: { units: [unit('WARRIOR', 8)], cities: [{ key: 'LOC_CITY_NAME_BOGOTA', name: 'Bogotá', x: 11, y: 4, pop: 1, housing: 5, amenity: 1, capital: true }] } }), 'fire("CityAddedToMap", 0, 1, 11, 4)'); await write(); await expect(live).toContainText('Bogotá에서 정찰병(Scout)을 만들어요', { timeout: 8000 });
  expect(await game.cheats()).toBe('');
  await app.close();
});

test('게임 위에 뜨고, 기록이 바뀌면 턴이 따라온다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), log = path.join(dir, 'Player_Stats.csv');
  const q = path.join(dir, 'City_BuildQueue.csv');
  const head = 'Game Turn, Player, Num Cities, Population, Techs, Civics, Land Units, corps, Armies, Naval Units, TILES: Owned, Improved, BALANCE: Gold, Faith, YIELDS: Science, Culture, Gold, Faith, Production, Food\n';
  const row = (t, who, c) => `${t}, CIVILIZATION_${who}, ${c}, 2, 1, 1, 2, 0, 0, 0, 9, 0, 87, 0, 3, 3, 7, 0, 6, 6\n`;
  fs.writeFileSync(log, head + row(12, 'ROME', 1) + row(12, 'EGYPT', 3));
  fs.writeFileSync(q, 'Game Turn, City, Production Added, Current Item, Current Production, Production Needed, Overflow\n9, LOC_CITY_NAME_ROME, 5.0, UNIT_SCOUT, 33.0, 30, 3.0\n12, LOC_CITY_NAME_ROME, 6.0, UNIT_SETTLER, 21.0, 80, 0.0\n');
  const app = await open(dir), page = await app.firstWindow();
  await expect(page.locator('#link')).toHaveText('게임과 연결됨');
  await expect(page.locator('#turn')).toHaveValue('12');
  await expect(page.locator('#live')).toContainText('투석병(Slinger)을 먼저');
  await expect(page.locator('#live')).toContainText('약 10턴 뒤');
  await expect(page.locator('.step h2')).not.toHaveText('새 게임 만들기'); // 지나간 단계는 저절로 넘어가요
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isAlwaysOnTop())).toBe(true);
  if (process.platform === 'darwin') expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisibleOnAllWorkspaces())).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, omitBackground: true });
  fs.appendFileSync(log, row(45, 'ROME', 3));
  await expect(page.locator('#turn')).toHaveValue('45', { timeout: 8000 });
  await expect(page.locator('#live h2')).toContainText('45턴');
  await page.click('nav a[href="#guide"]');
  await expect(page.locator('.todo li').first()).toContainText('자동 확인');
  await expect(page.locator('.todo input').first()).toBeChecked();
  await page.click('nav a[href="#first"]'); await page.locator('.all li button').last().scrollIntoViewIfNeeded();
  await expect(page.locator('[data-win=close]')).toBeInViewport();
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  // 창 옮기기: 마우스가 (200, 90) 움직이면 창도 그만큼 움직이고, 크기는 그대로예요
  const at = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds()), from = await at();
  const area = () => app.evaluate(({ BrowserWindow, screen }) => screen.getDisplayMatching(BrowserWindow.getAllWindows()[0].getBounds()).bounds);
  const mouse = (x, y) => app.evaluate(({ screen }, p) => { screen.getCursorScreenPoint = () => p; }, { x, y });
  await mouse(500, 300); await page.evaluate(() => { window.overlay.drag('start'); }); await expect.poll(async () => { await mouse(300, 300); await page.evaluate(() => window.overlay.drag('move')); return (await at()).x; }).toBe(from.x - 200);
  // 화면 끝까지 밀어도 창 전체가 화면 안에 남아요
  const d = await area(), push = async (x, y) => { await mouse(x, y); await page.evaluate(() => window.overlay.drag('move')); }, edge = async (x, y, want) => { await push(x, y); await expect.poll(async () => { const b = await at(); return [b.x - d.x, b.y - d.y, d.x + d.width - b.x - b.width, d.y + d.height - b.y - b.height, b.width, b.height]; }).toEqual(want); };
  const W = d.width - from.width, H = d.height - from.height, far = 9000;
  // 맥은 어떤 창도 맨 위 메뉴 막대를 못 덮어요. 그래서 메뉴 막대 바로 아래가 제일 위예요
  const top = process.platform === 'darwin' ? await app.evaluate(({ BrowserWindow, screen }) => { const s = screen.getDisplayMatching(BrowserWindow.getAllWindows()[0].getBounds()); return s.workArea.y - s.bounds.y; }) : 0;
  await app.evaluate(({ screen }, b) => { screen.getDisplayNearestPoint = () => ({ bounds: b }); }, d); // 마우스를 아무리 멀리 밀어도 같은 화면
  await edge(-far, -far, [0, top, W, H - top, from.width, from.height]); await edge(far, far, [W, H, 0, 0, from.width, from.height]); await edge(far, -far, [W, top, 0, H - top, from.width, from.height]);
  await push(300, 300 + Math.min(90, H)); await expect.poll(async () => (await at()).x).toBe(from.x - 200);
  await page.evaluate(() => window.overlay.drag('end')); const to = await at(); expect(to).toMatchObject({ width: from.width, height: from.height });
  await expect.poll(() => JSON.parse(fs.readFileSync(path.join(dir, 'data', 'window.json'), 'utf8')).x).toBe(to.x);
  const tall = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize()[1]); expect(tall).toBeGreaterThan(300);
  await page.click('[data-win=fold]');
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize()[1])).toBeLessThan(120);
  // 맨 아래에 접어 둔 창을 펴도 화면 밖으로 안 나가요
  await app.evaluate(({ BrowserWindow }, y) => BrowserWindow.getAllWindows()[0].setPosition(100, y), d.y + d.height - 92); await page.click('[data-win=fold]');
  await expect.poll(async () => { const b = await at(); return b.height === tall && b.y + b.height <= d.y + d.height && b.y >= d.y; }).toBe(true); await page.click('[data-win=fold]');
  await expect.poll(async () => (await at()).height).toBeLessThan(120);
  await app.close();
  expect(JSON.parse(fs.readFileSync(path.join(dir, 'data', 'window.json'), 'utf8')).height).toBe(tall); // 접은 채 꺼도 다음에는 원래 크기로 열려요
});

test('게임이 꺼져 있으면 지난 판을 안 보여 주고, 켜면 연결되고, 끄면 다시 기다린다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), log = path.join(dir, 'Player_Stats.csv'), exe = path.join(dir, `omt-civ-${process.pid}${process.platform === 'win32' ? '.exe' : ''}`);
  const row = (t, c) => `${t}, CIVILIZATION_ROME, ${c}, 2, 1, 1, 2, 0, 0, 0, 9, 0, 87, 0, 3, 3, 7, 0, 6, 6\n`;
  const head = 'Game Turn, Player, Num Cities, Population, Techs, Civics, Land Units, corps, Armies, Naval Units, TILES: Owned, Improved, BALANCE: Gold, Faith, YIELDS: Science, Culture, Gold, Faith, Production, Food\n';
  fs.writeFileSync(log, head + row(45, 3)); 
  const [from, args] = process.platform === 'linux' ? ['/bin/sleep', ['120']] : [process.execPath, ['-e', 'setTimeout(() => {}, 120000)']]; fs.copyFileSync(from, exe); // 가짜 게임 프로그램
  const app = await open(dir, { CIV6_EXE: path.basename(exe, '.exe') }), page = await app.firstWindow(), link = page.locator('#link'); let game;
  try {
    await page.waitForTimeout(4000); await expect(link).toHaveText('문명 6을 기다리는 중'); await expect(page.locator('#live')).toBeHidden(); await expect(page.locator('#turn')).not.toHaveValue('45');
    game = spawn(exe, args, { stdio: 'ignore' }); await page.waitForTimeout(500);
    fs.writeFileSync(log, head + row(1, 1)); await expect(link).toHaveText('게임과 연결됨', { timeout: 15000 }); await expect(page.locator('#live h2')).toContainText('1턴');
    await page.waitForTimeout(11000); await expect(link).toHaveText('게임과 연결됨'); // 켜진 걸 한 번 확인할 시간
    game.kill(); await expect(link).toHaveText('문명 6을 기다리는 중', { timeout: 20000 }); await expect(page.locator('#live')).toBeHidden();
  } finally { game?.kill(); await app.close(); }
});

test('문명 6을 켜면 창이 나오고, 끄면 들어가서 다시 기다린다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), log = path.join(dir, 'Lua.log'), exe = path.join(dir, `omt-auto-${process.pid}${process.platform === 'win32' ? '.exe' : ''}`), login = path.join(dir, 'data', 'login.json');
  const [from, args] = process.platform === 'linux' ? ['/bin/sleep', ['120']] : [process.execPath, ['-e', 'setTimeout(() => {}, 120000)']]; fs.copyFileSync(from, exe); fs.mkdirSync(path.join(dir, 'data')); fs.writeFileSync(login, '{}');
  const app = await open(dir, { CIV6_EXE: path.basename(exe, '.exe') }, ['--wait']); let game;
  const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), keys = () => app.evaluate(() => global.took || 0);
  const start = turn => { game = spawn(exe, args, { stdio: 'ignore' }); fs.writeFileSync(log, `X: OMT|1|S|0|on\nX: OMT|1|B|1|${turn}\nX: OMT|1|G|1|civ=CIVILIZATION_KOREA;speed=GAMESPEED_STANDARD\nX: OMT|1|E|1|1\n`); };
  try {
    // 컴퓨터를 켠 것처럼: 창도 단축키도 없이 기다려요
    // 단축키는 이 컴퓨터의 진짜 오버레이가 이미 쓰고 있을 수 있어서, 달라고 한 횟수를 세요
    await app.evaluate(({ globalShortcut }) => { const { register, unregisterAll } = globalShortcut; global.took = 0; globalShortcut.register = (...a) => { global.took++; return register.apply(globalShortcut, a); }; globalShortcut.unregisterAll = () => { global.took = 0; unregisterAll.call(globalShortcut); }; });
    await new Promise(r => setTimeout(r, 3500)); expect(await windows()).toBe(0); expect(await keys()).toBe(0);
    start(7); await expect.poll(windows, { timeout: 15000 }).toBe(1); let page = app.windows().at(-1) || await app.waitForEvent('window'); await expect(page.locator('#link')).toContainText('게임과 연결됨', { timeout: 10000 }); await expect(page.locator('#turn')).toHaveValue('7'); expect(await keys()).toBe(2);
    await page.click('[data-win=setup]'); await expect(page.locator('#with-game')).toBeChecked();
    // 시작 화면으로 나가면 처음 상태
    fs.appendFileSync(log, 'X: OMT|1|S|0|end\n'); await expect(page.locator('#turn')).toHaveValue('1'); await expect(page.locator('#link')).toHaveText('문명 6을 기다리는 중');
    // 게임을 끄면 창이 들어가고 프로그램은 남아 있어요
    game.kill(); await expect.poll(windows, { timeout: 20000 }).toBe(0); expect(await keys()).toBe(0);
    // 닫기를 눌러도 꺼지지 않고 다음 게임을 기다려요
    start(9); const next = app.waitForEvent('window', { timeout: 15000 }); page = await next; await expect(page.locator('#turn')).toHaveValue('9', { timeout: 10000 }); await page.click('[data-win=close]').catch(() => {}); await expect.poll(windows).toBe(0); expect(app.process().exitCode).toBe(null);
  } finally { game?.kill(); await app.close(); }
});
test('자동으로 켜짐을 끄면 시작 목록에서 빠지고, 닫기가 프로그램을 완전히 끈다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), login = path.join(dir, 'data', 'login.json'), app = await open(dir), page = await app.firstWindow();
  await page.click('[data-win=setup]'); const box = page.locator('#with-game'); await expect(box).not.toBeChecked(); expect(fs.existsSync(login)).toBe(false); // 누르기 전에는 아무것도 등록하지 않아요
  await box.check(); await expect.poll(() => fs.existsSync(login)).toBe(true); await page.selectOption('#size', '1.3'); await expect.poll(() => page.evaluate(() => innerWidth)).toBeLessThan(300);
  await page.click('[data-win=fold]'); const height = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds().height); await expect.poll(height).toBe(120); await page.click('[data-win=fold]'); await expect.poll(height).toBeGreaterThan(300);
  if (process.env.SHOT4) await page.screenshot({ path: process.env.SHOT4 });
  await box.uncheck(); await expect.poll(() => fs.existsSync(login)).toBe(false); const gone = new Promise(r => app.process().once('exit', r)); await page.click('[data-win=close]').catch(() => {}); await gone;
});
