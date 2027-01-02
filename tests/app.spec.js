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
    for (const k in CIV_NAMES) { const c = CIVS[k]; if (!c || c.perks.length < 2 || c.perks.some(p => p.length !== 2 || !p[1]) || !Object.keys(c.vic).length || Object.entries(c.vic).some(([v, x]) => !VICTORY[v] || typeof x[0] !== 'number' || !x[1])) b.push('문명 ' + k); }
    for (const k in CIVS) if (!CIV_NAMES[k]) b.push('모르는 문명 ' + k);
    for (const k of ['ROME', 'GRAN_COLOMBIA']) if (CIVS[k].perks.length < 3 || Object.keys(VICTORY).some(v => !CIVS[k].vic[v]?.[1])) b.push('문명 ' + k);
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
  // 나머지 문명도 설명이 저마다 다르고 빈 곳이 없어요
  const seen = new Set(), key = 'one-more-turn-v1';
  for (const civ of all) {
    await page.evaluate(([k, c]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage[k] || '{}'), civ: c })), [key, civ]); await page.reload();
    const text = await page.evaluate(() => document.querySelector('#view').textContent), own = await page.locator('.perks').first().textContent();
    expect(text).not.toMatch(/undefined|null|NaN|\[object|\[[^\]]*\|/); if (civ !== 'ROME') expect(text).not.toMatch(/로마|군단|목욕탕/); seen.add(own);
  }
  expect(seen.size).toBe(all.length);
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
    window.overlay = { onGame: f => { window.sendGame = f; }, onLand: f => { window.sendLand = f; }, fold() {}, close() {}, size: n => { window.zoomed = n; }, auto: a => { if (a !== 'state') (window.autos ||= []).push(window.autoState = a); return Promise.resolve(window.autoState || 'off'); }, drag: w => (window.drags ||= []).push(w), mod: a => { if (a === 'install') window.modState = 'ok'; if (a === 'remove') window.modState = 'none'; return Promise.resolve(window.modState); } };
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
const SETTLER = { type: 'SETTLER', x: 10, y: 6, left: 2, max: 2 };
test('전부 랜덤으로 시작해도 문명, 승리, 설정이 저절로 맞는다', async ({ page }) => {
  await overlay(page); const send = async w => page.evaluate(s => window.sendLand(s), await see(w)), me = { units: [SETTLER] };
  await send({ ...LAND, civ: 'KOREA', speed: 'ONLINE', me, last: 250 });
  await expect(page.locator('#auto-set')).toHaveText('한국 · 왕자 · 온라인 속도 · 추천 승리: 과학 승리'); await expect(page.locator('.match')).toHaveCount(0);
  // 과학 승리를 꺼 둔 판이면 다른 걸 추천하고, 켜진 모드도 알려 줘요
  await send({ ...LAND, civ: 'KOREA', me, last: 200, multiplayer: true, victories: ['CULTURE', 'CONQUEST', 'SCORE'], settings: { GAMEMODE_HEROES: true, GAMEMODE_TREE_RANDOMIZER: true, GAME_NO_BARBARIANS: true } });
  await expect(page.locator('#auto-set')).toContainText(/추천 승리: (문화|지배) 승리/); await expect(page.locator('#link')).toContainText('멀티');
  const box = page.locator('.match'); for (const t of ['사람과 하는 판', '과학 승리, 종교 승리, 외교 승리. 추천에서 뺐어요', '200턴에 끝나는 짧은 판', '야만인이 없는 판', '영웅 및 전설 모드(Heroes & Legends)', '연구 순서가 판마다 섞여요']) await expect(box).toContainText(t);
  await page.click('nav a[href="#victory"]'); await expect(page.locator('.rank li')).toHaveCount(2); expect(await page.locator('.rank').textContent()).not.toContain('과학 승리');
  // 점수 승리만 켠 판
  await send({ ...LAND, civ: 'KOREA', me, victories: ['SCORE'] }); await page.click('nav a[href="#first"]'); await page.click('nav a[href="#victory"]'); await expect(page.locator('#view')).toContainText('점수 승리만'); await page.click('nav a[href="#first"]'); await expect(page.locator('.step')).toBeVisible();
  // 늦은 시대: 첫 30턴 안내와 투석병 얘기를 건너뛰고, 시기는 시작한 턴부터 세요
  const city = { key: 'LOC_CITY_NAME_A', name: 'A', x: 12, y: 6, pop: 4, housing: 9, amenity: 1, capital: true };
  await page.goto('about:blank'); await page.goto(AT.prod); await send({ ...LAND, civ: 'GAUL', era: 'MEDIEVAL', first: 100, turn: 115, me: { cities: [city] } });
  await expect(page.locator('#turn')).toHaveValue('115'); await expect(page.locator('#stagename')).toHaveText('지키면서 늘리기'); await expect(page.locator('#live')).not.toContainText('투석병'); await expect(page.locator('#live')).not.toContainText('정찰병(Scout)을 만들어요');
  await expect(page.locator('nav a[aria-current]')).toHaveText('길잡이'); await expect(page.locator('.match')).toContainText('중세에 시작');
});
test('오버레이에는 턴 버튼이 없고, 턴은 게임만 따라간다', async ({ page }) => {
  await overlay(page); await expect(page.locator('.steps')).toBeHidden(); // 연결되기 전에도
  const send = async t => page.evaluate(s => window.sendLand(s), await see({ ...LAND, turn: t, me: { units: [SETTLER] } }));
  for (const t of [1, 2, 3, 40]) { await send(t); await expect(page.locator('#turn')).toHaveValue(String(t)); }
  // 다른 시기를 눌러도 미리 보기만 하고 턴은 그대로예요. 턴이 넘어가면 지금 시기로 돌아와요
  await page.click('nav a[href="#guide"]'); await page.locator('.stages button').nth(4).click(); await expect(page.locator('#view h2').first()).toHaveText('승리 방향 정하기'); await expect(page.locator('#turn')).toHaveValue('40');
  await send(41); await expect(page.locator('#view h2').first()).toHaveText('도시 넓히기'); await expect(page.locator('#turn')).toHaveValue('41');
});
test('지도를 확대, 축소하고 끌어서 볼 수 있다', async ({ page }) => {
  await overlay(page); const big = { rows: Array(46).fill('g'.repeat(74)), see: [[30, 20, 12]], tiles: { '31,20': { resource: 'RESOURCE_COTTON' } }, me: { units: [{ ...SETTLER, x: 30, y: 20 }] } };
  await page.evaluate(s => window.sendLand(s), await see(big));
  const box = async k => (await page.locator(`svg[data-map=${k}]`).getAttribute('viewBox')).split(' ').map(Number);
  // 추천 옆 작은 지도: 단추로
  const t0 = await box('tip'); await page.click('#z-tip-out'); const t1 = await box('tip'); expect(t1[2]).toBeCloseTo(t0[2] * 1.5, 0); await expect(page.locator('#z-tip-out')).toBeFocused();
  await page.click('#z-tip-home'); expect(await box('tip')).toEqual(t0);
  // 지도 탭: 밝힌 땅 전체
  await page.click('nav a[href="#land"]'); const a = await box('land'); await page.click('#z-land-all'); const all = await box('land'); expect(all[2]).toBeGreaterThan(a[2] * 1.5); await expect(page.locator('#z-land-out')).toBeDisabled();
  await page.click('#z-land-home'); const svg = page.locator('svg[data-map=land]'), r = await svg.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  await page.mouse.move(x, y); await page.mouse.wheel(0, -100); await expect.poll(async () => (await box('land'))[2]).toBeCloseTo(a[2] / 1.2, 0);
  const b = await box('land'); await page.mouse.down(); await page.mouse.move(x - 60, y - 40, { steps: 4 });
  await page.evaluate(s => window.sendLand(s), await see({ ...big, turn: 2 })); // 끄는 중에 소식이 와도 안 끊겨요
  await page.mouse.move(x - 80, y - 40); await page.mouse.up(); const c = await box('land'); expect(c[0]).toBeGreaterThan(b[0] + 50); expect(c[1]).toBeGreaterThan(b[1] + 20); expect(c[2]).toBeCloseTo(b[2], 0);
  expect(await page.evaluate(() => window.drags || [])).toEqual([]); // 지도를 끌 때 창은 안 움직여요
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
test('아무 데나 잡고 끌면 창이 움직이고, 단추는 그대로 눌린다', async ({ page }) => {
  await overlay(page); const drags = () => page.evaluate(() => (window.drags || []).splice(0));
  for (const at of ['#link', '#stagename', '.step h2']) {
    const r = await page.locator(at).boundingBox(); await page.mouse.move(r.x + 5, r.y + 5); await page.mouse.down(); await page.mouse.move(r.x + 40, r.y + 30, { steps: 3 }); await page.mouse.up();
    const d = await drags(); expect(d[0], at).toBe('start'); expect(d.at(-1), at).toBe('end'); expect(d.filter(x => x === 'move').length, at).toBeGreaterThan(0);
  }
  await page.locator('#stagename').click(); expect(await drags()).toEqual([]); // 그냥 누르기만 하면 안 움직여요
  const b = await page.locator('.step .main').boundingBox(); await page.mouse.move(b.x + 9, b.y + 9); await page.mouse.down(); await page.mouse.move(b.x + 30, b.y + 12, { steps: 3 }); await page.mouse.up(); expect(await drags()).toEqual([]);
  await page.click('nav a[href="#notes"]'); await page.fill('#draft', '글'); await expect(page.locator('#draft')).toHaveValue('글');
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
const HOME = { key: 'LOC_CITY_NAME_A', name: 'A', x: 12, y: 6, pop: 4, housing: 9, amenity: 1, capital: true, making: 'UNIT_SCOUT', turns: 3 }, TWO = [HOME, { ...HOME, key: 'LOC_CITY_NAME_B', name: 'B', x: 8, y: 7, capital: false }];
test('게임을 끄거나 시작 화면으로 나가면 처음 상태로 돌아가고, 저장한 판을 불러오면 고른 것을 돌려준다', async ({ page }) => {
  await overlay(page); const send = async w => page.evaluate(s => window.sendLand(s), w && await see({ ...LAND, civ: 'KOREA', ...w })), city = { me: { cities: [HOME], tech: 'TECH_MINING' } }, turn = page.locator('#turn');
  await send({ turn: 40, ...city }); await expect(turn).toHaveValue('40'); await page.click('nav a[href="#notes"]'); await page.fill('#draft', '남길 메모'); await page.click('[data-act=add]');
  await page.click('nav a[href="#victory"]'); await page.click('[data-goal=cul]'); await page.click('nav a[href="#guide"]'); const box = page.locator('.todo input:not(:checked)').first(), id = await box.getAttribute('id'); await box.check();
  // 나가면: 턴, 추천, 문명, 체크가 처음으로. 메모는 남아요
  await send(null); await expect(turn).toHaveValue('1'); await expect(page.locator('#live')).toBeHidden(); await expect(page.locator('#link')).toHaveText('문명 6을 기다리는 중'); await expect(page.locator('.step h2')).toHaveText('새 게임 만들기'); await expect(page.locator('#sub')).toContainText('로마 · 족장');
  await page.click('nav a[href="#guide"]'); await expect(page.locator('.todo input:checked')).toHaveCount(0); await page.click('nav a[href="#notes"]'); await expect(page.locator('.notes li')).toContainText('남길 메모');
  await page.reload(); await expect(turn).toHaveValue('1');
  // 그 판을 다시 불러오면 고른 승리와 체크가 돌아와요
  await send({ turn: 38, ...city }); await expect(page.locator('#auto-set')).toHaveCount(0); await page.click('nav a[href="#guide"]'); await expect(page.locator('#auto-set')).toContainText('노리는 승리: 문화 승리'); await expect(page.locator('#' + id)).toBeChecked();
  // 프로그램을 끈 채로 판이 끝났어도, 켤 때 처음 상태예요
  await page.reload(); await expect(turn).toHaveValue('1');
  // 새 판을 시작하면 지난 판에서 고른 건 안 따라와요
  await send({ turn: 1, me: { units: [SETTLER] } }); await expect(page.locator('#auto-set')).toContainText('추천 승리'); await send(null); await send({ turn: 39, ...city }); await expect(page.locator('#auto-set')).toContainText('추천 승리');
});
test('놓치기 쉬운 것을 알려 준다', async ({ page }) => {
  await overlay(page); const live = page.locator('#live'), me = { cities: TWO, units: ['WARRIOR', 'SLINGER', 'BUILDER', 'SCOUT'].map((type, i) => ({ type, x: 9 + i, y: 7, left: 2, max: 2 })), tech: 'TECH_MINING', gold: 50, goldPer: 5 };
  const send = async (needs, o = {}) => page.evaluate(s => window.sendLand(s), await see({ ...LAND, civ: 'KOREA', turn: 28, me: { ...me, needs, ...o } }));
  await send({ faith: true, governor: 'appoint', envoys: 2 }); await expect(live.locator('li b')).toHaveText(['종교관(Pantheon)을 골라요', '총독(Governor)을 임명해요', '사절(Envoy)을 2명 보내요']); await expect(live).toContainText('종교 정착지(Religious Settlements)');
  await send({ era: { score: 8, dark: 11, golden: 22, countdown: 9 } }); await expect(live).toContainText('3점 모자라요'); await expect(live).toContainText('약 10턴 뒤');
  await send({ era: { score: 8, dark: 11, golden: 22, min: 80 } }); await expect(live).not.toContainText('모자라요'); // 아직 멀었으면 조용히
  await send({ era: { score: 19, dark: 11, golden: 22, countdown: 9 } }); await expect(live).toContainText('3점이면 황금기');
  await send({ routes: [2, 1] }); await expect(live).toContainText('교역로'); await expect(live).toContainText('1개 더 돌릴 수 있어요');
  await send({ routes: [2, 1] }, { cities: [{ ...HOME, making: 'UNIT_TRADER' }, TWO[1]] }); await expect(live).not.toContainText('더 돌릴 수'); // 이미 상인을 만드는 중
});
test('접어도 제일 급한 추천 하나는 보인다', async ({ page }) => {
  await overlay(page); await page.evaluate(s => window.sendLand(s), await see({ ...LAND, turn: 1, me: { units: [SETTLER] } })); const one = page.locator('#top1'); await expect(one).toBeHidden();
  await page.click('[data-win=fold]'); await expect(one).toHaveText('1턴 개척자(Settler)를 오른쪽으로 2칸 옮겨서 도시를 펴요'); await expect(page.locator('#turnbar')).toBeHidden(); await expect(page.locator('#live')).toBeHidden();
  const r = await one.boundingBox(); expect(r.y + r.height).toBeLessThanOrEqual(92); // 접은 창 높이 안에 다 들어와요
  await page.evaluate(s => window.sendLand(s), await see({ ...LAND, turn: 2, me: { units: [{ ...SETTLER, x: 12 }] } })); await expect(one).toHaveText('2턴 지금 자리에 바로 도시를 펴요');
  await page.evaluate(() => window.sendLand(null)); await expect(one).toBeHidden(); await expect(page.locator('#turnbar')).toBeVisible();
  await page.click('[data-win=fold]'); await expect(one).toBeHidden();
});
test('프로그램 설정: 같이 켜기, 글자 크기, 창 비침', async ({ page }) => {
  await overlay(page); await page.click('[data-win=setup]'); const box = page.locator('#with-game'); await expect(page.locator('#view h2').first()).toHaveText('프로그램 설정'); await expect(page.getByLabel('문명 6 실행하면 자동으로 켜짐')).not.toBeChecked();
  expect(await page.evaluate(() => window.autos)).toBe(undefined); // 누르기 전에는 등록하지 않아요
  await box.check(); await expect(page.locator('#view')).toContainText('완전히 끄려면'); await expect(box).toBeChecked(); await box.uncheck(); await expect(box).not.toBeChecked(); expect(await page.evaluate(() => window.autos)).toEqual(['on', 'off']);
  await page.selectOption('#size', '1.3'); await page.selectOption('#clear', '0.8'); expect(await page.evaluate(() => [window.zoomed, getComputedStyle(document.documentElement).opacity])).toEqual(['1.3', '0.8']);
  await page.reload(); await expect(page.locator('#size')).toHaveValue('1.3'); expect(await page.evaluate(() => [window.zoomed, getComputedStyle(document.documentElement).opacity])).toEqual(['1.3', '0.8']);
  await page.click('[data-win=setup]'); await expect(page.locator('.step')).toBeVisible();
  // 제일 큰 글자(창이 277칸처럼 보임)에서도 옆으로 안 넘쳐요
  await page.setViewportSize({ width: 277, height: 520 }); for (const t of ['first', 'guide', 'land', 'victory', 'cards', 'notes', 'setup']) { await page.goto(AT.prod + '#' + t); expect(await page.evaluate(() => document.documentElement.scrollWidth), t).toBeLessThanOrEqual(277); }
});
test('웹사이트에는 프로그램 설정이 안 나온다', async ({ page }) => { await page.goto(AT.prod + '#setup'); await expect(page.locator('#view h2').first()).toHaveText('판 설정'); await expect(page.locator('#with-game')).toHaveCount(0); });

// ── 승리까지 가는 길, 돌아보기 (10번째 패치) ──
test('승리까지 가는 길에 빠진 글이 없고, 게임 모드가 읽어 주는 것만 쓴다', async ({ page }) => {
  await page.goto(AT.prod); const lua = require('node:fs').readFileSync('mod/one-more-turn-link/UI/OneMoreTurnLink.lua', 'utf8');
  const names = k => new RegExp(`local ${k} = \\{([^}]*)\\}`).exec(lua)[1].match(/\w+/g), read = Object.fromEntries(['DISTRICTS', 'BUILDINGS', 'PROJECTS', 'WAY_TECHS', 'WAY_CIVICS'].map(k => [k, names(k)]));
  const bad = await page.evaluate(read => {
    const b = [], things = [...read.DISTRICTS, ...read.BUILDINGS, ...read.PROJECTS];
    for (const k in VICTORY) for (const ed of ['gs', 'rf', 'base']) {
      const r = roadOf(k, null, ed); if (r.list.length < (k === 'dip' && ed !== 'gs' ? 0 : 7)) b.push(`짧음 ${k} ${ed}`);
      if (new Set(r.list.map(x => x.id)).size !== r.list.length) b.push(`이름 겹침 ${k} ${ed}`);
    }
    for (const k in ROAD) for (const x of ROAD[k]) {
      if (!x.t || !x.how || !x.why || !(x.by > 0)) b.push(`빠짐 ${k} ${x.id}`);
      for (const w of x.want || []) if (!things.includes(w) || !THINGS[w]) b.push(`모르는 것 ${w}`);
      for (const t of [].concat(x.tech || [])) if (!read.WAY_TECHS.includes(t) || !TECHS[t]) b.push(`모르는 기술 ${t}`);
      for (const c of [].concat(x.civic || [])) if (!read.WAY_CIVICS.includes(c) || !CIVICS[c]) b.push(`모르는 제도 ${c}`);
    }
    for (const w of things) if (!THINGS[w]) b.push(`한글 이름 없음 ${w}`);
    return b;
  }, read);
  expect(bad).toEqual([]);
});
test('도시가 비면 특수지구를 어느 칸에 놓을지까지 지도와 함께 알려 준다', async ({ page }) => {
  await overlay(page); const live = page.locator('#live'), c = { ...HOME, name: 'Seoul', wide: 3, making: undefined, has: ['BUILDING_MONUMENT'], can: ['DISTRICT_SEOWON'], spots: { DISTRICT_SEOWON: [[10, 6, 4], [11, 6, 1]] } };
  await page.evaluate(s => window.sendLand(s), await see({ ...LAND, civ: 'KOREA', turn: 90, see: [[10, 6, 4]], me: { cities: [c, TWO[1]], tech: 'TECH_MINING' } }));
  await expect(live.locator('li').first()).toContainText('Seoul에서 캠퍼스(Seowon)를 만들어요'); await expect(live.locator('li').first()).toContainText('도시에서 왼쪽으로 2칸 간 칸을 눌러요. 그림의 별 자리예요. 게임에 +4'); await expect(live.locator('.lm polygon[fill="#f2b632"]')).toHaveCount(1); await expect(live).toContainText('한 번 지으면 못 옮겨요');
  await page.click('nav a[href="#land"]'); await expect(page.locator('#view')).toContainText('Seoul: 캠퍼스(Seowon) +4'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
test('정책 카드와 정부를 내 상황에 맞게 골라 주고, 바꿀 수 있을 때만 말한다', async ({ page }) => {
  await page.goto(AT.prod);
  const r = await page.evaluate(() => {
    const base = { turn: 30, cities: 2, civ: 'KOREA', gold: 50, goldPer: 5, making: [], built: {}, towns: [], units: [], foes: [] }, cards = [['DISCIPLINE', 'M'], ['SURVEY', 'M'], ['URBAN_PLANNING', 'E'], ['COLONIZATION', 'E'], ['ILKUM', 'E'], ['INSPIRATION', 'G'], ['REVELATION', 'G']];
    const pick = (slots, g = {}, o = {}, more = []) => { const policy = { slots: slots.map(([type, card = '']) => ({ type, card })), cards: [...cards, ...more], gov: 'CHIEFDOM', govs: [], war: 0 }; const x = pickPolicies(policy, policyView({ ...base, ...g, policy }, { r: 1, goal: 'sci', ed: 'gs', calm: false, ...o })); return [x.plan.map(p => p.card), x.add.map(p => p.card), x.drop]; };
    const settler = { making: [{ item: 'UNIT_SETTLER' }] }, gov = (now, govs, goal, ed = 'gs') => pickGovernment({ gov: now, govs }, goal, ed);
    const missing = []; for (const k in POLICY) { if (!POLICY[k][0] || typeof POLICY[k][1](policyView({ ...base, policy: { war: 0 } }, { r: 1 })) !== 'number' || /\\.$/.test(POLICY[k][2])) missing.push(k); } for (const k in GOV_ORDER) for (const x of GOV_ORDER[k]) if (!GOVERNMENTS[x]?.[2]) missing.push(x);
    return { missing, start: pick([['M'], ['E']]), settler: pick([['M', 'DISCIPLINE'], ['E', 'URBAN_PLANNING']], settler), calm: pick([['M', 'DISCIPLINE'], ['E', 'URBAN_PLANNING']]), noBarb: pick([['M'], ['E']], {}, { calm: true }), wild: pick([['W'], ['E']], {}, { goal: 'rel' }), own: pick([['W', 'GOV_TEST'], ['E', 'URBAN_PLANNING']]),
      gov: [gov('CHIEFDOM', ['CHIEFDOM', 'OLIGARCHY', 'CLASSICAL_REPUBLIC'], 'sci'), gov('CHIEFDOM', ['OLIGARCHY', 'CLASSICAL_REPUBLIC'], 'dom'), gov('OLIGARCHY', ['OLIGARCHY', 'CLASSICAL_REPUBLIC'], 'sci'), gov('CLASSICAL_REPUBLIC', ['CLASSICAL_REPUBLIC', 'MONARCHY'], 'sci'), gov('MONARCHY', ['COMMUNISM', 'DEMOCRACY'], 'sci', 'base')] };
  });
  expect(r).toEqual({ missing: [], start: [['DISCIPLINE', 'COLONIZATION'], ['DISCIPLINE', 'COLONIZATION'], []], settler: [['DISCIPLINE', 'COLONIZATION'], ['COLONIZATION'], ['URBAN_PLANNING']], calm: [['DISCIPLINE', 'URBAN_PLANNING'], [], []], // 비슷하면 안 바꿔요
    noBarb: [['SURVEY', 'COLONIZATION'], ['SURVEY', 'COLONIZATION'], []], wild: [['COLONIZATION', 'REVELATION'], ['COLONIZATION', 'REVELATION'], []], own: [['URBAN_PLANNING', 'COLONIZATION'], ['COLONIZATION'], ['GOV_TEST']], gov: ['CLASSICAL_REPUBLIC', 'OLIGARCHY', '', 'MONARCHY', 'DEMOCRACY'] });
});
test('적이 가까우면 제일 먼저 알려 주고, 정책 카드도 이름으로 알려 준다', async ({ page }) => {
  await overlay(page); const live = page.locator('#live'), send = async w => page.evaluate(s => window.sendLand(s), await see({ ...LAND, see: [[10, 6, 5]], civ: 'KOREA', turn: 30, ...w })), home = { ...HOME, making: undefined, can: [] };
  const policy = { gov: 'GOVERNMENT_CHIEFDOM', govs: ['GOVERNMENT_CHIEFDOM'], civic: true, slots: [['SLOT_MILITARY', 'POLICY_SURVEY'], ['SLOT_ECONOMIC', 'POLICY_GOD_KING']], cards: ['POLICY_SURVEY', 'POLICY_GOD_KING', 'POLICY_DISCIPLINE', 'POLICY_URBAN_PLANNING'] }, others = [{ major: false, barbarian: true, cities: [] }];
  await send({ others, foes: [{ x: 14, y: 6, type: 'WARRIOR' }], me: { cities: [home, TWO[1]], units: [], tech: 'TECH_MINING', policy } });
  await expect(live.locator('b').first()).toHaveText('A 가까이에 적이 1명 있어요'); await expect(live).toContainText('야만인(Barbarian) 전사(Warrior) 1명'); await expect(live).toContainText('카드를 꽂아요: 규율(Discipline), 도시 계획(Urban Planning)'); await expect(live).toContainText('정책 확정(Confirm Policies)');
  await page.click('[data-win=fold]'); await expect(page.locator('#top1')).toContainText('적이 1명'); await page.click('[data-win=fold]');
  await page.click('nav a[href="#guide"]'); await expect(page.locator('#view')).toContainText('지금 좋은 정책 카드'); await page.click('nav a[href="#land"]'); await expect(page.locator('#view .foe')).toHaveCount(1);
  await send({ others, me: { cities: [home, TWO[1]], tech: 'TECH_MINING', policy: { ...policy, civic: false } } }); await expect(page.locator('#view .foe')).toHaveCount(0); await page.click('nav a[href="#guide"]'); await expect(live).not.toContainText('카드를 꽂아요'); await expect(page.locator('#view')).toContainText('다음 사회 제도를 끝낸 턴에'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
test('추천이 이상하면 그때 상황을 적어 두고 복사한다. 밖으로는 안 보낸다', async ({ page }) => {
  await overlay(page); await page.evaluate(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.copied.push(t); return Promise.resolve(); } } }); });
  const out = []; page.on('request', r => out.push(r.url())); await expect(page.locator('#odd')).toBeHidden();
  const send = async t => page.evaluate(s => window.sendLand(s), await see({ ...LAND, turn: t, me: { units: [SETTLER] } })); await send(3);
  await page.click('[data-act=odd]'); await page.fill('#oddsay', '거기는 <b>산</b>이에요'); await send(4); await expect(page.locator('#oddsay')).toHaveValue('거기는 <b>산</b>이에요'); // 적는 중에 턴이 넘어가도 안 지워져요
  await page.click('[data-act=oddcopy]'); await expect(page.locator('#odd')).toContainText('복사했어요'); const text = await page.evaluate(() => window.copied[0]), data = JSON.parse(text.split('\n')[1]);
  expect(text).toContain('[운명6 이상해요] 3턴. 거기는 <b>산</b>이에요'); expect(data).toMatchObject({ version: expect.any(String), turn: 3, civ: 'GRAN_COLOMBIA' }); expect(data.tips[0][1]).toContain('개척자'); expect(Object.keys(data.tiles).length).toBeGreaterThan(20); expect(data.link.plots).toBeUndefined();
  await page.click('[data-act=oddclose]'); await expect(page.locator('#odd')).toHaveText('추천이 이상해요'); for (let i = 0; i < 6; i++) { await page.click('[data-act=odd]'); await page.click('[data-act=oddclose]'); }
  await page.click('nav a[href="#notes"]'); await expect(page.locator('#view')).toContainText('이상했던 추천 5개'); await page.click('[data-act=oddall]'); await expect(page.locator('#msg')).toContainText('복사했어요'); await page.click('[data-act=oddclear]'); await expect(page.locator('#view')).not.toContainText('이상했던 추천'); expect(out).toEqual([]);
});
test('연결 점검: 읽은 것, 못 읽은 것, 아직인 것을 저절로 모으고, 게임을 꺼도 남는다', async ({ page }) => {
  await overlay(page); await page.evaluate(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.copied.push(t); return Promise.resolve(); } } }); });
  const s = await see({ ...LAND, turn: 5, me: { cities: [HOME], units: [SETTLER], tech: 'TECH_MINING', needs: { routes: [2, 1] } } }), send = x => page.evaluate(v => window.sendLand(v), x), box = page.locator('#check');
  await send(s); await expect(page.locator('#live')).toBeVisible(); await expect(page.locator('#unread')).toHaveCount(0);
  await page.click('#win [data-win=setup]'); await expect(box).toContainText('지금까지 못 읽은 것은 없어요'); await expect(box.locator('details').nth(0)).toContainText('보낼 사절'); await expect(box.locator('details').nth(1)).toContainText('빈 교역로'); await expect(box.locator('details').nth(1)).not.toContainText('보낼 사절');
  // 못 읽은 것이 생기면 추천 아래에 알려 주고, 누르면 그 자리로 가요
  await page.click('nav a[href="#guide"]'); await send({ ...s, turn: 6, errors: ['needs.envoy <b>no</b>', 'detail.spots x'] }); await expect(page.locator('#unread')).toContainText('2개'); await page.click('[data-act=tocheck]'); await expect(box.locator('h3')).toBeInViewport(); expect(await page.evaluate(() => { const h = document.querySelector('#check h3').getBoundingClientRect(); return document.elementFromPoint(h.left + 5, h.top + 5)?.closest('#check') !== null; })).toBe(true); // 위쪽 막대에 안 가려요
  await expect(box.locator('> ul li')).toHaveText([/특수지구 자리/, /보낼 사절/]); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await send(null); await page.reload(); await page.goto(AT.prod + '#setup'); await expect(box).toContainText('2개는 못 읽었어요');
  await page.evaluate(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.copied.push(t); return Promise.resolve(); } } }); }); await page.click('[data-act=checkcopy]'); await expect(page.locator('#checkmsg')).toContainText('복사했어요');
  const [head, data] = (await page.evaluate(() => window.copied[0])).split('\n'); expect(head).toContain('[운명6 연결 점검] 6턴'); expect(JSON.parse(data)).toMatchObject({ bad: { envoy: { turn: 6, why: 'needs.envoy <b>no</b>' } }, ok: { trade: { turn: 5 } }, rules: 'gs' });
  // 다음 판에서 읽히면 저절로 사라져요
  await send({ ...s, turn: 7 }); await expect(box).toContainText('지금까지 못 읽은 것은 없어요');
});
test('연결 점검은 그 확장팩에 없는 것을 못 읽었다고 하지 않고, 모드가 적는 이름을 빠짐없이 안다', async ({ page }) => {
  await page.goto(AT.prod); const s = await see({ ...LAND, me: { units: [SETTLER] } }), run = (x, old) => page.evaluate(([v, o]) => [checkLink(v), keepCheck(o, v, '1')], [x, old]);
  const [base] = await run({ ...s, rules: 'base', errors: ['needs.gov x', 'needs.era x', 'progress.dip x', 'progress.light x'] }); expect(Object.values(base).filter(x => x.how === 'bad')).toEqual([]); expect(base.gov).toBeUndefined();
  const [all] = await run({ ...s, errors: ['needs x', 'detail x'] }); expect(Object.keys(all).filter(k => all[k].how === 'bad')).toEqual(['can', 'spots', 'trade', 'envoy', 'gov', 'god', 'era']);
  expect((await run({ ...s, errors: ['detail.spots x'] }))[0].can.how).not.toBe('bad');
  const [, kept] = await run({ ...s, turn: 9 }, { ok: { trade: { turn: 3 } }, bad: { units: { turn: 3 } } }); expect(kept.ok.trade.turn).toBe(3); expect(kept.ok.units.turn).toBe(9); expect(kept.bad).toEqual({});
  // 모드가 못 읽었다고 적을 수 있는 이름은 모두 어느 한 줄에 나와야 해요
  const mod = require('./fake-game.js').MOD.replace(/--.*$/gm, ''), names = [...mod.matchAll(/section\("(\w+)", report/g)].map(m => m[1]).concat([...mod.matchAll(/(?:note|ask)\("([\w.]+)",/g)].map(m => m[1]));
  for (const part of mod.split(/local add = asker\("/).slice(1)) { const p = part.match(/^\w+/)[0]; names.push(...[...part.split('listIfNew')[0].matchAll(/\badd\("(\w+)"/g)].map(m => p + '.' + m[1])); }
  expect(names.length).toBeGreaterThan(40); const lost = []; for (const n of names) if (!Object.values((await run({ ...s, errors: [n + ' x'] }))[0]).some(x => x.how === 'bad')) lost.push(n); expect(lost).toEqual([]);
});
test('상황 카드가 맞는 때에만, 급한 것부터 뜬다', async ({ page }) => {
  await page.goto(AT.prod);
  const r = await page.evaluate(() => {
    const base = { turn: 30, cities: 2, gold: 50, goldPer: 5, making: [], built: {}, towns: [{ name: 'A', x: 1, y: 1 }], needs: {} }, close = (b, w) => ({ danger: { close: { b, w } } }), ids = (g, o) => cardsNow({ ...base, ...g }, o).map(x => x.id), policy = { free: true, newgov: true, govs: ['CHIEFDOM', 'OLIGARCHY'] };
    const era = { score: 5, dark: 11, golden: 20, left: 9 };
    return {
      unknown: CARD_WHEN.filter(([id]) => !CARDS.some(c => c.id === id)).length, twice: CARD_WHEN.length - new Set(CARD_WHEN.map(x => x[0])).size,
      calm: ids({}), csv: ids({ gold: null, goldPer: null, needs: undefined, towns: undefined }), one: ids({}, { land: close(1, 0) }), many: ids({ goldPer: -2 }, { land: close(3, 1) }), scout: ids({}, { land: { danger: { scout: {} } } }),
      town: ids({ sad: [{ name: 'A', amenity: -2 }], full: [{ name: 'A', pop: 5, housing: 5 }] }), base: ids({ needs: { era } }, { ed: 'base' }), dark: ids({ needs: { era } }), settler: [ids({ settlers: 1 }), ids({ settlers: 1 }, { land: close(0, 0) }), ids({ built: { UNIT_SETTLER: 2 } }), ids({ built: { UNIT_SETTLER: 1 } })],
      gov: ids({ policy }), wait: ids({ policy: { ...policy, free: false, newgov: false } }), place: ids({}, { land: { ...close(0, 0), places: [{ x: 1, y: 1 }] } }), needs: ids({ needs: { envoy: 1, trade: 1 } }), alone: ids({ cities: 1, needs: { trade: 1 } }),
      slow: [ids({ making: [{ city: 'A', item: 'X', left: 30 }] }), ids({ making: [{ city: 'A', item: 'X', left: 30 }] }, { r: 3 }), ids({ making: [{ city: 'A', item: 'X', left: null }] })],
      forget: [forgetCards({ gold: 5, policy: 5 }, [], 14), forgetCards({ gold: 5, policy: 5 }, [], 15), forgetCards({ gold: 5 }, [{ id: 'gold' }], 40), forgetCards({ gold: 5 }, [], 15, 3)],
    };
  });
  expect(r).toEqual({ unknown: 0, twice: 0, calm: [], csv: [], one: [], many: ['attacked', 'barbs', 'gold'], scout: ['barbscout'], town: ['amen', 'grow'], base: [], dark: ['dark'], settler: [['where'], [], ['where'], []], gov: ['gov', 'policy'], wait: [], place: ['which'], needs: ['envoy', 'trade'], alone: [], slow: [['prod'], [], []],
    forget: [{ gold: 5, policy: 5 }, { policy: 5 }, { gold: 5 }, { gold: 5 }] });
});
test('상황 카드는 추천 아래에 하나만 접혀서 나오고, 읽는 동안 안 닫히고, 읽으면 다음 것으로 넘어간다', async ({ page }) => {
  await overlay(page); const fit = page.locator('#fit'), sad = { ...HOME, name: '<i>A</i>', amenity: -2 }, send = async w => page.evaluate(s => window.sendLand(s), w && await see({ ...LAND, civ: 'KOREA', ...w })), me = (c, more) => ({ me: { cities: [c, TWO[1]], tech: 'TECH_MINING', gold: 50, goldPer: 5, ...more } });
  await send({ turn: 40, ...me(HOME) }); await expect(page.locator('#live')).toBeVisible(); await expect(fit).toHaveCount(0);
  await send({ turn: 41, ...me(sad, { goldPer: -3 }) }); await expect(fit.locator('details')).toHaveCount(1); await expect(fit.locator('summary')).toContainText('골드가 마이너스'); await expect(fit.locator('ol')).toBeHidden();
  await fit.locator('summary').click(); await expect(fit).toContainText('턴마다 -3씩'); await expect(fit.locator('ol')).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  // 읽는 중에 턴이 넘어가고 상황이 끝나도 그대로 있어요. 접으면 다음 카드로 넘어가요
  await send({ turn: 42, ...me(sad) }); await expect(page.locator('#live h2')).toContainText('42턴'); await expect(fit.locator('ol')).toBeVisible(); await expect(fit).toContainText('골드가 마이너스');
  await fit.locator('summary').click(); await expect(fit.locator('ol')).toBeHidden(); await send({ turn: 43, ...me(sad, { goldPer: -3 }) }); await expect(fit.locator('summary')).toContainText('쾌적도'); await expect(fit.locator('details')).not.toHaveAttribute('open', '');
  await page.click('nav a[href="#cards"]'); await expect(page.locator('#fits details')).toHaveCount(2); await page.locator('#fits summary').nth(1).click(); await expect(page.locator('#fits .seen').nth(1)).toContainText('<i>A</i>의 쾌적도');
  await page.click('nav a[href="#guide"]'); await send({ turn: 44, ...me(sad, { goldPer: -3 }) }); await expect(page.locator('#live h2')).toContainText('44턴'); await expect(fit).toHaveCount(0); // 둘 다 읽었어요
  // 저장한 판을 다시 불러와도 기억하고, 새 판에서는 처음부터예요
  await send(null); await page.click('nav a[href="#guide"]'); await send({ turn: 44, ...me(sad, { goldPer: -3 }) }); await expect(page.locator('#live h2')).toContainText('44턴'); await expect(fit).toHaveCount(0);
  await send({ turn: 1, civ: 'ROME', ...me(HOME, { goldPer: -3 }) }); await expect(fit.locator('summary')).toContainText('골드가 마이너스');
});
test('모드 없이도 길을 보고 직접 체크할 수 있다', async ({ page }) => {
  await page.goto(AT.prod + '#victory'); await page.click('[data-goal=sci]'); await page.click('nav a[href="#guide"]');
  const way = page.locator('.way'); await expect(way.locator('h2')).toContainText('과학 승리까지 가는 길'); await expect(way.locator('details[open]')).toHaveCount(1); await expect(way.locator('details[open]')).toContainText('도시를 5개까지');
  await way.locator('#road-sci-city').check(); await expect(way.locator('.ok')).toHaveCount(1); await expect(way.locator('details[open] summary')).toContainText('캠퍼스'); // 다음 단계가 저절로 펴져요
  await page.reload(); await expect(way.locator('.ok')).toHaveCount(1); await expect(way).toContainText('마지막 턴까지');
});
const SPACE = { ...HOME, pop: 12, housing: 20, making: undefined, has: ['DISTRICT_CAMPUS', 'DISTRICT_SPACEPORT', 'BUILDING_MONUMENT', 'BUILDING_LIBRARY', 'BUILDING_UNIVERSITY'], can: ['PROJECT_LAUNCH_EARTH_SATELLITE'] };
test('승리까지 가는 길에서 지금 할 일을 도시와 연구로 알려 준다', async ({ page }) => {
  await overlay(page); const live = page.locator('#live'), send = async w => page.evaluate(s => window.sendLand(s), await see({ ...LAND, civ: 'KOREA', turn: 90, ...w }));
  // 게임이 지을 수 있다고 한 것 중에서, 그 문명만의 이름으로
  const seoul = { ...HOME, making: undefined, name: 'Seoul', has: ['BUILDING_MONUMENT'], can: ['DISTRICT_SEOWON'] };
  await send({ me: { cities: [seoul, TWO[1]], paths: { TECH_WRITING: ['TECH_WRITING'], TECH_EDUCATION: ['TECH_WRITING', 'TECH_EDUCATION'] }, techs: ['TECH_MINING', 'TECH_POTTERY', 'TECH_IRRIGATION', 'TECH_ANIMAL_HUSBANDRY'] } });
  await expect(live).toContainText('Seoul에서 캠퍼스(Seowon)를 만들어요'); await expect(live).toContainText('과학 승리로 가는 길');
  // 이미 지은 건 저장한 판을 불러와도 알아요
  await send({ turn: 200, me: { cities: [SPACE, { ...SPACE, ...TWO[1], has: SPACE.has }], tech: 'TECH_MINING' } });
  await expect(live).toContainText('A에서 인공위성 발사(Launch Earth Satellite)를 만들어요');
  await page.click('nav a[href="#guide"]'); await expect(page.locator('.way .ok')).not.toHaveCount(0); await expect(page.locator('#w-campus')).toHaveClass('ok'); await expect(page.locator('#w-uni')).toHaveClass('ok');
  // 두 도시가 같은 우주 계획을 같이 만들게 하지 않아요
  await send({ turn: 201, me: { cities: [SPACE, { ...TWO[1], making: 'UNIT_SCOUT' }], tech: 'TECH_MINING', stats: { light: 12, per: 3 } } }); await expect(page.locator('.way .prog')).toBeVisible(); await expect(page.locator('.way .prog')).toContainText('12/50광년');
  expect(await page.evaluate(() => cityPick({ can: { LAUNCH_EARTH_SATELLITE: '' }, pop: 9 }, { list: [{ want: ['LAUNCH_EARTH_SATELLITE'] }] }, { towns: [], making: [{ item: 'PROJECT_LAUNCH_EARTH_SATELLITE' }] }))).toBe('');
});
const GAME0 = { civ: 'ROME', pop: 4, popTurns: 1, improved: 1, techs: 5, civics: 3, gold: 90, goldPer: 8, making: [], built: {} };
test('판이 끝나면 잘한 점과 고칠 점을 바로 보여 주고, 시작 화면으로 나가도 남는다', async ({ page }) => {
  await overlay(page);
  for (const t of [1, 2, 3, 5, 8, 12, 16, 20, 25, 30]) await page.evaluate(s => window.sendLand(s), await see({ ...LAND, turn: t, civ: 'KOREA', me: { cities: [HOME], tech: 'TECH_MINING', needs: { envoys: 1 } } }));
  await expect(page.locator('a[href="#recap"]')).toHaveCount(0); // 하는 중에는 안 보여요
  const last = await see({ ...LAND, turn: 31, civ: 'KOREA', me: { cities: [HOME], tech: 'TECH_MINING' } });
  await page.evaluate(s => window.sendLand({ ...s, over: { won: false, what: 'CULTURE' } }), last);
  const view = page.locator('#view'); await expect(view.locator('h2')).toHaveText('한국: 다른 문명이 문화 승리로 먼저 이겼어요'); await expect(view).toContainText('개척자(Settler)를 더 일찍'); await expect(view).toContainText('사절(Envoy)을 받으면'); await expect(view.locator('.tale tbody tr')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.evaluate(() => window.sendLand(null)); await page.click('nav a[href="#first"]'); await expect(page.locator('a[href="#recap"]')).toHaveText('한국 판 돌아보기'); await page.click('a[href="#recap"]'); await expect(view.locator('h2')).toContainText('문화 승리로');
});
test('돌아보기는 아는 것만 말한다', async ({ page }) => {
  await page.goto(AT.prod);
  const r = await page.evaluate(base => {
    const run = (turns, f = () => ({}), from = 1) => turns.reduce((s, t) => follow(s, { ...base, turn: t, cities: 1, ...f(t) }, 1, from), null), to = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), says = s => { const x = recap(s); return [x.good.map(a => a[0]), x.fix.map(a => a[0])]; };
    const good = run(to(1, 110), t => ({ cities: Math.min(6, 1 + Math.floor(t / 15)), improved: 20, built: t > 50 ? { DISTRICT_CAMPUS: 1, BUILDING_LIBRARY: 1 } : {} }));
    const mid = run(to(90, 105), () => ({ cities: 6, improved: 20, built: { DISTRICT_CAMPUS: 2, BUILDING_LIBRARY: 2 } })); // 90턴부터 보기 시작했어요
    const back = follow(run(to(1, 60)), { ...base, turn: 55, cities: 2 }, 1), next = follow(run(to(1, 60)), { ...base, turn: 1, cities: 0 }, 1), jump = follow(run(to(1, 20)), { ...base, turn: 80, cities: 2 }, 1);
    return { good: says(good), bad: says(run(to(1, 110), () => ({ needs: { trade: 1 } }))), mid: says(mid), midTurns: recap(mid).turns, midRows: recap(mid).table.map(x => x.row[0]), back: back.rows.length, next: next.rows.length, jump: jump.rows.length, held: run(to(1, 20), () => ({ cities: 2, needs: { trade: 1 } })).lost.trade };
  }, GAME0);
  expect(r).toEqual({
    good: [['도시를 제때 늘렸어요', '캠퍼스를 일찍 지었어요', '교역로를 잘 썼어요'], []], bad: [[], ['개척자를 더 일찍, 더 많이 뽑아요', '첫 캠퍼스를 더 일찍 지어요', '건설자를 더 뽑아요']],
    mid: [['도시를 제때 늘렸어요', '교역로를 잘 썼어요', '땅을 잘 개발했어요'], []], midTurns: 16, midRows: [100], back: 55, next: 1, jump: 1, held: 19,
  });
});
test('새 버전을 받아 두면 알려 주고, 게임 중에는 바꾸기 단추가 없다', async ({ page }) => {
  await overlay(page); await page.addInitScript(() => { window.overlay.onUpdate = f => { window.sendUp = f; }; window.overlay.update = a => { (window.ups ||= []).push(a); return Promise.resolve({ state: 'latest', version: '' }); }; }); await page.reload();
  const box = page.locator('#linkbox'), up = x => page.evaluate(v => window.sendUp(v), x);
  await expect(box).not.toContainText('새 버전'); await up({ state: 'ready', version: '0.7.0', game: true }); await expect(box).not.toContainText('새 버전');
  await up({ state: 'ready', version: '0.7.0', game: false }); await expect(box).toContainText('새 버전이 준비됐어요'); await box.locator('[data-act=update]').click(); expect(await page.evaluate(() => window.ups.at(-1))).toBe('install');
  await page.click('[data-win=setup]'); await expect(page.locator('#up')).toContainText('0.7.0');
});
test('이름이 어디서나 운명6이다', async ({ page }) => {
  for (const at of Object.values(AT)) { await page.goto(at); await expect(page.locator('h1')).toHaveText('운명6'); await expect(page).toHaveTitle(/운명6/); expect(await page.content()).not.toMatch(/한 턴 더/); }
});
