// Same pack → prompt path as promptPanel.js usePack(): pack surface, scatter (not on Hand), standBackdrop or party for Stand, wall for Hand,
// pack colours for the palette and the single-card key.
// tests/local/batch/packs.json: [{ slug, pack }]. Writes [{ slug, name, key, pack, prompts: [{ type, text }] }].

// Mat packs (product "mat") get the mat shots instead: the shared pack only the shared ones, a design pack the rest.
// Sign packs (product "sign") get SIGN_TYPES; a card pack with handCards 1 gets the one-card Hand.
import { TYPES, MAT_TYPES, SIGN_TYPES, buildPrompt, buildMatPrompt, buildSignPrompt } from '../js/prompt.js';
import { parsePack, packColours, packProps, standBackdrop } from '../js/pack.js';
import { chooseKey } from '../js/palette.js';

const BACKDROP = { stand: standBackdrop, hand: (pack) => pack.wall };

function matPrompts(pack) {
  return Object.keys(MAT_TYPES).filter((type) => !!MAT_TYPES[type].shared === pack.shared)
    .filter((type) => !MAT_TYPES[type].optional || pack.extraShots.includes(type.replace(/^mat-/, ''))).map((type) => ({
    type,
    text: buildMatPrompt({ type, surface: pack.surface || undefined, props: pack.props, flowers: pack.flowers, colours: pack.colours, backdrop: pack.party }),
  }));
}

const packs = await (await fetch('local/batch/packs.json', { cache: 'no-store' })).json();
const results = packs.map(({ slug, pack: raw }) => {
  const pack = parsePack(JSON.stringify(raw));
  if (pack.product === 'mat') return { slug, name: pack.name, key: 'magenta', pack: raw, prompts: matPrompts(pack) };
  const known = packColours(pack).filter((c) => c.rgb);
  const key = known.length ? chooseKey(known) : 'green';
  if (pack.product === 'sign') {
    const prompts = Object.keys(SIGN_TYPES).map((type) => ({
      type,
      text: buildSignPrompt({
        type, key, surface: pack.surface || undefined, props: pack.props, ribbon: pack.ribbon || undefined,
        backdrop: (type === 'sign-easel' && pack.easelBackdrop) || pack.party,
      }),
    }));
    return { slug, name: pack.name, key, pack: raw, prompts };
  }
  // Layout shots (Pile) are drawn by the app: no Gemini prompt.
  const prompts = Object.keys(TYPES).filter((type) => !TYPES[type].layout).map((type) => ({
    type,
    text: buildPrompt({
      type, surface: (type === 'main' && pack.mainSurface) || pack.surface || 'a plain surface', props: type === 'hand' ? [] : packProps(pack, type),
      scatter: type === 'hand' ? '' : pack.scatter,
      colours: pack.colours, key, backdrop: BACKDROP[type] ? BACKDROP[type](pack) : '', style: pack.style, mainLayout: pack.mainLayout, handCards: pack.handCards,
    }),
  }));
  return { slug, name: pack.name, key, pack: raw, prompts };
});
document.getElementById('result').textContent = JSON.stringify(results);
document.title = 'PROMPTS DONE';
