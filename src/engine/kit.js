// Baukasten: beschreibt alle Bestandteile eines Bandes als einstellbare Daten.
//
// Ein "kit" ist ein selbst zusammengestellter Aufbau: { rows, medallion: { kind, pendant } }.
// `rows` ist die Grundfolge vor dem Spiegeln. Startpunkt ist meist ein gewürfeltes Design (kitFrom).
//
// cleanKit() ist die Prüfstelle für alles, was von außen kommt (URL-Hash): Nur bekannte Schlüssel und
// Werte überleben, Zahlen werden begrenzt. Danach darf der Inhalt ungeprüft ins SVG.

import { createRng } from './rng.js';
import { MOTIFS, SEPARATORS, separatorHeight, drawSeparator } from './motifs.js';
import { n } from './svg.js';
import { CUTOUTS } from './geom.js';
import { MAX_STRANDS } from './body.js';
import { MAX_GROUPS, AXIS_ELEMENTS } from './axis.js';
import { TIP_KINDS, TIP_DEFAULT } from './tip.js';

const bool = (label, def = false) => ({ type: 'bool', label, def });
const pick = (label, options, def = Object.keys(options)[0]) => ({ type: 'pick', label, options, def });
const num = (label, min, max, step, def) => ({ type: 'num', label, min, max, step, def });

const CENTER = { drop: 'Tropfen', fan: 'Fächer', dot: 'Punkt' };

/** Einstellbare Teile je Motiv. Schlüssel = Felder aus variant() des Motivs. */
export const PARTS = {
  scallop: {
    center: pick('Mitte', { none: 'leer', ...CENTER }),
    inner: bool('Innerer Bogen'),
    dots: bool('Punkte außen'),
    edgeDrop: bool('Tropfen zwischen den Bögen'),
    filled: bool('Schwarz gefüllt'),
  },
  arch: {
    shape: pick('Bogenform', { onion: 'Zwiebel', pointed: 'spitz', round: 'rund' }),
    nest: num('Innere Bögen', 1, 5, 1, 2),
    center: pick('Mitte', { ...CENTER, mandala: 'Halb-Mandala' }),
    filledInner: bool('Innerster Bogen schwarz'),
    finial: bool('Tropfen auf der Spitze'),
    edgeDot: bool('Punkt zwischen den Bögen'),
    net: num('Netz (Maschen, 0 = aus)', 0, 8, 1, 0), // nicht in variant(): alte Seeds bleiben gleich
  },
  fan: {
    petals: num('Blätter', 3, 15, 1, 7),
    petalStyle: pick('Blattform', { leaf: 'Blatt', drop: 'Tropfen', line: 'Strahl' }),
    filledPetals: bool('Blätter schwarz'),
    core: pick('Kern', { solid: 'schwarz', rings: 'Ringe', dot: 'Punkt' }),
    rim: bool('Randbogen'),
    tipDots: bool('Punkte an den Spitzen'),
    edgeDrop: bool('Tropfen dazwischen'),
  },
  drops: {
    size: num('Dicke', 0.4, 1.3, 0.05, 0.7),
    filled: bool('Schwarz gefüllt'),
    innerDot: bool('Punkt innen'),
    pointIn: bool('Am Stiel hängend'),
    alt: bool('Kleine Tropfen dazwischen'),
  },
  dots: {
    r: num('Punktgröße', 0.1, 0.42, 0.01, 0.26),
    ring: bool('Als Ring'),
    alt: bool('Kleine Punkte dazwischen'),
    cluster: pick('Anordnung', { single: 'einzeln', diamond: 'Raute aus 4 Punkten' }),
  },
  beads: { kind: pick('Form', { circle: 'Ringe', oval: 'Ovale', u: 'Schlaufen', ufill: 'Schlaufen schwarz' }) },
  ladder: { kind: pick('Form', { line: 'Striche', bar: 'Balken' }) },
  zigzag: { kind: pick('Form', { fill: 'schwarz', outline: 'Kontur', chevron: 'doppelt', dot: 'mit Punkt' }) },
  lattice: { dots: bool('Punkte außen'), sideDots: bool('Punkte oben und unten') },
  spiral: { turns: num('Windungen', 0.8, 3, 0.1, 1.6), endDot: bool('Punkt in der Mitte') },
  meander: { tail: bool('Langer Haken') },
  steps: { n: num('Stufen', 2, 6, 1, 3), filled: bool('Schwarz gefüllt'), inner: bool('Innere Form') },
  sunburst: {
    rays: num('Strahlen', 5, 21, 1, 9),
    arcs: num('Bögen', 1, 3, 1, 1),
    alt: bool('Strahlen lang/kurz'),
  },
  diamonds: { filled: bool('Schwarz gefüllt'), inner: bool('Innere Raute'), edgeDot: bool('Punkt dazwischen') },
  paisley: {
    mirror: bool('Gespiegelt'),
    inner: pick('Füllung', { nest: 'verschachtelt', drop: 'Tropfen' }),
    nest2: bool('Dritte Kontur'),
    filledCore: bool('Tropfen schwarz'),
  },
  lotus: {
    filledOuter: bool('Äußere Blätter schwarz'),
    veins: bool('Blattadern'),
    bowl: bool('Schale unten'),
    dots: bool('Punkte'),
  },
  vine: { filledLeaves: bool('Blätter schwarz'), curls: bool('Ranken-Spiralen'), berries: bool('Beeren') },
  leaves: { filled: bool('Schwarz gefüllt'), stem: bool('Mit Stiel') },
  knot: {
    n: num('Reihen', 1, 3, 1, 1),
    P: pick('Länge des Knotens', { 2: 'sehr kurz', 4: 'kurz', 6: 'mittel', 8: 'lang' }, '4'),
    style: pick('Band', { ribbon: 'Band', ribbon2: 'Band mit Mittellinie', line: 'Einzelstrang' }),
  },
  peacock: {
    band: pick('Äußerer Ring', { rays: 'Strahlen', pearls: 'Perlen', scales: 'Schuppen', none: 'leer' }),
    core: pick('Kern', { heart: 'Herz', drop: 'Tropfen' }),
    hole: bool('Lichtpunkt im Kern'),
    coreSize: num('Kerngröße', 0.2, 0.46, 0.01, 0.36),
    ring: num('Lage des Rings', 0.6, 0.85, 0.01, 0.72),
    tip: num('Auge unten spitz', 0, 0.75, 0.01, 0.45),
    tall: num('Auge gestreckt', 1, 1.8, 0.01, 1.35),
    angle: num('Abspreizen der Äste', 0.5, 1.2, 0.01, 0.85),
    bend: num('Krümmung der Äste', 0, 0.9, 0.01, 0.4),
    ragged: num('Unregelmäßigkeit', 0, 0.4, 0.01, 0.1),
    bare: num('Freier Kiel', 0.03, 0.6, 0.01, 0.13),
    quill: num('Dicke des Kiels', 0.5, 2.5, 0.05, 1),
    sway: num('S-Schwung', -0.8, 0.8, 0.01, 0),
    seed: { type: 'seed', label: 'Astverlauf', def: 1 },
  },
  mandala: {
    petals: num('Blätter innen', 2, 8, 1, 5),
    layers: num('Blattkränze', 1, 2, 1, 1),
    lobes: num('Bögen am Rand', 5, 17, 1, 9),
    rim: pick('Rand', { lobes: 'Bögen', double: 'doppelt', dots: 'mit Punkten' }),
    core: pick('Kern', { heart: 'Spitzbogen', disc: 'schwarz', ring: 'Ringe' }),
    rays: bool('Strahlen in den Blättern'),
    gap: pick('Zwischen den Blüten', { lens: 'Linse', curl: 'Linse mit Ranken', dot: 'Punkte', none: 'nichts' }),
  },
  swag: {
    shape: pick('Form', { round: 'Bogen', pointed: 'Spitzbogen', v: 'V' }),
    rows: num('Punktreihen', 1, 2, 1, 1),
    sizes: pick('Punktgrößen', { accent: 'mit großen Punkten', even: 'gleich', grow: 'zur Mitte größer', shrink: 'zur Mitte kleiner' }),
    inner: pick('Innen', { trio: 'drei Tropfen', drop: 'Tropfen', lens: 'Linse', none: 'leer' }),
    filled: bool('Tropfen schwarz'),
    edgeDot: bool('Punkt zwischen den Girlanden'),
    // ab hier nicht in variant(): alte Seeds bleiben gleich
    span: num('Spannweite in Kacheln (2 = gekreuzt)', 1, 2, 1, 1),
    pendant: pick('Anhänger', { none: 'keiner', drop: 'Tropfen', diamond: 'Raute', flower: 'Blüte' }),
    inset: num('Abstand zur Nachbargirlande', 0, 0.2, 0.01, 0.1),
    space: num('Punktabstand', 1, 2, 0.05, 1),
  },
  rosette: {
    kind: pick('Art', { flower: 'Blume', sun: 'Sonnenscheibe' }),
    petals: num('Blätter', 4, 9, 1, 6),
    layers: num('Blattkränze der Blume', 1, 3, 1, 2),
    veins: bool('Adern in den Blättern', true),
    net: num('Netzgrund (Maschen, 0 = aus)', 0, 14, 1, 0),
    border: bool('Bogenkante außen'),
    fringe: bool('Fransen an der Bogenkante'),
  },
  scroll: {
    turns: num('Windungen', 0.8, 2, 0.1, 1.3),
    leaves: bool('Kleine Blätter', true),
    filled: bool('Blätter schwarz'),
    finial: pick('Spitze', { drop: 'Tropfen', diamond: 'Raute', none: 'keine' }),
    gap: pick('Zwischen den Schnörkeln', { palmette: 'Blattfächer', dot: 'Punkte', none: 'nichts' }),
  },
  heart: {
    turns: num('Windungen der Spiralen', 0.6, 2.2, 0.1, 1.3),
    nest: num('Innere Konturen', 0, 2, 1, 1),
    center: pick('Mitte', { drop: 'Tropfen', dots: 'Punkte', none: 'leer' }),
    between: pick('Zwischen den Herzen', { scales: 'Schuppen', drop: 'Tropfen', none: 'nichts' }),
    eyelet: bool('Öse an der Spitze'),
  },
  // Schmuck-Motive (jewel.js), nur über den Baukasten
  gems: {
    shape: pick('Stein', { raute: 'Raute', kristall: 'Kristall' }),
    edge: pick('Dazwischen', { dot: 'Punkt', gem: 'kleine Raute', none: 'nichts' }),
  },
  crystals: {
    short: bool('Kurze Kristalle dazwischen'),
    stem: bool('An einem Stiel'),
    dot: bool('Punkt an der Spitze'),
  },
  bowls: {
    drop: pick('Tropfen in der Schale', { fill: 'schwarz', line: 'Kontur', none: 'keiner' }),
    edge: pick('Am Treffpunkt', { dot: 'Punkt', spike: 'Spitze', none: 'nichts' }),
    inner: bool('Zweiter Bogen innen'),
    open: pick('Öffnung', { aussen: 'von der Linie weg', linie: 'zur Linie hin' }),
  },
  antler: {
    tines: num('Zinken je Kachel', 1, 3, 1, 2),
    lean: pick('Neigung', { rechts: 'nach rechts', links: 'nach links' }),
    both: bool('Nach beiden Seiten'),
    fork: bool('Mit Nebenzinke'),
    tipDot: bool('Punkt an der Spitze'),
  },
  curlheart: {
    edge: pick('Dazwischen', { dot: 'Punkt', drop: 'Tropfen', none: 'nichts' }),
  },
};

/** Bausteine der Einzelfeder in den Looks fließend, Ornament und Locken (Felder aus plumeVariant). */
const PLUME_PARTS = {
  core: pick('Kern', { heart: 'Herz', drop: 'Tropfen', iris: 'Rund' }),
  coreSize: num('Kerngröße', 0.18, 0.55, 0.01, 0.38),
  rows: num('Blütenkränze außen', 0, 3, 1, 1),
  inner: bool('Blütenkranz innen'),
  petals: num('Blütenblätter', 8, 36, 1, 24),
  petalShape: pick('Blattform', { round: 'rund', pointed: 'spitz' }),
  fill: pick('Füllung des Auges', { dots: 'Punkte', lines: 'Linien' }),
  shade: num('Punktschattierung', 0, 1, 0.05, 0.7),
  double: bool('Doppelte Kontur mit Zierflamme'),
  tall: num('Auge gestreckt', 1.2, 2.2, 0.01, 1.6),
  flame: num('Flammenspitze', 0, 1, 0.01, 0.7),
  lean: num('Spitze geneigt', -1, 1, 0.01, 0),
  curl: num('Kringel an den Spitzen', -0.5, 2.5, 0.05, 1),
  spread: num('Abspreizen der Äste', 0.6, 1.4, 0.01, 1),
  tuft: num('Äste je Strähne', 1, 10, 1, 5),
  taper: num('An- und abschwellender Strich', 0, 2, 0.05, 1),
  ragged: num('Unregelmäßigkeit', 0, 0.5, 0.01, 0.15),
  tails: bool('Spitzen lösen sich in Punkte auf'),
  tipDots: bool('Punkte an den Spitzen'),
  buds: bool('Knospen an den Spitzen'),
  bare: num('Freier Kiel', 0.02, 0.6, 0.01, 0.1),
  quill: num('Dicke des Kiels', 0.4, 2.5, 0.05, 1),
  sway: num('S-Schwung', -0.8, 0.8, 0.01, 0),
  pendant: pick('Anhänger', { none: 'keiner', chain: 'Perlen', drop: 'Tropfen' }),
  symmetric: bool('Beide Seiten gleich'),
  seed: { type: 'seed', label: 'Astverlauf', def: 1 },
};
export const featherPartsOf = (look) => (look === 'klassisch' ? PARTS.peacock : PLUME_PARTS);
/** Prüft die Bausteine einer Einzelfeder (auch aus dem Link). */
export const cleanFeather = (look, raw) => cleanAll(featherPartsOf(look), raw);

/** Knoten: Kreuzungen eines Viertels, die einzeln aufgebrochen werden können (Rest wird gespiegelt). */
export function knotNodes(p) {
  const out = [];
  for (let b = 1; b <= p.n; b++) for (let a = 0; a <= p.P / 2; a++) if ((a + b) % 2 === 0) out.push([a, b]);
  return out;
}
export function setKnotBreak(p, a, b, type) {
  for (const aa of [a, (p.P - a) % p.P])
    for (const bb of [b, 2 * p.n - b]) {
      if (type === 'h' || type === 'v') p.breaks[`${aa},${bb}`] = type;
      else delete p.breaks[`${aa},${bb}`];
    }
}

/** Einstellungen jeder Motivzeile. */
export const ROW_PARTS = {
  aspect: num('Höhe', 0.2, 3, 0.05, 1),
  m: num('Wiederholungen je Kachel', 1, 8, 1, 1),
  line: num('Linienstärke der Zeile', 0.5, 2, 0.05, 1),
  shift: num('Seitlich versetzt', 0, 0.95, 0.05, 0),
  width: num('Breite in der Kachel', 0.3, 1, 0.05, 1),
  overlap: num('In die Nachbarzeile geschoben', 0, 1.5, 0.05, 0),
  dir: pick('Richtung', { up: 'nach oben', down: 'nach unten' }),
};
export const SEP_PARTS = {
  kind: pick('Art', Object.fromEntries(Object.entries(SEPARATORS).map(([k, s]) => [k, s.label]))),
  size: num('Höhe', 0.5, 5, 0.1, 1),
  open: bool('Am Mittelstück unterbrochen'),
  hole: pick('Aussparung (nur „Balken mit Aussparungen“)', CUTOUTS),
};
export const FX_PARTS = {
  echoStyle: pick('Begleitlinie', { line: 'Linie', dots: 'Punkte', none: 'keine' }),
  gusset: pick('Zwickel', { drop: 'Tropfen', sprig: 'Zweig', dots: 'Punkte', none: 'keine' }),
};
export const MEDALLION_PARTS = {
  kind: pick('Mittelstück', { fan: 'Fächer', lotus: 'Lotus', arch: 'Spitzbogen', krone: 'Krone' }),
  pendant: pick('Anhänger', { drops: 'Tropfen', chain: 'Kette', tassel: 'Quaste', feather: 'Feder', none: 'keiner', kristall: 'Kette mit Kristall' }),
};

const obj = (v) => (v && typeof v === 'object' ? v : {});

function cleanValue(def, v) {
  if (def.type === 'bool') return typeof v === 'boolean' ? v : def.def;
  if (def.type === 'pick') return Object.hasOwn(def.options, String(v)) ? String(v) : def.def;
  if (def.type === 'seed') return Number.isInteger(v) && v > 0 && v < 1e9 ? v : def.def;
  if (typeof v !== 'number' || !Number.isFinite(v)) return def.def;
  const c = Math.max(def.min, Math.min(def.max, v));
  return def.step === 1 ? Math.round(c) : +c.toFixed(4);
}
const cleanAll = (defs, raw) => Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, cleanValue(d, obj(raw)[k])]));

/** Parameter eines Motivs prüfen und fehlende ergänzen. */
export function cleanParts(motif, raw) {
  const p = cleanAll(PARTS[motif], raw);
  if (motif === 'knot') {
    p.P = p.n > 1 ? Math.max(4, +p.P) : +p.P;
    p.breaks = {};
    const br = obj(obj(raw).breaks);
    for (const [a, b] of knotNodes(p)) {
      const t = Object.hasOwn(br, `${a},${b}`) ? br[`${a},${b}`] : null;
      setKnotBreak(p, a, b, t);
    }
  }
  return p;
}

function cleanRow(raw) {
  const r = obj(raw);
  if (r.type === 'sep') return { type: 'sep', ...cleanAll(SEP_PARTS, r) };
  if (r.type !== 'motif' || typeof r.motif !== 'string' || !Object.hasOwn(PARTS, r.motif)) return null;
  const fx = obj(r.fx);
  const row = {
    type: 'motif',
    motif: r.motif,
    role: ['main', 'filler', 'fringe', 'trim'].includes(r.role) ? r.role : 'filler',
    ...cleanAll(ROW_PARTS, r),
    p: cleanParts(r.motif, r.p),
    fx: { ...cleanAll(FX_PARTS, fx), alt: cleanParts(r.motif, fx.alt) },
  };
  const M = MOTIFS[r.motif];
  if (M.aspectFor) row.aspect = M.aspectFor(row.p);
  return row;
}

/** Größte Zahl an Zeilen im Baukasten. */
export const MAX_ROWS = 20;

/** Prüft einen Aufbau. Gibt null zurück, wenn nichts Brauchbares übrig bleibt. */
export function cleanKit(raw) {
  const rows = Array.isArray(raw?.rows) ? raw.rows.slice(0, MAX_ROWS).map(cleanRow).filter(Boolean) : [];
  return rows.some((r) => r.type === 'motif') ? { rows, medallion: cleanAll(MEDALLION_PARTS, raw.medallion) } : null;
}

/** Gewürfeltes Design -> bearbeitbarer Aufbau (Kopie). */
export const kitFrom = (design) =>
  cleanKit({
    rows: design.base,
    medallion: { kind: design.medallion.kind || (design.organic ? 'lotus' : 'fan'), pendant: design.medallion.pendant },
  });

/** Neue Motivzeile mit fester Grundvariante (bei jedem Aufruf gleich) bzw. gewürfelt, wenn seed angegeben ist. */
export function newRow(motif, { role = 'filler', m, dir = 'up', seed = 3, complexity = 0.6 } = {}) {
  const M = MOTIFS[motif];
  const rng = createRng(seed);
  const [lo, hi] = role === 'main' ? M.aspect.main : M.aspect.small;
  return cleanRow({
    type: 'motif', motif, role, dir, m: m ?? (role === 'main' ? 1 : (M.fillerM || [2])[0]), aspect: (lo + hi) / 2,
    p: M.variant(rng, complexity, role), fx: { alt: M.variant(rng, complexity, role) },
  });
}
export const newSep = (kind = 'single') => cleanRow({ type: 'sep', kind });

export const rowLabel = (r) => (r.type === 'sep' ? SEPARATORS[r.kind].label : MOTIFS[r.motif].label);

/** Kleines Vorschaubild einer Zeile bzw. eines Motivs. */
export function thumb(row) {
  const w = 20;
  let h;
  let s;
  if (row.type === 'sep') {
    h = 8;
    const sh = separatorHeight(row.kind, 0.7, w, row.size);
    s = `<g transform="translate(0 ${n((h - sh) / 2)})">${drawSeparator(row.kind, w, sh, 0.7, { w: w / 2, hole: row.hole })}</g>`;
  } else {
    h = w * row.aspect;
    const ctx = { sw: 0.7, thinW: 0.4, thin: (x) => (x ? `<g stroke-width="0.4">${x}</g>` : x), echoGap: 0, echoStyle: 'line', dotwork: false, shapes: {} };
    const t = MOTIFS[row.motif].draw(w, h, row.p, ctx);
    s = t.body + (t.edge ? t.edge + `<g transform="translate(${w} 0)">${t.edge}</g>` : '');
    if (row.dir === 'down') s = `<g transform="translate(0 ${n(h)}) scale(1 -1)">${s}</g>`;
  }
  return `<svg viewBox="-1 -1 ${w + 2} ${n(h + 2)}" aria-hidden="true"><g fill="none" stroke="#000" stroke-width="0.7" stroke-linecap="round" stroke-linejoin="round">${s}</g></svg>`;
}

/** Bausteine der Lilie (Felder aus lilyVariant). */
export const LILY_PARTS = {
  flowers: num('Blüten', 1, 3, 1, 1),
  petalWidth: num('Breite der Blütenblätter', 0.2, 0.55, 0.01, 0.38),
  recurve: num('Spitzen zurückgebogen', 0, 1.6, 0.05, 0.8),
  lean: num('Neigung der Blüte', -1.5, 1.5, 0.05, 0.5),
  stamens: num('Staubblätter', 0, 6, 1, 6),
  spots: num('Sprenkel', 0, 1, 0.05, 0.4),
  midrib: bool('Mittellinie in den Blütenblättern', true),
  shade: num('Punktschattierung', 0, 1, 0.05, 0),
  bold: num('Kontur kräftiger', 1, 2.2, 0.05, 1),
  buds: num('Knospen', 0, 3, 1, 1),
  budLen: num('Länge der Knospen', 0.12, 0.35, 0.01, 0.22),
  leaves: num('Blätter', 0, 7, 1, 2),
  leafLen: num('Länge der Blätter', 0.12, 0.45, 0.01, 0.26),
  leafWidth: num('Breite der Blätter', 0.06, 0.3, 0.01, 0.16),
  leafStyle: pick('Blätter', { line: 'Umriss mit Ader', dots: 'Punktschattiert', half: 'halb schwarz', solid: 'schwarz' }),
  stemWidth: num('Dicke des Stiels', 1, 5, 0.1, 1),
  sway: num('S-Schwung', -0.8, 0.8, 0.01, 0),
  sprig: bool('Schleierkraut daneben'),
  trail: pick('Punktspur', { none: 'keine', top: 'über der Blüte', both: 'oben und am Stiel', spray: 'Streupunkte' }),
  petalTip: num('Spitzen rund', 0, 1, 0.05, 0),
  ruffle: num('Wellige Kante', 0, 1, 0.05, 0),
  fold: bool('Umschlag an den Spitzen'),
  shadeFrom: pick('Schattierung', { base: 'am Ansatz', edge: 'Ansatz und Ränder' }),
  anther: pick('Staubbeutel', { bar: 'Strich', drop: 'gefüllter Tropfen' }),
  droop: num('Fäden gebogen', -1, 1, 0.05, 0.25),
  taper: num('Stiel läuft spitz aus', 0, 1, 0.05, 0),
  leafS: num('S-Form der Blätter', 0, 1, 0.05, 0),
  slimBuds: bool('Knospen schlank'),
  seed: { type: 'seed', label: 'Anordnung', def: 1 },
};
/** Prüft die Bausteine einer Lilie (auch aus dem Link). */
export const cleanLily = (raw) => cleanAll(LILY_PARTS, raw);

// Körperformen: Bausteine eines Looks. Je Strang vier Werte; die Oberfläche zeigt nur die ersten `count` Stränge.
const ENDS = { spitz: 'spitz', schräg: 'schräg', gerade: 'gerade', rund: 'rund' };
export const BODY_PARTS = {
  count: num('Stränge', 1, MAX_STRANDS, 1, 1),
  ...Object.fromEntries(
    Array.from({ length: MAX_STRANDS }, (_, k) => k + 1).flatMap((i) => [
      ['w' + i, num(`Strang ${i}: Breite in mm`, 0.3, 20, 0.05, 1)],
      ['y' + i, num(`Strang ${i}: Versatz in mm`, -40, 40, 0.1, 0)],
      ['a' + i, num(`Strang ${i}: Anfang`, 0, 0.9, 0.01, 0)],
      ['b' + i, num(`Strang ${i}: Ende`, 0.1, 1, 0.01, 1)],
    ])
  ),
  peak: num('Dickste Stelle', 0.05, 0.95, 0.01, 0.5),
  taper: num('Verjüngung zu den Enden', 1, 4, 0.05, 2),
  fan: num('Fächerung', -1, 1, 0.01, 0),
  endA: pick('Anfang', ENDS),
  endB: pick('Ende', ENDS),
  slant: num('Schräge der Enden', 0.3, 2, 0.05, 1),
  cutBlocks: num('Unterbrechung: Blöcke', 0, 8, 1, 0),
  cutAt: num('Unterbrechung: Lage', 0.1, 0.9, 0.01, 0.5),
  side: pick('Seite der Verzierungen', { plus: 'rechts der Kurve', minus: 'links der Kurve' }),
  dots: pick('Punkte', { none: 'keine', ends: 'hinter den Spitzen', row: 'Reihe', rosette: 'Rosetten aus 4 Punkten' }),
  dotD: num('Punktgröße in mm', 0.6, 2.5, 0.05, 0.8),
  bars: num('Querstriche am Ende', 0, 6, 1, 0),
  feathers: num('Federstriche', 0, 40, 1, 0),
  featherLen: num('Länge der Federstriche in mm', 3, 15, 0.1, 8),
  hooks: num('Haken', 0, 30, 1, 0),
  hookLen: num('Länge der Haken in mm', 3, 15, 0.1, 6),
  holes: pick('Aussparungen im breitesten Strang', { none: 'keine', ...CUTOUTS }),
  holeSize: num('Größe der Aussparungen', 0.3, 0.9, 0.01, 0.6),
  bandEnds: pick('Enden des Bandes', { spitz: 'Spitze', tropfen: 'Tropfen', gerade: 'gerade' }),
  bandTip: num('Länge der Enden (× Bandhöhe)', 0.2, 1.5, 0.01, 0.6),
  thorns: num('Dornen je Seite', 0, 24, 1, 0),
  thornLen: num('Länge der Dornen in mm', 3, 60, 0.1, 12),
  thornW: num('Breite der Dornen in mm', 0.4, 6, 0.05, 2),
  thornAngle: num('Winkel der Dornen in Grad', 10, 85, 1, 45),
  thornCurl: num('Krümmung der Dornen in Grad', -90, 150, 1, 30),
  thornSym: pick('Anordnung', { spiegel: 'gespiegelt', versetzt: 'versetzt', einseitig: 'nur eine Seite' }),
  thornDir: pick('Richtung der Dornen', { zurueck: 'zum Anfang', vor: 'zum Ende' }),
  loops: pick('Schlaufen', { none: 'keine', alle: 'alle Dornen', wechsel: 'jeder zweite' }),
  thornDots: pick('Punkte an den Dornen', { none: 'keine', spitzen: 'hinter den Spitzen' }),
};
/** Bausteine prüfen; Look „Achse“ hat eigene (AXIS_PARTS). */
export const cleanBody = (raw, look) => (look === 'achse' ? cleanAxis(raw) : cleanAll(BODY_PARTS, raw));

/** Endstück einer Körperlinie (eigener Zustand, hängt nicht an der Nummer; im Link als kt). */
export const TIP_PARTS = {
  kind: pick('Endstück', TIP_KINDS, TIP_DEFAULT.kind),
  at: pick('Endstück sitzt', { ende: 'am Ende', anfang: 'am Anfang' }, TIP_DEFAULT.at),
  size: num('Größe des Endstücks in mm', 3, 40, 0.5, TIP_DEFAULT.size),
  n: num('Blätter / Teile', 1, 12, 1, TIP_DEFAULT.n),
  dots: pick('Punkte', { none: 'keine', aussen: 'außen dazu' }, TIP_DEFAULT.dots),
  side: pick('Locke rollt sich (Locke, Ranke)', { plus: 'nach rechts', minus: 'nach links' }, TIP_DEFAULT.side),
};
export const cleanTip = (raw) => cleanAll(TIP_PARTS, raw);
/** Regler zum gewählten Endstück (ohne die Wahl selbst, die steht als Knöpfe darüber). */
export const tipPartsFor = (kind) =>
  Object.fromEntries(Object.entries(TIP_PARTS).filter(([k]) => k !== 'kind' && kind !== 'none' && (k !== 'side' || kind === 'locke' || kind === 'ranke')));

/** Blattfächer am Treffpunkt eines Paares (Strang-Looks und Tribal). n = 0: aus. */
export const FAN_DEFAULT = { n: 0, size: 20, shape: 'blatt' };
export const FAN_PARTS = {
  n: num('Blätter im Fächer (0 = aus)', 0, 9, 1, FAN_DEFAULT.n),
  size: num('Größe des Fächers in mm', 4, 60, 0.5, FAN_DEFAULT.size),
  shape: pick('Form der Blätter', { blatt: 'spitze Blätter', tropfen: 'Tropfen' }, FAN_DEFAULT.shape),
};
export const cleanFan = (raw) => cleanAll(FAN_PARTS, raw);

/** Bausteine einer Achse (Look „Achse“ und „Mitte dazu“), je Gruppe mit Nummer. */
export const AXIS_PARTS = {
  groups: num('Gruppen', 1, MAX_GROUPS, 1, 1),
  ...Object.fromEntries(
    Array.from({ length: MAX_GROUPS }, (_, k) => k + 1).flatMap((i) => [
      ['e' + i, pick(`Gruppe ${i}: Element`, AXIS_ELEMENTS)],
      ['n' + i, num(`Gruppe ${i}: Anzahl`, 1, 8, 1, 1)],
      ['s' + i, num(`Gruppe ${i}: Größe in mm`, 1.5, 120, 0.1, 6)],
      ['r' + i, num(`Gruppe ${i}: Breite (× Größe)`, 0.3, 3, 0.01, 0.7)],
      ['f' + i, num(`Gruppe ${i}: Größe am Ende (× Anfang)`, 0.3, 2, 0.01, 1)],
      ['u' + i, pick(`Gruppe ${i}: Spitze zeigt`, { oben: 'nach oben', unten: 'nach unten', wechsel: 'im Wechsel' })],
      ['d' + i, num(`Gruppe ${i}: Abstand der Elemente in mm`, 0.6, 15, 0.1, 1.5)],
      ['t' + i, num(`Gruppe ${i}: Länge der Spitzen in mm (0 = keine)`, 0, 40, 0.1, 0)],
      ['k' + i, pick(`Gruppe ${i}: Spitzen`, { beide: 'oben und unten', oben: 'nur oben', unten: 'nur unten' })],
      ['o' + i, pick(`Gruppe ${i}: seitliche Ausläufer`, { none: 'keine', punkte: 'Punkte', tropfen: 'Tropfen', dorn: 'Dornen' })],
      ['a' + i, num(`Gruppe ${i}: Länge der Ausläufer in mm`, 1, 25, 0.1, 4)],
      ['g' + i, num(`Gruppe ${i}: Lücke darunter in mm`, 0.6, 120, 0.1, 10)],
      ['tn' + i, num(`Gruppe ${i}: Dornen je Seite`, 0, 16, 1, 4)],
      ['tl' + i, num(`Gruppe ${i}: Länge der Dornen in mm`, 3, 60, 0.1, 12)],
      ['tw' + i, num(`Gruppe ${i}: Breite der Dornen in mm`, 0.4, 6, 0.05, 2)],
      ['ta' + i, num(`Gruppe ${i}: Winkel der Dornen in Grad`, 10, 85, 1, 45)],
      ['tc' + i, num(`Gruppe ${i}: Krümmung der Dornen in Grad`, -90, 150, 1, 30)],
      ['tv' + i, pick(`Gruppe ${i}: Dornen zeigen`, { oben: 'nach oben', unten: 'nach unten' })],
      ['tp' + i, pick(`Gruppe ${i}: Schlaufen`, { none: 'keine', alle: 'alle Dornen', wechsel: 'jeder zweite' })],
      ['td' + i, pick(`Gruppe ${i}: Punkte an den Dornen`, { none: 'keine', spitzen: 'hinter den Spitzen' })],
    ])
  ),
};
export const cleanAxis = (raw) => cleanAll(AXIS_PARTS, raw);
const TRIBAL_ONLY = ['tn', 'tl', 'tw', 'ta', 'tc', 'tv', 'tp', 'td'];
const NOT_TRIBAL = ['o', 'a']; // seitliche Ausläufer
const TRIBAL_AXIS_LABELS = { s: 'Länge in mm', r: 'Breite der Mittellinie (× Länge / 12)', n: 'Anzahl' };
/**
 * Regler der vorhandenen Gruppen (parts: Bausteine oder Anzahl der Gruppen); die Lücke unter der letzten Gruppe gibt es
 * nicht. Tribal-Regler nur bei Gruppen mit Element Tribal, Ausläufer nur bei den anderen.
 */
export function axisPartsFor(parts) {
  const groups = typeof parts === 'number' ? parts : parts.groups;
  const out = {};
  for (const [k, d] of Object.entries(AXIS_PARTS)) {
    if (k === 'groups') {
      out[k] = d;
      continue;
    }
    const [, pre, num] = k.match(/^([a-z]+)(\d+)$/);
    const i = +num;
    const tribal = typeof parts === 'object' && parts['e' + i] === 'tribal';
    if (i > groups || k === 'g' + groups) continue;
    if (TRIBAL_ONLY.includes(pre) && !tribal) continue;
    if (NOT_TRIBAL.includes(pre) && tribal) continue;
    out[k] = tribal && TRIBAL_AXIS_LABELS[pre] ? { ...d, label: `Gruppe ${i}: ${TRIBAL_AXIS_LABELS[pre]}` } : d;
  }
  return out;
}
/**
 * Muster für den Look „Band“ (aus dem Reiter Band übernommen, steht im Link als kband). opts = Bitmaske wie o= im Link,
 * tile = Kachelbreite in mm. Gibt null zurück, wenn das Muster unbrauchbar ist.
 */
export function cleanBand(raw, styles) {
  const r = obj(raw);
  const seed = Math.floor(Number(r.seed));
  if (!(seed > 0) || typeof r.style !== 'string' || !Object.hasOwn(styles, r.style)) return null;
  const clamp = (v, lo, hi, def) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : def);
  return {
    seed, style: r.style, complexity: clamp(r.complexity, 0, 100, 55), symmetric: r.symmetric === true,
    strokeWidth: clamp(r.strokeWidth, 0.2, 1.5, 0.5), opts: Math.round(clamp(r.opts, 0, 255, 0)),
    kit: cleanKit(r.kit), tile: clamp(r.tile, 2, 100, 20),
  };
}
/** Bausteine, die zur gewählten Anzahl Stränge passen (für die Oberfläche). */
const BAND_KEYS = ['bandEnds', 'bandTip'];
const THORN_KEYS = ['thorns', 'thornLen', 'thornW', 'thornAngle', 'thornCurl', 'thornSym', 'thornDir', 'loops', 'thornDots'];
// Tribal: Mittellinie (Strang 1) und Dornen
const TRIBAL_KEYS = ['w1', 'peak', 'taper', 'endA', 'endB', 'slant', ...THORN_KEYS, 'dotD', 'side'];
const TRIBAL_LABELS = { w1: 'Breite der Mittellinie in mm', side: 'Seite bei „nur eine Seite“' };
export const bodyPartsFor = (count, look) =>
  look === 'achse' ? axisPartsFor(count) : Object.fromEntries(
    Object.entries(BODY_PARTS).map(([k, v]) => [k, look === 'tribal' && TRIBAL_LABELS[k] ? { ...v, label: TRIBAL_LABELS[k] } : v]).filter(([k]) =>
      look === 'band'
        ? BAND_KEYS.includes(k)
        : look === 'tribal'
          ? TRIBAL_KEYS.includes(k)
          : !BAND_KEYS.includes(k) && !THORN_KEYS.includes(k) && (!/^[wyab]\d$/.test(k) || +k.slice(1) <= count)
    )
  );
