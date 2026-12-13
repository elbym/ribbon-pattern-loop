// Stil-Vorgaben: welche Grundformen in welcher Rolle wie oft vorkommen (Gewichte).
//   main:   Hauptmotiv (Krone des Bandes)
//   filler: schmale Füllzeilen zwischen Linien
//   fringe: Abschlusskante unten (zeigt nach außen)
//   seps:   Arten der Trennlinien
// Neuer Stil = neuer Eintrag hier. Neue Grundform = Eintrag in motifs.js + hier gewichten.

export const STYLES = {
  mehndi: {
    label: 'Mehndi',
    main: { arch: 4, fan: 3, scallop: 2, drops: 1 },
    filler: { beads: 3, ladder: 2, dots: 2, lattice: 1, drops: 1, zigzag: 1, fan: 1 },
    fringe: { scallop: 2, drops: 3, zigzag: 1, dots: 1, beads: 1, fan: 1 },
    seps: { single: 2, double: 3, thick: 1 },
    fillBias: 0.35,
  },
  deco: {
    label: 'Art déco',
    main: { steps: 3, sunburst: 3, fan: 1, diamonds: 1 },
    filler: { ladder: 3, zigzag: 2, diamonds: 2, lattice: 1 },
    fringe: { zigzag: 2, steps: 1, diamonds: 1, ladder: 1 },
    seps: { double: 2, thick: 3, single: 1 },
  },
  geometric: {
    label: 'Geometrisch',
    main: { zigzag: 2, diamonds: 2, lattice: 2, steps: 1, meander: 1 },
    filler: { lattice: 2, dots: 2, zigzag: 2, ladder: 1, diamonds: 2 },
    fringe: { zigzag: 3, diamonds: 1, dots: 1 },
    seps: { single: 2, double: 2, thick: 2 },
  },
  antik: {
    label: 'Antik',
    main: { meander: 3, spiral: 3, scallop: 1 },
    filler: { beads: 2, dots: 2, ladder: 1, spiral: 1, meander: 1 },
    fringe: { scallop: 1, zigzag: 1, dots: 1, beads: 1 },
    seps: { double: 3, single: 2, thick: 1 },
  },
};

// "Gemischt" = alle Stile zusammengelegt
function merge(key) {
  const out = {};
  for (const s of Object.values(STYLES)) for (const [k, w] of Object.entries(s[key])) out[k] = (out[k] || 0) + w;
  return out;
}
STYLES.mixed = {
  label: 'Gemischt',
  main: merge('main'),
  filler: merge('filler'),
  fringe: merge('fringe'),
  seps: merge('seps'),
};
