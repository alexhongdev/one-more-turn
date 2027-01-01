// ─────────────────────────────────────────────
// 정책 카드와 정부 추천. 지금 쓸 수 있는 카드와 칸은 게임이 알려 준 그대로이고, 아래 점수로 무엇을 꽂을지 골라요.
// 카드마다 [칸, 한글 이름, 지금 얼마나 쓸모 있는지, 왜]. 효과는 설치된 게임의 설명과 대조했어요. 한글 이름이 없는 확장팩 카드는 직접 옮겼어요
// c: 지금 내 나라 (policyView 참고). 여기 없는 카드는 추천하지 않고, 이미 꽂혀 있으면 그대로 둬요
// ─────────────────────────────────────────────
const SLOTS = { M: ['군사', 'Military'], E: ['경제', 'Economic'], D: ['외교', 'Diplomatic'], W: ['와일드카드', 'Wildcard'], G: ['와일드카드', 'Wildcard'] };
const POLICY = {
  // 경제
  URBAN_PLANNING: ['도시 계획', c => 5 + c.cities * .4, '모든 도시의 생산력이 1씩 늘어요'],
  GOD_KING: ['신왕', c => c.cities < 2 ? 3.5 : 1, '수도에서 신앙과 골드가 1씩 더 나와요'],
  ILKUM: ['소작료', c => c.making(/BUILDER/) ? 7 : 3, '건설자를 30% 빨리 만들어요'],
  COLONIZATION: ['식민지화', c => c.making(/SETTLER/) ? 10 : c.more ? 6 : 1, '개척자를 50% 빨리 만들어요'],
  EXPROPRIATION: ['공용징수', c => c.making(/SETTLER/) ? 9 : c.more ? 5 : 1.5, '개척자를 50% 빨리 만들고, 땅을 20% 싸게 사요'],
  CARAVANSARIES: ['대상 숙소', c => 1.5 + c.routes * 2, '교역로마다 골드가 2 더 들어와요'],
  TRIANGULAR_TRADE: ['삼각무역', c => 2 + c.routes * 2.5, '교역로마다 골드가 4, 신앙이 1 더 들어와요'],
  ECOMMERCE: ['전자상거래', c => 2 + c.routes * 3, '교역로에서 생산력과 골드가 더 나와요'],
  MARKET_ECONOMY: ['시장경제', c => 2 + c.routes * 1.8, '다른 나라로 가는 교역로에서 문화와 과학이 2씩 더 나와요'],
  TRADE_CONFEDERATION: ['무역 연합', c => 1 + c.routes * 1.2, '다른 나라로 가는 교역로에서 문화와 과학이 1씩 더 나와요'],
  COLLECTIVIZATION: ['공영화', c => 1 + c.routes * 1.5, '내 도시끼리 가는 교역로에서 식량이 4 더 나와요'],
  LAND_SURVEYORS: ['토지 측량사', () => 1.5, '땅을 20% 싸게 사요'],
  CORVEE: ['강제 노역', c => c.goal === 'cul' ? 2.5 : 1, '고대와 고전 시대 불가사의를 15% 빨리 지어요'],
  GOTHIC_ARCHITECTURE: ['고딕 건축', c => c.goal === 'cul' ? 3 : 1, '르네상스까지의 불가사의를 15% 빨리 지어요'],
  SKYSCRAPERS: ['마천루', c => c.goal === 'cul' ? 3.5 : 1, '불가사의를 15% 빨리 지어요'],
  INSULAE: ['집단 주택', c => c.two * 1.1 + (c.full ? 2.5 : 0), '특수지구가 두 개 넘는 도시마다 주거공간이 1 늘어요'],
  MEDINA_QUARTER: ['메디나 지구', c => c.three * 1.8 + (c.full ? 2.5 : 0), '특수지구가 세 개 넘는 도시마다 주거공간이 2 늘어요'],
  LIBERALISM: ['자유주의', c => c.two * .9 + (c.sad ? 3.5 : 0), '특수지구가 두 개 넘는 도시마다 쾌적도가 1 늘어요'],
  NEW_DEAL: ['뉴딜 정책', c => c.goldPer > c.three * 8 + 10 ? c.three * 2.5 : 0, '특수지구가 세 개 넘는 도시마다 주거공간 4, 쾌적도 2가 늘어요. 대신 골드가 8씩 줄어요'],
  CIVIL_PRESTIGE: ['시민의 위신', () => 2, '두 번 넘게 진급한 총독이 있는 도시의 쾌적도와 주거공간이 늘어요'],
  NATURAL_PHILOSOPHY: ['자연 철학', c => c.n('CAMPUS') * (c.goal === 'sci' ? 2.6 : 2), '캠퍼스의 옆 땅 보너스가 두 배예요'],
  FIVE_YEAR_PLAN: ['5개년 계획', c => (c.n('CAMPUS') + c.n('INDUSTRIAL_ZONE')) * 2.2, '캠퍼스와 산업구역의 옆 땅 보너스가 두 배예요'],
  RATIONALISM: ['합리주의', c => (c.b('UNIVERSITY') * 1.6 + c.b('LIBRARY') * .6) * (c.goal === 'sci' ? 1.3 : 1), '큰 도시나 자리가 좋은 캠퍼스에서 과학이 더 나와요'],
  SCRIPTURE: ['경전', c => c.n('HOLY_SITE') * (c.goal === 'rel' ? 2.6 : 1.6), '성지의 옆 땅 보너스가 두 배예요'],
  SIMULTANEUM: ['종파 공동 사용권', c => c.b('TEMPLE') * (c.goal === 'rel' ? 2 : 1), '큰 도시나 자리가 좋은 성지에서 신앙이 더 나와요'],
  AESTHETICS: ['미학', c => c.n('THEATER') * (c.goal === 'cul' ? 2.2 : 1.5), '극장가의 옆 땅 보너스가 두 배예요'],
  SPORTS_MEDIA: ['스포츠 미디어', c => c.n('THEATER') * (c.goal === 'cul' ? 2.2 : 1.5), '극장가의 옆 땅 보너스가 두 배예요'],
  GRAND_OPERA: ['그랜드오페라', c => (c.b('MUSEUM_ART') + c.b('MUSEUM_ARTIFACT')) * 1.8 + c.b('AMPHITHEATER') * .6, '큰 도시나 자리가 좋은 극장가에서 문화가 더 나와요'],
  TOWN_CHARTERS: ['타운 헌장', c => c.n('COMMERCIAL_HUB') * 1.3, '상업 중심지의 옆 땅 보너스가 두 배예요'],
  NAVAL_INFRASTRUCTURE: ['해군 기반시설', c => c.n('HARBOR') * 1.3, '항만의 옆 땅 보너스가 두 배예요'],
  ECONOMIC_UNION: ['경제동맹', c => (c.n('COMMERCIAL_HUB') + c.n('HARBOR')) * 1.3, '상업 중심지와 항만의 옆 땅 보너스가 두 배예요'],
  FREE_MARKET: ['자유 시장', c => c.b('BANK') * 1.5 + c.b('MARKET') * .5, '큰 도시나 자리가 좋은 상업 중심지에서 골드가 더 나와요'],
  CRAFTSMEN: ['장인', c => c.n('INDUSTRIAL_ZONE') * 2.2, '산업구역의 옆 땅 보너스가 두 배예요'],
  SERFDOM: ['농노제', c => c.making(/BUILDER/) ? 8 : 5, '새 건설자가 땅을 두 번 더 개발해요'],
  PUBLIC_WORKS: ['공공 사업', c => c.making(/BUILDER/) ? 8 : 5, '건설자를 30% 빨리 만들고, 땅을 두 번 더 개발해요'],
  MERITOCRACY: ['능력주의', c => c.all * (c.goal === 'cul' ? 1 : .8), '특수지구마다 문화가 1 더 나와요'],
  HERITAGE_TOURISM: ['문화 유산 관광', c => c.goal === 'cul' ? 8 : 0, '미술품과 유물의 관광이 두 배예요'],
  SATELLITE_BROADCASTS: ['위성 방송', c => c.goal === 'cul' ? 6 : 0, '음악 걸작의 관광이 세 배예요'],
  ONLINE_COMMUNITIES: ['온라인 커뮤니티', c => c.goal === 'cul' ? 9 : 0, '교역로가 이어진 나라에 관광이 50% 더 들어가요'],
  THIRD_ALTERNATIVE: ['제3의 대안', c => c.b('RESEARCH_LAB') * 1.5, '연구소마다 골드가 4 더 들어와요'],
  // 군사
  DISCIPLINE: ['규율', c => c.calm ? 0 : c.barb ? 9 : c.age < 60 ? 5 : .5, '야만인과 싸울 때 5 더 강해져요'],
  SURVEY: ['조사', c => c.age < 20 ? 3 : .3, '정찰병이 경험을 두 배로 얻어요'],
  AGOGE: ['아고게', c => c.making(/WARRIOR|SLINGER|ARCHER|SPEARMAN|SWORDSMAN/) ? 8 : c.war ? 5 : 2, '초반 보병과 궁수를 50% 빨리 만들어요'],
  MANEUVER: ['기동 훈련', c => c.making(/HORSEMAN|CHARIOT/) ? 8 : 1, '초반 기병을 50% 빨리 만들어요'],
  MARITIME_INDUSTRIES: ['해양 산업', c => c.making(/GALLEY|QUADRIREME/) ? 8 : .5, '초반 배를 두 배 빨리 만들어요'],
  FEUDAL_CONTRACT: ['봉건계약', c => c.making(/SWORDSMAN|CROSSBOWMAN|PIKEMAN|MAN_AT_ARMS|MUSKETMAN|ARCHER/) ? 8 : c.war || c.goal === 'dom' ? 5 : 1.5, '르네상스까지의 보병과 궁수를 50% 빨리 만들어요'],
  GRANDE_ARMEE: ['대육군', c => c.war || c.goal === 'dom' ? 6 : 1.5, '산업 시대까지의 보병과 원거리 유닛을 50% 빨리 만들어요'],
  CHIVALRY: ['기사도', c => c.making(/KNIGHT|CAVALRY|COURSER|CUIRASSIER/) ? 8 : c.goal === 'dom' ? 3 : 1, '산업 시대까지의 기병을 50% 빨리 만들어요'],
  CONSCRIPTION: ['징집', c => c.army * .8 + (c.goldPer < 0 ? 3 : 0), '유닛마다 드는 골드가 턴마다 1씩 줄어요'],
  LEVEE_EN_MASSE: ['군민봉기', c => c.army * 1.3 + (c.goldPer < 0 ? 3 : 0), '유닛마다 드는 골드가 턴마다 2씩 줄어요'],
  LIMES: ['리메스', c => c.making(/WALLS|CASTLE|STAR_FORT/) ? 8 : c.war ? 4 : 1, '성벽을 두 배 빨리 지어요'],
  BASTIONS: ['보루', c => c.war && c.threat ? 7 : c.war ? 3 : .5, '도시 방어력이 6, 도시 공격이 5 강해져요'],
  RETAINERS: ['신하', c => c.sad ? 4.5 : 1.8, '군대가 들어가 있는 도시의 쾌적도가 1 늘어요'],
  LIMITANEI: ['국경 수비대', () => 2, '군대가 들어가 있는 도시의 충성도가 턴마다 2 늘어요'],
  VETERANCY: ['숙련도', c => c.making(/ENCAMPMENT|BARRACKS|STABLE|ARMORY/) ? 7 : .5, '주둔지와 그 건물을 30% 빨리 지어요'],
  PROFESSIONAL_ARMY: ['직업 군대', c => c.goal === 'dom' ? 5 : 2, '유닛을 업그레이드하는 골드가 반으로 줄어요'],
  RETINUES: ['수행원', c => c.goal === 'dom' ? 4 : 1.2, '유닛을 업그레이드하는 자원이 반으로 줄어요'],
  FORCE_MODERNIZATION: ['군 현대화', c => c.goal === 'dom' ? 6 : 2.5, '유닛을 업그레이드하는 골드와 자원이 반으로 줄어요'],
  EQUESTRIAN_ORDERS: ['기사단', c => c.goal === 'dom' ? 4 : 2, '말과 철이 턴마다 1씩 더 모여요'],
  DRILL_MANUALS: ['훈련 교본', c => c.goal === 'dom' ? 4 : 2, '초석과 석탄이 턴마다 1씩 더 모여요'],
  LOGISTICS: ['병참 지원', c => c.war ? 3.5 : 1.5, '내 땅에서 출발하는 유닛이 한 칸 더 가요'],
  RAID: ['습격', c => c.war && c.goal === 'dom' ? 3 : .2, '약탈해서 얻는 것이 두 배예요'],
  INTEGRATED_SPACE_CELL: ['종합 우주 보안 기구', c => c.goal === 'sci' && c.n('SPACEPORT') ? 7 : .2, '군사학교나 항구가 있는 도시에서 우주 계획을 15% 빨리 해요'],
  // 외교
  CHARISMATIC_LEADER: ['카리스마 리더', () => 5, '사절이 더 자주 생겨요'],
  DIPLOMATIC_LEAGUE: ['외교 연합', c => c.envoy ? 7 : 4, '도시국가에 처음 보내는 사절을 두 명으로 쳐줘요'],
  MERCHANT_CONFEDERATION: ['상인 연합', () => 4.5, '도시국가에 보낸 사절마다 골드가 1씩 들어와요'],
  PRAETORIUM: ['총독 관저', () => 2, '총독이 있는 도시의 충성도가 턴마다 2 늘어요'],
  WISSELBANKEN: ['동맹 은행', () => 2.5, '동맹 도시로 가는 교역로에서 식량과 생산력이 더 나와요'],
  MACHIAVELLIANISM: ['마키아벨리즘', c => c.making(/SPY/) ? 7 : 2, '스파이를 50% 빨리 만들어요'],
  CONTAINMENT: ['봉쇄', () => 3.5, '정부가 다른 종주국의 도시국가에는 사절을 두 명으로 쳐줘요'],
  INTERNATIONAL_SPACE_AGENCY: ['국제 항공 우주국', c => c.goal === 'sci' ? 6 : 3.5, '내가 종주국인 도시국가마다 과학이 5% 늘어요'],
  COLLECTIVE_ACTIVISM: ['집단 행동주의', c => c.goal === 'cul' ? 6 : 3, '내가 종주국인 도시국가마다 문화가 5% 늘어요'],
  // 위인 (와일드카드 칸에만)
  INSPIRATION: ['영감', c => c.goal === 'sci' ? 5 : 3, '위대한 과학자가 빨리 와요'],
  NOBEL_PRIZE: ['노벨상', c => c.goal === 'sci' ? 7 : 3, '위대한 과학자가 빨리 와요'],
  REVELATION: ['계시', c => c.goal === 'rel' && !c.faith ? 11 : .2, '위대한 선지자가 빨리 와요. 종교를 만들려면 꼭 필요해요'],
  LITERARY_TRADITION: ['문학적 전통', c => c.goal === 'cul' ? 5 : 1.5, '위대한 작가가 빨리 와요'],
  FRESCOES: ['프레스코화', c => c.goal === 'cul' ? 5.5 : 1.5, '위대한 화가가 빨리 와요'],
  SYMPHONIES: ['교향악', c => c.goal === 'cul' ? 6 : 1.5, '위대한 음악가가 빨리 와요'],
  INVENTION: ['발명', c => c.goal === 'sci' ? 4 : 3, '위대한 기술자가 빨리 와요'],
  TRAVELING_MERCHANTS: ['보부상', () => 3, '위대한 상인이 빨리 와요'],
  LAISSEZ_FAIRE: ['자유방임주의', () => 4, '위대한 상인이 빨리 와요'],
  STRATEGOS: ['스트라테고스', c => c.goal === 'dom' ? 4.5 : 1.5, '위대한 장군이 빨리 와요'],
};
// 정부: [몇 번째 단계, 한글 이름, 왜]. 아래 단계로 돌아가면 무정부 상태가 될 수 있어서, 더 높은 단계로 올라갈 때만 추천해요
const GOVERNMENTS = {
  CHIEFDOM: [0, '족장제'],
  AUTOCRACY: [1, '전제정치', '수도가 조금씩 더 좋아져요'], OLIGARCHY: [1, '과두제', '가까이서 싸우는 유닛이 4 더 강해지고, 군사 카드를 두 장 꽂아요'], CLASSICAL_REPUBLIC: [1, '고전 공화제', '특수지구가 있는 도시마다 쾌적도가 1 늘고, 경제 카드를 두 장 꽂아요'],
  MONARCHY: [2, '군주제', '카드를 여섯 장까지 꽂고, 그중 두 장은 아무 종류나 꽂아요'], THEOCRACY: [2, '신권 정치', '종교 유닛이 종교 전투에서 5 더 강해져요'], MERCHANT_REPUBLIC: [2, '상인 공화제', '골드가 더 들어오고, 경제와 외교 카드를 두 장씩 꽂아요'],
  FASCISM: [3, '파시즘', '모든 전투 유닛이 5 더 강해져요'], COMMUNISM: [3, '공산주의', '총독이 있는 도시의 생산력이 인구가 많을수록 더 늘어요'], DEMOCRACY: [3, '민주주의', '평화롭게 키우기 좋은 정부예요'],
  CORPORATE_LIBERTARIANISM: [4, '기업 자유주의', '카드를 제일 많이 꽂는 마지막 단계예요'], DIGITAL_DEMOCRACY: [4, '디지털 민주주의', '카드를 제일 많이 꽂는 마지막 단계예요'], SYNTHETIC_TECHNOCRACY: [4, '인공 기술 관료제', '카드를 제일 많이 꽂는 마지막 단계예요'],
};
const GOV_ORDER = {
  sci: ['SYNTHETIC_TECHNOCRACY', 'COMMUNISM', 'DEMOCRACY', 'MERCHANT_REPUBLIC', 'MONARCHY', 'CLASSICAL_REPUBLIC'], cul: ['DIGITAL_DEMOCRACY', 'DEMOCRACY', 'MERCHANT_REPUBLIC', 'MONARCHY', 'CLASSICAL_REPUBLIC'],
  dip: ['DIGITAL_DEMOCRACY', 'DEMOCRACY', 'MERCHANT_REPUBLIC', 'MONARCHY', 'CLASSICAL_REPUBLIC'], dom: ['CORPORATE_LIBERTARIANISM', 'FASCISM', 'MONARCHY', 'OLIGARCHY'], rel: ['DIGITAL_DEMOCRACY', 'THEOCRACY', 'DEMOCRACY', 'MONARCHY', 'CLASSICAL_REPUBLIC'],
};
const cardName = k => `[${POLICY[k][0]}|${title(k)}]`;

function policyView(g, { r, goal, ed, calm, threat }) {
  const towns = (g.towns || []).map(c => (c.has || []).filter(x => x[0] in THINGS && /^(CAMPUS|THEATER|HOLY_SITE|ENCAMPMENT|COMMERCIAL_HUB|HARBOR|INDUSTRIAL_ZONE)$/.test(x[0])).length), age = (g.age ?? g.turn) / r, making = (g.making || []).map(m => m.item).join(' ');
  return {
    goal, ed, calm, age, cities: g.cities, making: x => x.test(making), more: age < 100 && g.cities < (age < 30 ? 2 : age < 60 ? 3 : 5), goldPer: g.goldPer || 0, n: k => g.built[`DISTRICT_${k}`] || 0, b: k => g.built[`BUILDING_${k}`] || 0,
    routes: (g.units || []).filter(u => u.type === 'TRADER').length, army: (g.units || []).filter(u => !UNARMED.test(u.type)).length, two: towns.filter(n => n >= 2).length, three: towns.filter(n => n >= 3).length, all: towns.reduce((a, b) => a + b, 0),
    full: g.full?.length > 0, sad: g.sad?.length > 0, envoy: g.needs?.envoy > 0, faith: g.win?.faith, war: g.policy.war > 0, barb: (g.foes || []).some(f => f.who === 'b'), threat,
  };
}
// 칸마다 무엇을 꽂을지. 비슷하면 지금 것을 그대로 둬요
function pickPolicies(p, c) {
  const now = p.slots.map(s => s.card).filter(Boolean), worth = k => (POLICY[k]?.[1](c) ?? 4) + (now.includes(k) ? 1.5 : 0), left = [...new Set([...p.cards.map(x => x[0]), ...now])].map(k => ({ k, type: p.cards.find(x => x[0] === k)?.[1] || p.slots.find(s => s.card === k).type, v: worth(k) })).filter(x => (POLICY[x.k] && x.v > 0) || now.includes(x.k)).sort((a, b) => b.v - a.v);
  const take = f => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; }, plan = [];
  for (const s of p.slots.filter(x => x.type !== 'W')) plan.push({ slot: s.type, card: take(x => x.type === s.type)?.k || '' });
  for (const s of p.slots.filter(x => x.type === 'W')) plan.push({ slot: s.type, card: take(() => true)?.k || '' });
  const add = plan.filter(x => x.card && !now.includes(x.card)), keep = plan.filter(x => now.includes(x.card)).map(x => x.card);
  return { plan, add, drop: now.filter(k => !keep.includes(k)) };
}
function pickGovernment(p, goal, ed) {
  const order = (GOV_ORDER[goal] || GOV_ORDER.sci).filter(k => !(k === 'COMMUNISM' && ed === 'base')), tier = k => GOVERNMENTS[k]?.[0] ?? 9; // 기본판의 공산주의는 방어 보너스라서 뺐어요
  const best = order.find(k => p.govs.includes(k)) || p.govs.find(k => GOVERNMENTS[k]);
  return best && best !== p.gov && tier(best) > (p.gov ? tier(p.gov) : -1) ? best : '';
}
