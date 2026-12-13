import { homography, applyH } from './geometry.js';

// Fixed card layouts drawn by the app itself, with no Gemini scene.
// Measured off the inspiration photo at its own size (ref), centred in the output frame (frame: its aspect). Cards are `width` wide (times an
// optional size) and as tall as their design's aspect makes them. Listed bottom to top.
// cx, cy: card centre; angle: degrees, clockwise. The hero is drawn last and must stay whole (R4).

export const LAYOUTS = {
  // Close-up pile (since 2026-12-13): fronts only, big cards that run off every edge, the hero tilted on top.
  // Measured off tests/local/closeup-inspo.jpg (699 x 489). The photo was taken at an angle (the hero's bottom
  // edge is about 25% wider than its top), so `view` holds the hero's corners [TL, TR, BR, BL] in the photo:
  // the whole flat layout is put through the one perspective that maps the flat hero onto them.
  pile: {
    frame: [4, 3],
    ref: [699, 489],
    width: 320,
    view: [[163, 30], [467, -3], [600, 427], [223, 485]],
    edge: 1.2, // cardstock thickness showing below each card, in 1/1000 of the frame diagonal
    cards: [
      { role: 'front', cx: 60, cy: 100, angle: -15 }, // top left
      { role: 'front', cx: 60, cy: 470, angle: -6 }, // bottom left
      { role: 'front', cx: 300, cy: -60, angle: -12 }, // top middle, above the hero
      { role: 'front', cx: 400, cy: 620, angle: -10 }, // bottom middle, under the hero
      { role: 'front', cx: 620, cy: 80, angle: -12 }, // top right
      { role: 'front', cx: 670, cy: 400, angle: -16 }, // bottom right
      { role: 'front', cx: 341, cy: 230, angle: -8, hero: true },
    ],
  },
  // The first Pile (2026-10-27 to 2026-12-13), kept so earlier listings can be re-rendered as they were.
  pileClassic: {
    frame: [4, 3],
    ref: [951, 713],
    width: 356,
    cards: [
      { role: 'back', cx: 1080, cy: 150, angle: 15 }, // far right, mostly under the top-right front
      { role: 'front', cx: 411, cy: 839, angle: -12 }, // bottom middle, a strip of photo
      { role: 'back', cx: 680, cy: 560, angle: 12 }, // under the hero, showing at the bottom
      { role: 'back', cx: 318, cy: 348, angle: -13 }, // under the hero's left edge
      { role: 'front', cx: 155, cy: 53, angle: -10 }, // top left
      { role: 'back', cx: 440, cy: -115, angle: -9 }, // top middle
      { role: 'front', cx: 725, cy: 129, angle: 16 }, // top right
      { role: 'back', cx: 914, cy: 429, angle: 11 }, // right
      { role: 'back', cx: 80, cy: 363, angle: -16, size: 0.84 }, // left
      { role: 'front', cx: 30, cy: 650, angle: -12 }, // bottom left
      { role: 'front', cx: 899, cy: 632, angle: -16 }, // bottom right
      { role: 'front', cx: 483, cy: 361, angle: -1.5, hero: true },
    ],
  },
};

// Export size: the layout's frame shape at a 2000px long side (Etsy wants 2000px+).
export function layoutSize(layout, long = 2000) {
  const [w, h] = layout.frame;
  return w >= h ? { w: long, h: Math.round((long * h) / w) } : { w: Math.round((long * w) / h), h: long };
}

// The cards for renderLayout. designs: { front, back }, each { design: canvas, levels }.
export function layoutCards(layout, outW, outH, designs) {
  const aspect = (r) => designs[r].design.height / designs[r].design.width;
  return layoutQuads(layout, outW, outH, { front: aspect('front'), back: aspect('back') })
    .map((c) => ({ corners: c.corners, levels: designs[c.role].levels, role: c.role, hero: !!c.hero, edge: layout.edge || 0 }));
}

// Corners [TL, TR, BR, BL] of every card in an outW x outH frame. aspect: { front, back } as height / width.
export function layoutQuads(layout, outW, outH, aspect) {
  const s = Math.min(outW / layout.ref[0], outH / layout.ref[1]);
  const ox = (outW - layout.ref[0] * s) / 2, oy = (outH - layout.ref[1] * s) / 2;
  // Every card flat, in the photo's own units.
  const flat = layout.cards.map((c) => {
    const w = layout.width * (c.size || 1), h = w * aspect[c.role];
    const a = (c.angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
      .map(([u, v]) => [c.cx + u * cos - v * sin, c.cy + u * sin + v * cos]);
  });
  let project = (p) => p;
  if (layout.view) {
    const H = homography(flat[layout.cards.findIndex((c) => c.hero)], layout.view);
    project = ([x, y]) => applyH(H, x, y);
  }
  return layout.cards.map((c, i) => ({
    ...c,
    corners: flat[i].map(project).map(([x, y]) => [ox + x * s, oy + y * s]),
  }));
}
