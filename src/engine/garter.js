// Motive für den Stil "Strumpfband".
//
// heart: Herz, dessen Bögen sich auf der Grundlinie zu Spiralen einrollen. Die Spitze zeigt nach außen (y = 0),
//        dort hängt die Girlande. Zwischen zwei Herzen liegen Schuppen oder ein Tropfen (edge, auf der Kachelgrenze).
//
// scroll: zwei gespiegelte Ranken, die von der Mitte aufsteigen und sich nach innen einrollen, dazwischen ein
//        Blatt mit Zierspitze (y = 0). Auf der Kachelgrenze ein kleiner Blattfächer (edge).
//
// Koordinaten wie alle Motive: Grundlinie y = h, Motiv zeigt nach oben (y = 0).

import { path, circle, dropPath, hangDrop, leafPath, poly } from './svg.js';
import { cubicPts, curlPts, join, mapPts, quadPts, smoothPath } from './geom.js';
import { echoDraw } from './motifs.js';

export const HEART = {
  label: 'Herz',
  aspect: { main: [0.85, 1.05], small: [0.8, 1] },
  variant: (rng, c) => ({
    turns: rng.range(1.1, 1.6),
    nest: rng.int(0, c > 0.5 ? 2 : 1),
    center: rng.pick(['drop', 'dots', 'none']),
    between: rng.pick(['scales', 'scales', 'drop', 'none']),
    eyelet: rng.chance(0.5),
  }),
  draw(w, h, p, ctx) {
    const { sw, echoGap: e } = ctx;
    const cx = w / 2;
    const base = h - sw * 0.5;
    const tip = p.eyelet ? h * 0.14 : 0;
    // Linke Herzhälfte von der Spitze über den Bauch bis zum Scheitel des Bogens; inset = Abstand zur Außenform
    const outline = (inset) => {
      const bw = w * 0.485 - inset;
      const H = base - tip - inset * 2;
      const P = (u, v) => [cx + u * bw, base - inset - v * H];
      return {
        bw, P,
        lower: cubicPts(P(0, 1), P(-0.3, 0.8), P(-1, 0.7), P(-1, 0.38), 30),
        lobe: cubicPts(P(-1, 0.38), P(-1, 0.14), P(-0.82, 0), P(-0.54, 0), 20),
      };
    };
    const mirror = (pts) => mapPts(pts, (x, y) => [2 * cx - x, y]);
    const both = (pts) => path(smoothPath(pts)) + path(smoothPath(mirror(pts)));
    const out = [];

    const A = outline(e);
    const r0 = Math.min(A.bw * 0.4, h * 0.24);
    const [sx, sy] = A.P(-0.54, 0);
    const curl = curlPts(sx, sy + r0 * -1, r0, p.turns, -Math.PI / 2, 1, 0.22);
    out.push(both(join(A.lower, A.lobe, curl)));
    const [ex, ey] = curl[curl.length - 1];
    const er = Math.max(r0 * 0.14, sw * 0.5);
    out.push(circle(ex, ey, er), circle(2 * cx - ex, ey, er));
    if (e) {
      const O = outline(0);
      const half = join(O.lower, O.lobe);
      out.push(echoDraw(half.slice().reverse(), ctx), echoDraw(mirror(half).reverse(), ctx));
    }

    // Innere Konturen: verkleinerte Spitze unter den Spiralen
    const [, ay] = A.P(0, 0.45);
    const inner = (f) => {
      const L = mapPts(A.lower.slice(0, 24), (x, y) => [cx + (x - cx) * f, ay + (y - ay) * f]);
      return join(mirror(L).reverse(), L);
    };
    const nest = Array.from({ length: p.nest }, (_, i) => inner(0.76 - i * 0.22));
    out.push(ctx.thin(nest.map((pts) => path(smoothPath(pts))).join('')));

    const top = base - r0 * 2 - e - sw * 2; // unter den Spiralen
    const tipY = Math.min(...(nest[nest.length - 1] || A.lower).map((q) => q[1])); // Spitze der innersten Kontur
    const free = Math.max(sw * 2, top - tipY - sw * 3);
    if (p.center === 'drop') out.push(path(dropPath(cx, top - free, top, Math.min(free * 0.28, w * 0.07)), true));
    if (p.center === 'dots') {
      const q = Math.max(w * 0.024, sw * 0.5);
      for (let y = top - q; y > top - free; y -= 2 * q + sw + Math.max(0.4, w * 0.02)) out.push(circle(cx, y, q));
    }

    if (p.eyelet) out.push(hangDrop(cx, tip, sw * 0.5, Math.max(w * 0.035, sw))); // Öse: rundes Ende außen

    // Lücke zwischen zwei Herzen: gap(v) = halbe Breite der Lücke auf Höhe v
    const ed = [];
    const O = outline(0);
    const at = (f) => O.lower[Math.round((1 - f) * 30)]; // 0 = Bauch, 1 = Spitze
    if (p.between === 'scales') {
      // Ansatz am Herzrand, Spitze nach außen; von innen nach außen größer
      [0.3, 0.46, 0.62].forEach((f, i) => {
        const [x, y] = at(f);
        const t = Math.max(sw, y - x * 0.95);
        const L = quadPts([x, y], [x * 0.72, t + (y - t) * 0.3], [0, t], 12);
        const d = path(smoothPath(L)) + path(smoothPath(mapPts(L, (u, v) => [-u, v])));
        ed.push(i === 2 ? d : ctx.thin(d));
      });
    } else if (p.between === 'drop') {
      ed.push(hangDrop(0, h * 0.46, h * 0.12, w * 0.05, true));
    }

    const regions = [];
    if (ctx.dotwork && nest.length) {
      const L = A.lower.slice(0, 24);
      const outer = join(mirror(L).reverse(), L);
      regions.push({ poly: join(outer, nest[0].slice().reverse()), grad: outer });
    }
    return { body: out.join(''), edge: ed.join(''), regions };
  },
};

export const SCROLL = {
  label: 'Schnörkel',
  aspect: { main: [0.78, 0.95], small: [0.75, 0.9] },
  variant: (rng, c) => ({
    turns: rng.range(1.1, 1.6),
    leaves: rng.chance(0.4 + c * 0.5),
    filled: rng.chance(0.4),
    finial: rng.pick(['drop', 'drop', 'diamond', 'none']),
    gap: rng.pick(['palmette', 'palmette', 'dot']),
  }),
  draw(w, h, p, ctx) {
    const { sw } = ctx;
    const cx = w / 2;
    const both = (f) => f(1) + f(-1); // s = 1: links, -1: rechts
    const X = (s, u) => cx - s * u * w; // u = Abstand zur Mitte in Kachelbreiten
    const out = [];

    // Ranken: vom Fuß nach außen, oben zur Mitte eingerollt
    const r = Math.min(w * 0.145, h * 0.2);
    const cy = h * 0.44;
    const L = join(
      cubicPts([X(1, 0.05), h - sw * 0.5], [X(1, 0.1), h * 0.76], [X(1, 0.455), h * 0.72], [X(1, 0.455), cy], 30),
      curlPts(X(1, 0.455) + r, cy, r, p.turns, Math.PI, -1, 0.2)
    );
    const [ex, ey] = L[L.length - 1];
    const er = Math.max(r * 0.16, sw * 0.5);
    for (const m of [(x) => x, (x) => w - x])
      out.push(path(smoothPath(mapPts(L, (x, y) => [m(x), y]))), circle(m(ex), ey, er));

    // Mittelblatt und Zierspitze
    const f = p.finial === 'none' ? 0 : h * 0.17;
    const leafTop = f ? f + sw + 0.3 : sw * 0.5;
    out.push(path(leafPath(cx, h * 0.8, cx, leafTop, w * 0.055), p.filled));
    if (!p.filled) out.push(ctx.thin(path(`M${cx} ${h * 0.7}V${leafTop + (h * 0.8 - leafTop) * 0.3}`)));
    if (p.finial === 'drop') out.push(hangDrop(cx, f, sw * 0.5, w * 0.035, true));
    if (p.finial === 'diamond') out.push(poly([[cx, f], [cx + w * 0.035, f / 2], [cx, sw * 0.5], [cx - w * 0.035, f / 2]], true, p.filled));

    // Kleine Blätter: außen am Fuß der Ranke und oben auf der Rolle
    if (p.leaves) {
      out.push(both((s) => path(leafPath(X(s, 0.12), h * 0.93, X(s, 0.36), h * 0.8, w * 0.03), p.filled)));
      out.push(both((s) => path(leafPath(X(s, 0.36), cy - r - sw * 1.5, X(s, 0.2), h * 0.1, w * 0.028), p.filled)));
    }

    const ed = [];
    if (p.gap === 'palmette') {
      ed.push(path(leafPath(0, h * 0.97, 0, h * 0.62, w * 0.035), p.filled));
      ed.push(hangDrop(0, h * 0.5, h * 0.22, w * 0.026, true), circle(0, h * 0.13, Math.max(w * 0.016, sw * 0.5)));
    } else if (p.gap === 'dot') {
      [0.8, 0.5, 0.25].forEach((y, i) => ed.push(circle(0, h * y, Math.max(w * (0.03 - i * 0.007), sw * 0.5))));
    }
    return { body: out.join(''), edge: ed.join(''), regions: [] };
  },
};
