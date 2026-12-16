// Körperformen (Reiter „Körper“): Stränge entlang einer Leitkurve, als Paar links/rechts gespiegelt.
//
// Gezeichnet wird „gerade“ in (s, y): s = Bogenlänge auf der Leitkurve, y = Abstand quer dazu. spine.map() legt
// jeden Punkt auf die Kurve. Alles ist gefüllte Fläche (Breite ändert sich), keine Konturen.
//
// Abstände: Stränge, die sich näher als 0,3 mm kommen, laufen ineinander (die Lücke wird geschlossen) oder enden.
// Verzierungen werden nur gesetzt, wo sie 0,3 mm Platz zu allem haben (Punktraster dotGrid, gemessen auf der Kurve).

import { createRng } from './rng.js';
import { n } from './svg.js';
import { dotGrid, pointInPoly, taperStroke, cutoutShape, cutoutHeight, CUT_BRIDGE } from './geom.js';
import { bendWith } from './bend.js';
import { compose, applyKit } from './compose.js';
import { render } from './render.js';
import { makeSpine, roundSpine, SPINE_PRESETS } from './spine.js';

/** Lichter Abstand zwischen zwei schwarzen Flächen in mm. */
const CLEAR = 0.3;
/** Messfehler des Punktrasters (Randpunkte alle 0,2 mm): wird beim Prüfen aufgeschlagen. */
const SLACK = 0.1;
const DS = 0.25; // Abtastung entlang der Kurve in mm
export const MAX_STRANDS = 6;

export const BODY_LOOKS = { fein: 'Feine Linien', breit: 'Breite Stränge', fahne: 'Fahne', band: 'Band' };

/** Regler: Grenzen gelten für Oberfläche und URL-Hash. Die Länge steckt in den Kurvenpunkten. */
export const BODY_PARAMS = {
  gap: { min: 0, max: 200, def: 40 }, //  Abstand der Kurve zur Mittelachse in mm
  hip: { min: 150, max: 450, def: 280 }, // Abstand der Hüftknochen in mm (nur für die Vorlagen)
};

const lerp = (a, b, t) => a + (b - a) * t;

/** Würfelt die Bausteine eines Looks (Daten, keine Maße der Kurve). */
export function bodyVariant(look, rng) {
  const p = {
    count: 1, peak: rng.range(0.35, 0.65), taper: rng.range(1.6, 3), fan: 0, endA: 'spitz', endB: 'spitz', slant: 1,
    dots: 'none', dotD: 0.8, side: 'plus', bars: 0, feathers: 0, featherLen: 8, hooks: 0, hookLen: 6, cutBlocks: 0, cutAt: 0.5,
    holes: 'none', holeSize: 0.6, bandEnds: 'spitz', bandTip: 0.6,
  };
  for (let i = 1; i <= MAX_STRANDS; i++) Object.assign(p, { ['w' + i]: 1, ['y' + i]: 0, ['a' + i]: 0, ['b' + i]: 1 });
  const strands = (count, w, step) => {
    p.count = count;
    let y = 0;
    for (let i = 1; i <= count; i++) {
      const wi = w(i);
      if (i > 1) y += p['w' + (i - 1)] / 2 + wi / 2 + step();
      Object.assign(p, {
        ['w' + i]: +wi.toFixed(2), ['y' + i]: +y.toFixed(2),
        ['a' + i]: i === 1 ? 0 : +rng.range(0, 0.3).toFixed(2), ['b' + i]: i === 1 ? 1 : +rng.range(0.7, 1).toFixed(2),
      });
    }
  };
  if (look === 'breit') {
    strands(rng.int(2, 4), (i) => (i === 1 ? rng.range(6, 13) : rng.range(1.5, 7)), () => rng.range(1.5, 4.5));
    Object.assign(p, {
      fan: rng.chance(0.5) ? rng.range(-0.5, 0.5) : 0,
      endB: rng.pick(['spitz', 'spitz', 'schräg', 'gerade']),
      slant: rng.range(0.6, 1.6),
      dots: rng.pick(['none', 'rosette', 'row']),
      dotD: rng.range(0.9, 1.6),
      side: rng.pick(['plus', 'minus']),
      hooks: rng.chance(0.3) ? rng.int(6, 14) : 0,
      hookLen: rng.range(5, 9),
      cutBlocks: rng.chance(0.3) ? rng.int(3, 5) : 0,
      cutAt: rng.range(0.3, 0.7),
      holes: rng.chance(0.3) ? rng.pick(['raute', 'kreuz', 'pfeil', 'keil', 'strich', 'haken']) : 'none',
    });
  } else if (look === 'band') {
    Object.assign(p, { bandEnds: rng.pick(['spitz', 'spitz', 'tropfen', 'gerade']), bandTip: +rng.range(0.4, 1).toFixed(2) });
  } else if (look === 'fahne') {
    strands(rng.int(1, 2), (i) => (i === 1 ? rng.range(1.4, 2.6) : rng.range(0.6, 1)), () => rng.range(1.2, 2.5));
    Object.assign(p, {
      feathers: rng.int(10, 24), featherLen: rng.range(6, 12), side: rng.pick(['plus', 'minus']), peak: rng.range(0.25, 0.45),
      dots: rng.pick(['none', 'ends']),
    });
  } else {
    strands(rng.int(2, 4), (i) => (i === 1 ? rng.range(1.2, 3) : rng.range(0.4, 1.2)), () => rng.range(1.2, 3.5));
    Object.assign(p, {
      fan: rng.chance(0.5) ? rng.range(-0.7, 0.7) : 0,
      dots: rng.pick(['none', 'none', 'ends', 'row']),
      dotD: rng.range(0.7, 1.2),
      side: rng.pick(['plus', 'minus']),
      bars: rng.chance(0.3) ? rng.int(2, 4) : 0,
    });
  }
  for (const k of ['peak', 'taper', 'fan', 'slant', 'dotD', 'featherLen', 'hookLen', 'cutAt']) p[k] = +p[k].toFixed(2);
  return p;
}

/** Gewürfelte Bausteine eines Looks (Startpunkt für „Bausteine“). */
export const bodyLookVariant = (look, seed) => bodyVariant(look, createRng(seed));

// --- Stränge -----------------------------------------------------------------------

/** Breitenverlauf 0 … 1: Spitze Enden laufen auf 0 aus, andere bleiben voll breit. */
function profile(t, { peak, taper, endA, endB }) {
  const before = t < peak;
  if ((before && endA !== 'spitz') || (!before && endB !== 'spitz')) return 1;
  const u = before ? t / peak : (1 - t) / (1 - peak);
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), taper);
}

/** Umriss eines Strangstücks aus Abtastwerten [s, lo, hi]. ends wie bei taperStroke. */
function outline(smp, ends, slant) {
  if (smp.length < 2) return null;
  const top = smp.map(([s, lo]) => [s, lo]);
  let bottom = smp.map(([s, , hi]) => [s, hi]);
  const cap = (i, dir) => {
    const [s, lo, hi] = smp[i];
    const [c, r] = [(lo + hi) / 2, (hi - lo) / 2];
    const out = [];
    for (let k = 1; k < 12; k++) {
      const a = (Math.PI * k) / 12;
      out.push([s + dir * r * Math.sin(a), c - dir * r * Math.cos(a)]);
    }
    return out;
  };
  let t = top;
  const last = smp.length - 1;
  if (ends[1] === 'schräg') bottom = bottom.filter(([s]) => s <= smp[last][0] - slant * (smp[last][2] - smp[last][1]));
  if (ends[0] === 'schräg') t = t.filter(([s]) => s >= smp[0][0] + slant * (smp[0][2] - smp[0][1]));
  if (t.length < 1 || bottom.length < 1) return null;
  return [...t, ...(ends[1] === 'rund' ? cap(last, 1) : []), ...bottom.reverse(), ...(ends[0] === 'rund' ? cap(0, -1) : [])];
}

/** Geschlossener Umriss mit Punkten im Abstand von höchstens step. */
function densify(poly, step) {
  return boundary(poly, step);
}

/** Randpunkte einer Fläche im Abstand von höchstens 0,2 mm (für das Punktraster). */
function boundary(poly, step = 0.2) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  return out;
}

/**
 * Zeichnet die rechte Seite.
 * @returns {{ polys: [[x,y]][] (Stränge zuerst, Feld strands = Anzahl), dots: [x,y,r][], fold: boolean }}
 */
function drawBody(spine, p) {
  const L = spine.length;
  const count = Math.max(1, Math.min(MAX_STRANDS, p.count));
  const kAt = (s) => spine.at(s).k;
  let fold = false;
  const mapAll = (poly) =>
    poly.map(([s, y]) => {
      if (1 - kAt(Math.max(0, Math.min(L, s))) * y < 0.05) fold = true;
      return spine.map([s, y]);
    });

  // 1. Abtastwerte je Strang: [s, lo, hi], dazu Mitte für Kappen
  const strands = [];
  for (let i = 1; i <= count; i++) {
    const a = Math.min(p['a' + i], p['b' + i] - 0.05);
    const s0 = a * L;
    const s1 = Math.max(s0 + 5, p['b' + i] * L);
    const smp = [];
    const steps = Math.max(2, Math.round((s1 - s0) / DS));
    for (let j = 0; j <= steps; j++) {
      const s = s0 + ((s1 - s0) * j) / steps;
      const yc = p['y' + i] * (1 + p.fan * ((2 * s) / L - 1));
      const w = p['w' + i] * profile(j / steps, p);
      smp.push([s, yc - w / 2, yc + w / 2, w, yc]); // Ränder (werden angepasst), Breite und Mitte bleiben
    }
    strands.push({ i, smp, touches: new Set() });
  }

  // 2. Zu enge Lücken zwischen Strängen schließen (laufen ineinander). Auf der Innenseite einer Biegung wird die Lücke
  //    kleiner (Faktor 1 − k·y), dort muss sie gerade entsprechend größer sein. 1,2 = Luft für schräge Kanten.
  for (const [ix, st] of strands.entries())
      for (const q of st.smp) {
        const [s] = q;
        for (const other of strands.slice(0, ix)) {
          const o = other.smp;
          const j = Math.round((s - o[0][0]) / ((o[o.length - 1][0] - o[0][0]) / (o.length - 1) || 1));
          if (j < 0 || j >= o.length) continue;
          const [, lo, hi] = o[j];
          if (q[2] >= lo && q[1] <= hi) {
            st.touches.add(other.i);
            continue;
          }
          const below = q[1] > hi;
          const g = below ? q[1] - hi : lo - q[2];
          const ym = below ? (q[1] + hi) / 2 : (lo + q[2]) / 2;
          const need = (CLEAR * 1.2) / Math.max(0.25, 1 - kAt(s) * ym);
          if (g < need) {
            if (below) q[1] = hi - 0.02;
            else q[2] = lo + 0.02;
            st.touches.add(other.i);
          }
        }
      }

  // 3. Unterbrechung: Hauptstrang (breitester) wird in einem Abschnitt in Blöcke zerlegt
  let main = 0;
  strands.forEach((st, k) => (p['w' + st.i] > p['w' + strands[main].i] ? (main = k) : 0));
  const pieces = []; // [Strang, Abtastwerte, Enden]
  for (const [k, st] of strands.entries()) {
    const ends = [p.endA, p.endB];
    if (k !== main || !p.cutBlocks) {
      pieces.push([st, st.smp, ends]);
      continue;
    }
    const w = p['w' + st.i];
    const block = Math.max(2.5, w * 0.7);
    const gapC = Math.max(1, CLEAR / 0.25); // auch auf der Innenseite enger Biegungen noch ≥ 0,3 mm
    const span = p.cutBlocks * block + (p.cutBlocks + 1) * gapC;
    const c0 = Math.max(st.smp[0][0] + 5, p.cutAt * L - span / 2);
    const cuts = [[-Infinity, c0]];
    let s = c0 + gapC;
    for (let b = 0; b < p.cutBlocks; b++, s += block + gapC) cuts.push([s, s + block]);
    cuts.push([s, Infinity]);
    cuts.forEach(([u, v], b) => {
      const part = st.smp.filter(([x]) => x >= u && x <= v);
      pieces.push([st, part, [b === 0 ? ends[0] : 'gerade', b === cuts.length - 1 ? ends[1] : 'gerade']]);
    });
  }

  // Aussparungen (Haut) mittig im Strang, nur wo er breit genug ist; Abstand zum Rand und untereinander ≥ CUT_BRIDGE
  const holesFor = (smp, ends, o) => {
    if (p.holes === 'none' || smp.length < 2) return [];
    const out = [];
    const first = smp[0][0];
    const span = smp[smp.length - 1][0] - first;
    const at = (x) => smp[Math.max(0, Math.min(smp.length - 1, Math.round(((x - first) / span) * (smp.length - 1))))];
    // Rand des Strangs fein abgetastet, auf der Kurve gemessen (Innenseite von Biegungen wird gestaucht)
    const rim = dotGrid(0.5);
    densify(o, 0.15).forEach((q) => rim.add(...spine.map(q)));
    const shape = o.map((q) => spine.map(q));
    let prev = dotGrid(0.5);
    // schräge Enden schneiden in den Strang hinein
    const a = first + (ends[0] === 'schräg' ? p.slant * smp[0][3] : 0) + CUT_BRIDGE;
    const b = first + span - (ends[1] === 'schräg' ? p.slant * smp[smp.length - 1][3] : 0) - CUT_BRIDGE;
    for (let x = a; x < b; ) {
      const hh = cutoutHeight(at(x)[3], p.holeSize);
      const cw = hh ? cutoutShape(p.holes, 0, 0, hh).w : 0;
      const c = x + cw / 2;
      if (!hh || c + cw / 2 > b || ![c - cw / 2, c, c + cw / 2].every((u) => at(u)[3] >= hh + 2 * CUT_BRIDGE)) {
        x += 0.5;
        continue;
      }
      const hs = cutoutShape(p.holes, c, at(c)[4], hh).polys.map((q) => mapAll(densify(q, 0.5)));
      const pts = hs.flatMap((q) => densify(q, 0.1));
      const slack = CUT_BRIDGE - 0.03; // Rand ist auf 0,15 mm abgetastet
      // kein Punkt nah am Rand: dann liegt jedes Loch ganz drinnen oder ganz draußen, ein Punkt je Loch genügt
      if (pts.some(([u, w]) => rim.taken(u, w, slack) || prev.taken(u, w, slack)) || !hs.every((q) => pointInPoly(...q[0], shape))) {
        x += 0.5;
        continue;
      }
      out.push(...hs);
      prev = dotGrid(0.5);
      pts.forEach((q) => prev.add(...q));
      x = c + cw / 2 + Math.max(0.6, hh * 0.6);
    }
    return out;
  };

  const polys = [];
  const owner = [];
  const holes = [];
  for (const [st, smp, ends] of pieces) {
    const o = outline(smp, ends, p.slant);
    if (!o) continue;
    polys.push(mapAll(o));
    owner.push(st.i);
    holes.push(st === strands[main] ? holesFor(smp, ends, o) : []);
  }

  // 4. Stränge, die sich nicht berühren, aber zu nahe kommen (z. B. Enden hintereinander): späterer Strang entfällt.
  //    ponytail: einfach weglassen statt kürzen; kürzen, falls das bei echten Mustern zu oft passiert.
  const grids = new Map();
  const keep = [];
  polys.forEach((poly, k) => {
    const st = strands.find((x) => x.i === owner[k]);
    const pts = boundary(poly);
    for (const other of keep) {
      if (owner[other] === owner[k] || st.touches.has(owner[other])) continue;
      if (pts.some(([x, y]) => grids.get(other).taken(x, y, CLEAR + SLACK))) return;
    }
    const g = dotGrid(0.5);
    pts.forEach(([x, y]) => g.add(x, y));
    grids.set(k, g);
    keep.push(k);
  });
  const placed = keep.map((k) => polys[k]);
  const placedHoles = keep.map((k) => holes[k]);

  // 5. Verzierungen: nur wo 0,3 mm frei sind
  const ink = dotGrid(0.5);
  placed.forEach((poly) => boundary(poly).forEach(([x, y]) => ink.add(x, y)));
  const inside = (x, y) => placed.some((poly) => pointInPoly(x, y, poly));
  const extra = [];
  const dots = [];
  const tryPoly = (straight) => {
    const poly = mapAll(straight);
    const pts = boundary(poly);
    if (pts.some(([x, y]) => ink.taken(x, y, CLEAR + SLACK)) || inside(...poly[0])) return;
    pts.forEach(([x, y]) => ink.add(x, y));
    extra.push(poly);
  };
  const tryDot = (s, y, r) => {
    const [x, yy] = spine.map([s, y]);
    if (ink.taken(x, yy, r + CLEAR + SLACK) || inside(x, yy)) return;
    for (let a = 0; a < 24; a++) ink.add(x + r * Math.cos((a * Math.PI) / 12), yy + r * Math.sin((a * Math.PI) / 12));
    dots.push([x, yy, r]);
  };

  const ms = strands[main].smp;
  const [m0, m1] = [ms[0][0], ms[ms.length - 1][0]];
  const side = p.side === 'minus' ? -1 : 1;
  /** Äußerer Rand aller Stränge an der Stelle s, auf der Seite der Verzierungen. */
  const edge = (s) => {
    let e = null;
    for (const st of strands) {
      const o = st.smp;
      if (s < o[0][0] || s > o[o.length - 1][0]) continue;
      const q = o[Math.round(((s - o[0][0]) / (o[o.length - 1][0] - o[0][0] || 1)) * (o.length - 1))];
      const v = side > 0 ? q[2] : q[1];
      e = e === null ? v : side > 0 ? Math.max(e, v) : Math.min(e, v);
    }
    return e ?? 0;
  };
  const r = Math.max(0.3, p.dotD / 2);
  const along = (n, from, to, f) => {
    for (let k = 0; k < n; k++) f(n === 1 ? (from + to) / 2 : lerp(from, to, k / (n - 1)), n === 1 ? 0 : k / (n - 1));
  };

  if (p.feathers > 0) {
    const span = m1 - m0;
    along(p.feathers, m0 + span * 0.12, m1 - span * 0.12, (s, t) => {
      const len = p.featherLen * lerp(1, 0.4, t);
      const y0 = edge(s) + side * (CLEAR + 0.3);
      const pts = [];
      for (let k = 0; k <= 16; k++) {
        const u = k / 16;
        // schräg nach hinten und außen, leicht gebogen
        pts.push([s - len * u * 0.55 - len * 0.12 * u * u, y0 + side * len * u * 0.8]);
      }
      const wF = Math.max(0.45, len * 0.13);
      tryPoly(taperStroke(pts, (u) => wF * (u < 0.2 ? 0.6 + 2 * u : (1 - u) / 0.8), ['gerade', 'spitz']));
    });
  }
  if (p.hooks > 0) {
    const span = m1 - m0;
    along(p.hooks, m0 + span * 0.15, m1 - span * 0.15, (s) => {
      const len = p.hookLen;
      const y0 = edge(s) + side * (CLEAR + 0.4);
      const rc = len * 0.18;
      const pts = [];
      for (let k = 0; k <= 10; k++) pts.push([s, y0 + side * len * 0.7 * (k / 10)]);
      for (let k = 1; k <= 12; k++) {
        const a = (Math.PI * k) / 12;
        pts.push([s - rc + rc * Math.cos(a), y0 + side * (len * 0.7 + rc * Math.sin(a))]);
      }
      const wH = Math.max(0.5, len * 0.12);
      tryPoly(taperStroke(pts, (u) => wH * (u < 0.6 ? 1 : (1 - u) / 0.4), ['gerade', 'spitz']));
    });
  }
  if (p.bars > 0) {
    const yc = (ms[ms.length - 1][1] + ms[ms.length - 1][2]) / 2;
    const [bw, bl] = [0.6, 3.5];
    for (let k = 0; k < p.bars; k++) {
      const s = m1 + 1.5 + k * (bw + 1);
      tryPoly([[s, yc - bl / 2], [s + bw, yc - bl / 2], [s + bw, yc + bl / 2], [s, yc + bl / 2]]);
    }
  }
  if (p.dots === 'row') {
    const step = 2 * r + Math.max(0.8, 2 * r);
    for (let s = m0 + step; s < m1 - step; s += step) tryDot(s, edge(s) + side * (CLEAR + 0.6 + r), r);
  } else if (p.dots === 'rosette') {
    const d = 2 * r * 1.15;
    const step = 4 * d + 3;
    for (let s = m0 + step; s < m1 - step; s += step) {
      const yc = edge(s) + side * (CLEAR + 0.8 + d + r);
      for (const [ds, dy] of [[-d, 0], [d, 0], [0, -d], [0, d]]) tryDot(s + ds, yc + dy, r);
    }
  } else if (p.dots === 'ends') {
    for (const st of strands) {
      const o = st.smp;
      const [f, l] = [o[0], o[o.length - 1]];
      if (p.endA === 'spitz') tryDot(f[0] - (CLEAR + 0.8 + r), (f[1] + f[2]) / 2, r);
      if (p.endB === 'spitz') tryDot(l[0] + CLEAR + 0.8 + r, (l[1] + l[2]) / 2, r);
    }
  }
  return { polys: [...placed, ...extra], holes: placedHoles, strands: placed.length, dots, fold };
}

// --- SVG ---------------------------------------------------------------------------

const pathOf = (poly, dx) => 'M' + poly.map(([x, y]) => `${n(x + dx)} ${n(y)}`).join('L') + 'Z';

/**
 * Körperform als eigenständiges SVG in Millimetern.
 * @param {object} o { seed, look, parts, spine: Punkte, gap, single, band, quick }
 *   quick (Look „Band“, beim Ziehen): das zuletzt gerenderte gerade Band nur strecken und neu biegen.
 * @returns {{ svg, width, height, fold, shapes, dots, halves?: [svgRechts, svgLinks] }}
 *   shapes/dots: rechte Seite in Endkoordinaten (für die Prüfung), halves: je Seite mit Mittelachse (für den Druck).
 */
export function renderBody({ seed, look = 'fein', parts = null, spine: pts = SPINE_PRESETS.huefte.pts, gap = BODY_PARAMS.gap.def, single = false, band = BAND_DEFAULT, quick = false }) {
  if (!Object.hasOwn(BODY_LOOKS, look)) look = 'fein';
  const p = parts || bodyLookVariant(look, seed);
  const spine = makeSpine(pts);
  if (look === 'band') return renderBand({ seed, p, spine, pts, gap, single, band, parts, quick });
  const f = drawBody(spine, p);

  // Mittelachse: Beide Hälften berühren sich oder lassen 0,3 mm Platz (Lücke = 2 · Abstand zur Achse).
  // Stränge, die näher als 0,15 mm herankommen, werden dort an die Achse gezogen (laufen mit dem Spiegelbild
  // zusammen, verschiebt höchstens 0,15 mm); Verzierungen an dieser Stelle entfallen.
  const dx = gap;
  if (!single) {
    const near = (x) => x + dx > 0 && x + dx < CLEAR / 2;
    f.polys = f.polys.filter((q, i) => i < f.strands || !q.some(([x]) => near(x)));
    f.polys = f.polys.map((q, i) => (i < f.strands ? q.map(([x, y]) => [near(x) ? -dx : x, y]) : q));
    f.dots = f.dots.filter(([x, , r]) => !near(x - r));
  }
  const body =
    f.polys.map((q, i) => (f.holes[i]?.length ? `<path fill-rule="evenodd" d="${pathOf(q, dx)}${f.holes[i].map((h) => pathOf(h, dx)).join('')}"/>` : `<path d="${pathOf(q, dx)}"/>`)).join('') +
    f.dots.map(([x, y, r]) => `<circle cx="${n(x + dx)}" cy="${n(y)}" r="${n(r)}"/>`).join('');
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  const grow = (x, y) => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  };
  for (const poly of f.polys) for (const [x, y] of poly) grow(x + dx, y);
  for (const [x, y, r] of f.dots) grow(x + dx - r, y - r), grow(x + dx + r, y + r);
  if (!single) [x0, x1] = [Math.min(x0, -x1), Math.max(x1, -x0)];
  const pad = 2;
  const W = x1 - x0 + 2 * pad;
  const H = y1 - y0 + 2 * pad;
  const info =
    `Körperform seed=${seed} look=${look} ${single ? 'eine Seite' : 'Paar'} abstand=${n(gap)}mm` +
    ` kurve=${JSON.stringify(roundSpine(pts))}${parts ? ' bausteine=' + JSON.stringify(parts) : ''}`;
  const head = (vx, vw) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(vw)}mm" height="${n(H)}mm" viewBox="${n(vx)} ${n(y0 - pad)} ${n(vw)} ${n(H)}">` +
    `<desc>${info}</desc>`;
  const right = `<g fill="#000">${body}</g>`;
  const left = single ? '' : `<g fill="#000" transform="scale(-1,1)">${body}</g>`;
  const svg = head(x0 - pad, W) + right + left + '</svg>';
  const out = { svg, width: W, height: H, fold: f.fold, shapes: f.polys.map((q) => q.map(([x, y]) => [x + dx, y])), strands: f.strands, holes: f.holes.map((hs) => hs.map((q) => q.map(([x, y]) => [x + dx, y]))), dots: f.dots.map(([x, y, r]) => [x + dx, y, r]) };
  if (!single) {
    // Druck: jede Seite für sich, mit der Mittelachse als dünner Passlinie
    const axis = `<path d="M0 ${n(y0 - pad)}V${n(y1 + pad)}" stroke="#000" stroke-width="0.2" stroke-dasharray="3 2"/>`;
    const hw = x1 + pad;
    out.halves = [head(-pad, hw) + axis + right + '</svg>', head(-hw, hw) + axis + left + '</svg>'];
  }
  return out;
}

/** Muster für den Look „Band“, wenn noch keins aus dem Reiter Band übernommen wurde. */
export const BAND_DEFAULT = { seed: 1, style: 'geometric', complexity: 55, symmetric: true, strokeWidth: 0.5, opts: { weight: true }, kit: null, tile: 20 };

/**
 * Look „Band“: ein gerades Band aus dem Reiter Band, so lang wie die Kurve, mittig auf die Kurve gebogen.
 * Die Kachelbreite (tile, mm) bleibt erhalten: Motive behalten ihre Größe, die Zahl der Wiederholungen passt sich an.
 * band.kit muss schon durch cleanKit gelaufen sein (main.js).
 */
function straightBand(b, L) {
  let design = compose({ seed: b.seed, style: b.style, complexity: b.complexity / 100, symmetric: b.symmetric, organic: !!b.opts?.organic });
  if (b.kit) design = applyKit(design, b.kit);
  const repeats = Math.max(1, Math.round(L / b.tile));
  return render(design, { length: L, repeats, strokeWidth: b.strokeWidth, opts: b.opts || {}, shapes: b.shapes || {} });
}

/** Polygon auf die Seite x ≥ 0 beschneiden (Sutherland–Hodgman an einer Halbebene; für Füllflächen und Ausschnitte). */
function clipRight(poly) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    if (a[0] >= 0) out.push(a);
    if (a[0] >= 0 !== b[0] >= 0) {
      const t = a[0] / (a[0] - b[0]);
      out.push([0, a[1] + t * (b[1] - a[1])]);
    }
  });
  return out;
}

let lastFlat = null; // { key, L, flat }: zuletzt gerendertes gerades Band (für quick)
/** Ein Bandende, das näher als so viele mm an die Mittelachse kommt, wird mit seinem Spiegelbild verbunden. */
const AXIS_SNAP = 2;
let lastExt = null; //  { key, flat }: dasselbe, an der Mittelachse verlängert

function renderBand({ seed, p, spine, pts, gap, single, band: b, parts, quick }) {
  const L = spine.length;
  const key = JSON.stringify(b);
  // Beim Ziehen: gerades Band nicht neu rendern, sondern auf die neue Länge strecken (Kacheln gehen dann erst beim
  // Loslassen wieder auf)
  if (!quick || lastFlat?.key !== key) lastFlat = { key, L, flat: straightBand(b, L) };
  const { flat, L: Lf } = lastFlat;
  const sc = L / Lf;
  const [vy, vh] = flat.svg.match(/viewBox="\S+ (\S+) \S+ (\S+)"/).slice(1).map(Number);
  const mid = vy + vh / 2;
  const sw = b.strokeWidth;
  // Enden: Spitze aus Linien, die sich hinter dem Band auf der Kurve treffen, oder ein Tropfen. Die beiden äußeren Linien
  // beginnen am Rand der Zeichnung (ohne Polster) und schließen die Motivzeilen ab, die Trennlinien laufen dazwischen weiter.
  const [top, bot] = [vy + sw * 1.5, vy + vh - sw * 1.5];
  const ys = [top, bot];
  for (const y of (flat.lines || []).flat()) if (y > top && y < bot && ys.every((u) => Math.abs(u - y) > sw)) ys.push(y);
  const tip = p.bandEnds === 'gerade' ? 0 : Math.max(2, p.bandTip * (bot - top)); // Länge relativ zur Bandhöhe
  const stroke = (q) => taperStroke(q, () => sw, ['rund', 'rund']);
  const ends = [];
  const endOf = []; // zu welchem Ende (0 = Anfang, Lf = Ende) jede Fläche gehört
  for (const [x, dir] of [[0, -1], [Lf, 1]]) {
    if (!tip) continue;
    const at = (t, y) => [x + dir * t, y];
    if (p.bandEnds === 'spitz') {
      // Jede Trennlinie läuft auf die Spitze zu; die inneren enden, bevor sie der nächsten äußeren Linie näher als
      // Linie + 0,3 mm kommen (sonst liefen sie zu einem Fleck zusammen)
      for (const y of ys) {
        const outer = ys.filter((u) => (u - mid) * (y - mid) >= 0 && Math.abs(u - mid) > Math.abs(y - mid) + 1e-6);
        const u = outer.length ? outer.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a)) : null;
        // senkrechter Abstand zur steileren äußeren Linie: senkrecht gemessen um cos(Neigung) kleiner
        const t = u === null ? 1 : 1 - ((sw + 0.3) * Math.hypot(tip, u - mid)) / tip / Math.abs(u - y);
        if (t > 0.05) ends.push(stroke([at(0, y), at(tip * t, y + (mid - y) * t)]));
      }
    } else {
      // Tropfen: Faden zur Kurve, rundes Ende außen
      const r = Math.max(sw, Math.min(vh * 0.18, tip * 0.25));
      ends.push(stroke([at(0, mid), at(tip - 2 * r, mid)]));
      ends.push(Array.from({ length: 24 }, (_, i) => at(tip - r + r * Math.cos((i / 24) * 2 * Math.PI), mid + r * Math.sin((i / 24) * 2 * Math.PI))));
    }
    while (endOf.length < ends.length) endOf.push(x);
  }
  // Abbildung: Bandmitte auf die Kurve
  let fold = false;
  const map = ([x, y]) => {
    const yy = y - mid;
    const xs = x * sc;
    if (1 - spine.at(Math.max(0, Math.min(L, xs))).k * yy < 0.05) fold = true;
    const [px, py] = spine.map([xs, yy]);
    return [px + gap, py];
  };
  for (let i = 0; i <= 100; i++) map([(Lf * i) / 100, vy]), map([(Lf * i) / 100, vy + vh]); // Überschlag prüfen
  // Ein Ende, das schon an der Mittelachse liegt, stößt dort an sein Spiegelbild: keine Spitze und kein Tropfen. Trifft die
  // Kurve die Achse schräg, reicht eine Kante nicht bis zur Achse: dort wird das Band um ganze Kacheln verlängert (die Kurve
  // läuft geradlinig weiter) und unten an der Achse abgeschnitten.
  const atAxis = (x) => !single && [vy, mid, vy + vh].some((y) => map([x, y])[0] < AXIS_SNAP); // knapp davor rastet ein
  const tw = Lf / Math.max(1, Math.round(Lf / b.tile));
  // so viele Kacheln, bis Ober- und Unterkante die Achse erreichen (höchstens 10)
  const reach = (x, dir) => {
    if (!atAxis(x)) return 0;
    let k = 1;
    while (k < 10 && [vy, vy + vh].some((y) => map([x + dir * k * tw, y])[0] > 0)) k++;
    return k * tw;
  };
  const [e0, e1] = [reach(0, -1), reach(Lf, 1)];
  let band = flat;
  if (e0 || e1) {
    const xkey = `${key}|${Lf}|${e0}|${e1}`;
    if (lastExt?.key !== xkey) lastExt = { key: xkey, flat: straightBand(b, Lf + e0 + e1) };
    band = lastExt.flat;
  }
  const bent = bendWith(band, ([x, y]) => map([x - e0, y]), '', [-tip, Lf + e0 + e1 + tip]);
  let endPolys = ends.filter((_, i) => !atAxis(endOf[i])).map((q) => q.map(map));
  let inner = bent.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/<desc>.*?<\/desc>/s, '');
  // Paar: Reicht das Band über die Mittelachse, wird jede Hälfte an der Achse abgeschnitten. Beide stoßen dort auf Gehrung
  // zusammen (Striche treffen ihr Spiegelbild genau auf der Achse), statt sich zu überkreuzen.
  const edgeAt = (y) => Array.from({ length: 401 }, (_, i) => map([-e0 + ((Lf + e0 + e1) * i) / 400, y]));
  const rim = [...edgeAt(vy), ...edgeAt(vy + vh).reverse()];
  const crosses = !single && [...rim, ...endPolys.flat()].some(([x]) => x < 0);
  if (crosses) {
    const clip = clipRight(rim);
    inner = inner.replace(/<clipPath id="band"><path d="[^"]*"\/>/, `<clipPath id="band"><path d="${pathOf(clip, 0)}"/>`);
    endPolys = endPolys.map(clipRight).filter((q) => q.length > 2);
  }
  const endSvg = endPolys.length ? `<g fill="#000">${endPolys.map((q) => `<path d="${pathOf(q, 0)}"/>`).join('')}</g>` : '';

  const [bx, by, bw, bh] = bent.svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).slice(1).map(Number);
  let [x0, x1, y0, y1] = [bx, bx + bw, by, by + bh];
  for (const q of endPolys) for (const [x, y] of q) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  if (!single) [x0, x1] = [Math.min(x0, -x1), Math.max(x1, -x0)];
  const pad = 2;
  const [W, H] = [x1 - x0 + 2 * pad, y1 - y0 + 2 * pad];
  const src = flat.svg.match(/<desc>(.*?)<\/desc>/s)[1];
  const info =
    `Körperform seed=${seed} look=band ${single ? 'eine Seite' : 'Paar'} abstand=${n(gap)}mm` +
    ` kurve=${JSON.stringify(roundSpine(pts))}${parts ? ' bausteine=' + JSON.stringify(parts) : ''} kachel=${n(b.tile)}mm band: ${src}`;
  const head = (vx, vw) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(vw)}mm" height="${n(H)}mm" viewBox="${n(vx)} ${n(y0 - pad)} ${n(vw)} ${n(H)}">` +
    `<desc>${info}</desc>`;
  // Die Hälften brauchen eigene Namen für den Ausschnitt, sonst gilt im gemeinsamen SVG nur einer
  const right = inner + endSvg;
  const left = single ? '' : `<g transform="scale(-1,1)">${right.replace(/id="band"/, 'id="bandL"').replace(/url\(#band\)/g, 'url(#bandL)')}</g>`;
  const out = { svg: head(x0 - pad, W) + right + left + '</svg>', width: W, height: H, fold, shapes: [], strands: 0, holes: [], dots: [] };
  if (!single) {
    const axis = `<path d="M0 ${n(y0 - pad)}V${n(y1 + pad)}" stroke="#000" stroke-width="0.2" stroke-dasharray="3 2"/>`;
    const hw = x1 + pad;
    out.halves = [head(-pad, hw) + axis + right + '</svg>', head(-hw, hw) + axis + left + '</svg>'];
  }
  return out;
}
