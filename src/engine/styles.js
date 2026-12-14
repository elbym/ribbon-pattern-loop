// Stil-Vorgaben: welche Grundformen in welcher Rolle wie oft vorkommen (Gewichte).
//   main:   Hauptmotiv (Krone des Bandes)
//   filler: schmale Füllzeilen zwischen Linien
//   fringe: Abschlusskante unten (zeigt nach außen)
//   seps:   Arten der Trennlinien
//   organic: zusätzliche Gewichte, die nur mit der Option "Organisch" dazukommen
// Neuer Stil = neuer Eintrag hier. Neue Grundform = Eintrag in motifs.js + hier gewichten.

export const STYLES = {
  mehndi: {
    label: 'Mehndi',
    main: { arch: 4, fan: 3, scallop: 2, drops: 1 },
    filler: { beads: 3, ladder: 2, dots: 2, lattice: 1, drops: 1, zigzag: 1, fan: 1 },
    fringe: { scallop: 2, drops: 3, zigzag: 1, dots: 1, beads: 1, fan: 1 },
    seps: { single: 2, double: 3, thick: 1 },
    organic: { main: { paisley: 4, lotus: 4, vine: 2, peacock: 4 }, filler: { leaves: 2, vine: 1 }, fringe: { lotus: 1, leaves: 1, peacock: 1 } },
  },
  deco: {
    label: 'Art déco',
    main: { steps: 3, sunburst: 3, fan: 1, diamonds: 1 },
    filler: { ladder: 3, zigzag: 2, diamonds: 2, lattice: 1 },
    fringe: { zigzag: 2, steps: 1, diamonds: 1, ladder: 1 },
    seps: { double: 2, thick: 3, single: 1 },
    organic: { main: { lotus: 3 }, filler: { leaves: 1 }, fringe: { lotus: 1 } },
  },
  geometric: {
    label: 'Geometrisch',
    main: { zigzag: 2, diamonds: 2, lattice: 2, steps: 1, meander: 1 },
    filler: { lattice: 2, dots: 2, zigzag: 2, ladder: 1, diamonds: 2 },
    fringe: { zigzag: 3, diamonds: 1, dots: 1 },
    seps: { single: 2, double: 2, thick: 2 },
    organic: { main: { lotus: 1, paisley: 1 }, filler: { leaves: 2 }, fringe: { leaves: 1 } },
  },
  antik: {
    label: 'Antik',
    main: { meander: 3, spiral: 3, scallop: 1 },
    filler: { beads: 2, dots: 2, ladder: 1, spiral: 1, meander: 1 },
    fringe: { scallop: 1, zigzag: 1, dots: 1, beads: 1 },
    seps: { double: 3, single: 2, thick: 1 },
    organic: { main: { vine: 4, lotus: 1 }, filler: { leaves: 3, vine: 1 }, fringe: { leaves: 1 } },
  },
  celtic: {
    label: 'Keltisch',
    main: { knot: 8 },
    filler: { knot: 4, dots: 1, beads: 1 },
    fringe: { knot: 2, dots: 1 },
    seps: { single: 3, double: 3 },
    organic: { main: { vine: 1 }, filler: { leaves: 1 } },
  },
};

// "Gemischt" = alle Stile zusammengelegt
function merge(key, sub) {
  const out = {};
  for (const s of Object.values(STYLES)) {
    const src = sub ? s.organic?.[sub] || {} : s[key];
    for (const [k, w] of Object.entries(src)) out[k] = (out[k] || 0) + w;
  }
  return out;
}
STYLES.mixed = {
  label: 'Gemischt',
  main: merge('main'),
  filler: merge('filler'),
  fringe: merge('fringe'),
  seps: merge('seps'),
  organic: { main: merge(0, 'main'), filler: merge(0, 'filler'), fringe: merge(0, 'fringe') },
};

// Spitze: Linie, Halb-Mandalas daran, darunter Punktgirlanden (Aufbau fest, siehe compose.js).
// Absichtlich NACH "Gemischt" eingetragen, damit die Seeds von "Gemischt" gleich bleiben.
STYLES.lace = {
  label: 'Spitze',
  layout: 'lace',
  main: { mandala: 6, scallop: 1, fan: 1 },
  filler: { dots: 1 },
  fringe: { swag: 1 },
  seps: { single: 4, double: 2, thick: 1 },
  organic: { main: { lotus: 2 } },
};

// Strumpfband: Borte, Linie, Hauptmotiv, daran hängend die Girlande (Aufbau siehe compose.js). Ebenfalls nach "Gemischt".
STYLES.garter = {
  label: 'Strumpfband',
  layout: 'garter',
  main: { mandala: 4, heart: 4, arch: 4, scroll: 4, rosette: 5 },
  small: { mandala: 3, heart: 2, drops: 2, lotus: 1 }, // kleines Motiv im Wechsel mit dem Hauptmotiv
  fringe: { swag: 1 },
  trim: { scallop: 1 },
  seps: { single: 3, double: 2, thick: 2 },
};

// Fertige Startpunkte für das Strumpfband: Musternummern bei 70 % Verspieltheit. Ändert sich der Würfel in
// garter() (compose.js), hier neue Nummern aussuchen; npm run check prüft das Hauptmotiv.
export const GARTER_PRESETS = [
  { label: 'Mandala', seed: 27, main: 'mandala' },
  { label: 'Herzen', seed: 4, main: 'heart' },
  { label: 'Netzbogen', seed: 11, main: 'arch' },
  { label: 'Schnörkel & Ketten', seed: 8, main: 'scroll' },
  { label: 'Mittelstück', seed: 26, main: 'scroll', center: true },
  { label: 'Blumenspitze', seed: 31, main: 'rosette' },
  { label: 'Sonnenscheiben', seed: 9, main: 'rosette' },
];

/** Motiv-Pool einer Rolle, mit organischen Formen wenn gewünscht. */
export function pool(st, role, organic) {
  if (!organic || !st.organic?.[role]) return st[role];
  const out = { ...st[role] };
  for (const [k, w] of Object.entries(st.organic[role])) out[k] = (out[k] || 0) + w;
  return out;
}
