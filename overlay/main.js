// 게임 위에 뜨는 창. 윈도우에서는 게임이 "테두리 없는 창" 모드여야 보여요.
// 맥에서는 전체 화면 위에도 뜰 수 있게 "패널" 창으로 열고, 독(Dock)에는 안 보이는 프로그램으로 켜요.
// 게임 안에 끼어들지 않고, 그냥 항상 위에 떠 있는 별도의 창이에요.
const { app, BrowserWindow, globalShortcut, ipcMain, Menu, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { watch } = require('./log-reader.js');

const web = [path.join(__dirname, '..', 'overlay-web'), path.join(__dirname, '..', 'web')].find(d => fs.existsSync(path.join(d, 'index.html')));
const MAC = process.platform === 'darwin';
const ENV = /name: '(\w+)'/.exec(fs.readFileSync(path.join(web, 'env.js'), 'utf8'))?.[1] || 'dev';
// 개발, 테스트, 운영 프로그램은 저장 폴더가 아예 달라요.
app.setPath('userData', process.env.OMT_DATA || path.join(app.getPath('appData'), `one-more-turn-${ENV}`));

let win, game = null, through = false, tall = 560;
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');

function open() {
  const area = screen.getPrimaryDisplay().workArea;
  let b = { width: 360, height: 560, x: area.x + area.width - 380, y: area.y + 90 };
  try {
    const old = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    const d = screen.getDisplayMatching(old).workArea; // 모니터가 바뀌어도 화면 밖으로 안 나가게
    if (old.x < d.x + d.width - 60 && old.x + old.width > d.x + 60 && old.y >= d.y && old.y < d.y + d.height - 60) b = old;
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
  win.on('close', () => { try { const b = win.getBounds(); fs.writeFileSync(boundsFile(), JSON.stringify({ ...b, height: Math.max(b.height, 300) })); } catch { /* 위치 저장 실패는 괜찮아요 */ } });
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
    ipcMain.on('ready', () => { if (game) win.webContents.send('game', game); });
    ipcMain.on('close', () => app.quit());
    ipcMain.on('fold', (e, on) => { const [w, h] = win.getSize(); if (on) tall = h; win.setSize(w, on ? 92 : tall); });
    globalShortcut.register('CommandOrControl+Shift+H', () => win.isVisible() ? win.hide() : win.showInactive());
    globalShortcut.register('CommandOrControl+Shift+J', () => { through = !through; win.setIgnoreMouseEvents(through); win.setOpacity(through ? .6 : 1); });
    watch(g => { game = g; if (win && !win.isDestroyed()) win.webContents.send('game', g); });
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => globalShortcut.unregisterAll());
}
