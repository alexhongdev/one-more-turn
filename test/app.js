// 한 턴 더 — 화면을 움직이는 코드. 글(내용)은 data 폴더에 있어요.
{
  const ENV = window.ENV || { name: 'dev', label: '개발', real: false };
  // 서버마다 저장 칸 이름이 달라요. 테스트에서 뭘 눌러도 운영 기록은 그대로예요.
  const KEY = ENV.name === 'prod' ? 'one-more-turn-v1' : `one-more-turn-${ENV.name}-v1`;
  const GAME = window.overlay; // 게임 위에 뜨는 프로그램에서만 있어요
  const mini = !!GAME || location.search === '?mini';
  const SPEED = { online: ['온라인', .5], quick: ['빠름', .67], standard: ['보통', 1], epic: ['서사', 1.5], marathon: ['마라톤', 3] };
  const ED = { base: '기본판', rf: '흥망성쇠', gs: '몰려드는 폭풍' };
  const TABS = ['first', 'guide', 'victory', 'cards', 'notes', 'setup'];
  const fresh = () => ({ turn: 1, speed: 'standard', ed: 'gs', diff: 'chief', goal: '', done: {}, ans: {}, notes: [], draft: '', auto: true, start: {}, step: 0 });

  let S = fresh();
  try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const $ = s => document.querySelector(s);
  const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const view = $('#view');
  let q = '', cat = '', askReset = false, game = null, folded = false, shown = '';

  // ── 턴과 단계 ──
  const rate = () => SPEED[S.speed][1];
  const startOf = s => s.from === 1 ? 1 : Math.round((s.from - 1) * rate()) + 1;
  const stageNo = () => { let n = 0; CIV.stages.forEach((s, i) => { if (S.turn >= startOf(s)) n = i; }); return n; };
  // 글 속 {60} 은 보통 속도 기준 턴. 고른 게임 속도에 맞는 숫자로 바꿔요
  const tt = t => t.replace(/\{(\d+)\}/g, (_, n) => n % 10 === 1 ? Math.round((n - 1) * rate()) + 1 : Math.max(1, Math.round(n * rate())));
  const level = () => LEVELS[S.diff]?.[1] || 'easy';

  // 처음 온 사람은 첫 판 따라하기부터, 30턴을 넘겼으면 길잡이부터 보여 줘요
  const tab = () => TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : S.step < STEPS.length && S.turn / rate() <= 30 ? 'first' : 'guide';

  // ── 쉬운 말 사전: 글 속 어려운 말을 누를 수 있게 바꿔요 ──
  const wordRe = new RegExp(WORDS.map(w => w[0]).sort((a, b) => b.length - a.length).join('|'), 'g');
  const easy = t => { const seen = {}; return tt(t).replace(wordRe, w => seen[w] ? w : (seen[w] = `<button type="button" class="w" data-w="${w}">${w}</button>`)); };

  function setTurn(n) {
    S.turn = Math.min(1500, Math.max(1, Math.round(n) || 1));
    save(); top_(); if (['guide', 'victory'].includes(tab()) || tab() !== shown) draw();
  }

  // ── 위쪽: 제목, 지도, 턴 막대 ──
  function top_() {
    const n = stageNo();
    $('#sub').textContent = `문명 6 · ${CIV.name} · ${LEVELS[S.diff][0].split(' (')[0]} 난이도 · ${SPEED[S.speed][0]} 속도`;
    if (document.activeElement !== $('#turn') || +$('#turn').value !== S.turn) $('#turn').value = S.turn;
    $('#stagename').textContent = CIV.stages[n].name;
    if ($('#map').dataset.n !== String(n)) { $('#map').dataset.n = n; $('#map').innerHTML = drawMap(n + 1); }
    document.documentElement.dataset.tab = tab();
    document.querySelectorAll('nav a').forEach(a => a.hash === '#' + tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  }

  function drawMap(stage) {
    const R = 44, W = R * Math.sqrt(3), pos = (c, r) => [c * W + (r % 2 ? W / 2 : 0), r * R * 1.5];
    const hex = (x, y, k = R) => [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 180 * (60 * i - 90); return (x + k * Math.cos(a)).toFixed(1) + ',' + (y + k * Math.sin(a)).toFixed(1); }).join(' ');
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
      if (t === 'm') decor += `<path d="M${x - 30} ${y + 20}L${x - 4} ${y - 26}L${x + 30} ${y + 20}Z" fill="#6c7476"/><path d="M${x - 4} ${y - 26}L${x + 30} ${y + 20}H${x + 4}Z" fill="#535b5d"/><path d="M${x - 4} ${y - 26}L${x - 13} ${y - 10}L${x - 4} ${y - 14}L${x + 7} ${y - 11}Z" fill="#fff"/>`;
      if (t === 'h') decor += `<path d="M${x - 28} ${y + 14}Q${x - 12} ${y - 18} ${x + 4} ${y + 14}Z" fill="#a08c3c"/><path d="M${x - 4} ${y + 14}Q${x + 12} ${y - 10} ${x + 28} ${y + 14}Z" fill="#8c7a32"/>`;
      if (t === 'f') decor += [[-16, 4], [2, -8], [16, 8]].map(([a, b]) => `<path d="M${x + a - 11} ${y + b + 12}L${x + a} ${y + b - 16}L${x + a + 11} ${y + b + 12}Z" fill="#3f6f35"/>`).join('');
      if (t === 'd') decor += `<path d="M${x - 22} ${y + 4}q11 -10 22 0t22 0" fill="none" stroke="#c9b06a" stroke-width="3"/>`;
    }));
    const rv = MAP.river.map(([c, r]) => pos(c, r)).filter(seen).map(([x, y]) => [x - W / 2, y]);
    const river = rv.length > 1 ? `<path d="M${rv.map(p => p.join(' ')).join('L')}" fill="none" stroke="#2f9fb0" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>` : '';
    MAP.districts.filter(d => d[2] <= stage).forEach(([c, r, , n, f]) => {
      const [x, y] = pos(c, r);
      top += `<polygon points="${hex(x, y, R - 7)}" fill="${f}" stroke="#fff" stroke-width="3"/><path d="M${x - 15} ${y + 2}V${y - 10}L${x} ${y - 21}L${x + 15} ${y - 10}V${y + 2}Z" fill="#12262a"/><text x="${x}" y="${y + 21}">${n}</text>`;
    });
    cities.forEach(([c, r, , n], i) => {
      const [x, y] = pos(c, r), k = i ? .8 : 1.15;
      top += `<g transform="translate(${x} ${y - (i ? 0 : 6)}) scale(${k})"><path d="M-22 14V-4H-8V-16L2 -26L12 -16V-4H22V14Z" fill="#fff"/><path d="M2 -26L12 -16V-4H22V14H2Z" fill="#dfe5e4"/><path d="M-10 -15L2 -28L14 -15Z" fill="#a62b23"/><path d="M-24 -3H-6L-9 -10H-21Z" fill="#a62b23"/><path d="M-4 14V4a5 5 0 0 1 10 0V14Z" fill="#12262a"/></g>` + (n ? `<text x="${x}" y="${y + 30}">${n}</text>` : '');
    });
    return `<svg viewBox="140 -50 1180 500" preserveAspectRatio="xMidYMid meet"><g fill="#00000026">${fog}</g>${land}<g fill="#a62b2322" stroke="#a62b23" stroke-width="2.5" stroke-dasharray="7 5">${own}</g>${river}${decor}${top}</svg>`;
  }

  // ── 길잡이 ──
  const vics = () => Object.entries(VICTORY).filter(([, v]) => !v.only || v.only === S.ed);
  function guide() {
    const n = stageNo(), s = CIV.stages[n], next = CIV.stages[n + 1];
    const goal = vics().some(([k]) => k === S.goal) ? VICTORY[S.goal] : null;
    const list = s.todo.map(([t, w, a], i) => [s.id + '-' + i, t, w, S.auto && game && a?.(game)]);
    if (s.phase && goal) goal.tasks[s.phase].forEach((t, i) => list.push([s.id + '-' + S.goal + i, ...t]));
    const until = next ? `${startOf(s)}~${startOf(next) - 1}턴` : `${startOf(s)}턴부터`;
    return `<div class="cols"><section>
      <h2>${s.name}</h2><p class="lead">${until}에 할 일이에요. 이것만 해도 충분해요.</p>
      <div class="stages">${CIV.stages.map((x, i) => `<button type="button" data-go="${startOf(x)}" class="${i < n ? 'past' : i === n ? 'now' : ''}" aria-label="${x.name}, ${startOf(x)}턴으로 가기" title="${x.name}"></button>`).join('')}</div>
      <ul class="todo">${list.map(([id, t, w, a]) => `<li><label><input type="checkbox" id="t-${id}" data-done="${id}" ${S.done[id] || a ? 'checked' : ''}><span><b>${t}${a ? ' <small>자동 확인</small>' : ''}</b><span>${easy(w)}</span></span></label></li>`).join('')}</ul>
      ${s.phase && !goal ? `<p style="margin-top:18px"><a class="btn" href="#victory">승리 방향을 정하면 할 일이 더 나와요</a></p>` : ''}
    </section><div>
      <div class="side"><h3>이 시기가 끝날 때 목표</h3><dl>${Object.entries(s.goal).map(([k, v]) => `<dt>${k}</dt><dd>${v}${k === '도시' && game?.cities ? ` <small>(지금 ${+game.cities}개)</small>` : ''}</dd>`).join('')}</dl></div>
      <div class="side">${goal ? `<h3>노리는 승리: ${goal.name}</h3><p>${goal.need[S.ed]}</p><a href="#victory">바꾸기</a>` : `<h3>아직 승리를 안 정했어요</h3><p>${s.phase ? '이제 하나로 모을 때예요. 질문 몇 개만 누르면 추천해 드려요.' : tt('{100}턴쯤까지는 안 정해도 괜찮아요. 지금은 도시를 늘리는 게 먼저예요.')}</p><a href="#victory">추천받아 보기</a>`}</div>
      <div class="side"><h3>${LEVELS[S.diff][0]} 난이도라면</h3><p>${LEVEL_TIPS[level()].what} ${easy(LEVEL_TIPS[level()][s.phase ? 'late' : 'early'])}</p><a href="#setup">난이도와 속도 바꾸기</a></div>
      <div class="side"><h3>로마가 좋은 점</h3><dl class="perks" style="display:block">${CIV.perks.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>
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
    const p = plan(S.start, level()), say = x => tt(typeof x === 'function' ? x(p) : x), n = Math.min(S.step, STEPS.length), x = STEPS[n];
    const known = START.water && ['water', 'land', 'res', 'mtn'].filter(k => S.start[k] != null).length;
    const groups = [...new Set(STEPS.map(s => s.when))];
    return `<div class="cols"><section>
      ${x ? `<div class="step"><p class="when">${tt(x.when)}<span>${n + 1} / ${STEPS.length}</span></p><h2>${say(x.t)}</h2>
        <div class="how">${screen(x.spot)}<p>${easy(say(x.how))}</p></div>
        ${x.pickers ? `<div class="two"><div><label for="speed">게임 속도</label>${pick('speed', SPEED, S.speed)}</div><div><label for="diff">난이도</label>${pick('diff', LEVELS, S.diff)}</div></div><p class="tip">${LEVEL_TIPS[level()].what} ${easy(LEVEL_TIPS[level()].early)}</p>` : ''}
        ${(x.ask || []).map(askBox).join('')}
        ${x.ask && x.id === 'nb' && S.start.near != null ? `<p class="tip">${easy(p.warn.at(-1))}</p>` : ''}
        <p class="whybox"><b>왜요?</b> ${easy(say(x.why))}</p>
        <div class="row"><button type="button" class="main" data-step-go="${n + 1}">${n === STEPS.length - 1 ? '길잡이로 넘어가기' : '했어요, 다음'}</button>${n ? `<button type="button" data-step-go="${n - 1}">이전</button>` : ''}</div></div>`
      : `<div class="step"><h2>${tt('첫 {30}턴을 끝냈어요')}</h2><p class="lead">이제 길잡이를 따라 도시를 늘리면 돼요.</p><div class="row" style="margin-top:16px"><a class="btn" href="#guide">길잡이 보기</a><button type="button" data-step-go="0">처음부터 다시 보기</button></div></div>`}
      <div class="all">${groups.map(g => `<h3>${tt(g)}</h3><ol>${STEPS.map((s, i) => [s, i]).filter(([s]) => s.when === g).map(([s, i]) => `<li class="${i < n ? 'did' : i === n ? 'cur' : ''}"><button type="button" data-step-go="${i}">${say(s.t)}</button></li>`).join('')}</ol>`).join('')}</div>
    </section><div>
      <div class="side"><h3>내 땅에 맞춘 순서</h3>${known ? '' : '<p>"내 땅 살펴보고 고르기"에서 고르면 여기가 내 땅에 맞게 바뀌어요. 지금은 기본 순서예요.</p>'}
        <dl class="order"><dt>생산</dt><dd>${p.build.join(' → ')}</dd><dt>연구</dt><dd>${p.tech.join(' → ')}</dd></dl>
        ${p.warn.map(w => `<p class="tip">${easy(w)}</p>`).join('')}</div>
      <div class="side road"><h3>어디서 시작해도 가는 길은 같아요</h3><ol>
        <li class="${n < STEPS.length ? 'cur' : 'did'}"><b>${tt('1~{30}턴')}</b> 내 땅에 맞게 자리 잡기</li><li><b>${tt('{31}~{100}턴')}</b> 도시를 5~7개로 늘리기. 어느 땅이든 같아요.</li><li><b>${tt('{100}턴쯤')}</b> 그때 제일 유리한 승리 고르기</li></ol>
        ${known ? `<p>지금 땅만 보면 <b>${rank()[0].v.name}</b>가 잘 맞아요. 나중에 바뀌어도 괜찮아요.</p>` : ''}</div>
    </div></div>`;
  }

  // ── 승리 추천 ──
  function rank() {
    const late = S.turn / rate() > 100;
    return vics().map(([k, v]) => {
      let p = 4 + v.rome; const why = []; let off = '';
      QUESTIONS.forEach(x => { const o = x.opts[S.ans[x.id]]; if (!o) return; const d = o[1][k] || 0; p += d; if (d && o[2]) why.push(o[2]); });
      if (k === 'rel' && S.ans.rel === 2) off = '내 종교가 없으면 할 수 없어요';
      if (k === 'rel' && late && S.ans.rel === 1) { p -= 3; why.push('이 시기엔 종교를 만들 자리가 거의 안 남아 있어요'); }
      if (k === 'dom') {
        if (S.speed === 'online' || S.speed === 'quick') { p -= 1; why.push('속도가 빨라서 군대가 도착하기 전에 시대가 바뀌기 쉬워요'); }
        if (S.speed === 'epic' || S.speed === 'marathon') { p += 1; why.push('속도가 느려서 군단을 오래 쓸 수 있어요'); }
        if (['hard', 'top'].includes(level())) { p -= 1; why.push('이 난이도는 AI 유닛이 더 세요'); }
      }
      return { k, v, p: off ? -1 : Math.max(0, p), why, off };
    }).sort((a, b) => b.p - a.p);
  }
  function victory() {
    const r = rank(), cnt = QUESTIONS.filter(x => S.ans[x.id] != null).length;
    return `<div class="cols"><section>
      <h2>지금 어떤 승리가 좋을까?</h2><p class="lead">세계 순위처럼 게임 화면에서 볼 수 있는 것만 물어봐요. 아는 것만 누르고, ${tt('{20}~{30}')}턴마다 다시 눌러 보면 상황에 맞게 순위가 바뀌어요.</p>
      ${QUESTIONS.map(x => `<fieldset><legend>${x.q}</legend>${x.hint ? `<p class="hint">${x.hint}</p>` : ''}<div class="opts">${x.opts.map((o, i) => `<button type="button" id="a-${x.id}-${i}" data-ans="${x.id}" data-i="${i}" aria-pressed="${S.ans[x.id] === i}">${o[0]}</button>`).join('')}</div></fieldset>`).join('')}
    </section><section>
      <h2>추천 순위</h2><p class="lead">${cnt ? `${cnt}개 답을 반영했어요.` : '아직은 로마의 기본 성향만 본 순위예요.'}</p>
      <ol class="rank">${r.map((x, i) => `<li class="${x.off ? 'off' : ''}"><div class="top"><span>${x.v.name}</span><span>${x.off ? '불가' : i === 0 ? '추천' : x.p >= 7 ? '좋음' : x.p >= 4 ? '가능' : '비추천'}</span></div>
        <div class="bar"><i style="width:${x.off ? 0 : Math.max(4, Math.min(100, x.p / 15 * 100))}%;background:${x.v.color}"></i></div>
        <p>${x.off || (x.why.length ? x.why.join('. ') + '. ' : '') + x.v.romeWhy}</p>
        <p>이기는 법: ${x.v.need[S.ed]}</p>
        ${x.off ? '' : `<button type="button" data-goal="${x.k}" class="${S.goal !== x.k && i === 0 ? 'main' : ''}">${S.goal === x.k ? '정한 승리 취소하기' : '이걸로 정하기'}</button>`}</li>`).join('')}</ol>
      <p class="lead" style="margin-top:16px">아무도 못 이긴 채 마지막 턴이 되면 점수가 제일 높은 문명이 이겨요. 점수 승리는 따로 노리지 않아도 돼요.</p>
    </section></div>`;
  }

  // ── 상황 카드 ──
  function cardList() {
    const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const hit = CARDS.filter(c => (!c.ed || c.ed.includes(S.ed)) && (!cat || c.cat === cat) && w.every(x => [c.t, c.key, c.cat, c.why, ...c.do].join(' ').toLowerCase().includes(x)));
    return hit.length ? hit.map(c => `<details><summary>${c.t}</summary><ol>${c.do.map(d => `<li>${easy(d)}</li>`).join('')}</ol><p>${easy(c.why)}</p>${c.rome ? `<p class="rome"><b>로마라면</b> ${c.rome}</p>` : ''}${c.hard && ['hard', 'top'].includes(level()) ? `<p class="rome"><b>${LEVELS[S.diff][0].split(' (')[0]} 난이도라면</b> ${easy(c.hard)}</p>` : ''}</details>`).join('')
      : `<p>맞는 카드가 없어요. <a href="#notes">메모에 적어 두면</a> 다음에 카드로 만들 수 있어요.</p>`;
  }
  const cards = () => `<h2>무슨 일이 생겼어요?</h2>
    <input id="q" type="search" placeholder="예: 야만인, 골드, 쾌적도" aria-label="상황 검색" value="${esc(q)}">
    <div class="opts cats">${['', ...CATS].map(c => `<button type="button" data-cat="${c}" aria-pressed="${cat === c}">${c || '전체'}</button>`).join('')}</div>
    <div class="grid" id="hits">${cardList()}</div>`;

  // ── 메모 ──
  const notes = () => `<h2>막힌 순간 적어 두기</h2><p class="lead">게임하다 모르겠던 걸 짧게 적어요. 모아서 복사한 뒤 Claude에게 붙여넣으면 새 상황 카드로 만들 수 있어요.</p>
    <textarea id="draft" aria-label="메모" placeholder="예: 도시국가가 갑자기 나한테 전쟁을 걸었다. 왜지?">${esc(S.draft)}</textarea>
    <div class="row"><button type="button" class="main" data-act="add">저장</button>${S.notes.length ? '<button type="button" data-act="copy">전부 복사</button>' : ''}</div>
    <p id="msg" class="lead" role="status"></p>
    <ul class="notes">${S.notes.map((n, i) => `<li><b>${+n.turn}턴</b><span>${esc(n.text)}</span><button type="button" data-del="${i}">지우기</button></li>`).join('')}</ul>`;

  // ── 설정 ──
  const pick = (id, obj, v) => `<select id="${id}">${Object.entries(obj).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${Array.isArray(n) ? n[0] : n}</option>`).join('')}</select>`;
  const setup = () => `<h2>판 설정</h2><p class="lead">게임을 시작할 때 고른 것과 똑같이 맞춰 주세요.</p>
    <div class="field"><label for="ed">게임 버전</label>${pick('ed', ED, S.ed)}<p class="hint">확장팩이 없으면 기본판이에요. 외교 승리는 몰려드는 폭풍에만 있어요.</p></div>
    <div class="field"><label for="speed">게임 속도</label>${pick('speed', SPEED, S.speed)}<p class="hint">속도에 맞춰 길잡이의 턴 구간이 자동으로 바뀌어요.</p></div>
    <div class="field"><label for="diff">난이도</label>${pick('diff', LEVELS, S.diff)}<p class="hint">난이도가 높을수록 수비를 먼저 추천해요.</p></div>
    ${GAME ? `<div class="field"><label class="check"><input type="checkbox" id="auto" ${S.auto ? 'checked' : ''}> 게임 기록을 읽어서 자동으로 추천하기</label><p class="hint">내 문명과 내 도시 기록만 읽어요. 다른 문명 기록은 읽지 않아요. 단축키: Ctrl+Shift+H 숨기기와 보이기, Ctrl+Shift+J 클릭 통과. 맥은 Ctrl 대신 Command예요.</p></div>` : ''}
    <div class="field"><h3>첫 판 추천 설정</h3><p>로마(트라야누스), 난이도 족장 또는 대장군, 판게아 맵, 소형 크기, 보통 속도예요.</p></div>
    <div class="field"><h3>새 판 시작</h3><p class="hint">턴, 체크, 승리 선택과 답을 비워요. 메모는 남아요.</p>
    <div class="row" style="margin-top:10px">${askReset ? '<button type="button" class="main" data-act="reset">네, 비울게요</button><button type="button" data-act="noreset">취소</button>' : '<button type="button" data-act="askreset">새 판 시작</button>'}</div></div>`;

  // ── 그리기와 누르기 ──
  const draw = () => { shown = tab(); view.innerHTML = { first, guide, victory, cards, notes, setup }[tab()](); };
  const redraw = id => { draw(); if (id) document.getElementById(id)?.focus({ preventScroll: true }); };

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.step) setTurn(S.turn === 1 && d.step === '10' ? 10 : S.turn + +d.step);
    if (d.go) setTurn(+d.go);
    if (d.w) { $('#word b').textContent = d.w; $('#word span').textContent = WORDS.find(w => w[0] === d.w)[1]; $('#word').hidden = false; e.preventDefault(); }
    if (d.act === 'noword') $('#word').hidden = true;
    if (d.start) { const i = +d.i; if (S.start[d.start] === i) delete S.start[d.start]; else S.start[d.start] = i; landToVictory(); save(); redraw(b.id); }
    if (d.stepGo) {
      S.step = +d.stepGo; save();
      if (S.step === STEPS.length) { if (S.turn < startOf(CIV.stages[2])) setTurn(startOf(CIV.stages[2])); location.hash = '#guide'; }
      else { redraw(); view.scrollIntoView({ block: 'start' }); }
    }
    if (d.ans) { const i = +d.i; if (S.ans[d.ans] === i) delete S.ans[d.ans]; else S.ans[d.ans] = i; save(); redraw(b.id); }
    if (d.goal) { S.goal = S.goal === d.goal ? '' : d.goal; save(); redraw(); }
    if (d.cat != null) { cat = d.cat; redraw(); }
    if (d.del) { S.notes.splice(+d.del, 1); save(); redraw(); }
    if (d.win === 'close') GAME?.close();
    if (d.win === 'fold') { folded = !folded; document.documentElement.classList.toggle('folded', folded); b.textContent = folded ? '펴기' : '접기'; GAME?.fold(folded); }
    if (d.act === 'add') { const t = $('#draft').value.trim(); if (!t) return; S.notes.unshift({ turn: S.turn, text: t }); S.draft = ''; save(); redraw('draft'); }
    if (d.act === 'copy') navigator.clipboard.writeText(S.notes.map(n => `${n.turn}턴: ${n.text}`).join('\n')).then(() => $('#msg').textContent = '복사했어요.', () => $('#msg').textContent = '복사가 막혔어요. 아래 글을 직접 선택해서 복사해 주세요.');
    if (d.act === 'askreset') { askReset = true; redraw(); }
    if (d.act === 'noreset') { askReset = false; redraw(); }
    if (d.act === 'reset') { askReset = false; S = { ...S, turn: 1, goal: '', done: {}, ans: {}, start: {}, step: 0 }; save(); top_(); location.hash = '#first'; }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'turn' && t.value) setTurn(+t.value);
    if (t.id === 'q') { q = t.value; $('#hits').innerHTML = cardList(); }
    if (t.id === 'draft') { S.draft = t.value; save(); }
    if (t.dataset.done) { if (t.checked) S.done[t.dataset.done] = 1; else delete S.done[t.dataset.done]; save(); }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (['ed', 'speed', 'diff'].includes(t.id)) { S[t.id] = t.value; save(); top_(); if (tab() === 'first') redraw(t.id); live(); }
    if (t.id === 'turn') t.value = S.turn;
    if (t.id === 'auto') { S.auto = t.checked; save(); fromGame(game); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#word').hidden = true; });
  addEventListener('hashchange', () => { $('#word').hidden = true; askReset = false; top_(); draw(); live(); });

  // ── 게임 기록 받기 (오버레이 프로그램에서만) ──
  function fromGame(g) {
    game = g;
    $('#link').textContent = g ? (S.auto ? '게임과 연결됨' : '자동 맞추기 꺼짐') : '게임 기록을 기다리는 중';
    if (g && S.auto) {
      if (g.speed) S.speed = g.speed;
      STEPS.forEach((x, i) => { if (x.auto?.(g)) S.step = Math.max(S.step, i + 1); });
      S.turn = g.turn; save(); top_();
      if (!document.activeElement?.matches('#draft, #q, select')) draw(); // 글을 쓰는 중이면 건드리지 않아요
    }
    live();
  }

  // 지금 추천: 버튼을 안 눌러도 턴마다 저절로 바뀌어요
  function live() {
    const box = $('#live'), on = game && S.auto;
    box.hidden = !on || !['first', 'guide'].includes(tab());
    if (!on) return;
    const g = game, tips = coach(g, { r: rate(), level: level(), p: plan(S.start, level()) });
    box.innerHTML = `<h2>지금 추천 <small>${+g.turn}턴</small></h2>
      <ol>${tips.map(x => `<li><b>${esc(x.t)}</b><span>${easy(esc(x.how))}</span><span class="soft">${easy(esc(x.why))}</span></li>`).join('')}</ol>
      <p class="now">${g.making.map(m => `${esc(cityName(m.city))}: ${itemName(m.item)} ${Math.round(m.have)}/${Math.round(m.need)}`).join(' · ')}${g.making.length ? ' · ' : ''}인구 ${+g.pop} · 골드 ${+g.gold} (${g.goldPer >= 0 ? '+' : ''}${+g.goldPer})</p>`;
  }

  // ── 시작 ──
  document.documentElement.dataset.env = ENV.name;
  document.documentElement.classList.toggle('mini', mini);
  if (ENV.name !== 'prod') {
    document.title = `[${ENV.label}] ${document.title}`;
    $('#envbar').hidden = false;
    $('#envbar').textContent = mini ? `${ENV.label} · 기록 따로 저장` : `${ENV.label} 화면이에요. 여기서 누른 건 실제 기록과 섞이지 않아요.`;
  }
  if (GAME) { $('#win').hidden = false; fromGame(null); GAME.onGame(fromGame); }
  top_(); draw();
}
