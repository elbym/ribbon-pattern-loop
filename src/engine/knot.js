// Keltische Knoten (Flechtband) auf einem diagonalen Raster.
//
// Raster: Knotenpunkte (a, b) mit a + b gerade, a = Spalte, b = 0 … 2n (Zeile).
//   - b = 0 und b = 2n: Randpunkte, dort prallt der Strang ab (Bogen).
//   - innen: Kreuzung zweier Diagonalen, außer an Bruchstellen:
//       'h' = waagerechte Wand (Stränge biegen oben/unten um)
//       'v' = senkrechte Wand  (Stränge biegen links/rechts um)
//   - Über/Unter: an Kreuzung (a, b) liegt der "/"-Strang oben, wenn a gerade ist.
//     Diese Regel ergibt automatisch ein sauberes Wechselspiel, auch mit Bruchstellen.
// Eine Kachel = eine Periode von P Spalten (P gerade) → nahtlos wiederholbar.
// Gezeichnet wird pro Knotenpunkt: Kurvenstücke von Kantenmitte zu Kantenmitte.
// Die Punkte der Spalte a = 0 gehen in `edge`, damit sie auch am Bandende gezeichnet werden.

import { n, path } from './svg.js';
import { cubicPts, smoothPath } from './geom.js';

const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mul = (p, k) => [p[0] * k, p[1] * k];
const len = (p) => Math.hypot(p[0], p[1]) || 1e-9;
const unit = (p) => mul(p, 1 / len(p));
const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
const perp = (p) => [-p[1], p[0]];

/** Parallele zu einer Polylinie im Abstand o (Gehrung an Ecken). */
function offsetPolyline(pts, o) {
  if (!o) return pts;
  const N = pts.length;
  return pts.map((p, i) => {
    const n1 = i > 0 ? perp(unit(sub(p, pts[i - 1]))) : null;
    const n2 = i < N - 1 ? perp(unit(sub(pts[i + 1], p))) : null;
    let nn = n1 && n2 ? unit(add(n1, n2)) : n1 || n2;
    const k = n1 && n2 ? 1 / Math.max(dot(nn, n1), 0.35) : 1;
    return add(p, mul(nn, o * k));
  });
}

const polyPath = (pts) => 'M' + pts.map((p) => `${n(p[0])} ${n(p[1])}`).join('L');

export const KNOT = {
  label: 'Knoten',
  aspect: { main: [1, 1], small: [1, 1] }, // wird durch aspectFor ersetzt
  fillerM: [1, 2],
  /** Höhe/Breite der Kachel ergibt sich aus Raster (45°-Diagonalen). */
  aspectFor: (p) => (2 * p.n) / p.P,

  variant(rng, c, role) {
    const small = role === 'filler' || role === 'fringe';
    const nn = small ? 1 : +rng.weighted({ 1: 1, 2: 3, 3: c > 0.5 ? 2 : 0.6 });
    const P = nn === 1 ? rng.pick([2, 4, 4, 6]) : rng.pick([4, 4, 6, 8]);
    const p = {
      n: nn,
      P,
      style: rng.pick(['ribbon', 'ribbon', 'ribbon2', 'line']),
      breaks: {},
    };
    // Bruchstellen symmetrisch würfeln (links/rechts und oben/unten gespiegelt)
    const pb = nn === 1 ? (rng.chance(0.4) ? 0.5 : 0) : 0.12 + 0.3 * c;
    for (let b = 1; b <= nn; b++) {
      for (let a = 0; a <= P / 2; a++) {
        if ((a + b) % 2) continue;
        if (!rng.chance(pb)) continue;
        const type = nn === 1 ? 'v' : b === nn ? rng.pick(['h', 'h', 'v']) : rng.pick(['h', 'v', 'v']);
        for (const aa of [a, (P - a) % P]) for (const bb of [b, 2 * nn - b]) p.breaks[`${aa},${bb}`] = type;
      }
    }
    // Alle Kreuzungen gebrochen = nur lose Ringe, kein Knoten -> verwerfen
    let total = 0;
    for (let b = 1; b < 2 * nn; b++) for (let a = 0; a < P; a++) if ((a + b) % 2 === 0) total++;
    if (Object.keys(p.breaks).length >= total) p.breaks = {};
    return p;
  },

  draw(w, h, p, ctx) {
    const ux = w / p.P;
    const uy = h / (2 * p.n);
    const X = (a) => a * ux;
    const Y = (b) => b * uy;
    const u = Math.min(ux, uy);
    // Zu kleine Bänder würden zu schwarzen Flächen zulaufen -> dann als einfache Linie zeichnen.
    // Bedingung: Innenraum des Bandes (zwischen den Konturen) mind. 0,8 mm bzw. 2 Strichstärken.
    let style = p.style;
    const rwRibbon = u * 0.18;
    if (style !== 'line' && 2 * rwRibbon - ctx.sw < Math.max(0.8, 2 * ctx.sw)) style = 'line';
    if (style === 'ribbon2' && 2 * rwRibbon - ctx.sw < Math.max(1.6, 4 * ctx.sw)) style = 'ribbon';
    const strandW = style === 'line' ? Math.min(Math.max(ctx.sw * 1.8, u * 0.12), u * 0.3) : 0;
    const rw = style === 'line' ? strandW / 2 : rwRibbon; // halbe Bandbreite
    const gap = Math.max(ctx.sw * 1.2, u * 0.07);
    const offs = style === 'line' ? [0] : style === 'ribbon2' ? [-rw, 0, rw] : [-rw, rw];

    const draw = (pts, o) => {
      const d = o === 0 && style === 'ribbon2' ? ctx.thin : (s) => s;
      return d(path(pts.length > 3 ? smoothPath(pts) : polyPath(pts)));
    };

    // Kurve (Abprall / Bruchstelle) von Kantenmitte A über Knoten N nach Kantenmitte B.
    // Innen (Bruchstelle) bleibt die Kurve weiter vom Knoten weg, damit sich die beiden
    // Bögen links/rechts bzw. oben/unten der Wand nicht berühren.
    // Kubische Kurve mit Kontrollpunkten auf den Diagonalen -> tangential an die geraden Stücke.
    const bend = (A, N, B, inner) => {
      const k = inner ? 0.55 : 0.62;
      const pts = cubicPts(A, add(A, mul(sub(N, A), k)), add(B, mul(sub(N, B), k)), B, 16);
      return offs.map((o) => draw(offsetPolyline(pts, o), o)).join('');
    };

    // Gerade durch eine Kreuzung; unten liegende Stränge bekommen eine Lücke
    const straight = (A, B, N, under, overDir) => {
      const dir = unit(sub(B, A));
      const nrm = perp(dir);
      const L = len(sub(B, A));
      return offs
        .map((o) => {
          const A2 = add(A, mul(nrm, o));
          const B2 = add(B, mul(nrm, o));
          if (!under) return draw([A2, B2], o);
          const nOver = perp(unit(overDir));
          const k = dot(dir, nOver);
          const c0 = dot(sub(A2, N), nOver);
          const R = rw + gap;
          const s1 = (-R - c0) / k;
          const s2 = (R - c0) / k;
          const lo = Math.max(0, Math.min(s1, s2));
          const hi = Math.min(L, Math.max(s1, s2));
          let s = '';
          if (lo > 1e-6) s += draw([A2, add(A2, mul(dir, lo))], o);
          if (hi < L - 1e-6) s += draw([add(A2, mul(dir, hi)), B2], o);
          return s;
        })
        .join('');
    };

    const nodeSvg = (a) => {
      let s = '';
      for (let b = 0; b <= 2 * p.n; b++) {
        if ((a + b) % 2) continue;
        const N = [X(a), Y(b)];
        const mid = (da, db) => [X(a + da * 0.5), Y(b + db * 0.5)];
        const ul = mid(-1, -1), ur = mid(1, -1), ll = mid(-1, 1), lr = mid(1, 1);
        if (b === 0) { s += bend(ll, N, lr); continue; }
        if (b === 2 * p.n) { s += bend(ul, N, ur); continue; }
        const br = p.breaks[`${((a % p.P) + p.P) % p.P},${b}`];
        if (br === 'h') { s += bend(ul, N, ur, true) + bend(ll, N, lr, true); continue; }
        if (br === 'v') { s += bend(ul, N, ll, true) + bend(ur, N, lr, true); continue; }
        const neOver = ((a % 2) + 2) % 2 === 0; // "/"-Strang oben?
        const dNE = sub(ur, ll);
        const dSE = sub(lr, ul);
        s += straight(ll, ur, N, !neOver, dSE);
        s += straight(ul, lr, N, neOver, dNE);
      }
      return s;
    };

    let body = '';
    for (let a = 1; a < p.P; a++) body += nodeSvg(a);
    const edge = nodeSvg(0);
    const wrap = (s) => (s && style === 'line' ? `<g stroke-width="${n(strandW)}">${s}</g>` : s);
    return { body: wrap(body), edge: wrap(edge) };
  },
};
