const { test, expect } = require('@playwright/test');
const AT = { prod: '/one-more-turn/', test: '/one-more-turn/test/', dev: '/one-more-turn/dev/' };

test.beforeEach(async ({ page }) => {
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); // 글꼴은 검사와 상관없어요
});
test.afterEach(async ({ page }) => expect(page.errors).toEqual([]));

// 화면의 버튼을 골고루 눌러 봐요
async function useEverything(page, at) {
  await page.goto(at);
  await page.click('nav a[href="#first"]');
  for (let i = 0; i < 3; i++) await page.click('.step .main');
  await page.click('#s-water-2'); await page.click('#s-land-1');
  await page.fill('#turn', '160');
  await page.click('nav a[href="#victory"]');
  await page.click('#a-sci-0'); await page.click('.rank button.main');
  await page.click('nav a[href="#guide"]'); await page.locator('.todo input').first().check();
  await page.click('nav a[href="#notes"]'); await page.fill('#draft', '메모'); await page.click('[data-act=add]');
  await page.click('header a'); await page.click('[data-act=askreset]'); await page.click('[data-act=reset]');
  await expect(page.locator('#turn')).toHaveValue('1');
}

test('서버마다 표시가 맞고, 운영에는 표시줄이 없다', async ({ page }) => {
  for (const [name, at] of Object.entries(AT)) {
    await page.goto(at);
    expect(await page.evaluate(() => window.ENV.name)).toBe(name);
    expect(await page.evaluate(() => window.ENV.real)).toBe(name === 'prod');
    await expect(page.locator('#envbar')).toBeVisible({ visible: name !== 'prod' });
  }
});

test('개발과 테스트에서 뭘 해도 운영 기록과 다른 앱 기록은 그대로다', async ({ page }) => {
  await page.goto('/ien-mate/');
  const before = { 'one-more-turn-v1': JSON.stringify({ turn: 77, notes: [{ turn: 7, text: '진짜 메모' }] }), 'ien-mate-progress': '소중한 공부 기록' };
  await page.evaluate(b => Object.entries(b).forEach(([k, v]) => localStorage.setItem(k, v)), before);
  await useEverything(page, AT.dev);
  await useEverything(page, AT.test);
  const after = await page.evaluate(() => ({ ...localStorage }));
  for (const k in before) expect(after[k]).toBe(before[k]);
  expect(Object.keys(after).sort()).toEqual(['ien-mate-progress', 'one-more-turn-dev-v1', 'one-more-turn-test-v1', 'one-more-turn-v1']);
  await page.goto(AT.prod);
  await expect(page.locator('#turn')).toHaveValue('77');
  await useEverything(page, AT.prod);
  expect(await page.evaluate(() => localStorage.getItem('ien-mate-progress'))).toBe(before['ien-mate-progress']);
});

test('글꼴 말고는 바깥으로 아무것도 보내지 않는다', async ({ page }) => {
  const out = [];
  page.on('request', r => { const h = new URL(r.url()).hostname; if (h !== '127.0.0.1' && !/^fonts\.(googleapis|gstatic)\.com$/.test(h)) out.push(r.url()); });
  for (const at of Object.values(AT)) await useEverything(page, at);
  expect(out).toEqual([]);
  expect(await page.evaluate(() => fetch('/one-more-turn/version.json').then(() => '보내짐', () => '막힘'))).toBe('막힘');
});

test('길잡이, 추천, 카드, 메모가 제대로 움직인다', async ({ page }) => {
  await page.goto(AT.prod + '#guide');
  await expect(page.locator('.todo li')).toHaveCount(3);
  await page.click('[data-step="10"]'); await expect(page.locator('#turn')).toHaveValue('10');
  await page.fill('#turn', '120'); await expect(page.locator('#stagename')).toHaveText('승리 방향 정하기');
  await page.click('nav a[href="#victory"]'); await expect(page.locator('.rank li')).toHaveCount(5);
  await page.click('#a-rel-2'); await expect(page.locator('.rank li.off')).toContainText('종교 승리');
  await page.click('#a-sci-0'); await expect(page.locator('.rank li').first()).toContainText('과학 승리');
  await page.click('.rank button.main'); await page.click('nav a[href="#guide"]'); await expect(page.locator('.todo li')).toHaveCount(3);
  await page.click('header a'); await page.selectOption('#ed', 'base');
  await page.click('nav a[href="#victory"]'); await expect(page.locator('.rank li')).toHaveCount(4);
  await page.click('nav a[href="#cards"]'); await page.fill('#q', '스파이'); await expect(page.locator('details')).toHaveCount(1);
  await page.click('nav a[href="#notes"]'); await page.fill('#draft', '<img src=x onerror=boom()>'); await page.click('[data-act=add]');
  await page.reload(); await expect(page.locator('.notes span')).toHaveText('<img src=x onerror=boom()>');
});

test('휴대폰에서 옆으로 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  for (const h of ['first', 'guide', 'victory', 'cards', 'notes', 'setup']) {
    await page.goto(AT.test + '#' + h);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});

test('카드와 길잡이 글에 빠진 곳이 없다', async ({ page }) => {
  await page.goto(AT.prod);
  const bad = await page.evaluate(() => {
    const b = [], ids = new Set();
    for (const c of CARDS) { if (ids.has(c.id)) b.push('이름 겹침 ' + c.id); ids.add(c.id); if (!CATS.includes(c.cat) || !c.t || !c.why || !c.do?.length) b.push('빠짐 ' + c.id); }
    CIV.stages.forEach((s, i) => { if (!s.todo.length || (i && s.from !== CIV.stages[i - 1].to + 1)) b.push('턴 구간 ' + s.id); });
    for (const [k, v] of Object.entries(VICTORY)) for (const p of ['mid', 'late', 'end']) if (v.tasks[p]?.length !== 2) b.push(k + p);
    return b;
  });
  expect(bad).toEqual([]);
});

test('처음 오면 첫 판 따라하기가 보이고, 끝까지 누르면 길잡이로 간다', async ({ page }) => {
  await page.goto(AT.prod);
  await expect(page.locator('.step h2')).toHaveText('새 게임 만들기');
  const n = await page.evaluate(() => STEPS.length);
  for (let i = 0; i < n; i++) await page.click('.step .main');
  await expect(page.locator('#turn')).toHaveValue('31');
  await expect(page.locator('.todo li')).toHaveCount(3);
  await page.goto(AT.prod); await expect(page.locator('.todo li')).toHaveCount(3);
});

test('고른 땅에 따라 안내가 바뀐다', async ({ page }) => {
  await page.goto(AT.prod + '#first');
  for (let i = 0; i < 3; i++) await page.click('.step .main');
  await page.click('#s-water-2'); await page.click('#s-land-2'); await page.click('#s-res-1'); await page.click('#s-mtn-0');
  await expect(page.locator('.order')).toContainText('정찰병 → 정찰병 → 개척자');
  await expect(page.locator('.order')).toContainText('목축업(Animal Husbandry) → 채광');
  await expect(page.locator('.side').first()).toContainText('다시 시작');
  await expect(page.locator('.road')).toContainText('과학 승리');
  await page.click('.step .main'); await expect(page.locator('.how')).toContainText('짙은 초록 칸을 찾아');
  await page.reload(); await expect(page.locator('.step h2')).toHaveText('첫 도시 펴기');
  await page.locator('button.w').first().click(); await expect(page.locator('#word')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('#word')).toBeHidden();
});

test('어떤 시작 땅을 골라도 안내에 빈 곳이 없다', async ({ page }) => {
  await page.goto(AT.prod);
  const bad = await page.evaluate(() => {
    const out = [], opt = k => [undefined, ...START[k].opts.keys()];
    const need = { '궁술(Archery)': '목축업(Animal Husbandry)', '문자(Writing)': '도예(Pottery)', '관개(Irrigation)': '도예(Pottery)' };
    for (const water of opt('water')) for (const land of opt('land')) for (const res of opt('res')) for (const mtn of opt('mtn')) for (const near of opt('near')) { for (const lv of ['easy', 'even', 'hard', 'top']) {
      const p = plan({ water, land, res, mtn, near }, lv), at = JSON.stringify({ water, land, res, mtn, near, lv });
      if (!p.build.includes('개척자') || p.build.length !== 5 || p.tech.length !== 5) out.push(at);
      p.tech.forEach((t, i) => { if (need[t] && !p.tech.slice(0, i).includes(need[t])) out.push(`${t} 순서 ${at}`); });
      for (const s of STEPS) for (const k of ['t', 'how', 'why']) { const v = typeof s[k] === 'function' ? s[k](p) : s[k]; if (!v || /undefined|null|NaN/.test(v)) out.push(s.id + k + at); }
    } }
    return out;
  });
  expect(bad).toEqual([]);
});

test('속도를 바꾸면 턴 숫자가, 난이도를 바꾸면 추천이 달라진다', async ({ page }) => {
  await page.goto(AT.prod + '#first');
  await page.click('.step .main');
  await expect(page.locator('.road')).toContainText('1~30턴');
  await page.selectOption('#speed', 'marathon'); await expect(page.locator('.road')).toContainText('1~90턴');
  await expect(page.locator('.road')).toContainText('91~300턴');
  await page.selectOption('#speed', 'online'); await expect(page.locator('.road')).toContainText('1~15턴');
  await expect(page.locator('.order')).toContainText('정찰병 → 투석병 → 개척자');
  await page.selectOption('#diff', 'deity'); await expect(page.locator('.order')).toContainText('정찰병 → 투석병 → 투석병');
  await expect(page.locator('.step')).toContainText('살아남는');
  await page.click('nav a[href="#cards"]'); await page.fill('#q', '불가사의'); await page.locator('summary').first().click();
  await expect(page.locator('#hits')).toContainText('신 난이도라면');
  for (const h of ['first', 'guide', 'victory', 'cards', 'setup']) { await page.goto(AT.prod + '#' + h); await expect(page.locator('#view')).not.toContainText(/[{}]/); }
});

test('지금 추천이 상황에 맞게 나오고, 세 개를 안 넘는다', async ({ page }) => {
  await page.goto(AT.prod);
  const r = await page.evaluate(() => {
    const base = { turn: 12, cities: 1, pop: 2, popTurns: 2, units: 2, improved: 0, techs: 1, civics: 1, newTech: false, newCivic: false, gold: 87, goldPer: 7, making: [{ city: 'ROME', item: 'UNIT_SETTLER', have: 21, need: 80, left: 10 }], built: { UNIT_SCOUT: 1 } };
    const ids = (o, c = {}) => coach({ ...base, ...o }, { r: 1, level: 'easy', p: plan({}), ...c }).map(x => x.id);
    return {
      real: ids({}), none: ids({ turn: 1, cities: 0, making: [], built: {} }), slow: ids({}, { r: 3 }), debt: ids({ gold: -5, goldPer: -3 })[0],
      wait: ids({ built: { UNIT_SCOUT: 1, UNIT_SETTLER: 1, UNIT_SLINGER: 1 }, making: [] })[0], done: ids({ built: { UNIT_SCOUT: 1, UNIT_SETTLER: 1, UNIT_SLINGER: 1 }, making: [], cities: 2 }),
      rich: ids({ gold: 210 }), calm: ids({ turn: 20, cities: 2, improved: 3, making: [], built: { UNIT_SLINGER: 1, UNIT_BUILDER: 1, UNIT_SETTLER: 1 } }),
    };
  });
  expect(r).toEqual({ real: ['slinger', 'soon'], none: ['found'], slow: ['soon'], debt: 'gold', wait: 'settle', done: ['ok'], rich: ['slinger', 'soon', 'buy'], calm: ['ok'] });
});
