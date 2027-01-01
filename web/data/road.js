// ─────────────────────────────────────────────
// 승리까지 가는 길: 승리마다 처음부터 마지막 턴까지 할 일을 순서대로 적었어요.
// by: 보통 속도에서 이때쯤이면 좋은 턴 (Claude가 어림잡은 목표예요. 늦어도 괜찮아요)
// done(g): 게임 기록으로 저절로 확인하는 조건. 없으면 직접 체크해요.   ed: 그 게임 버전에서만 나와요
// want: 이 단계에서 도시가 만들 것 (앞에 있을수록 먼저)   tech, civic: 먼저 연구할 것
// 기술과 계획의 조건은 설치된 게임의 데이터 파일과 대조했어요.
// ─────────────────────────────────────────────
const B = (g, k) => g.built?.[k] || 0;
const DONE = (g, k) => g.win?.done?.[k] || 0;
const some = (n, g) => Math.max(1, Math.min(n, g.cities || n)); // 도시가 적으면 그만큼만
const ROAD = {
  sci: [
    { id: 'city', by: 100, t: '도시를 5개까지 늘리기', how: '개척자를 계속 뽑아서, 물이 있고 4~6칸 떨어진 자리에 펴요.', why: '캠퍼스는 도시마다 하나예요. 그래서 도시 수가 곧 과학이에요.', done: g => g.cities >= 5, want: ['MONUMENT'], tech: 'WRITING' },
    { id: 'campus', by: 90, t: '캠퍼스를 4개 짓기', how: '도시를 누르고 생산에서 캠퍼스를 골라요. 숫자가 제일 높은 칸에 놓아요. 산 옆이면 보통 높아요.', why: '과학 승리는 여기서 시작해요.', done: g => B(g, 'DISTRICT_CAMPUS') >= some(4, g), want: ['CAMPUS', 'MONUMENT'], tech: 'WRITING' },
    { id: 'library', by: 110, t: '캠퍼스마다 도서관 짓기', how: '캠퍼스가 있는 도시에서 도서관을 골라요.', why: '과학이 바로 늘고, 위대한 과학자도 빨리 와요.', done: g => B(g, 'BUILDING_LIBRARY') >= some(3, g), want: ['LIBRARY', 'CAMPUS', 'COMMERCIAL_HUB'], tech: 'EDUCATION' },
    { id: 'uni', by: 150, t: '캠퍼스마다 대학교 짓기', how: '[교육|Education]을 연구하고, 도서관이 있는 도시에서 대학교를 골라요.', why: '대학교부터 과학이 크게 늘어요.', done: g => B(g, 'BUILDING_UNIVERSITY') >= some(3, g), want: ['UNIVERSITY', 'LIBRARY', 'CAMPUS', 'COMMERCIAL_HUB', 'MARKET'], tech: 'EDUCATION' },
    { id: 'make', by: 180, t: '생산력 좋은 도시에 산업구역과 공장 짓기', how: '[도제제도|Apprenticeship]로 산업구역을, [산업화|Industrialization]로 공장을 지어요. 작업장이 먼저예요.', why: '우주 계획은 과학이 아니라 생산력으로 만들어요. 미리 키워야 마지막이 안 늦어요.', done: g => B(g, 'BUILDING_FACTORY') >= 1, want: ['FACTORY', 'WORKSHOP', 'INDUSTRIAL_ZONE', 'UNIVERSITY', 'LIBRARY'], tech: 'INDUSTRIALIZATION' },
    { id: 'lab', by: 215, t: '캠퍼스마다 연구소 짓기', how: '[화학|Chemistry]을 연구하고, 대학교가 있는 도시에서 연구소를 골라요.', why: '남은 기술이 비싸서, 연구소가 있어야 제때 끝나요.', done: g => B(g, 'BUILDING_RESEARCH_LAB') >= some(3, g), want: ['RESEARCH_LAB', 'UNIVERSITY', 'FACTORY', 'BANK'], tech: 'CHEMISTRY' },
    { id: 'port', by: 235, t: '우주 공항 짓기', how: '[로켓공학|Rocketry]을 연구하고, 생산력이 제일 좋은 도시에서 우주 공항을 골라요. 언덕에는 못 지어요.', why: '우주 계획은 전부 우주 공항이 있는 도시에서만 만들어요.', done: g => B(g, 'DISTRICT_SPACEPORT') >= 1, want: ['SPACEPORT', 'RESEARCH_LAB', 'FACTORY'], tech: 'ROCKETRY', best: true },
    { id: 'sat', by: 245, t: '인공위성 쏘기', how: '우주 공항이 있는 도시에서 [인공위성 발사|Launch Earth Satellite]를 골라요.', why: '우주로 가는 첫 단계예요. 끝나면 지도 전체가 보여요.', done: g => DONE(g, 'LAUNCH_EARTH_SATELLITE') > 0, want: ['LAUNCH_EARTH_SATELLITE'], tech: 'SATELLITES' },
    { id: 'moon', by: 260, t: '달에 가기', how: '[인공위성|Satellites] 기술을 연구하고, 우주 공항 도시에서 [달 상륙 개시|Launch Moon Landing]를 골라요.', why: '두 번째 단계예요. 끝나면 문화도 한 번에 많이 들어와요.', done: g => DONE(g, 'LAUNCH_MOON_LANDING') > 0, want: ['LAUNCH_MOON_LANDING', 'SPACEPORT'], tech: 'SATELLITES' },
    { id: 'mars', ed: ['gs'], by: 285, t: '화성에 가기', how: '[나노기술|Nanotechnology]을 연구하고, 우주 공항 도시에서 [화성 정착|Launch Mars Colony]을 골라요.', why: '세 번째 단계예요. 이걸 끝내야 마지막 탐사선을 쏠 수 있어요.', done: g => DONE(g, 'LAUNCH_MARS_BASE') > 0, want: ['LAUNCH_MARS_BASE'], tech: 'NANOTECHNOLOGY' },
    { id: 'mars3', ed: ['base', 'rf'], by: 300, t: '화성 모듈 3개 쏘기', how: '[핵융합|Nuclear Fusion], [로봇공학|Robotics], [나노기술|Nanotechnology]이 하나씩 모듈을 열어요. 우주 공항이 둘이면 동시에 만들 수 있어요.', why: '세 개가 다 끝나는 순간 이겨요!', done: g => ['REACTOR', 'HABITATION', 'HYDROPONICS'].every(k => DONE(g, 'LAUNCH_MARS_' + k) > 0), want: ['LAUNCH_MARS_REACTOR', 'LAUNCH_MARS_HABITATION', 'LAUNCH_MARS_HYDROPONICS', 'SPACEPORT'], tech: ['NANOTECHNOLOGY', 'ROBOTICS', 'NUCLEAR_FUSION'] },
    { id: 'exo', ed: ['gs'], by: 310, t: '외행성 탐사선 쏘기', how: '[스마트 소재|Smart Materials]를 연구하고, 우주 공항 도시에서 [외행성 탐사|Launch Exoplanet Expedition]를 골라요. 이 기술은 순서가 판마다 달라서 안 보일 수 있어요. 미래 시대 기술을 하나씩 연구하면 나와요.', why: '탐사선이 50광년을 가면 이겨요. 한 턴에 1광년씩 가요.', done: g => DONE(g, 'LAUNCH_EXOPLANET_EXPEDITION') > 0, want: ['LAUNCH_EXOPLANET_EXPEDITION', 'SPACEPORT'], tech: 'SMART_MATERIALS' },
    { id: 'laser', ed: ['gs'], by: 340, t: '레이저 기지로 탐사선 빠르게 하기', how: '[외계 임무|Offworld Mission]를 연구하고, 우주 공항 도시마다 [지상 레이저 기지|Build Terrestrial Laser Station]나 [라그랑주 레이저 기지|Launch Lagrange Laser Station]를 되풀이해서 만들어요. 지상 기지는 그 도시에 전력이 있어야 해요.', why: '기지 하나마다 한 턴에 1광년씩 더 가요. 지면 안 되니 우주 공항도 지켜요.', done: g => g.win?.light >= 50, want: ['ORBITAL_LASER', 'TERRESTRIAL_LASER'], again: true, tech: 'OFFWORLD_MISSION' },
  ],
  cul: [
    { id: 'city', by: 90, t: '도시를 4개까지 늘리기', how: '개척자를 뽑아 4~6칸 떨어진 자리에 펴요. 풍경이 좋은 바닷가나 산 옆이면 나중에 더 좋아요.', why: '극장가와 박물관을 놓을 곳이 많아져요.', done: g => g.cities >= 4, want: ['MONUMENT'], civic: 'DRAMA_POETRY' },
    { id: 'theater', by: 110, t: '극장가를 3개 짓기', how: '[드라마와 시|Drama and Poetry]를 끝내고 극장가를 지어요. 불가사의 옆이면 문화가 더 나와요.', why: '위대한 작가와 예술가가 여기서 와요.', done: g => B(g, 'DISTRICT_THEATER') >= some(3, g), want: ['THEATER', 'MONUMENT', 'CAMPUS'], civic: 'DRAMA_POETRY' },
    { id: 'amph', by: 125, t: '극장가마다 원형 극장 짓기', how: '극장가가 있는 도시에서 원형 극장을 골라요.', why: '위대한 작가의 글을 넣을 자리가 생겨요. 걸작이 있어야 관광이 나와요.', done: g => B(g, 'BUILDING_AMPHITHEATER') >= some(3, g), want: ['AMPHITHEATER', 'THEATER', 'COMMERCIAL_HUB'], civic: 'HUMANISM' },
    { id: 'wonder', by: 170, t: '불가사의 2개 짓기', how: '생산력이 제일 좋은 도시에서, 지을 수 있는 불가사의 중 턴 수가 짧은 것을 골라요.', why: '불가사의는 오래될수록 관광을 많이 줘요.', want: ['AMPHITHEATER', 'THEATER'] },
    { id: 'museum', by: 180, t: '박물관 2개 짓기', how: '[인본주의|Humanism]를 끝내고 지어요. 위대한 예술가가 있으면 미술관, 아니면 고고학 박물관이에요.', why: '둘 다 걸작을 세 개씩 넣을 수 있어요.', done: g => B(g, 'BUILDING_MUSEUM_ART') + B(g, 'BUILDING_MUSEUM_ARTIFACT') >= some(2, g), want: ['MUSEUM_ARTIFACT', 'MUSEUM_ART', 'AMPHITHEATER', 'THEATER'], civic: 'HUMANISM' },
    { id: 'dig', by: 205, t: '고고학자로 유물 모으기', how: '[자연사|Natural History]를 끝내고, 고고학 박물관 도시에서 고고학자를 뽑아요. 지도에 뜬 사적지로 보내요.', why: '유물도 관광을 줘요. 다른 나라 땅은 국경 개방이 있어야 들어가요.', want: ['MUSEUM_ARTIFACT', 'COMMERCIAL_HUB', 'MARKET'], civic: 'NATURAL_HISTORY' },
    { id: 'open', by: 210, t: '모든 문명과 국경 개방하고 교역로 잇기', how: '지도자 얼굴을 누르고 거래에서 국경 개방을 서로 주고받아요. 교역로는 나라마다 하나씩 보내요.', why: '둘 다 그 나라에 주는 관광을 늘려 줘요.', want: ['COMMERCIAL_HUB', 'MARKET', 'BANK'] },
    { id: 'beach', by: 235, t: '바닷가에 해변 리조트 짓기', how: '[라디오|Radio]를 연구하고, 풍경이 좋은 바닷가 평지에 건설자로 [해변 리조트|Seaside Resort]를 지어요.', why: '땅만 있으면 계속 늘릴 수 있는 관광이에요.', want: ['BROADCAST_CENTER', 'MUSEUM_ARTIFACT'], tech: 'RADIO' },
    { id: 'park', by: 250, t: '국립공원 만들기', how: '[보존|Conservation]을 끝내고 신앙으로 박물학자(Naturalist)를 사요. 풍경이 좋은 네 칸이 마름모로 모인 내 땅에서 써요.', why: '관광이 한 번에 크게 늘어요. 그래서 산 옆 땅은 개발하지 말고 남겨 둬요.', want: ['BROADCAST_CENTER', 'HOLY_SITE'], civic: 'CONSERVATION' },
    { id: 'rock', ed: ['gs'], by: 280, t: '록 밴드 보내기', how: '[냉전 시대|Cold War]를 끝내고 신앙으로 록 밴드(Rock Band)를 사요. 국내 관광객이 제일 많은 나라의 극장가나 불가사의로 보내요.', why: '마지막에 모자란 만큼을 채우는 제일 빠른 방법이에요.', want: ['BROADCAST_CENTER'], civic: 'COLD_WAR' },
    { id: 'win', by: 310, t: '해외 관광객을 필요한 만큼 모으기', how: '오른쪽 위 [세계 순위|World Rankings]의 문화 탭에서 몇 명 남았는지 봐요. 남는 신앙과 골드를 전부 관광에 써요.', why: '제일 많은 나라의 국내 관광객보다 한 명이라도 많아지면 이겨요.', done: g => g.win?.tourNeed > 1 && g.win.tour >= g.win.tourNeed, want: ['BROADCAST_CENTER'] },
  ],
  dom: [
    { id: 'army', by: 50, t: '첫 군대 모으기', how: '궁수 3기와 전사나 검사 2기를 모아요. 제일 가까운 이웃 쪽에 세워 둬요.', why: '성벽이 없을 때 치는 게 제일 쉬워요.', done: g => B(g, 'UNIT_ARCHER') + B(g, 'UNIT_SLINGER') >= 3, want: ['MONUMENT', 'ENCAMPMENT'], tech: 'IRON_WORKING' },
    { id: 'first', by: 90, t: '제일 가까운 문명의 수도 차지하기', how: '궁수로 도시 체력을 깎고, 근접 유닛으로 들어가요. 성벽이 있으면 [공학|Engineering]의 캐터펄트(Catapult)를 데려가요.', why: '첫 수도가 생기면 도시가 늘어서 그다음이 쉬워져요.', done: g => g.win?.caps >= 1, want: ['ENCAMPMENT', 'BARRACKS', 'CAMPUS'], tech: 'ENGINEERING' },
    { id: 'base', by: 120, t: '캠퍼스와 상업 중심지로 군대 받쳐 주기', how: '뒤쪽 도시에 캠퍼스와 상업 중심지를 지어요.', why: '기술이 앞서야 싸움이 쉽고, 골드가 있어야 유닛을 올려요.', done: g => B(g, 'DISTRICT_CAMPUS') >= 2 && B(g, 'DISTRICT_COMMERCIAL_HUB') >= 1, want: ['CAMPUS', 'COMMERCIAL_HUB', 'LIBRARY', 'MARKET'], tech: 'MACHINERY' },
    { id: 'second', by: 160, t: '두 번째 수도 차지하기', how: '석궁병(Crossbowman)과 캐터펄트를 앞세워요. 한 번에 한 나라하고만 싸워요.', why: '여러 나라와 동시에 싸우면 막을 곳이 너무 많아져요.', done: g => g.win?.caps >= 2, want: ['BARRACKS', 'ENCAMPMENT', 'UNIVERSITY', 'LIBRARY'], tech: 'MACHINERY' },
    { id: 'gun', by: 200, t: '대포로 성벽 부수기', how: '[주조|Metal Casting]의 사석포(Bombard)와 [화약|Gunpowder]의 머스킷병(Musketman)으로 바꿔요. 골드로 올리면 빨라요.', why: '중세가 지나면 성벽이 두꺼워서 옛날 유닛으로는 안 깎여요.', done: g => g.win?.caps >= 3, want: ['UNIVERSITY', 'INDUSTRIAL_ZONE', 'WORKSHOP', 'BANK'], tech: 'METAL_CASTING' },
    { id: 'hold', by: 220, t: '차지한 도시 지키기', how: '차지한 도시마다 유닛을 하나 세우고, 제일 흔들리는 곳에 총독을 보내요.', why: '확장팩에서는 충성도가 떨어지면 도시가 떠나 버려요.', want: ['MONUMENT', 'FACTORY', 'WORKSHOP'] },
    { id: 'air', by: 260, t: '야포와 폭격기 준비하기', how: '[강철|Steel]의 야포(Artillery), [고급 비행|Advanced Flight]의 폭격기(Bomber)를 만들어요.', why: '폭격기는 성벽을 멀리서 부숴요. 도시에 들어가는 건 근접 유닛만 할 수 있어요.', want: ['FACTORY', 'RESEARCH_LAB', 'UNIVERSITY'], tech: ['STEEL', 'ADVANCED_FLIGHT'] },
    { id: 'win', by: 320, t: '남은 수도 전부 차지하기', how: '오른쪽 위 [세계 순위|World Rankings]의 지배 탭에서 남은 수도를 봐요. 다른 도시는 지나쳐도 돼요.', why: '모든 문명의 첫 수도를 가지면 이겨요.', want: ['FACTORY'] },
  ],
  rel: [
    { id: 'holy', by: 40, t: '성지를 빨리 짓기', how: '[점성술|Astrology]을 연구하고 수도에 성지를 지어요. 산이나 숲 옆이 좋아요.', why: '종교는 만들 수 있는 수가 정해져 있어요. 늦으면 못 만들어요.', done: g => B(g, 'DISTRICT_HOLY_SITE') >= 1, want: ['HOLY_SITE', 'MONUMENT'], tech: 'ASTROLOGY' },
    { id: 'found', by: 75, t: '종교 만들기', how: '성소를 짓고, 위대한 선지자가 오면 성지로 보내 종교를 만들어요. 성지 도시에서 [성지 기도|Holy Site Prayers]를 돌리면 빨라요.', why: '내 종교가 있어야 이 승리를 할 수 있어요.', done: g => g.win?.faith, want: ['SHRINE', 'HOLY_SITE'], civic: 'THEOLOGY' },
    { id: 'temple', by: 110, t: '성지 3개와 사원 짓기', how: '[신학|Theology]을 끝내고 성지마다 사원을 지어요.', why: '선교사와 사도는 신앙으로 사요. 신앙이 곧 군대예요.', done: g => B(g, 'DISTRICT_HOLY_SITE') >= some(3, g) && B(g, 'BUILDING_TEMPLE') >= 1, want: ['TEMPLE', 'SHRINE', 'HOLY_SITE', 'CAMPUS'], civic: 'THEOLOGY' },
    { id: 'home', by: 125, t: '우리 도시부터 내 종교로 바꾸기', how: '선교사(Missionary)를 사서 아직 안 믿는 우리 도시 옆에서 퍼뜨려요.', why: '안방이 비면 나중에 뒤를 잡혀요.', done: g => g.win?.faith && g.cities > 0 && g.win.follow >= g.cities, want: ['TEMPLE', 'SHRINE', 'HOLY_SITE'] },
    { id: 'near', by: 170, t: '제일 가까운 문명부터 바꾸기', how: '선교사 2명과 사도(Apostle) 1명을 같이 보내요. 큰 도시부터 바꾸면 둘레 도시도 따라와요.', why: '한 나라씩 끝내야 되돌아가지 않아요.', done: g => g.win?.faith && g.win.follow >= g.cities + 4, want: ['TEMPLE', 'HOLY_SITE', 'COMMERCIAL_HUB'] },
    { id: 'group', by: 220, t: '사도를 3~4명씩 모아 보내기', how: '다른 종교의 사도를 만나면 둘이 하나를 공격해요. 다치면 성지 옆으로 돌아와 쉬어요.', why: '종교 싸움에서 이기면 둘레 도시까지 내 종교가 세져요.', want: ['TEMPLE', 'HOLY_SITE'] },
    { id: 'win', by: 290, t: '모든 문명에서 도시 절반 넘기기', how: '오른쪽 위 [세계 순위|World Rankings]의 종교 탭에서 덜 바뀐 나라를 봐요. 우리 땅에는 이단심문관(Inquisitor)을 남겨 둬요.', why: '마지막 한 나라까지 절반을 넘기는 순간 이겨요.', want: ['TEMPLE', 'HOLY_SITE'] },
  ],
  dip: [
    { id: 'meet', by: 70, t: '도시국가 친구 만들기', how: '만난 도시국가에 사절을 모아서 줘요. 3명 이상이고 제일 많으면 종주국이 돼요.', why: '종주국이면 세계 의회에서 표로 쓰는 외교적 환심이 매 턴 들어와요.', want: ['MONUMENT', 'CAMPUS', 'COMMERCIAL_HUB'], civic: 'POLITICAL_PHILOSOPHY' },
    { id: 'rich', by: 120, t: '상업 중심지와 캠퍼스로 나라 키우기', how: '도시마다 상업 중심지나 캠퍼스를 하나씩 지어요.', why: '원조 경쟁은 골드와 생산력이 많은 나라가 이겨요.', done: g => B(g, 'DISTRICT_COMMERCIAL_HUB') >= some(2, g) && B(g, 'DISTRICT_CAMPUS') >= some(2, g), want: ['COMMERCIAL_HUB', 'CAMPUS', 'MARKET', 'LIBRARY'], tech: 'CURRENCY' },
    { id: 'vote', by: 170, t: '세계 의회에서 이길 쪽에 투표하기', how: '의회가 열리면, 다른 나라도 고를 것 같은 쪽에 표를 던져요.', why: '내가 고른 대로 통과되면 외교 승점을 받아요.', done: g => g.win?.dip >= 3, want: ['BANK', 'MARKET', 'UNIVERSITY', 'LIBRARY'] },
    { id: 'potala', by: 190, t: '승점을 주는 불가사의 노리기', how: '[천문학|Astronomy]의 포탈라 궁(Potala Palace)은 산 옆 언덕에 지어요. 내 종교가 있으면 마하보디 사원(Mahabodhi Temple)도 돼요.', why: '포탈라 궁은 승점 1점, 마하보디 사원은 2점을 줘요.', done: g => B(g, 'BUILDING_POTALA_PALACE') + B(g, 'BUILDING_MAHABODHI_TEMPLE') >= 1, want: ['MAHABODHI_TEMPLE', 'POTALA_PALACE', 'BANK', 'UNIVERSITY'], tech: 'ASTRONOMY' },
    { id: 'aid', by: 230, t: '원조 요청과 경쟁에서 1등 하기', how: '재난을 당한 나라를 돕는 경쟁이 뜨면 골드를 보내거나 도시에서 원조 계획을 돌려요.', why: '1등에게 외교 승점을 줘요.', done: g => g.win?.dip >= 10, want: ['FACTORY', 'WORKSHOP', 'INDUSTRIAL_ZONE', 'BANK'] },
    { id: 'liberty', by: 250, t: '자유의 여신상 짓기', how: '[토목 공학|Civil Engineering]을 끝내고, 바닷가 도시에서 자유의 여신상(Statue of Liberty)을 골라요.', why: '외교 승점을 줘요.', done: g => B(g, 'BUILDING_STATUE_LIBERTY') >= 1, want: ['STATUE_LIBERTY', 'FACTORY'], civic: 'CIVIL_ENGINEERING' },
    { id: 'late', by: 300, t: '승점을 주는 미래 기술과 제도 끝내기', how: '[해상 도시|Seasteads] 기술과 [지구 온난화 완화|Global Warming Mitigation] 사회 제도를 골라요. 순서가 판마다 달라서, 미래 시대 것을 하나씩 하면 나와요.', why: '하나마다 외교 승점 1점이에요.', want: ['RESEARCH_LAB', 'BROADCAST_CENTER'], tech: 'SEASTEADS', civic: 'GLOBAL_WARMING_MITIGATION' },
    { id: 'win', by: 330, t: '외교 승점 20점 모으기', how: '환심을 아껴 뒀다가, 의회에서 승점 안건이 나오면 나에게 표를 몰아요.', why: '20점을 먼저 모으면 이겨요. 17점쯤부터는 모두가 나를 깎으려고 투표해요.', done: g => g.win?.dip >= 20, want: ['RESEARCH_LAB'] },
  ],
};

// 게임에서 온 이름을 화면 글로. 한글 이름은 게임 한글판에서 확인했고, 한글 이름이 없는 것만 직접 옮겼어요.
const TECHS = {
  POTTERY: '도예', ANIMAL_HUSBANDRY: '목축업', MINING: '채광', SAILING: '항해', ASTROLOGY: '점성술', IRRIGATION: '관개', ARCHERY: '궁술', WRITING: '문자', MASONRY: '석조기술', BRONZE_WORKING: '청동 기술', THE_WHEEL: '바퀴', CELESTIAL_NAVIGATION: '천문 항법', CURRENCY: '화폐', HORSEBACK_RIDING: '기마술', IRON_WORKING: '철제 기술', SHIPBUILDING: '조선', MATHEMATICS: '수학', CONSTRUCTION: '건축', ENGINEERING: '공학', MILITARY_TACTICS: '군사 전술', APPRENTICESHIP: '도제제도', MACHINERY: '기계', EDUCATION: '교육', STIRRUPS: '등자', MILITARY_ENGINEERING: '군사 공학', CASTLES: '성', CARTOGRAPHY: '지도 제작', MASS_PRODUCTION: '대량 생산', BANKING: '은행업', GUNPOWDER: '화약', PRINTING: '인쇄술', SQUARE_RIGGING: '가로돛', ASTRONOMY: '천문학', METAL_CASTING: '주조', SIEGE_TACTICS: '공성 전략', INDUSTRIALIZATION: '산업화', SCIENTIFIC_THEORY: '과학이론', BALLISTICS: '탄도학', MILITARY_SCIENCE: '군사 과학', STEAM_POWER: '증기력', SANITATION: '위생', ECONOMICS: '경제학', RIFLING: '강선', FLIGHT: '비행', REPLACEABLE_PARTS: '교환부품', STEEL: '강철', ELECTRICITY: '전기', RADIO: '라디오', CHEMISTRY: '화학', COMBUSTION: '내연 기관', ADVANCED_FLIGHT: '고급 비행', ROCKETRY: '로켓공학', ADVANCED_BALLISTICS: '고급 탄도학', COMBINED_ARMS: '통합 작전군', PLASTICS: '플라스틱', COMPUTERS: '컴퓨터', NUCLEAR_FISSION: '핵분열', SYNTHETIC_MATERIALS: '합성 자재', TELECOMMUNICATIONS: '전기 통신', SATELLITES: '인공위성', GUIDANCE_SYSTEMS: '유도 장치', LASERS: '레이저', COMPOSITES: '합성물', STEALTH_TECHNOLOGY: '스텔스 기술', ROBOTICS: '로봇공학', NANOTECHNOLOGY: '나노기술', NUCLEAR_FUSION: '핵융합',
  BUTTRESS: '버팀벽', REFINING: '정제', SEASTEADS: '해상 도시', SMART_MATERIALS: '스마트 소재', OFFWORLD_MISSION: '외계 임무',
};
const CIVICS = {
  CODE_OF_LAWS: '법전', CRAFTSMANSHIP: '장인 정신', FOREIGN_TRADE: '외국 무역', MILITARY_TRADITION: '군사 전통', STATE_WORKFORCE: '국가 노동력', EARLY_EMPIRE: '초기 제국', MYSTICISM: '신비주의', GAMES_RECREATION: '오락과 여가', POLITICAL_PHILOSOPHY: '정치 철학', DRAMA_POETRY: '드라마와 시', MILITARY_TRAINING: '군사 훈련', DEFENSIVE_TACTICS: '방어술', RECORDED_HISTORY: '역사 기록', THEOLOGY: '신학', NAVAL_TRADITION: '해군 전통', FEUDALISM: '봉건제', CIVIL_SERVICE: '공공 행정', MERCENARIES: '용병', MEDIEVAL_FAIRES: '중세 시장', GUILDS: '길드', DIVINE_RIGHT: '신권', EXPLORATION: '탐험', HUMANISM: '인본주의', DIPLOMATIC_SERVICE: '외교부', REFORMED_CHURCH: '개혁 교회', MERCANTILISM: '중상주의', THE_ENLIGHTENMENT: '계몽주의', COLONIALISM: '식민주의', CIVIL_ENGINEERING: '토목 공학', NATIONALISM: '민족주의', OPERA_BALLET: '오페라와 발레', NATURAL_HISTORY: '자연사', SCORCHED_EARTH: '초토화 작전', URBANIZATION: '도시화', CONSERVATION: '보존', CAPITALISM: '자본주의', NUCLEAR_PROGRAM: '핵 프로그램', MASS_MEDIA: '대중 매체', MOBILIZATION: '동원령', IDEOLOGY: '이데올로기', SUFFRAGE: '선거제도', TOTALITARIANISM: '전체주의', CLASS_STRUGGLE: '계급 투쟁', COLD_WAR: '냉전 시대', PROFESSIONAL_SPORTS: '프로 스포츠', CULTURAL_HERITAGE: '문화 유산', RAPID_DEPLOYMENT: '신속한 배치', SPACE_RACE: '우주 경쟁', GLOBALIZATION: '세계화', SOCIAL_MEDIA: '소셜 미디어',
  ENVIRONMENTALISM: '환경주의', GLOBAL_WARMING_MITIGATION: '지구 온난화 완화',
};
const title = k => k.toLowerCase().split('_').map(w => ['of', 'and'].includes(w) ? w : w[0].toUpperCase() + w.slice(1)).join(' ');
const pair = (list, k) => list[k] ? `[${list[k]}|${title(k)}]` : title(k); // 모르는 것은 영어 이름 그대로
const THINGS = {
  MONUMENT: '기념비', GRANARY: '곡창', WALLS: '성벽', LIBRARY: '도서관', UNIVERSITY: '[대학교|University]', RESEARCH_LAB: '[연구소|Research Lab]', AMPHITHEATER: '[원형 극장|Amphitheater]', MUSEUM_ART: '[미술관|Art Museum]', MUSEUM_ARTIFACT: '[고고학 박물관|Archaeological Museum]', BROADCAST_CENTER: '[방송 센터|Broadcast Center]', SHRINE: '[성소|Shrine]', TEMPLE: '[사원|Temple]', BARRACKS: '[병영|Barracks]', STABLE: '[마구간|Stable]', MARKET: '시장', BANK: '[은행|Bank]', LIGHTHOUSE: '[등대|Lighthouse]', WORKSHOP: '[작업장|Workshop]', FACTORY: '[공장|Factory]', MAHABODHI_TEMPLE: '[마하보디 사원|Mahabodhi Temple]', POTALA_PALACE: '[포탈라 궁|Potala Palace]', STATUE_LIBERTY: '[자유의 여신상|Statue of Liberty]',
  CAMPUS: '캠퍼스', THEATER: '극장가', HOLY_SITE: '성지', ENCAMPMENT: '주둔지', COMMERCIAL_HUB: '상업 중심지', HARBOR: '항만', INDUSTRIAL_ZONE: '산업구역', AQUEDUCT: '송수로', SPACEPORT: '[우주 공항|Spaceport]',
  LAUNCH_EARTH_SATELLITE: '[인공위성 발사|Launch Earth Satellite]', LAUNCH_MOON_LANDING: '[달 상륙 개시|Launch Moon Landing]', LAUNCH_MARS_BASE: '[화성 정착|Launch Mars Colony]', LAUNCH_MARS_REACTOR: '[화성 원자로 모듈 발사|Launch Mars Reactor]', LAUNCH_MARS_HABITATION: '[화성 주거 모듈 발사|Launch Mars Habitation]', LAUNCH_MARS_HYDROPONICS: '[화성 수경 재배 모듈 발사|Launch Mars Hydroponics]', LAUNCH_EXOPLANET_EXPEDITION: '[외행성 탐사|Launch Exoplanet Expedition]', ORBITAL_LASER: '[라그랑주 레이저 기지|Launch Lagrange Laser Station]', TERRESTRIAL_LASER: '[지상 레이저 기지|Build Terrestrial Laser Station]',
};

// 지금 어느 단계인지. checked: 직접 체크한 것 (road-<승리>-<단계>)
function roadOf(goal, g, ed, checked = {}) {
  const list = (ROAD[goal] || []).filter(x => !x.ed || x.ed.includes(ed)).map(x => ({ ...x, key: `road-${goal}-${x.id}`, auto: !!(g && x.done?.(g)) })).map(x => ({ ...x, ok: x.auto || !!checked[x.key] }));
  // 뒤 단계가 게임에서 확인됐으면, 직접 체크하는 앞 단계는 지나온 걸로 봐요
  const far = list.findLastIndex(x => x.auto);
  list.forEach((x, i) => { if (!x.ok && !x.done && i < far) x.ok = true; });
  return { goal, list, now: list.find(x => !x.ok) || null, count: list.filter(x => x.ok).length };
}
// 그 도시가 지금 만들 것. 게임이 만들 수 있다고 한 것 중에서만 골라요
function cityPick(city, road, g) {
  if (!city?.can) return ''; const left = (road?.list || []).filter(x => !x.ok), want = a => a.flatMap(x => x.want || []);
  const last = want(left).filter(k => /^LAUNCH|LASER$|^SPACEPORT$/.test(k)); // 승리를 끝내는 계획은 앞 단계가 덜 됐어도 먼저예요
  const making = (g.making || []).map(m => m.item.replace(/^(DISTRICT|BUILDING|PROJECT|UNIT)_/, ''));
  const big = Math.max(...(g.towns || []).map(c => c.pop), 0);
  const once = ['SPACEPORT', 'MAHABODHI_TEMPLE', 'POTALA_PALACE', 'STATUE_LIBERTY']; // 여러 도시에서 같이 만들지 않아요
  const fits = k => k in city.can && !((once.includes(k) || /^LAUNCH/.test(k)) && making.includes(k)) && !(k === 'SPACEPORT' && city.pop < big);
  return [...last, ...want(left.slice(0, 2)), 'MONUMENT', 'GRANARY', 'COMMERCIAL_HUB', 'MARKET', 'CAMPUS', 'LIBRARY', 'INDUSTRIAL_ZONE', 'WORKSHOP'].find(fits) || '';
}
// 그 단계로 가려면 지금 고를 연구나 사회 제도. 게임의 나무 그림이 알려 준 길이에요
function wayTo(road, g, kind) {
  const ways = g.ways?.[kind] || {}, want = x => [].concat((kind === 'T' ? x.tech : x.civic) || []);
  for (const x of road?.list || []) if (!x.ok) for (const goal of want(x)) if (ways[goal]) return { goal, next: ways[goal] };
  return null;
}
