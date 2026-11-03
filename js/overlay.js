// Caption text, arrows and divider lines drawn over a finished mockup, beside the product (R2).
// Positions are fractions of the output frame, so one spec fits any export size. The wording
// comes from the caller: listing copy never lives in this public repo.
//   { type: 'text', text, at: [x, y] (centre), size (font px as a share of width), colour, weight }
//   { type: 'arrow', from, to, bend (curve as a share of its length, + bows left of travel), colour, width }
//   { type: 'line', from, to, colour, width }

import { pointInConvex } from './geometry.js';
import { FidelityError } from './rules.js';

export const OVERLAY_FONT = 'Poppins';
let fontReady = null;

// The bundled font (fonts/, SIL OFL), so captions render the same on every machine and headless.
export function loadOverlayFont() {
  if (!fontReady) {
    const face = new FontFace(OVERLAY_FONT, `url(${new URL('../fonts/Poppins-Regular.ttf', import.meta.url)})`);
    fontReady = face.load().then((f) => { document.fonts.add(f); });
  }
  return fontReady;
}

const LINE_HEIGHT = 1.3;

function textBox(ctx, el, W, H) {
  const px = el.size * W;
  ctx.font = `${el.weight || 400} ${px}px ${OVERLAY_FONT}, sans-serif`;
  const lines = el.text.split('\n');
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const h = lines.length * px * LINE_HEIGHT;
  const [cx, cy] = [el.at[0] * W, el.at[1] * H];
  return { lines, px, x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, cx };
}

// The curve's control point and its arrowhead's two barbs, in output pixels.
function arrowGeometry(el, W, H) {
  const a = [el.from[0] * W, el.from[1] * H], b = [el.to[0] * W, el.to[1] * H];
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const bend = el.bend || 0;
  const c = [(a[0] + b[0]) / 2 + (dy / len) * bend * len, (a[1] + b[1]) / 2 - (dx / len) * bend * len];
  // Head along the curve's end tangent (control point → tip).
  const tx = b[0] - c[0], ty = b[1] - c[1], tl = Math.hypot(tx, ty) || 1;
  const head = Math.max(8, len * 0.12), spread = 0.5;
  const barb = (s) => [b[0] - head * (tx / tl * Math.cos(spread) - s * ty / tl * Math.sin(spread)), b[1] - head * (ty / tl * Math.cos(spread) + s * tx / tl * Math.sin(spread))];
  return { a, b, c, barbs: [barb(1), barb(-1)] };
}

const bezier = (a, c, b, t) => [0, 1].map((k) => (1 - t) * (1 - t) * a[k] + 2 * (1 - t) * t * c[k] + t * t * b[k]);

// An arrow's tip may reach this far onto the product (share of frame width), so a callout can point at
// the printed surface itself. Everything else an overlay draws stays off it (R2).
export const ARROW_TIP_REACH = 0.03;

// Points that sample everything an element draws: a grid over a text box, points along a curve or line.
// An arrow's points within ARROW_TIP_REACH of its tip are left out: that is the part allowed to touch.
function samplePoints(ctx, el, W, H) {
  if (el.type === 'text') {
    const b = textBox(ctx, el, W, H), pts = [];
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) pts.push([b.x0 + ((b.x1 - b.x0) * i) / 8, b.y0 + ((b.y1 - b.y0) * j) / 8]);
    return pts;
  }
  const g = el.type === 'arrow' ? arrowGeometry(el, W, H) : null;
  const a = g ? g.a : [el.from[0] * W, el.from[1] * H], b = g ? g.b : [el.to[0] * W, el.to[1] * H];
  const c = g ? g.c : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const pts = Array.from({ length: 41 }, (_, i) => bezier(a, c, b, i / 40));
  if (!g) return pts;
  const reach = ARROW_TIP_REACH * W;
  return [...pts, ...g.barbs].filter(([x, y]) => Math.hypot(x - b[0], y - b[1]) > reach);
}

/**
 * Draws overlays onto canvas (in place). quads: the product outlines in output pixels; any overlay
 * point inside one throws a FidelityError, so a caption can never sit on the design.
 */
export function drawOverlays(canvas, overlays, quads = []) {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  for (const el of overlays) {
    const hit = samplePoints(ctx, el, W, H).find(([x, y]) => quads.some((q) => pointInConvex(q, x, y)));
    if (hit) throw new FidelityError(`R2: the ${el.type} overlay${el.text ? ` "${el.text.split('\n')[0]}…"` : ''} would cover the design. Move it.`);
  }
  for (const el of overlays) {
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = el.colour || '#222';
    ctx.lineWidth = (el.width || 0.0025) * W;
    ctx.lineCap = ctx.lineJoin = 'round';
    if (el.type === 'text') {
      const b = textBox(ctx, el, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      b.lines.forEach((l, i) => ctx.fillText(l, b.cx, b.y0 + b.px * LINE_HEIGHT * (i + 0.5)));
    } else if (el.type === 'arrow') {
      const { a, b, c, barbs } = arrowGeometry(el, W, H);
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.quadraticCurveTo(...c, ...b);
      ctx.moveTo(...barbs[0]);
      ctx.lineTo(...b);
      ctx.lineTo(...barbs[1]);
      ctx.stroke();
    } else if (el.type === 'line') {
      ctx.beginPath();
      ctx.moveTo(el.from[0] * W, el.from[1] * H);
      ctx.lineTo(el.to[0] * W, el.to[1] * H);
      ctx.stroke();
    } else {
      ctx.restore();
      throw new Error(`Unknown overlay type ${el.type}`);
    }
    ctx.restore();
  }
  return canvas;
}
