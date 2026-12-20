// Grundformen (Motive). Jedes Motiv zeichnet EINE Kachel.
//
// Lokales Koordinatensystem einer Kachel:
//   x: 0 … w (Kachelbreite), y: 0 … h (Zeilenhöhe)
//   Grundlinie liegt bei y = h, das Motiv "zeigt nach oben" Richtung y = 0.
//   Für nach unten zeigende Zeilen spiegelt der Renderer die ganze Zeile.
//
// Schnittstelle:
//   label:    Anzeigename (deutsch)
//   aspect:   { main: [min,max], small: [min,max] }  Verhältnis Höhe/Kachelbreite
//   fillerM:  optional [min,max] Wiederholungsfaktor als Füllzeile
//   organic:  true = gehört zur Option "Organisch"
//   variant(rng, c): würfelt die Varianten-Parameter (c = Verspieltheit 0…1)
//   draw(w, h, p, ctx): { body, edge, regions? }
//       body:    SVG der Kachel
//       edge:    optionales Element genau auf der Kachelgrenze x = 0
//       regions: Flächen für Dotwork [{ poly, holes?, grad? }] (nur wenn ctx.dotwork)
//
// ctx (vom Renderer):
//   sw          Strichstärke dieser Zeile (mm)
//   thinW       Strichstärke für Innendetails
//   thin(svg)   wickelt Innendetails in die dünne Strichstärke (Option "Strichstärken")
//   echoGap     Abstand der Begleitlinie (0 = Option aus) – Hauptform wird um diesen Wert eingerückt
//   echoStyle   'line' | 'dots'
//   dotwork     true = Regionen liefern
//   shapes      eigene Formen aus dem Form-Editor { arch, paisley, drop, leaf } (jeweils optional)

import { n, path, circle, line, poly, g, dropPath, dropCtrl, hangDrop, halfDisc, halfArc, leafPath, leafCtrl } from './svg.js';
import { arcPts, cubicPts, quadPts, join, mapPts, smoothPath, resample, hatchIn, cutoutShape, cutoutHeight } from './geom.js';
import { KNOT } from './knot.js';
import { PEACOCK } from './feather.js';
import { MANDALA, SWAG } from './lace.js';
import { HEART, SCROLL, ROSETTE } from './garter.js';
import { GEMS, CRYSTALS, BOWLS, ANTLER, CURLHEART } from './jewel.js';

// ---------------------------------------------------------------------------
// Wiederverwendbare Bausteine

/** Begleitlinie entlang einer Kontur: dünne Linie oder Punktreihe. */
export function echoDraw(pts, ctx) {
  if (ctx.echoStyle === 'dots') {
    const r = Math.max(ctx.thinW * 0.9, ctx.sw * 0.5, 0.18);
    return resample(pts, r * 3.4).map(([x, y]) => circle(x, y, r)).join('');
  }
  return ctx.thin(path(smoothPath(pts)));
}

/** Netzfüllung: zwei gekreuzte Linienscharen. Maschen bleiben innen mindestens 0,8 mm weit. */
export function netLines(rings, spacing, origin, ctx) {
  const s = Math.max(spacing, ctx.thinW + 0.8);
  return [-1, 1].flatMap((d) => hatchIn(rings, s, d * 0.96, origin)).map(([a, b]) => line(...a, ...b)).join('');
}

function dropPts(cx, ty, by, r, shape) {
  const { c, c1, c2 } = dropCtrl(cx, ty, by, r, shape);
  const mx = (p) => [2 * cx - p[0], p[1]];
  return join(
    cubicPts([cx, ty], c1, c2, [cx + r, c]),
    arcPts(cx, c, r, r, 0, -Math.PI, 24),
    cubicPts([cx - r, c], mx(c2), mx(c1), [cx, ty])
  );
}

function leafPts(bx, by, tx, ty, hw, shape) {
  if (shape) {
    const { A, B, A2, B2 } = leafCtrl(bx, by, tx, ty, hw, shape);
    return join(cubicPts([bx, by], A, B, [tx, ty]), cubicPts([tx, ty], B2, A2, [bx, by]));
  }
  const mx = (bx + tx) / 2;
  const my = (by + ty) / 2;
  const len = Math.hypot(tx - bx, ty - by) || 1;
  const px = (-(ty - by) / len) * hw * 2;
  const py = ((tx - bx) / len) * hw * 2;
  return join(quadPts([bx, by], [mx + px, my + py], [tx, ty]), quadPts([tx, ty], [mx - px, my - py], [bx, by]));
}

/** Blatt mit Mittelrippe. */
function leaf(bx, by, tx, ty, hw, filled, ctx) {
  let s = path(leafPath(bx, by, tx, ty, hw, ctx.shapes?.leaf), filled);
  if (!filled) s += ctx.thin(line(bx, by, bx + (tx - bx) * 0.78, by + (ty - by) * 0.78));
  return s;
}

function fanShape(cx, cy, R, p, ctx) {
  const { sw } = ctx;
  const out = [];
  const k = p.petals;
  const r0 = R * 0.3;
  const tipR = p.tipDots ? R * 0.8 : R * 0.96;
  const rt = p.rim ? tipR * 0.92 : tipR;
  const rb = r0 * 1.12;

  if (p.core === 'solid') out.push(path(halfDisc(cx, cy, r0 * 0.85), true));
  else if (p.core === 'rings') {
    out.push(ctx.thin(path(halfArc(cx, cy, r0 * 0.9))));
    out.push(path(halfDisc(cx, cy, r0 * 0.45), true));
  } else out.push(circle(cx, cy - r0 * 0.45, Math.max(r0 * 0.28, sw), true));

  for (let i = 0; i < k; i++) {
    const th = Math.PI - (Math.PI * (i + 0.5)) / k;
    const dx = Math.cos(th);
    const dy = -Math.sin(th);
    const mid = (rb + rt) / 2;
    const hw = ((mid * Math.PI) / k) * 0.4;
    if (p.petalStyle === 'line') {
      out.push(ctx.thin(line(cx + dx * rb, cy + dy * rb, cx + dx * rt * 0.9, cy + dy * rt * 0.9)));
      out.push(circle(cx + dx * rt * 0.95, cy + dy * rt * 0.95, Math.max(hw * 0.35, sw * 0.8)));
    } else if (p.petalStyle === 'drop') {
      const deg = 90 - (th * 180) / Math.PI;
      const r = Math.min(hw, (rt - rb) * 0.3);
      out.push(g(path(dropPath(cx, cy - rt, cy - rb, r), p.filledPetals), `rotate(${n(deg)} ${n(cx)} ${n(cy)})`));
    } else {
      out.push(path(leafPath(cx + dx * rb, cy + dy * rb, cx + dx * rt, cy + dy * rt, hw, ctx.shapes?.leaf), p.filledPetals));
    }
  }
  if (p.rim) out.push(path(halfArc(cx, cy, tipR)));
  if (p.tipDots) {
    for (let i = 0; i < k; i++) {
      const th = Math.PI - (Math.PI * (i + 0.5)) / k;
      const rr = R * 0.92;
      out.push(circle(cx + Math.cos(th) * rr, cy - Math.sin(th) * rr, Math.max(R * 0.045, sw * 0.7)));
    }
  }
  return out.join('');
}

/** Kontrollpunkte der Bogenformen als Anteile von halber Breite (x) und Höhe (y). */
export const ARCH_PRESETS = {
  onion: { c1: [1.1, 0.55], c2: [0.12, 0.62] },
  round: { c1: [1, 0.55], c2: [0.55, 1] },
  pointed: { c1: [1, 0.62], c2: [0.3, 0.82] },
};

function archCtrl(cx, by, bw, ah, shape, custom) {
  const k = custom || ARCH_PRESETS[shape] || ARCH_PRESETS.pointed;
  const c1 = [bw * k.c1[0], ah * k.c1[1]];
  const c2 = [bw * k.c2[0], ah * k.c2[1]];
  const L = [
    [cx - bw, by], [cx - c1[0], by - c1[1]], [cx - c2[0], by - c2[1]], [cx, by - ah],
  ];
  const R = [
    [cx, by - ah], [cx + c2[0], by - c2[1]], [cx + c1[0], by - c1[1]], [cx + bw, by],
  ];
  return [L, R];
}
export function archPath(cx, by, bw, ah, shape, custom) {
  const [L, R] = archCtrl(cx, by, bw, ah, shape, custom);
  const f = (p) => `${n(p[0])} ${n(p[1])}`;
  return `M${f(L[0])}C${f(L[1])} ${f(L[2])} ${f(L[3])}C${f(R[1])} ${f(R[2])} ${f(R[3])}`;
}
function archPts(cx, by, bw, ah, shape, custom) {
  const [L, R] = archCtrl(cx, by, bw, ah, shape, custom);
  return join(cubicPts(...L, 30), cubicPts(...R, 30));
}

/** Paisley-Umriss in Einheitskoordinaten (0…1, y nach unten). Der runde Bauch ist fest. */
export const PAISLEY_DEFAULT = {
  T: [0.78, 0.03], s1c1: [0.97, 0.24], s1c2: [0.9, 0.45],
  s2c1: [0.12, 0.34], s2c2: [0.42, 0.3], M: [0.56, 0.2], s3c1: [0.67, 0.13], s3c2: [0.72, 0.08],
};
export const PAISLEY_BODY = { cx: 0.46, cy: 0.62, rx: 0.34, ry: 0.32 };
export function paisleyUnit(s = PAISLEY_DEFAULT) {
  const B = PAISLEY_BODY;
  return join(
    cubicPts(s.T, s.s1c1, s.s1c2, [B.cx + B.rx, B.cy]),
    arcPts(B.cx, B.cy, B.rx, B.ry, 0, -Math.PI, 30),
    cubicPts([B.cx - B.rx, B.cy], s.s2c1, s.s2c2, s.M),
    cubicPts(s.M, s.s3c1, s.s3c2, s.T)
  );
}

const FAN_SMALL = { petals: 5, petalStyle: 'leaf', core: 'solid', rim: false, tipDots: false, filledPetals: true };

// ---------------------------------------------------------------------------
// Motive

export const MOTIFS = {
  // Bogenkante / Halbkreise
  scallop: {
    label: 'Bogenkante',
    aspect: { main: [0.45, 0.6], small: [0.4, 0.55] },
    variant: (rng, c) => ({
      filled: rng.chance(0.3),
      inner: rng.chance(0.4 + c * 0.4),
      dots: c > 0.4 && rng.chance(0.5),
      center: rng.pick(['none', 'dot', 'drop', 'fan']),
      edgeDrop: rng.chance(0.5),
    }),
    draw(w, h, p, ctx) {
      const { sw, echoGap: e } = ctx;
      const out = [];
      const cx = w / 2;
      const gap = p.dots ? Math.max(sw * 2.2, h * 0.12) : 0;
      const dotR = p.dots ? Math.max(sw * 0.8, h * 0.045) : 0;
      const RX = w / 2;
      const RY = h - gap - dotR;
      const rx = RX - e;
      const ry = RY - e;
      out.push(path(halfArc(cx, h, rx, ry) + (p.filled ? 'Z' : ''), p.filled));
      if (e) out.push(echoDraw(arcPts(cx, h, RX, RY, Math.PI, 0, 60), ctx));
      const ir = p.inner ? 0.5 : 0.75;
      if (!p.filled) {
        if (p.inner) out.push(ctx.thin(path(halfArc(cx, h, rx * 0.68, ry * 0.68))));
        if (p.center === 'dot') out.push(circle(cx, h - ry * 0.25, Math.max(rx * 0.14, sw)));
        if (p.center === 'drop') out.push(path(dropPath(cx, h - ry * ir * 0.95, h - sw, rx * ir * 0.3), true));
        if (p.center === 'fan') out.push(fanShape(cx, h, Math.min(rx, ry) * ir * 0.95, FAN_SMALL, ctx));
      }
      if (p.dots) {
        for (let i = 0; i < 5; i++) {
          const a = Math.PI * (0.18 + 0.64 * (i / 4));
          out.push(circle(cx - Math.cos(a) * (RX * 0.98 + gap * 0.3), h - Math.sin(a) * (RY + gap), dotR));
        }
      }
      const regions = [];
      if (ctx.dotwork && !p.filled) {
        const fi = p.inner ? 0.68 : p.center === 'none' ? 0.3 : 0.8;
        const outer = arcPts(cx, h, rx, ry, Math.PI, 0);
        regions.push({ poly: join(outer, arcPts(cx, h, rx * fi, ry * fi, 0, Math.PI)), grad: outer });
      }
      const edge = p.edgeDrop && !p.dots ? path(dropPath(0, h * 0.04, h * 0.42, w * 0.05), true) : '';
      return { body: out.join(''), edge, regions };
    },
  },

  // Mehndi-Bogen (Kuppel / Zwiebelbogen) mit verschachtelten Bögen
  arch: {
    label: 'Mehndi-Bogen',
    aspect: { main: [0.85, 1.15], small: [0.7, 0.9] },
    variant: (rng, c) => ({
      shape: rng.pick(['onion', 'pointed', 'round', 'onion']),
      nest: 1 + rng.int(0, Math.round(c * 2)),
      center: rng.pick(['drop', 'fan', 'dot', 'fan']),
      finial: rng.chance(0.7),
      filledInner: rng.chance(0.3),
      edgeDot: rng.chance(0.6),
    }),
    draw(w, h, p, ctx) {
      const { sw, echoGap: e } = ctx;
      const out = [];
      const cx = w / 2;
      const cs = ctx.shapes?.arch; // eigene Form aus dem Editor
      const f = p.finial ? h * 0.13 : 0;
      const AH = (h - f) * (cs?.tipH ?? 1);
      const BW = (w / 2) * (cs ? 0.94 * (cs.baseW ?? 1) : p.shape === 'onion' ? 0.9 : 0.98);
      const ah = AH - e;
      const bw = BW - e;
      out.push(path(archPath(cx, h, bw, ah, p.shape, cs)));
      if (e) out.push(echoDraw(archPts(cx, h, BW, AH, p.shape, cs), ctx));
      let lastBw = bw;
      let lastAh = ah;
      let firstInner = null;
      for (let k = 1; k <= p.nest; k++) {
        const s = 1 - (k * (p.net || p.center === 'mandala' ? 0.3 : 0.62)) / p.nest; // mit Netz oder Mandala bleibt der innerste Bogen groß
        lastBw = bw * s;
        lastAh = ah * Math.pow(s, 0.8);
        if (k === 1) firstInner = [lastBw, lastAh];
        const isLast = k === p.nest;
        const d = archPath(cx, h, lastBw, lastAh, p.shape, cs);
        out.push(isLast && p.filledInner && !p.net ? path(d + 'Z', true) : ctx.thin(path(d)));
      }
      if (p.net) out.push(ctx.thin(netLines([archPts(cx, h, lastBw, lastAh, p.shape, cs)], (2 * lastBw) / p.net, [cx, h], ctx)));
      else if (!p.filledInner) {
        if (p.center === 'drop') out.push(path(dropPath(cx, h - lastAh * 0.75, h - sw * 1.5, lastBw * 0.4), true));
        else if (p.center === 'mandala') {
          const mw = lastBw * 1.5;
          const M = MANDALA.draw(mw, mw / 2, { petals: 5, layers: 2, lobes: 9, rim: 'double', core: 'ring', rays: true, gap: 'none' }, { ...ctx, echoGap: 0 });
          out.push(g(M.body, `translate(${n(cx - mw / 2)} ${n(h - mw / 2)})`));
          const y = h - mw / 2 - ctx.sw * 2 - 0.3;
          const len = (y - (h - lastAh)) * 0.6;
          if (len > ctx.sw * 4) out.push(hangDrop(cx, y, y - len, len * 0.2, true));
        } else if (p.center === 'fan') out.push(fanShape(cx, h, Math.min(lastBw, lastAh) * 0.8, FAN_SMALL, ctx));
        else out.push(circle(cx, h - lastAh * 0.35, Math.max(lastBw * 0.22, sw)));
      }
      if (p.finial) out.push(path(dropPath(cx, h - (h - f) * (cs?.tipH ?? 1) - f, h - (h - f) * (cs?.tipH ?? 1) - f * 0.05, f * 0.32), true));
      const regions = [];
      if (ctx.dotwork && firstInner) {
        const outer = archPts(cx, h, bw, ah, p.shape, cs);
        regions.push({ poly: join(outer, archPts(cx, h, ...firstInner, p.shape, cs).reverse()), grad: outer });
      }
      const edge = p.edgeDot ? circle(0, h - AH * 0.72, Math.max(w * 0.035, sw * 0.8)) : '';
      return { body: out.join(''), edge, regions };
    },
  },

  // Fächer / Halb-Mandala
  fan: {
    label: 'Fächer',
    aspect: { main: [0.5, 0.55], small: [0.48, 0.52] },
    fillerM: [2, 3],
    variant: (rng, c) => ({
      petals: rng.pick([5, 7, 7, 9, 11]),
      petalStyle: rng.pick(['leaf', 'leaf', 'drop', 'line']),
      core: rng.pick(['solid', 'rings', 'dot']),
      rim: rng.chance(0.5),
      tipDots: c > 0.35 && rng.chance(0.6),
      filledPetals: rng.chance(0.35),
      edgeDrop: rng.chance(0.5),
    }),
    draw(w, h, p, ctx) {
      const R = Math.min(w / 2, h) * 0.97;
      let body = fanShape(w / 2, h, R - ctx.echoGap, p, ctx);
      if (ctx.echoGap) body += echoDraw(arcPts(w / 2, h, R, R, Math.PI, 0, 60), ctx);
      const edge = p.edgeDrop ? path(dropPath(0, h * 0.1, h * 0.5, w * 0.05), true) : '';
      return { body, edge };
    },
  },

  // Tropfenreihe (nach außen = Flamme, nach innen = Anhänger)
  drops: {
    label: 'Tropfen',
    aspect: { main: [0.8, 1.0], small: [0.6, 0.85] },
    fillerM: [2, 3],
    variant: (rng) => ({
      filled: rng.chance(0.5),
      innerDot: rng.chance(0.5),
      pointIn: rng.chance(0.4),
      alt: rng.chance(0.45),
      size: rng.range(0.6, 0.85),
    }),
    draw(w, h, p, ctx) {
      const { sw, echoGap: e } = ctx;
      const cx = w / 2;
      const R = Math.min(w * 0.22 * p.size, h * 0.25);
      const stem = p.pointIn ? h * 0.15 : 0;
      const by = h - stem;
      const TY = p.pointIn ? 0 : h * 0.04;
      const ty = TY + e * 1.6;
      const r = Math.max(R - e, R * 0.4);
      const bIn = by - e * 0.6;
      const ds = ctx.shapes?.drop;
      let body = path(dropPath(cx, ty, bIn, r, ds), p.filled);
      if (e) body += echoDraw(dropPts(cx, TY, by, R, ds), ctx);
      if (!p.filled && p.innerDot && !ctx.dotwork) body += circle(cx, bIn - r, Math.max(r * 0.38, sw * 0.8));
      let edge = p.alt ? path(dropPath(0, by * 0.4, by, R * 0.5), true) : '';
      const regions = [];
      if (ctx.dotwork && !p.filled) {
        const pts = dropPts(cx, ty, bIn, r, ds);
        regions.push({ poly: p.pointIn ? mapPts(pts, (x, y) => [x, by - y]) : pts });
      }
      if (p.pointIn) {
        const m = `matrix(1 0 0 -1 0 ${n(by)})`;
        body = g(body, m) + line(cx, by, cx, h);
        edge = edge ? g(edge, m) : '';
      }
      return { body, edge, regions };
    },
  },

  // Punktreihe
  dots: {
    label: 'Punkte',
    fillerM: [2, 4],
    aspect: { main: [0.5, 0.7], small: [0.5, 0.8] },
    variant: (rng) => ({ r: rng.range(0.2, 0.32), alt: rng.chance(0.5), ring: rng.chance(0.3) }),
    draw(w, h, p, { sw }) {
      const r = Math.min(w, h) * p.r;
      // Raute aus 4 Punkten (nur aus dem Baukasten, nicht gewürfelt). Lücke zwischen Nachbarpunkten ≥ 0,3 mm inkl. Kontur.
      if (p.cluster === 'diamond') {
        const q = r * 0.42;
        const d = Math.min(w, h) * 0.5 - q - sw / 2;
        if (d * Math.SQRT2 - 2 * q - sw >= 0.3) {
          const body = [[0, -d], [d, 0], [0, d], [-d, 0]].map(([x, y]) => circle(w / 2 + x, h / 2 + y, q)).join('');
          return { body, edge: p.alt ? circle(0, h / 2, Math.max(q * 0.8, sw * 0.7)) : '' };
        }
      }
      let body = circle(w / 2, h / 2, r, !p.ring);
      if (p.ring) body += circle(w / 2, h / 2, Math.max(r * 0.35, sw * 0.7));
      const edge = p.alt ? circle(0, h / 2, Math.max(r * 0.4, sw * 0.7)) : '';
      return { body, edge };
    },
  },

  // Perlenkette / Schlaufen
  beads: {
    label: 'Perlen',
    aspect: { main: [0.7, 1], small: [0.6, 0.85] },
    fillerM: [3, 4],
    variant: (rng) => ({ kind: rng.pick(['circle', 'u', 'u', 'oval', 'ufill']) }),
    draw(w, h, p) {
      if (p.kind === 'circle') return { body: circle(w / 2, h / 2, Math.min(w, h) * 0.38, false), edge: '' };
      if (p.kind === 'oval')
        return { body: `<ellipse cx="${n(w / 2)}" cy="${n(h / 2)}" rx="${n(w * 0.3)}" ry="${n(h * 0.36)}" fill="#000"/>`, edge: '' };
      const rr = w * 0.33;
      const d = `M${n(w / 2 - rr)} 0V${n(h - rr)}A${n(rr)} ${n(rr)} 0 0 0 ${n(w / 2 + rr)} ${n(h - rr)}V0`;
      return { body: path(p.kind === 'ufill' ? d + 'Z' : d, p.kind === 'ufill'), edge: '' };
    },
  },

  // Leiter / Striche
  ladder: {
    label: 'Striche',
    aspect: { main: [0.6, 0.9], small: [0.8, 1.3] },
    fillerM: [4, 6],
    variant: (rng) => ({ kind: rng.pick(['line', 'bar', 'bar']) }),
    draw(w, h, p) {
      if (p.kind === 'bar')
        return { body: `<rect x="${n(w * 0.38)}" y="0" width="${n(w * 0.24)}" height="${n(h)}" fill="#000"/>`, edge: '' };
      return { body: line(w / 2, 0, w / 2, h), edge: '' };
    },
  },

  // Sägezahn / Dreiecke
  zigzag: {
    label: 'Zacken',
    aspect: { main: [0.7, 1.1], small: [0.5, 0.9] },
    variant: (rng) => ({ kind: rng.pick(['fill', 'outline', 'chevron', 'dot', 'fill']) }),
    draw(w, h, p, ctx) {
      const pts = [[0, h], [w / 2, 0], [w, h]];
      if (p.kind === 'fill') return { body: poly(pts, true, true), edge: '' };
      if (p.kind === 'chevron')
        return { body: poly(pts) + ctx.thin(poly([[w * 0.22, h], [w / 2, h * 0.45], [w * 0.78, h]])), edge: '' };
      let body = poly(pts, true);
      if (p.kind === 'dot') body += circle(w / 2, h * 0.66, Math.max(w * 0.09, ctx.sw));
      const regions = ctx.dotwork && p.kind === 'outline' ? [{ poly: pts, grad: [[0, h], [w / 2, 0], [w, h]] }] : [];
      return { body, edge: '', regions };
    },
  },

  // Gitter / Rauten-Netz
  lattice: {
    label: 'Gitter',
    aspect: { main: [0.5, 0.65], small: [0.8, 1.0] },
    fillerM: [1, 2],
    variant: (rng) => ({ dots: rng.chance(0.8), sideDots: rng.chance(0.6) }),
    draw(w, h, p, ctx) {
      let body = ctx.thin(line(0, 0, w, h) + line(0, h, w, 0));
      let edge = '';
      const r = Math.max(Math.min(w, h) * 0.07, ctx.sw * 0.8);
      if (p.dots) edge = circle(0, h / 2, r);
      if (p.sideDots) body += circle(w / 2, h * 0.18, r * 0.7) + circle(w / 2, h * 0.82, r * 0.7);
      return { body, edge };
    },
  },

  // Vitruvianische Welle
  spiral: {
    label: 'Welle',
    aspect: { main: [0.75, 0.9], small: [0.75, 0.9] },
    variant: (rng) => ({ turns: rng.range(1.3, 2.0), endDot: rng.chance(0.5) }),
    draw(w, h, p, { sw }) {
      const R = Math.min(w * 0.3, h * 0.42);
      const cx = w * 0.55;
      const cy = h * 0.5;
      const T = Math.PI * 2 * p.turns;
      const pts = [];
      for (let i = 0; i <= 70; i++) {
        const th = (T * i) / 70;
        const r = R * (1 - (0.85 * th) / T);
        const a = -Math.PI / 2 + th;
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      const [sx, sy] = pts[0];
      let d = `M0 ${n(h)}C${n(w * 0.22)} ${n(h)} ${n(sx - R * 1.3)} ${n(sy)} ${n(sx)} ${n(sy)}`;
      d += pts.slice(1).map(([x, y]) => `L${n(x)} ${n(y)}`).join('');
      let body = path(d);
      if (p.endDot) {
        const [ex, ey] = pts[pts.length - 1];
        body += circle(ex, ey, Math.max(R * 0.12, sw));
      }
      return { body, edge: '' };
    },
  },

  // Mäander (griechischer Haken)
  meander: {
    label: 'Mäander',
    aspect: { main: [0.9, 1.0], small: [0.85, 1.0] },
    variant: (rng) => ({ tail: rng.chance(0.5) }),
    draw(w, h, p) {
      const gx = w / 4;
      const gy = h / 4;
      const P = (x, y) => [x * gx, y * gy];
      const pts = [P(0, 4), P(0, 0), P(3, 0), P(3, 3), P(1, 3), P(1, 1), P(2, 1), P(2, 2)];
      if (!p.tail) pts.pop();
      return { body: poly(pts), edge: '' };
    },
  },

  // Art-déco-Stufen
  steps: {
    label: 'Stufen',
    aspect: { main: [0.7, 1.0], small: [0.5, 0.7] },
    variant: (rng) => ({ n: rng.int(3, 4), filled: rng.chance(0.45), inner: rng.chance(0.55) }),
    draw(w, h, p, ctx) {
      const k = p.n;
      const sx = w / (2 * k + 1);
      const sy = h / k;
      const left = [[0, h]];
      for (let i = 0; i < k; i++) {
        left.push([i * sx, h - (i + 1) * sy]);
        left.push([(i + 1) * sx, h - (i + 1) * sy]);
      }
      const right = left.slice().reverse().map(([x, y]) => [w - x, y]);
      const outline = [...left, ...right];
      let body = poly(outline, p.filled, p.filled);
      const innerPts = outline.map(([x, y]) => [w / 2 + (x - w / 2) * 0.5, h - (h - y) * 0.5]);
      if (p.inner && !p.filled) body += poly(innerPts, true, true);
      else if (!p.inner && !p.filled) body += circle(w / 2, h - sy * 0.5, Math.max(sx * 0.25, ctx.sw));
      const regions = [];
      if (ctx.dotwork && !p.filled) regions.push({ poly: outline, holes: p.inner ? [innerPts] : [], grad: outline.slice(1, -1) });
      return { body, edge: '', regions };
    },
  },

  // Art-déco-Sonne / Strahlenfächer
  sunburst: {
    label: 'Strahlen',
    aspect: { main: [0.5, 0.55], small: [0.48, 0.52] },
    variant: (rng, c) => ({ rays: rng.pick([7, 9, 11, 13]), arcs: rng.int(1, 1 + Math.round(c * 2)), alt: rng.chance(0.5) }),
    draw(w, h, p, ctx) {
      const cx = w / 2;
      const R0 = Math.min(w / 2, h) * 0.97;
      const R = R0 - ctx.echoGap;
      const r0 = R * 0.3;
      const out = [path(halfDisc(cx, h, r0 * 0.8), true)];
      const rays = [];
      for (let i = 0; i <= p.rays; i++) {
        const th = Math.PI - (Math.PI * i) / p.rays;
        const rr = p.alt && i % 2 ? R * 0.72 : R * 0.96;
        rays.push(line(cx + Math.cos(th) * r0, h - Math.sin(th) * r0, cx + Math.cos(th) * rr, h - Math.sin(th) * rr));
      }
      out.push(ctx.thin(rays.join('')));
      for (let a = 0; a < p.arcs; a++) out.push(path(halfArc(cx, h, R * (0.98 - a * 0.22))));
      if (ctx.echoGap) out.push(echoDraw(arcPts(cx, h, R0, R0, Math.PI, 0, 60), ctx));
      return { body: out.join(''), edge: '' };
    },
  },

  // Rauten
  diamonds: {
    label: 'Rauten',
    aspect: { main: [0.8, 1.1], small: [0.7, 1.0] },
    variant: (rng) => ({ filled: rng.chance(0.5), inner: rng.chance(0.5), edgeDot: rng.chance(0.6) }),
    draw(w, h, p, ctx) {
      const D = (s) => [[w / 2, h / 2 - (h / 2) * s], [w / 2 + w * 0.42 * s, h / 2], [w / 2, h / 2 + (h / 2) * s], [w / 2 - w * 0.42 * s, h / 2]];
      const s = ctx.echoGap ? 1 - ctx.echoGap / (h / 2) : 1;
      let body = poly(D(s), true, p.filled);
      if (ctx.echoGap) { const e = D(1); body += echoDraw([...e, e[0]], ctx); }
      if (!p.filled) body += p.inner ? poly(D(0.45 * s), true, true) : circle(w / 2, h / 2, Math.max(w * 0.07, ctx.sw));
      const regions = [];
      if (ctx.dotwork && !p.filled) {
        const hole = p.inner ? D(0.45 * s) : D(0.16);
        regions.push({ poly: D(s), holes: [hole] });
      }
      const edge = p.edgeDot ? circle(0, h / 2, Math.max(w * 0.05, ctx.sw * 0.8)) : '';
      return { body, edge, regions };
    },
  },

  // ---- Organische Formen (Option "Organisch") -------------------------------

  // Paisley (Boteh)
  paisley: {
    label: 'Paisley',
    organic: true,
    aspect: { main: [0.95, 1.15], small: [0.9, 1.0] },
    variant: (rng, c) => ({
      mirror: rng.chance(0.5),
      inner: rng.pick(['nest', 'nest', 'drop']),
      nest2: c > 0.5 && rng.chance(0.5),
      filledCore: rng.chance(0.4),
    }),
    draw(w, h, p, ctx) {
      const C = [PAISLEY_BODY.cx, PAISLEY_BODY.cy];
      const unit = paisleyUnit(ctx.shapes?.paisley);
      const toTile = (pts, s = 1) =>
        mapPts(pts, (x, y) => {
          const ux = C[0] + (x - C[0]) * s;
          const uy = C[1] + (y - C[1]) * s;
          return [(p.mirror ? 1 - ux : ux) * w, uy * h];
        });
      const sMain = ctx.echoGap ? 1 - ctx.echoGap / (Math.min(w, h) * 0.4) : 1;
      const main = toTile(unit, sMain);
      const out = [path(smoothPath(main, true))];
      if (ctx.echoGap) out.push(echoDraw([...toTile(unit), toTile(unit)[0]], ctx));
      const nest = toTile(unit, sMain * 0.6);
      const cX = (p.mirror ? 1 - C[0] : C[0]) * w;
      const cY = C[1] * h + h * 0.05;
      if (p.inner === 'nest') {
        out.push(ctx.thin(path(smoothPath(nest, true))));
        if (p.nest2) out.push(ctx.thin(path(smoothPath(toTile(unit, sMain * 0.32), true))));
        out.push(circle(cX, cY, Math.max(Math.min(w, h) * 0.06, ctx.sw), true));
      } else {
        out.push(path(dropPath(cX, cY - h * 0.22, cY + h * 0.1, Math.min(w, h) * 0.08), p.filledCore));
      }
      const regions = [];
      if (ctx.dotwork) regions.push({ poly: main, holes: [toTile(unit, sMain * (p.inner === 'nest' ? 0.6 : 0.5))], grad: main });
      return { body: out.join(''), edge: '', regions };
    },
  },

  // Lotus
  lotus: {
    label: 'Lotus',
    organic: true,
    aspect: { main: [0.75, 0.95], small: [0.7, 0.85] },
    variant: (rng) => ({
      filledOuter: rng.chance(0.45),
      veins: rng.chance(0.7),
      bowl: rng.chance(0.7),
      dots: rng.chance(0.5),
    }),
    draw(w, h, p, ctx) {
      const s = ctx.echoGap ? 0.84 : 1;
      const bx = w / 2;
      const by = h * 0.97;
      const S = (x, y) => [bx + (x - bx) * s, by + (y - by) * s];
      const Lc = by - h * 0.03;
      const Ls = Math.min(Lc * 0.78, w * 0.85);
      const Lo = Math.min(Lc * 0.55, w * 0.5);
      const petals = [
        { a: 150, L: Lo, filled: p.filledOuter },
        { a: 30, L: Lo, filled: p.filledOuter },
        { a: 120, L: Ls },
        { a: 60, L: Ls },
        { a: 90, L: Lc, center: true },
      ];
      const out = [];
      const regions = [];
      for (const pt of petals) {
        const rad = (pt.a * Math.PI) / 180;
        const [x0, y0] = S(bx, by);
        const [x1, y1] = S(bx + Math.cos(rad) * pt.L, by - Math.sin(rad) * pt.L);
        const hw = pt.L * s * 0.15;
        out.push(path(leafPath(x0, y0, x1, y1, hw, ctx.shapes?.leaf), !!pt.filled));
        if (!pt.filled && p.veins && !(ctx.dotwork && pt.center))
          out.push(ctx.thin(line(x0 + (x1 - x0) * 0.18, y0 + (y1 - y0) * 0.18, x0 + (x1 - x0) * 0.72, y0 + (y1 - y0) * 0.72)));
        if (ctx.dotwork && !pt.filled && pt.L !== Lo) regions.push({ poly: leafPts(x0, y0, x1, y1, hw, ctx.shapes?.leaf) });
      }
      if (p.bowl) {
        const [ax, ay] = S(bx - w * 0.3, by - h * 0.07);
        const [cx2, cy2] = S(bx, by + h * 0.03);
        const [ex, ey] = S(bx + w * 0.3, by - h * 0.07);
        out.push(path(`M${n(ax)} ${n(ay)}Q${n(cx2)} ${n(cy2)} ${n(ex)} ${n(ey)}`));
      }
      if (p.dots) {
        for (const a of [105, 75, 135, 45]) {
          const rad = (a * Math.PI) / 180;
          const rr = (a === 105 || a === 75 ? Lc * 0.86 : Ls * 0.8);
          const [x, y] = S(bx + Math.cos(rad) * rr, by - Math.sin(rad) * rr);
          out.push(circle(x, y, Math.max(Math.min(w, h) * 0.025, ctx.sw * 0.7)));
        }
      }
      if (ctx.echoGap) out.push(echoDraw(arcPts(bx, h, w * 0.49, h * 0.99, Math.PI, 0, 60), ctx));
      return { body: out.join(''), edge: '', regions };
    },
  },

  // Ranke mit Blättern (läuft durchgehend über alle Kacheln)
  vine: {
    label: 'Ranke',
    organic: true,
    aspect: { main: [0.55, 0.7], small: [0.5, 0.65] },
    variant: (rng) => ({ filledLeaves: rng.chance(0.45), curls: rng.chance(0.7), berries: rng.chance(0.5) }),
    draw(w, h, p, ctx) {
      const A = h * 0.2;
      const Y = (x) => h / 2 + A * Math.sin((2 * Math.PI * x) / w);
      const stem = [];
      for (let i = 0; i <= 40; i++) stem.push([(w * i) / 40, Y((w * i) / 40)]);
      const out = [path(smoothPath(stem))];
      const hw = Math.min(w, h) * 0.09;
      out.push(leaf(w * 0.25, Y(w * 0.25), w * 0.44, h * 0.95, hw, p.filledLeaves, ctx));
      out.push(leaf(w * 0.75, Y(w * 0.75), w * 0.94, h * 0.05, hw, p.filledLeaves, ctx));
      const curl = (x0, cx, cy, R, dir) => {
        const pts = [[x0, Y(x0)]];
        const T = Math.PI * 2.2;
        for (let i = 0; i <= 30; i++) {
          const th = (T * i) / 30;
          const r = R * (1 - (0.75 * th) / T);
          const a = (dir > 0 ? Math.PI : 0) + dir * th;
          pts.push([cx + r * Math.cos(a), cy - dir * r * Math.sin(a)]);
        }
        return ctx.thin(path(smoothPath(pts)));
      };
      const R = Math.min(w, h) * 0.11;
      if (p.curls) {
        out.push(curl(w * 0.5, w * 0.64, h * 0.74, R, 1));
        out.push(curl(0, w * 0.14, h * 0.26, R, -1));
      }
      if (p.berries) {
        const r = Math.max(Math.min(w, h) * 0.035, ctx.sw * 0.8);
        out.push(circle(w * 0.4, h * 0.22, r) + circle(w * 0.47, h * 0.3, r * 0.8));
        out.push(circle(w * 0.1, h * 0.78, r) + circle(w * 0.03, h * 0.7, r * 0.8));
      }
      return { body: out.join(''), edge: '' };
    },
  },

  // Blätterreihe (Lorbeer)
  leaves: {
    label: 'Blätter',
    organic: true,
    aspect: { main: [0.55, 0.7], small: [0.45, 0.6] },
    fillerM: [2, 3],
    variant: (rng) => ({ filled: rng.chance(0.5), stem: rng.chance(0.7) }),
    draw(w, h, p, ctx) {
      const out = [];
      if (p.stem) out.push(ctx.thin(line(0, h / 2, w, h / 2)));
      const L = Math.hypot(w * 0.55, h * 0.44);
      out.push(leaf(w * 0.15, h / 2, w * 0.7, h * 0.06, L * 0.17, p.filled, ctx));
      out.push(leaf(w * 0.55, h / 2, w * 1.0, h * 0.94, L * 0.17, p.filled, ctx));
      return { body: out.join(''), edge: '' };
    },
  },
};

MOTIFS.knot = KNOT; // Keltische Knoten (eigene Datei knot.js)
MOTIFS.peacock = PEACOCK; // Pfauenfeder (eigene Datei feather.js)
MOTIFS.mandala = MANDALA; // Halb-Mandala fürs Spitzenband (lace.js)
MOTIFS.swag = SWAG; // Punktgirlande (lace.js)
MOTIFS.heart = HEART; // Herz fürs Strumpfband (garter.js)
MOTIFS.rosette = ROSETTE; // Blüte, Sonnenscheibe, Blumenspitze (garter.js)
MOTIFS.scroll = SCROLL; // Schnörkel fürs Strumpfband (garter.js)
// Schmuck-Motive (jewel.js): nur über den Baukasten, in keinem Stil gewürfelt (alte Nummern bleiben gleich)
MOTIFS.gems = GEMS;
MOTIFS.crystals = CRYSTALS;
MOTIFS.bowls = BOWLS;
MOTIFS.antler = ANTLER;
MOTIFS.curlheart = CURLHEART;

// ---------------------------------------------------------------------------
// Zwickel: Zierelemente in den Lücken zwischen zwei Hauptmotiven (Option "Zwickel").
// Box relativ zur Kachel: t/b = oben/unten (Anteil von h), hw = halbe Breite (Anteil von w).

export const GUSSET_BOX = {
  scallop: { t: 0.03, b: 0.45, hw: 0.06 },
  arch: { t: 0.1, b: 0.6, hw: 0.07 },
  fan: { t: 0.04, b: 0.5, hw: 0.06 },
  sunburst: { t: 0.04, b: 0.5, hw: 0.06 },
  lotus: { t: 0.06, b: 0.5, hw: 0.05 },
  drops: { t: 0.12, b: 0.92, hw: 0.1 },
};

export function drawGusset(kind, w, h, box, ctx) {
  const t = box.t * h;
  const b = box.b * h;
  const hw = box.hw * w;
  const H = b - t;
  const minR = Math.max(ctx.sw * 0.6, 0.18);
  if (kind === 'dots') {
    return [0.12, 0.45, 0.8].map((f, i) => circle(0, b - H * f, Math.max(hw * [0.55, 0.42, 0.3][i], minR))).join('');
  }
  if (kind === 'sprig') {
    return (
      ctx.thin(line(0, b, 0, t + H * 0.4)) +
      path(leafPath(0, t + H * 0.45, 0, t, hw * 0.5), true) +
      path(leafPath(0, t + H * 0.72, -hw, t + H * 0.38, hw * 0.32), true) +
      path(leafPath(0, t + H * 0.72, hw, t + H * 0.38, hw * 0.32), true)
    );
  }
  return path(dropPath(0, t, b - H * 0.18, Math.min(hw, H * 0.28)), true) + circle(0, b - H * 0.05, Math.max(hw * 0.3, minR));
}

// ---------------------------------------------------------------------------
// Trennlinien (laufen über die ganze Bandlänge, keine Kacheln)

export const SEPARATORS = {
  single: { label: 'Linie' },
  double: { label: 'Doppellinie' },
  thick: { label: 'Balken' },
  gap: { label: 'Abstand' },
  inlay: { label: 'Balken mit Aussparungen' },
  // nur über den Baukasten (in keinem Stil gewürfelt)
  kette: { label: 'Strich-Punkt-Kette' },
  perlen: { label: 'Doppellinie mit Punkten' },
};

/** Lücke zwischen zwei Teilen einer Trennlinie (sichtbare Haut, Konturen mitgerechnet). */
const SEP_GAP = 0.35;

/** Höhe einer Trennlinie in mm, abhängig von Linienstärke und Kachelbreite. */
export function separatorHeight(kind, sw, w, size = 1) {
  if (size !== 1) return Math.max(separatorHeight(kind, sw, w) * size, kind === 'double' ? sw * 2 + 0.3 : sw);
  if (kind === 'gap') return Math.max(sw * 2, w * 0.08);
  if (kind === 'single') return sw;
  if (kind === 'thick') return Math.max(sw * 2.5, w * 0.06);
  if (kind === 'inlay') return Math.max(2.4, w * 0.16);
  if (kind === 'kette') return 2 * Math.max(sw * 1.1, w * 0.025) + sw; // Punkt mit Kontur
  if (kind === 'perlen') return 2 * sw + 2 * (Math.max(sw, w * 0.022) + sw / 2 + SEP_GAP);
  return sw * 2 + Math.max(sw * 1.5, w * 0.05); // double
}

/**
 * @param {object} o  nur für 'inlay': w = Kachelbreite (Löcher wiederholen sich je Kachel, nahtlos),
 *                    x0 = Lage dieses Stücks im Band (bei unterbrochenen Linien), hole = Form der Aussparung
 */
export function drawSeparator(kind, L, h, sw, { w = L, x0 = 0, hole = 'raute' } = {}) {
  if (kind === 'gap') return '';
  if (kind === 'thick') return `<rect x="0" y="0" width="${n(L)}" height="${n(h)}" fill="#000" stroke="none"/>`;
  if (kind === 'inlay') {
    // Schwarzer Streifen, Löcher als Teil desselben Pfads (evenodd): keine weißen Flächen auf Schwarz
    let d = `M0 0H${n(L)}V${n(h)}H0Z`;
    const hh = cutoutHeight(h);
    if (hh) {
      const cw = cutoutShape(hole, 0, 0, hh).w;
      const k = Math.max(1, Math.floor(w / (cw + Math.max(0.6, hh * 0.6))));
      const step = w / k;
      for (let i = Math.floor(x0 / step); (i + 0.5) * step - x0 <= L; i++) {
        const cx = (i + 0.5) * step - x0;
        if (cx - cw / 2 < 0 || cx + cw / 2 > L) continue;
        for (const poly of cutoutShape(hole, cx, h / 2, hh).polys) d += 'M' + poly.map(([x, y]) => `${n(x)} ${n(y)}`).join('L') + 'Z';
      }
    }
    return `<path d="${d}" fill="#000" stroke="none" fill-rule="evenodd"/>`;
  }
  if (kind === 'kette' || kind === 'perlen') {
    // Je Kachel k gleiche Abschnitte (nahtlos); x0 = Lage dieses Stücks im Band
    const rv = kind === 'kette' ? h / 2 : h / 2 - sw - SEP_GAP; // sichtbarer Punktradius (mit Kontur)
    const r = Math.max(0.15, rv - sw / 2);
    if (kind === 'perlen' && rv - sw / 2 < 0.15) return line(0, sw / 2, L, sw / 2) + line(0, h - sw / 2, L, h - sw / 2); // zu schmal für Punkte
    const want = kind === 'kette' ? Math.max(2 * (2 * rv + SEP_GAP) + 1.2, w / 5) : Math.max(2 * rv + 1.5, w / 8);
    const k = Math.max(1, Math.round(w / want));
    const step = w / k;
    let out = kind === 'perlen' ? line(0, sw / 2, L, sw / 2) + line(0, h - sw / 2, L, h - sw / 2) : '';
    for (let i = Math.floor(x0 / step) - 1; i * step - x0 <= L + step; i++) {
      const x = i * step - x0;
      if (x >= -rv && x <= L + rv) out += circle(x, h / 2, r);
      if (kind === 'kette') {
        // Strich zwischen zwei Punkten, runde Kappen: Lücke = SEP_GAP
        const a = Math.max(0, x + rv + SEP_GAP + sw / 2);
        const b = Math.min(L, x + step - rv - SEP_GAP - sw / 2);
        if (b - a > 0.2) out += line(a, h / 2, b, h / 2);
      }
    }
    return out;
  }
  if (kind === 'single') return line(0, h / 2, L, h / 2);
  return line(0, sw / 2, L, sw / 2) + line(0, h - sw / 2, L, h - sw / 2);
}
