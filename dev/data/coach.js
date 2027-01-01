// ─────────────────────────────────────────────
// 지금 추천: 게임 기록을 보고 버튼 없이 저절로 뜨는 조언
// g: 내 문명 기록(app.js 의 mix 참고)  r: 게임 속도 배수  level: 난이도 묶음  p: 첫 판 순서(first.js 의 plan)
// land: 땅을 보고 계산한 것(land.js). 연결 모드가 켜져 있을 때만 있어요. 없으면 일반적인 말로 알려 줘요.
// 위에 있는 규칙일수록 급한 일이에요. 화면에는 앞의 세 개만 보여요.
// ─────────────────────────────────────────────
const ITEMS = {
  UNIT_SCOUT: '정찰병', UNIT_WARRIOR: '전사', UNIT_SLINGER: '투석병', UNIT_ARCHER: '궁수', UNIT_SETTLER: '개척자', UNIT_BUILDER: '건설자', UNIT_TRADER: '상인', UNIT_ROMAN_LEGION: '군단',
  BUILDING_MONUMENT: '기념비', BUILDING_GRANARY: '곡창', BUILDING_LIBRARY: '도서관', BUILDING_MARKET: '시장', BUILDING_WALLS: '성벽',
  DISTRICT_CAMPUS: '캠퍼스', DISTRICT_COMMERCIAL_HUB: '상업 중심지', DISTRICT_HOLY_SITE: '성지', DISTRICT_THEATER: '극장가', DISTRICT_ENCAMPMENT: '주둔지', DISTRICT_INDUSTRIAL_ZONE: '산업구역', DISTRICT_BATH: '목욕탕', DISTRICT_AQUEDUCT: '송수로', DISTRICT_HARBOR: '항만',
};
const CITY_NAMES = { ROME: '로마', OSTIA: '오스티아', ANTIUM: '안티움', CUMAE: '쿠마이', AQUILEIA: '아퀼레이아', RAVENNA: '라벤나' };
// 모르는 것은 게임 속 영어 이름을 그대로 보여 줘요
const plainName = i => i.replace(/^(UNIT|BUILDING|DISTRICT|PROJECT)_/, '').split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' ');
const itemName = i => ITEMS[i] || `${/^DISTRICT/.test(i) ? '특수지구' : /^BUILDING/.test(i) ? '건물' : /^PROJECT/.test(i) ? '프로젝트' : '유닛'} ${plainName(i)}`;
const cityName = c => CITY_NAMES[c] || (/^[A-Z_]+$/.test(c) ? c.split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' ') : c);
const techKey = t => (/\((.+)\)/.exec(t)?.[1] || t).toUpperCase().replace(/ /g, '_'); // '채광(Mining)' → MINING

// [대학교|University] 처럼 영어 이름이 붙은 말 뒤에도 조사를 맞게 붙여요
const withJosa = (w, a, b) => { const ko = /^\[([^|]+)\|/.exec(w)?.[1] || w; return w + josa(ko, a, b).slice(ko.length); };
// 그 도시가 만들 것의 이름. 그 문명만의 것이면 게임에 보이는 이름도 같이 적어요 (캠퍼스 → 캠퍼스(Seowon))
const thing = (k, own) => own ? `[${THINGS[k].replace(/^\[([^|]+)\|.*$/, '$1')}|${title(own)}]` : THINGS[k];

// 추천 순서(p.build)에서 아직 안 만든 첫 번째
function nextBuild(g, p) {
  const have = {}; for (const i in g.built) have[i] = g.built[i];
  for (const m of g.making) have[m.item] = (have[m.item] || 0) + 1;
  return p.build.find(ko => { const id = Object.keys(ITEMS).find(i => ITEMS[i] === ko); if (have[id] > 0) { have[id]--; return false; } return true; });
}

function coach(g, { r = 1, level = 'easy', p, land, now = {}, road = null }) {
  const turn = g.age ?? g.turn; // 시작한 지 몇 턴째인지. 늦은 시대에 시작하면 게임 속 턴 숫자와 달라요
  const out = [], put = x => x && out.push(x), add = (id, t, how, why) => out.push({ id, t, how, why }), has = i => g.built[i] || 0;
  const tough = level === 'hard' || level === 'top' || now.mp, settler = g.making.find(m => m.item === 'UNIT_SETTLER');
  const waiting = g.settlers ?? has('UNIT_SETTLER') - Math.max(0, g.cities - 1); // 나왔는데 아직 도시가 안 된 개척자
  const shooter = has('UNIT_SLINGER') + has('UNIT_ARCHER') || g.making.some(m => /SLINGER|ARCHER/.test(m.item));

  const risk = land?.danger || {}, { policy } = g; // 지금 눈에 보이는 적
  put(risk.unit); if (risk.city?.urgent) put(risk.city); put(risk.scout);
  if (!g.cities && !risk.founder) { if (land?.settle.length) put(land.settle[0]); else add('found', '첫 도시를 펴요', '개척자를 누르고 짙은 초록 칸에서 B를 눌러요. 3턴 안에 펴는 게 좋아요.', '도시가 없는 동안에는 아무것도 자라지 않아요.'); }
  const idle = g.idle?.[0];
  if (idle) {
    const early = idle.capital && turn <= 60 * r && !now.late ? nextBuild(g, p) : '', item = early ? '' : cityPick(idle, road, g);
    const pick = early || (item ? thing(item, idle.can[item]) : !p.rome && !idle.capital && !idle.can ? '기념비' : ''), goal = item && road?.list.find(x => !x.ok && x.want?.includes(item));
    const kind = item || early && Object.keys(THINGS).find(k => THINGS[k] === early), place = kind && land?.places?.find(x => x.x === idle.x && x.y === idle.y && x.base === kind);
    if (place) out.push({ // 어느 칸에 놓을지까지 알 때
      id: 'idle', to: place.to, map: place.map, t: `${idle.name}에서 ${withJosa(pick, '을', '를')} 만들어요`,
      how: `[생산 선택|Choose Production]에서 ${withJosa(pick, '을', '를')} 고르고, 도시에서 ${place.say} 간 칸을 눌러요. {별}${place.n ? `게임에 +${place.n}이라고 보이면 맞아요.` : ''}`,
      why: `${place.why}. ${place.note ? place.note + '. ' : ''}한 번 지으면 못 옮겨요.${goal ? ` ${VICTORY[road.goal].name}로 가는 길이에요.` : ''}`,
    });
    else add('idle', pick ? `${idle.name}에서 ${withJosa(pick, '을', '를')} 만들어요` : `${idle.name}에서 만들 걸 골라요`, `오른쪽 아래 [생산 선택|Choose Production]을 누르고 목록에서 ${pick ? withJosa(pick, '을', '를') : '특수지구나 건설자를'} 골라요.`,
      early ? p.buildWhy : goal ? `${VICTORY[road.goal].name}로 가는 길이에요. 할 일: ${goal.t}` : pick === '기념비' ? '문화가 나와서 땅이 빨리 넓어지고 사회 제도도 빨라져요.' : pick ? '지금 이 도시에서 지을 수 있는 것 중에 제일 쓸모가 커요.' : '생산을 비워 두면 그만큼 손해예요.');
  }
  const next = g.known ? p.tech.find(t => !g.known.includes(techKey(t))) : p.tech[g.techs];
  const way = wayTo(road, g, 'T'), wayC = wayTo(road, g, 'C');
  if (g.noTech && way && (now.mixed || !next)) add('tech', `연구는 ${pair(TECHS, way.next)}`, `오른쪽 아래 [연구 선택|Choose Research]을 누르고 ${withJosa(pair(TECHS, way.next), '을', '를')} 골라요.`, way.next === way.goal ? `${VICTORY[road.goal].name}에 바로 필요한 기술이에요.` : `${pair(TECHS, way.goal)} 쪽으로 가는 길이에요. ${VICTORY[road.goal].name}에 필요해요.`);
  else if (g.noTech && now.mixed) add('tech', '연구를 골라요', '오른쪽 아래 [연구 선택|Choose Research]을 누르고, 내 땅의 자원을 쓸 수 있게 해 주는 것부터 골라요.', '연구 순서가 섞인 판이라 지금 고를 수 있는 게 판마다 달라요.');
  else if (g.noTech && next) add('tech', `연구는 ${next}`, `오른쪽 아래 [연구 선택|Choose Research]을 누르고 ${josa(next.replace(/\(.*/, ''), '을', '를').replace(/^(.*)(을|를)$/, `${next}$2`)} 골라요.`, '내 땅에 있는 자원과 산을 보고 고른 순서예요.');
  if (g.noCivic) { const c = wayC || (g.ways?.C.POLITICAL_PHILOSOPHY && { goal: 'POLITICAL_PHILOSOPHY', next: g.ways.C.POLITICAL_PHILOSOPHY }); if (c) add('culture', `사회 제도는 ${pair(CIVICS, c.next)}`, `오른쪽 아래 [사회 제도 선택|Choose Civic]을 누르고 ${withJosa(pair(CIVICS, c.next), '을', '를')} 골라요.`, c.next === c.goal ? '지금 가려는 길에 바로 필요해요.' : `${pair(CIVICS, c.goal)} 쪽으로 가는 길이에요.`); }
  if (g.gold < 0 || g.goldPer < 0) add('gold', '골드가 줄고 있어요', '안 쓰는 유닛을 지우거나, 남는 사치 자원을 다른 문명에 팔아요.', `지금 ${g.gold}골드인데 턴마다 ${g.goldPer}씩 바뀌어요. 바닥나면 유닛이 사라져요.`);
  if (risk.city && !risk.city.urgent) put(risk.city);
  if (g.cities && waiting > 0) { if (land?.settle.length) put(land.settle[0]); else if (!risk.founder) add('settle', '개척자가 기다리고 있어요', '첫 도시에서 4~6칸 떨어진 짙은 초록 칸으로 데려가서 도시를 펴요. 지킬 유닛도 같이 보내요.', '개척자를 세워 두면 그만큼 도시가 늦어져요.'); }
  // 정부와 정책 카드. 게임이 지금 바꿀 수 있다고 할 때만 말해요
  const gov = policy?.newgov ? pickGovernment(policy, road?.goal, now.ed) : '';
  if (gov) add('gov2', `정부를 ${withJosa(`[${GOVERNMENTS[gov][1]}|${title(gov)}]`, '으로', '로')} 바꿔요`, '[정부|Government] 화면을 열고(F7) 정부를 고른 다음, 카드도 새로 꽂아요.', `${GOVERNMENTS[gov][2]}.`);
  else if (policy?.free) {
    const { add: cards, drop } = pickPolicies(policy, policyView(g, { r, goal: road?.goal, ed: now.ed, calm: now.calm, threat: !!risk.city })), c = cards.slice(0, 3);
    if (c.length) add('civic', `카드를 꽂아요: ${c.map(x => cardName(x.card)).join(', ')}`, `[정부|Government] 화면을 열고(F7) ${c.map(x => `[${SLOTS[x.slot][0]}|${SLOTS[x.slot][1]}] 칸에 ${withJosa(cardName(x.card), '을', '를')}`).join(', ')} 넣어요.${drop.length ? ` 대신 ${drop.filter(k => POLICY[k]).map(cardName).join(', ') || '지금 카드'}는 빼요.` : ''} 끝나면 [정책 확정|Confirm Policies]을 눌러요.`, `${c.map(x => `${POLICY[x.card][0]}: ${POLICY[x.card][2]}`).join('. ')}.`);
  }
  else if (g.newCivic && !policy) add('civic', g.civics === 1 ? '정책 카드를 꽂아요' : '정책 카드를 다시 봐요', g.civics === 1 ? 'F7을 눌러 규율(Discipline)과 도시 계획(Urban Planning)을 꽂아요.' : 'F7을 눌러 지금 만드는 것에 맞는 카드로 바꿔요.', '사회 제도를 막 끝내서 이번 턴에는 공짜로 바꿀 수 있어요.');
  const need = g.needs || {}, era = need.era, warn = era && era.left <= 15 && era.score < era.dark;
  if (need.god) add('god', '종교관을 골라요', '왼쪽 위 [종교|Religion] 단추를 눌러요. 고르기 어려우면 [종교 정착지|Religious Settlements]를 골라요. 개척자를 하나 공짜로 줘요.', '먼저 고른 문명이 가져가면 그건 못 골라요. 빨리 고를수록 좋은 게 남아 있어요.');
  if (need.gov) add('gov', need.gov === 'appoint' ? '총독을 임명해요' : '총독을 키워요', need.gov === 'appoint' ? '왼쪽 위 [총독|Governors] 단추를 눌러요. 첫 총독은 핀갈라(Pingala)를 골라서 수도에 보내요.' : '왼쪽 위 [총독|Governors] 단추를 누르고, 제일 큰 도시에 있는 총독을 진급시켜요.', need.gov === 'appoint' ? '핀갈라가 있는 도시는 과학과 문화가 늘어요.' : '안 쓴 총독 진급이 남아 있어요.');
  if (need.envoy > 0) add('envoy', `사절을 ${need.envoy}명 보내요`, '오른쪽 위 도시국가 단추를 눌러요. 과학 도시국가가 있으면 먼저 주고, 한 곳을 3명까지 채워요.', '사절 1, 3, 6명에서 보너스가 커져요. 갖고만 있으면 아무 일도 안 일어나요.');
  if (warn) add('dark', `시대 점수가 ${era.dark - era.score}점 모자라요`, '부족 마을 찾기, 야만인 전초기지 없애기, 자연경관 발견, 고유 유닛 첫 생산으로 점수를 채워요.', `약 ${era.left}턴 뒤에 시대가 끝날 수 있어요. ${era.dark}점이 안 되면 암흑기라서 도시 충성도가 약해져요.`);
  if (g.cities && !shooter && !idle && !now.late && turn >= 10 * r && (!now.calm || tough)) add('slinger', settler ? '개척자보다 투석병을 먼저 뽑는 걸 추천해요' : '투석병을 하나 뽑아요', settler ? '도시를 누르고 생산을 투석병으로 바꿔요. 개척자에 쌓은 생산력은 없어지지 않고 남아 있어요.' : '도시의 다음 생산으로 투석병을 골라요.', `${now.calm ? '' : '이맘때부터 야만인이 늘어요. '}전사가 개척자를 따라가면 도시를 지킬 유닛이 없어요.${now.mp ? ' 사람은 AI보다 일찍 쳐들어올 수 있어요.' : tough ? ' 이 난이도에서는 이웃도 일찍 쳐들어올 수 있어요.' : ''}`);
  if (g.cities) put(land?.build);
  if (turn <= 50 * r) put(land?.hut);
  if (settler && !(waiting > 0)) { if (land?.plan) put(land.plan); else add('soon', settler.left ? `개척자가 약 ${settler.left}턴 뒤에 나와요` : '개척자를 만드는 중이에요', '정찰병이 밝힌 곳에서 강 옆 짙은 초록 칸을 미리 골라 둬요. 첫 도시에서 4~6칸 거리가 좋아요.', '자리를 정해 두면 나오자마자 움직일 수 있어요.'); }
  if (g.cities && !g.improved && !has('UNIT_BUILDER') && !g.making.some(m => m.item === 'UNIT_BUILDER')) {
    const price = Math.round(200 * r);
    if (g.gold >= price) add('buy', '골드로 건설자를 사요', `도시를 누르고 골드로 사기에서 건설자를 골라요. 약 ${price}골드예요.`, `지금 ${g.gold}골드가 있어요. 땅을 세 칸 개발하면 식량과 생산력이 바로 늘어요.`);
    else if (turn >= 15 * r && !idle) add('builder', '건설자를 뽑아요', '다음 생산으로 건설자를 골라요. 사치 자원부터 개발해요.', '아직 개발한 땅이 없어요. 세 칸을 개발하면 장인 정신 연구도 빨라져요.');
  }
  if (need.trade > 0 && g.cities > 1 && !g.making.some(m => m.item === 'UNIT_TRADER')) add('trade', '교역로가 비어 있어요', '쉬는 상인이 있으면 눌러서 교역로를 시작하고, 없으면 도시에서 상인을 만들어요. 새 도시에서 큰 도시로 보내면 새 도시가 빨리 커요.', `교역로를 ${need.trade}개 더 돌릴 수 있어요. 비워 두면 그만큼 손해예요.`);
  if (era && !warn && era.left <= 15 && era.score >= era.dark && era.golden > era.score && era.golden - era.score <= 5) add('golden', `시대 점수 ${era.golden - era.score}점이면 황금기예요`, '부족 마을 찾기, 야만인 전초기지 없애기, 자연경관 발견으로 점수를 조금만 더 모아요.', `약 ${era.left}턴 뒤에 시대가 끝날 수 있어요. 황금기에는 도시 충성도가 올라가고 보너스를 하나 골라요.`);
  if (!land && has('UNIT_BUILDER') && g.improved < 3) add('improve', `땅을 ${3 - g.improved}칸 더 개발해요`, '건설자를 자원이 있는 칸으로 보내고 오른쪽 아래 시설 버튼을 눌러요.', '세 칸을 채우면 장인 정신(Craftsmanship) 연구가 확 당겨져요.');
  if (!g.known && g.newTech && next && !now.mixed) add('tech', '다음 연구를 골라요', `추천 순서로는 ${next} 차례예요. 이미 했다면 그다음 걸 골라요.`, '기술 하나를 막 끝냈어요.');
  if (g.full?.length) add('full', `${g.full[0].name}에 집이 모자라요`, p.rome ? '곡창이나 농장을 지어요. 공학(Engineering)을 연구했으면 목욕탕이 제일 좋아요.' : '곡창이나 농장을 지어요. 공학(Engineering)을 연구했으면 송수로도 좋아요.', `인구가 ${g.full[0].pop}인데 주거공간이 ${Math.floor(g.full[0].housing)}이라 더 늘기 어려워요.`);
  else if (!g.full && (g.cities === 1 && g.popTurns >= 20 * r || g.cities > 1 && g.popTurns >= 15 * r)) add('pop', '인구가 한동안 그대로예요', '도시를 눌러 주거공간을 봐요. 인구와 비슷하면 곡창이나 농장을 지어요.', `${g.popTurns}턴째 인구가 ${g.pop}이에요.`);
  if (g.sad?.length) add('sad', `${g.sad[0].name} 사람들이 불만이에요`, '아직 없는 종류의 사치 자원을 개발하거나, 남는 사치 자원을 다른 문명 것과 바꿔요.', `쾌적도가 ${Math.abs(g.sad[0].amenity)}만큼 모자라요. 그러면 성장과 생산이 느려져요.`);
  const want = [[100, 5], [60, 3], [30, 2]].find(([t]) => turn > t * r);
  if (want && g.cities < want[1] && !settler && !(waiting > 0)) add('more', '개척자를 하나 더 뽑아요', '생산력이 제일 좋은 도시에서 개척자를 골라요.', `이때쯤 도시가 ${want[1]}개면 좋은데 지금 ${g.cities}개예요. ${p.rome ? '로마는 새 도시마다 기념비가 공짜예요.' : '도시가 많을수록 강해져요.'}`);
  if (turn > 50 * r && !out.some(x => x.id === 'idle' && x.to) && !Object.keys(g.built).some(i => /^DISTRICT/.test(i)) && !g.making.some(m => /^DISTRICT/.test(m.item))) add('campus', '첫 특수지구를 지어요', '문자(Writing)를 연구했다면 도시에서 캠퍼스를 골라요. 산 옆에 숫자가 큰 칸이 좋아요.', '특수지구는 늦게 지을수록 비싸져요.');
  // 급한 게 적으면, 승리까지 가는 길에서 지금 할 일을 보여 줘요
  const step = road?.now;
  if (step && turn > 30 * r && !out.some(x => x.id === step.id || x.id === 'more' && step.id === 'city')) add('road', step.t, step.how, `${step.why} (${VICTORY[road.goal].name} ${road.count + 1}/${road.list.length}단계)`);
  if (!out.length) add('ok', '지금 순조로워요', '하던 대로 생산과 연구를 이어 가요. 오른쪽 아래 둥근 버튼이 시키는 일만 해도 돼요.', '급하게 손볼 곳이 안 보여요.');
  return out.slice(0, 3);
}
