// ─────────────────────────────────────────────
// 판이 끝난 뒤 돌아보기: 턴마다 내 나라의 숫자를 적어 두었다가, 잘한 점과 다음에 고칠 점을 골라요.
// 내 기록만 써요. 다른 문명과 비교하지 않아요.
// story: { civ, from, r, rows: [[턴, 도시, 인구, 기술, 사회 제도, 과학, 문화, 골드, 개발한 땅]], first: { 처음 생긴 것: 턴 }, lost: { 놓친 것: 턴 수 }, end: { won, what } }
// ─────────────────────────────────────────────
const GOALS = [[30, 2], [60, 3], [100, 5], [150, 7]]; // 보통 속도에서 이 턴에 이만큼 도시가 있으면 좋아요 (stages.js 의 목표와 같아요)
const FIRSTS = { campus: g => g.built?.DISTRICT_CAMPUS, library: g => g.built?.BUILDING_LIBRARY, uni: g => g.built?.BUILDING_UNIVERSITY, city2: g => g.cities >= 2 };

// 한 번 소식이 올 때마다 불러요. 같은 판이면 이어 적고, 새 판이면 새로 시작해요
function follow(story, g, r, from = 1) {
  const last = story?.rows.at(-1)?.[0] ?? 0, fresh = g.turn - from <= 1 && last - from > 1;
  let s = story && !story.end && story.civ === g.civ && !fresh && Math.abs(g.turn - last) <= 10 ? story : { civ: g.civ, from, r, rows: [], first: {}, lost: {}, now: {} };
  if (g.turn < last && s === story) { s.rows = s.rows.filter(x => x[0] < g.turn); for (const k in s.first) if (s.first[k] > g.turn) delete s.first[k]; s.now = {}; } // 앞 턴을 다시 불러왔어요
  const row = [g.turn, g.cities, g.pop || 0, g.techs || 0, g.civics || 0, g.yields?.sci ?? null, g.yields?.cul ?? null, g.gold ?? null, g.improved || 0];
  if (s.rows.at(-1)?.[0] === g.turn) s.rows[s.rows.length - 1] = row;
  else { for (const k in s.now) if (s.now[k]) s.lost[k] = (s.lost[k] || 0) + 1; s.rows.push(row); } // 놓친 채로 턴을 넘긴 것만 세요
  s.now = { trade: g.cities > 1 && g.needs?.trade > 0, envoy: g.needs?.envoy > 0, sad: g.sad?.length > 0, full: g.full?.length > 0, rich: g.gold > 400 * r };
  const late = s.rows.length === 1 && g.turn - from > 3; // 판 중간부터 보기 시작하면, 이미 있던 건 언제 생겼는지 몰라요 (-1)
  for (const k in FIRSTS) if (!s.first[k] && FIRSTS[k](g)) s.first[k] = late ? -1 : g.turn;
  if (g.over) s.end = g.over;
  return s;
}

function recap(s) {
  const rows = s.rows, last = rows.at(-1), turns = last[0] - s.from + 1, r = s.r || 1, age = t => t - s.from + 1;
  const at = n => rows.findLast(x => age(x[0]) <= Math.round(n * r) && age(x[0]) > (n - 10) * r), good = [], fix = [], lost = k => s.lost[k] || 0;
  const passed = GOALS.filter(([n]) => turns >= n * r && at(n)), [n, want] = passed.at(-1) || [], had = n ? at(n)[1] : 0;
  if (n) had >= want ? good.push([`도시를 제때 늘렸어요`, `${Math.round(n * r)}턴에 도시가 ${had}개였어요. 목표는 ${want}개예요.`]) : fix.push([3 + want - had, '개척자를 더 일찍, 더 많이 뽑아요', `${Math.round(n * r)}턴에 도시가 ${had}개였어요. 이때 ${want}개면 좋아요. 첫 도시 인구가 2가 되면 바로 개척자를 골라요.`]);
  if (s.first.campus < 0) { /* 언제 지었는지 몰라요 */ }
  else if (s.first.campus && age(s.first.campus) <= 80 * r) good.push(['캠퍼스를 일찍 지었어요', `${s.first.campus}턴에 지었어요. 과학이 일찍부터 쌓였어요.`]);
  else if (turns > 80 * r) fix.push([3, '첫 캠퍼스를 더 일찍 지어요', `${s.first.campus ? `${s.first.campus}턴에 지었어요` : '캠퍼스가 없었어요'}. [문자|Writing]를 연구하자마자 짓는 게 좋아요. ${Math.round(80 * r)}턴 전이 목표예요.`]);
  if (s.first.campus && !s.first.library && last[0] - Math.max(s.first.campus, rows[0][0]) > 20 * r) fix.push([2, '캠퍼스를 지으면 도서관도 바로 지어요', '캠퍼스만 있고 도서관이 없었어요. 건물까지 지어야 과학이 제대로 나와요.']);
  if (lost('trade') > 8 * r) fix.push([2 + lost('trade') / 30, '교역로를 비워 두지 않아요', `${lost('trade')}턴 동안 쓸 수 있는 교역로가 남아 있었어요. 상인을 만들어 보내요.`]);
  else if (turns > 60 * r && last[1] > 1) good.push(['교역로를 잘 썼어요', lost('trade') ? `비운 턴이 ${lost('trade')}번뿐이에요.` : '한 번도 비우지 않았어요.']);
  if (lost('envoy') > 8 * r) fix.push([2, '사절을 받으면 바로 보내요', `${lost('envoy')}턴 동안 사절을 들고만 있었어요. 도시국가 하나에 3명까지 모아요.`]);
  if (lost('rich') > 15 * r) fix.push([1.5, '골드를 쌓아 두지 않아요', `${lost('rich')}턴 동안 골드가 많이 남았어요. 개척자, 건설자, 건물은 골드로도 사요.`]);
  if (lost('full') > 20 * r) fix.push([1.5, '집이 모자라기 전에 곡창과 농장을 지어요', `${lost('full')}턴 동안 집이 모자란 도시가 있었어요. 그동안 인구가 잘 안 늘어요.`]);
  if (lost('sad') > 12 * r) fix.push([1.5, '사치 자원을 더 일찍 개발해요', `${lost('sad')}턴 동안 불만인 도시가 있었어요. 종류가 다른 사치 자원이 도움이 돼요.`]);
  if (turns > 50 * r && last[1]) last[8] >= last[1] * 3 ? good.push(['땅을 잘 개발했어요', `개발한 땅이 ${last[8]}칸이에요.`]) : last[8] < last[1] * 2 && fix.push([1.8, '건설자를 더 뽑아요', `도시가 ${last[1]}개인데 개발한 땅은 ${last[8]}칸이에요. 도시마다 세 칸 넘게 개발하면 좋아요.`]);
  const table = [...GOALS.map(([n_, w]) => [n_, w]), [200, null], [250, null]].filter(([n_]) => turns >= n_ * r).map(([n_, w]) => ({ want: w, row: at(n_) })).filter(x => x.row);
  return { turns: last[0] - rows[0][0] + 1, good: good.slice(0, 3), fix: fix.sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x.slice(1)), table };
}
