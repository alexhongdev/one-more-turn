// 연결 모드를 문명 6의 모드 폴더에 넣고 빼요. 사용자가 버튼을 눌렀을 때만 넣고, 우리 폴더 말고는 아무것도 건드리지 않아요.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const NAME = 'one-more-turn-link';
const FROM = path.join(__dirname, '..', 'mod', NAME);
const FILES = ['OneMoreTurnLink.modinfo', path.join('UI', 'OneMoreTurnLink.xml'), path.join('UI', 'OneMoreTurnLink.lua')];
const GAME = "Sid Meier's Civilization VI";

// 문명 6 폴더가 있을 수 있는 자리들. 스팀판과 에픽판, 윈도우와 맥이에요.
const homes = (docs, env = process.env, home = os.homedir()) => [
  env.CIV6_HOME,
  ...(env.CIV6_HOME ? [] : [
    path.join(docs, 'My Games', GAME), path.join(docs, 'My Games', `${GAME} (Epic)`),
    path.join(home, 'Library', 'Application Support', GAME, GAME),
  ]),
].filter(d => d && fs.existsSync(d));

const same = dir => FILES.every(f => { try { return fs.readFileSync(path.join(dir, f), 'utf8') === fs.readFileSync(path.join(FROM, f), 'utf8'); } catch { return false; } });
// none 안 넣음 / old 예전 버전 / ok 넣음 / nofolder 게임 폴더를 못 찾음
function state(dirs) {
  if (!dirs.length) return 'nofolder';
  const at = dirs.map(d => path.join(d, 'Mods', NAME));
  return at.every(same) ? 'ok' : at.some(d => fs.existsSync(path.join(d, FILES[0]))) ? 'old' : 'none';
}
function install(dirs) {
  for (const d of dirs) for (const f of FILES) {
    const to = path.join(d, 'Mods', NAME, f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, fs.readFileSync(path.join(FROM, f)));
  }
}
function remove(dirs) {
  for (const d of dirs) {
    const at = path.join(d, 'Mods', NAME);
    for (const f of FILES) fs.rmSync(path.join(at, f), { force: true });
    for (const x of [path.join(at, 'UI'), at]) { try { fs.rmdirSync(x); } catch { /* 없거나, 다른 파일이 들어 있으면 그대로 둬요 */ } }
  }
}
module.exports = { homes, state, install, remove, FILES, NAME };
