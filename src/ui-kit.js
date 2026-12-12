export const TEXT = { fontFamily: '"Mini Square", monospace', fontSize: '8px', color: '#f4ecd8' };

export function addText(scene, x, y, str, style = {}) {
  const t = scene.add.text(x, y, str, { ...TEXT, ...style });
  t.setShadow(1, 1, '#14101f', 0, false, true);
  return t;
}

export function panel(scene, x, y, w, h) {
  const g = scene.add.graphics();
  g.fillStyle(0x14101f, 0.92).fillRect(x, y, w, h);
  g.lineStyle(1, 0x8b6f47, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.lineStyle(1, 0x3b2f4a, 1).strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
  return g;
}
