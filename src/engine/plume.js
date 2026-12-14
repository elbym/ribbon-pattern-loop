// Einzelfeder in drei Looks: fließend (Dotwork), Ornament (Mandala), Locken (breite Strähnen).
//
// Alle Looks nutzen dieselben Bausteine, nur mit anderen Werten (plumeVariant):
//   Basislinie je Seite = Kielkante + Flammenkontur des Auges. Daraus wachsen die Äste.
//   Äste folgen einem Richtungsverlauf (Start -> Ziel -> Kringel an der Spitze) und weichen dem Auge aus.
//   Alles Gezeichnete steht mit Radius im Punktraster `ink`; Neues hält dazu mindestens CLEAR Abstand.
// Schattierung entsteht nur aus schwarzen Punkten und Linien, nie aus Grau oder weißen Flächen.

import { createRng } from './rng.js';
import { n } from './svg.js';
import { cubicPts, join, smoothPath, resample, polyLength, pointInPoly, distToPolyline, dotGrid } from './geom.js';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => t * t * (3 - 2 * t);
/** Lichter Abstand zwischen zwei schwarzen Elementen in mm. */
const CLEAR = 0.3;

export const LOOKS = { natur: 'Fließend', ornament: 'Ornament', locken: 'Locken', klassisch: 'Klassisch' };

/** Würfelt die Bausteine einer Feder im gewählten Look (Daten, keine Maße). */
export function plumeVariant(look, rng) {
  const base = {
    seed: rng.int(1, 999999), ragged: rng.range(0.1, 0.25), sway: rng.range(-0.25, 0.3), bare: rng.range(0.08, 0.13),
    quill: 1, shade: 0.7, spread: 1,
  };
  if (look === 'ornament')
    return {
      ...base, ragged: 0.08, sway: 0, curl: rng.range(0.8, 1.15), tuft: rng.int(3, 4), taper: rng.range(0.5, 0.9),
      tall: rng.range(1.6, 1.85), flame: rng.range(0.6, 0.85), lean: 0, core: 'drop', coreSize: rng.range(0.24, 0.3),
      inner: true, rows: rng.int(1, 2), petals: rng.int(12, 18), petalShape: 'pointed', fill: 'dots', double: true,
      tails: true, tipDots: true, buds: rng.chance(0.7), pendant: rng.pick(['chain', 'drop']), symmetric: true,
    };
  if (look === 'locken')
    return {
      ...base, curl: rng.range(0.7, 1.1), tuft: rng.int(6, 8), taper: rng.range(1, 1.5), tall: rng.range(1.4, 1.6),
      flame: rng.range(0.45, 0.7), lean: rng.range(0.2, 0.6) * (rng.chance(0.5) ? 1 : -1), core: 'iris',
      coreSize: rng.range(0.44, 0.52), inner: false, rows: 0, petals: 24, petalShape: 'round', fill: 'lines', double: false,
      tails: false, tipDots: false, buds: false, pendant: 'none', symmetric: false,
    };
  return {
    ...base, curl: rng.range(0.8, 1.25), tuft: rng.int(4, 6), taper: rng.range(0.9, 1.5), tall: rng.range(1.5, 1.8),
    flame: rng.range(0.6, 0.9), lean: rng.range(-0.35, 0.35), core: 'heart', coreSize: rng.range(0.36, 0.42),
    inner: false, rows: 1, petals: rng.int(24, 30), petalShape: 'round', fill: 'dots', double: false,
    tails: true, tipDots: false, buds: false, pendant: 'none', symmetric: false,
  };
}

/** Punktraster mit Radien: verhindert, dass Linien und Punkte zusammenlaufen. */
function inkGrid(cell) {
  const map = new Map();
  const key = (i, j) => i * 73856 + j;
  let rMax = 0;
  return {
    add(x, y, r, id) {
      rMax = Math.max(rMax, r);
      const k = key(Math.floor(x / cell), Math.floor(y / cell));
      const l = map.get(k);
      if (l) l.push([x, y, r, id]);
      else map.set(k, [[x, y, r, id]]);
    },
    free(x, y, r, ignore) {
      const reach = r + rMax + CLEAR;
      const m = Math.ceil(reach / cell);
      const ci = Math.floor(x / cell);
      const cj = Math.floor(y / cell);
      for (let i = ci - m; i <= ci + m; i++)
        for (let j = cj - m; j <= cj + m; j++)
          for (const [qx, qy, qr, id] of map.get(key(i, j)) || [])
            if (!ignore.includes(id) && Math.hypot(qx - x, qy - y) < r + qr + CLEAR) return false;
      return true;
    },
  };
}

/**
 * @param {object} o  { length, rx, reach, curve, sw, gap, dotwork } alles in mm bzw. rad
 * @param {object} p  Bausteine (plumeVariant)
 * @param {string} look
 * @returns {{ lines: string, fills: string, bbox: number[] }}  lines = Striche mit sw, fills = schwarze Flächen
 */
export function drawPlume({ length, rx, reach, curve, sw, gap, dotwork }, p, look) {
  const rng = createRng(p.seed);
  const lines = [];
  const fills = [];
  const bbox = [Infinity, -Infinity, Infinity, -Infinity];
  const ink = inkGrid(0.6);
  const hw = sw / 2;

  const see = (x, y, r) => {
    bbox[0] = Math.min(bbox[0], x - r); bbox[1] = Math.max(bbox[1], x + r);
    bbox[2] = Math.min(bbox[2], y - r); bbox[3] = Math.max(bbox[3], y + r);
  };
  const mark = (pts, r, id) => {
    const total = polyLength(pts);
    for (const [x, y] of [pts[0], ...(total > 0.25 ? resample(pts, 0.25) : []), pts[pts.length - 1]]) {
      ink.add(x, y, typeof r === 'number' ? r : hw, id);
      see(x, y, hw);
    }
  };
  const stroke = (pts, id, closed = false) => {
    if (pts.length < 2) return;
    lines.push(`<path d="${smoothPath(pts, closed)}"/>`);
    mark(closed ? [...pts, pts[0]] : pts, hw, id);
  };
  const solid = (pts, id, hole) => {
    fills.push(`<path d="${smoothPath(pts, true)}${hole ? smoothPath(hole, true) : ''}" fill-rule="evenodd"/>`);
    mark([...pts, pts[0]], 0.05, id);
  };
  const dot = (x, y, r, id) => {
    fills.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`);
    ink.add(x, y, r, id);
    see(x, y, r);
  };

  // --- Schaft ---------------------------------------------------------------
  const H = 2 * rx * p.tall; // Höhe der Flamme
  const Lq = Math.max(length * 0.3, length - H * 1.12);
  const N = 300;
  const spine = [];
  let px = 0;
  let py = 0;
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const th = curve * (s * s - 0.3) + (Math.abs(curve) * 0.8 + 0.25) * p.sway * Math.sin(TAU * s) * (1 - s * 0.5);
    spine.push([px, py, th]);
    px += (Math.sin(th) * Lq) / N;
    py -= (Math.cos(th) * Lq) / N;
  }
  const at = (s) => spine[clamp(Math.round(s * N), 0, N)];
  const [fx, fy, eth] = spine[N];
  const ca = Math.cos(eth);
  const sa = Math.sin(eth);
  // Auge: u quer, v entlang der Achse ab Fußpunkt; die Spitze kann sich neigen
  const loc = ([u, v]) => {
    const t = clamp((v / H - 0.45) / 0.55, 0, 1.3);
    const uu = u + p.lean * rx * 0.9 * t * t;
    return [fx + uu * ca + v * sa, fy + uu * sa - v * ca];
  };
  const quillR = (s) => Math.max(hw * 1.6, (length * 0.0075 * p.quill + hw) * lerp(1, 0.4, s) * lerp(0.5, 1, smooth(clamp(s * 7))));

  // --- Flammenkontur --------------------------------------------------------
  const half = (k = 1) => {
    const w = rx * k;
    const top = H * (0.5 + k / 2);
    const y0 = H * (1 - k) * 0.35;
    const pinch = lerp(0.75, 0.04, p.flame); // wie schmal die Spitze ausläuft
    return join(
      cubicPts([0, y0], [w * 0.5, y0 + H * 0.1], [w, H * 0.2], [w, H * 0.42], 26),
      cubicPts([w, H * 0.42], [w, H * 0.64], [w * pinch, H * 0.74], [0, top], 30)
    );
  };
  const closedFlame = (k) => {
    const a = half(k);
    return [...a, ...a.slice(1, -1).reverse().map(([u, v]) => [-u, v])].map(loc);
  };
  const flame = closedFlame(1);
  const flameD = (pts) => {
    // Spitze und Fuß bleiben Ecken: zwei offene Kurven
    const k = half(1).length;
    return smoothPath(pts.slice(0, k)) + smoothPath([...pts.slice(k - 1), pts[0]]).replace(/^M[^C]*/, '') + 'Z';
  };
  lines.push(`<path d="${flameD(flame)}"/>`);
  mark([...flame, flame[0]], hw, 'flame');
  // Leichter zweiter Strich macht die Kontur kräftiger
  let innerK = 1;
  if (p.double) {
    innerK = 1 - Math.max(sw + 0.75, rx * 0.085) / rx;
    const f = closedFlame(innerK);
    lines.push(`<path d="${flameD(f)}"/>`);
    mark([...f, f[0]], hw, 'flame2');
  }
  const bound = p.double ? closedFlame(innerK) : flame;

  drawEye();
  drawQuill();
  const tips = [];
  let nextId = 1;
  for (const side of [1, -1]) drawSide(side, createRng(p.symmetric ? p.seed + 5 : p.seed + 5 + side));
  drawTips();
  if (p.pendant !== 'none') drawPendant();

  return { lines: lines.join(''), fills: fills.join(''), bbox };

  // --- Auge -----------------------------------------------------------------
  function drawEye() {
    const vc = H * 0.41;
    const R = rx * (p.double ? 0.74 : 0.8);
    const polar = (a, f) => loc([R * f * Math.sin(a), vc + R * f * Math.cos(a) * (Math.cos(a) > 0 ? 1.14 : 1.02)]);
    const ring = (f, k = 60) => Array.from({ length: k }, (_, i) => polar((TAU * i) / k, f));
    const inside = (pts, poly, c) => pts.every(([x, y]) => pointInPoly(x, y, poly) && distToPolyline(x, y, poly, true) > c);
    const blocks = []; // Flächen, in die keine Punkte dürfen
    const c = p.coreSize;

    // Kern
    let core;
    let hole = null;
    if (p.core === 'heart')
      core = ring(c, 64).map((_, i) => {
        const a = (TAU * i) / 64;
        const d = Math.abs(a - Math.PI);
        const f = c * (1 - 0.62 * Math.exp((-d * d) / 0.16));
        return polar(a, f);
      });
    else if (p.core === 'iris') core = ring(c * 0.62, 40);
    else
      core = Array.from({ length: 60 }, (_, i) => {
        const a = (TAU * i) / 60;
        const up = Math.max(0, Math.cos(a));
        return polar(a, c * 0.72 * (1 + 0.55 * Math.pow(up, 7)));
      });
    const hr = R * c * 0.17;
    if (hr > 0.35) {
      const [hx, hy] = p.core === 'drop' ? polar(0, c * 0.1) : polar(0.5, c * (p.core === 'iris' ? 0.28 : 0.5));
      const k = p.core === 'drop' ? 1.7 : 1;
      hole = Array.from({ length: 20 }, (_, i) => {
        const a = (TAU * i) / 20;
        const q = p.core === 'drop' ? 1 + 0.5 * Math.pow(Math.max(0, Math.cos(a)), 5) : 1;
        const u = hr * Math.sin(a) * (p.core === 'drop' ? 0.75 : 1);
        const v = hr * Math.cos(a) * k * q * 0.8;
        return [hx + u * ca + v * sa, hy + u * sa - v * ca];
      });
    }
    solid(core, 'core', hole);
    blocks.push(core);

    // Ringe und Blütenblätter von innen nach außen
    let f = c + (p.core === 'drop' ? 0.1 : 0.04);
    const unit = (sw + CLEAR) / R;
    const contour = (g) => {
      const pts = ring(g);
      if (inside(pts, bound, CLEAR + hw)) stroke(pts, 'ring' + g, true);
      return g;
    };
    const petals = (count, f0, f1, row, shape) => {
      count = Math.min(count, Math.floor((TAU * R * f0) / (sw + CLEAR * 3)));
      const dr = (f1 - f0) * R;
      if (count < 5 || dr < 2.5 * (sw + CLEAR)) return;
      const made = [];
      for (let i = 0; i < count; i++) {
        const a = (TAU * (i + (row % 2) * 0.5)) / count;
        const wide = (TAU / count) * 0.5;
        const right = [];
        for (let j = 0; j <= 12; j++) {
          const t = j / 12;
          const w = shape === 'round' ? Math.sqrt(Math.max(0, 1 - Math.pow(t, 3.2))) * lerp(0.62, 0.84, t) : t < 0.35 ? lerp(0.7, 0.96, smooth(t / 0.35)) : 0.96 * Math.pow(1 - (t - 0.35) / 0.65, 0.8);
          const g = lerp(f0, f1, t);
          // Nachbarblätter halten Abstand
          right.push([a + Math.min(wide * w, Math.max(0, wide - (sw + CLEAR) / 2 / (R * g))), g]);
        }
        const left = right.map(([b, g]) => [2 * a - b, g]).reverse();
        const pts = [...right, ...left.slice(1)].map(([b, g]) => polar(b, g));
        if (!inside(pts, bound, CLEAR + hw)) continue;
        made.push({ pts, a });
      }
      for (const { pts, a } of made) {
        // Was hinter der vorderen Reihe liegt, wird weggelassen
        let run = [];
        const flush = () => {
          if (run.length > 2) stroke(run, 'petal' + row);
          run = [];
        };
        for (const q of pts) (ink.free(q[0], q[1], hw, 'petal' + row) && !blocks.some((b) => pointInPoly(q[0], q[1], b)) ? run.push(q) : flush());
        flush();
        const pitch = ((TAU * R) / count) * (f0 + f1) * 0.5;
        if (pitch > 4 * (sw + CLEAR)) {
          const vein = [0.2, 0.45, 0.68].map((t) => polar(a, lerp(f0, f1, t)));
          if (vein.every((q) => ink.free(q[0], q[1], hw, '-') && !blocks.some((b) => pointInPoly(q[0], q[1], b)))) stroke(vein, 'vein');
        }
      }
      for (const { pts } of made) blocks.push(pts);
    };

    let ringIn = f;
    if (p.core === 'iris') {
      contour(c);
      ringIn = contour(c + 0.16);
    } else {
      if (p.core === 'drop') {
        const r = Math.max(hw * 1.2, 0.18);
        const pts = ring(c + 0.045);
        for (const [x, y] of resample([...pts, pts[0]], 2 * r + CLEAR * 1.3)) if (ink.free(x, y, r, 'chain')) dot(x, y, r, 'chain');
        contour(c + 0.045 + unit * 1.3);
        f = c + 0.06 + unit * 1.6;
      }
      if (p.inner) {
        const count = Math.round(p.petals * 0.75);
        petals(count, f, f + 0.2, 0, p.petalShape);
        petals(count, f + 0.04, f + 0.26, 1, p.petalShape);
        f += 0.29;
      } else f += 0.16;
      ringIn = contour(f);
      if (p.double) ringIn = contour(f + unit * 1.25);
    }
    const ringPoly = ring(ringIn);
    f = ringIn + unit * 0.4;
    const depth = p.rows ? clamp((1.1 - f) / p.rows, 0.14, 0.32) : 0;
    for (let r = 0; r < p.rows; r++) {
      petals(p.petals, f + (r ? -depth * 0.35 : 0), f + depth, r + 2, p.petalShape);
      f += depth * (r ? 0.8 : 1);
    }

    // Ornament: kleine Flamme über dem Mandala
    if (p.double) {
      const gem = (k) =>
        Array.from({ length: 28 }, (_, i) => {
          const a = (TAU * i) / 28;
          const up = Math.max(0, Math.cos(a));
          return loc([rx * 0.1 * k * Math.sin(a) * (1 - 0.45 * up), H * 0.79 + H * 0.05 * k * (Math.cos(a) + 0.5 * Math.pow(up, 5))]);
        });
      const hull = gem(1);
      if (inside(hull, bound, CLEAR + hw) && hull.every((q) => ink.free(q[0], q[1], hw, '-'))) {
        stroke(hull, 'gem', true);
        if (rx * 0.05 > hw + CLEAR) solid(gem(0.42), 'gem');
        blocks.push(hull);
      }
    }

    // Mittelader vom Fuß bis an das Auge
    const vein = [];
    for (let v = H * 0.03; v < vc; v += 0.4) {
      const q = loc([0, v]);
      if (!ink.free(q[0], q[1], hw, '-')) {
        if (vein.length) break;
        continue;
      }
      vein.push(q);
    }
    if (vein.length > 4) stroke(vein.filter((_, i) => i % 4 === 0 || i === vein.length - 1), 'midrib');

    if (p.fill === 'lines') {
      // Feine Linien vom Ring zur Flammenkontur, oben lang, unten als Trichter
      const M = Math.floor((TAU * R * ringIn) / ((sw + CLEAR) * 1.25));
      const order = [0, 2, 1, 3].flatMap((k) => Array.from({ length: M }, (_, i) => i).filter((i) => i % 4 === k));
      for (const i of order) {
        const a = (TAU * (i + 0.5)) / M;
        const s = Math.sin(a);
        const run = [];
        const q0 = [R * ringIn * s, vc + R * ringIn * Math.cos(a) * (Math.cos(a) > 0 ? 1.14 : 1.02)];
        const up = Math.cos(a) > -0.2;
        const goal = up ? [R * 0.2 * s, H * 0.98] : [0, H * 0.02];
        const ctl = up ? [s * R * lerp(0.75, 1.15, Math.abs(s)), lerp(q0[1], goal[1], 0.45)] : [q0[0] * 0.45, lerp(q0[1], goal[1], 0.5)];
        const len = (i % 2 ? 0.55 : 0.8) + 0.15 * rng.next();
        for (let t = 0.02; t < len; t += 0.015) {
          const u = 1 - t;
          const q = loc([u * u * q0[0] + 2 * u * t * ctl[0] + t * t * goal[0], u * u * q0[1] + 2 * u * t * ctl[1] + t * t * goal[1]]);
          if (!pointInPoly(q[0], q[1], bound) || !ink.free(q[0], q[1], hw, '-')) {
            if (run.length) break;
            continue;
          }
          run.push(q);
        }
        if (run.length > 6) stroke(run.filter((_, j) => j % 5 === 0 || j === run.length - 1), 'hatch' + i);
      }
    }

    if (dotwork && p.shade > 0) {
      const coreEdge = [...core, core[0]];
      // Im Ring: dunkel am Kern, nach außen heller. Beim Ornament umgekehrt, damit die Blüte hell bleibt.
      shade(ringPoly, (x, y) => {
        if (p.inner) return 1 - distToPolyline(x, y, ringPoly, true) / (R * 0.34);
        return 1 - distToPolyline(x, y, coreEdge) / (R * 0.3);
      }, blocks);
      // Zwischen Ring und Flamme: dunkel an der Kontur und rund um die Blüte
      if (p.fill === 'dots') {
        const outR = R * (f + 0.02);
        const C = loc([0, vc]);
        const rim = [...bound.filter((_, i) => i % 4 === 0), bound[0]];
        shade(bound, (x, y) => {
          const dx = x - C[0];
          const dy = y - C[1];
          const edge = 1 - distToPolyline(x, y, rim) / (rx * 0.5);
          const v = dx * sa - dy * ca;
          const bloom = 1 - Math.abs(Math.hypot(dx, dy * 0.92) - outR) / (R * 0.24);
          return Math.max(edge * (v > 0 ? 1 : 0.75), bloom);
        }, [...blocks, ringPoly]);
      }
    }
  }

  /** Punktschattierung: tone(x, y) 0…1 steuert den Abstand der Punkte, alle sind gleich fein. */
  function shade(poly, tone, polys) {
    // Hüllrechtecke sparen die teure Punkt-in-Polygon-Prüfung
    const boxes = polys.map((b) => [b, Math.min(...b.map((q) => q[0])), Math.max(...b.map((q) => q[0])), Math.min(...b.map((q) => q[1])), Math.max(...b.map((q) => q[1]))]);
    const xs = poly.map((q) => q[0]);
    const ys = poly.map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const r = Math.max(hw, 0.15);
    const near = 2 * r + CLEAR;
    const grid = dotGrid(near);
    const tries = Math.min(25000, (((x1 - x0) * (y1 - y0)) / (near * near)) * 14);
    for (let i = 0; i < tries; i++) {
      const x = lerp(x0, x1, rng.next());
      const y = lerp(y0, y1, rng.next());
      if (grid.taken(x, y, near) || !ink.free(x, y, r, '-') || !pointInPoly(x, y, poly)) continue;
      if (boxes.some(([b, l, rt, t, d]) => x > l && x < rt && y > t && y < d && pointInPoly(x, y, b))) continue;
      const t = clamp(clamp(tone(x, y)) * p.shade * 1.4);
      if (t < 0.15 || grid.taken(x, y, near * (1 + 3.5 * Math.pow(1 - t, 1.3)))) continue;
      grid.add(x, y);
      dot(x, y, r, 'dots');
    }
  }

  // --- Kiel: zwei Kanten, innen Punkte; dünne Kiele werden schwarz ------------
  function drawQuill() {
    const L = [];
    const Rr = [];
    for (let i = 0; i <= 60; i++) {
      const s = i / 60;
      const [x, y, th] = at(s);
      const r = quillR(s);
      L.push([x - Math.cos(th) * r, y - Math.sin(th) * r]);
      Rr.push([x + Math.cos(th) * r, y + Math.sin(th) * r]);
    }
    const open = quillR(0.5) * 2 - sw > 0.5;
    const d = `${smoothPath(L)}L${smoothPath(Rr.slice().reverse()).slice(1)}Z`;
    // Offen zum Auge hin, unten abgerundet
    const [bx, by, bth] = spine[0];
    const end = [bx - Math.sin(bth) * quillR(0) * 1.1, by + Math.cos(bth) * quillR(0) * 1.1];
    if (open) lines.push(`<path d="${smoothPath([...L.slice().reverse(), end, ...Rr])}"/>`);
    else fills.push(`<path d="${d}"/>`);
    mark(L, hw, 'quill');
    mark(Rr, hw, 'quill');
    if (open && dotwork && p.shade > 0)
      for (let s = 0.02; s < 0.9; s += (0.75 + 1.6 * s) / Lq) {
        const [x, y, th] = at(s);
        const r = Math.max(hw, 0.15);
        const room = quillR(s) - hw - r - CLEAR * 0.8;
        if (room < 0) continue;
        const o = (rng.next() * 2 - 1) * room;
        dot(x + Math.cos(th) * o, y + Math.sin(th) * o, r, 'quill');
      }
  }

  // --- Äste einer Seite -------------------------------------------------------
  function drawSide(side, rnd) {
    // Basislinie: Punkte mit Richtung `dir` (Tangente) und Lage z: 0…1 am Kiel, 1…2 am Auge
    const base = [];
    for (let i = Math.round(p.bare * N); i <= N; i++) {
      const s = i / N;
      const [x, y, th] = spine[i];
      const r = quillR(s);
      base.push([x + side * Math.cos(th) * r, y + side * Math.sin(th) * r, th, (s - p.bare) / (1 - p.bare)]);
    }
    const edge = half(1).map(([u, v]) => loc([side * u, v]));
    const el = polyLength(edge);
    let acc = 0;
    for (let i = 1; i < edge.length; i++) {
      const [ax, ay] = edge[i - 1];
      const [bx, by] = edge[i];
      const d = Math.hypot(bx - ax, by - ay);
      const k = Math.max(1, Math.ceil(d / 0.2));
      const dir = Math.atan2(bx - ax, ay - by);
      for (let j = 1; j <= k; j++) base.push([lerp(ax, bx, j / k), lerp(ay, by, j / k), dir, 1 + (acc + (d * j) / k) / el]);
      acc += d;
    }

    const lockLook = look === 'locken';
    const lengthAt = (z) => {
      const q = z <= 1 ? lerp(0.42, 1, smooth(clamp(z * 1.5))) : lerp(1, lockLook ? 0.75 : 0.62, smooth(clamp((z - 1) * 1.1)));
      return reach * q;
    };
    /** Ast-Verlauf als Punktliste; weicht dem Auge aus. */
    const grow = (root, len, extra = 0) => {
      const [x0, y0, dir, z] = root;
      const axis = z <= 1 ? dir : eth;
      const nearEye = smooth(clamp((z - 0.55) / 0.45));
      const launch = z <= 1 ? lerp(lockLook ? 34 : 24, 50, nearEye) * RAD * p.spread : (lockLook ? 20 : 15) * RAD * p.spread;
      const start = z <= 1 ? dir + side * launch : dir + side * launch;
      // Zielrichtung zur Achse: unten weit abstehend, am Auge steil nach oben
      const aim = z <= 1 ? lerp(lockLook ? 72 : 78, 48, z) : lerp(40, lockLook ? 4 : 0, clamp((z - 1) * 1.7));
      const goal = axis + side * aim * RAD * (z <= 1 ? p.spread : 1);
      // Kringel: unten hängen die Spitzen, oben schwingen sie nach außen; Locken biegen sich nach oben
      const curl = side * p.curl * RAD * (lockLook ? (z > 1 ? 22 : -46) : z <= 1 ? lerp(85, 30, z) : 34);
      const ds = 0.25;
      const steps = Math.max(8, Math.round(len / ds));
      const pts = [[x0, y0]];
      let x = x0;
      let y = y0;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        let h = lerp(start, goal, smooth(clamp(t * 1.25))) + curl * Math.pow(t, 3) + extra * t;
        for (let k = 0; k < 18; k++) {
          const ax = x + Math.sin(h) * 0.9;
          const ay = y - Math.cos(h) * 0.9;
          if (!pointInPoly(ax, ay, flame)) break;
          h += side * 5 * RAD;
        }
        x += Math.sin(h) * ds;
        y -= Math.cos(h) * ds;
        pts.push([x, y]);
      }
      return pts;
    };
    /** Zeichnet den freien Teil eines Verlaufs; fat = Anschwellen des Strichs an der Wurzel. */
    const place = (pts, { fat = 0, grace = 0, minLen = 2.5, ignore = [], tail = false, tip = false, skip = false, trim = false } = {}) => {
      const id = 'b' + nextId++;
      const width = (t) => hw * (1 + fat * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0.02, 1), 0.45)), 1.2));
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = pts[i];
        if (i * 0.25 >= grace && !ink.free(x, y, width(i / pts.length), [...ignore, 'quill', 'flame'])) {
          if (skip && !out.length) continue;
          break;
        }
        if (trim && pointInPoly(x, y, flame)) {
          if (out.length) break;
          continue;
        }
        out.push(pts[i]);
      }
      if (out.length * 0.25 < minLen) return null;
      const full = out.length > pts.length * 0.85;
      let body = out;
      if (tail && out.length > 40) {
        // Spitze löst sich in Punkte auf
        const r = Math.max(hw, 0.16);
        const cut = Math.round((4 * (2 * r + 0.45)) / 0.25);
        body = out.slice(0, -cut);
        for (let k = 1; k <= 3; k++) {
          const q = out[Math.min(out.length - 1, body.length - 1 + Math.round((k * (2 * r + 0.4 + k * 0.06)) / 0.25))];
          if (ink.free(q[0], q[1], r, id)) dot(q[0], q[1], r, id);
        }
      }
      const thin = body.filter((_, i) => i % 6 === 0 && i < body.length - 3);
      thin.push(body[body.length - 1]);
      if (fat > 0.05 && thin.length > 3) {
        const a = [];
        const b = [];
        thin.forEach(([x, y], i) => {
          const [ux, uy] = thin[Math.max(0, i - 1)];
          const [vx, vy] = thin[Math.min(thin.length - 1, i + 1)];
          const l = Math.hypot(vx - ux, vy - uy) || 1;
          const w = i === thin.length - 1 ? hw * 0.5 : width((i * 6) / body.length);
          a.push([x - ((vy - uy) / l) * w, y + ((vx - ux) / l) * w]);
          b.push([x + ((vy - uy) / l) * w, y - ((vx - ux) / l) * w]);
        });
        fills.push(`<path d="${smoothPath(a)}L${smoothPath(b.reverse()).slice(1)}Z"/>`);
      } else lines.push(`<path d="${smoothPath(thin)}"/>`);
      body.forEach(([x, y], i) => {
        ink.add(x, y, width(i / body.length), id);
        see(x, y, hw);
      });
      if (tip && full) tips.push({ pts: out, id, side });
      return { id, pts: out };
    };

    // Wurzeln nach Bogenlänge; flacher Abgangswinkel braucht mehr Abstand auf der Basislinie
    const roots = [];
    let left = 0;
    for (let i = 1; i < base.length; i++) {
      const a = base[i - 1];
      const b = base[i];
      left -= Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (left > 0) continue;
      const z = b[3];
      if (z > 1.93) break;
      roots.push(b);
      const ang = z <= 1 ? lerp(24, 50, smooth(clamp((z - 0.55) / 0.45))) : 15;
      left = gap / Math.sin(ang * RAD);
    }
    const jitter = () => 1 - p.ragged * rnd.next();
    const tuft = Math.max(1, p.tuft);

    if (lockLook) {
      // Breite Strähnen: Unterkante, Oberkante zur gemeinsamen Spitze, innen Schraffur
      const marks = [];
      for (let i = 0; i < roots.length; i += Math.max(2, Math.round(tuft * (roots[i][3] > 1 ? 0.45 : 1)))) marks.push(roots[i]);
      if (marks.length < 2) return;
      const low = marks.map((r) => grow(r, lengthAt(r[3]) * jitter()));
      const drawn = low.slice(0, -1).map((pts) => place(pts, { fat: p.taper, grace: 1.2, minLen: pts.length * 0.25 * 0.6 }));
      drawn.forEach((lock, i) => {
        if (!lock) return;
        const a = lock.pts; // endet dort, wo die Unterkante wirklich aufhört
        const b = low[i + 1];
        const K = 70;
        const pick = (l, t) => l[Math.min(l.length - 1, Math.round(t * (l.length - 1)))];
        const blend = (f) =>
          Array.from({ length: K + 1 }, (_, j) => {
            const t = j / K;
            const A = pick(a, t);
            const B = pick(b, t * 0.94);
            const w = f * (1 - Math.pow(t, 1.7));
            return [lerp(A[0], B[0], w), lerp(A[1], B[1], w)];
          });
        const even = (pts) => [pts[0], ...resample(pts, 0.25), pts[pts.length - 1]];
        // Oberkante von der Spitze zur Wurzel, bis sie auf die nächste Strähne trifft
        place(even(blend(0.86)).reverse(), { ignore: [lock.id], minLen: 3, trim: true });
        const M = Math.max(3, Math.round(tuft * 1.1));
        const order = Array.from({ length: M }, (_, k) => k).sort((x, y) => (x % 2) - (y % 2));
        for (const k of order) {
          const f = ((k + 0.7) / (M + 0.4)) * 0.86;
          const pts = even(blend(f));
          const end = (k % 2 ? 0.45 : 0.85) - 0.25 * rnd.next() * (0.4 + p.ragged);
          place(pts.slice(0, Math.round(pts.length * end)), { fat: p.taper * 0.6, skip: true, minLen: reach * 0.14, trim: true });
        }
      });
      return;
    }

    // Strähnen: erst die Leitäste in voller Länge, dann die Begleiter, die auf sie zulaufen
    for (let k = 0; k < tuft; k++)
      roots.forEach((r, i) => {
        if (i % tuft !== k) return;
        const lead = k === 0;
        const len = lengthAt(r[3]) * jitter() * (lead ? 1 : lerp(0.92, 0.55, k / tuft));
        const extra = lead ? 0 : side * (k / tuft) * 22 * RAD * (r[3] > 1 ? 0.7 : 1);
        place(grow(r, len, extra), {
          fat: p.taper * (lead ? 1 : 0.55), grace: r[3] > 1 ? 1.6 : 1.1, minLen: Math.abs(r[3] - 1) < 0.15 ? reach * 0.2 : 2.5, tail: p.tails && lead, tip: lead,
        });
      });
  }

  // --- Zier an den Astspitzen ---------------------------------------------------
  function drawTips() {
    const r = Math.max(sw * 1.3, 0.4);
    const count = { 1: 0, '-1': 0 };
    for (const t of tips) {
      const [x, y] = t.pts[t.pts.length - 1];
      const [a, b] = t.pts[t.pts.length - 5];
      const l = Math.hypot(x - a, y - b) || 1;
      const d = [(x - a) / l, (y - b) / l];
      const k = count[t.side]++;
      if (p.buds && k % 5 === 2) {
        // Knospe: spitzes Blatt mit Kern, in Wuchsrichtung
        const s = Math.max(2.6, rx * 0.22);
        const leaf = (c, w0, w1) =>
          [0, 0.2, 0.45, 0.7, 1, 0.7, 0.45, 0.2].map((q, i) => {
            const w = Math.sin(Math.PI * Math.pow(q, 0.8)) * w1 * (i > 4 ? -1 : 1);
            const v = CLEAR * 2 + w0 + q * c;
            return [x + d[0] * v - d[1] * w, y + d[1] * v + d[0] * w];
          });
        const hull = leaf(s, 0, s * 0.24);
        if (hull.every((q) => ink.free(q[0], q[1], hw, t.id))) {
          stroke(hull, t.id, true);
          if (s * 0.1 > 0.2) solid(leaf(s * 0.5, s * 0.22, s * 0.1), t.id);
          continue;
        }
      }
      if (!p.tipDots) continue;
      const q = [x + d[0] * (r + CLEAR * 1.4), y + d[1] * (r + CLEAR * 1.4)];
      if (ink.free(q[0], q[1], r, '-')) dot(q[0], q[1], r, 'tip');
    }
  }

  // --- Anhänger am Kielende -------------------------------------------------------
  function drawPendant() {
    const [x, y, th] = spine[0];
    const down = (v, u = 0) => [x - Math.sin(th) * v + Math.cos(th) * u, y + Math.cos(th) * v + Math.sin(th) * u];
    const s = length / 150;
    let v = 1.1;
    const bead = (r, open) => {
      const [a, b] = down(v + r);
      if (open && r - hw > 0.35) {
        lines.push(`<circle cx="${n(a)}" cy="${n(b)}" r="${n(r)}"/>`);
        see(a, b, r + hw);
      } else dot(a, b, r, 'pend');
      v += 2 * r + CLEAR + sw + 0.15;
    };
    if (p.pendant === 'drop') {
      bead(Math.max(0.35, 0.5 * s));
      const h = 7 * s;
      const pts = Array.from({ length: 24 }, (_, i) => {
        const t = i / 24;
        const a = TAU * t;
        return down(v + h * (0.62 - 0.38 * Math.cos(a) - 0.24 * Math.pow(Math.max(0, Math.cos(a)), 4)), h * 0.24 * Math.sin(a));
      });
      stroke(pts, 'pend', true);
      const c = pts.map(([a, b]) => {
        const m = down(v + h * 0.7);
        return [lerp(m[0], a, 0.42), lerp(m[1], b, 0.42)];
      });
      if (h * 0.24 * 0.58 > hw + CLEAR) solid(c, 'pend');
      v += h + CLEAR + sw;
      bead(Math.max(0.3, 0.4 * s));
    } else {
      bead(Math.max(0.35, 0.5 * s));
      bead(Math.max(0.6, 1.1 * s), true);
      bead(Math.max(0.35, 0.6 * s));
      bead(Math.max(0.3, 0.4 * s));
      bead(Math.max(0.25, 0.28 * s));
    }
  }
}
