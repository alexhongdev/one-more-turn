// 연결 점검: 게임에서 무엇을 읽었고 무엇을 못 읽었는지 저절로 봐요. 값이 게임 화면과 같은지까지는 몰라요.
// 한 줄은 [이름, 모드가 알려 주는 오류 이름들, 진짜 값을 봤는지, 아직 못 봤을 때의 말, 이 확장팩에서만].
// 오류 이름 하나는 그 아래 것까지 뜻해요 (needs 가 실패하면 needs.trade 도 못 읽은 거예요).
const CHECKS = {
  game: ['문명, 난이도, 속도', ['game.civ', 'game.leader', 'game.speed', 'game.diff', 'game.size', 'game.ne', 'game.rules', 'game.settler'], s => !!(s.civ && s.speed && s.diff && s.w), '판을 시작하면 봐요'],
  rules: ['켜 둔 승리와 마지막 턴', ['game.vic', 'game.last', 'game.first', 'game.era', 'game.calm'], s => !!s.vic, '판을 시작하면 봐요'],
  modes: ['게임 모드', ['game.modes'], s => s.modes.length > 0, '게임 모드를 켠 판에서 봐요'],
  mp: ['멀티플레이', ['game.mp'], s => s.mp, '멀티플레이를 하면 봐요'],
  land: ['내가 밝힌 땅', ['map', 'lens'], s => Object.keys(s.plots).length > 0, '판을 시작하면 봐요'],
  rec: ['게임이 추천하는 도시 자리', ['recommended'], s => s.rec.length > 0, '게임이 자리를 추천할 때 봐요'],
  units: ['내 유닛', ['units'], s => s.units.length > 0, '유닛이 있으면 봐요'],
  cities: ['내 도시', ['cities'], s => s.cities.length > 0, '첫 도시를 펴면 봐요'],
  others: ['다른 나라 도시', ['others'], s => s.others.length > 0, '다른 도시가 눈에 보이면 봐요'],
  gold: ['골드', ['money'], s => s.gold != null, '판을 시작하면 봐요'],
  yields: ['과학, 문화, 신앙', ['yields'], s => !!s.yields && s.yields.sci + s.yields.cul + s.yields.fai > 0, '첫 도시를 펴면 봐요'],
  study: ['연구와 사회 제도', ['techs', 'civics'], s => !!(s.tech || s.techs.length) && !!(s.civic || s.civics.length), '연구와 사회 제도를 고르면 봐요'],
  ways: ['다음 연구까지 가는 길', ['ways'], s => Object.keys(s.ways.T).length + Object.keys(s.ways.C).length > 0, '첫 도시를 펴면 봐요'],
  can: ['도시가 지을 수 있는 것', ['detail'], s => s.detail.some(c => Object.keys(c.can).length > 0), '도시를 펴면 봐요'],
  spots: ['특수지구 자리와 보너스', ['detail.spots'], s => s.spots.some(p => p.at.length > 0), '특수지구를 지을 수 있게 되면 봐요'],
  trade: ['빈 교역로', ['needs.trade'], s => s.needs.trade > 0, '안 쓴 교역로가 생기면 봐요'],
  envoy: ['보낼 사절', ['needs.envoy'], s => s.needs.envoy > 0, '보낼 사절이 생기면 봐요'],
  gov: ['총독', ['needs.gov'], s => !!s.needs.gov, '총독을 임명할 수 있으면 봐요', ['rf', 'gs']],
  god: ['종교관', ['needs.god'], s => !!s.needs.god, '종교관을 고를 수 있으면 봐요'],
  era: ['시대 점수', ['needs.era'], s => !!s.needs.era, '판을 시작하면 봐요', ['rf', 'gs']],
  foes: ['눈에 보이는 적', ['enemies'], s => s.foes.length > 0, '야만인이나 전쟁 중인 적이 보이면 봐요'],
  policy: ['정책 카드와 정부', ['policies'], s => !!s.policy?.slots.length, '첫 정부가 생기면 봐요'],
  win: ['문화, 지배, 종교 승리 진행', ['progress.done', 'progress.tour', 'progress.caps', 'progress.faith', 'progress.follow'], s => s.win.tourNeed > 0, '판을 시작하면 봐요'],
  late: ['우주 여행 거리와 외교 점수', ['progress.light', 'progress.dip'], s => s.win.light > 0 || s.win.dip > 0, '외교 점수를 얻거나 외계 행성 탐사를 보내면 봐요', ['gs']],
  over: ['이기고 진 것', [], s => !!s.over, '판이 끝나면 봐요'],
};
// 지금 연결된 판 하나를 봐요. ok 진짜 값을 봤어요 / bad 못 읽었어요 / wait 아직 그럴 일이 없었어요
function checkLink(s) {
  const out = {};
  for (const [id, [, parts, saw, , only]] of Object.entries(CHECKS)) {
    if (only && !only.includes(s.rules)) continue;
    const why = s.errors.filter(e => { const name = e.split(' ')[0]; return parts.some(p => name === p || name.startsWith(p + '.') || p.startsWith(name + '.')); })
      .filter(e => id !== 'can' || !e.startsWith('detail.spots')); // 자리만 못 읽은 건 자리 줄에서 말해요
    out[id] = why.length ? { how: 'bad', why: why.join(' / ') } : { how: saw(s) ? 'ok' : 'wait' };
  }
  return out;
}
// 여러 판에 걸쳐 모아요. 한 번 읽은 것은 계속 읽은 것으로 두고, 못 읽은 것은 제일 마지막 소식만 믿어요.
function keepCheck(old, s, version) {
  const now = checkLink(s), ok = { ...old?.ok }, bad = {};
  for (const [id, x] of Object.entries(now)) { if (x.how === 'ok') ok[id] ||= { turn: s.turn, version }; if (x.how === 'bad') bad[id] = { turn: s.turn, why: x.why }; }
  return { version, turn: s.turn, civ: s.civ, rules: s.rules, ok, bad };
}
