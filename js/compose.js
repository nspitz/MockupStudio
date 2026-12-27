// The compositor: draws the scene, then puts the ORIGINAL design onto the key-colour card.
// Per R2/R5 the design pixels only ever get warped, lit and textured here — nothing else.

import { homography, expandQuad, pointInConvex, bbox, rotateCorners } from './geometry.js';
import { keyCandidates, fillSmallHoles, medianValue, hue, hueDistance } from './keying.js';
import { scaledCanvas, pixels } from './files.js';
import { FidelityError } from './rules.js';

// Half-size copies of the design, so a small card on screen is sampled from a
// level near its size instead of aliasing from the full file.
export function designLevels(canvas) {
  const levels = [canvas];
  let c = canvas;
  while (Math.min(c.width, c.height) > 128) {
    c = scaledCanvas(c, Math.round(c.width / 2), Math.round(c.height / 2));
    levels.push(c);
  }
  return levels;
}

const levelData = new WeakMap();
function dataOf(level) {
  if (!levelData.has(level)) levelData.set(level, pixels(level).data);
  return levelData.get(level);
}

function pickLevel(levels, q) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const full = levels[0];
  const need = Math.max(
    Math.max(d(q[0], q[1]), d(q[3], q[2])) / full.width,
    Math.max(d(q[0], q[3]), d(q[1], q[2])) / full.height,
  );
  let pick = full;
  for (const l of levels) if (l.width / full.width >= need) pick = l;
  return pick;
}

function dilate(mask, w, h, r) {
  const tmp = new Uint8Array(mask.length), out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) {
        if (mask[y * w + k]) { tmp[y * w + x] = 1; break; }
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) {
        if (tmp[k * w + x]) { out[y * w + x] = 1; break; }
      }
    }
  }
  return out;
}

function hash(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// Cardstock: fine grain plus faint horizontal fibres, in paper pixels (5x7 at 300dpi).
// Tied to the design's own coordinates, so it follows the card's perspective. About ±0.5.
export function paperNoise(px, py) {
  const grain = valueNoise(px * 0.7, py * 0.7) - 0.5;
  const fibre = valueNoise(px * 0.03, py * 0.25 + 17.3) - 0.5;
  return grain * 0.6 + fibre * 0.4;
}

// Polyester play surface: an even, direction-free grain, in print pixels (33 in at 300dpi). About ±0.5.
// No regular weave: at listing size one output pixel spans several print pixels, and a weave would moiré.
export function fabricNoise(px, py) {
  return valueNoise(px * 0.5, py * 0.5) - 0.5;
}

// Texture per product, and the print size in pixels its noise is measured in.
export const MATERIALS = {
  paper: { w: 1500, h: 2100, noise: paperNoise },
  fabric: { w: 9900, h: 9900, noise: fabricNoise },
};

/**
 * Renders `crop` of the scene at outW×outH and composites each design onto its card.
 * cards: [{ corners, rotation, keyHue, levels, material }], corners [TL, TR, BR, BL] in scene pixels (a mat's may lie
 * outside the scene), material a MATERIALS key, paper by default.
 * A single card can also be passed flat (corners, rotation, keyHue, levels).
 * Returns { canvas, quads, areas } plus quad / maskArea for the first card.
 */
export function renderComposite({ scene, crop, outW, outH, cards, corners, rotation = 0, keyHue, levels, lighting, texture }) {
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // The scene is upscaled first and the design drawn into it at final size: the design is never upscaled afterwards.
  ctx.drawImage(scene, crop.x, crop.y, crop.w, crop.h, 0, 0, outW, outH);
  const list = (cards || [{ corners, rotation, keyHue, levels }]).filter((c) => c.levels && c.corners);

  // Every card's mask is read from the untouched scene before any design is drawn, so one
  // card's design (a tartan back full of green) can't be mistaken for another card's key.
  const k = outW / crop.w;
  const prepared = list.map((c) => prepareCard(ctx, c, crop, k, outW, outH));
  for (const p of prepared) if (p.box) drawCard(ctx, p, lighting, texture);
  return { canvas: out, quads: prepared.map((p) => p.quad), areas: prepared.map((p) => p.area), quad: prepared[0]?.quad || null, maskArea: prepared[0]?.area || 0 };
}

function prepareCard(ctx, card, crop, k, outW, outH) {
  const quad = rotateCorners(card.corners.map(([x, y]) => [(x - crop.x) * k, (y - crop.y) * k]), card.rotation || 0);
  // Despill reach: 3 scene pixels, so an upscaled scene's edge strip is covered whole.
  const reach = Math.max(3, Math.ceil(3 * k));
  // Keyed pixels count up to GROW past the quad (a corner read a few pixels short), and despill reaches
  // `reach` past those, so the box covers both; it used to stop at `reach` and cut the despill off there.
  const GROW = 3;
  const box = bbox(expandQuad(quad, reach + GROW), outW, outH);
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  if (bw <= 1 || bh <= 1) return { quad, area: 0, box: null };

  const region = ctx.getImageData(box.x0, box.y0, bw, bh);
  const src = region.data;
  const local = quad.map(([x, y]) => [x - box.x0, y - box.y0]);
  const grown = expandQuad(local, GROW);

  // Visibility: key-coloured AND on this card. Anything covering the card (a thumb, the front card) isn't this key colour, so it stays on top.
  const mask = keyCandidates(region, card.keyHue);
  let area = 0;
  for (let y = 0, i = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++, i++) {
      if (mask[i] && !pointInConvex(grown, x + 0.5, y + 0.5)) mask[i] = 0;
      area += mask[i];
    }
  }
  fillSmallHoles(mask, bw, bh, Math.max(4, area * 0.003));
  const medV = medianValue(region, mask);
  // The key's own colour as this scene shows it (mean of the keyed pixels), for unmixing edge pixels in drawCard.
  const keyRef = [0, 0, 0];
  let keyN = 0;
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) if (mask[i]) { keyRef[0] += src[p]; keyRef[1] += src[p + 1]; keyRef[2] += src[p + 2]; keyN++; }
  for (let c = 0; c < 3; c++) keyRef[c] = keyN ? keyRef[c] / keyN : 0;
  const shade = new Uint8Array(mask.length);
  if (card.material === 'fabric') area += growShadow(mask, shade, src, bw, bh, grown, card.keyHue, medV);

  // 1px feather.
  const alpha = new Float32Array(mask.length);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(bh - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) s += mask[yy * bw + Math.min(bw - 1, Math.max(0, x + dx))];
      }
      alpha[y * bw + x] = s / 9;
    }
  }
  return { card, quad, local, box, bw, bh, src, mask, shade, alpha, area, reach, medV, keyRef, k };
}

// Shadows cast on a mat's key colour come out darker and hue-shifted (25-60 degrees off the key), so
// the key test misses them and they'd stay as purple fringes. Grow the mask from the keyed area into
// touching pixels that still lean towards the key and are darker than the mat: those are shadow on the
// mat, and drawCard darkens the design there by their brightness. Red ink on a tile is walled off by
// the ivory tile, and bright pink props aren't darker than the mat, so neither is reached.
export const SHADOW_GROW = { hueTol: 60, minS: 0.15, maxV: 0.9, minV: 0.05 };

function growShadow(mask, shade, src, bw, bh, grown, keyHue, medV, t = SHADOW_GROW) {
  const ok = (i) => {
    const p = i * 4, r = src[p], g = src[p + 1], b = src[p + 2];
    const max = Math.max(r, g, b);
    if (max < t.minV * 255 || max >= t.maxV * medV || (max - Math.min(r, g, b)) / max < t.minS) return false;
    if (hueDistance(hue(r, g, b), keyHue) > t.hueTol) return false;
    const x = i % bw, y = (i / bw) | 0;
    return pointInConvex(grown, x + 0.5, y + 0.5);
  };
  const stack = [];
  for (let i = 0; i < mask.length; i++) if (mask[i]) stack.push(i);
  let added = 0;
  while (stack.length) {
    const i = stack.pop(), x = i % bw;
    for (const j of [x > 0 ? i - 1 : -1, x < bw - 1 ? i + 1 : -1, i - bw, i + bw]) {
      if (j < 0 || j >= mask.length || mask[j] || !ok(j)) continue;
      mask[j] = shade[j] = 1;
      added++;
      stack.push(j);
    }
  }
  return added;
}

function drawCard(ctx, { card, quad, local, box, bw, bh, src, mask, shade, alpha, reach, medV, keyRef, k }, lighting, texture) {
  const { keyHue, levels } = card;
  const region = ctx.getImageData(box.x0, box.y0, bw, bh);
  const base = region.data;
  // A pixel that still holds key colour. The absolute spread (24 levels) keeps out near-black pixels with a
  // faint key cast, such as a phone bezel (22,34,24), whose saturation alone reads high: around a rounded
  // screen the quad's sharp corners reach over the bezel, and those pixels took the design as pink specks.
  const keyTinted = (p) => {
    const sr = src[p], sg = src[p + 1], sb = src[p + 2], smax = Math.max(sr, sg, sb), spread = smax - Math.min(sr, sg, sb);
    return spread >= 24 && spread / smax >= 0.12 && hueDistance(hue(sr, sg, sb), keyHue) <= 60;
  };

  // Card edge (paper only): Gemini fades the key into the table over 2-3 pixels and draws the card's side
  // darker there. Those pixels aren't keyed, so they used to be despilled to a grey rim around the design
  // (worst on light designs in an upscaled scene). Within 4 scene pixels of the card's outline (the outline
  // sits on the soft outer edge, the dark side runs ~3px in from it), a pixel that still holds key colour
  // takes the design at the outline's own anti-aliased coverage, and every edge pixel borrows its lighting
  // from just inside the band, so the dark side doesn't dim the design either. A thumb or another card holds
  // no key colour, so it stays on top.
  const inward = card.material === 'fabric' ? null : edgeBand(local, bw, bh, Math.max(3, 4 * k));
  if (inward) {
    for (let i = 0; i < mask.length; i++) {
      if (inward.from[i] < 0 || alpha[i] >= inward.cov[i] || !keyTinted(i * 4)) continue;
      alpha[i] = inward.cov[i];
    }
  }

  // Despill: within 3 scene pixels of the card, take the key-coloured tint out of the scene's edge pixels.
  // The hue test reads the untouched scene, so a design another card already drew here is left alone.
  // For green and magenta only the key's own channels come down (classic spill suppression), so the
  // blank's dull side edge keeps the table's warm colour instead of turning into a grey line.
  const green = hueDistance(keyHue, 120) < 30, magenta = hueDistance(keyHue, 300) < 30;
  const near = dilate(mask, bw, bh, reach);
  // On a magenta mat, an edge pixel that is part skin (or tile) and part key is unmixed instead: how much
  // key it holds is read from how far its red/blue stand above its green, against the key's own, and
  // warpDesign swaps exactly that share of key for design. Plain suppression turned skin+magenta khaki.
  const unmix = magenta && card.material === 'fabric' ? new Float32Array(mask.length) : null;
  const keySpan = Math.max(1, (keyRef[0] + keyRef[2]) / 2 - keyRef[1]);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    if (!near[i] || alpha[i] >= 1) continue;
    const sr = src[p], sg = src[p + 1], sb = src[p + 2];
    const smax = Math.max(sr, sg, sb);
    if (!smax || (smax - Math.min(sr, sg, sb)) / smax < 0.12 || hueDistance(hue(sr, sg, sb), keyHue) > 70) continue;
    const r = base[p], g = base[p + 1], b = base[p + 2];
    if (green) {
      base[p + 1] = Math.min(g, (r + b) / 2);
      continue;
    }
    if (unmix) {
      unmix[i] = Math.min(1, Math.max(0, ((sr + sb) / 2 - sg) / keySpan));
      continue;
    }
    if (magenta) {
      const excess = Math.max(0, (r + b) / 2 - g);
      base[p] = r - excess;
      base[p + 2] = b - excess;
      continue;
    }
    const max = Math.max(r, g, b);
    const s = max ? (max - Math.min(r, g, b)) / max : 0;
    if (s < 0.12) continue;
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    const t = Math.min(1, (s - 0.12) * 2.5);
    base[p] = r + (gray - r) * t;
    base[p + 1] = g + (gray - g) * t;
    base[p + 2] = b + (gray - b) * t;
  }

  // A mat's grown shadow (growShadow) can be much darker than a card's lighting falloff, so fabric may darken further.
  // A grown shadow pixel is read on the key's own channels (a shadow on magenta keeps a high red, so its
  // brightest channel overstates it), and a shadow only ever darkens: an edge pixel mixing in a lighter
  // object (skin, a tile) must not brighten the design into a halo.
  const floor = card.material === 'fabric' ? 0.25 : 0.55;
  const keyV = green ? (p) => src[p + 1] : magenta ? (p) => (src[p] + src[p + 2]) / 2 : (p) => Math.max(src[p], src[p + 1], src[p + 2]);
  const light = (i) => {
    if (inward && inward.from[i] >= 0 && mask[inward.from[i]] && !shade[inward.from[i]]) i = inward.from[i];
    if (!mask[i]) return 1;
    const p = i * 4;
    if (shade[i]) return 1 + (Math.min(1, Math.max(floor, keyV(p) / medV)) - 1) * lighting;
    const factor = Math.min(1.15, Math.max(floor, Math.max(src[p], src[p + 1], src[p + 2]) / medV));
    return 1 + (factor - 1) * lighting;
  };
  warpDesign(base, bw, bh, local, levels, alpha, light, texture, card.material, unmix, keyRef);
  ctx.putImageData(region, box.x0, box.y0);
}

// Warp: each card pixel looks up where it lands on the design (inverse homography, bilinear),
// times light(i) and the material's texture, blended in by alpha. base is the region's RGBA, written in place.
// unmix (optional): per pixel, the share of key colour (keyRef) in the scene pixel, replaced by design.
function warpDesign(base, bw, bh, local, levels, alpha, light, texture, material = 'paper', unmix = null, keyRef = null) {
  const level = pickLevel(levels, local);
  const lw = level.width, lh = level.height, L = dataOf(level);
  const H = homography(local, [[0, 0], [lw, 0], [lw, lh], [0, lh]]);
  const { w: printW, h: printH, noise } = MATERIALS[material] || MATERIALS.paper;
  const paperX = printW / lw, paperY = printH / lh;
  for (let y = 0, i = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++, i++) {
      const a = alpha[i];
      const s = unmix && a < 1 ? unmix[i] : 0;
      if (a <= 0 && s <= 0) continue;
      const px = x + 0.5, py = y + 0.5;
      const w = H[6] * px + H[7] * py + H[8];
      const u = (H[0] * px + H[1] * py + H[2]) / w;
      const v = (H[3] * px + H[4] * py + H[5]) / w;
      const su = Math.min(lw - 1.0001, Math.max(0, u - 0.5));
      const sv = Math.min(lh - 1.0001, Math.max(0, v - 0.5));
      const x0 = su | 0, y0 = sv | 0, fx = su - x0, fy = sv - y0;
      const i00 = (y0 * lw + x0) * 4, i10 = i00 + 4, i01 = i00 + lw * 4, i11 = i01 + 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;

      let m = light(i);
      if (texture > 0) m *= 1 + texture * noise(su * paperX, sv * paperY);

      const p = i * 4;
      for (let c = 0; c < 3; c++) {
        const d = (L[i00 + c] * w00 + L[i10 + c] * w10 + L[i01 + c] * w01 + L[i11 + c] * w11) * m;
        const scene = s > 0 ? Math.min(255, Math.max(0, base[p + c] + s * (d - keyRef[c]))) : base[p + c];
        base[p + c] = scene * (1 - a) + d * a;
      }
    }
  }
}

// The strip inside the quad's outline, band pixels wide. For each pixel in it: cov, how much of the pixel the
// quad covers (anti-aliased), and from, the index of a pixel just past the band, reached by stepping in along
// the inward normal of every edge it is within the band of (so a corner pixel steps clear of both edges);
// -1 outside the strip, or when that point falls outside the box.
function edgeBand(local, bw, bh, band) {
  const cw = Math.sign((local[1][0] - local[0][0]) * (local[2][1] - local[0][1]) - (local[1][1] - local[0][1]) * (local[2][0] - local[0][0])) || 1;
  const edges = local.map((p, j) => {
    const q = local[(j + 1) % 4], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [p[0], p[1], (cw * (q[0] - p[0])) / len, (cw * (q[1] - p[1])) / len];
  });
  const cov = new Float32Array(bw * bh), from = new Int32Array(bw * bh).fill(-1);
  for (let y = 0, i = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++, i++) {
      let d = Infinity, mx = 0, my = 0;
      for (const [ex, ey, dx, dy] of edges) {
        const e = dx * (y + 0.5 - ey) - dy * (x + 0.5 - ex);
        d = Math.min(d, e);
        if (e < band + 1) { mx -= dy * (band + 1 - e); my += dx * (band + 1 - e); }
      }
      cov[i] = Math.min(1, Math.max(0, d + 0.5));
      if (d <= -0.5 || d >= band) continue;
      const sx = Math.round(x + mx), sy = Math.round(y + my);
      if (sx >= 0 && sy >= 0 && sx < bw && sy < bh) from[i] = sy * bw + sx;
    }
  }
  return { cov, from };
}

// How much of each pixel the quad covers: distance inside its nearest edge, clamped to 0..1 (an anti-aliased edge).
function quadCoverage(local, bw, bh) {
  const cw = Math.sign((local[1][0] - local[0][0]) * (local[2][1] - local[0][1]) - (local[1][1] - local[0][1]) * (local[2][0] - local[0][0])) || 1;
  const edges = local.map((p, j) => {
    const q = local[(j + 1) % 4], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [p[0], p[1], (cw * (q[0] - p[0])) / len, (cw * (q[1] - p[1])) / len];
  });
  const alpha = new Float32Array(bw * bh);
  for (let y = 0, i = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++, i++) {
      let d = Infinity;
      for (const [ex, ey, dx, dy] of edges) d = Math.min(d, dx * (y + 0.5 - ey) - dy * (x + 0.5 - ex));
      alpha[i] = Math.min(1, Math.max(0, d + 0.5));
    }
  }
  return alpha;
}

/**
 * Draws a fixed layout (no scene): cards bottom to top, each with a soft shadow on what is below it.
 * cards: [{ corners, levels, hero, edge }] in output pixels, bottom first (edge: card thickness, see below). The shadow darkens the cards
 * underneath, so it is R5's lighting multiply and follows the Lighting slider.
 * Returns { canvas, quads }.
 */
export function renderLayout({ outW, outH, cards, lighting, texture, background = '#3a3634' }) {
  // R4: other cards may run off the frame, the hero may not.
  for (const c of cards) {
    if (c.hero && c.corners.some(([x, y]) => x < 0 || y < 0 || x > outW || y > outH)) {
      throw new FidelityError('R4: the hero card would be cut by the frame. Check the layout.');
    }
  }
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, outW, outH);
  const unit = Math.hypot(outW, outH) / 1000;
  for (const card of cards) {
    const q = card.corners;
    if (lighting > 0) {
      // The shape is drawn off-canvas and only its shadow is shifted back, so no hard edge shows.
      const far = outW + outH + 1000;
      ctx.save();
      // Light and wide, so it reads as paper lifted off paper rather than an outline (0.7 / 12 drew a hard
      // dark edge round every card); still enough to separate a card from a same-coloured one below it.
      ctx.shadowColor = `rgba(0, 0, 0, ${0.35 * lighting})`;
      ctx.shadowBlur = 28 * unit;
      ctx.shadowOffsetX = far + 4 * unit;
      ctx.shadowOffsetY = 7 * unit;
      ctx.beginPath();
      q.forEach(([x, y], j) => (j ? ctx.lineTo(x - far, y) : ctx.moveTo(x - far, y)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (card.edge > 0) {
      // Card thickness: the same outline moved a little towards the card's own bottom edge and filled with a
      // pale paper colour, so after the card is drawn on top a thin sliver of cardstock shows below it. It is
      // outside the design's outline, so no design pixel is covered (R2, R5).
      const dx = (q[3][0] + q[2][0] - q[0][0] - q[1][0]) / 2, dy = (q[3][1] + q[2][1] - q[0][1] - q[1][1]) / 2;
      const len = Math.hypot(dx, dy) || 1, t = card.edge * unit;
      const shade = 1 - 0.18 * lighting;
      ctx.fillStyle = `rgb(${Math.round(236 * shade)}, ${Math.round(230 * shade)}, ${Math.round(220 * shade)})`;
      ctx.beginPath();
      q.forEach(([x, y], j) => (j ? ctx.lineTo(x + (dx / len) * t, y + (dy / len) * t) : ctx.moveTo(x + (dx / len) * t, y + (dy / len) * t)));
      ctx.closePath();
      ctx.fill();
    }
    const box = bbox(q, outW, outH);
    const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
    if (bw <= 1 || bh <= 1) continue;
    const region = ctx.getImageData(box.x0, box.y0, bw, bh);
    const local = q.map(([x, y]) => [x - box.x0, y - box.y0]);
    warpDesign(region.data, bw, bh, local, card.levels, quadCoverage(local, bw, bh), () => 1, texture);
    ctx.putImageData(region, box.x0, box.y0);
  }
  return { canvas: out, quads: cards.map((c) => c.corners) };
}

// Un-warps the card back to a flat design-sized image, for Compare.
export function flattenCard(composite, quad, dw, dh, maxW = 1600) {
  const s = Math.min(1, maxW / dw);
  const w = Math.round(dw * s), h = Math.round(dh * s);
  const H = homography([[0, 0], [w, 0], [w, h], [0, h]], quad);
  const S = pixels(composite).data, cw = composite.width, ch = composite.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p += 4) {
      const px = x + 0.5, py = y + 0.5;
      const ww = H[6] * px + H[7] * py + H[8];
      const u = Math.min(cw - 1.0001, Math.max(0, (H[0] * px + H[1] * py + H[2]) / ww - 0.5));
      const v = Math.min(ch - 1.0001, Math.max(0, (H[3] * px + H[4] * py + H[5]) / ww - 0.5));
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const i00 = (y0 * cw + x0) * 4, i10 = i00 + 4, i01 = i00 + cw * 4, i11 = i01 + 4;
      for (let c = 0; c < 3; c++) {
        img.data[p + c] = (S[i00 + c] * (1 - fx) + S[i10 + c] * fx) * (1 - fy) + (S[i01 + c] * (1 - fx) + S[i11 + c] * fx) * fy;
      }
      img.data[p + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}
