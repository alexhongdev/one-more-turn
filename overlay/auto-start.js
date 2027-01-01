// "문명 6 실행하면 자동으로 켜짐". 컴퓨터를 켤 때 우리 프로그램이 화면 없이 같이 켜져서 게임을 기다리는 방식이에요.
// 문명 6이나 스팀은 건드리지 않아요. 사용자가 설정에서 켰을 때만 윈도우 시작 목록에 우리 것 하나를 넣고, 끄면 빼요.
const fs = require('node:fs');
const path = require('node:path');

const WAIT = '--wait'; // 이 말을 붙여 켜면 창 없이 기다려요

// 실제 시작 목록. 한 파일짜리 실행 파일은 임시 폴더에서 도니까, 사용자가 받은 진짜 파일 자리를 적어야 해요
function real(app, env) {
  if (process.platform !== 'win32' && !(process.platform === 'darwin' && app.isPackaged)) return null; // 여기서는 못 해요
  const what = { path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: app.isPackaged ? [WAIT] : [app.getAppPath(), WAIT] }, name = `one-more-turn-${env}`;
  return {
    where: what.path,
    get: () => { const s = app.getLoginItemSettings(what); return process.platform === 'win32' ? s.launchItems.some(x => x.name === name && x.enabled) : s.openAtLogin; }, // 작업 관리자에서 끈 것도 꺼진 걸로 봐요
    set: on => app.setLoginItemSettings({ ...what, name, openAtLogin: on, enabled: on }),
  };
}
// 검사할 때 쓰는 가짜 목록. 저장 폴더를 따로 준 실행은 진짜 시작 목록을 절대 안 건드려요
function fake(dir) {
  const file = path.join(dir, 'login.json');
  return { where: 'test', get: () => fs.existsSync(file), set: on => on ? fs.writeFileSync(file, '{}') : fs.rmSync(file, { force: true }) };
}

function autoStart(app, env, file) {
  const list = process.env.OMT_DATA ? fake(process.env.OMT_DATA) : real(app, env);
  const keep = where => { try { where ? fs.writeFileSync(file, JSON.stringify({ where })) : fs.rmSync(file, { force: true }); } catch { /* 다음에 다시 적어요 */ } };
  let on = false;
  const look = () => { try { on = !!list?.get(); } catch { on = false; } return on; };
  // 실행 파일을 다른 폴더로 옮겼으면 시작 목록도 새 자리로 고쳐요. 사용자가 켜 둔 적이 있을 때만이에요
  try { const old = JSON.parse(fs.readFileSync(file, 'utf8')).where; if (list && old !== list.where) { list.set(true); keep(list.where); } } catch { /* 켠 적이 없어요 */ }
  look();
  return {
    get on() { return on; },
    state: () => !list ? 'never' : look() ? 'on' : 'off',
    set(want) { try { list?.set(want); } catch { /* 아래에서 진짜로 됐는지 봐요 */ } const s = this.state(); if (list) keep(s === 'on' ? list.where : ''); return s; },
  };
}

module.exports = { autoStart, WAIT };
