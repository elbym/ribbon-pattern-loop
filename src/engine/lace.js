// Spitzenband (Stil "Spitze"): Halb-Mandalas an einer Linie, darunter Punktgirlanden.
//
// mandala: Halbe Blüte mit Blattkränzen. Jeder Kranz ist eine Wellenlinie r(θ) um den Mittelpunkt
//          auf der Grundlinie. Äußere Kränze liegen "hinter" den inneren: gezeichnet wird nur, was
//          über die bisherige Hüllkurve hinausragt. Außen ein Rand aus kleinen Bögen.
//          In der Lücke zwischen zwei Mandalas hängt ein Anhänger (edge, liegt auf der Kachelgrenze).
// swag:    Punktgirlande (Bogen, Spitzbogen oder V) mit Ziertropfen innen. Gleiche Kachelbreite wie
//          das Mandala (m = 1) -> jede Girlande sitzt genau unter einer Blüte.
//
// Koordinaten wie alle Motive: Grundlinie y = h, Motiv zeigt nach oben (y = 0).

import { n, path, circle, line, poly, g, dropPath, hangDrop, halfArc, halfDisc, leafPath } from './svg.js';
import { arcPts, cubicPts, quadPts, smoothPath, polyLength } from './geom.js';
import { archPath, echoDraw } from './motifs.js';

/** Kleinster freier Abstand zwischen Girlandenpunkten in mm, gemessen zwischen den sichtbaren Rändern. */
export const DOT_GAP = 0.3;

const N = 241; // Abtastpunkte über den Halbkreis

/** Wellenlinie eines Blattkranzes: k Blätter, phase 0.5 = halbe Blätter an den Seiten. */
const wave = (k, phase, rmin, rmax, sharp = 0.6) => (u) =>
  rmin + (rmax - rmin) * Math.pow(Math.abs(Math.sin(Math.PI * (k * u + phase))), sharp);

/** Teilt eine Kurve in sichtbare Stücke: nur wo r über der Hüllkurve liegt. */
function visibleRuns(rs, env, P, minGap) {
  const runs = [];
  let cur = [];
  for (let i = 0; i < N; i++) {
    if (rs[i] > env[i] + minGap) cur.push(P(rs[i], i));
    else if (cur.length) {
      runs.push(cur);
      cur = [];
    }
  }
  if (cur.length) runs.push(cur);
  return runs.filter((r) => r.length > 2);
}

export const MANDALA = {
  label: 'Halb-Mandala',
  aspect: { main: [0.52, 0.6], small: [0.5, 0.56] },
  variant: (rng, c) => ({
    petals: rng.pick([3, 4, 5, 5]),
    layers: rng.chance(0.35 + c * 0.4) ? 2 : 1,
    lobes: rng.pick([7, 9, 9, 11]),
    rim: rng.pick(['lobes', 'double', 'dots']),
    core: rng.pick(['heart', 'heart', 'disc', 'ring']),
    rays: rng.chance(0.6),
    gap: rng.pick(['lens', 'curl', 'curl', 'dot']),
  }),
  draw(w, h, p, ctx) {
    const { sw, echoGap: e } = ctx;
    const cx = w / 2;
    const R0 = Math.min(w / 2, h) * 0.98;
    const R = R0 - e;
    const P = (r, i) => {
      const t = Math.PI * (1 - i / (N - 1));
      return [cx + r * Math.cos(t), h - r * Math.sin(t)];
    };
    const out = [];
    const rc = R * 0.22;
    const env = new Array(N).fill(rc);

    // Kern
    if (p.core === 'disc') out.push(path(halfDisc(cx, h, rc * 0.6), true), path(halfArc(cx, h, rc)));
    else if (p.core === 'ring')
      out.push(path(halfArc(cx, h, rc)), ctx.thin(path(halfArc(cx, h, rc * 0.6))), circle(cx, h - rc * 0.28, Math.max(rc * 0.14, sw * 0.6)));
    else out.push(path(halfArc(cx, h, rc)), ctx.thin(path(archPath(cx, h, rc * 0.62, rc * 0.78, 'pointed'))));

    // Blattkränze (innen nach außen) und Rand
    const k = p.petals;
    const inner = p.layers === 2 ? 0.56 : 0.74;
    const rings = [{ f: wave(k, 0, rc, R * inner) }];
    if (p.layers === 2) rings.push({ f: wave(k, 0.5, R * 0.32, R * 0.8) });
    const rimF = wave(p.lobes, 0, R * 0.86, R, 0.5);
    rings.push({ f: rimF });
    if (p.rim === 'double') rings.push({ f: (u) => rimF(u) - R * 0.085, thin: true });

    for (const ring of rings) {
      const rs = Array.from({ length: N }, (_, i) => ring.f(i / (N - 1)));
      const runs = visibleRuns(rs, env, P, sw * 0.4);
      for (const run of runs) {
        const d = smoothPath(run);
        out.push(ring.thin ? ctx.thin(path(d)) : path(d));
      }
      if (!ring.thin) for (let i = 0; i < N; i++) env[i] = Math.max(env[i], rs[i]);
    }

    // Strahlen in den inneren Blättern
    if (p.rays) {
      const rmax = R * inner;
      const rays = [];
      for (let j = 0; j < k; j++) {
        for (const o of [-0.2, 0, 0.2]) {
          const u = (j + 0.5 + o) / k;
          const r1 = rc + (rmax - rc) * (o ? 0.38 : 0.55);
          const i = u * (N - 1);
          const [x0, y0] = P(rc + sw * 1.2, i);
          const [x1, y1] = P(r1, i);
          rays.push(line(x0, y0, x1, y1));
        }
      }
      out.push(ctx.thin(rays.join('')));
    }

    // Punkte in den Randbögen
    if (p.rim === 'dots') {
      const dr = Math.max(R * 0.02, sw * 0.5);
      for (let j = 0; j < p.lobes; j++) {
        const [x, y] = P(R * 0.91, ((j + 0.5) / p.lobes) * (N - 1));
        out.push(circle(x, y, dr));
      }
    }

    if (e) out.push(echoDraw(arcPts(cx, h, R0, R0, Math.PI, 0, 60), ctx));

    // Anhänger in der Lücke zwischen zwei Mandalas (Kachelgrenze x = 0)
    const ed = [];
    const dotR = Math.max(R * 0.045, sw * 0.7);
    if (p.gap === 'dot') {
      ed.push(circle(0, h - R0 * 0.55, dotR * 1.2), circle(0, h - R0 * 0.8, dotR * 0.8));
    } else if (p.gap === 'lens' || p.gap === 'curl') {
      const top = h - R0 * 0.62;
      const tip = h - R0 * 1.15;
      ed.push(circle(0, h - R0 * 0.45, dotR));
      ed.push(path(leafPath(0, top, 0, tip, R0 * 0.085)));
      ed.push(ctx.thin(path(leafPath(0, top - (top - tip) * 0.25, 0, tip + (top - tip) * 0.1, R0 * 0.035))));
      if (p.gap === 'curl') {
        for (const s of [-1, 1]) {
          const a = [s * R0 * 0.04, top - R0 * 0.08];
          const b = [s * R0 * 0.3, top - R0 * 0.12];
          ed.push(ctx.thin(path(smoothPath(quadPts(a, [s * R0 * 0.16, top - R0 * 0.24], b)))));
          ed.push(circle(b[0] + s * dotR * 0.6, b[1] + dotR * 0.4, dotR));
        }
      }
    }
    return { body: out.join(''), edge: ed.join(''), regions: [] };
  },
};

/** Punkt bei Bogenlänge s auf einer Punktliste. */
function at(pts, s) {
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (s <= seg) {
      const t = seg ? s / seg : 0;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    }
    s -= seg;
  }
  return pts[pts.length - 1];
}

/** Linke Hälfte der Girlande: vom Fußpunkt (x0, h) bis zum Scheitel (cx, h - H). */
function swagHalf(shape, x0, cx, h, H, shared) {
  const a = cx - x0;
  // An den Spitzen aufgehängt: durchhängende Kette statt senkrechter Enden (die lägen an der Kachelgrenze aufeinander)
  if (shared && shape === 'round') return quadPts([x0, h], [x0 + a * 0.45, h - H], [cx, h - H], 40);
  if (shared && shape === 'pointed') return quadPts([x0, h], [x0 + a * 0.4, h - H * 0.8], [cx, h - H], 40);
  if (shape === 'round') return arcPts(cx, h, a, H, Math.PI, Math.PI / 2, 40);
  if (shape === 'pointed') return cubicPts([x0, h], [x0, h - H * 0.62], [cx - a * 0.3, h - H * 0.82], [cx, h - H], 40);
  return quadPts([x0, h], [x0 + a * 0.35, h - H * 0.65], [cx, h - H], 40); // V, leicht gebaucht
}

export const SWAG = {
  label: 'Punktgirlande',
  aspect: { main: [0.55, 0.75], small: [0.5, 0.7] },
  variant: (rng, c) => ({
    shape: rng.pick(['round', 'pointed', 'v', 'v']),
    rows: rng.chance(0.3 + c * 0.5) ? 2 : 1,
    sizes: rng.pick(['accent', 'accent', 'even', 'grow']),
    inner: rng.pick(['trio', 'trio', 'drop', 'lens', 'none']),
    filled: rng.chance(0.6),
    edgeDot: rng.chance(0.5),
  }),
  draw(w, h, p, ctx) {
    const { sw } = ctx;
    const cx = w / 2;
    const span = p.span > 1 ? 2 : 1; // 2 = Kette reicht über die Nachbarkacheln, Nachbarketten kreuzen sich
    const x0 = cx - (w * span) / 2 + w * (p.inset ?? 0.1);
    const full = h * 0.94;
    const hang = p.pendant && p.pendant !== 'none' ? Math.min(full * 0.4, w * 0.3) : 0; // Platz für den Anhänger
    const H = full - hang;
    const shared = (p.inset ?? 0.1) < 0.03; // Nachbargirlanden treffen sich auf der Kachelgrenze
    const r = Math.max(sw * 0.7, w * 0.012);
    const out = [];

    // Punkte erben die Kontur (sichtbarer Radius = r + sw / 2). Dazwischen bleibt immer DOT_GAP frei.
    const placed = [];
    const copies = span > 1 ? [-2 * w, -w, 0, w, 2 * w] : [0]; // gekreuzte Ketten auch gegen die Nachbarkacheln prüfen
    const free = (x, y, q) =>
      placed.every(([a, b, c]) => copies.every((dx) => Math.hypot(x - a - dx, y - b) >= q + c + sw + DOT_GAP - 1e-6));
    /** Abstand zur nächsten Spiegelachse: Mitte und Kachelgrenze. */
    const axis = (x) => Math.abs(x / cx - Math.round(x / cx)) * cx;
    /** Punktpaar spiegelbildlich setzen (auf der Mitte nur einer); zu enge Punkte entfallen. */
    const put = (x, y, q) => {
      const mid = Math.abs(x - cx) < 1e-6;
      const twin = 2 * axis(x) < 2 * q + sw + DOT_GAP; // Spiegelpunkt bzw. Nachbarkachel zu nah
      if (!free(x, y, q) || (!mid && twin)) return '';
      placed.push([x, y, q]);
      if (mid) return circle(x, y, q);
      placed.push([2 * cx - x, y, q]);
      return circle(x, y, q) + circle(2 * cx - x, y, q);
    };

    let end = '';
    const chain = (x0c, Hc, rr, big) => {
      const half = swagHalf(p.shape, x0c, cx, h, Hc, shared);
      const Lh = polyLength(half);
      const pair = { even: 2, accent: 2.6, grow: 3.2, shrink: 3.2 }[p.sizes]; // größtes Nachbarpaar (Summe der Radien / rr)
      const gap = sw + DOT_GAP;
      const step = Math.max(rr * 3.8, (Math.max(pair, big ? 2.9 : 0) * rr + gap) * 1.03) * (p.space ?? 1); // 3 % für die Krümmung
      const k = Math.max(2, Math.floor(Lh / step));
      // Radius des Punkts j (0 = Scheitel, k = Aufhängung)
      const size = (j) => {
        let q = rr;
        if (p.sizes === 'accent' && j % 3 === 0) q = rr * 1.6;
        if (p.sizes === 'grow') q = rr * (0.8 + 0.8 * (1 - j / k));
        if (p.sizes === 'shrink') q = rr * (0.7 + 0.9 * (j / k)); // außen groß, Scheitel klein
        return j === 0 && big && p.sizes !== 'shrink' ? Math.max(q, rr * 1.9) : q;
      };
      const joint = shared && big; // gemeinsamer Aufhängepunkt auf der Kachelgrenze (edge)
      if (joint) {
        // Spannweite 1: Kachelgrenze; Spannweite 2: Mitte der Nachbarkachel = eigene Mitte
        const jx = span > 1 ? cx : 0;
        placed.push([jx, h, size(k)], [w - jx, h, size(k)]);
        if (span > 1) out.push(circle(jx, h, size(k)));
        else end += circle(jx, h, size(k));
      }
      if (span > 1) {
        // Kreuzungspunkt mit der Nachbarkette liegt auf der Kachelgrenze
        const i = half.findIndex((q) => q[0] >= 0);
        const [a, b] = [half[i - 1], half[i]];
        const yc = a[1] + ((b[1] - a[1]) * -a[0]) / (b[0] - a[0] || 1);
        placed.push([0, yc, rr]);
        end += circle(0, yc, rr);
      }
      const dots = [];
      for (let j = 0; j <= (joint ? k - 1 : k); j++) dots.push(put(...at(half, Lh * (1 - j / k)), size(j)));
      return dots.join('');
    };
    out.push(chain(x0, H, r, true));
    if (p.rows === 2 && span === 1) out.push(chain(x0 + w * 0.09, H * 0.74, r * 0.8, false));
    if (p.rows === 2 && span === 2) {
      // Kurze Kette zwischen benachbarten Aufhängepunkten: von der Mitte zur Kachelgrenze, dort liegt ihr Scheitel
      const d = H * 0.34;
      const half = quadPts([cx, h], [cx * 0.45, h - d], [0, h - d], 40);
      const len = polyLength(half);
      const rr = r * 0.8;
      const k = Math.max(2, Math.floor(len / (Math.max(rr * 3.8, (2 * rr + sw + DOT_GAP) * 1.03) * (p.space ?? 1))));
      placed.push([0, h - d, rr]);
      end += circle(0, h - d, rr);
      for (let j = 1; j < k; j++) out.push(put(...at(half, len * (1 - j / k)), rr));
    }

    // Zierform innen: Spitze zum Band (y = h), rundes Ende nach außen
    const Hin = p.rows === 2 ? H * 0.74 : H;
    const tipY = h - Hin * 0.12;
    const Ld = Hin * (p.rows === 2 ? 0.48 : 0.42);
    const rd = Math.min(Ld * 0.15, w * 0.04);
    const drop = (len, rad) =>
      g(path(dropPath(cx, tipY - len, tipY, rad), p.filled), `rotate(180 ${n(cx)} ${n(tipY - len / 2)})`);
    // gedrehter Tropfen: Drehpunkt etwas unterhalb der Spitze, so stehen die Spitzen leicht auseinander
    const pivot = tipY + Ld * 0.3;
    const dropAt = (len, rad, deg) =>
      g(drop(len, rad), deg ? `rotate(${n(deg)} ${n(cx)} ${n(pivot)})` : '');
    if (p.inner === 'trio') {
      out.push(dropAt(Ld, rd, 0), dropAt(Ld * 0.8, rd * 0.9, -30), dropAt(Ld * 0.8, rd * 0.9, 30));
    } else if (p.inner === 'drop') {
      out.push(dropAt(Ld, rd * 1.2, 0));
    } else if (p.inner === 'lens') {
      out.push(path(leafPath(cx, tipY, cx, tipY - Ld, rd * 0.9), p.filled));
    }

    // Anhänger unter dem Scheitel
    if (hang) {
      const a = h - H - (r * 1.9 + sw + DOT_GAP);
      const b = h - full;
      const hw = Math.min((a - b) * 0.3, w * 0.06);
      if (p.pendant === 'drop') out.push(hangDrop(cx, a, b, hw, p.filled));
      else if (p.pendant === 'diamond') out.push(poly([[cx, a], [cx + hw, (a + b) / 2], [cx, b], [cx - hw, (a + b) / 2]], true, p.filled));
      else {
        out.push(path(leafPath(cx, a, cx, b, hw * 0.7), p.filled));
        for (const s of [-1, 1]) out.push(path(leafPath(cx, a, cx + s * hw * 1.9, b + (a - b) * 0.3, hw * 0.55), p.filled));
      }
    }

    if (span > 1) return { body: out.join(''), edge: end, regions: [], span };
    const edge = end + (p.edgeDot ? circle(0, h - H * 0.55, r * 1.5) : '');
    return { body: out.join(''), edge, regions: [] };
  },
};
