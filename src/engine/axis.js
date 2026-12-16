// Look „Achse“ (Reiter „Körper“): Ornament senkrecht auf der Mittelachse, links/rechts gespiegelt.
//
// Gruppen von Elementen untereinander, mit Lücken dazwischen (z. B. Nabel oder mehrere kleine Ornamente die
// Wirbelsäule entlang). x = 0 ist die Achse, y zeigt nach unten. Alles ist gefüllte Fläche.
// Abstände: Elemente einer Gruppe stehen im Abstand d (≥ 0,6 mm) übereinander; da jedes Element auf seiner Höhe
// liegt, ist der Abstand zweier Elemente nie kleiner als ihr senkrechter Abstand. Seitliche Ausläufer werden nur
// gesetzt, wo das Punktraster 0,3 mm frei meldet.

import { createRng } from './rng.js';
import { dotGrid, pointInPoly, taperStroke } from './geom.js';

export const MAX_GROUPS = 4;
export const AXIS_ELEMENTS = {
  tropfen: 'Tropfen', blatt: 'Blatt', raute: 'Raute', punkt: 'Punkt', punkte: 'drei Punkte', halbmond: 'Halbmond',
  bogen: 'Bogen', strich: 'Querstrich',
};

const CLEAR = 0.3;
const SLACK = 0.1;
const MIN_W = 0.8; //  schmalstes Element in mm
const MIN_LINE = 0.6; // dünnste Fläche (Bogen, Querstrich)

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Würfelt die Bausteine einer Achse. Alle Gruppen werden gewürfelt, damit „Gruppen“ die übrigen nicht ändert. */
export function axisVariant(rng) {
  const p = { groups: rng.pick([1, 2, 2, 3, 3, 4]) };
  for (let i = 1; i <= MAX_GROUPS; i++) {
    const e = rng.pick(Object.keys(AXIS_ELEMENTS));
    Object.assign(p, {
      ['e' + i]: e,
      ['n' + i]: e === 'bogen' ? rng.int(1, 3) : rng.int(1, 5),
      ['s' + i]: +rng.range(3, 12).toFixed(1),
      ['r' + i]: +(e === 'strich' ? rng.range(1.5, 3) : rng.range(0.45, 1)).toFixed(2),
      ['f' + i]: +(rng.chance(0.5) ? rng.range(0.5, 1.2) : 1).toFixed(2),
      ['d' + i]: +rng.range(0.8, 3).toFixed(1),
      ['u' + i]: rng.pick(['oben', 'unten', 'unten', 'wechsel']),
      ['t' + i]: +(rng.chance(0.45) ? rng.range(4, 18) : 0).toFixed(1),
      ['k' + i]: rng.pick(['beide', 'oben', 'unten']),
      ['o' + i]: rng.pick(['none', 'none', 'punkte', 'tropfen', 'dorn']),
      ['a' + i]: +rng.range(2, 8).toFixed(1),
      ['g' + i]: +rng.range(3, 20).toFixed(1),
    });
  }
  return p;
}

export const axisLookVariant = (seed) => axisVariant(createRng(seed));

// --- Elemente ----------------------------------------------------------------------
// Jedes Element liegt mittig auf (0, 0), Breite w, Höhe h, Spitze oben (y < 0). Ergebnis: Liste von Flächen.

const ring = (N, f) => Array.from({ length: N }, (_, i) => f((2 * Math.PI * i) / N));
// Tropfen: x = sin a · sin(a/2) (Spitze bei a = 0 gerade auslaufend), größte Breite für die Normierung
let DROP_X = 0;
for (let a = 0; a < Math.PI * 2; a += 0.001) DROP_X = Math.max(DROP_X, Math.sin(a) * Math.sin(a / 2));
const circle = (cx, cy, r) => ring(32, (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]);

function element(kind, w, h) {
  switch (kind) {
    case 'tropfen':
      return [ring(48, (a) => [((w / 2) * Math.sin(a) * Math.sin(a / 2)) / DROP_X, (-h / 2) * Math.cos(a)])];
    case 'blatt':
      return [ring(48, (a) => [(w / 2) * Math.sin(a) * Math.abs(Math.sin(a)), (-h / 2) * Math.cos(a)])];
    case 'raute':
      return [[[0, -h / 2], [w / 2, 0], [0, h / 2], [-w / 2, 0]]];
    case 'punkt':
      return [circle(0, 0, Math.max(0.4, Math.min(w, h) / 2))];
    case 'punkte': {
      // Dreieck aus drei Punkten: einer oben, zwei darunter
      const r = Math.max(0.4, Math.min(h / 1.9, w / 3.4) / 2);
      const d = 2 * r + Math.max(0.6, r * 0.6);
      return [circle(0, -d * 0.433, r), circle(-d / 2, d * 0.433, r), circle(d / 2, d * 0.433, r)];
    }
    case 'halbmond': {
      // Außenkreis minus nach oben versetzter Innenkreis: Hörner zeigen nach oben
      const R = Math.max(w, h) / 2;
      const k = clamp(Math.min(w, h) * 0.35, MIN_W, 1.4 * R);
      const H = R + k / 2;
      const yc = H / 2 - R;
      const t0 = Math.asin(k / (2 * R));
      const out = [];
      for (let i = 0; i <= 40; i++) {
        const t = lerp(-t0, Math.PI + t0, i / 40);
        out.push([R * Math.cos(t), yc + R * Math.sin(t)]);
      }
      for (let i = 39; i >= 1; i--) {
        const t = lerp(t0, Math.PI - t0, i / 40);
        out.push([R * Math.cos(t), yc - k + R * Math.sin(t)]);
      }
      return [out];
    }
    case 'bogen': {
      // Spitzbogen, unten offen: Außen- und Innenkante derselben Form, unten bündig
      const W = Math.max(w, 2 * MIN_LINE + 0.8);
      const lw = clamp(Math.min(W, h) * 0.14, MIN_LINE, (W - 0.8) / 2);
      const curve = (cw, ch) => (v) => [Math.sign(v) * (1 - (1 - Math.abs(v)) ** 2) * (cw / 2), h / 2 - ch * (1 - Math.abs(v))];
      const outer = curve(W, h);
      const inner = curve(W - 2 * lw, h - 2 * lw);
      const N = 30;
      const pts = [];
      for (let i = -N; i <= N; i++) pts.push(outer(i / N));
      for (let i = N; i >= -N; i--) pts.push(inner(i / N));
      return [pts];
    }
    case 'strich': {
      // waagerechte Linse, spitz auslaufend
      const th = clamp(h * 0.22, MIN_LINE, 3);
      return [ring(48, (a) => [(w / 2) * Math.cos(a), (th / 2) * Math.sin(a) * Math.abs(Math.sin(a))])];
    }
    default:
      return [];
  }
}

const box = (polys) => {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const q of polys) for (const [x, y] of q) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  return [x0, x1, y0, y1];
};
const move = (polys, dx, dy, sy = 1) => polys.map((q) => q.map(([x, y]) => [x + dx, sy * y + dy]));

/** Randpunkte im Abstand von höchstens step. */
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
 * Zeichnet die Achse ab y = top nach unten.
 * @param {object} p Bausteine (axisVariant / cleanAxis)
 * @param {object} o { top, keep }: keep = { taken(x, y, d), inside(x, y) } für die rechte Seite (x ≥ 0) eines Paares;
 *   Elemente, die ihm näher als 0,3 mm kämen, entfallen.
 * @returns {{ polys, groups: { y0, y1 }[], height }}
 */
export function drawAxis(p, { top = 0, keep = null } = {}) {
  const groups = [];
  const items = []; // { polys, up, out } in Endkoordinaten
  let y = top;
  const count = clamp(Math.round(p.groups), 1, MAX_GROUPS);
  for (let i = 1; i <= count; i++) {
    const [e, n, s, r, f, d] = [p['e' + i], Math.max(1, Math.round(p['n' + i])), p['s' + i], p['r' + i], p['f' + i], Math.max(0.6, p['d' + i])];
    const list = [];
    const spike = (up) => ({ kind: 'tropfen', w: clamp(s * r * 0.35, MIN_W, 3), h: Math.max(2 * MIN_W, p['t' + i]), up, spike: true });
    if (p['t' + i] > 0 && p['k' + i] !== 'unten') list.push(spike(true));
    for (let j = 0; j < n; j++) {
      const size = s * lerp(1, f, n === 1 ? 0 : j / (n - 1));
      const up = p['u' + i] === 'oben' || (p['u' + i] === 'wechsel' && j % 2 === 0);
      list.push({ kind: e, w: Math.max(MIN_W, size * r), h: Math.max(MIN_W, size), up });
    }
    if (p['t' + i] > 0 && p['k' + i] !== 'oben') list.push(spike(false));
    const y0 = y;
    for (const it of list) {
      const raw = element(it.kind, it.w, it.h);
      const flip = it.up ? 1 : -1;
      const [, , b0, b1] = box(move(raw, 0, 0, flip));
      items.push({ polys: move(raw, 0, y - b0, flip), up: it.up, spike: !!it.spike, group: i });
      y += b1 - b0 + d;
    }
    y -= d;
    groups.push({ y0, y1: y });
    y += Math.max(0.6, p['g' + i]);
  }
  const height = groups[groups.length - 1].y1 - top;

  // Paar daneben: Elemente, die ihm zu nahe kommen, entfallen (die Achse ist symmetrisch, geprüft wird rechts)
  const blocked = (polys) => keep && polys.some((q) => boundary(q).some(([x, yy]) => keep.taken(Math.abs(x), yy, CLEAR + SLACK) || keep.inside(Math.abs(x), yy)));
  const placed = items.filter((it) => !blocked(it.polys));
  const ink = dotGrid(0.5);
  const polys = [];
  for (const it of placed) for (const q of it.polys) boundary(q).forEach(([x, yy]) => ink.add(x, yy)), polys.push(q);

  // Seitliche Ausläufer an der breitesten Stelle jedes Elements, rechts gezeichnet und links gespiegelt
  const inside = (x, yy) => polys.some((q) => pointInPoly(x, yy, q));
  const tryAdd = (shape) => {
    const pts = shape.flatMap((q) => boundary(q));
    if (pts.some(([x, yy]) => ink.taken(x, yy, CLEAR + SLACK) || inside(x, yy)) || blocked(shape)) return false;
    for (const q of shape) {
      const m = q.map(([x, yy]) => [-x, yy]);
      for (const v of [q, m]) boundary(v).forEach(([x, yy]) => ink.add(x, yy)), polys.push(v);
    }
    return true;
  };
  for (const it of placed) {
    const o = p['o' + it.group];
    if (it.spike || o === 'none') continue;
    const a = Math.max(1, p['a' + it.group]);
    let [hx, hy] = [-Infinity, 0];
    for (const q of it.polys) for (const [x, yy] of q) if (x > hx) [hx, hy] = [x, yy];
    const gap = Math.max(0.6, a * 0.1);
    if (o === 'punkte') {
      const r1 = clamp(a * 0.12, 0.4, 1.5);
      const r2 = Math.max(0.4, r1 * 0.65);
      const x1 = hx + gap + r1;
      if (tryAdd([circle(x1, hy, r1)])) tryAdd([circle(x1 + r1 + Math.max(0.6, r1 * 0.5) + r2, hy, r2)]);
    } else if (o === 'tropfen') {
      const wd = clamp(a * 0.38, MIN_W, 4);
      // Spitze zeigt nach außen: Tropfen um 90° gedreht
      const q = element('tropfen', wd, a)[0].map(([x, yy]) => [-yy, x]);
      tryAdd(move([q], hx + gap + a / 2, hy));
    } else if (o === 'dorn') {
      // schwingt nach außen und zur Spitze des Elements hin
      const root = clamp(a * 0.2, MIN_LINE, 2.5);
      const sy = it.up ? -1 : 1;
      const pts = [];
      for (let k = 0; k <= 20; k++) {
        const ang = (k / 20) * (Math.PI / 3);
        pts.push([hx + gap + root / 2 + (a * Math.sin(ang)) / (Math.PI / 3), hy + (sy * a * (1 - Math.cos(ang))) / (Math.PI / 3)]);
      }
      tryAdd([taperStroke(pts, (u) => root * (1 - u), ['rund', 'spitz'])]);
    }
  }
  return { polys, groups, height };
}
