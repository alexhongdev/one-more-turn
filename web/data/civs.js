// ─────────────────────────────────────────────
// 문명마다 다른 내용
// CIV_NAMES: 게임 속 이름표 → [한글, 영어]
// CIVS: 전용 설명이 있는 문명. 여기 없는 문명은 어느 문명에나 맞는 기본 안내가 나와요.
//   perks 좋은 점 / vic 승리마다 [기본 점수, 이유]
// 다른 파일의 글에서 { ROME: '로마일 때', _: '나머지' } 처럼 쓰면 문명에 따라 글이 바뀌어요.
// ─────────────────────────────────────────────
const CIV_NAMES = {
  ROME: ['로마', 'Rome'], GRAN_COLOMBIA: ['그란 콜롬비아', 'Gran Colombia'], GEORGIA: ['조지아', 'Georgia'], GREECE: ['그리스', 'Greece'], NETHERLANDS: ['네덜란드', 'Netherlands'],
  NORWAY: ['노르웨이', 'Norway'], NUBIA: ['누비아', 'Nubia'], GERMANY: ['독일', 'Germany'], RUSSIA: ['러시아', 'Russia'], MACEDON: ['마케도니아', 'Macedon'], MAORI: ['마오리', 'Maori'], MAYA: ['마야', 'Maya'],
  MAPUCHE: ['마푸체', 'Mapuche'], MALI: ['말리', 'Mali'], MONGOLIA: ['몽골', 'Mongolia'], AMERICA: ['미국', 'America'], BABYLON_STK: ['바빌론', 'Babylon'], VIETNAM: ['베트남', 'Vietnam'], BRAZIL: ['브라질', 'Brazil'],
  BYZANTIUM: ['비잔티움', 'Byzantium'], SUMERIA: ['수메르', 'Sumeria'], SWEDEN: ['스웨덴', 'Sweden'], SCOTLAND: ['스코틀랜드', 'Scotland'], SCYTHIA: ['스키타이', 'Scythia'], SPAIN: ['스페인', 'Spain'],
  ARABIA: ['아라비아', 'Arabia'], AZTEC: ['아즈텍', 'Aztec'], ETHIOPIA: ['에티오피아', 'Ethiopia'], ENGLAND: ['영국', 'England'], OTTOMAN: ['오스만', 'Ottomans'], AUSTRALIA: ['호주', 'Australia'], HUNGARY: ['헝가리', 'Hungary'],
  EGYPT: ['이집트', 'Egypt'], INDIA: ['인도', 'India'], INDONESIA: ['인도네시아', 'Indonesia'], JAPAN: ['일본', 'Japan'], INCA: ['잉카', 'Inca'], ZULU: ['줄루', 'Zulu'], CHINA: ['중국', 'China'], CANADA: ['캐나다', 'Canada'],
  KONGO: ['콩고', 'Kongo'], CREE: ['크리', 'Cree'], KHMER: ['크메르', 'Khmer'], PHOENICIA: ['페니키아', 'Phoenicia'], PERSIA: ['페르시아', 'Persia'], PORTUGAL: ['포르투갈', 'Portugal'], POLAND: ['폴란드', 'Poland'],
  FRANCE: ['프랑스', 'France'], GAUL: ['갈리아', 'Gaul'], KOREA: ['한국', 'Korea'],
};

const CIVS = {
  ROME: {
    perks: [
      ['공짜 기념비', '도시를 펼 때마다 기념비가 그냥 생겨요. 직접 짓지 마세요.'],
      ['공짜 길과 교역소', '수도의 교역로 범위 안에 편 도시는 수도와 길로 이어진 채 시작해요.'],
      ['군단', '검사 대신 나오는 더 강한 유닛이에요. 초반 전쟁의 주인공이에요.'],
      ['목욕탕', '송수로 대신 짓는 더 싸고 좋은 특수지구예요. 주거공간과 쾌적도를 같이 올려 줘요.'],
    ],
    vic: {
      sci: [2, '도시가 많고 커지는 로마와 잘 맞아요. 길이 정해져 있어 초보가 따라가기도 쉬워요.'],
      cul: [1.5, '공짜 기념비 덕분에 초반 문화가 앞서요. 다만 후반 관광 관리는 조금 복잡해요.'],
      dom: [2, '군단이 나오는 시기에 아주 강해요. 대신 유닛을 일일이 움직여야 해서 손이 많이 가요.'],
      rel: [-1, '로마는 종교 보너스가 없어요. 종교를 만들 수 있는 수도 정해져 있어서 늦으면 아예 못 해요.'],
      dip: [0, '로마 전용 보너스는 없어요. 도시국가와 사이가 좋으면 할 만해요.'],
    },
  },
  GRAN_COLOMBIA: {
    perks: [
      ['모든 유닛이 한 칸 더 움직여요', '개척자와 건설자도 그래요. 좋은 자리를 찾아 옮기는 부담이 적어요.'],
      ['승급해도 턴이 안 끝나요', '유닛이 승급(Promotion)한 턴에도 이어서 움직이거나 싸울 수 있어요.'],
      ['코만단테 헤네랄', '새 시대에 들어갈 때마다 특별한 장군(Comandante General)을 하나 받아요. 군대 옆에 붙여 두면 군대가 더 세지고 빨라져요.'],
      ['야네로', '기병(Cavalry) 대신 나오는 유닛(Llanero)이에요. 서로 붙어 있으면 더 세져요.'],
      ['아시엔다', '골드와 생산력, 주거공간을 주는 전용 시설(Hacienda)이에요. 재배지 옆에 모아 지어요.'],
    ],
    vic: {
      sci: [1.5, '길이 정해져 있어서 초보가 따라가기 쉬워요.'],
      cul: [1, '전쟁 없이 이길 수 있어요. 다만 후반 관광 관리는 조금 복잡해요.'],
      dom: [3, '모든 유닛이 더 빨리 움직이고, 새 시대마다 장군을 받아요. 전쟁에 강한 문명이에요.'],
      rel: [-.5, '종교 유닛도 더 빨리 움직이지만, 종교 전용 보너스는 없어요.'],
      dip: [0, '외교 전용 보너스는 없어요. 도시국가와 사이가 좋으면 할 만해요.'],
    },
  },
};
// 전용 설명이 없는 문명이 쓰는 기본값
const BASE_VIC = {
  sci: [1.5, '길이 정해져 있어서 초보가 따라가기 쉬워요.'],
  cul: [1, '전쟁 없이 이길 수 있어요. 다만 후반 관광 관리는 조금 복잡해요.'],
  dom: [1, '유닛을 일일이 움직여야 해서 손이 많이 가요. 내 문명의 특별한 유닛이 나오는 시기를 노려요.'],
  rel: [-1, '종교를 만들 수 있는 수가 정해져 있어서 늦으면 아예 못 해요.'],
  dip: [0, '도시국가와 사이가 좋으면 할 만해요.'],
};
