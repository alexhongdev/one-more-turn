const { contextBridge, ipcRenderer, webFrame } = require('electron');
contextBridge.exposeInMainWorld('overlay', {
  onGame: f => { ipcRenderer.on('game', (e, g) => f(g)); ipcRenderer.send('ready'); },
  onLand: f => ipcRenderer.on('land', (e, s) => f(s)),
  mod: act => ipcRenderer.invoke('mod', String(act)), // state 확인, install 넣기, remove 빼기
  drag: what => ipcRenderer.send('drag', String(what)), // start 잡기, move 끌기, end 놓기
  auto: act => ipcRenderer.invoke('auto', String(act)), // 문명 6과 같이 켜기: state 확인, on, off
  size: n => webFrame.setZoomFactor(Math.min(1.5, Math.max(.8, +n || 1))), // 글자 크기
  update: act => ipcRenderer.invoke('update', String(act)), // 새 버전: state 확인, install 지금 바꾸기
  onUpdate: f => ipcRenderer.on('update', (e, x) => f(x)),
  fold: on => ipcRenderer.send('fold', !!on, webFrame.getZoomFactor()),
  close: () => ipcRenderer.send('close'),
});
