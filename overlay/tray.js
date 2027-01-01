// 시계 옆 작은 그림. 창 없이 기다릴 때도 여기서 보거나 완전히 끌 수 있어요. 그림 파일 없이 육각형을 직접 그려요.
const { Menu, nativeImage, Tray } = require('electron');

function hexagon(size) {
  const px = Buffer.alloc(size * size * 4), c = (size - 1) / 2, r = size * .47;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = Math.abs(x - c), dy = Math.abs(y - c), far = Math.max(dx / .866, dy + dx * .577) / r; // 1 이면 육각형 가장자리
    if (far > 1) continue;
    px.set(far > .78 ? [232, 234, 213, 255] : far < .36 ? [58, 84, 226, 255] : [71, 63, 10, 255], (y * size + x) * 4); // 파랑, 초록, 빨강, 진하기 순서
  }
  return nativeImage.createFromBitmap(px, { width: size, height: size });
}

// 못 만들면 null. 작은 그림이 없어도 나머지는 그대로 돼요
function tray(show, quit) {
  try {
    const t = new Tray(hexagon(process.platform === 'darwin' ? 18 : 32));
    t.setToolTip('한 턴 더');
    t.setContextMenu(Menu.buildFromTemplate([{ label: '보이기', click: show }, { label: '완전히 끄기', click: quit }]));
    t.on('click', show);
    return t;
  } catch { return null; }
}

module.exports = { tray };
