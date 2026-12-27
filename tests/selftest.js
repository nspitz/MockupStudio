// Synthetic end-to-end checks of the compositing maths. Open tests/selftest.html
// (served over http, not file://); the page title ends up SELFTEST PASS or SELFTEST FAIL.

import { homography, applyH, expandQuad, pointInConvex } from '../js/geometry.js';
import { KEYS, detectRegion, touchesFrame } from '../js/keying.js';
import { findCorners } from '../js/corners.js';
import { detectCards } from '../js/detect.js';
import { designLevels, renderComposite, renderLayout, flattenCard } from '../js/compose.js';
import { LAYOUTS, layoutSize, layoutCards } from '../js/layouts.js';
import { cropFor, cropRect, outputSize } from '../js/export.js';
import { pixels } from '../js/files.js';
import { NAMED, extractColours, chooseKey } from '../js/palette.js';
import { buildPrompt, joinList, MAT_TYPES, buildMatPrompt } from '../js/prompt.js';
import { drawOverlays, loadOverlayFont } from '../js/overlay.js';
import { parsePack, packColours, packProps, standBackdrop } from '../js/pack.js';
import { importLibrary, listDesigns, getDesign } from '../js/library.js';

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// A beige table, a perspective card in the key colour with uneven light, a "thumb" over its bottom edge, and props.
function makeScene(W, H, quad, keyHex, thumb = true) {
  const c = canvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#e8dfd0');
  g.addColorStop(1, '#cfc3ae');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#c0392b';
  x.beginPath(); x.arc(W * 0.1, H * 0.1, 40, 0, 7); x.fill();
  x.fillStyle = '#2e5aa8';
  x.beginPath(); x.arc(W * 0.9, H * 0.9, 50, 0, 7); x.fill();
  const path = () => { x.beginPath(); quad.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); };
  path();
  x.fillStyle = keyHex;
  x.fill();
  x.save();
  path();
  x.clip();
  x.globalCompositeOperation = 'multiply';
  const l = x.createLinearGradient(quad[0][0], quad[0][1], quad[2][0], quad[2][1]);
  l.addColorStop(0, '#ffffff');
  l.addColorStop(1, '#a0a0a0');
  x.fillStyle = l;
  x.fillRect(0, 0, W, H);
  x.restore();
  if (thumb) {
    x.fillStyle = '#d9a383';
    const bx = (quad[2][0] + quad[3][0]) / 2, by = (quad[2][1] + quad[3][1]) / 2;
    x.beginPath(); x.ellipse(bx, by, 45, 70, 0, 0, 7); x.fill();
  }
  return c;
}

function makeDesign(w, h) {
  const c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = '#fbf7f0'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#9b1c2e'; x.fillRect(0, 0, w, h * 0.12);
  x.fillStyle = '#1d4d3a'; x.fillRect(w * 0.1, h * 0.75, w * 0.8, h * 0.05);
  x.fillStyle = '#222';
  x.font = `bold ${Math.round(w * 0.07)}px serif`;
  x.textAlign = 'center';
  x.fillText('123 LINCOLN STREET', w / 2, h * 0.35);
  x.font = `${Math.round(w * 0.05)}px serif`;
  x.fillText('DECEMBER 15 AT 4:30 PM', w / 2, h * 0.48);
  return c;
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// 1. Homography maps the 4 points exactly.
{
  const src = [[0, 0], [600, 0], [600, 840], [0, 840]];
  const dst = [[210, 140], [700, 190], [660, 1010], [170, 960]];
  const H = homography(src, dst);
  const err = Math.max(...src.map((p, i) => dist(applyH(H, ...p), dst[i])));
  check('homography maps corners', err < 1e-6, `max err ${err.toExponential(2)}`);
}

const W = 900, Hh = 1200;
const truth = [[210, 140], [700, 190], [660, 1010], [170, 960]];
const design = makeDesign(600, 840);
const levels = designLevels(design);

for (const [name, hex] of [['green', '#00ff00'], ['magenta', '#ff00ff']]) {
  const scene = makeScene(W, Hh, truth, hex);

  // 2. Detection finds the card's corners despite the thumb and the lighting.
  const img = pixels(scene);
  const region = detectRegion(img, KEYS[name].hue);
  const q = findCorners(region.mask, W, Hh);
  const err = q ? Math.max(...q.map((p, i) => dist(p, truth[i]))) : Infinity;
  check(`${name}: corners within 4px`, err <= 4, `max err ${err.toFixed(2)}px`);

  // 3. With lighting and texture at 0, the flattened card equals the design (R5 neutral).
  const crop = cropFor(W, Hh, 'original', q);
  const size = outputSize(crop);
  const r = renderComposite({ scene, crop, outW: size.w, outH: size.h, corners: q, keyHue: KEYS[name].hue, levels, lighting: 0, texture: 0 });
  check(`${name}: export long side >= 2000`, Math.max(r.canvas.width, r.canvas.height) >= 2000, `${r.canvas.width}x${r.canvas.height}`);
  const flat = flattenCard(r.canvas, r.quad, 600, 840);
  const A = pixels(flat).data, B = pixels(design).data;
  let sum = 0, n = 0;
  for (let y = 6; y < 840 * 0.8; y++) {
    for (let x = 6; x < 594; x++) {
      const p = (y * 600 + x) * 4;
      sum += Math.abs(A[p] - B[p]) + Math.abs(A[p + 1] - B[p + 1]) + Math.abs(A[p + 2] - B[p + 2]);
      n += 3;
    }
  }
  check(`${name}: flattened card matches design`, sum / n < 6, `mean abs diff ${(sum / n).toFixed(2)}/255`);

  // 4. No key colour left visible around the card.
  const D = pixels(r.canvas).data;
  let spill = 0;
  for (let p = 0; p < D.length; p += 4) {
    const [R, G, B2] = [D[p], D[p + 1], D[p + 2]];
    if (name === 'green' ? G > R + 70 && G > B2 + 70 : R > G + 70 && B2 > G + 70 && Math.abs(R - B2) < 60) spill++;
  }
  check(`${name}: no key-colour fringe`, spill <= 30, `${spill} key-coloured pixels`);

  // 5. Default lighting and texture still render.
  const lit = renderComposite({ scene, crop, outW: 900, outH: 1200, corners: q, keyHue: KEYS[name].hue, levels, lighting: 0.8, texture: 0.12 });
  check(`${name}: default render`, lit.maskArea > 1000, `mask ${lit.maskArea}px`);
}

// 6. R4: a crop that can't hold the card throws instead of trimming it.
{
  const tall = [[100, 100], [800, 100], [800, 1100], [100, 1100]];
  let threw = false;
  try { cropFor(W, Hh, '4:3', tall); } catch (e) { threw = /R4/.test(e.message); }
  check('R4: crop that would cut the card throws', threw);
  const c = cropFor(W, Hh, '1:1', truth);
  const inside = truth.every(([x, y]) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
  check('crop that fits keeps the whole card', inside, JSON.stringify(c));
}

// 7. Palette: names known colours, biggest first, and picks the key furthest from them.
function blocks(parts) {
  const c = canvas(200, 200), x = c.getContext('2d');
  let y = 0;
  for (const [rgb, share] of parts) {
    x.fillStyle = `rgb(${rgb.join(',')})`;
    x.fillRect(0, y, 200, 200 * share + 1);
    y += 200 * share;
  }
  return c;
}
const rgbOf = (name) => NAMED.find((n) => n[0] === name).slice(1);
{
  const red = extractColours(blocks([[rgbOf('cream'), 0.6], [rgbOf('deep red'), 0.3], [rgbOf('gold'), 0.1]]));
  const names = red.map((c) => c.name).join(', ');
  check('palette names cream, deep red, gold in order', names === 'cream, deep red, gold', names);
  check('red design gets green key', chooseKey(red) === 'green', chooseKey(red));
  const green = extractColours(blocks([[rgbOf('white'), 0.5], [rgbOf('emerald green'), 0.5]]));
  check('green design gets magenta key', chooseKey(green) === 'magenta', green.map((c) => c.name).join(', '));
  const plain = extractColours(blocks([[rgbOf('white'), 0.7], [rgbOf('black'), 0.3]]));
  check('black and white design gets green key', chooseKey(plain) === 'green');
}

// 8. Prompts carry the type, surface, props, colours and the fixed key-colour rules.
{
  const base = { surface: 'a white linen tablecloth', props: ['a loose silk ribbon', 'silver tinsel'], colours: ['deep red', 'cream'], key: 'green' };
  const main = buildPrompt({ ...base, type: 'main' });
  check('main prompt', main.includes('flat-lay') && main.includes('portrait 3:4') && main.includes('on a white linen tablecloth')
    && main.includes('casually set down: a loose silk ribbon and silver tinsel.') && main.includes('mostly cut off by the frame')
    && main.includes('clearly lopsided') && main.includes('computer-generated') && main.includes('long side vertical')
    && !main.includes('Only a little bare surface')
    && main.includes('passes under, behind or over the card') && main.includes('true real-world size') && main.includes('two thirds of the frame')
    && main.includes('not washed out') && main.includes('palette of deep red and cream') && !main.includes('scatter')
    && main.includes('(#00FF00)') && main.includes('front surface of the card') && main.includes('No text'), main);
  const stand = buildPrompt({ ...base, type: 'stand', key: 'magenta' });
  check('stand prompt', stand.includes('acrylic stand') && stand.includes('(#FF00FF)') && stand.includes('magenta')
    && stand.includes('evenly spaced: a loose silk ribbon and silver tinsel.') && !stand.includes('lopsided'), stand);
  const phone = buildPrompt({ ...base, type: 'phone', props: [] });
  check('phone prompt', phone.includes('smartphone') && phone.includes('ENTIRE phone screen') && phone.includes('on top of the screen')
    && phone.includes('no other props') && !phone.includes('palette'), phone);
  check('list joining', joinList(['a']) === 'a' && joinList(['a', 'b', 'c']) === 'a, b and c');
  check('main prompt is head-on', main.includes('straight-down') && main.includes('square to the frame'), main);
  const party = buildPrompt({ ...base, type: 'stand', backdrop: 'cosy Christmas baby shower' });
  check('stand prompt uses the party', party.includes('a cosy Christmas baby shower heavily blurred far in the background') && !party.includes('{'), party);
  check('stand prompt falls back to "party"', stand.includes('with a party heavily blurred'), stand);
  const scattered = buildPrompt({ ...base, type: 'main', scatter: 'small gold wooden stars' });
  check('scatter: sparse, around the card, never on it', scattered.includes('A sparse scatter of small gold wooden stars lies on the surface around the card, a few pieces only, never on it.'), scattered);
  check('pile has no Gemini prompt (the app lays it out)', buildPrompt({ ...base, type: 'pile' }) === '');
  const partyMain = buildPrompt({ ...base, type: 'main', style: 'party', scatter: 'round paper confetti' });
  check('party main: half-width card, placed big props, scatter amount left to the pack, bright mood, no cosy wording', partyMain.includes('about half of the frame')
    && partyMain.includes('placed where it is described') && partyMain.includes('opposite corners on a diagonal')
    && partyMain.includes('A scatter of round paper confetti lies loosely on the open surface') && partyMain.includes('never in piles') && partyMain.includes('high-key')
    && !partyMain.includes('sparse') && !partyMain.includes('generous') && !partyMain.includes('a few pieces only') && !partyMain.includes('knit stitches') && !partyMain.includes('two thirds')
    && !partyMain.includes('calm and neutral') && !partyMain.includes('{') && partyMain.includes('(#00FF00)'), partyMain);
  const partyStand = buildPrompt({ ...base, type: 'stand', style: 'party', props: ['gold scissors at the bottom left'], scatter: 'tiny gold stars', backdrop: 'open magazines and a cork board' });
  check('party stand: eye level, brass holder, party behind out of focus, no people or balloons, no flat-lay wording', partyStand.includes('eye level')
    && partyStand.includes('brass place-card holder') && partyStand.includes('round golden bokeh from warm string lights: open magazines and a cork board.')
    && partyStand.includes('calm and uncluttered') && partyStand.includes('half of the frame\'s height')
    && partyStand.includes('No people, no balloons and no hanging decorations') && partyStand.includes('cut off by the frame: gold scissors at the bottom left.')
    && partyStand.includes('Only a few pieces of tiny gold stars on the tablecloth') && partyStand.includes('No other bright green objects')
    && !partyStand.includes('flat-lay') && !partyStand.includes('opposite corners') && !partyStand.includes('acrylic') && !partyStand.includes('palette')
    && !partyStand.includes('{') && partyStand.includes('(#00FF00)'), partyStand);
  const partyStandBare = buildPrompt({ ...base, type: 'stand', style: 'party', props: [], backdrop: '' });
  check('party stand: falls back to a plain party table, not the word "party"', partyStandBare.includes('string lights: a few glasses of sparkling wine') && !partyStandBare.includes('{'), partyStandBare);
  const crowded = buildPrompt({ ...base, type: 'stand', style: 'party', props: ['prop one', 'prop two', 'prop three'], backdrop: '' });
  check('party stand: at most two foreground props', crowded.includes('prop one and prop two') && !crowded.includes('prop three'), crowded);
  const pk = parsePack(JSON.stringify({ props: ['a'], party: 'P', standProps: ['s'], standBackdrop: 'SB' }));
  check('pack: Stand takes standProps and standBackdrop, falling back to props and party', packProps(pk, 'stand')[0] === 's' && packProps(pk, 'main')[0] === 'a'
    && standBackdrop(pk) === 'SB' && standBackdrop(parsePack(JSON.stringify({ props: ['a'], party: 'P' }))) === 'P');
  const partyPhone = buildPrompt({ ...base, type: 'phone', style: 'party' });
  check('party phone: party props around the phone, cosy ring wording gone', partyPhone.includes('passes under, behind or over the phone')
    && partyPhone.includes('high-key') && !partyPhone.includes('sit close around') && !partyPhone.includes('{'), partyPhone);
  const frameMain = buildPrompt({ ...base, type: 'main', style: 'frame', scatter: 'round paper confetti' });
  check('frame main: two-thirds card, border on all four sides, warm mood, no scatter, no party or cosy wording', frameMain.includes('two thirds')
    && frameMain.includes('on all four sides') && frameMain.includes('no empty corner') && frameMain.includes('golden glow')
    && !frameMain.includes('confetti') && !frameMain.includes('opposite corners') && !frameMain.includes('high-key')
    && !frameMain.includes('lopsided') && !frameMain.includes('calm and neutral') && !frameMain.includes('{'), frameMain);
  const framePhone = buildPrompt({ ...base, type: 'phone', style: 'frame' });
  check('frame phone: border around the phone', framePhone.includes('around the phone on all four sides')
    && framePhone.includes('passes under, behind or over the phone') && !framePhone.includes('{'), framePhone);
  const frameHand = buildPrompt({ ...base, type: 'hand', style: 'frame', backdrop: '' });
  check('frame hand: still prop-free', !frameHand.includes('silk ribbon') && !frameHand.includes('all four sides'), frameHand);
  const pairMain = buildPrompt({ ...base, type: 'main', style: 'frame', mainLayout: 'pair', scatter: 'round paper confetti' });
  check('pair main: square, two keyed cards overlapping, props one corner and one side, calm mood, no scatter or frame wording',
    pairMain.includes('square 1:1') && pairMain.includes('two blank 5x7') && pairMain.includes('front card is one flat, solid pure chroma-key green')
    && pairMain.includes('back card is one flat, solid pure chroma-key magenta') && pairMain.includes('top right corner and down the right edge')
    && pairMain.includes('no props at all') && pairMain.includes('calm and neutral') && !pairMain.includes('all four sides')
    && !pairMain.includes('confetti') && !pairMain.includes('{'), pairMain);
  const pairStand = buildPrompt({ ...base, type: 'stand', style: 'frame', mainLayout: 'pair' });
  check('pair leaves other shots alone', pairStand.includes('on all four sides') && !pairStand.includes('two blank'), pairStand);
  check('no style keeps the cosy wording', !main.includes('high-key') && !stand.includes('high-key') && main.includes('calm and neutral') && !main.includes('{'), main);
  const hand = buildPrompt({ ...base, type: 'hand', backdrop: '' });
  check('hand prompt: landscape, fanned wide, front green, back magenta, wall fallback, no props', hand.includes('landscape 4:3')
    && hand.includes('fanned apart as wide as a natural one-handed hold allows') && hand.includes('all four of its corners are visible')
    && hand.includes('front card is one flat, solid pure chroma-key green')
    && hand.includes('back card is one flat, solid pure chroma-key magenta') && hand.includes('a plain warm off-white wall')
    && hand.includes('thumb') && !hand.includes('silk ribbon') && !hand.includes('{'), hand);
  const one = buildPrompt({ ...base, type: 'hand', backdrop: '', handCards: 1 });
  check('hand prompts: manicure and rings, one card and two', [hand, one].every((p) => p.includes('manicure') && p.includes('gold rings')), one);
}

// 9. Props pack: parses a pack, rejects junk with a readable message, names known colours.
{
  const p = parsePack('{"name":"Lace","surface":"a cream linen cloth","props":["a red velvet ribbon"," ",""],"scatter":" gold stars ","party":"Christmas shower","colours":["Deep red","not-a-colour"]}');
  check('pack parses and drops blank props', p.name === 'Lace' && p.props.length === 1 && p.wall === '' && p.party === 'Christmas shower' && p.scatter === 'gold stars', JSON.stringify(p));
  const m = parsePack('{"props":["a red velvet ribbon"],"mainProps":["a thin red ribbon",""]}');
  check('mainProps: Main only, others fall back to props', packProps(m, 'main')[0] === 'a thin red ribbon' && m.mainProps.length === 1
    && packProps(m, 'stand')[0] === 'a red velvet ribbon' && packProps(p, 'main')[0] === 'a red velvet ribbon', JSON.stringify(m));
  const st = parsePack('{"props":["a"],"style":"party"}');
  check('pack style: party and frame kept, anything else is the default', st.style === 'party' && p.style === ''
    && parsePack('{"props":["a"],"style":"frame"}').style === 'frame'
    && parsePack('{"props":["a"],"mainLayout":"pair"}').mainLayout === 'pair' && p.mainLayout === ''
    && parsePack('{"props":["a"],"mainSurface":" a knit sweater "}').mainSurface === 'a knit sweater' && p.mainSurface === ''
    && parsePack('{"props":["a"],"style":"PARTY!"}').style === '', JSON.stringify(st));
  const cs = packColours(p);
  check('pack colours: known name gets rgb, unknown does not', !!cs[0].rgb && cs[1].rgb === null, JSON.stringify(cs));
  const err = (t) => { try { parsePack(t); return ''; } catch (e) { return e.message; } };
  check('pack rejects bad JSON and missing props', /valid JSON/.test(err('{nope')) && /props/.test(err('{"name":"x"}')) && /object/.test(err('[1]')));
}

// 10. Hand shot: a green front card over a magenta back card, which shows in three separate
// pieces around it, plus a thumb on the front. The back design is full of key-range green.
{
  const backQ = [[170, 430], [510, 270], [740, 745], [400, 905]];
  const frontQ = [[340, 355], [700, 355], [700, 870], [340, 870]];
  const c = canvas(W, Hh), x = c.getContext('2d');
  x.fillStyle = '#e6ded3';
  x.fillRect(0, 0, W, Hh);
  const card = (q, hex) => {
    const path = () => { x.beginPath(); q.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); };
    path();
    x.fillStyle = hex;
    x.fill();
    x.save();
    path();
    x.clip();
    x.globalCompositeOperation = 'multiply';
    const l = x.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
    l.addColorStop(0, '#ffffff');
    l.addColorStop(1, '#b0b0b0');
    x.fillStyle = l;
    x.fillRect(0, 0, W, Hh);
    x.restore();
  };
  card(backQ, '#ff00ff');
  card(frontQ, '#00ff00');
  x.fillStyle = '#d9a383';
  x.beginPath(); x.ellipse(620, 850, 45, 70, 0, 0, 7); x.fill();

  const back = canvas(600, 840), bx = back.getContext('2d');
  bx.fillStyle = '#50a060'; bx.fillRect(0, 0, 600, 840);
  bx.fillStyle = '#fbf7f0';
  for (let i = 0; i < 6; i++) bx.fillRect(i * 100 + 30, 0, 30, 840);
  bx.fillStyle = '#7a1f3d'; bx.fillRect(0, 380, 600, 80);

  const img = pixels(c);
  const largest = findCorners(detectRegion(img, KEYS.magenta.hue).mask, W, Hh);
  const found = detectCards(img);
  const merged = found.cards.find((k) => k.role === 'back')?.corners;
  const front = found.cards.find((k) => k.role === 'front')?.corners;
  const errOf = (q) => (q ? Math.max(...q.map((p, i) => dist(p, backQ[i]))) : Infinity);
  check('hand: two cards found', found.found && found.cards.length === 2, found.cards.map((k) => k.role).join(', '));
  check('hand: back corners from merged pieces within 4px', errOf(merged) <= 4, `merged ${errOf(merged).toFixed(2)}px, largest piece only ${errOf(largest).toFixed(0)}px`);
  const fErr = front ? Math.max(...front.map((p, i) => dist(p, frontQ[i]))) : Infinity;
  check('hand: front corners within 4px despite the thumb', fErr <= 4, `${fErr.toFixed(2)}px`);

  const crop = cropFor(W, Hh, 'original', [...front, ...merged]);
  const size = outputSize(crop);
  const cards = [
    { corners: front, keyHue: KEYS.green.hue, levels },
    { corners: merged, keyHue: KEYS.magenta.hue, levels: designLevels(back) },
  ];
  const r = renderComposite({ scene: c, crop, outW: size.w, outH: size.h, cards, lighting: 0, texture: 0 });
  const D = pixels(r.canvas).data;
  let g = 0, m = 0;
  for (let p = 0; p < D.length; p += 4) {
    if (D[p] < 60 && D[p + 2] < 60 && D[p + 1] > 150) g++;
    if (D[p] > 150 && D[p + 2] > 150 && D[p + 1] < 60) m++;
  }
  check('hand: no green or magenta key left', g <= 30 && m <= 30, `${g} green, ${m} magenta`);

  const flatF = flattenCard(r.canvas, r.quads[0], 600, 840);
  const A = pixels(flatF).data, B = pixels(design).data;
  let sum = 0, n = 0;
  for (let y = 6; y < 840 * 0.7; y++) {
    for (let xx = 6; xx < 594; xx++) {
      const p = (y * 600 + xx) * 4;
      sum += Math.abs(A[p] - B[p]) + Math.abs(A[p + 1] - B[p + 1]) + Math.abs(A[p + 2] - B[p + 2]);
      n += 3;
    }
  }
  check('hand: front matches its design', sum / n < 6, `mean abs diff ${(sum / n).toFixed(2)}/255`);

  // The back only where it shows: map each flat pixel into the export and skip what's behind the front card.
  const flatB = flattenCard(r.canvas, r.quads[1], 600, 840);
  const FB = pixels(flatB).data, BB = pixels(back).data;
  const toOut = homography([[0, 0], [600, 0], [600, 840], [0, 840]], r.quads[1]);
  const frontOut = expandQuad(r.quads[0], 2 * size.w / W);
  const edge = expandQuad(r.quads[1], -3 * size.w / W);
  sum = 0; n = 0;
  for (let y = 0; y < 840; y += 2) {
    for (let xx = 0; xx < 600; xx += 2) {
      const [ox, oy] = applyH(toOut, xx + 0.5, y + 0.5);
      if (pointInConvex(frontOut, ox, oy) || !pointInConvex(edge, ox, oy)) continue;
      const p = (y * 600 + xx) * 4;
      sum += Math.abs(FB[p] - BB[p]) + Math.abs(FB[p + 1] - BB[p + 1]) + Math.abs(FB[p + 2] - BB[p + 2]);
      n += 3;
    }
  }
  check('hand: visible back matches its design', n > 3000 && sum / n < 6, `mean abs diff ${(sum / n).toFixed(2)}/255 over ${n / 3} px`);
}

// 11. A hand covering a corner: the visible parts of the two edges, extended, give the hidden corner.
{
  const q = [[200, 180], [660, 230], [630, 900], [170, 860]];
  for (const [label, cx, cy] of [['bottom-left', 175, 860], ['top-right', 660, 232]]) {
    const scene = makeScene(W, Hh, q, '#00ff00', false);
    const x = scene.getContext('2d');
    x.fillStyle = '#d9a383';
    x.beginPath(); x.ellipse(cx, cy, 70, 60, 0.4, 0, 7); x.fill();
    const found = findCorners(detectRegion(pixels(scene), KEYS.green.hue).mask, W, Hh);
    const err = found ? Math.max(...found.map((p, i) => dist(p, q[i]))) : Infinity;
    check(`hidden ${label} corner found within 4px`, err <= 4, `max err ${err.toFixed(2)}px`);
  }
}

// 12. Four fanned key cards, stacked green, magenta, green, magenta from the bottom. Each card
// but the top one has a corner hidden under the next, and the edge hiding it is a long straight line.
{
  const truth = [
    ['front', [[80, 322], [335, 190], [523, 557], [268, 689]]],
    ['back', [[385, 205], [678, 232], [645, 640], [352, 613]]],
    ['front', [[540, 307], [806, 410], [658, 800], [392, 697]]],
    ['back', [[520, 570], [773, 677], [612, 1048], [359, 941]]],
  ];
  const c = canvas(W, Hh), x = c.getContext('2d');
  x.fillStyle = '#efece6';
  x.fillRect(0, 0, W, Hh);
  for (const [role, q] of truth) {
    x.beginPath(); q.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath();
    x.fillStyle = role === 'front' ? '#00ff00' : '#ff00ff';
    x.fill();
  }
  const found = detectCards(pixels(c));
  check('four-card scene: 4 cards found, 2 fronts and 2 backs', found.cards.length === 4 && found.cards.filter((k) => k.role === 'front').length === 2,
    found.cards.map((k) => k.role).join(', '));
  // Match each truth card to the found card of the same role nearest its centre.
  const centre = (q) => [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4];
  const errs = truth.map(([role, q]) => {
    const [cx, cy] = centre(q);
    const k = found.cards.filter((f) => f.role === role).sort((a, b) => dist(centre(a.corners), [cx, cy]) - dist(centre(b.corners), [cx, cy]))[0];
    return k ? Math.max(...k.corners.map((p, i) => dist(p, q[i]))) : Infinity;
  });
  check('four-card scene: every card within 4px, hidden corners included', errs.every((e) => e <= 4), errs.map((e) => `${e.toFixed(1)}px`).join(', '));
}

// 13. Saved designs: a library file imports into IndexedDB, lists, loads back as images, and a
// re-import replaces by slug instead of adding a duplicate.
{
  const png = (hex) => {
    const c = canvas(14, 20), x = c.getContext('2d');
    x.fillStyle = hex; x.fillRect(0, 0, 14, 20);
    return c.toDataURL('image/png');
  };
  const lib = (name) => new File([JSON.stringify({
    format: 'mockup-studio-library', version: 1,
    designs: [{ slug: 'selftest-design', name, front: png('#aa2233'), back: png('#223388'), pack: { name, props: ['a red ribbon'], surface: 'a linen cloth' } }],
  })], 'mockup-library.json', { type: 'application/json' });
  const first = await importLibrary(lib('Selftest A'));
  await importLibrary(lib('Selftest B'));
  const listed = (await listDesigns()).filter((d) => d.slug === 'selftest-design');
  const d = await getDesign('selftest-design');
  const bmp = d && await createImageBitmap(d.front);
  check('library: imports, replaces by slug, keeps images and pack', first.count === 1 && listed.length === 1 && listed[0].name === 'Selftest B'
    && bmp?.width === 14 && d.back instanceof Blob && d.pack?.props[0] === 'a red ribbon', `kept=${first.kept}, listed=${JSON.stringify(listed)}`);
  let rejected = '';
  try { await importLibrary(new File(['{"format":"other"}'], 'x.json')); } catch (e) { rejected = e.message; }
  check('library: rejects a file that is not a library', /library file/.test(rejected), rejected);
}

// 15. Wide-fan hand: the back card's bottom-left corner is hidden under the front card, and the thumb
// on the front card sits inside that hidden part. The thumb must count as covered, not as bare wall.
{
  const backQ = [[600, 100], [950, 250], [760, 730], [410, 580]];
  const frontQ = [[160, 180], [560, 140], [600, 680], [200, 720]];
  const c = canvas(1200, 900), x = c.getContext('2d');
  x.fillStyle = '#e6ded3';
  x.fillRect(0, 0, 1200, 900);
  for (const [q, hex] of [[backQ, '#ff00ff'], [frontQ, '#00ff00']]) {
    x.beginPath(); q.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath();
    x.fillStyle = hex;
    x.fill();
  }
  x.fillStyle = '#d9a383';
  x.beginPath(); x.ellipse(520, 600, 40, 90, 0, 0, 7); x.fill();
  const back = detectCards(pixels(c)).cards.find((k) => k.role === 'back')?.corners;
  const err = back ? Math.max(...back.map((p, i) => dist(p, backQ[i]))) : Infinity;
  check('wide-fan hand: back corner under the front card found despite the thumb', err <= 4, `${err.toFixed(1)}px`);
}

// 15b. A real Hand scene at half size (2026-12-27): the back card leans 17°, its bottom-left is under the
// front card, and the thumb and fingers cover its bottom edge. It was read with a vertical left edge along
// the front card, so its design fanned out and the uncovered key went grey. A held card stays rectangular.
{
  const backQ = [[624, 140.5], [969.5, 243], [818.5, 733], [473, 630.5]];
  const frontQ = [[196, 174], [564.5, 135], [616.5, 643], [252.5, 685.5]];
  const c = canvas(1200, 900), x = c.getContext('2d');
  x.fillStyle = '#e6ded3';
  x.fillRect(0, 0, 1200, 900);
  for (const [q, hex] of [[backQ, '#ff00ff'], [frontQ, '#00ff00']]) {
    x.beginPath(); q.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath();
    x.fillStyle = hex;
    x.fill();
  }
  x.fillStyle = '#d9a383';
  x.beginPath(); x.ellipse(560, 625, 32, 70, -0.3, 0, 7); x.fill();
  x.beginPath(); x.ellipse(610, 705, 75, 55, 0, 0, 7); x.fill();
  const back = detectCards(pixels(c)).cards.find((k) => k.role === 'back')?.corners;
  const err = back ? Math.max(...back.slice(0, 3).map((p, i) => dist(p, backQ[i]))) : Infinity;
  const hidden = back ? dist(back[3], backQ[3]) : Infinity;
  check('leaning back card: visible corners within 6px, hidden corner within 12px', err <= 6 && hidden <= 12,
    back ? `${JSON.stringify(back.map((p) => p.map(Math.round)))}, visible ${err.toFixed(1)}px, hidden ${hidden.toFixed(1)}px` : 'no back card');
}

// 14. Pile layouts (the close-up Pile and the classic one): cards cover the whole frame, the hero is whole and
// matches its design, and a layout that would cut the hero throws (R4).
for (const [name, expect] of [['pile', { n: 7, backs: 0, edge: true }], ['pileClassic', { n: 12, backs: 4, edge: false }]]) {
  const lay = LAYOUTS[name];
  const { w, h } = layoutSize(lay);
  const backD = canvas(600, 840), bx = backD.getContext('2d');
  bx.fillStyle = '#8a1c24'; bx.fillRect(0, 0, 600, 840);
  bx.fillStyle = '#c4d4f0';
  for (let i = 0; i < 6; i++) bx.fillRect(i * 100 + 40, 0, 24, 840);
  const designs = { front: { design, levels }, back: { design: backD, levels: designLevels(backD) } };
  const cards = layoutCards(lay, w, h, designs);
  const last = cards.length - 1;
  check(`${name} layout: 4:3 at 2000px, ${expect.n} cards, hero last and whole`, w === 2000 && h === 1500 && cards.length === expect.n && cards[last].hero
    && cards[last].corners.every(([x, y]) => x >= 0 && y >= 0 && x <= w && y <= h), `${w}x${h}, ${cards.length} cards`);
  const backs = cards.filter((c) => c.role === 'back').length;
  check(`${name} layout: ${expect.backs ? 'fronts and backs mixed' : 'fronts only'}, some cards run off the frame`,
    (expect.backs ? backs >= expect.backs : backs === 0) && cards.some((c) => c.corners.some(([x, y]) => x < 0 || y < 0 || x > w || y > h)), `${backs} backs`);
  check(`${name} layout: card thickness ${expect.edge ? 'on' : 'off'}`, cards.every((c) => (c.edge > 0) === expect.edge));

  const r = renderLayout({ outW: w, outH: h, cards, lighting: 0, texture: 0, background: '#00ff00' });
  const D = pixels(r.canvas).data;
  let bare = 0;
  for (let p = 0; p < D.length; p += 4) if (D[p + 1] > 200 && D[p] < 60 && D[p + 2] < 60) bare++;
  check(`${name} layout: no background showing anywhere`, bare === 0, `${bare} background pixels`);

  const flat = flattenCard(r.canvas, r.quads[last], 600, 840);
  const A = pixels(flat).data, B = pixels(design).data;
  let sum = 0, n = 0;
  for (let y = 6; y < 834; y++) {
    for (let x = 6; x < 594; x++) {
      const p = (y * 600 + x) * 4;
      sum += Math.abs(A[p] - B[p]) + Math.abs(A[p + 1] - B[p + 1]) + Math.abs(A[p + 2] - B[p + 2]);
      n += 3;
    }
  }
  check(`${name} layout: hero matches its design edge to edge`, sum / n < 6, `mean abs diff ${(sum / n).toFixed(2)}/255`);

  const lit = renderLayout({ outW: w, outH: h, cards, lighting: 0.8, texture: 0.12 });
  check(`${name} layout: default render with shadows`, lit.canvas.width === w, `${lit.canvas.width}x${lit.canvas.height}`);

  // Move the hero 400 units left, off the frame; the close-up's `view` pins where the hero lands, so it moves too.
  let threw = '';
  const shift = (p) => [p[0] - 400, p[1]];
  const off = { ...lay, view: lay.view && lay.view.map(shift), cards: lay.cards.map((c) => (c.hero ? { ...c, cx: c.cx - 400 } : c)) };
  try { renderLayout({ outW: w, outH: h, cards: layoutCards(off, w, h, designs), lighting: 0, texture: 0 }); } catch (e) { threw = e.message; }
  check(`R4 (${name}): a layout that would cut the hero throws`, /R4/.test(threw), threw);
}

// 16. Mat prompts: magenta key always, the 33 in mat, shared shots carry nothing design-specific.
{
  const pack = { surface: 'a pale oak table', props: ['a clear acrylic mahjong rack', 'a glass of cocoa'], flowers: 'white anemones', colours: ['icy blue', 'silver'], backdrop: 'a winter wonderland party' };
  const all = Object.keys(MAT_TYPES).map((type) => [type, buildMatPrompt({ type, ...pack })]);
  check('mat prompts: magenta key, 33 in mat, no green key, no placeholders', all.every(([, p]) => p.includes('(#FF00FF)') && p.includes('33 x 33 inch')
    && !p.includes('#00FF00') && !p.includes('{') && p.includes('No other magenta')), all.filter(([, p]) => p.includes('{') || !p.includes('#FF00FF')).map(([t]) => t).join(', '));
  check('mat prompts: kitchen and corner are shared', Object.keys(MAT_TYPES).filter((t) => MAT_TYPES[t].shared).join(',') === 'mat-table,mat-corner');
  const p = Object.fromEntries(all);
  check('mat main: square, tiles top right, flowers top left', p['mat-main'].includes('square 1:1') && p['mat-main'].includes('top-right corner')
    && p['mat-main'].includes('top-left corner of the frame, barely seen: a small scatter of about ten loose fallen petals of white anemones,') && p['mat-main'].includes('on a pale oak table')
    && p['mat-main'].includes('No whole flowers, stems'), p['mat-main']);
  check('mat hands: props around, nude nails, palette', p['mat-hands'].includes('a clear acrylic mahjong rack and a glass of cocoa') && p['mat-hands'].includes('nude nail')
    && p['mat-hands'].includes('palette of icy blue and silver') && p['mat-hands'].includes('No prop lies on the mat'), p['mat-hands']);
  check('mat held: plain wall, only a hint of the party, straight edges, fallback', p['mat-held'].includes('subtle hint of a winter wonderland party shows')
    && p['mat-held'].includes('plain, softly lit warm off-white wall') && p['mat-held'].includes('dead straight')
    && buildMatPrompt({ type: 'mat-held' }).includes('subtle hint of a party shows'), p['mat-held']);
  check('mat bag: whole mat, storage bag, no flowers even when the pack has them', p['mat-bag'].includes('fully visible') && p['mat-bag'].includes('drawstring bag') && !p['mat-bag'].includes('petals of') && !p['mat-bag'].includes('white anemones') && p['mat-bag'].includes('no petals, flowers or leaves'), p['mat-bag']);
  check('mat shared prompts ignore the pack', p['mat-table'] === buildMatPrompt({ type: 'mat-table' }) && p['mat-corner'] === buildMatPrompt({ type: 'mat-corner' }));
  check('mat card: optional, not shared, right corner on marble, nothing on the mat', MAT_TYPES['mat-card'].optional && !MAT_TYPES['mat-card'].shared
    && Object.keys(MAT_TYPES).filter((t) => MAT_TYPES[t].optional).join(',') === 'mat-card'
    && p['mat-card'].includes('near right corner') && p['mat-card'].includes('Only that ONE corner') && p['mat-card'].includes('white marble') && p['mat-card'].includes('Nothing lies on the mat'), p['mat-card']);

  const rules = parsePack('{"name":"Rules","product":"mat","props":["a rack"],"extraShots":[" card ",""]}');
  check('pack: mat extraShots trimmed, empty by default', rules.extraShots.join(',') === 'card'
    && parsePack('{"product":"mat","props":["a rack"]}').extraShots.length === 0, JSON.stringify(rules.extraShots));
  const mat = parsePack('{"name":"Ornaments","product":"mat","surface":"oak","props":["a rack"],"flowers":" white roses "}');
  const shared = parsePack('{"name":"Shared","product":"mat","shared":true}');
  const card = parsePack('{"props":["a ribbon"],"shared":true}');
  check('pack: mat fields, shared mat needs no props, cards stay cards', mat.product === 'mat' && !mat.shared && mat.flowers === 'white roses'
    && shared.shared && shared.props.length === 0 && card.product === 'card' && !card.shared, JSON.stringify([mat, shared, card]));
}

// 17. A mat that runs off the frame: refused unless its corners are set by hand, and with them the part
// that shows is the design, unsqueezed. Crops may cut a mat, never a card.
{
  const S = 900;
  const matQ = [[-300, 180], [620, 140], [700, 820], [-260, 860]];
  const scene = makeScene(S, S, matQ, '#ff00ff', false);
  const region = detectRegion(pixels(scene), KEYS.magenta.hue);
  const inside = detectRegion(pixels(makeScene(S, S, truth.map(([x, y]) => [x, y * 0.7]), '#ff00ff', false)), KEYS.magenta.hue);
  check('touchesFrame: a cut mat yes, a whole card no', touchesFrame(region.mask, S, S) && !touchesFrame(inside.mask, S, S));

  const matDesign = makeDesign(600, 600);
  const crop = cropRect(S, S, { x: 0, y: 0, w: 1, h: 1 }, matQ, true);
  const size = outputSize(crop);
  const r = renderComposite({ scene, crop, outW: size.w, outH: size.h, lighting: 0, texture: 0,
    cards: [{ corners: matQ, keyHue: KEYS.magenta.hue, levels: designLevels(matDesign), material: 'fabric' }] });
  const k = size.w / S;
  const toOut = homography([[0, 0], [600, 0], [600, 600], [0, 600]], r.quads[0]);
  const edge = expandQuad(r.quads[0], -3 * k);
  const O = pixels(r.canvas).data, M = pixels(matDesign).data;
  let sum = 0, n = 0;
  for (let y = 0; y < 600; y += 2) {
    for (let x = 0; x < 600; x += 2) {
      const [ox, oy] = applyH(toOut, x + 0.5, y + 0.5);
      if (ox < 3 || oy < 3 || ox >= size.w - 3 || oy >= size.h - 3 || !pointInConvex(edge, ox, oy)) continue;
      const op = ((oy | 0) * size.w + (ox | 0)) * 4, mp = (y * 600 + x) * 4;
      sum += Math.abs(O[op] - M[mp]) + Math.abs(O[op + 1] - M[mp + 1]) + Math.abs(O[op + 2] - M[mp + 2]);
      n += 3;
    }
  }
  check('off-frame mat: visible part matches the design under its true corners', n > 6000 && sum / n < 8, `mean abs diff ${(sum / n).toFixed(2)}/255 over ${n / 3} px`);
  const fabric = renderComposite({ scene, crop, outW: size.w, outH: size.h, lighting: 0, texture: 0.06,
    cards: [{ corners: matQ, keyHue: KEYS.magenta.hue, levels: designLevels(matDesign), material: 'fabric' }] });
  const F = pixels(fabric.canvas).data;
  let moved = 0;
  for (let p = 0; p < F.length; p += 4) if (F[p] !== O[p]) moved++;
  check('fabric texture renders', moved > 1000, `${moved} pixels changed`);

  let cardCut = '', outside = '';
  try { cropRect(S, S, { x: 0.3, y: 0, w: 0.7, h: 1 }, truth); } catch (e) { cardCut = e.message; }
  try { cropRect(S, S, { x: 0.5, y: 0, w: 0.7, h: 1 }, matQ, true); } catch (e) { outside = e.message; }
  const cut = cropRect(S, S, { x: 0.25, y: 0, w: 0.75, h: 1 }, matQ, true);
  check('cropRect: cuts a mat, refuses to cut a card, refuses a crop outside the scene', /R4/.test(cardCut) && /outside/.test(outside) && cut.x === 225 && cut.w === 675, `${cardCut} | ${outside}`);
}

// 18. Overlays: caption text and arrows draw beside the product and are refused on it (R2).
{
  await loadOverlayFont();
  const c = canvas(1000, 1000), x = c.getContext('2d');
  x.fillStyle = '#e8e2d8';
  x.fillRect(0, 0, 1000, 1000);
  const quad = [[0, 0], [600, 0], [600, 600], [0, 600]];
  const before = pixels(c).data.slice();
  drawOverlays(c, [
    { type: 'text', text: 'Includes a\nstorage bag!', at: [0.3, 0.8], size: 0.04 },
    { type: 'arrow', from: [0.45, 0.85], to: [0.7, 0.9], bend: 0.2 },
    { type: 'line', from: [0.8, 0.7], to: [0.8, 0.95] },
  ], [quad]);
  const after = pixels(c).data;
  let changed = 0, onQuad = 0;
  for (let p = 0, i = 0; p < after.length; p += 4, i++) {
    if (after[p] === before[p]) continue;
    changed++;
    if (pointInConvex(quad, (i % 1000) + 0.5, ((i / 1000) | 0) + 0.5)) onQuad++;
  }
  check('overlays draw text, arrow and line beside the product only', changed > 2000 && onQuad === 0, `${changed} px drawn, ${onQuad} on the product`);
  const refused = (el) => { try { drawOverlays(canvas(1000, 1000), [el], [quad]); return ''; } catch (e) { return e.message; } };
  check('overlays on the product are refused (R2)', /R2/.test(refused({ type: 'text', text: 'on it', at: [0.3, 0.3], size: 0.04 }))
    && /R2/.test(refused({ type: 'arrow', from: [0.8, 0.8], to: [0.5, 0.5] })) && refused({ type: 'text', text: 'beside', at: [0.8, 0.8], size: 0.04 }) === '');
  // The quad's edge is x = 600 px: a tip 2% onto it passes, a tip 6% onto it is refused.
  const tipIn = refused({ type: 'arrow', from: [0.85, 0.3], to: [0.58, 0.3] }), tipDeep = refused({ type: 'arrow', from: [0.85, 0.3], to: [0.54, 0.3] });
  check('an arrow tip may just reach onto the product, not further (R2)', tipIn === '' && /R2/.test(tipDeep), `${tipIn || 'ok'} | ${tipDeep || 'ok'}`);
}

// 19. Mat shadows: a dark, hue-shifted shadow touching the key becomes darkened design (fabric only);
// red ink walled in by an ivory tile and a bright pink prop on the mat are left alone.
{
  const S = 400, sc = canvas(S, S), x = sc.getContext('2d');
  x.fillStyle = '#e8e2d8'; x.fillRect(0, 0, S, S);
  x.fillStyle = '#ff00ff'; x.fillRect(40, 40, 320, 320);
  x.fillStyle = 'rgb(240,232,215)'; x.fillRect(150, 150, 80, 60); // tile
  x.fillStyle = 'rgb(200,16,46)'; x.fillRect(170, 165, 40, 30); // red ink on it
  x.fillStyle = 'rgb(150,60,100)'; x.fillRect(150, 210, 80, 20); // its shadow: 33 degrees off magenta, dark
  x.fillStyle = 'rgb(255,150,200)'; x.fillRect(60, 60, 40, 40); // a bright pink prop
  const dz = canvas(300, 300), dx = dz.getContext('2d');
  dx.fillStyle = 'rgb(40,120,200)'; dx.fillRect(0, 0, 300, 300);
  const run = (material) => pixels(renderComposite({ scene: sc, crop: { x: 0, y: 0, w: S, h: S }, outW: S, outH: S, lighting: 0.8, texture: 0,
    cards: [{ corners: [[40, 40], [360, 40], [360, 360], [40, 360]], keyHue: KEYS.magenta.hue, levels: designLevels(dz), material }] }).canvas).data;
  const at = (D, px, py) => Array.from(D.slice((py * S + px) * 4, (py * S + px) * 4 + 3));
  const F = run('fabric'), P = run('paper');
  const shadow = at(F, 190, 220), open = at(F, 300, 300), ink = at(F, 190, 180), pink = at(F, 80, 80), paperShadow = at(P, 190, 220);
  check('mat shadow: hue-shifted shadow becomes darker design, ink and pink prop untouched, paper unchanged',
    shadow[2] > shadow[0] && shadow[2] < open[2] - 30 && ink[0] > 150 && ink[2] < 100 && pink[0] > 230 && pink[1] > 120 && paperShadow[0] > paperShadow[2],
    `shadow ${shadow} open ${open} ink ${ink} pink ${pink} paper ${paperShadow}`);
}

// 20. Card edge rim: a small scene (upscaled 1.83x, like a Gemini Hand scene) whose key fades into the table
// over a blurred, darker card side. A light design must reach the card's outline with no grey rim, and a
// thumb over the edge stays skin.
for (const [name, hex, side] of [['green', '#00ff00', '#14c80f'], ['magenta', '#ff00ff', '#d21ac8']]) {
  const S = 300, k = 550 / S;
  const quad = [[70, 50], [235, 62], [226, 255], [60, 243]];
  const raw = canvas(S, S), x = raw.getContext('2d');
  x.fillStyle = 'rgb(222,200,179)'; x.fillRect(0, 0, S, S);
  const fillQuad = (q, c) => { x.fillStyle = c; x.beginPath(); q.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); x.fill(); };
  fillQuad(quad, side);
  fillQuad(expandQuad(quad, -3), hex); // a 3px darker side, as measured on a real Gemini Hand scene
  const thumb = [148, 250];
  x.fillStyle = '#d9a383'; x.beginPath(); x.ellipse(thumb[0], thumb[1], 18, 26, 0, 0, 7); x.fill();
  const sc = canvas(S, S), sx = sc.getContext('2d');
  sx.filter = 'blur(0.8px)'; sx.drawImage(raw, 0, 0);
  const dz = canvas(400, 560); const dx = dz.getContext('2d');
  dx.fillStyle = 'rgb(236,235,231)'; dx.fillRect(0, 0, 400, 560);
  // Corners as the app detects them: traced from the pure-key pixels, so they sit inside the blurred side edge.
  const found = findCorners(detectRegion(pixels(sc), KEYS[name].hue).mask, S, S);
  const r = renderComposite({ scene: sc, crop: { x: 0, y: 0, w: S, h: S }, outW: 550, outH: 550, lighting: 0.8, texture: 0,
    cards: [{ corners: found, keyHue: KEYS[name].hue, levels: designLevels(dz) }] });
  const D = pixels(r.canvas).data, Q = quad.map(([a, b]) => [a * k, b * k]);
  const outer = expandQuad(Q, -1), inner = expandQuad(Q, -6);
  let low = 255, at = null, dark = 0;
  for (let y = 0; y < 550; y++) {
    for (let xx = 0; xx < 550; xx++) {
      if (!pointInConvex(outer, xx + 0.5, y + 0.5) || pointInConvex(inner, xx + 0.5, y + 0.5)) continue;
      if (Math.hypot(xx - thumb[0] * k, y - thumb[1] * k) < 34 * k) continue;
      const p = (y * 550 + xx) * 4, lum = 0.299 * D[p] + 0.587 * D[p + 1] + 0.114 * D[p + 2];
      if (lum < 220) dark++;
      if (lum < low) { low = lum; at = [xx, y, D[p], D[p + 1], D[p + 2]]; }
    }
  }
  const tp = (Math.round(thumb[1] * k) * 550 + Math.round(thumb[0] * k)) * 4, skin = [D[tp], D[tp + 1], D[tp + 2]];
  // Before the fix ~1,600-2,200 edge pixels here were grey.
  check(`${name}: no grey rim at the card edge, thumb stays skin`, dark <= 5 && Math.abs(skin[0] - 217) < 15 && Math.abs(skin[2] - 131) < 15,
    `darkest edge pixel ${low.toFixed(0)} at ${at} (design 235), ${dark} below 220, thumb ${skin}`);
}

// 21. Phone corners: a screen with rounded corners on a near-black bezel with a faint green cast, turned 6
// degrees like a real Gemini phone. The detected quad's sharp corners reach over the bezel there; the edge
// band must not paint design onto those dark pixels (Vision Board, 2026-12-13: pink specks on the bezel).
{
  const S = 300, k = 550 / S;
  const raw = canvas(S, S), x = raw.getContext('2d');
  x.fillStyle = 'rgb(176,128,84)'; x.fillRect(0, 0, S, S);
  x.translate(150, 150); x.rotate((6 * Math.PI) / 180);
  const body = new Path2D(); body.roundRect(-70, -130, 140, 260, 26);
  const screen = new Path2D(); screen.roundRect(-62, -122, 124, 244, 18);
  x.fillStyle = 'rgb(22,34,24)'; x.fill(body);
  x.fillStyle = '#00ff00'; x.fill(screen);
  x.setTransform(1, 0, 0, 1, 0, 0);
  const sc = canvas(S, S), sx = sc.getContext('2d');
  sx.filter = 'blur(0.6px)'; sx.drawImage(raw, 0, 0);
  const dz = canvas(400, 560), dx = dz.getContext('2d');
  dx.fillStyle = 'rgb(240,160,160)'; dx.fillRect(0, 0, 400, 560);
  const found = findCorners(detectRegion(pixels(sc), KEYS.green.hue).mask, S, S);
  const r = renderComposite({ scene: sc, crop: { x: 0, y: 0, w: S, h: S }, outW: 550, outH: 550, lighting: 0.8, texture: 0,
    cards: [{ corners: found, keyHue: KEYS.green.hue, levels: designLevels(dz) }] });
  const D = pixels(r.canvas).data;
  // Bezel ring, in output pixels: inside the body, clear of the screen by 2 scene pixels.
  const probe = canvas(550, 550).getContext('2d');
  probe.setTransform(k, 0, 0, k, 150 * k, 150 * k); probe.rotate((6 * Math.PI) / 180);
  const clear = new Path2D(); clear.roundRect(-64, -124, 128, 248, 20);
  const edge = canvas(550, 550).getContext('2d');
  edge.setTransform(k, 0, 0, k, 150 * k, 150 * k); edge.rotate((6 * Math.PI) / 180);
  const near = new Path2D(); near.roundRect(-65, -125, 130, 250, 21);
  let ring = 0, pink = 0;
  const where = [];
  for (let y = 0; y < 550; y++) {
    for (let xx = 0; xx < 550; xx++) {
      if (!probe.isPointInPath(body, xx + 0.5, y + 0.5) || probe.isPointInPath(clear, xx + 0.5, y + 0.5)) continue;
      ring++;
      const p = (y * 550 + xx) * 4;
      if (D[p] > 90 && D[p] > D[p + 1] + 30) { pink++; if (where.length < 6) where.push(`(${xx},${y}${edge.isPointInPath(near, xx + 0.5, y + 0.5) ? ' within 3px of the screen' : ''})`); }
    }
  }
  // Before the fix: 828 pink bezel pixels, in the corners.
  check('phone corners: no design specks on the dark bezel around a rounded screen', ring > 1000 && pink === 0, `${pink} pink of ${ring} bezel pixels ${where.join(' ')}`);
}

// 22. Board edge past the corners: a sign Plain at 1:1 whose real bottom-left edge runs 3 px below the
// detected corner, with a pale pink lit side under it on a dark floor (nye-disco-welcome-sign, 2026-12-27).
// The despill reaches 3 px past the keyed pixels, which themselves run up to 3 px past the corners, so the
// working box must cover both; it used to stop 3 px past the corners and left a purple line on that edge.
{
  const S = 300;
  const truth = [[60, 40], [240, 40], [240, 258], [60, 264]];
  const raw = canvas(S, S), x = raw.getContext('2d');
  x.fillStyle = 'rgb(40,28,20)'; x.fillRect(0, 0, S, S);
  const fillQuad = (q, c) => { x.fillStyle = c; x.beginPath(); q.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); x.fill(); };
  fillQuad(expandQuad(truth, 2), 'rgb(240,200,240)'); // the board's lit side, tinted by the key
  fillQuad(truth, '#ff00ff');
  const sc = canvas(S, S), sx = sc.getContext('2d');
  sx.filter = 'blur(0.6px)'; sx.drawImage(raw, 0, 0);
  const dz = canvas(400, 600), dx = dz.getContext('2d');
  dx.fillStyle = 'rgb(250,248,244)'; dx.fillRect(0, 0, 400, 600);
  const corners = [[60, 40], [240, 40], [240, 258], [60, 261]]; // bottom-left read 3 px short, as on the real scene
  const r = renderComposite({ scene: sc, crop: { x: 0, y: 0, w: S, h: S }, outW: S, outH: S, lighting: 0.8, texture: 0,
    cards: [{ corners, keyHue: KEYS.magenta.hue, levels: designLevels(dz) }] });
  const D = pixels(r.canvas).data;
  let tinted = 0;
  const where = [];
  for (let i = 0; i < S * S; i++) {
    const p = i * 4;
    if (D[p] > D[p + 1] + 30 && D[p + 2] > D[p + 1] + 30) { tinted++; if (where.length < 6) where.push(`(${i % S},${(i / S) | 0})`); }
  }
  check('board edge past the corners: no magenta line left below a short corner', tinted === 0, `${tinted} key-tinted pixels ${where.join(' ')}`);
}

const pass = results.every((r) => r.ok);
document.getElementById('out').textContent = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  ${r.detail}`).join('\n');
document.title = pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
