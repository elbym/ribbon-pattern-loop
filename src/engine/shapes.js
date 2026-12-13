// Bearbeitbare Grundformen für den Form-Editor.
// Eine eigene Form gilt für alle Zeilen, die diese Grundform benutzen, unabhängig vom Seed.
// Sie wird NICHT in compose() gewürfelt, sondern erst in render() angewendet (ctx.shapes).

import { ARCH_PRESETS, PAISLEY_DEFAULT } from './motifs.js';
import { DROP_DEFAULT, LEAF_DEFAULT } from './svg.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

export const FORMS = {
  arch: {
    label: 'Mehndi-Bogen',
    motifs: ['arch'],
    hint: 'Bauch, Schulter, Spitze und Breite der Bögen',
    defaults: (variant = 'onion') => ({ ...clone(ARCH_PRESETS[variant] || ARCH_PRESETS.onion), tipH: 1, baseW: 1 }),
  },
  paisley: {
    label: 'Paisley',
    motifs: ['paisley'],
    organic: true,
    hint: 'Spitze und Schwung des Paisley-Umrisses',
    defaults: () => clone(PAISLEY_DEFAULT),
  },
  drop: {
    label: 'Tropfen',
    motifs: ['drops'],
    hint: 'Flanken der Tropfenzeilen',
    defaults: () => clone(DROP_DEFAULT),
  },
  leaf: {
    label: 'Blatt',
    motifs: ['leaves', 'vine', 'lotus', 'fan'],
    organic: true,
    hint: 'wirkt auf Blätter, Ranken, Lotus und Fächerblätter',
    defaults: () => clone(LEAF_DEFAULT),
  },
};

/** Welche Formen kommen im Muster vor? */
export function formsIn(design) {
  const used = new Set(design.rows.filter((r) => r.type === 'motif').map((r) => r.motif));
  return Object.keys(FORMS).filter((k) => FORMS[k].motifs.some((m) => used.has(m)));
}
