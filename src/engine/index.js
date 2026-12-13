// Öffentliche Schnittstelle der Engine. Läuft im Browser und in Node (kein DOM).
import { compose, describe } from './compose.js';
import { render } from './render.js';
export { compose, describe, render };
export { STYLES } from './styles.js';
export { MOTIFS } from './motifs.js';
export { randomSeed } from './rng.js';

export function generate({ seed, style, complexity, symmetric, length, repeats, strokeWidth }) {
  const design = compose({ seed, style, complexity, symmetric });
  return { design, ...render(design, { length, repeats, strokeWidth }) };
}
