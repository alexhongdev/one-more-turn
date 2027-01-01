// 게임 위에 뜨는 창. 윈도우에서는 게임이 "테두리 없는 창" 모드여야 보여요.
// 맥에서는 전체 화면 위에도 뜰 수 있게 "패널" 창으로 열고, 독(Dock)에는 안 보이는 프로그램으로 켜요.
// 게임 안에 끼어들지 않고, 그냥 항상 위에 떠 있는 별도의 창이에요.
// 땅 읽기는 사용자가 버튼을 눌렀을 때만 켜요. 읽기만 하는 작은 모드를 문명 6 모드 폴더에 넣는 방식이에요 (mod 폴더 참고).
const { app, BrowserWindow, globalShortcut, ipcMain, Menu, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { logDirs, watch } = require('./log-reader.js');
const { logPath, watchLink } = require('./link-reader.js');
const { gate } = require('./game-on.js');
const mod = require('./mod-folder.js');
const { autoStart, WAIT } = require('./auto-start.js');
const { tray } = require('./tray.js');
const { updater, after } = require('./updater.js');

const web = [path.join(__dirname, '..', 'overlay-web'), path.join(__dirname, '..', 'web')].find(d => fs.existsSync(path.join(d, 'index.html')));
const MAC = process.platform === 'darwin';
const ENV = /name: '(\w+)'/.exec(fs.readFileSync(path.join(web, 'env.js'), 'utf8'))?.[1] || 'dev';
// 개발, 테스트, 운영 프로그램은 저장 폴더가 아예 달라요.
app.setPath('userData', process.env.OMT_DATA || path.join(app.getPath('appData'), `one-more-turn-${ENV}`));

// 게임 기록이 마지막으로 바뀐 때
const newest = () => Math.max(0, ...logDirs().map(d => { try { return fs.statSync(logPath(d)).mtimeMs; } catch { return 0; } }));

let win = null, quiet = false, leaving = false, icon = null, auto; // quiet: 창 없이 게임을 기다리는 중.  leaving: 완전히 끄는 중
let through = false, folded = false, tall = 680; // tall: 접기 전 높이
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
const keepBounds = () => { try { const b = win.getBounds(); fs.writeFileSync(boundsFile(), JSON.stringify({ ...b, height: Math.max(folded ? tall : b.height, 300) })); } catch { /* 위치 저장 실패는 괜찮아요 */ } };

// 화면 안에만 있게 해요. 화면보다 크면 줄이고, 밖으로 나가면 가장자리에 붙여요
function inside(b, d) {
  const width = Math.min(b.width, d.width), height = Math.min(b.height, d.height);
  return { width, height, x: Math.min(d.x + d.width - width, Math.max(d.x, b.x)), y: Math.min(d.y + d.height - height, Math.max(d.y, b.y)) };
}
const putInside = () => { if (!win) return; const b = win.getBounds(), to = inside(b, screen.getDisplayMatching(b).bounds); if (['x', 'y', 'width', 'height'].some(k => b[k] !== to[k])) win.setBounds(to); };

// 창 아무 데나 잡고 끌어서 옮기기. 마우스가 움직인 만큼 창도 움직여요. 크기는 잡았을 때 그대로예요.
let grab = null;
function drag(what) {
  if (!win) return;
  if (what === 'start') grab = { from: screen.getCursorScreenPoint(), b: win.getBounds() };
  if (what === 'end' && grab) { grab = null; keepBounds(); }
  if (what !== 'move' || !grab) return;
  const at = screen.getCursorScreenPoint(), { b, from } = grab;
  win.setBounds(inside({ ...b, x: b.x + at.x - from.x, y: b.y + at.y - from.y }, screen.getDisplayNearestPoint(at).bounds)); // 모니터가 둘이면 마우스가 있는 쪽으로 넘어가요
}

function open() {
  through = folded = false;
  const area = screen.getPrimaryDisplay().workArea;
  let b = { width: 360, height: Math.min(680, area.height - 110), x: area.x + area.width - 380, y: area.y + 90 };
  try {
    const old = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    if (['x', 'y', 'width', 'height'].every(k => Number.isFinite(old[k]))) b = inside(old, screen.getDisplayMatching(old).bounds); // 모니터가 바뀌어도 화면 안에
  } catch { /* 처음 켰을 때 */ }
  win = new BrowserWindow({
    ...b, minWidth: 320, minHeight: 90, frame: false, transparent: true, hasShadow: false, maximizable: false, fullscreenable: false,
    ...(MAC ? { type: 'panel' } : {}), alwaysOnTop: true, show: false, title: '운명6', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  if (MAC) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.once('ready-to-show', () => win?.showInactive());
  win.on('resized', putInside);
  win.on('close', e => { keepBounds(); if (auto.on && !leaving) { e.preventDefault(); setImmediate(rest); } });
  for (const n of ['query-session-end', 'session-end']) win.on(n, () => { leaving = true; }); // 윈도우를 끄는 걸 막으면 안 돼요
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(web, 'index.html'));
}

// 단축키는 창이 떠 있을 때만 가져와요. 게임을 안 할 때 다른 프로그램의 단축키를 뺏으면 안 되니까요
function keys(on) {
  globalShortcut.unregisterAll(); if (!on) return;
  globalShortcut.register('CommandOrControl+Shift+H', () => { if (win) win.isVisible() ? win.hide() : win.showInactive(); });
  globalShortcut.register('CommandOrControl+Shift+J', () => { if (!win) return; through = !through; win.setIgnoreMouseEvents(through); win.setOpacity(through ? .6 : 1); });
}
const quit = () => { leaving = true; app.quit(); };
const face = () => { const want = auto.on || quiet; if (want && !icon) icon = tray(wake, quit); if (!want && icon) { icon.destroy(); icon = null; } };
function wake() { quiet = false; if (win) win.showInactive(); else open(); keys(true); face(); } // 창 띄우기
let fresh = null; // 새 버전을 챙기는 것 (updater.js)
function rest() { quiet = true; grab = null; keys(false); if (win) { keepBounds(); win.destroy(); win = null; } face(); fresh?.idle(); } // 창을 닫고 게임 기다리기

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // 숨긴 걸 잊었으면 프로그램을 한 번 더 켜면 다시 나와요
  app.on('second-instance', (e, argv) => { if (app.isReady() && !argv.includes(WAIT)) wake(); });
  app.on('activate', () => { if (auto) wake(); });
  app.on('before-quit', () => { leaving = true; });
  app.whenReady().then(() => {
    if (MAC) app.setActivationPolicy('accessory');
    Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
    auto = autoStart(app, ENV, path.join(app.getPath('userData'), 'auto-start.json'));
    // 애플 칩 맥의 문명 6은 Lua.log 를 남기지 않아서 땅 읽기를 할 수 없어요
    const never = MAC && (process.arch === 'arm64' || app.runningUnderARM64Translation) && !process.env.CIV6_HOME, docs = app.getPath('documents');
    // 이미 넣은 모드만 새 버전으로 바꿔요. 게임을 하는 중에는 파일을 안 건드려요
    const renew = () => { if (!never && mod.state(mod.homes(docs)) === 'old') try { mod.install(mod.homes(docs)); } catch { /* 다음에 다시 해요 */ } };
    const send = (name, x) => { if (win && !win.isDestroyed()) win.webContents.send(name, x); };
    const door = gate(send, undefined, (on, was) => {
      if (!on) renew();
      if (fresh) send('update', news());
      if (auto.on && on) wake(); else if (auto.on && was) rest(); // 게임을 켜면 나오고, 끄면 들어가요. 손으로 켜 둔 창은 그대로 둬요
    });
    const note = path.join(app.getPath('userData'), 'after-update.json'), updated = after(note, app.getVersion());
    if (updated ? !updated.show : process.argv.includes(WAIT) || MAC && app.getLoginItemSettings().wasOpenedAtLogin) rest(); else wake();
    ipcMain.on('ready', door.again);
    ipcMain.handle('mod', (e, act) => {
      if (never) return 'never';
      const at = mod.homes(docs);
      try { if (act === 'install') mod.install(at); if (act === 'remove') mod.remove(at); } catch { return 'fail'; }
      return mod.state(at);
    });
    ipcMain.handle('auto', (e, act) => { const s = act === 'on' || act === 'off' ? auto.set(act === 'on') : auto.state(); face(); return s; });
    const news = () => ({ ...fresh.now(), game: door.on === true });
    fresh = updater(() => require('electron-updater').autoUpdater, {
      packaged: app.isPackaged && !process.env.OMT_DATA, platform: process.platform, app: app.getVersion(), note,
      tell: () => send('update', news()), free: () => quiet && door.on === false, leave: on => { leaving = on; }, // 게임을 하는 동안에는 절대 안 바꿔요
    });
    ipcMain.handle('update', (e, act) => { if (act === 'install' && door.on !== true) fresh.install(true); return news(); });
    ipcMain.on('close', () => auto.on ? rest() : quit());
    ipcMain.on('drag', (e, what) => drag(what));
    ipcMain.on('fold', (e, on, size = 1) => { if (!win) return; const [w, h] = win.getSize(); if (on && !folded) tall = h; folded = on; win.setSize(w, on ? Math.round(92 * size) : tall); if (!on) putInside(); });
    screen.on('display-metrics-changed', putInside); screen.on('display-removed', putInside);
    // 시작 화면에 있으면 지난 판 기록은 안 보내요. 판을 시작하면 다시 새 줄이 적혀요
    let menu = false;
    watchLink((s, out) => { menu = out; door.tell('land', s); if (out) door.tell('game', null); }, logDirs().map(logPath));
    watch(g => { if (!menu) door.tell('game', g); }, logDirs(), 2000, () => door.last.land?.cities.map(c => c.key) || [], () => door.last.land?.civ || '');
    // 게임이 켜졌는지 보기. 창 없이 기다릴 때는 컴퓨터가 안 바쁘게, 게임 기록이 바뀌었을 때와 1분에 한 번만 확인해요
    let n = 0, seen = newest(); door.check();
    setInterval(() => { const t = newest(); if (++n % (quiet ? 20 : 3) === 0 || quiet && door.on !== true && t !== seen) door.check(); seen = t; }, 3000);
  });
  app.on('window-all-closed', () => { if (!quiet) app.quit(); });
  app.on('will-quit', () => globalShortcut.unregisterAll());
}
