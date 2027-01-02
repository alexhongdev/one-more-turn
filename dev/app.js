// 운명6 (Fate 6) — 화면을 움직이는 코드. 글(내용)은 data 폴더에 있어요.
{
  const ENV = window.ENV || { name: 'dev', label: '개발', real: false };
  // 서버마다 저장 칸 이름이 달라요. 테스트에서 뭘 눌러도 운영 기록은 그대로예요.
  const KEY = ENV.name === 'prod' ? 'one-more-turn-v1' : `one-more-turn-${ENV.name}-v1`;
  const GAME = window.overlay; // 게임 위에 뜨는 프로그램에서만 있어요
  const mini = !!GAME || location.search === '?mini';
  const SPEED = { online: ['온라인', .5], quick: ['빠름', .67], standard: ['보통', 1], epic: ['서사', 1.5], marathon: ['마라톤', 3] };
  const ED = { base: '기본판', rf: '흥망성쇠', gs: '몰려드는 폭풍' };
  const TABS = ['first', 'guide', 'land', 'victory', 'cards', 'notes', 'setup', 'recap'];
  // 이번 판만의 설정. off 꺼 둔 승리, last 마지막 턴(0 은 모름), from 첫 턴, era 시작 시대, calm 야만인 없음, modes 게임 모드, mp 멀티플레이
  const plain = () => ({ off: [], last: 0, from: 1, era: 'ANCIENT', calm: false, modes: [], mp: false });
  const fresh = () => ({ turn: 1, speed: 'standard', ed: 'gs', diff: 'chief', goal: '', done: {}, ans: {}, notes: [], draft: '', auto: true, start: {}, step: 0, civ: 'ROME', lang: 'en', seen: '', link: '', kept: null, story: null, old: null, odd: [], check: null, cards: {}, size: '1.0', clear: '1.0', ...plain() });

  let S = fresh();
  try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const $ = s => document.querySelector(s);
  const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const view = $('#view');
  let q = '', cat = '', askReset = false, folded = false, shown = '', drawn = '';
  let csv = null, link = null, game = null, landNow = null, mod = '', auto = '', up = {}, past = {}; // 게임과 연결됐을 때만 채워져요
  let peek = null; // 길잡이에서 다른 시기를 미리 보는 중. 턴은 게임을 따라가니까 안 바꿔요
  const synced = () => !!GAME && S.auto;
  let liveHtml = '', pan = null; // pan: 지도를 잡고 끄는 중

  // ── 문명마다 다른 글 ── { ROME: '로마일 때', _: '나머지' } 에서 지금 문명 것을 골라요
  const by = x => x && typeof x === 'object' && !Array.isArray(x) ? x[S.civ] ?? x._ : x;
  const civName = () => CIV_NAMES[S.civ]?.[0] || '내 문명', perks = () => CIVS[S.civ]?.perks;

  // ── 턴과 단계 ──
  const rate = () => SPEED[S.speed][1];
  const startOf = s => (s.from === 1 ? 1 : Math.round((s.from - 1) * rate()) + 1) + S.from - 1;
  const age = () => Math.max(1, S.turn - S.from + 1) / rate(); // 시작한 지 몇 턴째인지 (보통 속도로 쳐서)
  const late = () => S.era !== 'ANCIENT'; // 늦은 시대에 시작한 판
  const rules = () => ({ mp: S.mp, calm: S.calm, ed: S.ed, late: late(), mixed: S.modes.includes('TREE_RANDOMIZER') });
  const stageNo = () => { let n = 0; STAGES.forEach((s, i) => { if (S.turn >= startOf(s)) n = i; }); return n; };
  // 글 속 {60} 은 보통 속도 기준 턴. 고른 게임 속도에 맞는 숫자로 바꿔요
  // [다음 턴|Next Turn] 은 게임 언어가 영어일 때만 영어 이름을 괄호로 붙여요
  const tt = t => by(t).replace(/\{(\d+)\}/g, (_, n) => n % 10 === 1 ? Math.round((n - 1) * rate()) + 1 : Math.max(1, Math.round(n * rate())))
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, (_, ko, en) => S.lang === 'en' ? `${ko}(${en})` : ko);
  const level = () => LEVELS[S.diff]?.[1] || 'easy';

  // 처음 온 사람은 첫 판 따라하기부터, 30턴을 넘겼으면 길잡이부터 보여 줘요
  const tab = () => TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : S.step < STEPS.length && age() <= 30 && !late() ? 'first' : 'guide';

  // ── 쉬운 말 사전: 글 속 어려운 말을 누를 수 있게 바꿔요 ──
  const WORD = Object.fromEntries(WORDS.map(w => [w[0], w]));
  const wordRe = new RegExp(WORDS.map(w => w[0]).sort((a, b) => b.length - a.length).join('|'), 'g');
  // 게임 화면이 영어면, 한 화면에서 처음 나올 때 한 번만 영어 이름을 붙여요
  let told = new Set();
  const english = (w, all) => { const [, , en, quiet] = WORD[w]; if (S.lang !== 'en' || !en || quiet || !all && told.has(w)) return ''; told.add(w); return `(${en})`; };
  // 바로 뒤에 영어 이름이 이미 있으면(캠퍼스(Seowon)) 또 안 붙여요
  const named = (i, s, w) => s[i + w.length] === '(';
  const nm = (t, all) => tt(t).replace(wordRe, (w, ...a) => { const s = a.at(-1), i = a.at(-2); return w + (named(i, s, w) ? '' : english(w, all)); });
  const easy = t => { const seen = {}; return tt(t).replace(wordRe, (w, ...a) => seen[w] ? w : (seen[w] = `<button type="button" class="w" data-w="${w}">${w}</button>${named(a.at(-2), a.at(-1), w) ? '' : english(w)}`)); };

  function setTurn(n) {
    S.turn = Math.min(1500, Math.max(1, Math.round(n) || 1));
    save(); top_(); if (['guide', 'victory'].includes(tab()) || tab() !== shown) draw();
  }

  // ── 위쪽: 제목, 지도, 턴 막대 ──
  function top_() {
    const n = stageNo();
    $('#sub').textContent = `문명 6 · ${civName()} · ${LEVELS[S.diff][0].split(' (')[0]} 난이도 · ${SPEED[S.speed][0]} 속도`;
    if (document.activeElement !== $('#turn') || +$('#turn').value !== S.turn) $('#turn').value = S.turn;
    $('#stagename').textContent = by(STAGES[n].name);
    if ($('#map').dataset.n !== n + S.civ) { $('#map').dataset.n = n + S.civ; $('#map').innerHTML = drawMap(n + 1); }
    document.documentElement.dataset.tab = tab();
    document.querySelectorAll('nav a').forEach(a => a.hash === '#' + tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  }

  // 육각형 타일을 그리는 재료. 위쪽 큰 지도와 추천 옆 작은 지도가 같이 써요.
  const R = 44, W = R * Math.sqrt(3);
  const corner = (x, y, i, k = R) => { const a = Math.PI / 180 * (60 * i - 90); return (x + k * Math.cos(a)).toFixed(1) + ',' + (y + k * Math.sin(a)).toFixed(1); };
  const hex = (x, y, k = R) => [0, 1, 2, 3, 4, 5].map(i => corner(x, y, i, k)).join(' ');
  const trees = (x, y, c) => [[-16, 4], [2, -8], [16, 8]].map(([a, b]) => `<path d="M${x + a - 11} ${y + b + 12}L${x + a} ${y + b - 16}L${x + a + 11} ${y + b + 12}Z" fill="${c}"/>`).join('');
  const MARK = {
    m: (x, y) => `<path d="M${x - 30} ${y + 20}L${x - 4} ${y - 26}L${x + 30} ${y + 20}Z" fill="#6c7476"/><path d="M${x - 4} ${y - 26}L${x + 30} ${y + 20}H${x + 4}Z" fill="#535b5d"/><path d="M${x - 4} ${y - 26}L${x - 13} ${y - 10}L${x - 4} ${y - 14}L${x + 7} ${y - 11}Z" fill="#fff"/>`,
    h: (x, y) => `<path d="M${x - 28} ${y + 14}Q${x - 12} ${y - 18} ${x + 4} ${y + 14}Z" fill="#a08c3c"/><path d="M${x - 4} ${y + 14}Q${x + 12} ${y - 10} ${x + 28} ${y + 14}Z" fill="#8c7a32"/>`,
    f: (x, y) => trees(x, y, '#3f6f35'), j: (x, y) => trees(x, y, '#1f5a3c'),
    d: (x, y) => `<path d="M${x - 22} ${y + 4}q11 -10 22 0t22 0" fill="none" stroke="#c9b06a" stroke-width="3"/>`,
    city: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-22 14V-4H-8V-16L2 -26L12 -16V-4H22V14Z" fill="#fff"/><path d="M2 -26L12 -16V-4H22V14H2Z" fill="#dfe5e4"/><path d="M-10 -15L2 -28L14 -15Z" fill="#a62b23"/><path d="M-24 -3H-6L-9 -10H-21Z" fill="#a62b23"/><path d="M-4 14V4a5 5 0 0 1 10 0V14Z" fill="#12262a"/></g>`,
  };

  function drawMap(stage) {
    const pos = (c, r) => [c * W + (r % 2 ? W / 2 : 0), r * R * 1.5];
    const col = { g: '#86b153', p: '#cdb85c', h: '#b5a04b', m: '#8d9496', f: '#6d9c47', d: '#e3cf8b' };
    const near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) < d * W + 2;
    const cities = MAP.cities.filter(c => c[2] <= stage), home = pos(MAP.cities[0][0], MAP.cities[0][1]);
    const seen = p => near(p, home, 1.1 + stage * 1.25) || cities.some(c => near(p, pos(c[0], c[1]), 2.1));
    let land = '', decor = '', own = '', fog = '', top = '';
    MAP.rows.forEach((row, r) => [...row].forEach((t, c) => {
      if (t === 's') return;
      const p = pos(c, r), [x, y] = p;
      if (!seen(p)) { fog += `<polygon points="${hex(x, y, R - 1)}"/>`; return; }
      land += `<polygon points="${hex(x, y, R - .5)}" fill="${col[t]}"/>`;
      if (cities.some(k => near(p, pos(k[0], k[1]), 1))) own += `<polygon points="${hex(x, y, R - 4)}"/>`;
      if ([...cities, ...MAP.districts.filter(d => d[2] <= stage)].some(k => k[0] === c && k[1] === r)) return;
      if (MARK[t]) decor += MARK[t](x, y);
    }));
    const rv = MAP.river.map(([c, r]) => pos(c, r)).filter(seen).map(([x, y]) => [x - W / 2, y]);
    const river = rv.length > 1 ? `<path d="M${rv.map(p => p.join(' ')).join('L')}" fill="none" stroke="#2f9fb0" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>` : '';
    MAP.districts.filter(d => d[2] <= stage).forEach(([c, r, , n, f]) => {
      const [x, y] = pos(c, r);
      top += `<polygon points="${hex(x, y, R - 7)}" fill="${f}" stroke="#fff" stroke-width="3"/><path d="M${x - 15} ${y + 2}V${y - 10}L${x} ${y - 21}L${x + 15} ${y - 10}V${y + 2}Z" fill="#12262a"/><text x="${x}" y="${y + 21}">${by(n)}</text>`;
    });
    cities.forEach(([c, r, , n], i) => {
      const [x, y] = pos(c, r);
      top += MARK.city(x, y - (i ? 0 : 6), i ? .8 : 1.15) + (n ? `<text x="${x}" y="${y + 30}">${civName()}</text>` : '');
    });
    return `<svg viewBox="140 -50 1180 500" preserveAspectRatio="xMidYMid meet"><g fill="#00000026">${fog}</g>${land}<g fill="#a62b2322" stroke="#a62b23" stroke-width="2.5" stroke-dasharray="7 5">${own}</g>${river}${decor}${top}</svg>`;
  }

  // 추천 옆에 붙는 작은 땅 지도. 내가 밝힌 칸만 그려요. 별이 추천 자리, 흰 점이 지금 위치예요.
  const GROUND = { g: '#86b153', p: '#cdb85c', d: '#e3cf8b', t: '#b3b79a', s: '#eef2f3', c: '#58a7b8', o: '#3d8698' };
  // 확대, 축소와 끌기: eye 에 지금 보는 곳을 적어 둬요. w 는 보이는 너비, x y 는 옮긴 거리. 추천 자리가 바뀌면 처음으로 돌아가요.
  const eye = { tip: {}, land: {} };
  // o: 가운데 칸 [가로, 세로]  base: 처음에 보여 줄 범위 { x, y, w, h }  over: 땅 위에 그릴 것(보이는 너비) => svg
  function mapFig(kind, of, o, base, over, note) {
    const g = grid(link), e = eye[kind], spot = p => { const [dx, up] = g.diff(o, p); return [dx * W / 2, -up * R * 1.5]; };
    if (e.of !== of) Object.assign(e, { of, w: base.w, x: base.x, y: base.y });
    const all = Object.entries(link.plots).map(([k, t]) => { const p = k.split(',').map(Number); return [...spot(p), t]; });
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of all) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const tall = base.h / base.w, min = Math.min(base.w, W * 5), max = Math.max(base.w, x1 - x0 + W * 2, (y1 - y0 + R * 3) / tall), lim = (n, a, b) => Math.min(b, Math.max(a, n));
    e.w = lim(e.w, min, max); e.x = lim(e.x, x0, x1); e.y = lim(e.y, y0, y1);
    e.base = base; e.all = { w: max, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; e.box = [x0, y0, x1, y1];
    const w = e.w, h = w * tall, near = w < W * 15, mid = w < W * 30, ground = {}, n1 = n => n.toFixed(1);
    let own = '', river = '', mark = '', names = '';
    for (const [x, y, t] of all) {
      if (Math.abs(x - e.x) > w + W || Math.abs(y - e.y) > h + R * 2) continue; // 끌 때 바로 보이게 둘레도 조금 더 그려요
      const is = c => t.fl.includes(c), c = is('k') ? '#6cc0d6' : is('m') && !mid ? '#6c7476' : GROUND[t.t] || '#8d9496', ring = k => `M${[0, 1, 2, 3, 4, 5].map(i => corner(x, y, i, k)).join('L')}Z`;
      ground[c] = (ground[c] || '') + ring(R - .5);
      if (t.o === 'm') own += ring(R - 4);
      for (const [f, i] of [['1', 1], ['2', 2], ['3', 3]]) if (is(f)) river += `M${corner(x, y, i)}L${corner(x, y, i + 1)}`;
      if (is('x')) continue; // 도시는 맨 위에 따로 그려요
      if (is('m')) { if (mid) mark += MARK.m(x, y); }
      else if (near) { if (is('h')) mark += MARK.h(x, y); if (/^FOREST/.test(t.f)) mark += MARK.f(x, y); if (/^JUNGLE/.test(t.f)) mark += MARK.j(x, y); if (t.t === 'd' && !is('h')) mark += MARK.d(x, y); }
      const name = t.i === 'GOODY_HUT' ? '마을' : t.i === 'BARBARIAN_CAMP' ? '야만인' : RESOURCES[t.r]?.[0];
      if (name && near) names += `<text x="${n1(x)}" y="${n1(y + 30)}">${name}</text>`;
      else if (name && mid) names += `<circle cx="${n1(x)}" cy="${n1(y)}" r="9" fill="${t.i === 'BARBARIAN_CAMP' ? '#a62b23' : t.c === 'L' ? '#c9569c' : '#fff'}"/>`;
    }
    const big = w / (W * 9), text = Math.max(1, big * .8); // 멀리서 볼 때는 도시와 별을 크게
    const city = (p, name, other) => { const [x, y] = spot(p), k = Math.max(1, big * .7); return `<g${other ? ' opacity=".75" filter="grayscale(1)"' : ''}>${MARK.city(x, y, k)}</g>${name ? `<text x="${n1(x)}" y="${n1(y + 34 * k)}" style="font-size:${n1(21 * text)}px">${esc(name)}</text>` : ''}`; };
    const star = p => { const [x, y] = spot(p), k = Math.max(1, big * .8); return `<polygon points="${[...Array(10).keys()].map(i => { const a = Math.PI / 5 * i - Math.PI / 2, r = (i % 2 ? 11 : 25) * k; return n1(x + r * Math.cos(a)) + ',' + n1(y - 10 + r * Math.sin(a)); }).join(' ')}" fill="#f2b632" stroke="#12262a" stroke-width="${n1(5 * k)}" stroke-linejoin="round"/>`; };
    const dot = (p, k = Math.max(1, big * .7)) => { const [x, y] = spot(p); return `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(13 * k)}" fill="#fff" stroke="#12262a" stroke-width="${n1(5 * k)}"/>`; };
    const towns = link.others.map(c => city(c, '', true)).join('') + link.cities.map(c => city([c.x, c.y], w < W * 45 ? c.name : '')).join('') + (link.foes || []).map(f => { const [x, y] = spot([f.x, f.y]), k = Math.max(1, big * .7); return `<g class="foe"><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(15 * k)}" fill="#a62b23" stroke="#fff" stroke-width="${n1(4 * k)}"/><path d="M${n1(x)} ${n1(y - 8 * k)}V${n1(y + 1 * k)}M${n1(x)} ${n1(y + 6 * k)}v${n1(k)}" stroke="#fff" stroke-width="${n1(4 * k)}" stroke-linecap="round"/></g>`; }).join('');
    const key = (id, label, sign, off) => `<button type="button" id="z-${kind}-${id}" data-zoom="${id}" data-kind="${kind}" aria-label="${label}" title="${label}" ${off ? 'disabled' : ''}>${sign}</button>`;
    return `<figure class="lm ${kind}"><svg data-map="${kind}" viewBox="${n1(e.x - w / 2)} ${n1(e.y - h / 2)} ${n1(w)} ${n1(h)}" role="img" aria-label="내가 밝힌 땅 지도. 별이 추천 자리예요.">${Object.entries(ground).map(([c, d]) => `<path d="${d}" fill="${c}"/>`).join('')}<path d="${own}" fill="#a62b2322" stroke="#a62b23" stroke-width="2.5" stroke-dasharray="7 5"/><path d="${river}" fill="none" stroke="#2f9fb0" stroke-width="9" stroke-linecap="round"/>${mark}${names}${towns}${over({ star, dot, spot })}</svg>
      <div class="zoom">${key('out', '축소', '−', w > max - 1)}${key('in', '확대', '+', w < min + 1)}${key('all', '밝힌 땅 전체 보기', '전체', false)}${key('home', '처음 자리로', '처음', false)}</div><figcaption>${note}</figcaption></figure>`;
  }
  function landMap(m) {
    const g = grid(link), at = t => [t.x * W / 2, -t.y * R * 1.5], pts = m.tiles.map(at), here = m.a.join() === m.b.join();
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs) - W / 2, x1 = Math.max(...xs) + W / 2, y0 = Math.min(...ys) - R, y1 = Math.max(...ys) + R;
    return mapFig('tip', m.b.join() + '/' + g.dist(m.a, m.b), m.mid, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 },
      ({ star, dot, spot }) => (here ? '' : `<path d="M${spot(m.a).join(' ')}L${spot(m.b).join(' ')}" stroke="#fff" stroke-width="5" stroke-dasharray="10 9"/>${dot(m.a)}`) + star(m.b),
      `별이 추천 자리${here ? '이고, 지금 서 있는 칸이에요' : '예요. 흰 점은 지금 위치예요'}`);
  }
  // 지금 지을 수 있는 특수지구마다 어느 칸이 좋은지
  function placeList() {
    const list = landNow.places || []; if (!list.length) return '';
    return `<h3 class="gap">지금 지을 수 있는 특수지구 자리</h3><ul class="todo">${list.map(p => `<li class="plain"><b>${esc(link.cities.find(c => c.x === p.x && c.y === p.y)?.name || '')}: ${nm(thing(p.base, p.own))}${p.n ? ` +${p.n}` : ''}</b><span class="soft">도시에서 ${p.say} 간 칸이에요. ${easy(p.why)}.</span></li>`).join('')}</ul>`;
  }
  // 지도 탭: 내가 밝힌 땅 전체
  function landTab() {
    if (!landNow) return `<h2>내가 밝힌 땅</h2><p class="lead" style="display:block">게임과 연결되고 땅 읽기가 켜지면 여기에 지도가 나와요.</p>`;
    const home = link.cities.find(c => c.capital) || link.cities[0] || link.units.find(u => u.founds) || link.units[0], k = Object.keys(link.plots)[0]; if (!home && !k) return '<h2>내가 밝힌 땅</h2><p>아직 밝힌 땅이 없어요.</p>';
    const o = home ? [home.x, home.y] : k.split(',').map(Number), stars = [...landNow.settle, landNow.plan, landNow.build, landNow.hut].filter(x => x?.to).map(x => x.to);
    const wide = Math.max(1, innerWidth - 30), tall = Math.max(.6, Math.min(1.6, (innerHeight - 250) / wide)), w = W * 13;
    return `<h2>내가 밝힌 땅</h2>${mapFig('land', o.join(), o, { x: 0, y: 0, w, h: w * tall }, ({ star, dot }) => link.units.map(u => dot([u.x, u.y])).join('') + stars.map(star).join(''), '별은 추천 자리, 흰 점은 내 유닛, 빨간 느낌표는 보이는 적, 회색 도시는 다른 나라예요. 끌어서 옮기고, 마우스 휠로 확대해요.')}${placeList()}`;
  }
  const paint = kind => kind === 'tip' ? live() : draw(true);
  function zoom(kind, how, at) {
    const e = eye[kind]; if (!e.base) return;
    if (how === 'all') Object.assign(e, e.all);
    else if (how === 'home') Object.assign(e, { w: e.base.w, x: e.base.x, y: e.base.y });
    else {
      const k = typeof how === 'number' ? how : how === 'in' ? 1 / 1.5 : 1.5, w = Math.min(e.all.w, Math.max(Math.min(e.base.w, W * 5), e.w * k));
      if (at) { e.x = at[0] + (e.x - at[0]) * w / e.w; e.y = at[1] + (e.y - at[1]) * w / e.w; } // 마우스가 가리키는 곳은 그 자리에
      e.w = w;
    }
    paint(kind);
  }

  // ── 길잡이 ──
  const vics = () => Object.entries(VICTORY).filter(([k, v]) => (!v.only || v.only === S.ed) && !S.off.includes(k));
  // 노릴 승리. 직접 안 정했으면, 게임과 연결됐을 때는 제일 잘 맞는 걸 저절로 골라요
  const goalKey = () => vics().some(([k]) => k === S.goal) ? S.goal : S.auto && game ? rank().find(x => !x.off)?.k || '' : '';
  const short = () => S.last && (S.last - S.from + 1) / rate() < 300; // 승리를 끝내기엔 짧은 판
  // 이번 판에서 조심할 것
  function match() {
    const out = [];
    if (S.mp) out.push(['사람과 하는 판', '사람은 AI보다 일찍 쳐들어와요. 투석병을 먼저 챙기고, 믿을 만한 사람과는 우호 선언을 해요.']);
    if (late()) out.push([`${ERAS[S.era] || '늦은 시대'}에 시작`, '개척자가 여럿이면 첫 턴에 바로 도시를 펴요. 초반 순서는 건너뛰고 특수지구부터 지어요.']);
    if (S.off.length) out.push(['꺼 둔 승리', `${S.off.filter(k => VICTORY[k] && (!VICTORY[k].only || VICTORY[k].only === S.ed)).map(k => VICTORY[k].name).join(', ')}. 추천에서 뺐어요.`]);
    if (short()) out.push([`${S.last}턴에 끝나는 짧은 판`, '승리를 끝까지 못 갈 수 있어요. 도시, 특수지구, 불가사의를 늘려서 점수를 높여요.']);
    if (S.calm) out.push(['야만인이 없는 판', '군대를 조금 늦게 뽑아도 돼요. 그만큼 개척자를 먼저 뽑아요.']);
    for (const m of S.modes) if (MODES[m]) out.push([tt(`[${MODES[m][0]}|${MODES[m][1]}]`), MODES[m][2]]);
    return out.filter(([, t]) => !t.startsWith('. '));
  }
  const matchBox = () => { const m = match(); return m.length ? `<div class="side match"><h3>이번 판은 이래요</h3><dl class="perks">${m.map(([a, b]) => `<dt>${a}</dt><dd>${easy(b)}</dd>`).join('')}</dl></div>` : ''; };
  // ── 승리까지 가는 길 ──
  const road = () => { const k = goalKey(); return k ? roadOf(k, S.auto ? game : null, S.ed, S.done) : null; };
  // 게임이 알려 준 내 진행. 세계 순위 화면에도 있는 숫자예요
  const PROGRESS = { sci: w => w.lightPer ? `탐사선이 ${w.light}/${w.lightNeed}광년 갔어요. 한 턴에 ${w.lightPer}광년씩, 약 ${Math.max(0, Math.ceil((w.lightNeed - w.light) / w.lightPer))}턴 남았어요.` : '', cul: w => w.tourNeed > 1 ? `해외 관광객 ${w.tour}/${w.tourNeed}명이에요.` : '', dom: w => `차지한 수도가 ${w.caps}개예요.`, rel: w => w.faith ? `내 종교를 믿는 도시가 ${w.follow}곳이에요.` : '', dip: w => `외교 승점 ${w.dip}/20점이에요.` };
  function roadBox(key) {
    const r = key ? roadOf(key, S.auto ? game : null, S.ed, S.done) : road(); if (!r?.list.length) return '';
    const w = S.auto && game?.win?.done ? PROGRESS[r.goal](game.win) : '';
    return `<div class="way"><h2>${VICTORY[r.goal].name}까지 가는 길 <small>${r.count}/${r.list.length}</small></h2><p class="${w ? 'prog' : 'lead'}">${w || '첫 도시부터 마지막 턴까지 순서대로예요. 턴은 이때쯤이면 좋다는 어림이고, 늦어도 괜찮아요.'}</p>
      ${r.list.map((x, i) => `<details id="w-${x.id}" class="${x.ok ? 'ok' : x === r.now ? 'cur' : ''}" ${x === r.now ? 'open' : ''}><summary><i>${x.ok ? '✓' : i + 1}</i><span>${nm(x.t)}${x.auto ? ' <small>자동 확인</small>' : ''}<small class="by">${tt(`{${x.by}}턴쯤`)}</small></span></summary><p>${easy(x.how)}</p><p class="soft">${easy(x.why)}</p>${x.auto ? '' : `<label class="check"><input type="checkbox" id="${x.key}" data-done="${x.key}" ${x.ok ? 'checked' : ''}> 했어요</label>`}</details>`).join('')}</div>`;
  }

  // 지금 쓸 수 있는 정책 카드 중에 무엇이 좋은지. 공짜로 바꿀 수 없는 턴에도 미리 볼 수 있어요
  function policyBox() {
    const p = S.auto && game?.policy; if (!p?.slots.length) return '';
    const { plan: list } = pickPolicies(p, policyView(game, { r: rate(), goal: goalKey(), ed: S.ed, calm: S.calm, threat: !!landNow?.danger.city })), now = p.slots.map(s => s.card);
    return `<div class="way"><h2>지금 좋은 정책 카드</h2><p class="prog">${p.gov && GOVERNMENTS[p.gov] ? `지금 정부: ${nm(`[${GOVERNMENTS[p.gov][1]}|${title(p.gov)}]`)}. ` : ''}${p.free ? '이번 턴에 공짜로 바꿀 수 있어요.' : '다음 사회 제도를 끝낸 턴에 공짜로 바꿔요.'}</p><ul class="todo">${list.filter(x => x.card).map(x => `<li class="plain"><b>${nm(POLICY[x.card] ? cardName(x.card) : title(x.card))} <small>${SLOTS[x.slot][0]}${now.includes(x.card) ? ' · 꽂혀 있음' : ' · 새로'}</small></b><span class="soft">${POLICY[x.card] ? easy(POLICY[x.card][2]) + '.' : '직접 고른 카드라 그대로 둬요.'}</span></li>`).join('')}</ul></div>`;
  }

  // ── 판 돌아보기 ──
  const WON = { TECHNOLOGY: '과학', CULTURE: '문화', CONQUEST: '지배', RELIGIOUS: '종교', DIPLOMATIC: '외교', SCORE: '점수' };
  const tale = () => [S.story, S.old].find(s => s?.rows?.length >= 10) || null;
  function recapPage() {
    const s = tale(); if (!s) return '<h2>판 돌아보기</h2><p class="lead">10턴 넘게 하면 여기서 잘한 점과 다음에 고칠 점을 볼 수 있어요.</p><p><a class="btn" href="#first">돌아가기</a></p>';
    const x = recap(s), name = CIV_NAMES[s.civ]?.[0] || '내 문명', won = s.end && WON[s.end.what];
    const head = !s.end ? `${s.rows.at(-1)[0]}턴까지 했어요` : s.end.won ? `${won ? won + ' 승리로 ' : ''}이겼어요!` : `${won ? `다른 문명이 ${won} 승리로 먼저 이겼어요` : '이번 판은 졌어요'}`;
    const list = (h, a, none) => `<section><h3 class="gap">${h}</h3>${a.length ? `<ul class="todo">${a.map(([t, w]) => `<li class="plain"><b>${nm(t)}</b><span class="soft">${easy(w)}</span></li>`).join('')}</ul>` : `<p>${none}</p>`}</section>`;
    return `<h2>${esc(name)}: ${head}</h2><p class="lead">${x.turns}턴 동안의 내 기록만 보고 골랐어요.${s.end && !s.end.won ? ' 져도 괜찮아요. 아래 것만 바꿔 봐요.' : ''}</p>
      <div class="cols">${list('잘한 점', x.good, '아직 뚜렷한 게 없어요. 아래 하나만 고쳐도 다음 판이 달라져요.')}${list('다음에 고칠 점', x.fix, '크게 고칠 게 안 보여요. 난이도를 한 단계 올려 봐도 좋아요.')}</div>
      ${x.table.length ? `<h3 class="gap">턴마다 내 나라</h3><table class="tale"><thead><tr><th>턴</th><th>도시</th><th>인구</th><th>기술</th><th>과학</th></tr></thead><tbody>${x.table.map(({ want, row }) => `<tr><td>${row[0]}</td><td>${row[1]}${want ? ` <small>/ 목표 ${want}</small>` : ''}</td><td>${row[2]}</td><td>${row[3]}</td><td>${row[5] ?? '-'}</td></tr>`).join('')}</tbody></table>` : ''}
      <p style="margin-top:18px"><a class="btn" href="#first">새 판 준비하기</a></p>`;
  }
  const taleLink = () => tale() && (!game || S.story?.end) ? `<p class="tip"><a href="#recap">${CIV_NAMES[tale().civ]?.[0] || '지난'} 판 돌아보기</a></p>` : '';

  function guide() {
    const cur = stageNo(), n = synced() ? peek ?? cur : cur, s = STAGES[n], next = STAGES[n + 1];
    const key = goalKey(), goal = VICTORY[key], own = key && key === S.goal;
    const list = s.todo.map(by).map(([t, w, a], i) => [s.id + '-' + i, t, w, S.auto && game && a?.(game)]);
    if (s.phase && goal) goal.tasks[s.phase].forEach((t, i) => list.push([s.id + '-' + key + i, ...t]));
    const until = next ? `${startOf(s)}~${startOf(next) - 1}턴` : `${startOf(s)}턴부터`;
    return `<div class="cols"><section>
      <h2>${by(s.name)}</h2><p class="lead">${until}에 할 일이에요. 이것만 해도 충분해요.</p>${n === cur ? '' : `<p class="tip">${n > cur ? '아직 안 온 시기를 미리' : '지나간 시기를 다시'} 보고 있어요. <button type="button" data-act="nowstage">지금 시기로</button></p>`}
      <div class="stages">${STAGES.map((x, i) => `<button type="button" data-go="${startOf(x)}" class="${i < n ? 'past' : i === n ? 'now' : ''}" data-i="${i}" aria-label="${by(x.name)}, ${startOf(x)}턴부터${synced() ? ' 미리 보기' : '로 가기'}" title="${by(x.name)}"></button>`).join('')}</div>
      <ul class="todo">${list.map(([id, t, w, a]) => `<li><label><input type="checkbox" id="t-${id}" data-done="${id}" ${S.done[id] || a ? 'checked' : ''}><span><b>${nm(t)}${a ? ' <small>자동 확인</small>' : ''}</b><span>${easy(w)}</span></span></label></li>`).join('')}</ul>
      ${s.phase && !goal ? `<p style="margin-top:18px"><a class="btn" href="#victory">승리 방향을 정하면 할 일이 더 나와요</a></p>` : ''}
      ${roadBox()}${policyBox()}
    </section><div>${matchBox()}
      <div class="side"><h3>이 시기가 끝날 때 목표</h3><dl>${Object.entries(s.goal).map(([k, v]) => `<dt>${nm(k)}</dt><dd>${nm(v)}${k === '도시' && game?.cities ? ` <small>(지금 ${+game.cities}개)</small>` : ''}</dd>`).join('')}</dl></div>
      <div class="side">${goal ? `<h3>${own ? '노리는 승리' : '추천하는 승리'}: ${goal.name}</h3><p>${goal.need[S.ed]}</p>${own ? '' : `<p>${nm(rank()[0].because)} 내 문명과 땅을 보고 저절로 골랐어요.</p>`}<a href="#victory">${own ? '바꾸기' : '다른 승리 보기'}</a>` : `<h3>아직 승리를 안 정했어요</h3><p>${s.phase ? '이제 하나로 모을 때예요. 질문 몇 개만 누르면 추천해 드려요.' : tt('{100}턴쯤까지는 안 정해도 괜찮아요. 지금은 도시를 늘리는 게 먼저예요.')}</p><a href="#victory">추천받아 보기</a>`}</div>
      <div class="side"><h3>${LEVELS[S.diff][0]} 난이도라면</h3><p>${LEVEL_TIPS[level()].what} ${easy(LEVEL_TIPS[level()][s.phase ? 'late' : 'early'])}</p><a href="#setup">난이도와 속도 바꾸기</a></div>
      <div class="side"><h3>${josa(civName(), '이', '가')} 좋은 점</h3>${perks() ? `<dl class="perks" style="display:block">${perks().map(([a, b]) => `<dt>${nm(a)}</dt><dd>${nm(b)}</dd>`).join('')}</dl>` : `<p class="perks">${tt('이 문명만의 설명은 아직 없어요. 게임 안 [문명 백과|Civilopedia]에서 볼 수 있어요. 여기 할 일은 어느 문명이든 똑같이 통해요.')}</p>`}</div>
    </div></div>`;
  }

  // ── 첫 판 따라하기 ──
  // 게임 화면을 아주 단순하게 그린 그림. 어디를 봐야 하는지만 붉게 칠해요.
  const SPOT = { br: '오른쪽 아래', bl: '왼쪽 아래', tl: '왼쪽 위', tr: '오른쪽 위', mid: '지도 가운데' };
  const screen = at => {
    const on = k => at === k ? 'class="on"' : '';
    return `<svg class="screen" viewBox="0 0 200 116" role="img" aria-label="게임 화면의 ${SPOT[at]}를 보세요"><rect class="bg" x="1" y="1" width="198" height="114" rx="6"/><rect class="top" x="1" y="1" width="198" height="9" rx="4"/>
      <g ${on('tl')}><circle cx="14" cy="22" r="6"/><circle cx="29" cy="22" r="6"/><circle cx="44" cy="22" r="6"/><rect x="8" y="33" width="44" height="12" rx="3"/></g>
      <g ${on('tr')}><circle cx="186" cy="22" r="6"/><circle cx="171" cy="22" r="6"/><circle cx="156" cy="22" r="6"/></g>
      <g ${on('bl')}><rect x="7" y="79" width="48" height="30" rx="4"/></g>
      <g ${on('br')}><rect x="112" y="88" width="46" height="21" rx="4"/><circle cx="177" cy="93" r="15"/></g>
      <g ${on('mid')}><path d="M100 39l17 10v20l-17 10-17-10V49z"/></g></svg>`;
  };
  const askBox = id => { const x = START[id]; return `<fieldset><legend>${x.q}</legend><p class="hint">${x.hint}</p><div class="opts">${x.opts.map(([n, d, c], i) => `<button type="button" id="s-${id}-${i}" class="pick" data-start="${id}" data-i="${i}" aria-pressed="${S.start[id] === i}">${c ? `<i style="background:${c}"></i>` : ''}<span>${n}${d ? `<small>${d}</small>` : ''}</span></button>`).join('')}</div></fieldset>`; };
  // 시작 땅에서 고른 답을 승리 추천에도 이어 줘요
  function landToVictory() {
    const a = S.start;
    if (a.mtn != null || a.land != null || a.water != null) S.ans.land = a.mtn === 0 ? 0 : a.water === 1 || a.land === 0 || a.land === 3 ? 1 : 2;
    if (a.near === 1) S.ans.near = 2;
  }
  function first() {
    const p = plan(S.start, level(), S.civ, rules()), say = x => tt(typeof x === 'function' ? x(p) : x), n = Math.min(S.step, STEPS.length), x = STEPS[n];
    const now = !game?.cities && landNow?.settle[0]; if (now) p.where = now.t + '.'; // 땅을 직접 봤으면 그 추천을 그대로 써요
    const known = START.water && ['water', 'land', 'res', 'mtn'].filter(k => S.start[k] != null).length;
    const groups = [...new Set(STEPS.map(s => s.when))];
    return `<div class="cols"><section>${taleLink()}
      ${x ? `<div class="step"><p class="when">${tt(x.when)}<span>${n + 1} / ${STEPS.length}</span></p><h2>${nm(say(x.t))}</h2>
        <div class="how">${screen(x.spot)}<p>${easy(say(x.how))}</p></div>
        ${x.pickers ? `<div class="two"><div><label for="civ">문명</label>${pick('civ', civs(), S.civ)}</div><div><label for="speed">게임 속도</label>${pick('speed', SPEED, S.speed)}</div><div><label for="diff">난이도</label>${pick('diff', LEVELS, S.diff)}</div></div><p class="tip">${LEVEL_TIPS[level()].what} ${easy(LEVEL_TIPS[level()].early)}</p>` : ''}
        ${x.ask && landNow ? '<p class="tip">게임에서 읽어서 저절로 골랐어요. 안 눌러도 돼요.</p>' : ''}${(x.ask || []).map(askBox).join('')}
        ${x.ask && x.id === 'nb' && S.start.near != null ? `<p class="tip">${easy(p.warn.at(-1))}</p>` : ''}
        <p class="whybox"><b>왜요?</b> ${easy(say(x.why))}</p>
        <div class="row"><button type="button" class="main" data-step-go="${n + 1}">${n === STEPS.length - 1 ? '길잡이로 넘어가기' : '했어요, 다음'}</button>${n ? `<button type="button" data-step-go="${n - 1}">이전</button>` : ''}</div></div>`
      : `<div class="step"><h2>${tt('첫 {30}턴을 끝냈어요')}</h2><p class="lead">이제 길잡이를 따라 도시를 늘리면 돼요.</p><div class="row" style="margin-top:16px"><a class="btn" href="#guide">길잡이 보기</a><button type="button" data-step-go="0">처음부터 다시 보기</button></div></div>`}
      <div class="all">${groups.map(g => `<h3>${tt(g)}</h3><ol>${STEPS.map((s, i) => [s, i]).filter(([s]) => s.when === g).map(([s, i]) => `<li class="${i < n ? 'did' : i === n ? 'cur' : ''}"><button type="button" data-step-go="${i}">${nm(say(s.t))}</button></li>`).join('')}</ol>`).join('')}</div>
    </section><div>${matchBox()}
      <div class="side"><h3>내 땅에 맞춘 순서</h3>${known ? '' : '<p>"내 땅 살펴보고 고르기"에서 고르면 여기가 내 땅에 맞게 바뀌어요. 지금은 기본 순서예요.</p>'}
        <dl class="order"><dt>생산</dt><dd>${nm(p.build.join(' → '), true)}</dd><dt>연구</dt><dd>${p.tech.join(' → ')}</dd></dl>
        ${p.warn.map(w => `<p class="tip">${easy(w)}</p>`).join('')}</div>
      <div class="side road"><h3>어디서 시작해도 가는 길은 같아요</h3><ol>
        <li class="${n < STEPS.length ? 'cur' : 'did'}"><b>${tt('1~{30}턴')}</b> 내 땅에 맞게 자리 잡기</li><li><b>${tt('{31}~{100}턴')}</b> 도시를 5~7개로 늘리기. 어느 땅이든 같아요.</li><li><b>${tt('{100}턴쯤')}</b> 그때 제일 유리한 승리 고르기</li></ol>
        ${known ? `<p>지금은 <b>${rank()[0]?.v.name || '점수 승리'}</b>가 잘 맞아요. 나중에 바뀌어도 괜찮아요.</p>` : ''}</div>
    </div></div>`;
  }

  // ── 승리 추천 ──
  function rank() {
    const old = age() > 100;
    return vics().map(([k, v]) => {
      const [base, because] = CIVS[S.civ]?.vic?.[k] || BASE_VIC[k];
      let p = 4 + base; const why = []; let off = '';
      QUESTIONS.forEach(x => { const o = x.opts[S.ans[x.id]]; if (!o) return; const d = o[1][k] || 0; p += d; if (d && o[2]) why.push(o[2]); });
      if (k === 'rel' && S.ans.rel === 2) off = '내 종교가 없으면 할 수 없어요';
      if (k === 'rel' && old && S.ans.rel === 1) { p -= 3; why.push('이 시기엔 종교를 만들 자리가 거의 안 남아 있어요'); }
      if (k === 'dom') {
        if (S.speed === 'online' || S.speed === 'quick') { p -= 1; why.push('속도가 빨라서 군대가 도착하기 전에 시대가 바뀌기 쉬워요'); }
        if (S.speed === 'epic' || S.speed === 'marathon') { p += 1; why.push('속도가 느려서 강한 유닛을 오래 쓸 수 있어요'); }
        if (['hard', 'top'].includes(level())) { p -= 1; why.push('이 난이도는 AI 유닛이 더 세요'); }
      }
      return { k, v, p: off ? -1 : Math.max(0, p), why, off, because };
    }).sort((a, b) => b.p - a.p);
  }
  function victory() {
    const r = rank(), cnt = QUESTIONS.filter(x => S.ans[x.id] != null).length;
    return `<div class="cols"><section>
      <h2>지금 어떤 승리가 좋을까?</h2><p class="lead">세계 순위처럼 게임 화면에서 볼 수 있는 것만 물어봐요. 아는 것만 누르고, ${tt('{20}~{30}')}턴마다 다시 눌러 보면 상황에 맞게 순위가 바뀌어요.</p>
      ${QUESTIONS.map(x => `<fieldset><legend>${x.q}</legend>${x.hint ? `<p class="hint">${x.hint}</p>` : ''}<div class="opts">${x.opts.map((o, i) => `<button type="button" id="a-${x.id}-${i}" data-ans="${x.id}" data-i="${i}" aria-pressed="${S.ans[x.id] === i}">${o[0]}</button>`).join('')}</div></fieldset>`).join('')}
    </section><section>
      <h2>추천 순위</h2><p class="lead">${cnt ? `${cnt}개 답을 반영했어요.` : '아직은 내 문명의 기본 성향만 본 순위예요.'}</p>
      ${r.length ? '' : '<p>이 판은 점수 승리만 있어요. 마지막 턴에 점수가 제일 높으면 이겨요. 도시, 특수지구, 불가사의를 늘려요.</p>'}<ol class="rank">${r.map((x, i) => `<li class="${x.off ? 'off' : ''}"><div class="top"><span>${x.v.name}</span><span>${x.off ? '불가' : i === 0 ? '추천' : x.p >= 7 ? '좋음' : x.p >= 4 ? '가능' : '비추천'}</span></div>
        <div class="bar"><i style="width:${x.off ? 0 : Math.max(4, Math.min(100, x.p / 15 * 100))}%;background:${x.v.color}"></i></div>
        <p>${x.off || nm((x.why.length ? x.why.join('. ') + '. ' : '') + x.because)}</p>
        <p>이기는 법: ${x.v.need[S.ed]}</p>
        ${x.off ? '' : `<button type="button" data-goal="${x.k}" class="${S.goal !== x.k && i === 0 ? 'main' : ''}">${S.goal === x.k ? '정한 승리 취소하기' : '이걸로 정하기'}</button>`}</li>`).join('')}</ol>
      <p class="lead" style="margin-top:16px">아무도 못 이긴 채 마지막 턴이 되면 점수가 제일 높은 문명이 이겨요. 점수 승리는 따로 노리지 않아도 돼요.</p>
    </section></div>${roadBox(goalKey() || r.find(x => !x.off)?.k)}`;
  }

  // ── 상황 카드 ──
  function cardList() {
    const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean), text = c => nm([c.t, c.key, c.cat, c.why, ...c.do.map(by)].join(' '), true).toLowerCase(); // 영어 이름으로도 찾을 수 있어요
    const hit = CARDS.filter(c => (!c.ed || c.ed.includes(S.ed)) && (!cat || c.cat === cat) && (!w.length || w.every(x => text(c).includes(x))));
    return hit.length ? hit.map(c => card(c)).join('') : `<p>맞는 카드가 없어요. <a href="#notes">메모에 적어 두면</a> 다음에 카드로 만들 수 있어요.</p>`;
  }
  // why 는 저절로 띄운 까닭. 게임에서 온 도시 이름이 들어 있을 수 있어요
  function card(c, why = '', open = false) {
    told = new Set(); return `<details data-card="${c.id}" ${open ? 'open' : ''}><summary>${nm(c.t)}</summary>${why ? `<p class="seen">${nm(esc(why))}</p>` : ''}<ol>${c.do.map(d => `<li>${easy(d)}</li>`).join('')}</ol><p>${easy(c.why)}</p>${c.rome && S.civ === 'ROME' ? `<p class="rome"><b>로마라면</b> ${nm(c.rome)}</p>` : ''}${c.hard && ['hard', 'top'].includes(level()) ? `<p class="rome"><b>${LEVELS[S.diff][0].split(' (')[0]} 난이도라면</b> ${easy(c.hard)}</p>` : ''}</details>`;
  }
  // 지금 상황에 맞는 카드. 게임과 연결됐을 때만 알아요
  const fits = () => game && S.auto ? cardsNow(game, { land: landNow, r: rate(), ed: S.ed }) : [];
  let cardOpen = null; // 추천 아래에서 펼쳐 읽는 중인 카드. 접을 때까지 그대로 둬요
  const cardTip = () => { if (cardOpen) return cardOpen; return fits().find(x => S.cards[x.id] == null || S.cards[x.id] === game.turn); };
  const cards = () => `${fits().length ? `<h2>지금 상황에 맞는 카드</h2><div class="grid" id="fits">${fits().map(x => card(x.card, x.why)).join('')}</div>` : ''}<h2>무슨 일이 생겼어요?</h2>
    <input id="q" type="search" placeholder="예: 야만인, 골드, 쾌적도" aria-label="상황 검색" value="${esc(q)}">
    <div class="opts cats">${['', ...CATS].map(c => `<button type="button" data-cat="${c}" aria-pressed="${cat === c}">${c || '전체'}</button>`).join('')}</div>
    <div class="grid" id="hits">${cardList()}</div>`;

  // ── 메모 ──
  const notes = () => `<h2>막힌 순간 적어 두기</h2><p class="lead">게임하다 모르겠던 걸 짧게 적어요. 모아서 복사한 뒤 Claude에게 붙여넣으면 새 상황 카드로 만들 수 있어요.</p>
    <textarea id="draft" aria-label="메모" placeholder="예: 도시국가가 갑자기 나한테 전쟁을 걸었다. 왜지?">${esc(S.draft)}</textarea>
    <div class="row"><button type="button" class="main" data-act="add">저장</button>${S.notes.length ? '<button type="button" data-act="copy">전부 복사</button>' : ''}</div>
    <p id="msg" class="lead" role="status"></p>
    <ul class="notes">${S.notes.map((n, i) => `<li><b>${+n.turn}턴</b><span>${esc(n.text)}</span><button type="button" data-del="${i}">지우기</button></li>`).join('')}</ul>${oddList()}`;

  // ── 설정 ──
  const pick = (id, obj, v) => `<select id="${id}">${Object.entries(obj).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${Array.isArray(n) ? n[0] : n}</option>`).join('')}</select>`;
  const civs = () => Object.fromEntries(Object.entries({ ...(CIV_NAMES[S.civ] ? {} : { [S.civ]: ['목록에 없는 문명'] }), ...CIV_NAMES }).map(([k, [ko, en]]) => [k, S.lang === 'en' && en ? `${ko} (${en})` : ko]));
  // 이 프로그램 자체의 설정. 오버레이에서만 보여요
  const SIZES = { '0.9': '작게', '1.0': '보통', '1.15': '크게', '1.3': '아주 크게' }, CLEARS = { '1.0': '안 비침', '0.9': '조금 비침', '0.8': '비침', '0.65': '많이 비침' };
  const UP = { latest: '지금 버전이 최신이에요.', down: '새 버전을 받는 중이에요.', wait: '새 버전이 있는지 보고 있어요.', fail: '지금은 새 버전을 확인하지 못했어요. 나중에 저절로 다시 봐요.', manual: '맥에서는 새 파일을 직접 받아서 바꿔요.' };
  const program = () => !GAME ? '' : `<h2>프로그램 설정</h2>
    ${up.state && up.state !== 'off' ? `<div class="field" id="up"><h3>운명6 ${PATCH.version}</h3><p class="hint">${up.state === 'ready' ? `새 버전 ${esc(up.version)}을 받아 뒀어요. 게임을 안 할 때 저절로 바뀌어요.` : UP[up.state] || ''}</p>${up.state === 'ready' && !up.game ? '<div class="row"><button type="button" class="main" data-act="update">지금 바꾸기</button></div>' : ''}</div>` : ''}
    ${!auto || auto === 'never' ? '' : `<div class="field"><label class="check"><input type="checkbox" id="with-game" ${auto === 'on' ? 'checked' : ''}> 문명 6 실행하면 자동으로 켜짐</label><p class="hint">${auto === 'on' ? '컴퓨터를 켜면 화면 없이 기다리다가, 문명 6을 켜면 나오고 끄면 들어가요. 닫기를 눌러도 다음 게임 때 다시 나와요. 완전히 끄려면 시계 옆 육각형 그림을 오른쪽 클릭해요.' : '켜면 컴퓨터를 켤 때 화면 없이 같이 켜져서 문명 6을 기다려요.'}</p></div>`}
    <div class="field"><label for="size">글자 크기</label>${pick('size', SIZES, S.size)}</div>
    <div class="field"><label for="clear">창 비침</label>${pick('clear', CLEARS, S.clear)}<p class="hint">뒤에 있는 게임 화면이 비쳐 보여요.</p></div>`;
  const setup = () => `${program()}<h2>판 설정</h2><p class="lead">${landNow ? '게임에서 읽어서 저절로 맞췄어요.' : '게임을 시작할 때 고른 것과 똑같이 맞춰 주세요.'}</p>
    <div class="field"><label for="civ">내 문명</label>${pick('civ', civs(), S.civ)}<p class="hint">문명마다 좋은 점과 어울리는 승리가 달라져요.</p></div>
    <div class="field"><label for="lang">게임 언어</label>${pick('lang', { en: '영어 (영어 이름도 같이 보기)', ko: '한국어 (한글만 보기)' }, S.lang)}</div>
    <div class="field"><label for="ed">게임 버전</label>${pick('ed', ED, S.ed)}<p class="hint">확장팩이 없으면 기본판이에요. 외교 승리는 몰려드는 폭풍에만 있어요.</p></div>
    <div class="field"><label for="speed">게임 속도</label>${pick('speed', SPEED, S.speed)}<p class="hint">속도에 맞춰 길잡이의 턴 구간이 자동으로 바뀌어요.</p></div>
    <div class="field"><label for="diff">난이도</label>${pick('diff', LEVELS, S.diff)}<p class="hint">난이도가 높을수록 수비를 먼저 추천해요.</p></div>
    <fieldset class="field"><legend>켜 둔 승리</legend><p class="hint">게임을 만들 때 끈 승리는 여기서도 꺼요. 추천에서 빠져요.</p>${Object.entries(VICTORY).filter(([, v]) => !v.only || v.only === S.ed).map(([k, v]) => `<label class="check"><input type="checkbox" id="v-${k}" data-vic="${k}" ${S.off.includes(k) ? '' : 'checked'}> ${v.name}</label>`).join('')}</fieldset>
    ${GAME ? `<div class="field"><label class="check"><input type="checkbox" id="auto" ${S.auto ? 'checked' : ''}> 게임 기록을 읽어서 자동으로 추천하기</label><p class="hint">내 문명과 내 도시 기록만 써요. 단축키: Ctrl+Shift+H 숨기기와 보이기, Ctrl+Shift+J 클릭 통과. 맥은 Ctrl 대신 Command예요.</p></div>${linkBox(true)}${checkBox()}` : ''}
    <div class="field"><h3>첫 판 추천 설정</h3><p>로마(트라야누스), 난이도 족장 또는 대장군, 판게아 맵, 소형 크기, 보통 속도예요.</p></div>
    <div class="field"><h3>새 판 시작</h3><p class="hint">턴, 체크, 승리 선택과 답을 비워요. 메모는 남아요.</p>
    <div class="row" style="margin-top:10px">${askReset ? '<button type="button" class="main" data-act="reset">네, 비울게요</button><button type="button" data-act="noreset">취소</button>' : '<button type="button" data-act="askreset">새 판 시작</button>'}</div></div>
    <div class="field" id="patch"><h3>${PATCH.no}번째 패치 (${PATCH.version})</h3><ul>${PATCH.news.map(x => `<li>${x}</li>`).join('')}</ul></div>`;

  // ── 그리기와 누르기 ──
  // 내용이 그대로면 다시 그리지 않아요. 게임에서 소식이 자주 와도 화면이 안 깜빡여요.
  const draw = soft => { shown = tab(); told = new Set(); const html = { first, guide, land: landTab, victory, cards, notes, setup, recap: recapPage }[tab()](); if (!soft || html !== drawn) view.innerHTML = html; drawn = html; };
  const redraw = id => { draw(); if (id) document.getElementById(id)?.focus({ preventScroll: true }); };

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.zoom) { zoom(d.kind, d.zoom); document.getElementById(b.id)?.focus({ preventScroll: true }); return; }
    if (d.step) setTurn(S.turn === 1 && d.step === '10' ? 10 : S.turn + +d.step);
    if (d.go) { if (synced()) { peek = +d.i === stageNo() ? null : +d.i; redraw(); } else setTurn(+d.go); }
    if (d.act === 'nowstage') { peek = null; redraw(); }
    if (d.w) { $('#word b').textContent = d.w + (S.lang === 'en' ? ` (${WORD[d.w][2]})` : ''); $('#word span').textContent = WORD[d.w][1]; $('#word').hidden = false; e.preventDefault(); }
    if (d.act === 'update') GAME?.update?.('install');
    if (d.act === 'odd') odd();
    if (d.act === 'tocheck') { addEventListener('hashchange', () => $('#check')?.scrollIntoView({ block: 'start' }), { once: true }); location.hash = '#setup'; }
    if (d.act === 'checkcopy') copyOut(checkText()).then(ok => { const p = $('#checkmsg'); if (p) p.textContent = ok ? '복사했어요. Claude에게 붙여 넣어 주세요.' : '복사가 막혔어요. 한 번 더 눌러 봐요.'; });
    if (d.act === 'oddclose') { oddOpen = false; $('#odd').innerHTML = ''; oddBox(); }
    if (d.act === 'oddcopy') copyOut(oddText(S.odd.slice(0, 1))).then(ok => { const p = $('#odd .soft'); if (p) p.textContent = ok ? '복사했어요. Claude에게 붙여 넣어 주세요.' : '복사가 막혔어요. 메모 탭에서 다시 눌러 봐요.'; });
    if (d.act === 'oddall') copyOut(oddText(S.odd)).then(ok => { $('#msg').textContent = ok ? '복사했어요. Claude에게 붙여 넣어 주세요.' : '복사가 막혔어요. 한 번 더 눌러 봐요.'; });
    if (d.act === 'oddclear') { S.odd = []; save(); redraw(); }
    if (d.act === 'noword') $('#word').hidden = true;
    if (d.start) { const i = +d.i; if (S.start[d.start] === i) delete S.start[d.start]; else S.start[d.start] = i; landToVictory(); save(); redraw(b.id); }
    if (d.stepGo) {
      S.step = +d.stepGo; save();
      if (S.step === STEPS.length) { if (!synced() && S.turn < startOf(STAGES[2])) setTurn(startOf(STAGES[2])); location.hash = '#guide'; }
      else { redraw(); view.scrollIntoView({ block: 'start' }); }
    }
    if (d.ans) { const i = +d.i; if (S.ans[d.ans] === i) delete S.ans[d.ans]; else S.ans[d.ans] = i; save(); redraw(b.id); }
    if (d.goal) { S.goal = S.goal === d.goal ? '' : d.goal; save(); redraw(); }
    if (d.cat != null) { cat = d.cat; redraw(); }
    if (d.del) { S.notes.splice(+d.del, 1); save(); redraw(); }
    if (d.win === 'close') GAME?.close();
    if (d.win === 'setup') location.hash = tab() === 'setup' ? '' : '#setup';
    if (d.win === 'fold') { folded = !folded; document.documentElement.classList.toggle('folded', folded); b.textContent = folded ? '펴기' : '접기'; GAME?.fold(folded); live(); }
    if (d.act === 'add') { const t = $('#draft').value.trim(); if (!t) return; S.notes.unshift({ turn: S.turn, text: t }); S.draft = ''; save(); redraw('draft'); }
    if (d.act === 'copy') navigator.clipboard.writeText(S.notes.map(n => `${n.turn}턴: ${n.text}`).join('\n')).then(() => $('#msg').textContent = '복사했어요.', () => $('#msg').textContent = '복사가 막혔어요. 아래 글을 직접 선택해서 복사해 주세요.');
    if (d.act === 'askreset') { askReset = true; redraw(); }
    if (d.act === 'noreset') { askReset = false; redraw(); }
    if (d.act === 'reset') { askReset = false; newGame(); S.turn = 1; save(); top_(); location.hash = '#first'; }
    if (d.mod === 'later') { S.link = 'no'; save(); live(); }
    else if (d.mod) { if (d.mod === 'install') S.link = ''; save(); askMod(d.mod); }
  });

  // ── 끌기 ── 지도를 잡으면 지도가, 다른 빈 곳을 잡으면 창이 움직여요
  let hold = null;
  const view_ = svg => { const b = svg.viewBox.baseVal, r = svg.getBoundingClientRect(); return { b, r, k: Math.max(b.width / r.width, b.height / r.height) }; };
  document.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button,a,input,textarea,select,summary,label')) return;
    const svg = e.target.closest('svg[data-map]');
    if (svg) { const v = view_(svg); pan = { svg, kind: svg.dataset.map, x: e.clientX, y: e.clientY, x0: v.b.x, y0: v.b.y, k: v.k }; svg.setPointerCapture(e.pointerId); e.preventDefault(); return; }
    if (!GAME?.drag || e.clientX >= document.documentElement.clientWidth - 12 && e.target.closest('body') && !e.target.closest('#win')) return; // 오른쪽 끝은 스크롤 막대
    hold = { x: e.screenX, y: e.screenY, on: false, el: e.target, id: e.pointerId };
  });
  document.addEventListener('pointermove', e => {
    if (pan) { const b = pan.svg.viewBox.baseVal; b.x = pan.x0 - (e.clientX - pan.x) * pan.k; b.y = pan.y0 - (e.clientY - pan.y) * pan.k; return; }
    if (!hold) return;
    if (!hold.on && Math.hypot(e.screenX - hold.x, e.screenY - hold.y) > 4) { hold.on = true; try { hold.el.setPointerCapture(hold.id); } catch { /* 이미 사라진 칸 */ } document.documentElement.classList.add('moving'); GAME.drag('start'); }
    if (hold.on) GAME.drag('move');
  });
  const letGo = () => {
    if (pan) { const { kind, svg } = pan, b = svg.viewBox.baseVal; eye[kind].x = b.x + b.width / 2; eye[kind].y = b.y + b.height / 2; pan = null; paint(kind); if (kind === 'land') live(); }
    if (hold?.on) { GAME.drag('end'); document.documentElement.classList.remove('moving'); }
    hold = null;
  };
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, letGo);
  // 지도 탭에서는 휠로 확대해요. 추천 옆 작은 지도에서는 화면을 내려야 하니까 단추만 써요
  document.addEventListener('wheel', e => {
    const svg = e.target.closest?.('svg[data-map=land]'); if (!svg) return; e.preventDefault(); if (pan) return;
    const { b, r, k } = view_(svg); zoom('land', e.deltaY > 0 ? 1.2 : 1 / 1.2, [b.x + b.width / 2 + (e.clientX - r.left - r.width / 2) * k, b.y + b.height / 2 + (e.clientY - r.top - r.height / 2) * k]);
  }, { passive: false });
  addEventListener('resize', () => { if (tab() === 'land') { eye.land.of = ''; draw(true); } });
  const look = () => { document.documentElement.style.setProperty('--clear', S.clear); GAME?.size?.(S.size); };
  // 판이 끝났거나(시작 화면, 게임 끔) 아직 안 켰으면 처음 상태로 돌아가요. 메모와 프로그램 설정은 남겨요.
  // 직접 고른 승리와 체크는 잠깐 간직했다가, 저장한 판을 다시 불러오면 돌려줘요.
  function clean() {
    if (S.seen && S.turn - S.from > 1) S.kept = { civ: S.seen, turn: S.turn, goal: S.goal, done: S.done, near: S.start.near, cards: S.cards };
    pan = null; newGame(); const { civ, speed, diff } = fresh(); S = { ...S, civ, speed, diff, turn: 1, seen: '' }; peek = null; past = {}; eye.tip = {}; eye.land = {};
    save(); top_(); if (['guide', 'land', 'victory'].includes(tab())) location.hash = '#first'; if (tab() !== 'notes') draw();
  }
  const newGame = () => { cardOpen = null; S = { ...S, goal: '', done: {}, cards: {}, ans: {}, start: {}, step: 0, ...plain() }; };
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'turn' && t.value) setTurn(+t.value);
    if (t.id === 'q') { q = t.value; $('#hits').innerHTML = cardList(); }
    if (t.id === 'oddsay' && S.odd[0]) { S.odd[0].say = t.value; save(); }
    if (t.id === 'draft') { S.draft = t.value; save(); }
    if (t.dataset.done) { if (t.checked) S.done[t.dataset.done] = 1; else delete S.done[t.dataset.done]; save(); if (t.dataset.done.startsWith('road-')) { redraw(); live(); } }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (['ed', 'speed', 'diff', 'civ', 'lang'].includes(t.id)) { S[t.id] = t.value; save(); top_(); redraw(t.id); live(); }
    if (t.id === 'turn') t.value = S.turn;
    if (t.dataset.vic) { S.off = S.off.filter(k => k !== t.dataset.vic); if (!t.checked) S.off.push(t.dataset.vic); save(); redraw(t.id); }
    if (t.id === 'with-game') GAME.auto(t.checked ? 'on' : 'off').then(x => { auto = x; redraw(t.id); });
    if (['size', 'clear'].includes(t.id)) { S[t.id] = t.value; save(); look(); redraw(t.id); }
    if (t.id === 'auto') { S.auto = t.checked; save(); sync(); }
  });
  // 카드를 펼치면 읽은 걸로 쳐요. 다음 턴부터는 다른 카드에 자리를 내줘요
  document.addEventListener('toggle', e => {
    const d = e.target, id = d.dataset?.card; if (!id || !game || !S.auto) return; const here = !!d.closest('#live');
    if (d.open) { const x = fits().find(y => y.id === id); if (here && cardOpen?.id !== id) cardOpen = x || null; if (x && S.cards[id] == null) { S.cards[id] = game.turn; save(); } }
    else if (here && d.isConnected && cardOpen?.id === id) cardOpen = null;
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#word').hidden = true; });
  addEventListener('hashchange', () => { $('#word').hidden = true; askReset = false; top_(); draw(); live(); });

  // ── 게임과 연결 (오버레이 프로그램에서만) ──
  // csv: 게임이 턴마다 남기는 기록.  link: 게임 안 연결 모드가 바로바로 알려 주는 것.  game: 둘을 합친 것.
  function mix() {
    if (link && !link.on) return null; // 한 컴퓨터에서 번갈아 하는 판: 옆 사람 기록이 보이면 안 되니까 아무것도 안 봐요
    if (!link?.turn) return csv;
    const same = csv?.civ === link.civ && Math.abs(csv.turn - link.turn) < 2, { units } = link, n = {};
    const cities = link.cities.map(c => ({ ...c, ...link.detail?.find(d => d.x === c.x && d.y === c.y) }));
    const built = { ...(same ? csv.built : {}) }, mine = Object.values(link.plots).filter(q => q.o === 'm');
    for (const u of units) n['UNIT_' + u.type] = (n['UNIT_' + u.type] || 0) + 1;
    for (const k in n) if (k !== 'UNIT_WARRIOR' && (k !== 'UNIT_SETTLER' || cities.length)) built[k] = Math.max(built[k] || 0, n[k]);
    if (cities.length > 1) built.UNIT_SETTLER = Math.max(built.UNIT_SETTLER || 0, cities.length - 1);
    if (mine.some(q => q.fl.includes('n') && !q.fl.includes('x'))) built.DISTRICT_ANY = 1;
    // 도시가 가진 건물과 특수지구는 게임이 알려 준 그대로 세요. 저장한 판을 불러와도 정확해요
    if (link.detail?.length) {
      const DIST = ['CAMPUS', 'THEATER', 'HOLY_SITE', 'ENCAMPMENT', 'COMMERCIAL_HUB', 'HARBOR', 'INDUSTRIAL_ZONE', 'AQUEDUCT', 'SPACEPORT'];
      for (const k in THINGS) { delete built['DISTRICT_' + k]; delete built['BUILDING_' + k]; }
      for (const c of link.detail) for (const [k, own] of c.has) for (const name of [k, own]) if (name) { const id = (DIST.includes(k) ? 'DISTRICT_' : 'BUILDING_') + name; built[id] = (built[id] || 0) + 1; }
    }
    if (past.civ !== link.civ || link.turn < past.turn) past = { civ: link.civ, turn: link.turn, before: link.civics.length };
    else if (past.turn !== link.turn) past = { civ: link.civ, turn: link.turn, before: past.now };
    past.now = link.civics.length;
    return {
      civ: link.civ, speed: link.speed, turn: link.turn, age: link.turn - link.first + 1, needs: link.needs || {}, towns: cities, units, foes: link.foes, policy: link.policy?.slots.length ? link.policy : null, ways: link.ways, win: link.win, yields: link.yields, over: link.over, noCivic: cities.length > 0 && !link.civic, cities: cities.length, pop: cities.reduce((a, c) => a + c.pop, 0), popTurns: 0, built, land: true,
      gold: link.gold == null ? null : Math.round(link.gold), goldPer: link.goldPer, improved: mine.filter(q => q.i).length, settlers: units.filter(u => u.founds).length,
      techs: link.techs.length, civics: link.civics.length, newTech: false, newCivic: past.now > past.before, known: link.techs, tech: link.tech, noTech: cities.length > 0 && !link.tech,
      making: cities.filter(c => c.making).map(c => ({ city: c.name, item: c.making, left: c.turns > 0 ? c.turns : null })), idle: cities.filter(c => !c.making),
      full: cities.filter(c => c.pop > 2 && c.housing - c.pop <= 1), sad: cities.filter(c => c.pop > 2 && c.amenity < 0),
    };
  }

  function sync() {
    const was = game, g = game = mix();
    if (GAME && S.auto && !g && (was || S.seen)) clean();
    if (g && S.auto) {
      if (S.seen && S.seen !== g.civ || (g.age ?? g.turn) <= 2 && S.turn - S.from > 2) newGame(); // 새 판을 시작했어요
      if (!S.seen && S.kept) { const k = S.kept; if (k.civ === g.civ && (g.age ?? g.turn) > 2 && Math.abs(k.turn - g.turn) <= 10) { S.goal = k.goal; S.done = k.done; S.cards = k.cards || {}; if (k.near === 0) S.start.near = 0; } S.kept = null; }
      if (S.turn !== g.turn) peek = null;
      S.seen = S.civ = g.civ; S.turn = g.turn;
      if (SPEED[g.speed]) S.speed = g.speed;
      if (link?.on) { S.link = 'on'; if (LEVELS[link.diff]) S.diff = link.diff; if (ED[link.rules]) S.ed = link.rules; if (link.lang) S.lang = link.lang;
        S.mp = link.mp; S.last = link.last; S.from = link.first; S.calm = link.calm; S.modes = link.modes; S.era = link.era || 'ANCIENT';
        S.off = link.vic ? Object.entries(VICTORY_KEYS).filter(([k]) => !link.vic.includes(k)).map(([, k]) => k) : [];
      }
    }
    if (g && S.auto) {
      const ended = S.story?.end, s = follow(S.story, g, rate(), S.from);
      if (s !== S.story && S.story?.rows?.length >= 10) S.old = S.story;
      S.story = s; if (s.end && !ended) { save(); if (GAME) location.hash = '#recap'; } // 판이 끝났어요
    }
    if (S.auto && link?.on && link.turn) S.check = keepCheck(S.check, link, PATCH.version);
    landNow = S.auto && g?.land ? lookAtLand(link, rate()) : null;
    if (g && S.auto) {
      S.cards = forgetCards(S.cards, fits(), g.turn, rate());
      // 이웃이 가깝다는 건 한 번 알면 안 잊어요. 저장한 판을 불러오면 안개 속 도시는 다시 볼 때까지 안 보이거든요
      if (landNow) { S.start = { ...landNow.start, ...(S.start.near === 0 ? { near: 0 } : {}) }; landToVictory(); }
      STEPS.forEach((x, i) => { if (x.auto?.(g)) S.step = Math.max(S.step, i + 1); });
      save(); top_();
      if (!pan && ['first', 'guide', 'land', 'setup'].includes(tab()) && !document.activeElement?.matches('select')) draw(true);
    }
    if (GAME) { document.documentElement.classList.toggle('synced', S.auto); document.documentElement.classList.toggle('waiting', S.auto && !g); }
    $('#link').textContent = !g ? '문명 6을 기다리는 중' : !S.auto ? '자동 맞추기 꺼짐' : (landNow ? '게임과 연결됨 · 땅도 보는 중' : '게임과 연결됨') + (S.mp ? ' · 멀티' : '');
    live();
  }

  // 연결 모드를 넣고 빼는 상자. 버튼을 눌러야만 게임 폴더에 파일을 넣어요.
  const askMod = act => GAME.mod(act).then(x => { mod = x; live(); if (tab() === 'setup') draw(); });
  function linkBox(full) {
    if (!GAME?.mod || !mod) return '';
    const off = `<button type="button" data-mod="remove">모드 빼기</button>`, on = (b = '켜기') => `<button type="button" class="main" data-mod="install">${b}</button>`;
    const box = (h, p, b = '') => `<div class="linkbox"><h3>${h}</h3>${p}${b ? `<div class="row">${b}</div>` : ''}</div>`;
    const how = `<ol><li>문명 6이 켜져 있으면 껐다가 다시 켜요.</li><li>${tt('첫 화면에서 [추가 콘텐츠|Additional Content] → [모드|Mods]를 열고 <b>Fate 6 Link</b>를 켜요.')}</li><li>게임을 시작하면 여기에 추천이 저절로 떠요.</li></ol>`;
    if (link && !link.on) return box('번갈아 하는 판에서는 꺼져요', '<p>한 컴퓨터에서 돌아가며 하면 옆 사람 땅이 보일 수 있어서 안 읽어요. 혼자 하는 판과 온라인 멀티플레이에서는 켜져요.</p>', full && off);
    if (landNow && mod === 'none') return full ? box('모드를 뺐어요', '<p>문명 6을 껐다가 다시 켜면 땅 읽기가 꺼져요.</p>', on('다시 넣기')) : '';
    if (landNow) return full ? box('땅을 자동으로 보고 있어요', '<p>내가 밝힌 땅만 읽어요. 게임 규칙과 저장 파일은 안 바꿔요.</p>', off) : '';
    if (mod === 'never') return full ? box('이 맥에서는 땅 읽기가 안 돼요', '<p>애플 칩 맥의 문명 6은 모드가 적는 기록을 남기지 않아요. 나머지 추천은 그대로 쓸 수 있어요.</p>') : '';
    if (mod === 'ok') return full || S.link !== 'on' ? box('이제 게임에서 한 번만 켜면 돼요', how, full && off) : '';
    if (!full && S.link === 'no') return '';
    if (mod === 'nofolder') return box('문명 6 폴더를 못 찾았어요', '<p>문명 6을 한 번 켰다가 끈 다음 다시 눌러 주세요.</p>', on('다시 찾기'));
    if (mod === 'fail') return box('모드를 못 넣었어요', '<p>윈도우 보안 프로그램이 막았을 수 있어요. 문명 6을 끄고 다시 눌러 주세요.</p>', on('다시 해 보기'));
    return box('땅도 자동으로 봐 드릴까요?', '<p>내가 밝힌 땅을 읽어서 개척자를 어디로 보낼지 바로 알려 줘요. 공짜이고 인터넷도 안 써요. 문명 6의 모드 폴더에 작은 모드 하나를 넣어요. 게임 규칙과 저장 파일은 안 바꿔요.</p>', on() + (full ? '' : '<button type="button" data-mod="later">나중에</button>'));
  }

  // 지금 추천: 버튼을 안 눌러도 저절로 바뀌어요
  // ── 이상해요: 추천이 이상할 때 그때 상황을 적어 둬요. 밖으로 보내지 않고, 복사만 해요 ──
  let lastTips = [], oddOpen = false;
  function snap() {
    const s = link?.turn ? link : null, keep = {};
    if (s) { const g = grid(s), at = [...lastTips.filter(x => x.to).map(x => x.to), ...s.cities.map(c => [c.x, c.y]), ...s.units.map(u => [u.x, u.y])]; for (const p of at) for (const x of g.around(p, 3)) if (x.q && Object.keys(keep).length < 160) { const q = x.q; keep[x.p.join()] = [q.t, q.f, q.r, q.fl, q.y.join('/'), q.o, q.i, q.l].join(' '); } }
    const { plots, ...rest } = s || {};
    return { version: PATCH.version, server: ENV.name, turn: game?.turn ?? S.turn, civ: S.civ, speed: S.speed, diff: S.diff, ed: S.ed, goal: goalKey(), start: S.start, tips: lastTips.map(x => [x.id, x.t, x.how]), game: s ? undefined : game, link: s ? rest : undefined, tiles: keep };
  }
  const oddText = a => a.map(x => `[운명6 이상해요] ${x.turn}턴. ${x.say || '(설명 없음)'}\n${x.data}`).join('\n\n');
  const copyOut = text => navigator.clipboard.writeText(text).then(() => true, () => false);
  function oddBox() {
    const box = $('#odd'); box.hidden = $('#live').hidden; if (box.hidden) { oddOpen = false; box.innerHTML = ''; return; }
    if (!box.firstChild || !oddOpen && !box.querySelector('[data-act=odd]')) box.innerHTML = '<button type="button" data-act="odd">추천이 이상해요</button>';
  }
  function odd() {
    S.odd = [{ turn: game?.turn ?? S.turn, say: '', data: JSON.stringify(snap()) }, ...S.odd].slice(0, 5); save(); oddOpen = true;
    $('#odd').innerHTML = `<label for="oddsay">적어 뒀어요. 뭐가 이상했어요? <small>안 적어도 돼요</small></label><input id="oddsay" type="text" maxlength="200" placeholder="예: 거기는 산이라 못 지어요"><div class="row"><button type="button" class="main" data-act="oddcopy">복사하기</button><button type="button" data-act="oddclose">닫기</button></div><p class="soft" role="status">게임을 계속해도 돼요. 메모 탭에 남아 있어요.</p>`;
  }
  const oddList = () => S.odd.length ? `<h3 class="gap">이상했던 추천 ${S.odd.length}개</h3><p class="soft">복사해서 Claude에게 붙여 넣으면 원인을 찾아 고칠 수 있어요. 게임 상황만 들어 있고, 밖으로 저절로 보내지 않아요.</p><div class="row"><button type="button" class="main" data-act="oddall">전부 복사</button><button type="button" data-act="oddclear">지우기</button></div><ul class="notes">${S.odd.map(x => `<li><b>${+x.turn}턴</b><span>${esc(x.say || '설명 없음')}</span></li>`).join('')}</ul>` : '';

  // ── 연결 점검: 무엇을 읽었고 무엇을 못 읽었는지. 저절로 모으고, 밖으로 보내지 않아요 ──
  const checkIds = how => { const c = S.check; return Object.keys(CHECKS).filter(id => (!CHECKS[id][4] || CHECKS[id][4].includes(c.rules)) && (c.bad[id] ? 'bad' : c.ok[id] ? 'ok' : 'wait') === how); };
  const checkText = () => `[운명6 연결 점검] ${S.check.turn}턴. 읽음 ${checkIds('ok').length}, 못 읽음 ${checkIds('bad').length}, 아직 ${checkIds('wait').length}\n${JSON.stringify({ ...S.check, wait: checkIds('wait'), server: ENV.name })}`;
  function checkBox() {
    if (!S.check) return '';
    const [ok, bad, wait] = ['ok', 'bad', 'wait'].map(checkIds), list = (ids, say) => `<ul>${ids.map(id => `<li><b>${CHECKS[id][0]}</b><span>${say(id)}</span></li>`).join('')}</ul>`;
    return `<div class="field" id="check"><h3>연결 점검</h3><p>${ok.length + bad.length + wait.length}개 중 ${ok.length}개를 게임에서 읽었어요.${bad.length ? ` <b>${bad.length}개는 못 읽었어요.</b>` : ' 지금까지 못 읽은 것은 없어요.'}</p>
      ${bad.length ? list(bad, id => `${+S.check.bad[id].turn}턴에 못 읽었어요. 이 추천은 안 나오거나 틀릴 수 있어요.`) : ''}
      ${wait.length ? `<details><summary>아직 볼 일이 없었던 것 ${wait.length}개</summary>${list(wait, id => CHECKS[id][3])}</details>` : ''}
      ${ok.length ? `<details><summary>읽은 것 ${ok.length}개</summary>${list(ok, id => `${+S.check.ok[id].turn}턴에 처음 읽었어요`)}</details>` : ''}
      <div class="row"><button type="button" ${bad.length ? 'class="main" ' : ''}data-act="checkcopy">점검 결과 복사</button></div><p class="hint" id="checkmsg" role="status">게임만 하면 저절로 채워져요. 읽었는지만 보고, 숫자가 게임 화면과 똑같은지는 확인하지 못해요.</p></div>`;
  }

  function live() {
    const here = ['first', 'guide'].includes(tab()), g = game; told = new Set();
    $('#linkbox').innerHTML = (here && up.state === 'ready' && !up.game && !g ? `<div class="linkbox"><h3>새 버전이 준비됐어요</h3><p>게임을 안 할 때 저절로 바뀌어요. 지금 바꿔도 돼요.</p><div class="row"><button type="button" class="main" data-act="update">지금 바꾸기</button></div></div>` : '') + (here && S.auto ? linkBox() : '');
    if (pan) return; // 지도를 끄는 동안에는 기다려요
    const box = $('#live'), one = $('#top1'); one.hidden = !folded || !g || !S.auto;
    const tips = g && S.auto && (here || folded) ? coach(g, { r: rate(), level: level(), p: plan(S.start, level(), S.civ, rules()), land: landNow, now: rules(), road: road() }) : [];
    if (!one.hidden) { one.innerHTML = `<b>${+g.turn}턴</b> ${nm(esc(tips[0].t))}`; told = new Set(); }
    lastTips = tips; box.hidden = !g || !S.auto || !here; oddBox(); if (box.hidden) { box.innerHTML = liveHtml = ''; return; }
    let drew = false; // 지도는 제일 급한 것 하나에만 그려요
    const tip = x => { const map = !drew && x.map; drew ||= !!map; const say = f => f(esc(x.how.replace('{별}', map ? '그림의 별 자리예요. ' : ''))); return `<li><b>${nm(esc(x.t))}</b><span>${say(easy)}</span>${map ? landMap(map) : ''}<span class="soft">${easy(esc(x.why))}</span></li>`; };
    const list = tips.map(tip).join(''), fit = cardTip();
    const html = `<h2>지금 추천 <small>${+g.turn}턴</small></h2>
      <ol>${list}</ol>${fit ? `<div id="fit"><h3>더 알아보기</h3>${card(fit.card, fit.why, !!cardOpen)}</div>` : ''}
      <p class="now">${[...g.making.map(m => `${esc(cityName(m.city))}: ${nm(itemName(m.item))}${m.left ? ` ${m.left}턴` : ''}`), ...(g.cities ? [`인구 ${+g.pop}`] : []), ...(g.gold == null ? [] : [`골드 ${+g.gold} (${g.goldPer >= 0 ? '+' : ''}${+g.goldPer})`])].join(' · ')}</p>
      <p class="fit" id="auto-set">${[civName(), LEVELS[S.diff][0].split(' (')[0], `${SPEED[S.speed][0]} 속도`, goalKey() ? `${S.goal === goalKey() ? '노리는' : '추천'} 승리: ${VICTORY[goalKey()].name}` : ''].filter(Boolean).join(' · ')}</p>${link?.on && S.check && checkIds('bad').length ? `<p class="fit" id="unread">게임에서 못 읽은 것이 ${checkIds('bad').length}개 있어요. <button type="button" data-act="tocheck">보기</button></p>` : ''}`;
    if (html !== liveHtml) { box.innerHTML = html; liveHtml = html; }
  }

  // ── 시작 ──
  document.documentElement.dataset.env = ENV.name;
  document.documentElement.classList.toggle('mini', mini);
  document.documentElement.classList.toggle('ingame', !!GAME);
  if (ENV.name !== 'prod') {
    document.title = `[${ENV.label}] ${document.title}`;
    $('#envbar').hidden = false;
    $('#envbar').textContent = mini ? `${ENV.label} · 기록 따로 저장` : `${ENV.label} 화면이에요. 여기서 누른 건 실제 기록과 섞이지 않아요.`;
  }
  if (GAME) { $('#win').hidden = $('#landtab').hidden = false; sync(); GAME.onLand?.(x => { link = x; sync(); }); GAME.onGame(x => { csv = x; sync(); }); if (GAME.mod) askMod('state'); GAME.onUpdate?.(x => { up = x; live(); if (tab() === 'setup') draw(true); }); GAME.update?.('state').then(x => { up = x; live(); if (tab() === 'setup') draw(true); }); GAME.auto?.('state').then(x => { auto = x; if (tab() === 'setup') draw(); }); look(); }
  top_(); draw();
}
