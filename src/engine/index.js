// Öffentliche Schnittstelle der Engine. Läuft im Browser und in Node (kein DOM).
import { compose, describe } from './compose.js';
import { render, OPTIONS } from './render.js';
export { compose, describe, render, OPTIONS };
export { STYLES } from './styles.js';
export { MOTIFS } from './motifs.js';
export { randomSeed } from './rng.js';
export { FORMS, formsIn } from './shapes.js';
export { archPath, paisleyUnit, PAISLEY_BODY } from './motifs.js';
export { dropPath, dropCtrl, leafPath, leafCtrl } from './svg.js';
export { smoothPath } from './geom.js';

export function generate({ seed, style, complexity, symmetric, length, repeats, strokeWidth, opts = {}, shapes = {} }) {
  const design = compose({ seed, style, complexity, symmetric, organic: !!opts.organic });
  return { design, ...render(design, { length, repeats, strokeWidth, opts, shapes }) };
}
