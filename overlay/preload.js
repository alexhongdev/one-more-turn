const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('overlay', {
  onGame: f => { ipcRenderer.on('game', (e, g) => f(g)); ipcRenderer.send('ready'); },
  onLand: f => ipcRenderer.on('land', (e, s) => f(s)),
  mod: act => ipcRenderer.invoke('mod', String(act)), // state 확인, install 넣기, remove 빼기
  drag: what => ipcRenderer.send('drag', String(what)), // start 잡기, move 끌기, end 놓기
  fold: on => ipcRenderer.send('fold', !!on),
  close: () => ipcRenderer.send('close'),
});
