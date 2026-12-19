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
import { drawAxis, axisLookVariant } from './axis.js';
import { drawTip, petal, rays } from './tip.js';

/** Lichter Abstand zwischen zwei schwarzen Flächen in mm. */
const CLEAR = 0.3;
/** Messfehler des Punktrasters (Randpunkte alle 0,2 mm): wird beim Prüfen aufgeschlagen. */
const SLACK = 0.1;
const DS = 0.25; // Abtastung entlang der Kurve in mm
export const MAX_STRANDS = 6;

export const BODY_LOOKS = { fein: 'Feine Linien', breit: 'Breite Stränge', fahne: 'Fahne', band: 'Band', tribal: 'Tribal', achse: 'Achse' };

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
    // Look „Tribal“: feste Werte ohne rng, damit die anderen Looks ihre Nummern behalten
    thorns: 0, thornLen: 12, thornW: 2, thornAngle: 45, thornCurl: 30, thornSym: 'spiegel', thornDir: 'zurueck', loops: 'none',
    thornDots: 'none',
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
  } else if (look === 'tribal') {
    // Mittellinie mit Dornen (Neo-Tribal)
    Object.assign(p, {
      w1: +rng.range(3.5, 9).toFixed(2), peak: rng.range(0.35, 0.65), taper: rng.range(1.3, 2.6),
      thorns: rng.int(4, 10), thornLen: rng.range(20, 50), thornW: rng.range(1.8, 5), thornAngle: rng.range(25, 60),
      thornCurl: rng.range(25, 90), thornSym: rng.pick(['spiegel', 'spiegel', 'versetzt', 'einseitig']),
      thornDir: rng.pick(['zurueck', 'vor']), loops: rng.pick(['none', 'none', 'alle', 'wechsel']),
      thornDots: rng.pick(['none', 'spitzen']), dotD: rng.range(0.9, 1.8), side: rng.pick(['plus', 'minus']),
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
  for (const k of ['peak', 'taper', 'fan', 'slant', 'dotD', 'featherLen', 'hookLen', 'cutAt', 'thornLen', 'thornW']) p[k] = +p[k].toFixed(2);
  for (const k of ['thornAngle', 'thornCurl']) p[k] = Math.round(p[k]); // ganze Grad wie der Regler
  return p;
}

/** Gewürfelte Bausteine eines Looks (Startpunkt für „Bausteine“). Look „Achse“ hat eigene Bausteine (axis.js). */
export const bodyLookVariant = (look, seed) => (look === 'achse' ? axisLookVariant(seed) : bodyVariant(look, createRng(seed)));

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

// --- Endstück ----------------------------------------------------------------------

const tipOn = (tip) => !!tip && tip.kind !== 'none';
/** Breite von Strang 1 am Endstück: läuft nicht spitz aus, sondern bleibt mindestens so breit (Stiel). */
const stemWidth = (w1, tip) => Math.min(w1, Math.max(0.6, Math.min(0.4 * w1, tip.size * 0.12)));
/** Liegt die Stelle t (0 … 1 entlang des Strangs) auf der Seite des Endstücks? */
const tipSide = (t, peak, tip) => (tip.at === 'anfang' ? t < peak : t >= peak);

/**
 * Setzt das Endstück an Strang 1 (Abtastwerte smp, Ende je nach tip.at), starr in Richtung der Kurve am Strangende.
 * core muss frei von allen anderen Strängen sein (sonst kleiner probiert), und von Strang 1 außer am Übergang;
 * free-Teile, die irgendwem näher als 0,3 mm kämen, entfallen.
 * @param stem  Umriss von Strang 1 (Endkoordinaten)
 * @param other andere Flächen, die schon stehen (Endkoordinaten)
 * @returns {{ core, free }} in Endkoordinaten
 */
function placeTip(spine, tip, smp, stem, other) {
  const ende = tip.at !== 'anfang';
  const q = ende ? smp[smp.length - 1] : smp[0];
  const { t, n: nn } = spine.at(q[0]);
  const P = spine.map([q[0], q[4]]);
  const dir = ende ? 1 : -1;
  const tr = (poly) => poly.map(([u, v]) => [P[0] + dir * u * t[0] + v * nn[0], P[1] + dir * u * t[1] + v * nn[1]]);
  const otherGrid = dotGrid(0.5);
  other.forEach((o) => boundary(o).forEach(([x, y]) => otherGrid.add(x, y)));
  const stemGrid = dotGrid(0.5);
  boundary(stem).forEach(([x, y]) => stemGrid.add(x, y));
  const J = Math.max(0.75 * q[3], 0.5) + 1.2; // Übergang: hier dürfen sich Strang und Endstück berühren
  const d = CLEAR + SLACK;
  for (let sc = 1; sc > 0.45; sc *= 0.8) {
    const f = drawTip({ ...tip, size: tip.size * sc }, q[3]);
    const core = f.core.map(tr);
    const bad = core.some((c) =>
      boundary(c).some(([x, y]) => {
        if (otherGrid.taken(x, y, d) || other.some((o) => pointInPoly(x, y, o))) return true;
        if (Math.hypot(x - P[0], y - P[1]) < J) return false;
        return stemGrid.taken(x, y, d) || pointInPoly(x, y, stem);
      })
    );
    if (bad) continue;
    const ink = dotGrid(0.5);
    const all = [stem, ...other, ...core];
    all.forEach((o) => boundary(o).forEach(([x, y]) => ink.add(x, y)));
    // Spiegelbildliche Teile (gleiches u, v gespiegelt) nur gemeinsam, sonst wird das Endstück schief
    const groups = new Map();
    for (const raw of f.free) {
      const [cu, cv] = raw.reduce(([a, b], [u, v]) => [a + u / raw.length, b + v / raw.length], [0, 0]);
      const key = `${cu.toFixed(2)},${Math.abs(cv).toFixed(2)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(tr(raw));
    }
    const free = [];
    for (const g of groups.values()) {
      const pts = g.map((poly) => boundary(poly));
      const fits = g.every((poly, i) => !pts[i].some(([x, y]) => ink.taken(x, y, d)) && !all.some((o) => pointInPoly(...poly[0], o) || pointInPoly(...o[0], poly)));
      if (!fits) continue;
      g.forEach((poly, i) => (pts[i].forEach(([x, y]) => ink.add(x, y)), all.push(poly), free.push(poly)));
    }
    return { core, free };
  }
  return { core: [], free: [] };
}

/**
 * Zeichnet die rechte Seite.
 * @returns {{ polys: [[x,y]][] (Stränge zuerst, Feld strands = Anzahl), dots: [x,y,r][], fold: boolean }}
 */
function drawBody(spine, p, tip = null) {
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
      let w = p['w' + i] * profile(j / steps, p);
      if (i === 1 && tipOn(tip) && tipSide(j / steps, p.peak, tip)) w = Math.max(w, stemWidth(p.w1, tip));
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
    if (st.i === 1 && tipOn(tip)) ends[tip.at === 'anfang' ? 0 : 1] = 'gerade'; // endet im Endstück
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

  // 4b. Endstück an Strang 1: Teile am Strang zählen als Stränge, Blätter und Punkte als Verzierung
  let tipFree = [];
  let tipAll = [];
  const first = keep.filter((k) => owner[k] === 1);
  if (tipOn(tip) && first.length) {
    const piece = first[tip.at === 'anfang' ? 0 : first.length - 1];
    const t = placeTip(spine, tip, strands[0].smp, polys[piece], keep.filter((k) => k !== piece).map((k) => polys[k]));
    placed.push(...t.core);
    placedHoles.push(...t.core.map(() => []));
    tipFree = t.free;
    tipAll = [...t.core, ...t.free];
  }

  // 5. Verzierungen: nur wo 0,3 mm frei sind
  const ink = dotGrid(0.5);
  [...placed, ...tipFree].forEach((poly) => boundary(poly).forEach(([x, y]) => ink.add(x, y)));
  const inside = (x, y) => [...placed, ...tipFree].some((poly) => pointInPoly(x, y, poly));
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
  if (p.bars > 0 && !(tipOn(tip) && tip.at === 'ende' && strands[main].i === 1)) { // nicht ins Endstück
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
      const own = st.i === 1 && tipOn(tip) ? tip.at : null; // dort sitzt das Endstück
      if (p.endA === 'spitz' && own !== 'anfang') tryDot(f[0] - (CLEAR + 0.8 + r), (f[1] + f[2]) / 2, r);
      if (p.endB === 'spitz' && own !== 'ende') tryDot(l[0] + CLEAR + 0.8 + r, (l[1] + l[2]) / 2, r);
    }
  }
  return { polys: [...placed, ...tipFree, ...extra], holes: placedHoles, strands: placed.length, dots, fold, tip: tipAll };
}

// --- Look „Tribal“ -----------------------------------------------------------------

/** Kleinste Hautinsel in einer Schlaufe (Durchmesser des größten Innenkreises), sonst läuft sie zu. */
const ISLAND_MIN = 0.8;

/** Passt ein Kreis mit Radius r ganz in das Polygon? (Raster 0,1 mm, auf der Kurve gemessen) */
function fitsCircle(poly, r) {
  const edge = dotGrid(0.5);
  boundary(poly, 0.1).forEach(([x, y]) => edge.add(x, y));
  const xs = poly.map((q) => q[0]);
  const ys = poly.map((q) => q[1]);
  for (let x = Math.min(...xs) + r; x <= Math.max(...xs) - r; x += 0.1)
    for (let y = Math.min(...ys) + r; y <= Math.max(...ys) - r; y += 0.1)
      if (!edge.taken(x, y, r) && pointInPoly(x, y, poly)) return true;
  return false;
}

/**
 * Mittellinie (spitz zulaufender Strang) mit Dornen: kurze, gebogene Spitzen, die aus der Mittellinie wachsen, oder
 * Schlaufen, die als Bogen zur Mittellinie zurücklaufen (die Haut darin bleibt frei). Dornen, die einem anderen Teil
 * näher als 0,3 mm kämen, werden gekürzt; die dicksten Stellen kommen zuerst dran und werden deshalb am längsten.
 * Mittellinie und Dornen zählen als Stränge (dürfen sich berühren), Punkte als Verzierung.
 */
export function drawTribal(spine, p, tip = null) {
  const L = spine.length;
  let fold = false;
  const mapPt = ([s, y]) => {
    if (1 - spine.at(Math.max(0, Math.min(L, s))).k * y < 0.05) fold = true;
    return spine.map([s, y]);
  };
  const mapAll = (poly) => poly.map(mapPt);
  const rad = Math.PI / 180;

  // Mittellinie
  const W = p.w1;
  const steps = Math.max(2, Math.round(L / DS));
  const smp = [];
  for (let j = 0; j <= steps; j++) {
    let w = W * profile(j / steps, p);
    if (tipOn(tip) && tipSide(j / steps, p.peak, tip)) w = Math.max(w, stemWidth(W, tip));
    smp.push([(L * j) / steps, -w / 2, w / 2, w, 0]);
  }
  /** halbe Breite der Mittellinie an der Stelle s (0 außerhalb) */
  const half = (s) => (s < 0 || s > L ? 0 : smp[Math.round((s / L) * steps)][3] / 2);
  const ends = [p.endA, p.endB];
  if (tipOn(tip)) ends[tip.at === 'anfang' ? 0 : 1] = 'gerade'; // endet im Endstück
  const core = mapAll(outline(smp, ends, p.slant));
  const polys = [core];
  const ink = dotGrid(0.5); // Ränder der Dornen (und des Endstücks)
  const all = dotGrid(0.5); //  Ränder von allem (für Punkte)
  boundary(core).forEach(([x, y]) => all.add(x, y));
  // Endstück zuerst: die Dornen weichen ihm aus
  const t = tipOn(tip) ? placeTip(spine, tip, smp, core, []) : { core: [], free: [] };
  polys.push(...t.core);
  for (const q of [...t.core, ...t.free]) boundary(q).forEach(([x, y]) => (ink.add(x, y), all.add(x, y)));

  // Lage der Dornen: gleichmäßig, wo die Mittellinie mindestens ein Viertel ihrer Breite hat
  let [sa, sb] = [0, L];
  while (sa < L && half(sa) < W / 8) sa += DS;
  while (sb > 0 && half(sb) < W / 8) sb -= DS;
  const n0 = Math.max(0, Math.round(p.thorns));
  const sides = p.thornSym === 'einseitig' ? [p.side === 'minus' ? -1 : 1] : [1, -1];
  const cand = [];
  for (let k = 0; k < n0 && sb > sa; k++) {
    const s = lerp(sa, sb, (k + 0.5) / n0);
    if (p.thornSym === 'versetzt') {
      const step = (sb - sa) / n0;
      cand.push({ s, side: 1, k }, { s: s + step / 2, side: -1, k });
    } else for (const side of sides) cand.push({ s, side, k });
  }
  const peakS = lerp(0, L, p.peak);
  cand.sort((a, b) => Math.abs(a.s - peakS) - Math.abs(b.s - peakS));

  const dir = p.thornDir === 'vor' ? 1 : -1;
  /** Mittellinie des Dorns: Start in der Mitte der Mittellinie, Winkel psi zur Laufrichtung, nimmt um curl ab. */
  const path = (s, side, len, theta, curl) => {
    const pts = [[s, 0]];
    const N = Math.max(16, Math.ceil(len / 0.3));
    let [x, y] = [s, 0];
    for (let i = 1; i <= N; i++) {
      const psi = theta - curl * ((i - 0.5) / N);
      x += dir * Math.cos(psi) * (len / N);
      y += side * Math.sin(psi) * (len / N);
      pts.push([x, y]);
    }
    return pts;
  };
  /** Prüft den Dorn ab dem Austritt aus der Mittellinie; gibt den Anteil zurück, bis zu dem er frei ist (1 = ganz). */
  const freeUntil = (pts, wAt, loop) => {
    let out = false;
    for (let i = 0; i < pts.length; i++) {
      const u = i / (pts.length - 1);
      const [s, y] = pts[i];
      const hw = wAt(u) / 2;
      const off = Math.abs(y) - half(s); // Abstand der Mitte zum Rand der Mittellinie (senkrecht, bleibt auf der Kurve)
      if (!out) {
        out = off > hw + CLEAR + SLACK;
        continue;
      }
      const [mx, my] = mapPt([s, y]);
      // Die Schlaufe läuft absichtlich in die Mittellinie zurück: dort nur noch gegen die anderen Dornen prüfen,
      // bis ihre Mitte in der Mittellinie liegt
      if (loop && u > 0.5 && off < hw + CLEAR + SLACK) {
        if (off < 0) break;
        if (ink.taken(mx, my, hw + CLEAR + SLACK)) return u;
        continue;
      }
      if (off < hw + CLEAR + SLACK || ink.taken(mx, my, hw + CLEAR + SLACK)) return u;
    }
    return out ? 1 : 0;
  };

  const tips = [];
  for (const c of cand) {
    const rel = half(c.s) / (W / 2);
    const theta = p.thornAngle * rad;
    // Die Wurzel (quer zum Dorn, an der Wurzel um 1,6 verbreitert) muss ganz in der Mittellinie liegen, sonst ragt ihre
    // gerade Kante als Ecke heraus: halbe Breite · cos(Winkel) ≤ halbe Breite der Mittellinie
    const wr = Math.min(p.thornW * (0.5 + 0.5 * rel), (0.9 * 2 * half(c.s)) / (1.6 * Math.cos(theta)));
    if (wr < 0.4) continue;
    let len = p.thornLen * (0.5 + 0.5 * rel);
    let poly = null;
    let tip = null;
    // Schlaufe: Bogen, der um 2·theta dreht und dabei genau auf die Mittellinie zurückkommt
    const loop = p.loops === 'alle' || (p.loops === 'wechsel' && c.k % 2 === 0);
    if (loop) {
      const pts = path(c.s, c.side, len, theta, 2 * theta);
      // Beide Enden (ohne Verbreiterung) müssen in der Mittellinie liegen, auch wo sie wieder ankommt
      const end = pts[pts.length - 1][0];
      const wl = Math.min(p.thornW * (0.5 + 0.5 * rel), (0.9 * 2 * Math.min(half(c.s), half(end))) / Math.cos(theta));
      const wAt = (u) => wl * (0.6 + 0.4 * Math.abs(1 - 2 * u));
      if (wl >= 0.6 && freeUntil(pts, wAt, true) === 1) {
        // Hautinsel: Innenkante des Bogens bis zum Rand der Mittellinie
        const inner = [];
        const st = taperStroke(pts, wAt, ['gerade', 'gerade']);
        // Die Seite der Kontur, die der Mittellinie zugewandt ist, liegt näher an y = 0
        const half1 = st.slice(0, pts.length);
        const half2 = st.slice(pts.length);
        const side = half1.reduce((a, q) => a + Math.abs(q[1]), 0) < half2.reduce((a, q) => a + Math.abs(q[1]), 0) ? half1 : half2;
        for (const q of side) if (Math.abs(q[1]) > half(q[0])) inner.push(q);
        if (inner.length > 3 && fitsCircle(mapAll(inner), ISLAND_MIN / 2 + 0.05)) poly = st;
      }
    }
    // Dorn: spitz auslaufend, gekürzt, bis er frei ist
    if (!poly)
      for (let tries = 0; tries < 5 && len >= Math.max(2, 2 * wr); tries++) {
        // spitz auslaufend, an der Wurzel verbreitert (wächst aus der Mittellinie heraus)
        const wAt = (u) => wr * Math.pow(1 - u, 0.75) * (1 + 0.6 * Math.max(0, 1 - u / 0.2));
        // Sichel: biegt höchstens bis fast parallel zur Mittellinie, sonst liefe der Dorn wieder auf sie zu
        const pts = path(c.s, c.side, len, theta, Math.min(p.thornCurl * rad, theta - 6 * rad));
        const u = freeUntil(pts, wAt, false);
        if (u === 1) {
          poly = taperStroke(pts, wAt, ['gerade', 'spitz']);
          const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]];
          tip = { at: b, d: [b[0] - a[0], b[1] - a[1]] };
          break;
        }
        if (u === 0) break;
        len *= Math.max(0.3, u - 0.08);
      }
    if (!poly) continue;
    const m = mapAll(poly);
    boundary(m).forEach(([x, y]) => (ink.add(x, y), all.add(x, y)));
    polys.push(m);
    if (tip) tips.push(tip);
  }

  const strands = polys.length;
  polys.push(...t.free);
  // Punkte hinter den Spitzen
  const dots = [];
  if (p.thornDots === 'spitzen') {
    const r = Math.max(0.3, p.dotD / 2);
    const inside = (x, y) => polys.some((q) => pointInPoly(x, y, q));
    for (const { at, d } of tips) {
      const l = Math.hypot(...d) || 1;
      const g = CLEAR + 0.6 + r;
      const [x, y] = mapPt([at[0] + (d[0] / l) * g, at[1] + (d[1] / l) * g]);
      if (all.taken(x, y, r + CLEAR + SLACK) || inside(x, y)) continue;
      for (let a = 0; a < 24; a++) all.add(x + r * Math.cos((a * Math.PI) / 12), y + r * Math.sin((a * Math.PI) / 12));
      dots.push([x, y, r]);
    }
  }
  return { polys, holes: [], strands, dots, fold, tip: [...t.core, ...t.free] };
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
export function renderBody(o) {
  const look = Object.hasOwn(BODY_LOOKS, o.look) ? o.look : 'fein';
  if (look === 'achse') return renderAxis(o);
  const out = renderPair({ ...o, look });
  return o.mid && !o.single ? addMid(out, o.mid) : out;
}

function renderPair({ seed, look, parts = null, spine: pts = SPINE_PRESETS.huefte.pts, gap = BODY_PARAMS.gap.def, single = false, band = BAND_DEFAULT, quick = false, tip = null, fan = null }) {
  const p = parts || bodyLookVariant(look, seed);
  const spine = makeSpine(pts);
  if (look === 'band') return renderBand({ seed, p, spine, pts, gap, single, band, parts, quick });
  const f = look === 'tribal' ? drawTribal(spine, p, tip) : drawBody(spine, p, tip);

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
  // Blattfächer am Treffpunkt: nach dem Zurechtrücken an der Achse, als Verzierung hinter den Strängen
  const fanLeaves = !single && fanOn(fan) ? placeFan(spine, fan, f, dx) : [];
  f.polys.push(...fanLeaves);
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
    ` kurve=${JSON.stringify(roundSpine(pts))}${parts ? ' bausteine=' + JSON.stringify(parts) : ''}` +
    (tipOn(tip) ? ` endstueck=${JSON.stringify(tip)}` : '') +
    (!single && fanOn(fan) ? ` faecher=${JSON.stringify(fan)}` : '');
  const head = (vx, vw) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(vw)}mm" height="${n(H)}mm" viewBox="${n(vx)} ${n(y0 - pad)} ${n(vw)} ${n(H)}">` +
    `<desc>${info}</desc>`;
  const right = `<g fill="#000">${body}</g>`;
  const left = single ? '' : `<g fill="#000" transform="scale(-1,1)">${body}</g>`;
  const svg = head(x0 - pad, W) + right + left + '</svg>';
  const shapes = f.polys.map((q) => q.map(([x, y]) => [x + dx, y]));
  const dots = f.dots.map(([x, y, r]) => [x + dx, y, r]);
  const area = [...shapes, ...dots.map(([x, y, r]) => Array.from({ length: 24 }, (_, k) => [x + r * Math.cos((k * Math.PI) / 12), y + r * Math.sin((k * Math.PI) / 12)]))];
  // Lage des Endstücks (für die Prüfung)
  const tipBox = f.tip?.length ? f.tip.flat().reduce(([a, b, c, d], [x, y]) => [Math.min(a, x + dx), Math.max(b, x + dx), Math.min(c, y), Math.max(d, y)], [Infinity, -Infinity, Infinity, -Infinity]) : null;
  const out = { svg, width: W, height: H, fold: f.fold, tipBox, fan: fanLeaves.length, shapes, strands: f.strands, holes: f.holes.map((hs) => hs.map((q) => q.map(([x, y]) => [x + dx, y]))), dots, area };
  if (!single) {
    // Druck: jede Seite für sich, mit der Mittelachse als dünner Passlinie
    const axis = `<path d="M0 ${n(y0 - pad)}V${n(y1 + pad)}" stroke="#000" stroke-width="0.2" stroke-dasharray="3 2"/>`;
    const hw = x1 + pad;
    out.halves = [head(-pad, hw) + axis + right + '</svg>', head(-hw, hw) + axis + left + '</svg>'];
  }
  return out;
}

// --- Blattfächer am Treffpunkt eines Paares -------------------------------------------

const fanOn = (fan) => !!fan && fan.n > 0;

/**
 * Fächer aus Blättern auf der Mittelachse, auf Höhe des Kurvenendes, das der Achse näher liegt. Er öffnet sich in die
 * Richtung, in die die Kurve dort weiterliefe (nach oben oder unten; fast waagerecht: nach unten). Gezeichnet wird nur
 * die rechte Hälfte (an der Achse beschnitten), das Spiegelbild ergänzt sie. Der Fächer rückt so weit vom Treffpunkt
 * ab, bis das mittlere Blatt 0,3 mm frei ist; andere Blätter, die etwas berühren würden, entfallen (samt Spiegelbild).
 * @returns Blätter in den Koordinaten von f.polys (ohne dx)
 */
function placeFan(spine, fan, f, dx) {
  const L = spine.length;
  const ends = [[0, 1], [L, -1]].map(([s, inward]) => {
    const e = spine.map([s, 0]);
    const b = spine.map([s + inward * Math.min(2, L / 4), 0]);
    return { e, t: [e[0] - b[0], e[1] - b[1]] };
  });
  const { e, t } = ends[0].e[0] <= ends[1].e[0] ? ends[0] : ends[1];
  const dir = Math.abs(t[1]) > 0.2 * Math.hypot(t[0], t[1]) ? Math.sign(t[1]) : 1;
  const base = (dir * Math.PI) / 2;
  // Tinte beider Seiten
  const ink = dotGrid(0.5);
  const put = (x, y) => (ink.add(x, y), ink.add(-x, y));
  for (const q of f.polys) boundary(q.map(([x, y]) => [x + dx, y])).forEach(([x, y]) => put(x, y));
  for (const [x, y, r] of f.dots) boundary(Array.from({ length: 16 }, (_, k) => [x + dx + r * Math.cos((k * Math.PI) / 8), y + r * Math.sin((k * Math.PI) / 8)])).forEach(([u, v]) => put(u, v));
  const free = (q) => !boundary(q).some(([x, y]) => ink.taken(x, y, CLEAR + SLACK));
  const S = fan.size;
  const A = 70; // halber Öffnungswinkel in Grad
  const len0 = S * 0.5;
  const kind = fan.shape === 'tropfen' ? 'drop' : 'leaf';
  const want = S * (kind === 'drop' ? 0.16 : 0.12);
  // Innenradius so groß, dass alle Blätter Platz haben und wenigstens 60 % der gewünschten Breite erreichen
  let start = 0.6;
  while (start < S * 0.4) {
    const r = rays(fan.n, A, start, len0, kind, want);
    if (r.angles.length >= fan.n && r.w >= want * 0.6) break;
    start += 0.25;
  }
  for (let r0 = start; r0 <= S * 0.8; r0 += 0.25) {
    const { angles, w } = rays(fan.n, A, r0, len0, kind, want);
    const make = (wf) =>
      angles
        .filter((a) => a > -1e-9)
        .map((a) => clipRight(petal([0, e[1]], base - dir * a, r0, len0 * (1 - (0.35 * a) / ((A * Math.PI) / 180)), w * wf, kind)))
        .filter((q) => q.length > 2);
    // Nachbarblätter verschieden lang: Lücke zwischen ihnen (auch zum Spiegelbild) nachmessen, sonst schmaler
    const apart = (P, Q) => {
      const g = dotGrid(0.5);
      boundary(Q).forEach(([x, y]) => g.add(x, y));
      return !boundary(P).some(([x, y]) => g.taken(x, y, 0.45));
    };
    const centre = angles.some((a) => Math.abs(a) < 1e-9); // mittleres Blatt auf der Achse (ungerade Zahl)
    const spaced = (ls) => ls.every((q, i) => (i ? apart(q, ls[i - 1]) : centre || apart(q, q.map(([x, y]) => [-x, y]))));
    let leaves = make(1);
    for (let wf = 0.9; wf > 0.35 && !spaced(leaves); wf -= 0.1) leaves = make(wf);
    if (!leaves.length || !free(leaves[0])) continue;
    // Spiegelbild: berührt die Achse oder hält 0,3 mm Lücke
    const ok = leaves.filter((q, i) => {
      const m = Math.min(...q.map(([x]) => x));
      return (i === 0 || free(q)) && (m < 0.01 || m >= CLEAR / 2 + 0.01);
    });
    return ok.map((q) => q.map(([x, y]) => [x - dx, y]));
  }
  return [];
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
  const area = [crosses ? clipRight(rim) : rim, ...endPolys];
  const out = { svg: head(x0 - pad, W) + right + left + '</svg>', width: W, height: H, fold, shapes: [], strands: 0, holes: [], dots: [], area };
  if (!single) {
    const axis = `<path d="M0 ${n(y0 - pad)}V${n(y1 + pad)}" stroke="#000" stroke-width="0.2" stroke-dasharray="3 2"/>`;
    const hw = x1 + pad;
    out.halves = [head(-pad, hw) + axis + right + '</svg>', head(-hw, hw) + axis + left + '</svg>'];
  }
  return out;
}

// --- Look „Achse“ und „Mitte dazu“ --------------------------------------------------

const boxOf = (polys) => {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const q of polys) for (const [x, y] of q) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  return [x0, x1, y0, y1];
};
const axisPaths = (polys) => polys.map((q) => `<path d="${pathOf(q, 0)}"/>`).join('');

/** Look „Achse“: Ornament auf der Mittelachse, ohne Leitkurve. */
function renderAxis({ seed, parts = null }) {
  const p = parts || axisLookVariant(seed);
  const a = drawAxis(p);
  const [x0, x1, y0, y1] = boxOf(a.polys);
  const pad = 2;
  const [W, H] = [Math.max(-x0, x1) * 2 + 2 * pad, y1 - y0 + 2 * pad];
  const info = `Körperform seed=${seed} look=achse${parts ? ' bausteine=' + JSON.stringify(parts) : ''}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="${n(-W / 2)} ${n(y0 - pad)} ${n(W)} ${n(H)}">` +
    `<desc>${info}</desc><g fill="#000">${axisPaths(a.polys)}</g></svg>`;
  return { svg, width: W, height: H, fold: false, shapes: a.polys, strands: a.strands, holes: a.polys.map(() => []), dots: [], axis: { groups: a.groups, half: Math.max(-x0, x1) } };
}

/** Lage der Mitte: y = Mitte der Zeichnung des Paares + Versatz (mm). */
export const MID_Y = { min: -200, max: 200, def: 0 };

/**
 * „Mitte dazu“: eine Achse zwischen den Hälften eines Paares. mid = { seed, parts, y }. Elemente, die dem Paar näher als
 * 0,3 mm kommen, entfallen. Die Druckhälften bekommen je ihre Hälfte der Achse (an der Mittellinie geschnitten).
 */
function addMid(out, mid) {
  const p = mid.parts || axisLookVariant(mid.seed);
  const [, vy, , vh] = out.svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).slice(1).map(Number);
  const grid = dotGrid(0.5);
  for (const q of out.area) boundary(q).forEach(([x, y]) => grid.add(x, y));
  const keep = { taken: (x, y, d) => grid.taken(x, y, d), inside: (x, y) => out.area.some((q) => pointInPoly(x, y, q)) };
  const height = drawAxis(p).height;
  const top = vy + vh / 2 + (mid.y || 0) - height / 2;
  const a = drawAxis(p, { top, keep });
  const pad = 2;
  const [, ax1, ay0, ay1] = a.polys.length ? boxOf(a.polys) : [0, 0, top, top];
  const info = ` mitte: seed=${mid.seed} lage=${n(mid.y || 0)}mm${mid.parts ? ' bausteine=' + JSON.stringify(mid.parts) : ''}`;
  /** Ausschnitt vergrößern, Achse einsetzen, Beschreibung ergänzen. x-Bereich [l, r] (r: rechte Kante bleibt mindestens). */
  const grow = (svg, polys, half) => {
    const [x, y, w, h] = svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).slice(1).map(Number);
    const ny0 = Math.min(y, ay0 - pad);
    const ny1 = Math.max(y + h, ay1 + pad);
    let [nx0, nx1] = [x, x + w];
    if (half !== 'left') nx1 = Math.max(nx1, ax1 + pad);
    if (half !== 'right') nx0 = Math.min(nx0, -ax1 - pad);
    const W = nx1 - nx0;
    const H = ny1 - ny0;
    const g = half === 'left' ? `<g fill="#000" transform="scale(-1,1)">${axisPaths(polys)}</g>` : `<g fill="#000">${axisPaths(polys)}</g>`;
    return svg
      .replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="${n(nx0)} ${n(ny0)} ${n(W)} ${n(H)}">`)
      .replace(/<\/desc>/, info + '</desc>')
      .replace(/<\/svg>$/, g + '</svg>');
  };
  const res = { ...out, svg: grow(out.svg, a.polys) };
  const [, , w2, h2] = res.svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).slice(1).map(Number);
  Object.assign(res, { width: w2, height: h2, mid: a.polys, axis: { groups: a.groups, half: a.polys.length ? ax1 : 3 } });
  if (out.halves) {
    const right = a.polys.map(clipRight).filter((q) => q.length > 2);
    res.halves = [grow(out.halves[0], right, 'right'), grow(out.halves[1], right, 'left')];
  }
  return res;
}
