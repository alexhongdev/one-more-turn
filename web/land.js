// ─────────────────────────────────────────────
// 땅 보고 추천하기: 개척자, 건설자, 정찰병을 어디로 보낼지 계산해요.
// AI를 부르지 않아요. 아래 점수표(SCORE)로만 계산해서 공짜이고 인터넷도 필요 없어요.
// 추천이 이상하면 SCORE 의 숫자를 바꿔 보세요.
//
// s 는 게임 안 연결 모드가 알려 준 것(overlay/link-reader.js)이에요. 내가 밝힌 땅만 들어 있어요.
//   s.plots['가로,세로'] = { t 땅, f 지형지물, r 자원, c 자원 종류, fl 특징 글자, y [식량, 생산력, 골드], o 주인, i 시설, l 개척자 렌즈 색 }
// ─────────────────────────────────────────────
const SCORE = {
  fresh: 8, coast: 3, dry: 0, // 물: 강이나 호수 옆, 바닷가, 없음
  hill: 2.5, // 평원 언덕 위에 펴면 생산력이 1 더 나와요
  lux: 2.5, luxMore: .5, strategic: 1, bonus: .7, // 3칸 안의 자원
  mountain: .6, // 2칸 안의 산 하나마다 (캠퍼스 자리), 네 개까지
  game: 2, // 게임도 추천하는 자리
  unknown: 1, // 아직 모르는 칸은 낮게 쳐요
  wait: 4, waitLater: 1.1, // 한 턴 늦어질 때마다 깎는 점수: 첫 도시, 그다음 도시
  stay: 1.5, // 비슷하면 그냥 제자리
  camp: 3, rival: 3, // 야만인 전초기지나 다른 나라 도시가 가까울 때
};
// 땅 점수가 다른 문명. 확실한 것만 넣었어요.
const CIV_LAND = {
  MAYA: { fresh: 0, coast: 0, why: '마야는 물 옆에 펴도 주거공간이 늘지 않아요. 그래서 물보다 땅을 먼저 봐요.', far: 6 },
  AUSTRALIA: { coast: 7, when: 'c', why: '호주는 바닷가 도시에 주거공간을 더 받아요.' },
  RUSSIA: { t: 1.15, when: 't', why: '러시아는 툰드라에서도 생산력이 나와요.' },
  MALI: { d: 1, when: 'd', why: '말리는 사막 옆 도시에서 식량이 더 나와요.' },
  INCA: { m: 2.3, when: 'm', why: '잉카는 산에서도 일할 수 있어요.' },
};
// 자원: [한글, 영어, 시설, 필요한 기술]
const RESOURCES = (() => {
  const t = { FARM: '', MINE: 'MINING', QUARRY: 'MINING', PASTURE: 'ANIMAL_HUSBANDRY', CAMP: 'ANIMAL_HUSBANDRY', PLANTATION: 'IRRIGATION', BOAT: 'SAILING' };
  const list = {
    FARM: 'WHEAT 밀,RICE 쌀,MAIZE 옥수수', MINE: 'COPPER 구리,DIAMONDS 다이아몬드,JADE 옥,MERCURY 수은,SALT 소금,SILVER 은,AMBER 호박,IRON 철,NITER 초석,COAL 석탄,ALUMINUM 알루미늄,URANIUM 우라늄',
    QUARRY: 'STONE 돌,MARBLE 대리석,GYPSUM 석고', PASTURE: 'CATTLE 소,SHEEP 양,HORSES 말', CAMP: 'DEER 사슴,FURS 모피,IVORY 상아,TRUFFLES 송로버섯,HONEY 꿀',
    PLANTATION: 'BANANAS 바나나,CITRUS 감귤,COTTON 목화,COFFEE 커피,COCOA 코코아,DYES 염료,INCENSE 향,SILK 비단,SPICES 향신료,SUGAR 설탕,TEA 차,TOBACCO 담배,WINE 와인,OLIVES 올리브',
    BOAT: 'FISH 물고기,CRABS 게,PEARLS 진주,WHALES 고래,TURTLES 거북',
  };
  const out = {};
  for (const k in list) for (const x of list[k].split(',')) { const [id, ko] = x.split(' '); out[id] = [ko, id[0] + id.slice(1).toLowerCase(), k, t[k]]; }
  return out;
})();
const WORK = { FARM: '농장', MINE: '광산', QUARRY: '채석장', PASTURE: '목장', CAMP: '야영지', PLANTATION: '재배지' };
// 을/를, 이/가 처럼 앞 글자에 맞는 말 고르기
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 44032; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };

// ── 육각형 지도에서 거리와 방향 재기 ──
// 한 줄 걸러 반 칸씩 밀린 지도예요. 어느 줄이 밀리는지(s.odd), 어느 쪽이 위인지(s.north)는 모드가 게임에 물어봐서 알려 줘요.
function grid(s) {
  const mod = (n, m) => ((n % m) + m) % m, X = (x, y) => 2 * x + (mod(y, 2) === s.odd ? 1 : 0);
  const diff = (a, b) => { let d = X(b[0], b[1]) - X(a[0], a[1]); if (d > s.w) d -= 2 * s.w; if (d < -s.w) d += 2 * s.w; return [d, (b[1] - a[1]) * s.north]; }; // [오른쪽으로 반 칸 몇 개, 위로 몇 줄]
  const dist = (a, b) => { const [x, y] = diff(a, b).map(Math.abs); return y + Math.max(0, (x - y) / 2); };
  const go = (a, dx, up) => { const y = a[1] + up * s.north; return y < 0 || y >= s.h ? null : [mod((X(a[0], a[1]) + dx - (mod(y, 2) === s.odd ? 1 : 0)) / 2, s.w), y]; };
  const around = (a, r) => { const out = []; for (let up = r; up >= -r; up--) for (let dx = Math.abs(up) - 2 * r; dx <= 2 * r - Math.abs(up); dx += 2) { const p = go(a, dx, up); if (p) out.push({ p, dx, up, d: dist(a, p), q: s.plots[p.join()] }); } return out; };
  const say = (a, b) => {
    const [dx, up] = diff(a, b), v = Math.abs(up), lr = dx > 0 ? '오른쪽' : '왼쪽', ud = up > 0 ? '위' : '아래', out = [];
    if (Math.abs(dx) >= v) { if (v) out.push([v, `${lr} ${ud}로`]); if (Math.abs(dx) > v) out.push([(Math.abs(dx) - v) / 2, `${lr}으로`]); }
    else { if (v + dx) out.push([(v + dx) / 2, `오른쪽 ${ud}로`]); if (v - dx) out.push([(v - dx) / 2, `왼쪽 ${ud}로`]); }
    return out.sort((p, q) => q[0] - p[0]).map(([n, t]) => `${t} ${n}칸`).join(', ');
  };
  return { diff, dist, go, around, say, at: p => s.plots[p.join()] };
}
const has = (q, ...letters) => !!q && letters.some(l => q.fl.includes(l));

// 유닛이 몇 턴이면 가는지. 언덕과 숲은 느리고, 강은 건너는 데 시간이 더 걸려요.
const SIDES = [[2, 0, '1', ''], [-2, 0, '', '1'], [1, -1, '2', ''], [-1, 1, '', '2'], [-1, -1, '3', ''], [1, 1, '', '3']]; // [오른쪽, 위, 내 칸의 강 표시, 저쪽 칸의 강 표시]
function travel(s, g, u, far) {
  const from = [u.x, u.y], best = new Map([[from.join(), [0, u.left]]]), todo = [[0, u.left, from]];
  while (todo.length) {
    todo.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const [t, m, p] = todo.shift(), now = best.get(p.join()), a = g.at(p);
    if (now[0] !== t || now[1] !== m) continue;
    for (const [dx, up, mine, theirs] of SIDES) {
      const n = g.go(p, dx, up), b = n && g.at(n);
      if (!b || has(b, 'w', 'm', 'z') || g.dist(from, n) > far) continue;
      const cost = 1 + (has(b, 'h') ? 1 : 0) + (/^(FOREST|JUNGLE|MARSH)/.test(b.f) ? 1 : 0) + (mine && has(a, mine) || theirs && has(b, theirs) ? 2 : 0);
      const v = m >= cost ? [t, m - cost] : m >= u.max ? [t, 0] : [t + 1, Math.max(0, u.max - cost)], old = best.get(n.join());
      if (!old || v[0] < old[0] || v[0] === old[0] && v[1] > old[1]) { best.set(n.join(), v); todo.push([...v, n]); }
    }
  }
  // 도착한 턴에 이동력이 남아 있어야 그 턴에 바로 도시를 펼 수 있어요
  return p => { const v = best.get(p.join()); return v ? v[0] + (v[1] > 0 ? 0 : 1) : null; };
}

// ── 도시 자리 점수 ──
const special = s => CIV_LAND[s.civ] || {};
const waterOf = q => ({ f: 'fresh', c: 'coast', n: 'dry' })[q.l] || (has(q, 'f') ? 'fresh' : has(q, 'c') ? 'coast' : 'dry');
function canSettle(s, g, p, cities) {
  const q = g.at(p);
  if (!q || q.l === 'x' || cities.some(c => g.dist(c, p) < 4)) return false;
  return q.l ? true : !has(q, 'w', 'm', 'z', 'x') && q.o !== 'o' && !/^(OASIS|ICE)/.test(q.f);
}
function judge(s, g, p) {
  const c = special(s), q = g.at(p), near = g.around(p, 3).filter(x => x.d), water = waterOf(q);
  const worth = x => !x.q ? SCORE.unknown : x.q.o === 'o' ? 0 : has(x.q, 'm') ? c.m || 0 : x.q.y[0] + x.q.y[1] * 1.15 + x.q.y[2] * .35 + (c[x.q.t] && !has(x.q, 'w') && x.q.t === 't' ? c.t - 1 : 0);
  const top = (d, n, k) => near.filter(x => x.d === d).map(worth).sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0) * k;
  const res = near.filter(x => x.q?.r && x.q.o !== 'o'), lux = {}, count = k => res.filter(x => x.q.c === k).length;
  for (const x of res) if (x.q.c === 'L') lux[x.q.r] = (lux[x.q.r] || 0) + 1;
  const kinds = Object.keys(lux).length, mountain = near.filter(x => x.d < 3 && has(x.q, 'm')).length, land = top(1, 4, 1) + top(2, 5, .5) + top(3, 3, .2);
  const hill = q.t === 'p' && has(q, 'h'), game = s.rec.some(r => r.join() === p.join()), camp = near.some(x => x.q?.i === 'BARBARIAN_CAMP');
  const desert = s.civ === 'MALI' ? near.filter(x => x.d === 1 && x.q?.t === 'd').length : 0;
  const score = land + (c[water] ?? SCORE[water]) + (hill ? SCORE.hill : 0) + Math.min(3, kinds) * SCORE.lux + Math.min(4, count('L') - kinds) * SCORE.luxMore + count('S') * SCORE.strategic
    + res.filter(x => x.q.c === 'B' && x.d < 3).length * SCORE.bonus + Math.min(4, mountain) * SCORE.mountain + (game ? SCORE.game : 0) - (camp ? SCORE.camp : 0) - (q.c === 'B' ? 1 : 0) + desert;
  return { p, score, land, water, hill, lux, mountain, game, camp, bonus: [...new Set(res.filter(x => x.q.c === 'B' && x.d < 3).map(x => x.q.r))], seen: near.filter(x => x.q).length / near.length };
}
const resName = r => RESOURCES[r] ? `[${RESOURCES[r][0]}|${RESOURCES[r][1]}]` : '자원';
// 이 자리가 왜 좋은지. here 는 지금 서 있는 칸의 점수예요.
function reasons(s, g, j, here) {
  const out = [], c = special(s), say = t => out.push(t.replace(/\.$/, ''));
  if (c.fresh === 0) say(c.why);
  else if (j.water === 'fresh') say(here && here.water !== 'fresh' ? '지금 자리보다 물이 좋아요. 강이나 호수 옆이라 인구가 잘 늘어요' : '강이나 호수 옆이라 인구가 잘 늘어요');
  else if (j.water === 'coast') say('바닷가라 물이 조금 있어요');
  const lux = Object.entries(j.lux).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, n]) => resName(r) + (n > 1 ? ` ${n}개` : ''));
  if (lux.length) say(`사치 자원이 가까워요 (${lux.join(', ')})`);
  if (j.hill) say('언덕 위라 생산력이 1 더 나와요');
  if (j.mountain) say('산이 가까워서 나중에 캠퍼스 자리가 좋아요');
  if (c.when && (c.when === 'c' ? j.water === 'coast' : g.around(j.p, 1).some(x => x.q && (c.when === 'm' ? has(x.q, 'm') : x.q.t === c.when)))) say(c.why);
  if (here && j.land > here.land + 2) say('둘레 땅에서 식량과 생산력이 더 나와요');
  if (out.length < 3 && j.bonus.length) say(`쓸 만한 자원이 가까워요 (${j.bonus.slice(0, 3).map(resName).join(', ')})`);
  if (j.game) say('게임도 이 자리를 추천해요');
  return out.slice(0, 4);
}
const warnings = (s, g, j, cities) => [
  j.water === 'dry' && special(s).fresh !== 0 && '물이 없는 자리라 인구가 금방 멈춰요. 곡창과 송수로를 일찍 지어요',
  j.camp && '야만인 전초기지가 가까워요. 전사를 먼저 보내요',
  s.others.some(o => g.dist([o[0], o[1]], j.p) < 7) && '다른 나라 도시가 가까워요. 지킬 유닛을 꼭 같이 보내요',
].filter(Boolean);

// 지도 그림에 그릴 칸들. 별(to)과 유닛(from) 둘레 두 칸까지예요.
function picture(s, g, from, to) {
  const [dx, up] = g.diff(from, to), mid = g.go(from, Math.round(dx / 2) + (Math.round(dx / 2) + Math.round(up / 2)) % 2, Math.round(up / 2)) || from;
  const far = Math.ceil(g.dist(from, to) / 2) + 2;
  const tiles = g.around(mid, far + 1).filter(x => x.q && Math.min(g.dist(x.p, from), g.dist(x.p, to)) < 4).map(x => ({ x: x.dx, y: x.up, t: x.q.t, f: x.q.f, r: x.q.r, fl: x.q.fl, o: x.q.o, i: x.q.i }));
  const at = p => { const [x, y] = g.diff(mid, p); return { x, y }; };
  return { tiles, from: at(from), to: at(to), mid, a: from, b: to };
}

// 개척자 하나가 갈 자리. 첫 도시는 빨리 펴는 게 중요하고, 그다음부터는 좋은 자리가 더 중요해요.
function settle(s, g, u, cities, r) {
  const first = !s.cities.length, from = [u.x, u.y], far = first ? 6 : 10, go = travel(s, g, u, far), cost = (first ? SCORE.wait : SCORE.waitLater) / r, c = special(s);
  const home = s.cities.find(x => x.capital) || s.cities[0];
  let best = null, here = null;
  for (const x of g.around(from, far)) {
    if (!canSettle(s, g, x.p, cities)) continue;
    const turns = go(x.p); if (turns == null || first && turns > 3) continue;
    const j = judge(s, g, x.p); j.turns = turns; j.total = j.score - turns * cost;
    if (!x.d) { here = j; j.total += SCORE.stay; }
    if (!first) {
      if (j.seen < .6) continue; // 둘레를 아직 잘 모르는 자리는 추천하지 않아요
      const d = Math.min(...s.cities.map(k => g.dist([k.x, k.y], x.p)));
      j.total += d < 5 ? 0 : d < 7 ? 1 : d === 7 ? 0 : (7 - d) * 2;
      if (c.far && home && g.dist([home.x, home.y], x.p) > c.far) j.total -= 4;
      const rival = Math.min(99, ...s.others.map(o => g.dist([o[0], o[1]], x.p)));
      if (rival < 6) j.total -= SCORE.rival;
    }
    if (!best || j.total > best.total) best = j;
  }
  return { best, here, from, first };
}
function settleTip(s, g, u, cities, r) {
  const { best, here, from, first } = settle(s, g, u, cities, r);
  if (!best) return { id: 'look', t: '개척자가 갈 자리를 아직 못 찾았어요', how: first ? '전사를 먼저 움직여 둘레를 밝혀요. 땅이 보이면 바로 다시 추천해 드려요.' : '정찰병으로 땅을 더 밝혀요. 좋은 자리가 보이면 바로 다시 추천해 드려요.', why: '지금까지 밝힌 땅에는 펼 만한 자리가 없어요.' };
  const stay = g.dist(from, best.p) === 0, scout = first && s.units.some(x => x.type === 'WARRIOR' && x.left > 0) ? ' 그 전에 전사를 먼저 움직이면 땅이 더 보이고, 추천도 바로 바뀌어요.' : '';
  const when = best.turns === 0 ? '이번 턴에 바로 펼 수 있어요.' : `약 ${best.turns}턴 걸려요.`;
  const warn = warnings(s, g, best, cities);
  return {
    id: 'settle', to: best.p, turns: best.turns, stay,
    t: stay ? '지금 자리에 바로 도시를 펴요' : `개척자를 ${g.say(from, best.p)} 옮겨서 도시를 펴요`,
    how: (stay ? '개척자를 누르고 [도시 건설|Found City] 버튼이나 B를 눌러요.' : `{별}${when} 도착하면 [도시 건설|Found City] 버튼이나 B를 눌러요.`) + (first ? scout : ' 지킬 유닛도 같이 보내요.'),
    why: [...reasons(s, g, best, stay ? null : here), ...warn].join('. ') + '.',
    map: picture(s, g, from, best.p),
  };
}
// 개척자를 만드는 동안, 나오면 갈 자리를 미리 골라 둬요
function planTip(s, g, c, cities, r) {
  const u = { x: c.x, y: c.y, left: 2, max: Math.max(2, ...s.units.filter(x => x.type === 'BUILDER' || x.type === 'WARRIOR').map(x => x.max)) };
  const { best } = settle(s, g, u, cities, r), when = c.turns > 0 ? `개척자가 약 ${c.turns}턴 뒤에 나와요.` : '개척자를 만드는 중이에요.';
  if (!best) return { id: 'plan', t: '다음 도시 자리를 찾아요', how: '정찰병으로 땅을 더 밝혀요. 좋은 자리가 보이면 바로 추천해 드려요.', why: when };
  return { id: 'plan', to: best.p, t: `다음 도시는 ${esc(c.name)}에서 ${g.say([c.x, c.y], best.p)} 자리가 좋아요`, how: `{별}${when} 나오면 지킬 유닛과 같이 보내요.`, why: [...reasons(s, g, best), ...warnings(s, g, best, cities)].join('. ') + '.', map: picture(s, g, [c.x, c.y], best.p) };
}
const esc = t => String(t).replace(/[[\]|{}]/g, ' '); // 도시 이름에 우리가 쓰는 기호가 있으면 빼요

// ── 특수지구: 어느 칸에 놓을지 ──
// 놓을 수 있는 칸과 보너스 숫자는 게임이 계산한 그대로예요. 여기서는 그 칸에서 잃는 땅까지 따져서 하나를 골라요.
const GAIN = { CAMPUS: ['과학', 2.2], HOLY_SITE: ['신앙', 2], THEATER: ['문화', 2.3], INDUSTRIAL_ZONE: ['생산력', 2.3], COMMERCIAL_HUB: ['골드', 1.1], HARBOR: ['골드', 1.1], AQUEDUCT: ['', 0], ENCAMPMENT: ['', 0], SPACEPORT: ['', 0] }; // [무엇이 늘어나는지, 1의 값어치]
// 보너스가 왜 생기는지. 게임 데이터의 규칙과 같은 것만 적었어요. 그 문명만의 특수지구는 규칙이 달라서 숫자만 말해요
const NEXT_TO = {
  CAMPUS: [['산', q => has(q, 'm')], ['산호초', q => q.f === 'REEF'], ['지열 균열', q => /^GEOTHERMAL/.test(q.f)], ['열대우림', q => q.f === 'JUNGLE', 2]],
  HOLY_SITE: [['산', q => has(q, 'm')], ['숲', q => q.f === 'FOREST', 2]], THEATER: [], COMMERCIAL_HUB: [],
  HARBOR: [['바다 자원', q => has(q, 'w') && q.r], ['도시', q => has(q, 'x')]], INDUSTRIAL_ZONE: [['광산', q => q.i === 'MINE'], ['채석장', q => q.i === 'QUARRY']],
};
const lost = (q, base) => (q.y[0] + q.y[1] * 1.15 + q.y[2] * .35) * (base === 'SPACEPORT' ? 1 : .5) + (q.i ? 1.5 : 0) + (q.c === 'B' ? 1 : 0); // 특수지구를 놓으면 그 칸의 식량과 생산력, 시설은 없어져요
function placeAll(s, g) {
  const rate = (p, x) => {
    const q = g.at([x[0], x[1]]); if (!q || q.o !== 'm' || has(q, 'x', 'n') || g.dist([p.x, p.y], x) > 3) return null;
    const rival = p.base === 'ENCAMPMENT' ? Math.min(12, ...s.others.filter(o => o[2]).map(o => g.dist([o[0], o[1]], x))) : 0; // 주둔지는 이웃 나라 쪽으로
    return x[2] * (GAIN[p.base]?.[1] ?? 1) - lost(q, p.base) - rival * .4 - g.dist([p.x, p.y], x) * .15;
  };
  const list = (s.spots || []).map(p => ({ ...p, rated: p.at.map(x => ({ x, v: rate(p, x) })).filter(a => a.v != null).sort((a, b) => b.v - a.v) })).filter(p => p.rated.length);
  return list.map(p => {
    // 다른 특수지구에 훨씬 더 좋은 칸이면 남겨 둬요
    const keep = x => Math.max(0, ...list.filter(o => o !== p && o.x === p.x && o.y === p.y && o.rated[0].x[0] === x[0] && o.rated[0].x[1] === x[1]).map(o => (o.rated[0].v - (o.rated[1]?.v ?? o.rated[0].v - 3)) * .6));
    const best = p.rated.map(a => ({ ...a, v: a.v - keep(a.x) })).sort((a, b) => b.v - a.v)[0].x, to = [best[0], best[1]], n = best[2], q = g.at(to), why = [], top = Math.max(...p.rated.map(a => a.x[2]));
    if (!p.own) for (const [name, f, pair] of NEXT_TO[p.base] || []) { const k = g.around(to, 1).filter(x => x.d && x.q && f(x.q)).length; if (k >= (pair || 1)) why.push(`${name} ${k}칸`); }
    if (!p.own && p.base === 'COMMERCIAL_HUB' && has(q, 'r')) why.push('강');
    const home = [p.x, p.y], gain = GAIN[p.base]?.[0];
    return {
      x: p.x, y: p.y, base: p.base, own: p.own, to, n, say: g.say(home, to), map: picture(s, g, home, to),
      why: gain && n ? `${why.length ? `${why.join(', ')} 옆이라 ` : '여기에 놓으면 '}${josa(gain, '이', '가')} 턴마다 ${n} 더 나와요` : gain ? '지금은 옆 땅 보너스가 있는 칸이 없어서, 제일 덜 아까운 칸을 골랐어요' : p.base === 'ENCAMPMENT' ? '도시를 지키기 좋고 덜 아까운 칸이에요' : '잃는 땅이 제일 적은 칸이에요',
      note: top > n ? `숫자만 보면 +${top}인 칸도 있지만, 거기는 땅이 더 아깝거나 다른 특수지구에 더 좋아요` : '',
    };
  });
}

// ── 건설자: 어느 칸에 뭘 지을지 ──
function workFor(s, q) {
  const know = t => !t || s.techs.includes(t), rough = /^(FOREST|JUNGLE|MARSH)/.test(q.f);
  if (q.r) { const [, , job, tech] = RESOURCES[q.r] || []; return WORK[job] && know(tech) && !(rough && /FARM|MINE|QUARRY/.test(job)) ? job : ''; }
  if (rough || /OASIS|GEOTHERMAL/.test(q.f)) return '';
  if (has(q, 'h')) return know('MINING') ? 'MINE' : '';
  return q.t === 'g' || q.t === 'p' || /^FLOODPLAINS/.test(q.f) ? 'FARM' : '';
}
function buildTip(s, g, r) {
  const mine = Object.values(s.plots).filter(q => q.o === 'm'), have = new Set(mine.filter(q => q.i && q.c === 'L').map(q => q.r)), used = new Set();
  const done = mine.filter(q => q.i).length;
  for (const u of s.units.filter(x => x.type === 'BUILDER' && x.charges > 0)) {
    const go = travel(s, g, u, 7); let best = null;
    for (const x of g.around([u.x, u.y], 7)) {
      const q = x.q; if (!q || q.o !== 'm' || q.i || has(q, 'x', 'n', 'w', 'm', 'z') || used.has(x.p.join()) || !s.cities.some(c => g.dist([c.x, c.y], x.p) < 4)) continue;
      const job = workFor(s, q), turns = go(x.p); if (!job || turns == null) continue;
      const v = (q.c === 'L' ? have.has(q.r) ? 3 : 7 : q.c === 'S' ? 4 : q.c === 'B' ? 3.5 : job === 'MINE' ? 2 : 1) + (q.y[0] + q.y[1]) * .4 - turns * 1.2;
      if (!best || v > best.v) best = { v, p: x.p, q, job, turns, d: x.d };
    }
    if (!best) continue;
    const what = best.q.r ? `${resName(best.q.r)} 칸에 ` : '', work = josa(WORK[best.job], '을', '를');
    return {
      id: 'improve', to: best.p,
      t: best.d ? `건설자를 ${g.say([u.x, u.y], best.p)} 보내서 ${what}${work} 지어요` : `건설자가 서 있는 ${what || '칸에 '}${work} 지어요`,
      how: `${best.d ? '{별}도착하면 ' : '건설자를 누르고 '}오른쪽 아래에 뜨는 시설 버튼을 눌러요.`,
      why: (best.q.c === 'L' ? '사치 자원을 개발하면 도시 사람들이 기뻐해서 더 잘 커요.' : '이 칸에서 나오는 식량이나 생산력이 바로 늘어요.') + (done < 3 ? ` 세 칸을 개발하면 장인 정신(Craftsmanship) 연구도 확 당겨져요. 지금 ${done}칸이에요.` : ''),
      map: picture(s, g, [u.x, u.y], best.p),
    };
  }
  return null;
}

// ── 위험: 지금 눈에 보이는 적이 가까이 있을 때 ──
const UNARMED = /^(SETTLER|BUILDER|TRADER|MISSIONARY|APOSTLE|INQUISITOR|GURU|GREAT_|ARCHAEOLOGIST|NATURALIST|ROCK_BAND|SPY|MEDIC|SUPPLY_CONVOY|BATTERING_RAM|SIEGE_TOWER|MILITARY_ENGINEER|OBSERVATION_BALLOON|DRONE)/;
const SHOOTS = /^(SLINGER|ARCHER|CROSSBOWMAN|FIELD_CANNON|MACHINE_GUN|CHINESE_CROUCHING_TIGER|.*ARCHER$)/, RIDES = /HORSE|CHARIOT|KNIGHT|CAVALRY|COURSER|CUIRASSIER|RAIDER/;
const FOES = { SCOUT: '정찰병', WARRIOR: '전사', SLINGER: '투석병', ARCHER: '궁수', SPEARMAN: '창병', HEAVY_CHARIOT: '중전차', HORSEMAN: '기마병', SWORDSMAN: '검사', CATAPULT: '캐터펄트', BARBARIAN_HORSEMAN: '기마병', BARBARIAN_HORSE_ARCHER: '궁기병', GALLEY: '갤리', CROSSBOWMAN: '석궁병', PIKEMAN: '파이크병', KNIGHT: '기사', MAN_AT_ARMS: '중갑병', MUSKETMAN: '머스킷병', BOMBARD: '사석포', FIELD_CANNON: '전장포', CAVALRY: '기병대', CARAVEL: '캐러벨', FRIGATE: '프리깃', INFANTRY: '보병', ARTILLERY: '야포', TANK: '탱크', TREBUCHET: '트레뷰셋' };
const unitEn = k => k.replace(/^BARBARIAN_/, '').toLowerCase().split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' '), unitKo = k => FOES[k] ? `[${FOES[k]}|${unitEn(k)}]` : unitEn(k), unitJosa = (k, a, b) => unitKo(k) + josa(FOES[k] || '유닛', a, b).slice((FOES[k] || '유닛').length);
function danger(s, g) {
  const foes = (s.foes || []).map(f => ({ ...f, p: [f.x, f.y], sea: has(g.at([f.x, f.y]), 'w') })), army = s.units.filter(u => !UNARMED.test(u.type)), guards = army.filter(u => u.type !== 'SCOUT'), homes = s.cities.map(c => [c.x, c.y]), at = u => [u.x, u.y];
  const name = f => `${f.who === 'b' ? '야만인 ' : '적 '}${unitKo(f.type)}`, out = { unit: null, city: null, scout: null, founder: null, close: { b: 0, w: 0 } }; // close: 한 도시 둘레에 제일 많이 온 수
  // 혼자 있는 개척자와 건설자: 한 번에 빼앗겨요
  for (const u of s.units.filter(x => x.founds || x.type === 'BUILDER').sort((a, b) => b.founds - a.founds)) {
    const p = at(u), near = foes.filter(f => !f.sea && f.type !== 'SCOUT' && g.dist(f.p, p) <= (RIDES.test(f.type) ? 4 : 3)).sort((a, b) => g.dist(a.p, p) - g.dist(b.p, p))[0];
    if (!near || homes.some(h => g.dist(h, p) === 0) || army.some(a => g.dist(at(a), p) === 0)) continue;
    const go = travel(s, g, u, 7), safe = [...homes.map(h => ({ p: h, what: '내 도시예요' })), ...guards.map(a => ({ p: at(a), what: '내 군대가 있는 칸이에요' }))].map(x => ({ ...x, n: go(x.p) })).filter(x => x.n != null && x.n <= 3).sort((a, b) => a.n - b.n || g.dist(a.p, p) - g.dist(b.p, p))[0], who = u.founds ? '개척자' : '건설자', d = g.dist(near.p, p);
    out.unit = { id: 'danger', t: safe ? `${who}를 ${g.say(p, safe.p)} 피해요` : `${who} 가까이에 적이 있어요`, how: safe ? `{별}거기는 ${safe.what}. 적이 지나갈 때까지 기다려요.` : '적에게서 먼 쪽으로 옮기고, 가까운 군대를 불러서 같은 칸에 세워요.', why: `${near.who === 'b' ? '야만인 ' : '적 '}${unitJosa(near.type, '이', '가')} ${d}칸 거리에 보여요. 혼자 있는 ${josa(who, '은', '는')} 싸우지 못하고 한 번에 빼앗겨요.`, ...(safe ? { to: safe.p, map: picture(s, g, p, safe.p) } : {}) };
    if (u.founds) out.founder = p;
    break;
  }
  // 내 도시 가까이에 온 적
  let worst = 0;
  for (const c of s.cities) {
    const p = [c.x, c.y], near = foes.filter(f => f.type !== 'SCOUT' && g.dist(f.p, p) <= 4 && (!f.sea || f.ranged || g.dist(f.p, p) < 2)), mine = guards.filter(u => g.dist(at(u), p) <= 2); if (!near.length) continue;
    for (const k of ['b', 'w']) out.close[k] = Math.max(out.close[k], near.filter(f => f.who === k).length);
    const bad = near.length - mine.length + (near.some(f => f.who === 'w') ? 1 : 0), v = bad * 2 + near.length; if (out.city && v <= worst) continue; worst = v;
    const kinds = {}; for (const f of near) kinds[name(f)] = (kinds[name(f)] || 0) + 1;
    const shooter = guards.filter(u => SHOOTS.test(u.type)).sort((a, b) => g.dist(at(a), p) - g.dist(at(b), p))[0], close = guards.filter(u => g.dist(at(u), p) > 2).sort((a, b) => g.dist(at(a), p) - g.dist(at(b), p))[0], how = [];
    if (shooter && g.dist(at(shooter), p) <= 4) how.push(g.dist(at(shooter), p) ? `${unitJosa(shooter.type, '을', '를')} 도시 안에 넣고, 가까이 온 적을 쏴요` : `도시 안의 ${unitJosa(shooter.type, '으로', '로')} 가까이 온 적을 쏴요`);
    else if (!mine.length && close && g.dist(at(close), p) <= 8) how.push(`${unitJosa(close.type, '을', '를')} 도시로 불러요`);
    const walls = near.some(f => f.who === 'w') && s.detail?.find(x => x.x === c.x && x.y === c.y)?.can?.WALLS !== undefined, unit = s.techs.includes('ARCHERY') ? '[궁수|Archer]를' : '투석병을';
    if (bad > 0) how.push(walls ? '도시에서 성벽을 먼저 지어요' : `도시에서 ${unit} 만들거나 골드로 사요`);
    if (!how.length) how.push('군대를 도시 옆에 세우고 요새화(Fortify)해요');
    out.city = { id: 'siege', urgent: bad > 0, t: `${esc(c.name)} 가까이에 적이 ${near.length}명 있어요`, how: how.join('. ') + '.', why: `보이는 적: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}명`).join(', ')}. 도시 둘레에 내 군대는 ${mine.length}명이에요.` };
  }
  // 야만인 정찰병이 도시를 보고 돌아가면 떼로 몰려와요
  for (const f of foes.filter(x => x.type === 'SCOUT' && x.who === 'b')) {
    const c = homes.find(h => g.dist(h, f.p) <= 5), u = guards.filter(a => g.dist(at(a), f.p) <= 5).sort((a, b) => g.dist(at(a), f.p) - g.dist(at(b), f.p))[0]; if (!c || !u) continue;
    out.scout = { id: 'spy', to: f.p, t: '야만인 정찰병을 먼저 잡아요', how: `${unitJosa(u.type, '을', '를')} ${g.say(at(u), f.p)} 쪽으로 보내서 공격해요. {별}`, why: '이 정찰병이 우리 도시를 보고 전초기지로 돌아가면 야만인이 떼로 몰려와요.', map: picture(s, g, at(u), f.p) }; break;
  }
  return out;
}

// ── 부족 마을: 먼저 가는 문명만 선물을 받아요 ──
const KO_UNIT = { SCOUT: '정찰병', WARRIOR: '전사', SLINGER: '투석병', ARCHER: '궁수' };
function hutTip(s, g) {
  let best = null;
  for (const [k, q] of Object.entries(s.plots)) {
    if (q.i !== 'GOODY_HUT') continue;
    const p = k.split(',').map(Number);
    for (const u of s.units) { const d = KO_UNIT[u.type] && g.dist([u.x, u.y], p); if (d && d <= (u.type === 'SCOUT' ? 8 : 4) && (!best || d < best.d)) best = { d, p, u }; }
  }
  return best && { id: 'hut', to: best.p, t: `${josa(KO_UNIT[best.u.type], '을', '를')} ${g.say([best.u.x, best.u.y], best.p)} 보내요`, how: '{별}거기에 부족 마을이 있어요. 그 칸에 들어가기만 하면 돼요.', why: '골드나 유닛 같은 선물을 하나 줘요. 먼저 도착한 문명만 받아요.', map: picture(s, g, [best.u.x, best.u.y], best.p) };
}

// ── 시작 땅 질문(first.js 의 START)에 대신 답하기 ──
const KIND = { FARM: 4, MINE: 0, QUARRY: 0, PASTURE: 1, CAMP: 1, PLANTATION: 2, BOAT: 3 };
function answers(s, g, p, r) {
  const a = {}, q = g.at(p); if (!q) return a;
  a.water = q.l === 'x' && !s.cities.length ? 3 : { fresh: 0, coast: 1, dry: 2 }[waterOf(q.l === 'x' ? { ...q, l: '' } : q)];
  const near = g.around(p, 3).filter(x => x.d && x.q && !has(x.q, 'w')), ground = near.filter(x => x.d < 3 && !has(x.q, 'm')), part = f => ground.filter(x => f(x.q)).length / (ground.length || 1);
  a.land = part(x => 'ts'.includes(x.t) || x.t === 'd' && !/^FLOODPLAINS/.test(x.f)) > .5 ? 2 : part(x => /^(JUNGLE|MARSH)/.test(x.f)) > .4 ? 3 : part(x => has(x, 'h') || /^FOREST/.test(x.f)) > .45 ? 0 : 1;
  const sum = [0, 0, 0, 0, 0]; for (const x of g.around(p, 3)) { const k = x.d && x.q && RESOURCES[x.q.r]; if (k) sum[KIND[k[2]]] += (x.q.c === 'L' ? 2 : 1) * (x.d < 3 ? 1.5 : 1); }
  a.res = Math.max(...sum) ? sum.indexOf(Math.max(...sum)) : 4;
  a.mtn = near.some(x => has(x.q, 'm')) ? 0 : 1;
  const rival = Math.min(99, ...s.others.filter(o => o[2]).map(o => g.dist([o[0], o[1]], p)));
  if (rival <= 10) a.near = 0; else if (s.turn >= 25 * r) a.near = 1;
  return a;
}

// 한꺼번에 계산하기. r 은 게임 속도 배수예요.
function lookAtLand(s, r = 1) {
  const g = grid(s), taken = [...s.cities.map(c => [c.x, c.y]), ...s.others.map(o => [o[0], o[1]])], go = [];
  for (const u of s.units.filter(x => x.founds).slice(0, 3)) { const t = settleTip(s, g, u, taken, r); go.push(t); if (t.to) taken.push(t.to); }
  const maker = s.cities.find(c => c.making === 'UNIT_SETTLER'), home = s.cities.find(c => c.capital) || s.cities[0], first = s.units.find(x => x.founds);
  const risk = danger(s, g);
  if (risk.founder) { // 바로 펼 수 있으면 펴는 게 제일 안전해요. 아니면 피하는 게 먼저예요
    const i = s.units.filter(x => x.founds).findIndex(u => u.x === risk.founder[0] && u.y === risk.founder[1]);
    if (go[i]?.stay) risk.unit = risk.founder = null; else if (i >= 0 && i < go.length) go.splice(i, 1);
  }
  return {
    danger: risk, settle: go, plan: !go.length && maker ? planTip(s, g, maker, taken, r) : null, build: buildTip(s, g, r), hut: hutTip(s, g), places: placeAll(s, g),
    start: home ? answers(s, g, [home.x, home.y], r) : first ? answers(s, g, go[0]?.to || [first.x, first.y], r) : {},
  };
}
if (typeof module !== 'undefined') module.exports = { grid, travel, judge, lookAtLand, RESOURCES };
