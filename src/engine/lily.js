// Lilie als Einzelmotiv (Reiter "Lilie"): Stiel, eine bis drei Blüten, Knospen, Blätter, Beiwerk.
//
// Die Blüte ist ein kleines 3D-Modell: sechs Blütenblätter (Mittellinie + Breite) um eine Achse, die je nach
// Blickwinkel zur Seite oder zum Betrachter zeigt. Projiziert wird senkrecht, verdeckte Linien werden entfernt
// (Maler-Prinzip: jedes Teil hat eine Tiefe z und eine Umrissfläche, die Teile mit kleinerem z verdeckt).
// So entstehen Seiten-, Dreiviertel- und Vorderansicht aus denselben Bausteinen.
// Schwarze Flächen (Blätter) werden nur gefüllt, wenn nichts davor liegt; sonst bleibt der Umriss.

import { createRng } from './rng.js';
import { n } from './svg.js';
import { smoothPath, pointInPoly, distToPolyline, stipple } from './geom.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => t * t * (3 - 2 * t);
/** Lichter Abstand zwischen zwei schwarzen Elementen in mm. */
const CLEAR = 0.3;

export const LILY_LOOKS = { fein: 'Feinlinie', schattiert: 'Schattiert', kontrast: 'Kontrast', zweig: 'Zweig', dotwork: 'Dotwork' };

/** Regler der Lilie: Grenzen gelten für Oberfläche und URL-Hash. */
export const LILY_PARAMS = {
  length: { min: 40, max: 300, def: 110 }, //  Gesamthöhe in mm (ungefähr, siehe Maßanzeige)
  stroke: { min: 0.2, max: 0.8, def: 0.25 }, // Linienstärke in mm
  curve: { min: -100, max: 100, def: 25 }, //   Schwung des Stiels
  bloom: { min: 0, max: 100, def: 50 }, //      Größe der Blüte
  turn: { min: 0, max: 100, def: 45 }, //       Blickwinkel: 0 = von der Seite, 100 = von vorn
  open: { min: 0, max: 100, def: 60 }, //       wie weit die Blüte aufgeht
};

/** Würfelt die Bausteine einer Lilie im gewählten Look (Daten, keine Maße). */
export function lilyVariant(look, rng) {
  const base = {
    seed: rng.int(1, 999999),
    flowers: 1,
    petalWidth: rng.range(0.34, 0.44),
    recurve: rng.range(0.5, 1.1),
    lean: rng.range(0.25, 0.75) * (rng.chance(0.5) ? 1 : -1),
    stamens: 6,
    spots: rng.range(0.3, 0.7),
    midrib: true,
    shade: 0,
    bold: 1,
    buds: rng.int(0, 2),
    budLen: rng.range(0.18, 0.26),
    leaves: rng.int(2, 3),
    leafLen: rng.range(0.22, 0.32),
    leafWidth: rng.range(0.12, 0.2),
    leafStyle: 'line',
    stemWidth: 1,
    sway: rng.range(-0.3, 0.3),
    sprig: false,
    trail: 'none',
    // Neuere Bausteine: Standardwerte zeichnen wie vorher (alte Links bleiben gleich)
    petalTip: 0,
    ruffle: 0,
    fold: false,
    shadeFrom: 'base',
    anther: 'bar',
    droop: 0.25,
    taper: 0,
    leafS: 0,
    slimBuds: false,
  };
  if (look === 'schattiert')
    return { ...base, shade: rng.range(0.55, 0.85), bold: rng.range(1.3, 1.6), buds: rng.int(1, 3), stemWidth: rng.range(2, 3.5), trail: rng.pick(['none', 'top', 'both']), leafStyle: rng.pick(['line', 'dots']) };
  if (look === 'kontrast')
    return { ...base, shade: rng.range(0.35, 0.65), bold: rng.range(1.5, 1.9), buds: rng.int(1, 2), leafStyle: rng.pick(['solid', 'solid', 'half']), leafWidth: rng.range(0.16, 0.24), stemWidth: rng.range(2.5, 4), spots: rng.range(0.5, 0.9) };
  if (look === 'zweig')
    return { ...base, flowers: rng.int(2, 3), spots: rng.range(0, 0.3), buds: rng.int(0, 2), leaves: rng.int(4, 6), leafLen: rng.range(0.15, 0.22), leafWidth: rng.range(0.1, 0.16), sway: rng.range(-0.5, 0.5), sprig: rng.chance(0.3) };
  if (look === 'dotwork')
    return {
      ...base, petalWidth: rng.range(0.4, 0.48), recurve: rng.range(0.9, 1.4), spots: 0, shade: rng.range(0.75, 0.95), shadeFrom: 'edge',
      bold: rng.range(1.4, 1.7), buds: rng.int(1, 2), budLen: rng.range(0.2, 0.26), leaves: rng.int(2, 3), leafLen: rng.range(0.28, 0.36),
      leafWidth: rng.range(0.11, 0.15), leafStyle: 'solid', stemWidth: rng.range(2, 3), trail: 'spray',
      petalTip: rng.range(0.3, 0.55), ruffle: rng.range(0.3, 0.6), fold: true, anther: 'drop', droop: rng.range(-0.6, -0.2),
      taper: rng.range(0.6, 0.9), leafS: rng.range(0.5, 0.9), slimBuds: true,
    };
  return { ...base, spots: rng.range(0.15, 0.5), sprig: rng.chance(0.45), leaves: rng.int(1, 2), buds: rng.int(0, 1) };
}

/** Gewürfelte Regler (Schwung, Blüte, Blickwinkel, Öffnung) zu einer Nummer. */
export function lilySliders(look, seed) {
  const rng = createRng(seed * 15485863 + 11);
  return {
    curve: Math.round(rng.range(10, 60)) * (rng.chance(0.5) ? 1 : -1),
    bloom: Math.round(rng.range(look === 'zweig' ? 30 : look === 'dotwork' ? 65 : 40, look === 'zweig' ? 55 : look === 'dotwork' ? 80 : 75)),
    turn: Math.round(rng.range(look === 'dotwork' ? 50 : 15, look === 'dotwork' ? 75 : 85)),
    open: Math.round(rng.range(40, 90)),
  };
}

/** Gewürfelte Bausteine eines Looks (Startpunkt für die Regler „Bausteine der Lilie“). */
export const lilyLookVariant = (look, seed) => lilyVariant(look, createRng(seed));

// --- 3D-Hilfen (y nach oben, z zum Betrachter) ---------------------------------
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));

/** Umrissbreite eines Blütenblatts: schmaler Grund, breiteste Stelle bei gut einem Drittel, spitz (tip = 1: rund). */
const petalShape = (t, tip) => (0.22 + 2.6 * t) * Math.pow(1 - t, lerp(1.15, 0.45, tip));
const maxOf = (f) => {
  let m = 0;
  for (let i = 0; i <= 200; i++) m = Math.max(m, f(i / 200));
  return m;
};

/**
 * Zeichnet die Lilie.
 * @param {object} o  { length, sw, curve, bloom, turn, open } in mm bzw. 0…1
 * @param {object} p  Bausteine (lilyVariant)
 */
function drawLily(o, p) {
  const rng = createRng(p.seed);
  const L = o.length;
  const sw = o.sw;
  const swB = sw * p.bold; // Umrisse
  const items = []; // { z, occ?, lines: [{ pts, w, zs? }], fills: [{ pts, closed }], region? }
  const dots = []; //  [x, y, r]: Punkte mit festem Platz (Sprenkel, Beiwerk); Abstände prüft ink

  // --- Größen -----------------------------------------------------------------
  const Lp = L * lerp(0.2, 0.4, o.bloom) * (p.flowers > 1 ? 0.82 : 1); // Länge eines Blütenblatts
  const stemLen = Math.max(L * 0.35, L - Lp * 0.75);
  const stemW = Math.max(sw, sw * p.stemWidth);

  // --- Stiel: Richtung th (0 = nach oben), y nach unten ---------------------------
  const N = 200;
  const stem = [];
  {
    let x = 0;
    let y = 0;
    const c = o.curve * 0.9;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const th = c * (s * s - 0.3) + (Math.abs(c) * 0.6 + 0.2) * p.sway * Math.sin(TAU * s * 0.9);
      stem.push([x, y, th]);
      x += (Math.sin(th) * stemLen) / N;
      y -= (Math.cos(th) * stemLen) / N;
    }
  }
  const at = (s) => stem[clamp(Math.round(s * N), 0, N)];
  const thEnd = stem[N][2];

  // Wohin die Blüte sich neigt: zur Außenseite des Schwungs
  const side0 = Math.sign(p.lean || thEnd || 1);

  /** Gebogener Seitenstiel ab Stielpunkt s; liefert Punkte und Endrichtung. */
  const branch = (s, ang, len, bendK) => {
    const [x0, y0, th0] = at(s);
    const pts = [];
    let x = x0;
    let y = y0;
    let th = th0 + ang;
    const M = 30;
    for (let i = 0; i <= M; i++) {
      pts.push([x, y]);
      x += (Math.sin(th) * len) / M;
      y -= (Math.cos(th) * len) / M;
      th += (bendK * Math.sign(ang || 1)) / M;
    }
    return { pts, end: [x, y], th: th - (bendK * Math.sign(ang || 1)) / M };
  };

  // --- Blüten -------------------------------------------------------------------
  const flowersAt = []; // { F, alpha, tau, size }
  const tau0 = lerp(0.12, 1.45, o.turn);
  flowersAt.push({ F: [stem[N][0], stem[N][1]], alpha: thEnd + p.lean, tau: tau0, size: Lp, z: 100 });
  const stems = [];
  if (p.taper > 0 && stemW > sw) {
    // Stiel läuft nach unten spitz aus: unten in Stücken mit abnehmender Linienstärke, dazu zwei Haarlinien
    const K = Math.round(N * lerp(0.15, 0.55, p.taper));
    const parts = 8;
    for (let j = 0; j < parts; j++) {
      const a = Math.round((K * j) / parts);
      const b = Math.round((K * (j + 1)) / parts);
      stems.push({ pts: stem.slice(a, b + 1).map(([x, y]) => [x, y]), w: lerp(sw, stemW, smooth((j + 0.5) / parts)) });
    }
    stems.push({ pts: stem.slice(K).map(([x, y]) => [x, y]), w: stemW });
    const tail = (s0, ang, len) => {
      const [x0, y0, th0] = at(s0);
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const th = th0 + ang * (0.4 + t);
        pts.push([x0 - Math.sin(th) * len * t, y0 + Math.cos(th) * len * t]);
      }
      return pts;
    };
    const sd = stem[0][2] >= 0 ? 1 : -1;
    stems.push({ pts: tail(0, -0.12 * sd, L * 0.12 * p.taper), w: sw });
    stems.push({ pts: tail(0.12, 0.3 * sd, L * 0.2 * p.taper), w: sw });
  } else stems.push({ pts: stem.map(([x, y]) => [x, y]), w: stemW });
  for (let k = 1; k < p.flowers; k++) {
    const s = lerp(0.62, 0.8, k / Math.max(1, p.flowers - 1)) - rng.range(0, 0.05);
    const side = k % 2 ? -side0 : side0;
    const b = branch(s, side * rng.range(0.6, 0.95), Lp * rng.range(0.55, 0.8), rng.range(0.4, 1));
    stems.push({ pts: b.pts, w: Math.max(sw, stemW * 0.75) });
    flowersAt.push({
      F: b.end, alpha: b.th + side * rng.range(0.4, 1.1), tau: clamp(tau0 + rng.range(-0.45, 0.45), 0.08, 1.5),
      size: Lp * rng.range(0.78, 0.92), z: 100 - k * 30,
    });
  }
  const flowerPolys = [];
  for (const f of flowersAt) flowerPolys.push(...flower(f, o, p, rng, items, sw, swB));

  /** Anteil der Punkte, die in einer Blüte liegen (für die Lage von Knospen und Blättern). */
  const overlap = (pts, more = []) => pts.filter(([x, y]) => [...flowerPolys, ...more].some((q) => pointInPoly(x, y, q))).length / pts.length;
  const budPolys = [];

  // --- Knospen ------------------------------------------------------------------
  for (let k = 0; k < p.buds; k++) {
    const Lb = L * p.budLen * (1 - k * 0.18);
    let best = null;
    for (let tryK = 0; tryK < 8; tryK++) {
      const side = (k + tryK) % 2 ? -side0 : side0;
      const s = rng.range(0.78, 0.97);
      const b = branch(s, side * rng.range(0.15, 0.75), Lb * rng.range(0.45, 0.85), -rng.range(0, 0.35));
      const shape = bud(b.end, b.th, Lb, Lb * rng.range(0.24, 0.3), rng.range(0, TAU), p.slimBuds);
      const score = overlap([...shape.outline, ...b.pts], budPolys) + tryK * 0.01;
      if (!best || score < best.score) best = { score, b, shape };
    }
    budPolys.push(best.shape.outline);
    stems.push({ pts: best.b.pts, w: Math.max(sw, stemW * 0.6) });
    items.push({ z: 40 - k, occ: best.shape.outline, lines: [{ pts: best.shape.outline, w: swB, closed: true }, ...best.shape.seams.map((pts) => ({ pts, w: sw }))], region: p.shade ? { poly: best.shape.outline, grad: best.shape.grad, z: 40 - k, amount: p.shade, reach: Lb * 0.5 } : null });
  }

  // --- Stiele (mit Fläche, damit sie Blätter verdecken) --------------------------
  for (const s of stems) items.push({ z: 20, black: true, occ: strip(s.pts, s.w / 2 + CLEAR), lines: [{ pts: s.pts, w: s.w }] });

  // --- Blätter ------------------------------------------------------------------
  let side = rng.chance(0.5) ? 1 : -1;
  let topLeaf = null; // oberstes Blatt (für die Punktwolke)
  for (let k = 0; k < p.leaves; k++) {
    const Ll = L * p.leafLen * rng.range(0.85, 1.1);
    let best = null;
    for (let tryK = 0; tryK < 6; tryK++) {
      const s = clamp(lerp(0.1, p.flowers > 1 ? 0.75 : 0.6, (k + 0.5) / p.leaves) + rng.range(-0.06, 0.06), 0.05, 0.85);
      const [x0, y0, th] = at(s);
      const sd = tryK % 2 ? -side : side;
      const lf = leaf([x0, y0], th + sd * rng.range(0.3, 0.75), Ll, Ll * p.leafWidth, sd * rng.range(0.1, 0.6), p.leafS || 0);
      const score = overlap(lf.outline) + tryK * 0.02;
      if (!best || score < best.score) best = { score, lf, sd, s, Ll };
    }
    side = -best.sd;
    const { lf } = best;
    if (!topLeaf || best.s > topLeaf.s) topLeaf = best;
    const free = best.score < 0.02 && overlap(lf.outline) === 0;
    const style = free ? p.leafStyle : p.leafStyle === 'dots' ? 'dots' : 'line';
    const it = { z: 10 - k * 0.1, occ: lf.outline, lines: [], fills: [] };
    if (style === 'solid') it.fills.push({ pts: lf.outline });
    else if (style === 'half') {
      it.fills.push({ pts: lf.half });
      it.lines.push({ pts: lf.outline, w: swB, closed: true });
    } else {
      it.lines.push({ pts: lf.outline, w: swB, closed: true });
      if (style === 'line') it.lines.push({ pts: lf.rib, w: sw });
      if (style === 'dots') it.region = { poly: lf.outline, grad: lf.rib, z: it.z, amount: 0.8, reach: Ll * p.leafWidth * 0.5 };
    }
    items.push(it);
  }

  // --- Beiwerk: Schleierkraut ------------------------------------------------------
  if (p.sprig) {
    const sd = rng.chance(0.5) ? 1 : -1;
    const b = branch(rng.range(0.12, 0.22), sd * rng.range(0.15, 0.3), L * rng.range(0.35, 0.5), -sd * 0.25);
    const lines = [{ pts: b.pts, w: sw }];
    const twigs = rng.int(3, 5);
    for (let i = 0; i < twigs; i++) {
      const t = lerp(0.4, 1, i / (twigs - 1));
      const [x, y] = b.pts[Math.round(t * (b.pts.length - 1))];
      const dir = (i % 2 ? 1 : -1) * rng.range(0.4, 0.9);
      const len = L * rng.range(0.04, 0.08) * (i === twigs - 1 ? 0.6 : 1);
      const ang = Math.atan2(b.end[0] - b.pts[0][0], b.pts[0][1] - b.end[1]) + dir;
      const ex = x + Math.sin(ang) * len;
      const ey = y - Math.cos(ang) * len;
      lines.push({ pts: [[x, y], [(x + ex) / 2 + Math.cos(ang) * len * 0.08, (y + ey) / 2 + Math.sin(ang) * len * 0.08], [ex, ey]], w: sw });
      const r = Math.max(sw * 0.7, 0.25);
      for (let j = -1; j <= 1; j++) {
        const a2 = ang + j * 0.7;
        const d = r * 2 + CLEAR + sw;
        dots.push([ex + Math.sin(a2) * d, ey - Math.cos(a2) * d, r]);
      }
    }
    items.push({ z: 5, lines });
  }

  // --- Verdeckte Linien entfernen ---------------------------------------------------
  const occs = items.filter((it) => it.occ).map((it) => ({ z: it.z, poly: it.occ, box: boxOf(it.occ), black: it.black }));
  const hidden = (x, y, z, fill = false) => occs.some((q) => q.z > z && !(fill && q.black) && x >= q.box[0] && x <= q.box[1] && y >= q.box[2] && y <= q.box[3] && pointInPoly(x, y, q.poly));
  const out = { lines: [], fills: [], dots: [] };
  const ink = inkGrid(0.6);
  const bbox = [Infinity, -Infinity, Infinity, -Infinity];
  const see = (x, y, r) => {
    bbox[0] = Math.min(bbox[0], x - r); bbox[1] = Math.max(bbox[1], x + r);
    bbox[2] = Math.min(bbox[2], y - r); bbox[3] = Math.max(bbox[3], y + r);
  };
  for (const it of items) {
    for (const ln of it.lines) {
      const pts = densify(ln.closed ? [...ln.pts, ln.pts[0]] : ln.pts, 0.25);
      const zs = ln.zs ? densifyZ(ln.closed ? [...ln.zs, ln.zs[0]] : ln.zs, ln.closed ? [...ln.pts, ln.pts[0]] : ln.pts, 0.25) : null;
      const vis = pts.map(([x, y], i) => !hidden(x, y, zs ? zs[i] : it.z));
      for (const run of runs(pts, vis, (x, y, i) => !hidden(x, y, zs ? zs[i] : it.z))) {
        if (run.length < 2 || polyLen(run) < Math.max(0.4, ln.w)) continue;
        out.lines.push({ pts: run, w: ln.w });
        for (const [x, y] of run) {
          ink.add(x, y, ln.w / 2);
          see(x, y, ln.w / 2);
        }
      }
    }
    for (const f of it.fills || []) {
      if (f.pts.some(([x, y]) => hidden(x, y, it.z, true))) continue; // nie halb verdeckte schwarze Flächen
      out.fills.push(f);
      for (const [x, y] of f.pts) {
        ink.add(x, y, 0.05);
        see(x, y, 0);
      }
    }
    for (const d of it.dots || []) {
      if (hidden(d[0], d[1], d[3] ?? it.z)) continue;
      out.dots.push(d);
      ink.add(d[0], d[1], d[2]);
      see(d[0], d[1], d[2]);
    }
  }
  // Füllflächen im Inneren für das Punktraster nachtragen (Sprenkel dürfen nicht hinein)
  for (const f of out.fills) for (const [x, y] of fillGrid(f.pts, 0.5)) ink.add(x, y, 0.25);

  // Freie Punkte (Beiwerk, Sprenkel): nur, wo Platz ist
  for (const [x, y, r] of dots) {
    if (hidden(x, y, 5) || !ink.free(x, y, r)) continue;
    out.dots.push([x, y, r]);
    ink.add(x, y, r);
    see(x, y, r);
  }
  for (const it of items)
    for (const [x, y, r, z] of it.spots || []) {
      if (hidden(x, y, z) || !ink.free(x, y, r)) continue;
      out.dots.push([x, y, r]);
      ink.add(x, y, r);
    }

  // Punktschattierung
  const rDot = Math.max(sw / 2, 0.15);
  items.forEach((it, i) => {
    const reg = it.region;
    if (!reg || reg.amount <= 0) return;
    const pts = stipple({ poly: reg.poly, grad: reg.grad }, { seed: p.seed + i * 31, r: rDot, clear: sw / 2 + rDot + CLEAR });
    const pick = createRng(p.seed * 3 + i);
    for (const [x, y] of pts) {
      // Verlauf: dicht an der Kante `grad`, nach außen ausdünnend
      const t = clamp(distToPolyline(x, y, reg.grad) / reg.reach);
      let pr = Math.pow(1 - t, 1.6);
      if (reg.edge) pr = Math.max(pr * 1.15, 0.8 * Math.pow(1 - clamp(distToPolyline(x, y, reg.edge.line) / reg.edge.reach), 2));
      if (pick.next() > reg.amount * pr) continue;
      if (hidden(x, y, reg.z) || !ink.free(x, y, rDot)) continue;
      out.dots.push([x, y, rDot]);
      ink.add(x, y, rDot);
    }
  });

  // Punktspur über der Blüte (und neben dem Stiel)
  if (p.trail === 'top' || p.trail === 'both') {
    const r = Math.max(sw * 0.75, 0.3);
    const d = Math.max(1.4, r * 2 + CLEAR + 0.9);
    const cx = (bbox[0] + bbox[1]) / 2;
    const rows = [1, 1, 2, 1, 2, 3, 2, 1];
    let y = bbox[2] - d * 1.5;
    for (const m of rows) {
      for (let j = 0; j < m; j++) {
        const x = cx + (j - (m - 1) / 2) * d * 1.05;
        if (ink.free(x, y, r)) {
          out.dots.push([x, y, r]);
          ink.add(x, y, r);
          see(x, y, r);
        }
      }
      y -= d;
    }
    if (p.trail === 'both') {
      const sd = stem[N][0] >= 0 ? 1 : -1;
      const x = sd * L * 0.09;
      for (let k = 0; k < 7; k++) {
        const yy = -L * 0.08 - k * d * 1.2;
        if (ink.free(x, yy, r)) {
          out.dots.push([x, yy, r]);
          ink.add(x, yy, r);
          see(x, yy, r);
        }
      }
    }
  }
  // Streupunkte: lockerer Bogen um die Blüte und eine Punktwolke am obersten Blatt (eigener Zufallsstrom)
  if (p.trail === 'spray') {
    const sr = createRng(p.seed * 7 + 5);
    const rMin = Math.max(sw * 0.5, 0.15);
    const rMax = Math.max(sw * 1.6, 0.45);
    const put = (x, y, r) => {
      if (hidden(x, y, 5) || !ink.free(x, y, r)) return;
      out.dots.push([x, y, r]);
      ink.add(x, y, r);
      see(x, y, r);
    };
    const fb = boxOf(flowerPolys.slice(0, 6).flat());
    const cx = (fb[0] + fb[1]) / 2;
    const cy = (fb[2] + fb[3]) / 2;
    const rx = (fb[1] - fb[0]) / 2;
    const ry = (fb[3] - fb[2]) / 2;
    const sd = side0;
    for (const [a0, a1, m, k0] of [[-1.9, 0.3, 16, 1.12], [-2.6, -1.4, 6, 1.3]]) {
      for (let i = 0; i < m; i++) {
        const t = i / (m - 1);
        if (sr.next() < 0.5 * Math.abs(2 * t - 1)) continue; // zu den Enden hin lichter
        const a = lerp(a0, a1, t) + sr.range(-0.05, 0.05);
        const k = k0 + sr.range(-0.06, 0.1) + 0.1 * Math.sin(t * 5);
        put(cx + sd * Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, lerp(rMax, rMin, Math.abs(2 * t - 1)) * sr.range(0.85, 1.1));
      }
    }
    if (topLeaf) {
      const { outline } = topLeaf.lf;
      const [bx, by] = outline[0];
      const [tx, ty] = outline[Math.round(outline.length / 4)];
      // über dem Blatt, zwischen Blatt und Stiel
      const ox = bx + (tx - bx) * 0.35 + (topLeaf.sd > 0 ? -1 : 1) * topLeaf.Ll * 0.02;
      const oy = by + (ty - by) * 0.35 - topLeaf.Ll * 0.12;
      const sig = L * 0.022;
      for (let i = 0; i < 160; i++) {
        const g = Math.sqrt(-2 * Math.log(1 - sr.next() * 0.999)) * sig;
        const a = sr.range(0, TAU);
        put(ox + Math.cos(a) * g, oy + Math.sin(a) * g * 0.7, rMin * sr.range(1, 1.3));
      }
    }
  }
  return { ...out, bbox };
}

/**
 * Eine Blüte als 3D-Modell, projiziert. Legt Teile in items ab und gibt die Umrissflächen der Blütenblätter zurück.
 */
function flower({ F, alpha, tau, size, z: zBase }, o, p, rng, items, sw, swB) {
  const A = [Math.sin(alpha) * Math.cos(tau), Math.cos(alpha) * Math.cos(tau), Math.sin(tau)];
  let U = cross(A, [0, 0, 1]);
  if (Math.hypot(...U) < 0.05) U = [1, 0, 0];
  U = norm(U);
  const V = norm(cross(A, U));
  const P2 = (q) => [F[0] + q[0], F[1] - q[1]];
  const polys = [];
  const open = o.open;
  const W = size * p.petalWidth;
  const phi0 = rng.range(0, TAU);
  const cup = 0.12;
  const tip = p.petalTip || 0;
  const pMax = maxOf((t) => petalShape(t, tip));

  const petals = [];
  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 1;
    const phi = phi0 + (i * TAU) / 6 + rng.range(-0.12, 0.12);
    const R = add(mul(U, Math.cos(phi)), V, Math.sin(phi));
    const T = add(mul(U, -Math.sin(phi)), V, Math.cos(phi));
    const len = size * rng.range(0.92, 1.06) * (inner ? 0.97 : 1);
    const wid = W * (inner ? 1.12 : 0.86) * rng.range(0.92, 1.08);
    const th0 = 0.28;
    const thOpen = lerp(0.55, 1.45, open);
    const rec = p.recurve * lerp(0.25, 1, open) * rng.range(0.8, 1.2);
    const M = 44;
    let q = add(mul(A, size * 0.03), R, size * 0.035);
    const left = [];
    const right = [];
    const mid = [];
    const zl = [];
    const zr = [];
    const zm = [];
    const front = [];
    const frames = [];
    let sgn = 0;
    for (let k = 0; k <= M; k++) {
      const t = k / M;
      const th = th0 + (thOpen - th0) * smooth(Math.min(1, t / 0.75)) + rec * t * t * t;
      const d = add(mul(A, Math.cos(th)), R, Math.sin(th));
      let nrm = cross(T, d);
      if (!sgn) sgn = dot3(nrm, R) < 0 ? 1 : -1; // Innenseite zeigt zur Achse
      nrm = mul(nrm, sgn);
      const w = (wid * petalShape(t, tip)) / pMax / 2;
      const lift = w * cup * 2 * (1 - t);
      // Wellige Kante: nur zur Spitze hin, links und rechts versetzt
      const wave = (ph) => 1 + (p.ruffle || 0) * 0.08 * t * Math.sin(t * TAU * 3.5 + ph + i);
      const a = add(add(q, T, w * wave(0)), nrm, lift);
      const b = add(add(q, T, -w * wave(1.9)), nrm, lift);
      left.push(P2(a)); zl.push(a[2]);
      right.push(P2(b)); zr.push(b[2]);
      mid.push(P2(q)); zm.push(q[2]);
      front.push(nrm[2] > 0.04);
      frames.push({ q, T, nrm, w });
      q = add(q, d, len / M);
    }
    const zMean = zm.reduce((s, v) => s + v, 0) / zm.length;
    petals.push({ left, right, mid, zl, zr, zm, front, frames, zMean, inner });
  }

  const zOf = (v) => zBase + v / (size * 4);
  for (const pt of petals) {
    const outline = [...pt.left, ...pt.right.slice().reverse()];
    polys.push(outline);
    const z = zOf(pt.zMean) + (pt.inner ? 0.01 : 0);
    const it = { z, occ: outline, lines: [{ pts: pt.left, w: swB }, { pts: pt.right, w: swB }], spots: [] };
    // Spitze schließen (falls die beiden Kanten sich dort nicht treffen)
    if (p.midrib) {
      const k0 = 4;
      const k1 = Math.round(pt.mid.length * 0.8);
      const rib = pt.mid.slice(k0, k1).map(([x, y], i) => {
        const f = pt.frames[k0 + i];
        const lift = f.w * 0.1;
        return P2(add(f.q, f.nrm, lift));
      });
      it.lines.push({ pts: rib, w: sw });
    }
    if (p.fold) {
      // Umschlag: wo die zurückgebogene Spitze ihre Rückseite zeigt, eine Linie quer über das Blatt
      const k = pt.front.findIndex((f, j) => j > pt.front.length * 0.45 && f !== pt.front[j - 1]);
      if (k > 0) {
        const f = pt.frames[k];
        const sag = f.w * 0.25 * (pt.front[k] ? -1 : 1);
        it.lines.push({ pts: [-1, -0.5, 0, 0.5, 1].map((u) => P2(add(add(f.q, f.T, u * f.w * 0.98), pt.frames[k].nrm, sag * (1 - u * u)))), w: sw });
      }
    }
    if (p.spots > 0) {
      const count = Math.round(p.spots * 16);
      const r = Math.max(sw * 0.85, 0.28);
      for (let k = 0; k < count; k++) {
        const t = rng.range(0.1, 0.55);
        const idx = Math.round(t * (pt.frames.length - 1));
        if (!pt.front[idx]) continue;
        const f = pt.frames[idx];
        const u = rng.range(-0.55, 0.55);
        const pos = add(add(f.q, f.T, u * f.w), f.nrm, f.w * cup * 2 * (1 - t) * (1 - u * u));
        const [x, y] = P2(pos);
        it.spots.push([x, y, r * rng.range(0.9, 1.25), z]);
      }
    }
    if (p.shade > 0) {
      const g = Math.round(pt.left.length * 0.4);
      it.region = { poly: outline, grad: [...pt.left.slice(0, g).reverse(), ...pt.right.slice(0, g)], z, amount: p.shade, reach: size * 0.6 };
      // Ränder: zusätzlich ein schmaler Saum entlang einer Kante (die vom Licht abgewandte)
      if (p.shadeFrom === 'edge') it.region.edge = { line: pt.inner ? pt.left : pt.right, reach: size * 0.12 };
    }
    items.push(it);
  }

  // Staubblätter und Griffel
  const Ls = size * lerp(0.75, 0.95, open);
  const aW = Math.max(sw * 1.7, 0.55);
  const fil = [];
  for (let i = 0; i < p.stamens + 1; i++) {
    const pistil = i === p.stamens;
    const phi = phi0 + ((i + 0.5) * TAU) / Math.max(1, p.stamens) + rng.range(-0.15, 0.15);
    const R = add(mul(U, Math.cos(phi)), V, Math.sin(phi));
    const T = add(mul(U, -Math.sin(phi)), V, Math.cos(phi));
    const len = (pistil ? 1.05 : rng.range(0.85, 1)) * Ls;
    const spread = pistil ? 0.08 : lerp(0.18, 0.42, open) * rng.range(0.8, 1.2);
    let q = mul(A, size * 0.04);
    const pts = [];
    const zs = [];
    const M = 24;
    let d;
    for (let k = 0; k <= M; k++) {
      const t = k / M;
      const th = spread * (0.6 + 0.8 * t) - (pistil ? 0 : (p.droop ?? 0.25) * t * t * t);
      d = add(mul(A, Math.cos(th)), R, Math.sin(th));
      pts.push(P2(q));
      zs.push(zOf(q[2]) + 0.001);
      q = add(q, d, len / M);
    }
    const end = P2(q);
    const zEnd = zOf(q[2]) + 0.001;
    const it = { z: zEnd, lines: [{ pts, w: sw, zs }], dots: [], fills: [] };
    if (pistil) it.dots.push([end[0], end[1], aW * 0.75, zEnd]);
    else if (p.anther === 'drop') {
      // Staubbeutel als gefüllter, länglicher Tropfen in Fadenrichtung (verkürzt, wenn er zum Betrachter zeigt)
      const back = P2(add(q, d, -size * 0.1));
      let ex = end[0] - back[0];
      let ey = end[1] - back[1];
      const el = Math.hypot(ex, ey) || 1;
      const la = size * 0.13 * Math.max(0.45, el / (size * 0.1));
      ex /= el;
      ey /= el;
      const wa = Math.max(aW * 0.6, size * 0.022);
      const drop = [];
      for (let k = 0; k <= 16; k++) {
        const s2 = k / 16;
        const w2 = wa * Math.pow(Math.sin(Math.PI * s2), 0.8) * (1.2 - 0.5 * s2);
        drop.push([end[0] + ex * (s2 - 0.35) * la - ey * w2, end[1] + ey * (s2 - 0.35) * la + ex * w2]);
      }
      for (let k = 15; k > 0; k--) {
        const [x, y] = drop[k];
        const s2 = k / 16;
        const cx = end[0] + ex * (s2 - 0.35) * la;
        const cy = end[1] + ey * (s2 - 0.35) * la;
        drop.push([2 * cx - x, 2 * cy - y]);
      }
      it.fills.push({ pts: drop });
    } else {
      // Staubbeutel: quer zum Faden, als kurzer dicker Strich (bleibt auch von der Seite gesehen ein Punkt)
      const half = size * 0.05;
      const a = P2(add(q, T, half));
      const b = P2(add(q, T, -half));
      it.lines.push({ pts: [a, end, b], w: aW, zs: [zEnd, zEnd, zEnd] });
    }
    fil.push(it);
  }
  items.push(...fil);
  return polys;
}

/** Knospe: keulenförmig, spitz, mit Nähten der Blütenblätter. Achse ab Punkt B in Richtung th (0 = oben). */
function bud(B, th, len, wid, rot, slim = false) {
  const ax = [Math.sin(th), -Math.cos(th)];
  const px = [Math.cos(th), Math.sin(th)];
  // schlank: runder Grund, breiteste Stelle unter der Mitte, lange Spitze
  const prof = slim ? (t) => Math.pow(t, 0.5) * Math.pow(1 - t, 0.8) : (t) => (0.18 + 1.25 * Math.pow(t, 1.4)) * Math.pow(1 - t, 0.55);
  let mx = 0;
  for (let i = 0; i <= 100; i++) mx = Math.max(mx, prof(i / 100));
  const M = 40;
  const at = (t, u) => {
    const w = (prof(t) / mx) * wid * 0.5;
    return [B[0] + ax[0] * len * t + px[0] * w * u, B[1] + ax[1] * len * t + px[1] * w * u];
  };
  const left = [];
  const right = [];
  for (let k = 0; k <= M; k++) {
    left.push(at(k / M, 1));
    right.push(at(k / M, -1));
  }
  const outline = [...left, ...right.slice(1, -1).reverse()];
  const seams = [];
  for (let j = 0; j < 3; j++) {
    const psi = rot + (j * TAU) / 3;
    if (Math.cos(psi) < 0.15) continue; // Rückseite
    const u = Math.sin(psi);
    if (Math.abs(u) > 0.8) continue;
    const pts = [];
    for (let k = Math.round(M * 0.18); k <= M - 1; k++) {
      const t = k / M;
      pts.push(at(t, u * (1 - 0.6 * Math.pow(t, 3)) + 0.25 * Math.pow(t, 2) * Math.sin(rot)));
    }
    seams.push(pts);
  }
  return { outline, seams, grad: right.slice(0, Math.round(M * 0.7)) };
}

/** Blatt: lanzettlich, gebogen. Ansatz B, Richtung th, Länge len, größte Breite wid, Biegung bendK. */
function leaf(B, th, len, wid, bendK, sCurve = 0) {
  const M = 40;
  const mid = [];
  let x = B[0];
  let y = B[1];
  let a = th;
  for (let k = 0; k <= M; k++) {
    mid.push([x, y, a]);
    x += (Math.sin(a) * len) / M;
    y -= (Math.cos(a) * len) / M;
    a += (bendK / M) * (1 - 2 * sCurve * (k / M)); // sCurve: Biegung kehrt sich zur Spitze hin um (S-Form)
  }
  const prof = (t) => Math.pow(t, 0.6) * Math.pow(1 - t, 1.1 + 0.6 * sCurve); // längere Spitze
  let mx = 0;
  for (let i = 0; i <= 100; i++) mx = Math.max(mx, prof(i / 100));
  const left = [];
  const right = [];
  mid.forEach(([mx0, my0, aa], k) => {
    const w = (prof(k / M) / mx) * wid * 0.5;
    left.push([mx0 + Math.cos(aa) * w, my0 + Math.sin(aa) * w]);
    right.push([mx0 - Math.cos(aa) * w, my0 - Math.sin(aa) * w]);
  });
  const rib = mid.slice(2, Math.round(M * 0.85)).map(([a1, b1]) => [a1, b1]);
  const outline = [...left, ...right.slice(1, -1).reverse()];
  const half = [...left, ...mid.slice(1, -1).reverse().map(([a1, b1]) => [a1, b1])];
  return { outline, rib, half };
}

// --- Hilfen ------------------------------------------------------------------------
const boxOf = (pts) => {
  const b = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of pts) {
    b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x);
    b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y);
  }
  return b;
};
const polyLen = (pts) => pts.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);

/** Fläche um eine Linie (für Verdeckung durch Stiele). */
function strip(pts, r) {
  const L = [];
  const R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    L.push([pts[i][0] + nx * r, pts[i][1] + ny * r]);
    R.push([pts[i][0] - nx * r, pts[i][1] - ny * r]);
  }
  return [...L, ...R.reverse()];
}

/** Punkte so ergänzen, dass kein Abstand größer als step ist. */
function densify(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 1; j <= k; j++) out.push([ax + ((bx - ax) * j) / k, ay + ((by - ay) * j) / k]);
  }
  return out;
}
function densifyZ(zs, pts, step) {
  const out = [zs[0]];
  for (let i = 1; i < pts.length; i++) {
    const k = Math.max(1, Math.ceil(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / step));
    for (let j = 1; j <= k; j++) out.push(zs[i - 1] + ((zs[i] - zs[i - 1]) * j) / k);
  }
  return out;
}

/** Sichtbare Abschnitte; die Enden werden genau an den Rand der verdeckenden Fläche geschoben. */
function runs(pts, vis, test) {
  const out = [];
  let cur = null;
  const edge = (i, j) => {
    // i sichtbar, j verdeckt: Grenze halbieren
    let [a, b] = [pts[i], pts[j]];
    for (let k = 0; k < 6; k++) {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (test(m[0], m[1], i)) a = m;
      else b = m;
    }
    return a;
  };
  for (let i = 0; i < pts.length; i++) {
    if (vis[i]) {
      if (!cur) {
        cur = i > 0 ? [edge(i, i - 1)] : [];
      }
      cur.push(pts[i]);
    } else if (cur) {
      cur.push(edge(i - 1, i));
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Raster von Punkten innerhalb einer Fläche. */
function fillGrid(poly, step) {
  const [x0, x1, y0, y1] = boxOf(poly);
  const out = [];
  for (let x = x0; x <= x1; x += step) for (let y = y0; y <= y1; y += step) if (pointInPoly(x, y, poly)) out.push([x, y]);
  return out;
}

/** Punktraster mit Radien: hält CLEAR Abstand zwischen allem Gezeichneten. */
function inkGrid(cell) {
  const map = new Map();
  const key = (i, j) => i * 73856 + j;
  let rMax = 0;
  return {
    add(x, y, r) {
      rMax = Math.max(rMax, r);
      const k = key(Math.floor(x / cell), Math.floor(y / cell));
      const l = map.get(k);
      if (l) l.push([x, y, r]);
      else map.set(k, [[x, y, r]]);
    },
    free(x, y, r) {
      const reach = r + rMax + CLEAR;
      const m = Math.ceil(reach / cell);
      const ci = Math.floor(x / cell);
      const cj = Math.floor(y / cell);
      for (let i = ci - m; i <= ci + m; i++)
        for (let j = cj - m; j <= cj + m; j++)
          for (const [qx, qy, qr] of map.get(key(i, j)) || []) if (Math.hypot(qx - x, qy - y) < r + qr + CLEAR) return false;
      return true;
    },
  };
}

/** Lilie als eigenständiges SVG in Millimetern. */
export function renderLily({ seed, look = 'fein', parts = null, ...o }) {
  if (!Object.hasOwn(LILY_LOOKS, look)) look = 'fein';
  const v = {};
  for (const [k, r] of Object.entries(LILY_PARAMS)) v[k] = Number.isFinite(o[k]) ? clamp(o[k], r.min, r.max) : r.def;
  const p = parts || lilyLookVariant(look, seed);
  const sw = v.stroke;
  const f = drawLily({ length: v.length, sw, curve: v.curve / 100, bloom: v.bloom / 100, turn: v.turn / 100, open: v.open / 100 }, p);
  const info = `Lilie seed=${seed} look=${look} laenge=${v.length}mm linie=${sw}mm schwung=${v.curve} bluete=${v.bloom} blick=${v.turn} oeffnung=${v.open}${parts ? ' bausteine=' + JSON.stringify(parts) : ''}`;
  const byW = new Map();
  for (const l of f.lines) {
    const k = n(l.w);
    if (!byW.has(k)) byW.set(k, []);
    byW.get(k).push(`<path d="${smoothPath(l.pts)}"/>`);
  }
  const lines = [...byW].map(([w, ps]) => `<g stroke-width="${w}">${ps.join('')}</g>`).join('');
  const fills = f.fills.map((q) => `<path d="${smoothPath(q.pts, true)}"/>`).join('') + f.dots.map(([x, y, r]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`).join('');
  const [x0, x1, y0, y1] = f.bbox;
  const pad = 1;
  const W = x1 - x0 + 2 * pad;
  const H = y1 - y0 + 2 * pad;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="${n(x0 - pad)} ${n(y0 - pad)} ${n(W)} ${n(H)}">` +
    `<desc>${info}</desc><g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">${lines}</g>` +
    `<g fill="#000" stroke="none">${fills}</g></svg>`;
  return { svg, width: W, height: H };
}
