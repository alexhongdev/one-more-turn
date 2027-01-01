// 오버레이 프로그램을 실제로 켜서, 가짜 게임 기록을 읽는지 봐요.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

test('게임 위에 뜨고, 기록이 바뀌면 턴이 따라온다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-')), log = path.join(dir, 'Player_Stats.csv');
  const head = 'Game Turn, Player, Num Cities, YIELDS: Science, Culture\n';
  fs.writeFileSync(log, head + '44, CIVILIZATION_ROME, 3, 12, 9\n44, CIVILIZATION_EGYPT, 4, 8, 9\n');
  const app = await _electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), path.resolve('overlay/main.js')], env: { ...process.env, CIV6_LOGS: dir, OMT_DATA: path.join(dir, 'data') } });
  const page = await app.firstWindow();
  await expect(page.locator('#link')).toHaveText('게임과 연결됨');
  await expect(page.locator('#turn')).toHaveValue('44');
  await expect(page.locator('#stagename')).toHaveText('로마답게 넓히기');
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isAlwaysOnTop())).toBe(true);
  if (process.platform === 'darwin') expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisibleOnAllWorkspaces())).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, omitBackground: true });
  fs.appendFileSync(log, '45, CIVILIZATION_ROME, 4, 12, 9\n');
  await expect(page.locator('#turn')).toHaveValue('45', { timeout: 8000 });
  await expect(page.locator('.side').first()).toContainText('지금 4개');
  await page.click('nav a[href="#first"]'); await page.locator('.all li button').last().scrollIntoViewIfNeeded();
  await expect(page.locator('[data-win=close]')).toBeInViewport();
  if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
  await page.click('[data-win=fold]');
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize()[1])).toBeLessThan(120);
  await app.close();
});
