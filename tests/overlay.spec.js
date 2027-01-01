// 오버레이 프로그램을 실제로 켜서, 가짜 게임 기록을 읽는지 봐요.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

test('게임 위에 뜨고, 기록이 바뀌면 턴이 따라온다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), log = path.join(dir, 'Player_Stats.csv');
  const q = path.join(dir, 'City_BuildQueue.csv');
  const head = 'Game Turn, Player, Num Cities, Population, Techs, Civics, Land Units, corps, Armies, Naval Units, TILES: Owned, Improved, BALANCE: Gold, Faith, YIELDS: Science, Culture, Gold, Faith, Production, Food\n';
  const row = (t, who, c) => `${t}, CIVILIZATION_${who}, ${c}, 2, 1, 1, 2, 0, 0, 0, 9, 0, 87, 0, 3, 3, 7, 0, 6, 6\n`;
  fs.writeFileSync(log, head + row(12, 'ROME', 1) + row(12, 'EGYPT', 3));
  fs.writeFileSync(q, 'Game Turn, City, Production Added, Current Item, Current Production, Production Needed, Overflow\n9, LOC_CITY_NAME_ROME, 5.0, UNIT_SCOUT, 33.0, 30, 3.0\n12, LOC_CITY_NAME_ROME, 6.0, UNIT_SETTLER, 21.0, 80, 0.0\n');
  const app = await _electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), path.resolve('overlay/main.js')], env: { ...process.env, CIV6_LOGS: dir, OMT_DATA: path.join(dir, 'data') } });
  const page = await app.firstWindow();
  await expect(page.locator('#link')).toHaveText('게임과 연결됨');
  await expect(page.locator('#turn')).toHaveValue('12');
  await expect(page.locator('#live')).toContainText('투석병을 먼저');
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
  await page.click('[data-win=fold]');
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize()[1])).toBeLessThan(120);
  await app.close();
});
