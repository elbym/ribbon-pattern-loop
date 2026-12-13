// Komposition: würfelt aus Seed + Stil + Verspieltheit den Aufbau des Bandes.
// Das Ergebnis ("design") ist reine Daten und unabhängig von Länge, Dichte, Linienstärke.
// So bleibt das Muster gleich, wenn man an diesen Reglern dreht.

import { createRng } from './rng.js';
import { MOTIFS } from './motifs.js';
import { STYLES } from './styles.js';

/**
 * @param {object} o
 * @param {number} o.seed
 * @param {string} o.style       Schlüssel aus STYLES
 * @param {number} o.complexity  Verspieltheit 0…1
 * @param {boolean} o.symmetric  Band oben/unten gespiegelt
 */
export function compose({ seed, style = 'mehndi', complexity = 0.5, symmetric = false }) {
  const rng = createRng(seed);
  const st = STYLES[style] || STYLES.mehndi;
  const c = Math.max(0, Math.min(1, complexity));

  const motifRow = (pool, role, m, dir = 'up', avoid) => {
    let key = rng.weighted(pool);
    if (avoid && key === avoid && Object.keys(pool).length > 1) key = rng.weighted(pool);
    const M = MOTIFS[key];
    if (!m) m = rng.int(...(M.fillerM || [2, 4])); // 0 = Wiederholungsfaktor aus dem Motiv
    const [lo, hi] = role === 'main' && m === 1 ? M.aspect.main : M.aspect.small;
    return { type: 'motif', motif: key, role, m, dir, aspect: rng.range(lo, hi), p: M.variant(rng, c) };
  };
  const sep = () => ({ type: 'sep', kind: rng.weighted(st.seps) });

  const half = [];
  const main = motifRow(st.main, 'main', 1);
  half.push(main, sep());

  const nFill = c < 0.2 ? 0 : c < 0.55 ? 1 : c < 0.85 ? rng.int(1, 2) : 2;
  let last = main.motif;
  for (let i = 0; i < nFill; i++) {
    const r = motifRow(st.filler, 'filler', 0, 'up', last);
    last = r.motif;
    half.push(r, sep());
  }
  if (c > 0.7 && rng.chance(0.55)) {
    half.push(motifRow(st.main, 'main', 2, rng.chance(0.5) ? 'up' : 'down', main.motif), sep());
  }

  let rows;
  if (symmetric) {
    const mirrored = half
      .slice()
      .reverse()
      .map((r) => (r.type === 'motif' ? { ...r, dir: r.dir === 'up' ? 'down' : 'up' } : r));
    const center = c > 0.4 ? [motifRow(st.filler, 'filler', 0, 'up', last)] : [];
    // zwei Linien direkt aufeinander vermeiden
    rows = center.length ? [...half, ...center, ...mirrored] : [...half, ...mirrored.slice(1)];
  } else {
    rows = half;
    if (rng.chance(0.45 + c * 0.45)) {
      rows.push(motifRow(st.fringe, 'fringe', rng.int(2, 3), 'down'));
    } else if (rows[rows.length - 1].type === 'sep' && rng.chance(0.5)) {
      // Abschluss mit Doppellinie
      rows[rows.length - 1] = { type: 'sep', kind: 'double' };
    }
  }

  return { seed, style, complexity: c, symmetric, rows };
}

/** Kurzbeschreibung für die Oberfläche, z. B. "Mehndi-Bogen · Doppellinie · Perlen" */
export function describe(design) {
  return design.rows
    .filter((r) => r.type === 'motif')
    .map((r) => MOTIFS[r.motif].label + (r.dir === 'down' ? ' ↓' : ''))
    .join(' · ');
}
