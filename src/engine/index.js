// Öffentliche Schnittstelle der Engine. Läuft im Browser und in Node (kein DOM).
import { compose, describe, applyKit } from './compose.js';
import { render, OPTIONS, ECHO_MOTIFS } from './render.js';
export { compose, describe, render, OPTIONS, ECHO_MOTIFS };
export { STYLES, GARTER_PRESETS } from './styles.js';
import { cleanKit } from './kit.js';
export { MOTIFS, GUSSET_BOX } from './motifs.js';
export * from './kit.js';
export { MAX_STRANDS } from './body.js';
export { createRng } from './rng.js';
export { randomSeed } from './rng.js';
export { renderFeather, lookVariant, featherSliders, FEATHER_PARAMS } from './feather.js';
export { LOOKS } from './plume.js';
export { FORMS, formsIn } from './shapes.js';
export { archPath, paisleyUnit, PAISLEY_BODY } from './motifs.js';
export { dropPath, dropCtrl, leafPath, leafCtrl } from './svg.js';
export { smoothPath } from './geom.js';
export { bend, bendWith, coneMap } from './bend.js';
export { printPages, PAGE } from './pages.js';

export function generate({ seed, style, complexity, symmetric, length, repeats, strokeWidth, opts = {}, shapes = {}, kit = null }) {
  let design = compose({ seed, style, complexity, symmetric, organic: !!opts.organic });
  const own = cleanKit(kit);
  if (own) design = applyKit(design, own);
  return { design, ...render(design, { length, repeats, strokeWidth, opts, shapes }) };
}
export { limb } from './limb.js';
export { renderLily, lilyLookVariant, lilySliders, LILY_PARAMS, LILY_LOOKS } from './lily.js';
export { renderBody, bodyLookVariant, BODY_LOOKS, BODY_PARAMS, MID_Y } from './body.js';
export { TIP_KINDS, TIP_DEFAULT } from './tip.js';
export { axisLookVariant, AXIS_ELEMENTS, MAX_GROUPS } from './axis.js';
export { SPINE_PRESETS, FRAME, makeSpine, smoothSpine, scaleSpine, splitSpine, joinSpine, cleanSpine, roundSpine, presetGap } from './spine.js';
