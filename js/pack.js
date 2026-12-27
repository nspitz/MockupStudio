// A design's props pack: theme-matched surface, props, scatter, party and wall, written per design
// outside this app and pasted in as JSON. Only text, never the design itself (R1).

import { NAMED } from './palette.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Returns a clean pack, or throws with a message fit to show the user.
export function parsePack(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error("That isn't valid JSON. Paste the whole props pack, including the { } braces."); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('A props pack is a JSON object with at least a "props" list.');
  const props = Array.isArray(raw.props) ? raw.props.map(str).filter(Boolean) : [];
  // product: 'card' (default), 'mat' or 'sign' (welcome signs: batch-only, tests/prompts.js; the in-app panel
  // shows card prompts for it). A shared mat pack stands for the scenes every mat design reuses,
  // whose prompts carry nothing design-specific, so it needs no props.
  const product = ['mat', 'sign'].includes(raw.product) ? raw.product : 'card';
  const shared = product === 'mat' && raw.shared === true;
  if (!props.length && !shared) throw new Error('The pack has no "props" list.');
  return {
    name: str(raw.name) || 'Unnamed design',
    product,
    shared,
    // Mat only: flowers matched to the design, for Main and Bag.
    flowers: str(raw.flowers),
    // Mat only: optional shots this design also gets, by name without "mat-" (e.g. "card").
    extraShots: Array.isArray(raw.extraShots) ? raw.extraShots.map(str).filter(Boolean) : [],
    surface: str(raw.surface),
    props,
    // Optional lighter set for Main only; empty means Main uses props.
    mainProps: Array.isArray(raw.mainProps) ? raw.mainProps.map(str).filter(Boolean) : [],
    // Sparse small pieces on the surface around the card (stars, confetti); never on it.
    scatter: str(raw.scatter),
    party: str(raw.party),
    wall: str(raw.wall),
    colours: Array.isArray(raw.colours) ? raw.colours.map(str).filter(Boolean) : [],
    // 'party' for the bright, full birthday look, 'frame' for props bordering the card on all four sides
    // (see prompt.js); '' keeps the cosy default.
    style: ['party', 'frame'].includes(raw.style) ? raw.style : '',
    // 'pair': Main shows two overlapping cards, front (green key) and back (magenta key); see MAIN_PAIR in prompt.js.
    mainLayout: raw.mainLayout === 'pair' ? 'pair' : '',
    // Main's own surface, like mainProps; '' means Main uses surface too.
    mainSurface: str(raw.mainSurface),
    // Stand's own foreground props (two, cropped by the frame) and the party behind the card; empty means
    // Stand uses props and party. The party table props (laid around a flat card) read wrong in front of a Stand.
    standProps: Array.isArray(raw.standProps) ? raw.standProps.map(str).filter(Boolean) : [],
    standBackdrop: str(raw.standBackdrop),
    // 1: Hand shows one card held in one hand (a design with no back); anything else keeps the two-card fan.
    handCards: raw.handCards === 1 ? 1 : 2,
    // Sign only: the bow colour on the gold stand, and the easel's party (else party is used for both).
    ribbon: str(raw.ribbon),
    easelBackdrop: str(raw.easelBackdrop),
  };
}

// The pack's props for one shot type: Main takes mainProps and Stand standProps when the pack has them.
export function packProps(pack, type) {
  if (type === 'main' && pack.mainProps?.length) return pack.mainProps;
  if (type === 'stand' && pack.standProps?.length) return pack.standProps;
  return pack.props;
}

// What fills the Stand's background: its own standBackdrop, else the pack's party.
export const standBackdrop = (pack) => pack.standBackdrop || pack.party;

// Pack colour names as chips. Names from the palette list get a swatch and count for the key choice.
export function packColours(pack) {
  return pack.colours.map((name) => {
    const n = NAMED.find((x) => x[0] === name.toLowerCase());
    const rgb = n ? n.slice(1) : null;
    return { name, rgb, hex: rgb ? `rgb(${rgb.join(',')})` : 'transparent' };
  });
}
