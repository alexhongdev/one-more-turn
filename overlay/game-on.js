// 문명 6이 켜져 있는지 봐요. 꺼져 있을 때 지난 판 기록으로 추천하지 않으려고요.
// 켜져 있는 프로그램 이름만 보고, 게임은 건드리지 않아요.
const { execFile } = require('node:child_process');
const path = require('node:path');

// true 켜짐, false 꺼짐, null 확인 못 함
const isOn = (name = process.env.CIV6_EXE) => new Promise(done => {
  const win = process.platform === 'win32', like = name || 'CivilizationVI';
  const [cmd, args] = win
    ? [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tasklist.exe'), ['/NH', '/FO', 'CSV', '/FI', `IMAGENAME eq ${like}*`]]
    : ['ps', ['-axo', 'comm=']];
  execFile(cmd, args, { windowsHide: true, timeout: 5000, maxBuffer: 1 << 22 }, (err, out) => done(err ? null : name || win ? out.toLowerCase().includes(like.toLowerCase()) : /Civ6|Civilization ?VI/i.test(out)));
});

// 게임 소식을 화면에 보낼지 정하는 문이에요. send(이름, 내용) 에서 내용이 null 이면 "지금은 연결 안 됨"이에요.
// turned(지금, 조금 전) 은 게임이 켜지거나 꺼질 때 한 번씩 불러요.
function gate(send, ask = isOn, turned = () => {}) {
  const last = {};
  let on, met = false; // on: 아직 안 물어봤으면 undefined.  met: 게임이 켜진 걸 본 적이 있는지
  const put = (k, x) => { last[k] = x; send(k, x); };
  const again = () => { if (on !== undefined) for (const k of ['land', 'game']) if (last[k]) send(k, last[k]); };
  async function check() {
    const was = on, now = await ask();
    if (now === null) on ??= null; else { on = now; met ||= now; }
    if (on === false && was !== false) for (const k of Object.keys(last)) { delete last[k]; send(k, null); } // 지난 판 이야기예요
    else if (was === undefined) again();
    if (on !== was && on !== null) turned(on, was === true);
  }
  async function tell(k, x) {
    if (on === undefined) { last[k] = x; return; }
    // 게임이 꺼지면서 마지막으로 적은 걸 수도 있어서 다시 물어봐요. 게임을 한 번도 못 찾았으면 이름이 다른 걸 수 있으니, 새로 적힌 기록을 믿어요.
    if (on === false && met) { await check(); if (!on) return; }
    put(k, x);
  }
  return { last, again, check, tell, get on() { return on; } };
}

module.exports = { gate, isOn };
