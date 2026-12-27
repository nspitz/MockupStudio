// Builds the Gemini scene prompt. The key-colour blanks and the no-text rules are fixed text,
// added in code, so they can't be dropped by accident.

import { KEYS } from './keying.js';

// Like real styled listing photos: a calm surface, side light, and the colour carried by the props.
const MOOD = 'Soft natural window light from one side with gentle realistic shadows. The surface stays calm and neutral; the colour comes from the props and decorations, rich, warm and true to life, not washed out, faded or pastel.';
// Party style (pack "style": "party"): the bright, full birthday listing look. The cosy wording above made
// sparse, small, worn-looking props in a ring around the card, the opposite of that inspo.
const PARTY_MOOD = 'Bright, even daylight with soft, short shadows: a crisp, cheerful, high-key look. The colour is clean, saturated and true to life, never dull, muted or washed out.';
// Frame style (pack "style": "frame"): the lush styled Christmas flat-lay, props bordering the card on every
// side. The party diagonal (two corners empty) read as staged for a Friendsmas invite.
const FRAME_MOOD = 'Warm, cosy light with a soft golden glow and gentle, realistic shadows. The colour is rich, deep and true to life, never dull, muted, washed out or pastel.';
// Hand shots (2026-12-27, Netanel: "nail polish, rings ... so it's not just a plain hand"). A soft polish
// stays well clear of both key colours, so the nails can't be keyed out where they cross a card.
const HAND_LOOK = "It is a woman's well-groomed hand with a neat, glossy manicure in a soft nude-blush polish and one or two thin, dainty gold rings, natural and elegant.";

// keys: 1 = one blank in the auto-chosen key; 2 = fronts green, backs magenta (hand).
// layout: drawn by the app from js/layouts.js, so there is no Gemini scene and no prompt.
// backdrop: what the "Background" field fills in, and its default.
export const TYPES = {
  pile: {
    label: 'Pile',
    layout: 'pile',
  },
  main: {
    label: 'Main',
    keys: 1,
    // Props pushed to the frame edges and mostly cut off, so the card has open space (see EDGE_PROPS).
    edgeProps: true,
    template: `Overhead, straight-down flat-lay product photo, portrait 3:4. One blank 5x7 inch invitation card, upright in portrait orientation with its long side vertical, filling about two thirds of the frame's width, lies flat, centred, square to the frame and fully visible on {SURFACE}. {PROPS} {MOOD}`,
    // Party: a smaller card leaves room for big cropped props and the confetti around it.
    partyTemplate: `Overhead, straight-down flat-lay product photo, portrait 3:4. One blank 5x7 inch invitation card, upright in portrait orientation with its long side vertical, filling about half of the frame's width, lies flat, centred, square to the frame and fully visible on {SURFACE}. {PROPS} {MOOD}`,
  },
  hand: {
    label: 'Hand',
    keys: 2,
    backdrop: { label: 'Wall', fallback: 'a plain warm off-white wall' },
    // Hand stays prop-free: the fan of two cards is the subject.
    template: `Product photo, landscape 4:3, of one hand holding two blank 5x7 inch invitation cards upright in front of {BACKDROP}. The two cards are fanned apart as wide as a natural one-handed hold allows: the back card is rotated about 20 degrees and shifted well up and to the side, so most of it shows beside the front card and all four of its corners are visible, while the two cards still overlap near the hand. The hand holds both cards from the lower edge, with only the thumb resting on the bottom margin of the front card. ${HAND_LOOK} Natural window light, the wall slightly out of focus. {MOOD}`,
    blank: 'The ENTIRE front card is one flat, solid {GREEN} and the ENTIRE back card is one flat, solid {MAGENTA}, each edge to edge, with no text, pattern, border or texture on them.',
    rules: 'Apart from the thumb and fingers holding them, nothing covers the cards.',
  },
  stand: {
    label: 'Stand',
    keys: 1,
    backdrop: { label: 'Party', fallback: 'party' },
    template: `Product photo, portrait 3:4, of one blank 5x7 inch invitation card standing upright in a clear acrylic stand on {SURFACE}, the card fully visible and facing the camera, with a {BACKDROP} heavily blurred far in the background, nothing behind the card sharp enough to compete with it. {PROPS} {MOOD}`,
    // Party (2026-12-13, Vision Board, Netanel: "perfect"): eye level, the card sharp at the front of the party
    // table and the party itself running back out of focus. The acrylic stand with the decorations behind it in
    // one sharp row read as a staged set, and the flat-lay props wording laid the table out like a Main.
    // 2026-12-27 (fairy, Netanel: "the background needs to be simpler, it can't distract from the invitations"):
    // a 6-item backdrop came back sharp and cluttered, with logs and a garland runner right behind the card.
    // The card is now bigger, the party far back and heavily blurred, and the space behind the card calm.
    partyTemplate: `Product photo, portrait 3:4, taken at eye level with the card, with a very shallow depth of field. One blank 5x7 inch invitation card stands upright in a slim brass place-card holder near the front edge of a table covered in {SURFACE}. The card is centred, square to the camera, fully visible, pin sharp and the clear hero of the photo, filling about half of the frame's height. The table directly behind the card is calm and uncluttered. Far behind it, heavily blurred into soft shapes and round golden bokeh from warm string lights: {BACKDROP}. Nothing behind the card is sharp or detailed enough to compete with it. Simple, calm and uncluttered overall. No people, no balloons and no hanging decorations. {PROPS} {MOOD}`,
    partyFallback: 'a few glasses of sparkling wine, party things and loose confetti',
  },
  phone: {
    label: 'Phone',
    keys: 1,
    target: 'screen',
    template: `Overhead flat-lay product photo, portrait 3:4, of a modern smartphone lying flat on {SURFACE}, its screen fully visible and facing up. {PROPS} {MOOD}`,
  },
};

// Main as a pair (pack "mainLayout": "pair"): two cards, two colourways, from Netanel's Friendsgiving listing
// photo. Kept apart from TYPES so the card UI's shot list stays as it is; it replaces Main's prompt only.
// The surface fills the frame and the props gather in one corner and down one side, whatever the pack's
// style: props on every side (the frame style) read as even and staged for this shot.
export const MAIN_PAIR = {
  label: 'Main (pair)',
  keys: 2,
  template: `Product photo, square 1:1, taken from slightly above at a gentle angle, of two blank 5x7 inch invitation cards lying on {SURFACE}, which fills the whole frame. The back card lies a little up and to the left, turned a few degrees one way. The front card lies on top of it, shifted down and to the right and turned a few degrees the other way, so it covers only the lower right part of the back card and most of the back card still shows. Both cards are in portrait orientation, together filling about two thirds of the frame's width, slightly left of centre and fully inside the frame. {PROPS} {MOOD}`,
  blank: 'The ENTIRE front card is one flat, solid {GREEN} and the ENTIRE back card is one flat, solid {MAGENTA}, each edge to edge, with no text, pattern, border or texture on them.',
  rules: 'Nothing lies on top of either card or covers any part of them, apart from the front card overlapping the back card.',
};

// Hand with one card (pack "handCards": 1): a design with no back (Lunar New Year, 2026-12-20, Netanel: "only
// holding 1 hand"). One key card in the auto-chosen key, like Main, so it composites in single mode.
export const HAND_ONE = {
  label: 'Hand (one card)',
  keys: 1,
  backdrop: TYPES.hand.backdrop,
  template: `Product photo, landscape 4:3, of one hand holding a single blank 5x7 inch invitation card upright in portrait orientation in front of {BACKDROP}. The card is tilted a few degrees, centred a little off the middle of the frame and fully visible, with all four corners inside the frame. The hand holds it from the lower edge, with only the thumb resting on the bottom margin of the card and the fingers behind it. ${HAND_LOOK} Natural window light, the wall slightly out of focus. {MOOD}`,
};

// The pair's props: lopsided by construction, as in its inspo (a mug cropped at the top right, leaves on the right edge).
const PAIR_PROPS = (list) => `Only a few props, all gathered in the top right corner and down the right edge of the frame, each one partly cut off by the frame and set down casually: ${list}. The left side and the bottom of the frame have no props at all, only the surface. Nothing is centred, mirrored or evenly spaced. Every prop is a real, photographed object at its true real-world size next to a 5x7 inch card, never oversized or toy-like. No prop passes under, behind or over the cards.`;

export function joinList(items) {
  if (items.length <= 1) return items[0] || '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// Main: props crowding the card in matched patches read as staged, and heavy props read as too much.
// Pushed to the edges, mostly out of frame, lopsided, and with real worn texture instead of smooth AI surfaces.
const EDGE_PROPS = (list) => `The props sit right at the edges of the frame, each one mostly cut off by the frame so only part of it reaches into the picture, styled loosely as if casually set down: ${list}. The arrangement is clearly lopsided: the props gather more heavily along one side and around one corner, the opposite side stays lighter, and nothing mirrors or balances anything else. Open surface shows between the props and the card. Every prop is a real, photographed object at its true real-world size next to a 5x7 inch card, never oversized or toy-like. Each one looks natural, slightly imperfect and lived-in, with real material texture such as visible knit stitches, wood grain, creased fabric and soft fraying edges; nothing glossy, plastic, overly smooth, perfectly clean, kitsch or computer-generated looking. No prop or ribbon passes under, behind or over the card.`;

// Party: a list of 4 props with no places became 4 small islands in a ring. Each prop phrase names its own
// corner, and the props are big and cropped, two anchors on a diagonal like a real party listing photo.
const PARTY_PROPS = (list, hero) => `A cheerful party flat-lay styled like a real listing photo. The props are large and close to the camera, each one placed where it is described and cut off by the frame edge, so only part of it is in the picture: ${list}. They anchor opposite corners on a diagonal; the other two corners stay open. Every prop is a real, photographed object at its true real-world size, crisp and clean as on the day of the party, never toy-like or computer-generated. No prop or ribbon passes under, behind or over ${hero}.`;

// Party Stand: two foreground props cropped by the frame, nothing laid out around the holder like a flat-lay.
const STAND_PARTY_PROPS = (list) => `In the foreground, small, low, close to the camera at the sides and cut off by the frame: ${list}.`;
const STAND_PARTY_RULES = 'Every object is real and photographed at its true size. Nothing stands in front of, behind, on top of or over the card.';
const STAND_PARTY_MOOD = 'Warm, bright, natural colour, rich and true to life, never dull or washed out.';

// Frame: a full border of overlapping props on all four sides, cropped by the frame, close to the card but
// clear of it, with only a narrow band of surface showing.
const FRAME_PROPS = (list, hero) => `A lush, styled flat-lay like a real listing photo. The props form a full, generous border around ${hero} on all four sides, along every edge of the frame, with no empty corner or side: ${list}. They overlap one another and are cropped by the frame edges, so each one is only partly in the picture, and they sit close to ${hero} with only a narrow band of the surface showing between them and it. The arrangement is natural and slightly uneven, never mirrored or evenly spaced. Every prop is a real, photographed object at its true real-world size, never toy-like or computer-generated. No prop or ribbon passes under, behind or over ${hero}, and nothing touches its edges.`;

const keyText = (k) => `pure chroma-key ${KEYS[k].label.toLowerCase()} colour (${KEYS[k].hex})`;

// props: prompt phrases; colours: colour names; scatter: a sparse sprinkle around the card ('' for none);
// backdrop: '' means the type's fallback; style: 'party' for the bright party look, '' for the cosy default.
// mainLayout: 'pair' swaps Main for MAIN_PAIR (two cards, its own props wording and the calm mood, no scatter).
// handCards: 1 swaps Hand for HAND_ONE (one hand, one card, single key).
export function buildPrompt({ type, surface, props, colours, key, scatter = '', backdrop = '', style = '', mainLayout = '', handCards = 2 }) {
  const pair = type === 'main' && mainLayout === 'pair';
  const t = pair ? MAIN_PAIR : type === 'hand' && handCards === 1 ? HAND_ONE : TYPES[type];
  if (t.layout) return '';
  const party = style === 'party' && !pair;
  const frame = style === 'frame' && !pair;
  const partyStand = party && type === 'stand';
  if (pair) scatter = '';
  const hero = t.keys === 2 ? 'the cards' : t.target === 'screen' ? 'the phone' : 'the card';
  let propsText = 'Keep the surface simple, with no other props.';
  if (partyStand) {
    // Its own wording end to end: foreground props, a light scatter, then the rules (no palette line, as approved).
    // At most two, whatever the pack lists: more made the Stand busy (2026-12-27).
    propsText = props.length ? STAND_PARTY_PROPS(joinList(props.slice(0, 2))) : '';
    if (scatter.trim()) propsText += ` Only a few pieces of ${scatter.trim()} on the tablecloth near the holder, single pieces far apart, never on the card.`;
    propsText = `${propsText} ${STAND_PARTY_RULES}`.trim();
  } else if (props.length && pair) {
    propsText = PAIR_PROPS(joinList(props));
    if (colours.length) propsText += ` Props in a palette of ${joinList(colours)}.`;
  } else if (props.length && frame) {
    propsText = FRAME_PROPS(joinList(props), hero);
    if (colours.length) propsText += ` Props in a palette of ${joinList(colours)}.`;
  } else if (props.length && party) {
    propsText = PARTY_PROPS(joinList(props), hero);
    if (colours.length) propsText += ` Props in a palette of ${joinList(colours)}.`;
  } else if (props.length && t.edgeProps) {
    propsText = EDGE_PROPS(joinList(props));
    if (colours.length) propsText += ` Props in a palette of ${joinList(colours)}.`;
  } else if (props.length) {
    // Close, cropped, overlapping and uneven: one prop per corner with bare surface between reads as staged.
    propsText = `A few props, styled loosely and asymmetrically as if casually set down, sit close around ${hero} and run off the edges of the frame, so each one is partly cropped. They overlap each other and are never lined up, centred or evenly spaced: ${joinList(props)}. Every prop is a real, photographed object at its true real-world size next to a 5x7 inch card, never oversized or toy-like. Only a little bare surface shows. No prop or ribbon passes under, behind or over ${hero}; each stays clear of its edges.`;
    if (colours.length) propsText += ` Props in a palette of ${joinList(colours)}.`;
  }
  // Frame has no scatter: the border of props is the whole look, and confetti made the party shots busy.
  if (scatter.trim() && !frame && !partyStand) {
    propsText += party
      // No amount here: "generous" overrode a pack asking for less, so the pack's scatter phrase sets how much.
      // "gathered near the props" piled the confetti into clumps: pieces lie singly.
      ? ` A scatter of ${scatter.trim()} lies loosely on the open surface around ${hero}, one piece at a time with space between them, a little thicker near the props, never in piles and never on ${hero}.`
      : ` A sparse scatter of ${scatter.trim()} lies on the surface around ${hero}, a few pieces only, never on it.`;
  }
  // Frame keeps the default template's two-thirds-width card on Main, as in its inspo.
  const scene = ((party && t.partyTemplate) || t.template)
    .replace('{MOOD}', partyStand ? STAND_PARTY_MOOD : party ? PARTY_MOOD : frame ? FRAME_MOOD : MOOD)
    .replace('{SURFACE}', surface)
    .replace('{PROPS}', propsText)
    .replace('{BACKDROP}', backdrop.trim() || (partyStand && t.partyFallback) || t.backdrop?.fallback || '');
  const noText = 'No text, letters, signs, logos or watermarks anywhere in the image.';
  const reference = 'If a reference image is attached, copy only its composition and camera angle, not its cards or their content.';

  if (t.keys === 2) {
    const blank = t.blank.replace('{GREEN}', keyText('green')).replace('{MAGENTA}', keyText('magenta'));
    return `${scene} ${blank} ${t.rules} No other bright green or magenta objects anywhere in the image. ${noText} ${reference}`;
  }
  const target = t.target || 'card';
  const blank = target === 'card'
    ? `The ENTIRE front surface of the card is one flat, solid, ${keyText(key)}, edge to edge, with no text, pattern, border or texture on it.`
    : `The ENTIRE phone screen is one flat, solid, ${keyText(key)}, edge to edge, with no icons, text, reflections or glare on it.`;
  // The party Stand's background is busy and colourful: say outright that nothing else is the key colour.
  const noKey = partyStand ? ` No other bright ${KEYS[key].label.toLowerCase()} objects anywhere in the image.` : '';
  return `${scene} ${blank} Nothing lies on top of the ${target} or covers any part of it.${noKey} ${noText} ${reference}`;
}

// Mahjong mat shots: a 33 x 33 in fabric mat, always in a magenta key (mahjong tiles carry green symbols).
// Kept apart from TYPES so the card UI stays as it is. shared: one scene serves every design, so its prompt
// carries nothing design-specific. Shots that should cut the mat at the frame ask for it whole, and the
// export crop cuts it: corners read from a whole mat are exact, corners guessed off-frame are not.
const MAT = 'one square 33 x 33 inch fabric mahjong mat: a thin, soft polyester play surface on a black anti-slip rubber base, with gently rounded corners and a thin black stitched binding around its edge';
const MAT_FLAT = 'It lies perfectly flat, with no folds, waves or curled edges.';
const TILES = 'classic ivory mahjong tiles with engraved symbols';
// Main (Bag had them too, until 2026-11-04): a rose, hydrangea and eucalyptus bouquet read as dated, and even a few loose stems were too much.
// Only loose petals, the lightest touch of the design's colour.
const PETALS = 'single petals lying flat, loosely and unevenly spread, none on the mat. No whole flowers, stems, buds or leaves.';
// Table: the first run gave small tiles in two neat rings and a tidy row. The inspo has real-size tiles in loose,
// untidy heaps, as if pushed together by hand after a game.
const MESSY_TILES = `The tiles are real, full-size ${TILES}: chunky, about 1.2 inches wide, with softly rounded edges, face up, with green, red and blue symbols. On the mat lie two loose, untidy heaps, about twelve tiles just left of the middle and about eight toward the right, as if pushed together by hand after a game: every tile at its own random angle, some touching, a few tilted up onto the edge of another, with uneven gaps and a few strays drifting away from each heap. Never a ring, a circle, a row, a grid or any neat pattern. More loose tiles lie scattered at random angles on the counter just beyond the mat's far right edge, and a few at the bottom-left corner of the frame, partly cut off.`;

export const MAT_TYPES = {
  'mat-main': {
    label: 'Mat: Main',
    template: `Overhead, straight-down flat-lay product photo, square 1:1. The subject is ${MAT}. It lies centred and square to the frame on {SURFACE}, filling about 85% of the frame's width and fully visible, with a narrow border of surface around it. ${MAT_FLAT} Two or three loose ${TILES} sit at the very top-right corner of the frame, mostly cut off by the frame edge. {FLOWERS} Both are small accents at the frame edges, barely seen, and neither touches the mat. Nothing else is in the picture. ${MOOD}`,
    flowers: `At the very top-left corner of the frame, barely seen: a small scatter of about ten loose fallen petals of {LIST}, ${PETALS}`,
  },
  'mat-table': {
    label: 'Mat: Kitchen counter',
    shared: true,
    template: `Product photo, square 1:1, taken from a low three-quarter angle across a bright white marble kitchen counter with soft grey veining, beside a window with soft daylight. The subject is ${MAT}. It lies on the counter in clear perspective, its far edge toward the back of the counter. The whole mat is in the frame with counter showing on every side of it. ${MAT_FLAT} ${MESSY_TILES} A calm, airy, real kitchen, the back of the counter slightly out of focus.`,
  },
  'mat-hands': {
    label: 'Mat: Hands',
    template: `Overhead, straight-down product photo, landscape 4:3, of ${MAT}. The mat lies on {SURFACE}, turned a few degrees off square and filling most of the frame. ${MAT_FLAT} All four corners of the mat stay inside the frame. Two women's hands with natural nude nail polish touch the mat: one reaches in from the top edge, placing a mahjong tile near the mat's top edge, and the other rests flat on the mat near its bottom-left corner. {PROPS} ${MOOD}`,
    props: 'Around the mat, close to it and cropped by the frame edges, sit the props of a game night with friends, loose and uneven, never lined up: {LIST}. Every prop is a real object at its true real-world size beside a 33 inch mat. No prop lies on the mat.',
  },
  'mat-held': {
    label: 'Mat: Held up',
    backdrop: { label: 'Party', fallback: 'a party' },
    // The first run put a full themed party set behind her, which competed with the mat: the theme is only hinted at.
    // Its top edge sagged between her hands, and a curved mat can't take a flat warp: the edges are held dead straight.
    template: `Product photo, portrait 4:5, of a smiling woman standing and holding ${MAT}. She holds it up in front of her by its two top corners, arms out, pulling it taut so it hangs facing the camera as a perfectly flat, rigid square: all four edges are dead straight, the top edge pulled straight between her hands with no dip or sag, and no folds, waves or wrinkles anywhere. It covers her from the chest down. Her head and shoulders show above it, looking down at the mat. The whole mat, including its bottom corners, is inside the frame. Only her fingertips overlap the mat's top corners. Behind her is a plain, softly lit warm off-white wall, softly out of focus, filling almost the whole background. Only a subtle hint of {BACKDROP} shows: a few small, heavily blurred bokeh lights and soft pale shapes near the edges of the frame, low in contrast, so the theme is only suggested, never obvious. Nothing behind her is sharp, busy, bright or large enough to compete with the mat. A calm, clean, simple studio-like photo.`,
  },
  'mat-bag': {
    label: 'Mat: Storage bag',
    template: `Overhead, straight-down flat-lay product photo, portrait 4:5, on {SURFACE}. The subject is ${MAT}. It lies flat across the upper left of the frame, fully visible, with surface showing on every side of it. ${MAT_FLAT} Its included storage bag lies diagonally in the lower right, beside the mat and not on it: a plain black nylon drawstring bag shaped like a long tube, about as long as the mat is wide, with a black cord drawstring at its top and a black carry strap down one side. The lower left of the frame stays as open, empty surface. Nothing else is in the picture: no petals, flowers or leaves anywhere. ${MOOD}`,
    // No flowers on Bag (2026-11-04): Netanel had the petals removed from every bag shot, so the pack's flowers are ignored here.
  },
  'mat-corner': {
    label: 'Mat: Corner close-up',
    shared: true,
    template: `Close-up product photo, square 1:1, of one corner of ${MAT}. The mat lies on a plain warm grey table, seen from a low angle. The rounded corner points toward the bottom of the frame, just below the centre; the mat fills the upper part of the frame and runs off its top, left and right edges. The thin black stitched binding along the two edges and the thin black rubber base underneath are crisp and clearly visible. Everything is in sharp focus. The lower third of the frame is plain, empty grey table. Soft natural light from one side with a gentle realistic shadow under the mat's edge.`,
  },
  // Optional: only packs listing it in extraShots get it, for designs with a printed rules card near the corner.
  // Mirrors a low corner close-up from the brief, flipped to the mat's right side.
  'mat-card': {
    label: 'Mat: Card close-up',
    optional: true,
    template: `Close-up product photo, square 1:1, of one corner of ${MAT}. It lies on a bright white marble table with soft grey veining, seen from a low three-quarter angle, the camera very close to the mat's near right corner, about a foot away. Only that ONE corner of the mat is visible: the rounded corner sits near the bottom-right of the frame; from it the mat's near edge runs diagonally up and off the LEFT side of the frame, and its right edge runs off the right side of the frame. The mat fills the upper part of the frame and runs off its top, left and right edges, so only about a 14 inch patch of the mat around that corner is in view; none of its other three corners appear anywhere in the frame. The lower-left of the frame is plain, empty marble. ${MAT_FLAT} The thin black stitched binding and the thin black rubber base underneath are crisp. The whole mat surface in view is in sharp focus; only the very top of the frame goes gently soft. Soft daylight from the left with a gentle realistic shadow under the mat's edge. Nothing lies on the mat.`,
  },
};

// flowers: one phrase for the flowers that match the design (Main only); props: Hands' props;
// backdrop: Held's party, '' for the fallback.
export function buildMatPrompt({ type, surface = 'a plain surface', props = [], flowers = '', colours = [], backdrop = '' }) {
  const t = MAT_TYPES[type];
  const flowerText = t.flowers && flowers.trim() ? t.flowers.replace('{LIST}', flowers.trim()) : '';
  let propsText = '';
  if (t.props && props.length) {
    propsText = t.props.replace('{LIST}', joinList(props));
    if (colours.length) propsText += ` Props in a palette of ${joinList(colours)}.`;
  }
  const scene = t.template
    .replace('{SURFACE}', surface)
    .replace('{FLOWERS}', flowerText)
    .replace('{PROPS}', propsText)
    .replace('{BACKDROP}', backdrop.trim() || t.backdrop?.fallback || '')
    .replace(/ {2,}/g, ' ');
  const blank = `The ENTIRE printed top surface of the mat is one flat, solid, ${keyText('magenta')}, edge to edge up to its black binding, with no print, pattern or texture on it.`;
  const others = 'No other magenta, hot pink or purple objects anywhere in the image.';
  const noText = 'No words, signs, logos or watermarks anywhere in the image; the only markings are the symbols engraved on mahjong tiles.';
  const reference = 'If a reference image is attached, copy only its composition and camera angle, not its mat or its print.';
  return `${scene} ${blank} ${others} ${noText} ${reference}`;
}

// Welcome signs (pack "product": "sign", 2026-12-20): a 24 x 36 inch portrait board, one key blank, composited in
// single mode like Main. From Netanel's inspo: a gold floor stand with silk bows at its top corners at a party
// entrance, and a wooden easel outdoors with the party behind. Plain is the board alone, no props.
const BOARD = 'one blank 24 x 36 inch welcome sign: a rigid, perfectly flat foam board in portrait orientation, one and a half times as tall as it is wide, with thin clean edges';
export const SIGN_TYPES = {
  'sign-stand': {
    label: 'Sign: gold stand',
    template: `Product photo, portrait 3:4, taken at eye level, of ${BOARD}, held in a slim brushed-gold metal floor sign stand at the entrance to a party. A long, thin silk ribbon bow in {RIBBON} is tied to each top corner of the gold frame, its tails hanging down outside the board's left and right edges, never over the board. The board is square to the camera, sharp and fully visible, filling about two thirds of the frame's height, all four corners inside the frame. Around the foot of the stand: {PROPS}. Behind it, softly out of focus: {BACKDROP}. Warm, bright, natural colour, rich and true to life, never dull or washed out.`,
    backdrop: { fallback: 'an elegant doorway with warm lights and greenery' },
  },
  'sign-easel': {
    label: 'Sign: wooden easel',
    // The setting (indoors or out, season) comes with the backdrop: a winter sign doesn't belong on a sunny patio.
    template: `Product photo, portrait 3:4, taken at eye level, of ${BOARD}, resting on the ledge of a plain light natural-wood A-frame easel. The board is square to the camera, sharp and fully visible, filling about two thirds of the frame's height, all four corners inside the frame; the easel's top post rises just above the board's top edge but never covers its face. Behind it, softly out of focus with a shallow depth of field: {BACKDROP}. Warm, bright, natural colour, rich and true to life, never dull or washed out.`,
    backdrop: { fallback: 'a sunny garden party on stone paving, with set tables, flowers and warm string lights overhead' },
  },
  'sign-plain': {
    label: 'Sign: plain',
    template: `Overhead, straight-down product photo, portrait 3:4, of ${BOARD}, lying flat, centred and square to the frame on {SURFACE}, filling about three quarters of the frame's width, all four corners inside the frame. No props at all. Soft natural window light from one side with a gentle, realistic shadow along one edge of the board.`,
  },
};

// ribbon: the stand's bow colour; props: the stand's foot props; backdrop: the party behind; surface: Plain's surface.
export function buildSignPrompt({ type, key, surface = 'a plain light oak wooden floor', props = [], ribbon = 'soft blush pink', backdrop = '' }) {
  const t = SIGN_TYPES[type];
  const scene = t.template
    .replace('{RIBBON}', ribbon)
    .replace('{PROPS}', props.length ? joinList(props) : 'a few wrapped gifts, partly cut off by the frame')
    .replace('{SURFACE}', surface)
    .replace('{BACKDROP}', backdrop.trim() || t.backdrop?.fallback || '');
  const blank = `The ENTIRE front face of the board is one flat, solid, ${keyText(key)}, edge to edge, with no text, pattern, border, frame or texture on it.`;
  const others = `Nothing lies on, hangs over or covers any part of the board. No other bright ${KEYS[key].label.toLowerCase()} objects anywhere in the image.`;
  // Netanel, 2026-12-27: no people in sign scenes (an Easel came back with guests in the background), as on the invites' Stand.
  const noPeople = 'No people, guests, hands or faces anywhere in the image, not even out of focus in the background: the party is set up and empty, as if the guests have not arrived yet.';
  const noText = 'No text, letters, signs, logos or watermarks anywhere in the image.';
  const reference = 'If a reference image is attached, copy only its composition and camera angle, not its sign or its content.';
  return `${scene} ${blank} ${others} ${noPeople} ${noText} ${reference}`;
}
