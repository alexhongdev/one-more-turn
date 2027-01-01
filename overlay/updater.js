// 새 버전이 나오면 저절로 받아 두었다가, 게임을 안 할 때 바꿔요. 윈도우 설치 프로그램에서만 돼요.
// 받는 곳은 우리 깃허브 릴리스뿐이고, 내 정보는 아무것도 보내지 않아요. 테스트용과 운영용은 받는 곳이 달라요 (builder.cjs).
const fs = require('node:fs');

// 상태: off 개발용으로 켬, manual 직접 받아야 함(맥), wait 아직 안 봄, latest 최신, down 받는 중, ready 받아 둠, fail 못 봄
function updater(from, { packaged, platform, app, every = 4 * 3600e3, later = setInterval, tell, free, leave, note }) {
  let state = !packaged ? 'off' : platform !== 'win32' ? 'manual' : 'wait', version = '', busy = false;
  const now = () => ({ state, version }), turn = (s, v = version) => { state = s; version = v; tell(now()); };
  const install = show => {
    if (state !== 'ready' || busy) return; busy = true;
    try { fs.writeFileSync(note, JSON.stringify({ show, from: app, at: Date.now() })); } catch { /* 창이 그냥 떠도 괜찮아요 */ }
    leave(true); from().quitAndInstall(true, true); // 설치 화면 없이 바꾸고 다시 켜요
  };
  if (state === 'wait') {
    const a = from(), look = () => { if (state !== 'ready' && state !== 'down') a.checkForUpdates()?.catch?.(() => {}); };
    a.autoDownload = true; a.autoInstallOnAppQuit = true; // 완전히 끌 때도 바꿔요
    a.allowDowngrade = true; // 운영을 바로 전 버전으로 되돌리면 프로그램도 같이 되돌아가요
    a.disableDifferentialDownload = true; // 파일 이름이 늘 같아서, 바뀐 부분만 받는 기능은 못 써요
    a.on('update-available', x => turn('down', x.version)); a.on('update-not-available', () => turn('latest', ''));
    a.on('update-downloaded', x => { turn('ready', x.version); if (free()) install(false); });
    a.on('error', () => { if (busy) { busy = false; leave(false); } turn('fail'); }); // 다음에 볼 때 다시 받아요
    look(); later(look, every);
  }
  return { now, install, idle: () => { if (free()) install(false); } }; // idle: 창을 닫고 기다리기 시작할 때 불러요
}
// 방금 새 버전으로 바뀌어서 켜진 거면 { show } 를 줘요. 한 번만 읽고 지워요. 바꾸기가 실패했으면 평소처럼 켜요
function after(note, app, now = Date.now()) {
  try { const x = JSON.parse(fs.readFileSync(note, 'utf8')); fs.rmSync(note, { force: true }); return x.from !== app && now - x.at < 5 * 60e3 ? x : null; } catch { return null; }
}
module.exports = { updater, after };
