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

const web = [path.join(__dirname, '..', 'overlay-web'), path.join(__dirname, '..', 'web')].find(d => fs.existsSync(path.join(d, 'index.html')));
const MAC = process.platform === 'darwin';
const ENV = /name: '(\w+)'/.exec(fs.readFileSync(path.join(web, 'env.js'), 'utf8'))?.[1] || 'dev';
// 개발, 테스트, 운영 프로그램은 저장 폴더가 아예 달라요.
app.setPath('userData', process.env.OMT_DATA || path.join(app.getPath('appData'), `one-more-turn-${ENV}`));

let win, through = false, folded = false, tall = 680; // tall: 접기 전 높이
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
const keepBounds = () => { try { const b = win.getBounds(); fs.writeFileSync(boundsFile(), JSON.stringify({ ...b, height: Math.max(folded ? tall : b.height, 300) })); } catch { /* 위치 저장 실패는 괜찮아요 */ } };

// 화면 안에만 있게 해요. 화면보다 크면 줄이고, 밖으로 나가면 가장자리에 붙여요
function inside(b, d) {
  const width = Math.min(b.width, d.width), height = Math.min(b.height, d.height);
  return { width, height, x: Math.min(d.x + d.width - width, Math.max(d.x, b.x)), y: Math.min(d.y + d.height - height, Math.max(d.y, b.y)) };
}
const putInside = () => { const b = win.getBounds(), to = inside(b, screen.getDisplayMatching(b).bounds); if (['x', 'y', 'width', 'height'].some(k => b[k] !== to[k])) win.setBounds(to); };

// 창 아무 데나 잡고 끌어서 옮기기. 마우스가 움직인 만큼 창도 움직여요. 크기는 잡았을 때 그대로예요.
let grab = null;
function drag(what) {
  if (what === 'start') grab = { from: screen.getCursorScreenPoint(), b: win.getBounds() };
  if (what === 'end' && grab) { grab = null; keepBounds(); }
  if (what !== 'move' || !grab) return;
  const at = screen.getCursorScreenPoint(), { b, from } = grab;
  win.setBounds(inside({ ...b, x: b.x + at.x - from.x, y: b.y + at.y - from.y }, screen.getDisplayNearestPoint(at).bounds)); // 모니터가 둘이면 마우스가 있는 쪽으로 넘어가요
}

function open() {
  const area = screen.getPrimaryDisplay().workArea;
  let b = { width: 360, height: Math.min(680, area.height - 110), x: area.x + area.width - 380, y: area.y + 90 };
  try {
    const old = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    if (['x', 'y', 'width', 'height'].every(k => Number.isFinite(old[k]))) b = inside(old, screen.getDisplayMatching(old).bounds); // 모니터가 바뀌어도 화면 안에
  } catch { /* 처음 켰을 때 */ }
  win = new BrowserWindow({
    ...b, minWidth: 320, minHeight: 90, frame: false, transparent: true, hasShadow: false, maximizable: false, fullscreenable: false,
    ...(MAC ? { type: 'panel' } : {}), alwaysOnTop: true, show: false, title: '한 턴 더',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  if (MAC) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.once('ready-to-show', () => win.showInactive());
  win.on('resized', putInside);
  win.on('close', keepBounds);
  win.loadFile(path.join(web, 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // 숨긴 걸 잊었으면 프로그램을 한 번 더 켜면 다시 나와요
  app.on('second-instance', () => win?.showInactive());
  app.on('activate', () => win?.showInactive());
  app.whenReady().then(() => {
    if (MAC) app.setActivationPolicy('accessory');
    Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
    open();
    const door = gate((name, x) => { if (win && !win.isDestroyed()) win.webContents.send(name, x); });
    ipcMain.on('ready', door.again);
    // 애플 칩 맥의 문명 6은 Lua.log 를 남기지 않아서 땅 읽기를 할 수 없어요
    const never = MAC && (process.arch === 'arm64' || app.runningUnderARM64Translation) && !process.env.CIV6_HOME, docs = app.getPath('documents');
    if (!never && mod.state(mod.homes(docs)) === 'old') try { mod.install(mod.homes(docs)); } catch { /* 다음에 켤 때 다시 해요 */ } // 이미 넣은 모드만 새 버전으로 바꿔요
    ipcMain.handle('mod', (e, act) => {
      if (never) return 'never';
      const at = mod.homes(docs);
      try { if (act === 'install') mod.install(at); if (act === 'remove') mod.remove(at); } catch { return 'fail'; }
      return mod.state(at);
    });
    ipcMain.on('close', () => app.quit());
    ipcMain.on('drag', (e, what) => drag(what));
    ipcMain.on('fold', (e, on) => { const [w, h] = win.getSize(); if (on && !folded) tall = h; folded = on; win.setSize(w, on ? 92 : tall); if (!on) putInside(); });
    screen.on('display-metrics-changed', putInside); screen.on('display-removed', putInside);
    globalShortcut.register('CommandOrControl+Shift+H', () => win.isVisible() ? win.hide() : win.showInactive());
    globalShortcut.register('CommandOrControl+Shift+J', () => { through = !through; win.setIgnoreMouseEvents(through); win.setOpacity(through ? .6 : 1); });
    watchLink(s => door.tell('land', s), logDirs().map(logPath));
    watch(g => door.tell('game', g), logDirs(), 2000, () => door.last.land?.cities.map(c => c.key) || [], () => door.last.land?.civ || '');
    door.check(); setInterval(door.check, 10000);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());
}
