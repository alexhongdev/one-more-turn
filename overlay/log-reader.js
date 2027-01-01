// 문명 6이 남기는 기록 두 개를 읽어요. 게임 파일을 읽기만 하고 절대 고치지 않아요.
//   Player_Stats.csv     턴마다 인구, 골드, 생산력 같은 나라 숫자
//   City_BuildQueue.csv  턴마다 도시가 뭘 만드는지
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GAME = "Sid Meier's Civilization VI";
const ME = 'CIVILIZATION_ROME';
// 생산 기록에는 도시 이름만 있어서, 로마 도시 이름일 때만 내 도시로 봐요. 모르는 이름은 읽지 않아요.
const MY_CITIES = new Set(['ROME', 'OSTIA', 'ANTIUM', 'CUMAE', 'AQUILEIA', 'RAVENNA', 'PUTEOLI', 'ARRETIUM', 'MEDIOLANUM', 'LUGDUNUM', 'ARPINUM', 'SETIA', 'VELITRAE', 'DUROCORTORUM', 'BRUNDISIUM', 'CAESARAUGUSTA', 'HISPALIS', 'CAESAREA', 'SALONAE', 'EBURACUM', 'LAURIACUM', 'VERONA', 'NARBO', 'TINGI', 'SIRMIUM']);

// 윈도우와 맥에서 기록 폴더가 있을 수 있는 자리들
function logFiles(env = process.env, home = os.homedir()) {
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  return [
    env.CIV6_LOGS,
    path.join(local, 'Firaxis Games', GAME, 'Logs'),
    path.join(home, 'Documents', 'My Games', GAME, 'Logs'),
    path.join(home, 'OneDrive', 'Documents', 'My Games', GAME, 'Logs'),
    path.join(home, 'Library', 'Application Support', GAME, 'Firaxis Games', GAME, 'Logs'),
  ].filter(Boolean).map(d => path.join(d, 'Player_Stats.csv'));
}

const clean = s => s.trim().toLowerCase().replace(/[^0-9a-z]+/g, '_').replace(/^_+|_+$/g, '');

// 줄을 읽으면서 턴이 거꾸로 가면 새 판이거나 저장한 판을 불러온 거예요. 그 뒤 기록은 지워요.
function rows(text, need, mine) {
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
    if (!mine(r)) continue;
    r.t = t;
    if (out.length && t < out.at(-1).t) out = out.filter(o => o.t < t);
    out.push(r);
  }
  return out;
}

// 공략이지 치트가 아니에요. 이 파일들에는 아직 못 만난 문명의 정보까지 들어 있어요.
// 그래서 내 문명과 내 도시 줄만 읽어요. 여기서 꺼내는 건 전부 내 게임 화면에서도 보이는 것들이에요.
function parse(stats, queue = '') {
  const s = rows(stats, ['game_turn', 'player'], r => r.player === ME);
  if (!s.length) return null;
  const now = s.at(-1), old = s.at(-2), num = (r, k) => { const n = parseFloat(r?.[k]); return Number.isFinite(n) ? n : null; };
  const pop = num(now, 'population'); let since = now.t;
  for (let i = s.length - 1; i >= 0 && num(s[i], 'population') === pop; i--) since = s[i].t;
  const q = rows(queue, ['game_turn', 'city', 'current_item', 'production_needed'], r => MY_CITIES.has(r.city.replace(/^LOC_CITY_(NAME_)?/, ''))).filter(r => r.t <= now.t);
  const built = {};
  for (const r of q) if (num(r, 'current_production') >= num(r, 'production_needed')) built[r.current_item] = (built[r.current_item] || 0) + 1;
  const making = q.filter(r => r.t === now.t && num(r, 'current_production') < num(r, 'production_needed')).map(r => ({
    city: r.city.replace(/^LOC_CITY_(NAME_)?/, ''), item: r.current_item, have: num(r, 'current_production'), need: num(r, 'production_needed'),
    left: num(r, 'production_added') > 0 ? Math.ceil((num(r, 'production_needed') - num(r, 'current_production')) / num(r, 'production_added')) : null,
  }));
  return {
    turn: now.t, cities: num(now, 'num_cities'), pop, popTurns: now.t - since, units: num(now, 'land_units'), improved: num(now, 'improved'),
    techs: num(now, 'techs'), civics: num(now, 'civics'), newTech: old ? num(now, 'techs') > num(old, 'techs') : false, newCivic: old ? num(now, 'civics') > num(old, 'civics') : false,
    gold: num(now, 'balance_gold'), goldPer: num(now, 'gold'), science: num(now, 'yields_science'), culture: num(now, 'culture'),
    making, built, speed: speedOf(q),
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
function watch(tell, files = logFiles(), every = 2000) {
  let seen = '';
  const look = () => {
    const found = files.map(f => { try { return { f, s: fs.statSync(f) }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs)[0];
    if (!found) return;
    const other = path.join(path.dirname(found.f), 'City_BuildQueue.csv');
    let size = 0; try { const o = fs.statSync(other); size = o.size + o.mtimeMs; } catch { /* 없어도 괜찮아요 */ }
    const key = [found.f, found.s.mtimeMs, found.s.size, size].join();
    if (key === seen) return;
    try { const g = parse(fs.readFileSync(found.f, 'utf8'), size ? fs.readFileSync(other, 'utf8') : ''); seen = key; if (g) tell(g); } catch { /* 게임이 쓰는 중이면 다음번에 다시 읽어요 */ }
  };
  look();
  return setInterval(look, every);
}

module.exports = { logFiles, parse, watch };
