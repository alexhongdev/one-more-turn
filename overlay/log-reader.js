// 문명 6이 남기는 Player_Stats.csv 를 읽어요. 게임 파일을 읽기만 하고 절대 고치지 않아요.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GAME = "Sid Meier's Civilization VI";
const ME = 'CIVILIZATION_ROME';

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

function parse(text, me = ME) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return null;
  const head = lines[0].split(',').map(clean);
  const at = (...names) => names.map(n => head.indexOf(n)).find(i => i >= 0) ?? -1;
  const col = { turn: at('game_turn', 'turn'), who: at('player'), cities: at('num_cities'), sci: at('yields_science', 'science'), cul: at('culture', 'yields_culture') };
  if (col.turn < 0 || col.who < 0) return null;

  // 뒤에서부터 읽어요. 턴 숫자가 갑자기 커지면 그 앞은 지난 판 기록이에요.
  const last = {}; let turn = Infinity, top = null;
  for (let i = lines.length - 1; i > 0; i--) {
    const c = lines[i].split(',').map(x => x.trim()), t = parseInt(c[col.turn], 10);
    if (!Number.isFinite(t)) continue;
    if (t > turn) break;
    turn = t; top ??= t;
    const num = k => { const n = parseFloat(c[col[k]]); return Number.isFinite(n) ? n : null; };
    last[c[col.who]] ??= { cities: num('cities'), sci: num('sci'), cul: num('cul') };
  }
  if (top == null) return null;
  const mine = last[me], out = { turn: top, cities: mine?.cities ?? null, answers: {} };
  // 다른 문명의 이름과 숫자는 화면으로 보내지 않아요. 앞서는지 뒤처지는지만 알려 줘요.
  if (mine && top > 10) for (const k of ['sci', 'cul']) {
    const rivals = Object.entries(last).filter(([w]) => w !== me).map(([, v]) => v[k]).filter(v => v != null).sort((a, b) => b - a).slice(0, 3);
    if (!rivals.length || mine[k] == null) continue;
    const avg = rivals.reduce((a, b) => a + b, 0) / rivals.length;
    out.answers[k] = mine[k] >= avg * 1.1 ? 0 : mine[k] >= avg * .8 ? 1 : 2;
  }
  return out;
}

// 2초마다 파일이 바뀌었는지 보고, 바뀌었을 때만 알려 줘요.
function watch(tell, files = logFiles(), every = 2000) {
  let seen = '';
  const look = () => {
    const found = files.map(f => { try { return { f, s: fs.statSync(f) }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs)[0];
    if (!found) return;
    const key = found.f + found.s.mtimeMs + found.s.size;
    if (key === seen) return;
    try { const g = parse(fs.readFileSync(found.f, 'utf8')); seen = key; if (g) tell(g); } catch { /* 게임이 쓰는 중이면 다음번에 다시 읽어요 */ }
  };
  look();
  return setInterval(look, every);
}

module.exports = { logFiles, parse, watch };
