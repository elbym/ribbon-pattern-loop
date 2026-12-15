// Geometrie-Helfer: Konturen als Punktlisten, Abtasten, Abstände, Dotwork-Streuung.
// Punktlisten werden für Begleitlinien (Punktkonturen) und Dotwork-Regionen gebraucht.
// Die sichtbaren Hauptformen bleiben exakte SVG-Pfade.

import { createRng } from './rng.js';
import { n } from './svg.js';

/** Ellipsenbogen; Winkel mathematisch (0 = rechts, π/2 = oben), y zeigt nach unten. */
export function arcPts(cx, cy, rx, ry, a0, a1, steps = 48) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + rx * Math.cos(a), cy - ry * Math.sin(a)]);
  }
  return out;
}

export function cubicPts(p0, p1, p2, p3, steps = 24) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

export function quadPts(p0, p1, p2, steps = 20) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
  }
  return out;
}

/** Hängt Punktlisten aneinander und entfernt doppelte Nahtpunkte. */
export function join(...lists) {
  const out = [];
  for (const l of lists) for (const p of l) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) out.push(p);
  }
  return out;
}

export const mapPts = (pts, f) => pts.map(([x, y]) => f(x, y));

/** Glatter Pfad durch Punkte (Catmull-Rom -> Bézier). */
export function smoothPath(pts, closed = false) {
  if (pts.length < 3) return 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');
  const P = closed ? [pts[pts.length - 1], ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts[pts.length - 1]];
  let d = `M${n(P[1][0])} ${n(P[1][1])}`;
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return closed ? d + 'Z' : d;
}

/** Gleichmäßig nach Bogenlänge abtasten (für Punktkonturen). */
export function resample(pts, spacing, { skipEnds = true } = {}) {
  const out = [];
  let acc = spacing / 2;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const seg = Math.hypot(bx - ax, by - ay);
    while (acc <= seg) {
      const t = acc / seg;
      out.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
      acc += spacing;
    }
    acc -= seg;
  }
  return skipEnds ? out : out;
}

export function polyLength(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return s;
}

export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const L = dx * dx + dy * dy || 1e-9;
  let t = ((px - ax) * dx + (py - ay) * dy) / L;
  t = Math.max(0, Math.min(1, t));
  const ex = px - ax - t * dx;
  const ey = py - ay - t * dy;
  return Math.sqrt(ex * ex + ey * ey); // Math.hypot ist hier messbar langsamer
}

export function distToPolyline(x, y, pts, closed = false) {
  let d = Infinity;
  const N = pts.length;
  for (let i = 1; i < N; i++) d = Math.min(d, distSeg(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  if (closed && N > 2) d = Math.min(d, distSeg(x, y, pts[N - 1][0], pts[N - 1][1], pts[0][0], pts[0][1]));
  return d;
}

/** Eingerollte Spirale um (cx, cy): Start beim Winkel a0 mit Radius r, dir = 1 gegen den Uhrzeigersinn, -1 im Uhrzeigersinn. */
export function curlPts(cx, cy, r, turns, a0, dir, end = 0.15) {
  const steps = Math.max(12, Math.round(turns * 28));
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = a0 + dir * t * turns * 2 * Math.PI;
    const q = r * (1 - (1 - end) * t);
    out.push([cx + q * Math.cos(a), cy - q * Math.sin(a)]);
  }
  return out;
}

/**
 * Parallele Linien innerhalb geschlossener Konturen (gerade/ungerade: weitere Konturen wirken als Löcher).
 * Schneidet geometrisch statt per clipPath. Liefert Strecken [[x, y], [x, y]].
 * angle in rad; die Linien liegen symmetrisch um den Punkt origin.
 */
export function hatchIn(rings, spacing, angle, [ox, oy]) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const R = rings.map((r) => r.map(([x, y]) => [(x - ox) * c + (y - oy) * s, (y - oy) * c - (x - ox) * s]));
  const vs = R.flat().map((p) => p[1]);
  const out = [];
  for (let k = Math.ceil(Math.min(...vs) / spacing - 0.5); (k + 0.5) * spacing < Math.max(...vs); k++) {
    const v = (k + 0.5) * spacing;
    const xs = [];
    for (const r of R)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [a, b] = [r[i], r[j]];
        if (a[1] > v !== b[1] > v) xs.push(a[0] + ((v - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2)
      if (xs[i + 1] - xs[i] > 0.3) out.push([xs[i], xs[i + 1]].map((u) => [ox + u * c - v * s, oy + u * s + v * c]));
  }
  return out;
}

/** Punktraster für Mindestabstände (Zellengröße = kleinster Abstand). */
export function dotGrid(cell) {
  const cells = new Map();
  const key = (gx, gy) => gx * 100003 + gy;
  return {
    /** Liegt im Umkreis d schon ein Punkt? */
    taken(x, y, d) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      const k = Math.ceil(d / cell);
      for (let i = -k; i <= k; i++)
        for (let j = -k; j <= k; j++)
          if (cells.get(key(gx + i, gy + j))?.some(([a, b]) => Math.hypot(a - x, b - y) < d)) return true;
      return false;
    },
    add(x, y) {
      const id = key(Math.floor(x / cell), Math.floor(y / cell));
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id).push([x, y]);
    },
  };
}

/** Sehr dicht abgetastete Konturen ausdünnen (Punkte näher als 0,25 mm): spart Zeit bei den Abstandsprüfungen. */
const thinOut = (pts) => {
  let last = null;
  return pts.filter((p, i) => {
    if (last && i < pts.length - 1 && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.25) return false;
    last = p;
    return true;
  });
};

/**
 * Dotwork: Punktschattierung in einer Region, dicht an der "grad"-Kante, nach innen gleichmäßig auslaufend.
 * Der Abstand der Punkte wächst mit der Entfernung zur Kante (Poisson-Disk). Dadurch entstehen weder Klumpen noch
 * Löcher wie beim rein zufälligen Streuen.
 * region: { poly, holes?: [poly], grad?: polyline }; r = sichtbarer Radius (Punkte OHNE Kontur zeichnen)
 * clear = Abstand der Punktmitten zu allen Konturen. Gibt Kreismittelpunkte zurück, deterministisch über seed.
 */
export function stipple(region, { seed, r, clear }) {
  const poly = thinOut(region.poly);
  const holes = (region.holes ?? []).map(thinOut);
  const grad = region.grad ? thinOut(region.grad) : poly;
  const rng = createRng(seed);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [bw, bh] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const near = 2 * r + 0.3; // kleinster Abstand der Mitten: 0,3 mm Haut dazwischen
  const inside = (x, y) => pointInPoly(x, y, poly) && !holes.some((h) => pointInPoly(x, y, h));
  const depth = (x, y) => distToPolyline(x, y, grad, grad === poly);

  // Verlauf reicht von der Kante bis zur tiefsten Stelle der Region
  let deep = 0;
  for (let i = 1; i < 20; i++)
    for (let j = 1; j < 20; j++) {
      const [x, y] = [x0 + (bw * i) / 20, y0 + (bh * j) / 20];
      if (inside(x, y)) deep = Math.max(deep, depth(x, y));
    }
  const fade = Math.max(deep, clear + near);

  const grid = dotGrid(near);
  const out = [];
  const tries = Math.min(25000, Math.ceil((bw * bh) / (near * near)) * 14);
  for (let k = 0; k < tries; k++) {
    const x = x0 + rng.next() * bw;
    const y = y0 + rng.next() * bh;
    if (grid.taken(x, y, near) || !inside(x, y)) continue; // billige Prüfungen zuerst
    const t = Math.max(0, depth(x, y) - clear) / fade;
    if (t > 0.8 || grid.taken(x, y, near * (1 + 4 * Math.pow(t, 1.3)))) continue;
    if (distToPolyline(x, y, poly, true) < clear || holes.some((h) => distToPolyline(x, y, h, true) < clear)) continue;
    grid.add(x, y);
    out.push([x, y]);
  }
  return out;
}

/**
 * Strich mit veränderlicher Breite als EINE gefüllte Fläche (für Körperformen, wo `stroke` nicht reicht).
 * pts: Mittellinie; width(t): Breite in mm bei t = 0 … 1 (Bogenlänge); ends: [Anfang, Ende] je
 *   'spitz' (width läuft dort selbst auf 0), 'gerade', 'schräg' (eine Kante endet slant · Breite früher), 'rund'.
 * Gibt die Umrisspunkte zurück (geschlossen, ohne doppelten Endpunkt).
 */
export function taperStroke(pts, width, ends = ['spitz', 'spitz'], slant = 1) {
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = S[S.length - 1] || 1;
  const W = S.map((s) => Math.max(0, width(s / L)) / 2);
  const N = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  const left = pts.map((p, i) => [p[0] - N[i][0] * W[i], p[1] - N[i][1] * W[i]]);
  const right = pts.map((p, i) => [p[0] + N[i][0] * W[i], p[1] + N[i][1] * W[i]]);
  // Halbkreis um den Endpunkt: dir = 1 am Ende (links → vorn → rechts), -1 am Anfang (rechts → hinten → links)
  const round = (i, dir) => {
    const [nx, ny] = N[i];
    const [tx, ty] = [ny, -nx];
    const out = [];
    for (let k = 1; k < 12; k++) {
      const a = (Math.PI * k) / 12;
      const c = -Math.cos(a) * dir;
      const sn = Math.sin(a) * dir;
      out.push([pts[i][0] + W[i] * (nx * c + tx * sn), pts[i][1] + W[i] * (ny * c + ty * sn)]);
    }
    return out;
  };
  const last = pts.length - 1;
  // Schräg: am Ende endet die rechte Kante früher, am Anfang die linke
  const r = ends[1] === 'schräg' ? right.filter((_, i) => S[i] <= L - slant * 2 * W[last]) : right;
  const l = ends[0] === 'schräg' ? left.filter((_, i) => S[i] >= slant * 2 * W[0]) : left;
  return [...l, ...(ends[1] === 'rund' ? round(last, 1) : []), ...r.reverse(), ...(ends[0] === 'rund' ? round(0, -1) : [])];
}

/** Aussparungen: einfache Formen, die als Löcher (Haut) aus schwarzen Flächen ausgespart werden. */
export const CUTOUTS = { raute: 'Raute', kreuz: 'Kreuz', pfeil: 'Pfeilspitze', keil: 'Doppelkeil', strich: 'Querstrich', haken: 'Haken' };
/** Kleinste Aussparung und kleinste schwarze Brücke (zwischen Löchern und zum Rand) in mm. */
export const CUT_MIN = 0.8;
export const CUT_BRIDGE = 0.5;

/**
 * Eine Aussparung mit Mitte (cx, cy) und Höhe hh (quer zur Laufrichtung). Arme und Stege sind mindestens CUT_MIN breit,
 * schwarze Stege innerhalb einer Form mindestens CUT_BRIDGE. Gibt { w: Breite in Laufrichtung, polys } zurück.
 */
export function cutoutShape(kind, cx, cy, hh) {
  const t = Math.max(CUT_MIN, hh * 0.32);
  const at = (pts) => pts.map(([x, y]) => [cx + x, cy + y]);
  const h = hh / 2;
  if (kind === 'kreuz') {
    const b = t / 2;
    const a = h * Math.SQRT2 - b;
    const plus = [[b, a], [b, b], [a, b], [a, -b], [b, -b], [b, -a], [-b, -a], [-b, -b], [-a, -b], [-a, b], [-b, b], [-b, a]];
    const r = Math.SQRT1_2;
    return { w: hh, polys: [at(plus.map(([x, y]) => [(x - y) * r, (x + y) * r]))] };
  }
  if (kind === 'pfeil') {
    const w = Math.max(hh * 0.8, 2 * t);
    const q = w / 2;
    return { w, polys: [at([[-q, -h], [-q + t, -h], [q, 0], [-q + t, h], [-q, h], [q - t, 0]])] };
  }
  if (kind === 'keil') {
    const g = CUT_BRIDGE / 2;
    const q = Math.max(hh * 0.8, g + CUT_MIN * 1.5);
    return { w: 2 * q, polys: [at([[-g, -h], [-g, h], [-q, 0]]), at([[g, -h], [q, 0], [g, h]])] };
  }
  if (kind === 'strich') return { w: t, polys: [at([[-t / 2, -h], [t / 2, -h], [t / 2, h], [-t / 2, h]])] };
  if (kind === 'haken') {
    const w = Math.max(hh * 1.1, 2 * t + CUT_BRIDGE + 0.1);
    const q = w / 2;
    const foot = h * 0.2;
    return { w, polys: [at([[-q, -h], [q, -h], [q, foot], [q - t, foot], [q - t, -h + t], [-q + t, -h + t], [-q + t, h], [-q, h]])] };
  }
  const w = hh * 1.2; // raute
  return { w, polys: [at([[0, -h], [w / 2, 0], [0, h], [-w / 2, 0]])] };
}

/** Höhe der Aussparung in einer schwarzen Fläche der Dicke d (0, wenn zu dünn). */
export const cutoutHeight = (d, frac = 0.6) => {
  const hh = Math.min(d * frac, d - 2 * CUT_BRIDGE);
  return hh >= CUT_MIN ? hh : 0;
};
