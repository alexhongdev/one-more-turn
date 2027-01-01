// 문명 6이 남기는 기록 두 개를 읽어요. 게임 파일을 읽기만 하고 절대 고치지 않아요.
//   Player_Stats.csv     턴마다 인구, 골드, 생산력 같은 나라 숫자
//   City_BuildQueue.csv  턴마다 도시가 뭘 만드는지
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GAME = "Sid Meier's Civilization VI";
const ROME = ['ROME', 'OSTIA', 'ANTIUM', 'CUMAE', 'AQUILEIA', 'RAVENNA', 'PUTEOLI', 'ARRETIUM', 'MEDIOLANUM', 'LUGDUNUM', 'ARPINUM', 'SETIA', 'VELITRAE', 'DUROCORTORUM', 'BRUNDISIUM', 'CAESARAUGUSTA', 'HISPALIS', 'CAESAREA', 'SALONAE', 'EBURACUM', 'LAURIACUM', 'VERONA', 'NARBO', 'TINGI', 'SIRMIUM'].map(n => 'LOC_CITY_NAME_' + n);

// 윈도우와 맥에서 기록 폴더가 있을 수 있는 자리들. 스팀판과 에픽판 둘 다 찾아봐요.
function logDirs(env = process.env, home = os.homedir()) {
  if (env.CIV6_LOGS) return [env.CIV6_LOGS];
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  return [GAME, `${GAME} (Epic)`].flatMap(g => [
    path.join(local, 'Firaxis Games', g, 'Logs'),
    path.join(home, 'Documents', 'My Games', g, 'Logs'),
    path.join(home, 'OneDrive', 'Documents', 'My Games', g, 'Logs'),
    path.join(home, 'Library', 'Application Support', g, 'Firaxis Games', g, 'Logs'),
  ]);
}

const clean = s => s.trim().toLowerCase().replace(/[^0-9a-z]+/g, '_').replace(/^_+|_+$/g, '');

// 줄을 읽으면서 턴이 거꾸로 가면 새 판이거나 저장한 판을 불러온 거예요. 그 뒤 기록은 지워요.
function rows(text, need) {
  const lines = (text || '').split(/\r?\n/), used = {};
  // 같은 이름의 칸이 있어서(골드, 신앙) 두 번째부터는 _2 를 붙여요
  const head = lines[0].split(',').map(clean).map(h => (used[h] = (used[h] || 0) + 1) > 1 ? `${h}_${used[h]}` : h);
  if (!need.every(n => head.includes(n))) return [];
  const turn = head.indexOf('game_turn');
  let out = [];
  for (const l of lines.slice(1)) {
    const c = l.split(',').map(x => x.trim()), t = parseInt(c[turn], 10);
    if (!Number.isFinite(t) || c.length < head.length) continue;
    const r = Object.fromEntries(head.map((h, i) => [h, c[i]]));
    r.t = t;
    if (out.length && t < out.at(-1).t) out = out.filter(o => o.t < t);
    out.push(r);
  }
  return out;
}

// 생산 기록에는 도시 이름만 있어요. 게임은 내 도시를 늘 맨 앞에 적으니, 항상 앞자리(내 도시 수 안쪽)에만 나온 이름이 내 도시예요.
// 확실하지 않은 이름은 읽지 않아요. 연결 모드가 켜져 있으면 모드가 알려 준 정확한 이름(known)을 써요.
function myCities(queue, count, sure) {
  const seen = {}, not = new Set(); let t = null, i = 0;
  for (const r of queue) { if (r.t !== t) { t = r.t; i = 0; } if (i++ < (count[t] || 0)) seen[r.city] = (seen[r.city] || 0) + 1; else not.add(r.city); }
  return new Set([...sure, ...Object.keys(seen).filter(c => seen[c] > 1 && !not.has(c))]);
}

// 공략이지 치트가 아니에요. 이 파일들에는 아직 못 만난 문명의 정보까지 들어 있어요.
// 그래서 내 문명(턴마다 맨 첫 줄)과 내 도시 줄만 써요. 여기서 꺼내는 건 전부 내 게임 화면에서도 보이는 것들이에요.
// 멀티플레이에서는 맨 첫 줄이 방장일 수 있어요. 연결 모드가 내 문명(civ)을 알려 주면 그 줄과 그 도시만 읽어요.
function parse(stats, queue = '', known = [], civ = '') {
  const all = rows(stats, ['game_turn', 'player']); if (!all.length) return null;
  const last = all.filter(r => r.t === all.at(-1).t), me = civ ? 'CIVILIZATION_' + civ : last[0].player;
  if (last.filter(r => r.player === me).length !== 1) return null; // 내 줄이 없거나, 같은 문명이 둘이라 누가 나인지 몰라요
  const s = all.filter(r => r.player === me);
  const now = s.at(-1), old = s.at(-2), num = (r, k) => { const n = parseFloat(r?.[k]); return Number.isFinite(n) ? n : null; };
  const pop = num(now, 'population'); let since = now.t;
  for (let i = s.length - 1; i >= 0 && num(s[i], 'population') === pop; i--) since = s[i].t;
  const made = rows(queue, ['game_turn', 'city', 'current_item', 'production_needed']).filter(r => r.t <= now.t);
  const mine = civ ? new Set(known) : myCities(made, Object.fromEntries(s.map(r => [r.t, num(r, 'num_cities')])), [...known, ...(me === 'CIVILIZATION_ROME' ? ROME : [])]), q = made.filter(r => mine.has(r.city));
  const built = {};
  for (const r of q) if (num(r, 'current_production') >= num(r, 'production_needed')) built[r.current_item] = (built[r.current_item] || 0) + 1;
  const making = q.filter(r => r.t === now.t && num(r, 'current_production') < num(r, 'production_needed')).map(r => ({
    city: r.city.replace(/^LOC_CITY_(NAME_)?/, ''), item: r.current_item,
    left: num(r, 'production_added') > 0 ? Math.ceil((num(r, 'production_needed') - num(r, 'current_production')) / num(r, 'production_added')) : null,
  }));
  return {
    civ: me.replace(/^CIVILIZATION_/, ''), turn: now.t, cities: num(now, 'num_cities'), pop, popTurns: now.t - since, improved: num(now, 'improved'),
    techs: num(now, 'techs'), civics: num(now, 'civics'), newTech: old ? num(now, 'techs') > num(old, 'techs') : false, newCivic: old ? num(now, 'civics') > num(old, 'civics') : false,
    gold: num(now, 'balance_gold'), goldPer: num(now, 'gold'), making, built, speed: speedOf(q),
  };
}

// 정찰병, 전사, 투석병 값은 속도마다 달라서, 값을 보면 게임 속도를 알 수 있어요.
function speedOf(q) {
  const base = { UNIT_SCOUT: 30, UNIT_WARRIOR: 40, UNIT_SLINGER: 35 }, r = q.find(x => base[x.current_item]);
  if (!r) return null;
  const k = parseFloat(r.production_needed) / base[r.current_item];
  return Object.entries({ online: .5, quick: .67, standard: 1, epic: 1.5, marathon: 3 }).find(([, v]) => Math.abs(k - v) < .08)?.[0] || null;
}

// 2초마다 파일이 바뀌었는지 보고, 바뀌었을 때만 알려 줘요.
// 게임이 파일을 열어 둔 동안에는 폴더에 적힌 크기가 늦게 바뀔 수 있어서, 직접 열어서 크기를 재요.
const sizeOf = f => { let fd; try { fd = fs.openSync(f, 'r'); const s = fs.fstatSync(fd); return { f, size: s.size, time: s.mtimeMs }; } catch { return null; } finally { if (fd !== undefined) fs.closeSync(fd); } };
// 이 판에 사람이 몇 명인지. 게임이 적어 둔 자리 표에서 사람 자리(3)만 세요. 못 읽으면 0이에요.
function people(dir) {
  try {
    const all = JSON.parse(fs.readFileSync(path.join(dir, 'GameCoreAppConfig.log'), 'utf8').split(/\r?\n/).filter(l => l[0] === '{').at(-1));
    return Object.entries(all).filter(([k, v]) => /^PLAYER_\d+$/.test(k) && v.value?.SLOT_STATUS?.value === 3).length;
  } catch { return 0; }
}

function watch(tell, dirs = logDirs(), every = 2000, known = () => [], civ = () => '') {
  let seen = '';
  const look = () => {
    const found = dirs.map(d => sizeOf(path.join(d, 'Player_Stats.csv'))).filter(Boolean).sort((a, b) => b.time - a.time)[0];
    if (!found) return;
    // Lua.log 는 게임을 켤 때 새로 생겨요. 그보다 오래된 기록은 지난번에 한 판이에요.
    try { if (found.time < fs.statSync(path.join(path.dirname(found.f), 'Lua.log')).birthtimeMs) return; } catch { /* 없으면 그냥 읽어요 */ }
    const other = sizeOf(path.join(path.dirname(found.f), 'City_BuildQueue.csv')), names = known(), who = civ();
    const key = [found.f, found.time, found.size, other?.time, other?.size, names, who].join();
    if (key === seen) return;
    if (!who && people(path.dirname(found.f)) > 1) return; // 사람과 하는 판인데 누가 나인지 아직 몰라요. 남의 기록을 읽지 않아요
    try { const g = parse(fs.readFileSync(found.f, 'utf8'), other ? fs.readFileSync(other.f, 'utf8') : '', names, who); seen = key; if (g) tell(g); } catch { /* 게임이 쓰는 중이면 다음번에 다시 읽어요 */ }
  };
  look();
  return setInterval(look, every);
}

module.exports = { logDirs, parse, people, watch };
