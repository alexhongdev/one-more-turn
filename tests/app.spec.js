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
    STAGES.forEach((s, i) => { if (!s.todo.length || (i && s.from !== STAGES[i - 1].to + 1)) b.push('턴 구간 ' + s.id); });
    for (const k in CIVS) if (!CIV_NAMES[k] || CIVS[k].perks.length < 3 || Object.keys(VICTORY).some(v => !CIVS[k].vic[v]?.[1])) b.push('문명 ' + k);
    for (const w of WORDS) if (w.length < 3 || !/^[\x20-\x7e]+$/.test(w[2])) b.push('단어 ' + w[0]);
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
  await expect(page.locator('.order')).toContainText('정찰병(Scout) → 정찰병(Scout) → 개척자(Settler)');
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
      const p = plan({ water, land, res, mtn, near }, lv, near ? 'ROME' : 'MAYA'), at = JSON.stringify({ water, land, res, mtn, near, lv });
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
  await expect(page.locator('.order')).toContainText('정찰병(Scout) → 투석병(Slinger) → 개척자(Settler)');
  await page.selectOption('#diff', 'deity'); await expect(page.locator('.order')).toContainText('정찰병(Scout) → 투석병(Slinger) → 투석병(Slinger)');
  await expect(page.locator('.step')).toContainText('살아남는');
  await page.click('nav a[href="#cards"]'); await page.fill('#q', '불가사의'); await page.locator('summary').first().click();
  await expect(page.locator('#hits')).toContainText('신 난이도라면');
  for (const h of ['first', 'guide', 'victory', 'cards', 'setup']) { await page.goto(AT.prod + '#' + h); await expect(page.locator('#view')).not.toContainText(/[{}]/); }
});

test('지금 추천이 상황에 맞게 나오고, 세 개를 안 넘는다', async ({ page }) => {
  await page.goto(AT.prod);
  const r = await page.evaluate(() => {
    const base = { turn: 12, cities: 1, pop: 2, popTurns: 2, improved: 0, techs: 1, civics: 1, newTech: false, newCivic: false, gold: 87, goldPer: 7, making: [{ city: 'ROME', item: 'UNIT_SETTLER', left: 10 }], built: { UNIT_SCOUT: 1 } };
    const ids = (o, c = {}) => coach({ ...base, ...o }, { r: 1, level: 'easy', p: plan({}), ...c }).map(x => x.id);
    const live = { known: ['MINING'], settlers: 0, idle: [], full: [], sad: [], making: [], built: { UNIT_SCOUT: 1, UNIT_SLINGER: 1 } }; // 연결 모드가 켜져 있을 때
    const pick = (o, civ) => coach({ ...base, ...live, ...o }, { r: 1, level: 'easy', p: plan({}, 'easy', civ), land: { settle: [] } })[0].t;
    return {
      real: ids({}), none: ids({ turn: 1, cities: 0, making: [], built: {} }), slow: ids({}, { r: 3 }), debt: ids({ gold: -5, goldPer: -3 })[0],
      wait: ids({ built: { UNIT_SCOUT: 1, UNIT_SETTLER: 1, UNIT_SLINGER: 1 }, making: [] })[0], done: ids({ built: { UNIT_SCOUT: 1, UNIT_SETTLER: 1, UNIT_SLINGER: 1 }, making: [], cities: 2 }),
      rich: ids({ gold: 210 }), calm: ids({ turn: 20, cities: 2, improved: 3, making: [], built: { UNIT_SLINGER: 1, UNIT_BUILDER: 1, UNIT_SETTLER: 1 } }),
      capital: pick({ idle: [{ name: 'Bogota', capital: true }] }, 'GRAN_COLOMBIA'), second: pick({ cities: 2, idle: [{ name: 'Cali', capital: false }] }, 'GRAN_COLOMBIA'), roman: pick({ cities: 2, idle: [{ name: 'Ostia', capital: false }] }, 'ROME'),
      tech: pick({ noTech: true }, 'ROME'), full: pick({ full: [{ name: 'Bogota', pop: 5, housing: 5.5 }] }, 'GRAN_COLOMBIA'), sad: pick({ sad: [{ name: 'Bogota', amenity: -2 }] }, 'ROME'),
    };
  });
  expect(r).toEqual({
    real: ['slinger', 'soon'], none: ['found'], slow: ['soon'], debt: 'gold', wait: 'settle', done: ['ok'], rich: ['slinger', 'soon', 'buy'], calm: ['ok'],
    capital: 'Bogota에서 개척자를 만들어요', second: 'Cali에서 기념비를 만들어요', roman: 'Ostia에서 만들 걸 골라요', tech: '연구는 목축업(Animal Husbandry)', full: 'Bogota에 집이 모자라요', sad: 'Bogota 사람들이 불만이에요',
  });
});

test('어느 문명을 골라도 빈 곳이 없고, 로마 전용 얘기가 안 섞인다', async ({ page }) => {
  await page.goto(AT.prod + '#setup');
  const all = await page.locator('#civ option').evaluateAll(o => o.map(x => x.value)); expect(all.length).toBeGreaterThan(45);
  for (const civ of ['GRAN_COLOMBIA', 'EGYPT', 'ROME']) {
    await page.goto(AT.prod + '#setup'); await page.selectOption('#civ', civ);
    for (const turn of ['5', '45', '80', '120', '220']) for (const h of ['guide', 'victory', 'cards', 'first']) {
      await page.goto(AT.prod + '#' + h); await page.fill('#turn', turn);
      const text = await page.evaluate(() => document.querySelector('#view').textContent + document.querySelector('header').textContent + document.querySelector('#map').textContent);
      expect(text).not.toMatch(/undefined|null|NaN|\[object|\[[^\]]*\|/);
      if (civ !== 'ROME') expect(text.replace('처음이라면 로마(Rome)의 트라야누스(Trajan)가 제일 쉬워요', '')).not.toMatch(/로마|군단|목욕탕/);
    }
  }
  await page.goto(AT.prod + '#guide'); await expect(page.locator('.perks').first()).toContainText('공짜 기념비');
});

test('게임 언어가 영어면 영어 이름도 보이고, 한국어면 안 보인다', async ({ page }) => {
  await page.goto(AT.prod + '#first'); await expect(page.locator('.how')).toContainText('게임 생성(Create Game)');
  await page.click('nav a[href="#cards"]'); await page.fill('#q', 'barbarian'); await expect(page.locator('details').first()).toContainText('야만인(Barbarian)');
  await page.fill('#q', '개척자'); await page.locator('summary').first().click(); await page.locator('details[open] button.w').first().click(); await expect(page.locator('#word b')).toContainText('(');
  await page.click('[data-act=noword]'); await page.click('header a'); await page.selectOption('#lang', 'ko');
  await page.click('nav a[href="#first"]'); await expect(page.locator('.how')).toContainText('게임 생성을'); await expect(page.locator('.how')).not.toContainText('Create Game');
  await expect(page.locator('.order')).toContainText('정찰병 → 투석병');
});

// ── 게임과 연결됐을 때의 화면 (진짜 프로그램 대신 흉내) ──
const { world, play } = require('./fake-game.js');
const { reader } = require('../overlay/link-reader.js');
const see = async w => { const g = await play(world(w)), r = reader(); for (const l of await g.lines()) r.line(l); g.close(); return r.state; };
const LAND = { rows: [...Array(5).fill('g'.repeat(20)), 'gggggggggggggoggggg' + 'g', ...Array(6).fill('g'.repeat(20))], see: [[10, 6, 3]], tiles: { '10,5': { resource: 'RESOURCE_COTTON' } } }; // (13,6) 에 호수
async function overlay(page) {
  await page.addInitScript(() => {
    window.modState = 'none';
    window.overlay = { onGame: f => { window.sendGame = f; }, onLand: f => { window.sendLand = f; }, fold() {}, close() {}, mod: a => { if (a === 'install') window.modState = 'ok'; if (a === 'remove') window.modState = 'none'; return Promise.resolve(window.modState); } };
  });
  await page.setViewportSize({ width: 360, height: 720 }); await page.goto(AT.prod);
}

test('땅 읽기는 버튼을 눌러야 켜지고, 연결되면 안내가 사라진다', async ({ page }) => {
  await overlay(page);
  await expect(page.locator('#linkbox')).toContainText('땅도 자동으로 봐 드릴까요?');
  await page.click('[data-mod=install]'); await expect(page.locator('#linkbox')).toContainText('추가 콘텐츠(Additional Content)');
  await page.evaluate(s => window.sendLand(s), await see({ ...LAND, me: { units: [{ type: 'SETTLER', x: 10, y: 6, left: 2, max: 2 }] } }));
  await expect(page.locator('#linkbox')).toBeEmpty(); await expect(page.locator('#link')).toContainText('땅도 보는 중');
  await page.goto(AT.prod + '#setup'); await expect(page.locator('#view .linkbox')).toContainText('자동으로 보고 있어요');
  await page.click('[data-mod=remove]'); await expect(page.locator('#view .linkbox')).toContainText('모드를 뺐어요');
  await page.reload(); await expect(page.locator('#view .linkbox')).toBeVisible();
});
test('나중에를 누르면 다시 안 묻고, 설정에서는 언제든 켤 수 있다', async ({ page }) => {
  await overlay(page); await page.click('[data-mod=later]'); await expect(page.locator('#linkbox')).toBeEmpty();
  await page.reload(); await expect(page.locator('.step')).toBeVisible(); await expect(page.locator('#linkbox')).toBeEmpty();
  await page.goto(AT.prod + '#setup'); await page.click('#view [data-mod=install]'); await expect(page.locator('#view .linkbox')).toContainText('한 번만 켜면');
});
test('땅을 보고 개척자 자리를 지도와 함께 알려 주고, 게임을 따라 바로 바뀐다', async ({ page }) => {
  await overlay(page);
  const send = async w => page.evaluate(s => window.sendLand(s), await see(w)), live = page.locator('#live');
  await send({ ...LAND, me: { units: [{ type: 'SETTLER', x: 10, y: 6, left: 2, max: 2 }] } });
  await expect(live.locator('b').first()).toHaveText('개척자(Settler)를 오른쪽으로 2칸 옮겨서 도시를 펴요');
  await expect(live.locator('.lm svg')).toHaveCount(1); await expect(live.locator('.lm polygon[fill="#f2b632"]')).toHaveCount(1);
  await expect(page.locator('#sub')).toContainText('그란 콜롬비아'); await expect(page.locator('.step h2')).toHaveText('첫 도시 펴기'); await expect(page.locator('.how')).toContainText('오른쪽으로 2칸');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  // 옮긴 다음
  await send({ ...LAND, me: { units: [{ type: 'SETTLER', x: 12, y: 6, left: 0, max: 2 }] } }); await expect(live.locator('b').first()).toHaveText('지금 자리에 바로 도시를 펴요');
  // 도시를 편 다음: 생산과 연구를 차례로
  const city = { key: 'LOC_CITY_NAME_BOGOTA', name: 'Bogotá', x: 12, y: 6, pop: 1, housing: 5, amenity: 1, capital: true };
  await send({ ...LAND, me: { cities: [city] } }); await expect(live.locator('b')).toHaveText(['Bogotá에서 정찰병(Scout)을 만들어요', /^연구는 /]);
  await send({ ...LAND, turn: 2, me: { cities: [{ ...city, making: 'UNIT_SCOUT', turns: 5 }], tech: 'TECH_POTTERY', gold: 12, goldPer: 5 } });
  await expect(live.locator('.now')).toHaveText('Bogotá: 정찰병(Scout) 5턴 · 인구 1 · 골드 12 (+5)'); await expect(page.locator('#turn')).toHaveValue('2');
  await expect(page.locator('.step h2')).toHaveText('정찰병(Scout)은 자동으로 보내기');
});
test('새 판을 시작하면 지난 판 체크가 저절로 비워지고, 메모는 남는다', async ({ page }) => {
  await overlay(page);
  const old = { turn: 60, civ: 'ROME', cities: 3, pop: 9, popTurns: 1, improved: 3, techs: 9, civics: 5, gold: 90, goldPer: 8, making: [], built: {} };
  await page.evaluate(g => window.sendGame(g), old); await page.click('nav a[href="#notes"]'); await page.fill('#draft', '남을 메모'); await page.click('[data-act=add]');
  await page.click('nav a[href="#guide"]'); await page.locator('.todo input').last().check(); expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage['one-more-turn-v1']).done).length)).toBe(1);
  await page.evaluate(g => window.sendGame({ ...g, turn: 1, cities: 0, civ: 'GRAN_COLOMBIA' }), old);
  const now = await page.evaluate(() => JSON.parse(localStorage['one-more-turn-v1'])); expect(now).toMatchObject({ done: {}, civ: 'GRAN_COLOMBIA', turn: 1 }); expect(now.notes).toHaveLength(1);
});
test('카드를 읽는 중에 게임 소식이 와도 카드가 안 닫힌다', async ({ page }) => {
  await overlay(page); await page.click('nav a[href="#cards"]'); await page.locator('summary').first().click();
  await page.evaluate(s => window.sendLand(s), await see({ ...LAND, me: { units: [{ type: 'SETTLER', x: 10, y: 6, left: 2, max: 2 }] } }));
  await expect(page.locator('#link')).toContainText('땅도 보는 중'); await expect(page.locator('details').first()).toHaveAttribute('open', '');
});
