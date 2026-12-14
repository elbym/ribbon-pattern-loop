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
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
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

/**
 * Dotwork: Punkte in einer Region streuen, dicht an der "grad"-Kante, nach innen ausdünnend.
 * region: { poly, holes?: [poly], grad?: polyline }
 * Gibt Kreismittelpunkte zurück. Deterministisch über seed.
 */
export function stipple(region, { seed, r, clear, density = 1 }) {
  const { poly, holes = [], grad = poly } = region;
  const rng = createRng(seed);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  const minGap = 2 * r + Math.max(r * 1.8, 0.4); // Punkte dürfen sich nicht berühren
  const fade = Math.max(x1 - x0, y1 - y0) * 0.45;
  const cell = minGap;
  const grid = new Map();
  const key = (gx, gy) => gx * 100003 + gy;
  const out = [];
  const tries = Math.min(6000, Math.ceil(((x1 - x0) * (y1 - y0)) / (minGap * minGap)) * 4 * density);
  for (let k = 0; k < tries; k++) {
    const x = x0 + rng.next() * (x1 - x0);
    const y = y0 + rng.next() * (y1 - y0);
    if (!pointInPoly(x, y, poly)) continue;
    if (holes.some((h) => pointInPoly(x, y, h))) continue;
    let dEdge = distToPolyline(x, y, poly, true);
    for (const h of holes) dEdge = Math.min(dEdge, distToPolyline(x, y, h, true));
    if (dEdge < clear) continue;
    const dG = distToPolyline(x, y, grad, grad === poly);
    const p = (0.08 + 0.92 * Math.pow(Math.max(0, 1 - dG / fade), 2)) * density;
    if (rng.next() > p) continue;
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    let ok = true;
    for (let i = -1; i <= 1 && ok; i++)
      for (let j = -1; j <= 1 && ok; j++)
        for (const [qx, qy] of grid.get(key(gx + i, gy + j)) || [])
          if (Math.hypot(qx - x, qy - y) < minGap) { ok = false; break; }
    if (!ok) continue;
    const kk = key(gx, gy);
    if (!grid.has(kk)) grid.set(kk, []);
    grid.get(kk).push([x, y]);
    out.push([x, y]);
  }
  return out;
}
