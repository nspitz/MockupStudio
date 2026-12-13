// Draws a layout's outlines over its inspiration photo, numbered bottom to top, and renders
// the template with real designs. ?scale=2 draws the overlay bigger.

import { LAYOUTS, layoutQuads } from '../js/layouts.js';
import { designLevels, renderLayout } from '../js/compose.js';

const out = document.getElementById('out');
const log = (s) => { out.textContent += `${s}\n`; };

function loadCanvas(name) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      res(c);
    };
    img.onerror = () => rej(new Error(`missing ${name}`));
    img.src = `local/${name}`;
  });
}

// ?layout=pileClassic&inspo=pile-inspo.jpg checks the earlier Pile; front / back pick other test designs.
const params = new URLSearchParams(location.search);
const layout = LAYOUTS[params.get('layout') || 'pile'];
const scale = Number(params.get('scale')) || 1.5;
const result = {};
try {
  const inspo = await loadCanvas(params.get('inspo') || 'closeup-inspo.jpg');
  const front = await loadCanvas(params.get('front') || 'pile-front.jpg');
  const back = await loadCanvas(params.get('back') || 'pile-back.jpg');
  const aspect = { front: front.height / front.width, back: back.height / back.width };

  const ov = document.createElement('canvas');
  ov.width = Math.round(inspo.width * scale);
  ov.height = Math.round(inspo.height * scale);
  const x = ov.getContext('2d');
  x.drawImage(inspo, 0, 0, ov.width, ov.height);
  const quads = layoutQuads(layout, ov.width, ov.height, aspect);
  x.lineWidth = 3;
  x.font = 'bold 28px sans-serif';
  // One hue per card when every card is a front (the close-up), else green fronts and magenta backs.
  const oneRole = quads.every((q) => q.role === quads[0].role);
  quads.forEach((q, i) => {
    x.strokeStyle = oneRole ? `hsl(${(i * 67) % 360}, 100%, 55%)` : q.role === 'front' ? '#00ff00' : '#ff00ff';
    x.beginPath();
    q.corners.forEach(([px, py], j) => (j ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
    x.stroke();
    const cx = q.corners.reduce((s, p) => s + p[0], 0) / 4, cy = q.corners.reduce((s, p) => s + p[1], 0) / 4;
    x.fillStyle = x.strokeStyle;
    x.fillText(String(i), Math.min(ov.width - 30, Math.max(4, cx)), Math.min(ov.height - 6, Math.max(28, cy)));
  });
  result.overlay = ov.toDataURL('image/png');

  const W = 2000, H = 1500;
  const t0 = performance.now();
  const r = renderLayout({
    outW: W, outH: H, lighting: 0.8, texture: 0.12,
    cards: layoutQuads(layout, W, H, aspect).map((c) => ({ corners: c.corners, levels: designLevels(c.role === 'back' ? back : front), edge: layout.edge || 0 })),
  });
  log(`render ${W}x${H} in ${Math.round(performance.now() - t0)} ms`);
  // Where the background shows through (the self-test wants none): its bounding box in 1/10ths of the frame.
  const bare = renderLayout({
    outW: 200, outH: 150, lighting: 0, texture: 0, background: '#00ff00',
    cards: layoutQuads(layout, 200, 150, aspect).map((c) => ({ corners: c.corners, levels: designLevels(front) })),
  });
  const D = bare.canvas.getContext('2d').getImageData(0, 0, 200, 150).data;
  const gaps = [];
  for (let p = 0; p < D.length; p += 4) if (D[p + 1] > 200 && D[p] < 60 && D[p + 2] < 60) gaps.push([(p / 4) % 200, Math.floor(p / 4 / 200)]);
  log(gaps.length ? `background shows at ${gaps.length} px of 200x150, e.g. ${gaps.filter((_, i) => i % Math.ceil(gaps.length / 12) === 0).map(([gx, gy]) => `(${gx},${gy})`).join(' ')}` : 'no background showing');
  result.render = r.canvas.toDataURL('image/jpeg', 0.9);
  for (const src of [result.overlay, result.render]) {
    const img = document.createElement('img');
    img.src = src;
    document.getElementById('view').append(img);
  }
} catch (e) {
  log(`FAILED ${e.message}`);
}
result.log = out.textContent;
document.getElementById('result').textContent = JSON.stringify(result);
document.title = 'LAYOUT DONE';
