// 시계 옆 작은 그림. 창 없이 기다릴 때도 여기서 보거나 완전히 끌 수 있어요.
const { Menu, nativeImage, Tray } = require('electron');
const path = require('node:path');

// 못 만들면 null. 작은 그림이 없어도 나머지는 그대로 돼요
function tray(show, quit) {
  try {
    const size = process.platform === 'darwin' ? 18 : 32;
    const t = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: size, height: size, quality: 'best' }));
    t.setToolTip('운명6');
    t.setContextMenu(Menu.buildFromTemplate([{ label: '보이기', click: show }, { label: '완전히 끄기', click: quit }]));
    t.on('click', show);
    return t;
  } catch { return null; }
}

module.exports = { tray };
