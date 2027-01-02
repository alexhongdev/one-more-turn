// ─────────────────────────────────────────────
// 상황 카드를 저절로 띄우는 때. [카드 이름(cards.js 의 id), 한 판에 한 번만(1), 지금 그 상황이면 이유를 돌려주는 함수]
// 위에 있을수록 급해요. 게임에서 읽은 것으로 확실히 알 수 있는 상황만 넣어요. 짐작으로 띄우지 않아요.
// g: 내 문명 기록(app.js 의 mix)  land: 땅을 보고 계산한 것(없을 수 있음)  r: 게임 속도 배수
// ─────────────────────────────────────────────
const CARD_WHEN = [
  ['attacked', 0, (g, land) => land?.danger.close?.w && `전쟁 중인 나라의 군대가 내 도시 가까이에 ${land.danger.close.w}명 보여요`],
  ['barbs', 0, (g, land) => land?.danger.close?.b >= 2 && `야만인이 내 도시 가까이에 ${land.danger.close.b}명 보여요`],
  ['barbscout', 0, (g, land) => land?.danger.scout && '야만인 정찰병이 내 도시 가까이에 보여요'],
  ['gold', 0, g => (g.gold != null && g.gold < 0 || g.goldPer < 0) && `골드가 ${g.gold}이고 턴마다 ${g.goldPer}씩 바뀌어요`],
  ['amen', 0, g => g.sad?.length && `${g.sad[0].name}의 쾌적도가 ${Math.abs(g.sad[0].amenity)}만큼 모자라요`],
  ['grow', 0, g => g.full?.length && `${g.full[0].name}의 인구가 ${g.full[0].pop}인데 주거공간이 ${Math.floor(g.full[0].housing)}이에요`],
  ['dark', 0, g => { const e = g.needs?.era; return e && e.left <= 15 && e.score < e.dark && `시대 점수가 ${e.dark - e.score}점 모자라요`; }],
  ['where', 1, (g, land) => g.cities > 0 && !land && (g.settlers ?? (g.built.UNIT_SETTLER || 0) - (g.cities - 1)) > 0 && '개척자가 나왔어요'],
  ['gov', 1, g => g.policy?.newgov && g.policy.govs.length > 1 && '지금 정부를 바꿀 수 있어요'],
  ['policy', 1, g => (g.policy ? g.policy.free : g.newCivic) && '이번 턴에 정책 카드를 공짜로 바꿀 수 있어요'],
  ['which', 1, (g, land) => { const p = land?.places?.[0], c = p && g.towns.find(t => t.x === p.x && t.y === p.y); return c && `${c.name}에서 특수지구를 지을 수 있어요`; }],
  ['envoy', 1, g => g.needs?.envoy > 0 && `보낼 사절이 ${g.needs.envoy}명 있어요`],
  ['trade', 1, g => g.needs?.trade > 0 && g.cities > 1 && `쉬고 있는 교역로가 ${g.needs.trade}개 있어요`],
  ['prod', 0, (g, land, r) => { const m = g.making.filter(x => x.left >= 25 * r).sort((a, b) => b.left - a.left)[0]; return m && `${cityName(m.city)}에서 만드는 것이 ${m.left}턴 남았어요`; }],
];
// 지금 상황에 맞는 카드를 급한 순서로 모두
function cardsNow(g, { land = null, r = 1, ed = 'gs' } = {}) {
  return CARD_WHEN.flatMap(([id, once, when]) => { const card = CARDS.find(c => c.id === id), why = (!card.ed || card.ed.includes(ed)) && when(g, land, r); return why ? [{ id, once, card, why }] : []; });
}
// read: { 카드: 펼쳐 본 턴 }. 펼쳐 본 카드는 다음 턴부터 안 나와요.
// 급한 카드는 그 상황이 끝났다가, 본 지 10턴이 지나서 또 생기면 다시 나와요.
function forgetCards(read, now, turn, r = 1) {
  const out = {};
  for (const [id, at] of Object.entries(read)) if (CARD_WHEN.find(x => x[0] === id)?.[1] || now.some(x => x.id === id) || turn - at < 10 * r) out[id] = at;
  return out;
}
