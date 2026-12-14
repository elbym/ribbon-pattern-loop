// Motive für den Stil "Strumpfband".
//
// heart: Herz, dessen Bögen sich auf der Grundlinie zu Spiralen einrollen. Die Spitze zeigt nach außen (y = 0),
//        dort hängt die Girlande. Zwischen zwei Herzen liegen Schuppen oder ein Tropfen (edge, auf der Kachelgrenze).
//
// scroll: zwei gespiegelte Ranken, die von der Mitte aufsteigen und sich nach innen einrollen, dazwischen ein
//        Blatt mit Zierspitze (y = 0). Auf der Kachelgrenze ein kleiner Blattfächer (edge).
//
// rosette: volle Blüte oder Sonnenscheibe, wahlweise auf Netzgrund und mit Bogenkante (Blumenspitze).
//
// Koordinaten wie alle Motive: Grundlinie y = h, Motiv zeigt nach oben (y = 0).

import { path, circle, line, dropPath, hangDrop, leafPath, poly } from './svg.js';
import { cubicPts, curlPts, hatchIn, join, mapPts, quadPts, smoothPath } from './geom.js';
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
    return { body: out.join(''), edge: ed.join(''), regions, wideEdge: p.between === 'scales' }; // Schuppen ragen weit in die Nachbarkacheln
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
    if (!p.filled) out.push(ctx.thin(line(cx, h * 0.7, cx, leafTop + (h * 0.8 - leafTop) * 0.3)));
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

/** Geschlossene Punktliste einer Polarkurve r(u), u = 0 … 1 rundherum, u = 0 zeigt nach oben. */
const ROUND = 360;
const polar = (cx, cy, rs) =>
  rs.map((r, i) => {
    const a = (i / ROUND) * 2 * Math.PI;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  });
const sample = (f) => Array.from({ length: ROUND }, (_, i) => f(i / ROUND));

/** Sichtbare Stücke einer Polarkurve: nur wo sie über die Hüllkurve ragt. Läuft über u = 0 hinweg. */
function visible(rs, env, gap) {
  const on = rs.map((r, i) => r > env[i] + gap);
  const start = on.indexOf(false);
  if (start < 0) return null; // ganz sichtbar
  const runs = [];
  let cur = [];
  for (let k = 1; k <= ROUND; k++) {
    const i = (start + k) % ROUND;
    if (on[i]) cur.push(i);
    else if (cur.length) {
      if (cur.length > 2) runs.push(cur);
      cur = [];
    }
  }
  return runs;
}

export const ROSETTE = {
  label: 'Rosette',
  aspect: { main: [0.85, 1], small: [0.9, 1] },
  variant: (rng, c) => ({
    kind: rng.pick(['flower', 'flower', 'sun']),
    petals: rng.int(5, 7),
    layers: c > 0.5 ? 3 : 2,
    veins: rng.chance(0.7),
    net: rng.pick([0, 8, 10]),
    border: rng.chance(0.5),
    fringe: rng.chance(0.5),
  }),
  draw(w, h, p, ctx) {
    const { sw } = ctx;
    const cx = w / 2;
    const out = [];
    const ed = [];

    // Bogenkante außen: großer Bogen aus kleinen Bögen; floor(t) = Innenkante, bis dahin reicht das Netz
    const lobes = 7;
    const amp = p.border ? h * 0.075 : 0;
    const fr = p.border && p.fringe ? h * 0.045 : 0;
    const band = p.border ? h * 0.06 : 0;
    const swell = (t) => fr + amp + sw * 0.5 + h * 0.17 * (1 - Math.sin(Math.PI * t)); // Grundbogen (y)
    const rim = (t) => [t * w, swell(t) - amp * Math.pow(Math.abs(Math.sin(Math.PI * lobes * t)), 0.6)];
    const floor = (t) => [t * w, p.border ? swell(t) + band : 0];
    const T = (k) => Array.from({ length: k + 1 }, (_, i) => i / k);

    // Blüte
    const top = floor(0.5)[1] + sw * 1.5;
    const R = Math.min(w * (p.net ? 0.41 : 0.47), (h - sw * 1.5 - top) / 2);
    const cy = p.net || p.border ? (top + h - sw * 1.5) / 2 : h / 2;
    const ray = (u, r0, r1) => {
      const a = u * 2 * Math.PI;
      return line(cx + r0 * Math.sin(a), cy - r0 * Math.cos(a), cx + r1 * Math.sin(a), cy - r1 * Math.cos(a));
    };
    const wave = (k, phase, rmin, rmax, sharp) => sample((u) => rmin + (rmax - rmin) * Math.pow(Math.abs(Math.sin(Math.PI * (k * u + phase))), sharp));
    let env;
    let prev;
    if (p.kind === 'sun') {
      const ring = (f, filled = false) => circle(cx, cy, R * f, filled);
      out.push(ring(0.1, true), ring(0.22), ctx.thin(ring(0.32)), ring(0.44));
      const k = p.petals * 2 + 2;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * 2 * Math.PI;
        const P = (r) => [cx + r * R * Math.sin(a), cy - r * R * Math.cos(a)];
        out.push(path(leafPath(...P(0.48), ...P(0.8), R * Math.min(0.09, 1.1 / k)), i % 2 === 0));
      }
      prev = sample(() => R * 0.84);
      env = wave(k, 0.5, R * 0.9, R, 0.7);
      out.push(ring(0.84), path(smoothPath(polar(cx, cy, env), true)));
    } else {
      const rc = R * 0.16;
      env = sample(() => rc);
      out.push(circle(cx, cy, rc, false), circle(cx, cy, Math.max(rc * 0.35, sw * 0.5)));
      const veins = [];
      for (let j = 0; j < p.layers; j++) {
        const outer = rc + ((R - rc) * (j + 1)) / p.layers;
        const phase = j % 2 ? 0 : 0.5;
        const inner = j ? rc + ((R - rc) * j) / p.layers - R * 0.06 : rc;
        const rs = wave(p.petals, phase, inner, outer, 0.42);
        const pts = polar(cx, cy, rs);
        const runs = visible(rs, env, sw * 0.3);
        if (!runs) out.push(path(smoothPath(pts, true)));
        else for (const run of runs) out.push(path(smoothPath(run.map((i) => pts[i]))));
        if (p.veins)
          for (let i = 0; i < p.petals; i++)
            for (const o of j ? [-0.16, 0, 0.16] : [0]) {
              const u = (((i + 0.5 - phase + o) / p.petals) % 1 + 1) % 1;
              const r0 = env[Math.round(u * ROUND) % ROUND] + sw * 1.2 + 0.2;
              const r1 = r0 + (outer - r0) * (o ? 0.35 : 0.55);
              if (r1 - r0 > 0.6) veins.push(ray(u, r0, r1));
            }
        prev = env;
        env = env.map((r, i) => Math.max(r, rs[i]));
      }
      out.push(ctx.thin(veins.join('')));
    }

    if (p.border) {
      // Randbögen: Stücke einzeln, damit die Spitzen zwischen den Bögen scharf bleiben
      for (let i = 0; i < lobes; i++) out.push(path(smoothPath(T(12).map((t) => rim((i + t) / lobes)))));
      out.push(path(smoothPath(T(40).map(floor))));
      const loops = [];
      for (let i = 0; i < lobes; i++) {
        const t = (i + 0.5) / lobes;
        const y = swell(t) + band - sw * 1.5;
        const len = amp + band - sw * 4;
        if (len > 0.8) loops.push(hangDrop(t * w, y, y - len, Math.min(len * 0.3, (w / lobes) * 0.2)));
      }
      out.push(ctx.thin(loops.join('')));
      if (fr) {
        const per = Math.max(2, Math.min(5, Math.floor(w / lobes / (ctx.thinW + 0.5))));
        const hair = [];
        for (let i = 0; i < lobes * per; i++) {
          const [x, y] = rim((i + 0.5) / (lobes * per));
          hair.push(line(x, y, x, y - fr));
        }
        out.push(ctx.thin(hair.join('')));
      }
    }

    // Netzgrund: waagerechter Abstand = Kachelbreite / Anzahl, dadurch läuft er über die Kachelgrenze weiter
    if (p.net) {
      const angle = 0.96;
      const N = Math.max(2, Math.min(p.net, Math.floor((w * Math.sin(angle)) / (ctx.thinW + 0.8))));
      const ground = [[0, h], ...T(40).map(floor), [w, h]];
      const hole = polar(cx, cy, env.map((r) => r + sw * 0.5 + ctx.thinW * 0.5 + 0.4));
      const lines = [-1, 1].flatMap((d) => hatchIn([ground, hole], (w / N) * Math.sin(angle), d * angle, [cx, h]));
      out.push(ctx.thin(lines.map(([a, b]) => line(...a, ...b)).join('')));
    } else if (!p.border) {
      ed.push(...[0.3, 0.5, 0.7].map((f, i) => circle(0, h * f, Math.max(w * (i === 1 ? 0.026 : 0.016), sw * 0.5))));
    }

    const regions = ctx.dotwork ? [{ poly: polar(cx, cy, env), holes: [polar(cx, cy, prev)], grad: polar(cx, cy, prev) }] : [];
    return { body: out.join(''), edge: ed.join(''), regions };
  },
};
