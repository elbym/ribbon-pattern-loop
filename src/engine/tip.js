// Endstück einer Körperlinie (Reiter „Körper“): Blüte, Lotus, Knospe, Flamme, Locke, Punktrosette, Gabel, Anhänger, Ranke oder Krone
// an einem Ende
// von Strang 1. Das andere Ende läuft weiter spitz aus.
//
// Gezeichnet wird in einem eigenen Koordinatensystem (u, v): Der Strang endet in (0, 0) und kommt von u < 0, u zeigt vom
// Strang weg, v quer dazu. body.js legt es starr an das Strangende (ohne Biegung, Kreise bleiben Kreise).
// Ergebnis: core = Flächen, die den Strang berühren (zählen als Stränge), free = Flächen mit Abstand zu allem
// (Blätter, Punkte). Lücken innerhalb des Endstücks sind ≥ 0,45 mm (0,3 mm + Luft für die Prüfung auf der Kurve).

import { taperStroke, pointInPoly } from './geom.js';
import { gem, rhombus, kite } from './gem.js';

export const TIP_KINDS = { none: 'ohne', bluete: 'Blüte', lotus: 'Lotus', knospe: 'Knospe', flamme: 'Flamme', locke: 'Locke', rosette: 'Punktrosette', gabel: 'Gabel', anhaenger: 'Anhänger', ranke: 'Ranke', krone: 'Krone' };
/** Startwerte; das Endstück hängt nicht an der Nummer (bleibt beim Neu-Würfeln und beim Wechsel des Looks). */
export const TIP_DEFAULT = { kind: 'none', at: 'ende', size: 18, n: 7, dots: 'none', side: 'plus' };

const GAP = 0.45; //  Lücke zwischen zwei Teilen des Endstücks
const MIN_W = 0.7; // schmalstes Blatt
const rad = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const circle = (cx, cy, r, N = 32) => Array.from({ length: N }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / N), cy + r * Math.sin((2 * Math.PI * i) / N)]);

/** Breitenverlauf 0 … 1 eines Blatts: 'drop' spitz innen, rund außen; 'leaf' an beiden Enden spitz. */
const SHAPES = {
  drop: (t) => (t < 0.6 ? Math.pow(Math.sin((Math.PI / 2) * (t / 0.6)), 1.1) : Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2))),
  leaf: (t) => Math.pow(Math.sin(Math.PI * t), 0.8),
};

/** Blatt auf einem Strahl ab Punkt c in Richtung ang (rad), von Radius r0 bis r0 + len, größte Breite w. */
export function petal(c, ang, r0, len, w, kind) {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const f = SHAPES[kind];
  const N = 24;
  const side = (sg) =>
    Array.from({ length: N + 1 }, (_, i) => {
      const t = sg > 0 ? i / N : 1 - i / N;
      const r = r0 + len * t;
      const h = (w / 2) * f(t) * sg;
      return [c[0] + dx * r - dy * h, c[1] + dy * r + dx * h];
    });
  return [...side(1), ...side(-1).slice(1, -1)];
}

/**
 * Größte Blattbreite, bei der zwei Nachbarblätter (Strahlen im Winkel d) überall GAP Abstand halten. Gemessen quer zum
 * Strahl: Abstand der Mittellinien auf Radius r ist r · sin d; jede Kante liegt um die halbe Breite daneben.
 */
function fitWidth(r0, len, d, kind, want) {
  const f = SHAPES[kind];
  let w = want;
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    const room = (r0 + len * t) * Math.sin(Math.min(d, Math.PI / 2)) - GAP;
    if (f(t) > 0.05) w = Math.min(w, room / f(t));
  }
  return w;
}

/** Strahlen über den Bogen [-A, A] (A in Grad); höchstens so viele, dass die Blätter noch MIN_W breit sind. */
export function rays(n, A, r0, len, kind, want) {
  for (let k = Math.round(n); k >= 1; k--) {
    const d = k > 1 ? (2 * A * rad) / (k - 1) : Math.PI;
    const w = fitWidth(r0, len, d, kind, want);
    if (w >= MIN_W || k === 1) return { angles: Array.from({ length: k }, (_, i) => (k > 1 ? -A * rad + i * d : 0)), w: Math.max(MIN_W, w), d };
  }
  return { angles: [], w: 0, d: 0 };
}

/** Randpunkte im Abstand von höchstens 0,15 mm. */
function dense(poly) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  });
  return out;
}
/** Kommen sich zwei Flächen außerhalb von skip näher als d? */
function tooClose(A, B, d, skip) {
  const b = dense(B).filter(([x, y]) => !skip(x, y));
  return dense(A).some(([x, y]) => !skip(x, y) && b.some(([u, v]) => Math.hypot(x - u, y - v) < d));
}

/** Element der Achse (zentriert, Spitze oben) entlang u ab pos legen: oben = zum Strang hin. */
const alongU = (polys, pos, h) => polys.map((q) => q.map(([x, y]) => [pos + y + h / 2, x]));

/** Punkte außen vor den Blättern (eine Reihe auf dem Radius rOut, einer je Strahl). */
const outerDots = (c, angles, rOut, size, d) => {
  const r = clamp(size * 0.035, 0.4, 1);
  if (angles.length > 1 && 2 * (rOut + GAP + r) * Math.sin(d / 2) < 2 * r + GAP) return [];
  return angles.map((a) => circle(c[0] + Math.cos(a) * (rOut + GAP + r), c[1] + Math.sin(a) * (rOut + GAP + r), r, 24));
};

/**
 * @param {object} t Endstück (cleanTip): kind, size (mm), n, dots, side
 * @param {number} sw Breite des Strangs am Übergang
 * @returns {{ core: [u,v][][], free: [u,v][][] }}
 */
export function drawTip(t, sw) {
  const S = Math.max(3, t.size);
  const n = Math.max(1, Math.round(t.n));
  const side = t.side === 'minus' ? -1 : 1;
  const core = [];
  const free = [];
  switch (t.kind) {
    case 'bluete': {
      // Mittelpunkt, darum Tropfenblätter; hinten (zum Strang) bleibt ein Bogen frei
      const rc = Math.max(0.7, S * 0.13, sw * 0.6);
      const c = [rc * 0.6, 0];
      core.push(circle(c[0], c[1], rc, 40));
      const r0 = rc + GAP;
      const len = Math.max(1.2, S / 2 - r0);
      const { angles, w, d } = rays(n, 125, r0, len, 'drop', len * 0.6);
      for (const a of angles) free.push(petal(c, a, r0, len, w, 'drop'));
      if (t.dots === 'aussen') free.push(...outerDots(c, angles, r0 + len, S, d));
      break;
    }
    case 'lotus': {
      // Kelch (Halbmond, Hörner nach außen), daraus ein Fächer spitzer Blätter, das mittlere am längsten
      const R = Math.max(1.2, S * 0.2);
      const th = Math.max(0.8, R * 0.45);
      const c = [R * 0.75, 0];
      const cup = [];
      for (let i = 0; i <= 40; i++) {
        const a = lerp(100, 260, i / 40) * rad;
        cup.push([c[0] + R * Math.cos(a), c[1] + R * Math.sin(a)]);
      }
      for (let i = 40; i >= 0; i--) {
        const a = lerp(100, 260, i / 40) * rad;
        const r = R - th * Math.max(0.25, -Math.cos(a));
        cup.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
      }
      core.push(cup);
      const r0 = Math.max(0.6, R * 0.5);
      const top = Math.max(1.5, S * 0.6 - r0);
      const A = 55;
      // ungerade Zahl, damit ein Blatt in der Mitte steht; Breite nach dem kürzesten Blatt
      let k = Math.max(1, n % 2 ? n : n - 1);
      let w = 0;
      for (; k >= 1; k -= 2) {
        const d = k > 1 ? (2 * A * rad) / (k - 1) : Math.PI;
        w = fitWidth(r0, top * 0.55, d, 'leaf', top * 0.42);
        if (w >= MIN_W || k === 1) break;
      }
      const d = k > 1 ? (2 * A * rad) / (k - 1) : Math.PI;
      const angles = Array.from({ length: k }, (_, i) => (k > 1 ? -A * rad + i * d : 0));
      const lens = angles.map((a) => top * (0.55 + 0.45 * Math.cos((Math.PI / 2) * (Math.abs(a) / (A * rad)))));
      w = Math.max(MIN_W, Math.min(...angles.map((a, i) => fitWidth(r0, lens[i], d, 'leaf', top * 0.42))));
      angles.forEach((a, i) => free.push(petal(c, a, r0, lens[i], w, 'leaf')));
      if (t.dots === 'aussen') free.push(...outerDots(c, angles, r0 + top, S, d));
      break;
    }
    case 'knospe': {
      // Tropfen mit der Spitze nach außen, daneben Kelchblätter, die sich nach außen öffnen; ab 5 Teilen dazu
      // Blätter am Stiel, die schräg zurückzeigen
      const hb = Math.max(3, S * 0.6);
      const wb = Math.max(1.2, S * 0.3, sw + 0.4);
      const bud = Array.from({ length: 48 }, (_, i) => {
        const a = (2 * Math.PI * i) / 48;
        return [hb / 2 + (hb / 2) * Math.cos(a) - 0.3, (wb / 2) * Math.sin(a) * Math.sin(a / 2) * 1.3];
      });
      // Halbe Breite der Knospe an der Stelle u (Umriss nach a aufgelöst)
      const half = (u) => {
        const a = Math.acos(clamp((2 * (u + 0.3)) / hb - 1, -1, 1));
        return (wb / 2) * Math.sin(a) * Math.sin(a / 2) * 1.3;
      };
      core.push(bud);
      const ws = Math.max(MIN_W, S * 0.1);
      for (const sg of [1, -1]) {
        const pts = [];
        for (let i = 0; i <= 24; i++) {
          const q = i / 24;
          const u = lerp(hb * 0.25, hb * 0.85, q);
          pts.push([u, sg * (half(u) + GAP + 0.15 + ws / 2 + q * q * S * 0.14)]);
        }
        free.push(taperStroke(pts, (q) => ws * Math.min(1, 0.4 + 3 * q) * Math.pow(1 - q, 0.7), ['rund', 'spitz']));
      }
      if (n >= 5) {
        const ll = Math.max(1.5, S * 0.28);
        const wl = clamp(ll * 0.36, MIN_W, 3);
        // Ansatz neben dem Stiel, ein Stück hinter dem Übergang
        for (const sg of [1, -1]) free.push(petal([-0.6, sg * (sw / 2 + GAP + 0.1)], sg * 125 * rad, 0, ll, wl, 'leaf'));
      }
      if (t.dots === 'aussen') {
        const r = clamp(S * 0.04, 0.4, 1);
        free.push(circle(hb - 0.3 + GAP + 0.3 + r, 0, r, 24));
      }
      break;
    }
    case 'flamme': {
      // Spitze nach außen, daneben paarweise Flammenstriche, die nach vorn starten und sich nach außen öffnen;
      // weiter vorn kürzer
      const L = Math.max(3, S * 0.75);
      const w0 = Math.max(sw, S * 0.09, 0.8);
      const hw = (u) => (w0 / 2) * Math.pow(Math.max(0, 1 - (u + 0.3) / (L + 0.3)), 0.9);
      core.push(taperStroke([[-0.3, 0], [L, 0]], (q) => w0 * Math.pow(1 - q, 0.9), ['gerade', 'spitz']));
      const k = clamp(Math.round(n / 2), 1, 5);
      for (let j = 0; j < k; j++) {
        const u0 = L * (0.04 + 0.16 * j);
        const lf = Math.max(2, S * 0.5 * (1 - (0.55 * j) / Math.max(1, k)));
        const wf = clamp(lf * 0.14, MIN_W, 2.5);
        for (const sg of [1, -1]) {
          const pts = [];
          let [x, y] = [u0, sg * (hw(u0) + GAP + 0.15 + wf / 2)];
          pts.push([x, y]);
          const N = 24;
          for (let i = 1; i <= N; i++) {
            const a = (25 + 85 * Math.pow((i - 0.5) / N, 1.4)) * rad;
            x += Math.cos(a) * (lf / N);
            y += sg * Math.sin(a) * (lf / N);
            pts.push([x, y]);
          }
          free.push(taperStroke(pts, (q) => wf * Math.min(1, 0.5 + 2.5 * q) * Math.pow(1 - q, 0.8), ['rund', 'spitz']));
        }
      }
      if (t.dots === 'aussen') {
        const r = clamp(S * 0.04, 0.4, 1);
        free.push(circle(L + GAP + 0.3 + r, 0, r, 24));
      }
      break;
    }
    case 'locke': {
      // Der Strang rollt sich ein: knapp 7/8 einer Spirale (keine zweite Windung, die dem Strang nahekäme)
      const R0 = Math.max(2, S * 0.32);
      const F = 1.75 * Math.PI;
      const w0 = clamp(Math.max(sw, S * 0.07), 0.6, R0 * 0.3);
      const R = (f) => R0 * (1 - (0.65 * f) / F);
      const pts = [];
      for (let i = 0; i <= 80; i++) {
        const f = (F * i) / 80;
        pts.push([R(f) * Math.sin(f) - 0.3 * (1 - i / 80), side * (R0 - R(f) * Math.cos(f))]);
      }
      const wEnd = 0.45;
      core.push(taperStroke(pts, (q) => lerp(w0, wEnd, Math.pow(q, 0.8)) * (q > 0.9 ? Math.max(0.15, (1 - q) / 0.1) : 1), ['gerade', 'spitz']));
      if (t.dots === 'aussen') {
        // Punkt in der Mitte der Locke
        const r = Math.min(clamp(S * 0.05, 0.4, 1.4), R(F) - wEnd / 2 - GAP);
        if (r >= 0.4) free.push(circle(0, side * R0, r, 24));
      }
      // Blätter außen an der Locke (n − 3 Stück, falls Platz)
      const leaves = clamp(n - 3, 0, 5);
      for (let j = 0; j < leaves; j++) {
        const f = lerp(0.35, 0.9, leaves > 1 ? j / (leaves - 1) : 0.5) * Math.PI;
        const r = R(f);
        const p = [r * Math.sin(f), side * (R0 - r * Math.cos(f))];
        // nach außen von der Mitte der Locke weg
        const ang = Math.atan2(p[1] - side * R0, p[0]);
        const wr = lerp(w0, wEnd, Math.pow(f / F, 0.8));
        const ll = Math.max(1.5, S * 0.22 * (1 - j * 0.12));
        free.push(petal([0, side * R0], ang, r + wr / 2 + GAP, ll, clamp(ll * 0.38, MIN_W, 3), 'leaf'));
      }
      break;
    }
    case 'rosette': {
      // großer Punkt, darum ein Kranz kleinerer Punkte, außen optional ein zweiter, versetzter Kranz
      const rc = Math.max(0.8, S * 0.15, sw * 0.6);
      const c = [rc * 0.6, 0];
      core.push(circle(c[0], c[1], rc, 40));
      let rd = Math.max(0.4, S * 0.09);
      const A = 130 * rad;
      let k = Math.max(1, n);
      let rho = 0;
      let d = 0;
      for (let tries = 0; tries < 40; tries++) {
        rho = rc + GAP + rd;
        d = k > 1 ? (2 * A) / (k - 1) : Math.PI;
        if (k === 1 || 2 * rho * Math.sin(d / 2) >= 2 * rd + GAP) break;
        if (rd > 0.45) rd *= 0.92;
        else k--;
      }
      const angles = Array.from({ length: k }, (_, i) => (k > 1 ? -A + i * d : 0));
      for (const a of angles) free.push(circle(c[0] + rho * Math.cos(a), c[1] + rho * Math.sin(a), rd, 24));
      if (t.dots === 'aussen' && k > 1) {
        const r2 = Math.max(0.4, rd * 0.55);
        const rho2 = rho + rd + GAP + r2;
        if (2 * rho2 * Math.sin(d / 2) >= 2 * r2 + GAP)
          for (const a of angles.slice(1)) free.push(circle(c[0] + rho2 * Math.cos(a - d / 2), c[1] + rho2 * Math.sin(a - d / 2), r2, 24));
      }
      break;
    }
    case 'gabel': {
      // Die Linie läuft als Stange weiter, davon zweigen paarweise Zinken ab (Geweih); die Wurzeln liegen in der Stange
      const L = Math.max(3, S * 0.8);
      const w0 = Math.max(sw, S * 0.08, 0.8);
      const beam = taperStroke([[-0.3, 0], [L, 0]], (q) => w0 * Math.pow(1 - q, 0.8), ['gerade', 'spitz']);
      core.push(beam);
      const hw = (u) => (w0 / 2) * Math.pow(Math.max(0, 1 - (u + 0.3) / (L + 0.3)), 0.8);
      const k = clamp(Math.round(n / 2), 1, 4);
      const wt = clamp(S * 0.05, 0.6, 2);
      const inBeam = (x, y) => pointInPoly(x, y, beam);
      const tines = [];
      for (let j = 0; j < k; j++) {
        const u0 = L * (k > 1 ? lerp(0.22, 0.7, j / (k - 1)) : 0.45);
        const rw = Math.min(wt * 1.3, 2 * hw(u0) * 0.85 / Math.cos(38 * rad));
        if (rw < 0.6) continue;
        const lt = Math.max(2, S * 0.42 * (1 - (0.35 * j) / k));
        const pair = [1, -1].map((sg) => {
          const pts = [[u0, 0]];
          let [x, y] = [u0, 0];
          const N = 24;
          for (let i = 1; i <= N; i++) {
            const a = (38 - 22 * ((i - 0.5) / N)) * rad; // biegt sich leicht nach vorn
            x += Math.cos(a) * (lt / N);
            y += sg * Math.sin(a) * (lt / N);
            pts.push([x, y]);
          }
          return taperStroke(pts, (q) => rw * Math.pow(1 - q, 0.85), ['gerade', 'spitz']);
        });
        // Zinken einer Seite halten Abstand zueinander (die Wurzeln in der Stange zählen nicht)
        if (tines.some((q) => tooClose(pair[0], q, GAP, inBeam))) continue;
        tines.push(...pair);
      }
      core.push(...tines);
      if (t.dots === 'aussen') {
        const r = clamp(S * 0.04, 0.4, 1);
        free.push(circle(L + GAP + 0.3 + r, 0, r, 24));
      }
      break;
    }
    case 'anhaenger': {
      // Die Linie endet spitz, dahinter hängt eine Kette: Punkte, Tropfen, Raute und zuletzt ein Kristall
      const Ls = Math.max(1.5, S * 0.15);
      core.push(taperStroke([[-0.3, 0], [Ls, 0]], (q) => Math.max(sw, 0.6) * Math.pow(1 - q, 0.9), ['gerade', 'spitz']));
      const seq = ['punkt', 'tropfen', 'punkt', 'raute', 'punkt', 'tropfen', 'punkt'].slice(0, clamp(n - 1, 0, 7));
      seq.push('kristall');
      const sp = GAP + 0.15;
      let pos = Ls + sp;
      for (const e of seq) {
        if (e === 'punkt') {
          const r = clamp(S * 0.035, 0.4, 1.2);
          free.push(circle(pos + r, 0, r, 24));
          pos += 2 * r + sp;
        } else if (e === 'tropfen') {
          const [w, h] = [Math.max(0.9, S * 0.1), Math.max(1.5, S * 0.16)];
          free.push(petal([pos, 0], 0, 0, h, w, 'drop'));
          pos += h + sp;
        } else {
          const [w, h] = e === 'raute' ? [Math.max(1, S * 0.13), Math.max(1.5, S * 0.2)] : [Math.max(1.4, S * 0.3), Math.max(2, S * 0.45)];
          const g = gem((e === 'raute' ? rhombus : kite)(w, h), Math.min(w, h) * 0.08);
          free.push(...alongU(g, pos, h));
          pos += h + sp;
        }
      }
      if (t.dots === 'aussen') {
        const r = clamp(S * 0.035, 0.4, 1.2);
        free.push(circle(pos + r, 0, r, 24));
      }
      break;
    }
    case 'ranke': {
      // Die Linie läuft leicht gewellt weiter und rollt sich am Ende ein; an der Verlängerung wechselständig lange,
      // schmale Blätter, die schräg nach vorn zeigen
      const Lr = Math.max(3, S * 0.6);
      const R0 = Math.max(1.6, S * 0.2);
      const amp = S * 0.035;
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const u = lerp(-0.3, Lr, i / 40);
        pts.push([u, -side * amp * Math.sin((Math.PI * Math.max(0, u)) / Lr)]);
      }
      const [a, b] = [pts[pts.length - 2], pts[pts.length - 1]];
      const hd = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const F = 1.6 * Math.PI;
      const R = (f) => R0 * (1 - (0.6 * f) / F);
      for (let i = 1; i <= 50; i++) {
        const f = (F * i) / 50;
        const [x, y] = [R(f) * Math.sin(f), side * (R0 - R(f) * Math.cos(f))];
        pts.push([b[0] + x * Math.cos(hd) - y * Math.sin(hd), b[1] + x * Math.sin(hd) + y * Math.cos(hd)]);
      }
      const w0 = clamp(Math.max(sw, S * 0.05), 0.6, R0 * 0.35);
      const wAt = (q) => lerp(w0, 0.45, Math.pow(q, 0.9)) * (q > 0.93 ? Math.max(0.15, (1 - q) / 0.07) : 1);
      core.push(taperStroke(pts, wAt, ['gerade', 'spitz']));
      const k = clamp(n, 1, 8);
      for (let j = 0; j < k; j++) {
        const i = Math.round(lerp(6, 36, k > 1 ? j / (k - 1) : 0.5));
        const [p0, p1] = [pts[i - 1], pts[i + 1]];
        const h0 = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
        const sg = (j % 2 ? 1 : -1) * side; // erstes Blatt auf der Seite gegenüber der Locke
        const ll = Math.max(1.5, S * 0.32 * (1 - (0.35 * j) / k));
        const hw = wAt(i / (pts.length - 1)) / 2;
        const ang = h0 + sg * 50 * rad;
        // Ansatz neben der Linie, quer zur Laufrichtung versetzt
        const base = [pts[i][0] - Math.sin(h0) * sg * (hw + GAP + 0.1), pts[i][1] + Math.cos(h0) * sg * (hw + GAP + 0.1)];
        free.push(petal(base, ang, 0, ll, clamp(ll * 0.28, MIN_W, 2.5), 'leaf'));
      }
      if (t.dots === 'aussen') {
        // Punkt in der Mitte der Locke
        const c = [b[0] - Math.sin(hd) * side * R0, b[1] + Math.cos(hd) * side * R0];
        const r = Math.min(clamp(S * 0.04, 0.4, 1.2), R(F) - 0.45 / 2 - GAP);
        if (r >= 0.4) free.push(circle(c[0], c[1], r, 24));
      }
      break;
    }
    case 'krone': {
      // Kurze Spitze, dann eine Raute mit Innenkontur, seitlich Tropfen wie Zacken einer Krone, darüber Punkt, kleiner
      // Tropfen und ein feiner Strahl
      const Ls = Math.max(1.2, S * 0.1);
      core.push(taperStroke([[-0.3, 0], [Ls, 0]], (q) => Math.max(sw, 0.6) * Math.pow(1 - q, 0.9), ['gerade', 'spitz']));
      const sp = GAP + 0.15;
      const [rw, rh] = [Math.max(1.2, S * 0.32), Math.max(1.6, S * 0.42)];
      let pos = Ls + sp;
      free.push(...alongU(gem(rhombus(rw, rh), Math.min(rw, rh) * 0.08), pos, rh));
      const c = [pos + rh / 2, 0];
      // Abstand Mitte → Rand der Raute auf einem Strahl im Winkel phi
      const edge = (phi) => 1 / (Math.abs(Math.cos(phi)) / (rh / 2) + Math.abs(Math.sin(phi)) / (rw / 2));
      const pairs = n >= 7 ? [[55, 1], [100, 0.7]] : n >= 4 ? [[55, 1]] : [];
      for (const [deg, f] of pairs)
        for (const sg of [1, -1]) {
          const phi = sg * deg * rad;
          const ll = Math.max(1.5, S * 0.24 * f);
          free.push(petal(c, phi, edge(phi) + sp, ll, clamp(ll * 0.42, MIN_W, 3), 'drop'));
        }
      pos += rh + sp;
      const r = clamp(S * 0.035, 0.4, 1.2);
      free.push(circle(pos + r, 0, r, 24));
      pos += 2 * r + sp;
      const [dw, dh] = [Math.max(0.9, S * 0.08), Math.max(1.5, S * 0.14)];
      free.push(petal([pos + dh, 0], Math.PI, 0, dh, dw, 'drop')); // Spitze nach außen
      pos += dh + sp + 0.3; // runde Kappe des Strahls
      const lr = Math.max(2, S * 0.35);
      free.push(taperStroke([[pos, 0], [pos + lr, 0]], (q) => 0.6 * (1 - q), ['rund', 'spitz']));
      if (t.dots === 'aussen') free.push(circle(pos + lr + sp + r, 0, r, 24));
      break;
    }
    default:
      break;
  }
  return { core, free };
}
