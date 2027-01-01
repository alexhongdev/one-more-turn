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

// 공략이지 치트가 아니에요. 이 파일에는 아직 못 만난 문명의 정보까지 들어 있어요.
// 그래서 내 문명 줄만 읽고, 게임 화면에서도 바로 보이는 턴과 내 도시 수만 꺼내요.
function parse(text, me = ME) {
  const lines = text.split(/\r?\n/);
  const head = lines[0].split(',').map(clean);
  const at = (...names) => names.map(n => head.indexOf(n)).find(i => i >= 0) ?? -1;
  const turn = at('game_turn', 'turn'), who = at('player'), cities = at('num_cities');
  if (turn < 0 || who < 0) return null;
  for (let i = lines.length - 1; i > 0; i--) { // 맨 뒤가 제일 최근이에요
    const c = lines[i].split(',').map(x => x.trim());
    if (c[who] !== me) continue;
    const t = parseInt(c[turn], 10), n = parseInt(c[cities], 10);
    if (Number.isFinite(t)) return { turn: t, cities: Number.isFinite(n) ? n : null };
  }
  return null;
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
