// 진짜 서버에 올린 뒤, 그 주소를 열어 보고 확인해요. 새 브라우저라서 실제 사용자 기록은 건드리지 않아요.
const { test, expect } = require('@playwright/test');
const { LIVE_URL, LIVE_SERVER, LIVE_COMMIT } = process.env;

test('올린 서버가 새 버전으로 잘 열린다', async ({ page, request }) => {
  test.skip(!LIVE_URL, '서버 주소가 있을 때만 해요');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await expect.poll(async () => { const r = await request.get(`${LIVE_URL}version.json?t=${Date.now()}`); return r.ok() ? (await r.json()).commit : ''; }, { timeout: 360000, intervals: [5000] }).toBe(LIVE_COMMIT);
  await page.goto(`${LIVE_URL}?t=${Date.now()}#guide`);
  expect(await page.evaluate(() => window.ENV.name)).toBe(LIVE_SERVER);
  await expect(page.locator('.todo li')).toHaveCount(3);
  if (LIVE_SERVER !== 'prod') {
    await page.fill('#turn', '120'); await page.click('nav a[href="#victory"]'); await page.click('#a-sci-0');
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([`one-more-turn-${LIVE_SERVER}-v1`]);
  }
  expect(errors).toEqual([]);
});
