const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('overlay', {
  onGame: f => { ipcRenderer.on('game', (e, g) => f(g)); ipcRenderer.send('ready'); },
  fold: on => ipcRenderer.send('fold', !!on),
  close: () => ipcRenderer.send('close'),
});
