// Grundformen (Motive). Jedes Motiv zeichnet EINE Kachel.
//
// Lokales Koordinatensystem einer Kachel:
//   x: 0 … w (Kachelbreite), y: 0 … h (Zeilenhöhe)
//   Grundlinie liegt bei y = h, das Motiv "zeigt nach oben" Richtung y = 0.
//   Für nach unten zeigende Zeilen spiegelt der Renderer die ganze Zeile.
//
// Schnittstelle:
//   label:   Anzeigename (deutsch)
//   aspect:  { main: [min,max], small: [min,max] }  Verhältnis Höhe/Kachelbreite
//   variant(rng, c): würfelt die Varianten-Parameter (c = Verspieltheit 0…1)
//   draw(w, h, p, ctx): { body, edge }
//       body: SVG der Kachel
//       edge: optionales Element genau auf der Kachelgrenze x = 0
//             (wird auch bei x = Bandende gezeichnet -> nahtlos beim Umwickeln)

import { n, path, circle, line, poly, g, dropPath, halfDisc, halfArc, leafPath } from './svg.js';

// ---------------------------------------------------------------------------
// Wiederverwendbare Bausteine

function fanShape(cx, cy, R, p, sw) {
  const out = [];
  const k = p.petals;
  const r0 = R * 0.3;
  const tipR = p.tipDots ? R * 0.8 : R * 0.96;
  const rimR = tipR;
  const rt = p.rim ? tipR * 0.92 : tipR;
  const rb = r0 * 1.12;

  // Kern
  if (p.core === 'solid') out.push(path(halfDisc(cx, cy, r0 * 0.85), true));
  else if (p.core === 'rings') {
    out.push(path(halfArc(cx, cy, r0 * 0.9)));
    out.push(path(halfDisc(cx, cy, r0 * 0.45), true));
  } else out.push(circle(cx, cy - r0 * 0.45, Math.max(r0 * 0.28, sw), true));

  for (let i = 0; i < k; i++) {
    const th = Math.PI - (Math.PI * (i + 0.5)) / k;
    const dx = Math.cos(th);
    const dy = -Math.sin(th);
    const mid = (rb + rt) / 2;
    const hw = ((mid * Math.PI) / k) * 0.4;
    if (p.petalStyle === 'line') {
      out.push(line(cx + dx * rb, cy + dy * rb, cx + dx * rt * 0.9, cy + dy * rt * 0.9));
      out.push(circle(cx + dx * rt * 0.95, cy + dy * rt * 0.95, Math.max(hw * 0.35, sw * 0.8)));
    } else if (p.petalStyle === 'drop') {
      const deg = 90 - (th * 180) / Math.PI;
      const r = Math.min(hw, (rt - rb) * 0.3);
      out.push(
        g(path(dropPath(cx, cy - rt, cy - rb, r), p.filledPetals), `rotate(${n(deg)} ${n(cx)} ${n(cy)})`)
      );
    } else {
      out.push(path(leafPath(cx + dx * rb, cy + dy * rb, cx + dx * rt, cy + dy * rt, hw), p.filledPetals));
    }
  }
  if (p.rim) out.push(path(halfArc(cx, cy, rimR)));
  if (p.tipDots) {
    for (let i = 0; i < k; i++) {
      const th = Math.PI - (Math.PI * (i + 0.5)) / k;
      const rr = R * 0.92;
      out.push(circle(cx + Math.cos(th) * rr, cy - Math.sin(th) * rr, Math.max(R * 0.045, sw * 0.7)));
    }
  }
  return out.join('');
}

function archPath(cx, by, bw, ah, shape) {
  const L = cx - bw;
  const Rr = cx + bw;
  const t = by - ah;
  let c1, c2;
  if (shape === 'onion') {
    c1 = [bw * 1.1, ah * 0.55];
    c2 = [bw * 0.12, ah * 0.62];
  } else if (shape === 'round') {
    c1 = [bw, ah * 0.55];
    c2 = [bw * 0.55, ah];
  } else {
    c1 = [bw, ah * 0.62];
    c2 = [bw * 0.3, ah * 0.82];
  }
  return (
    `M${n(L)} ${n(by)}` +
    `C${n(cx - c1[0])} ${n(by - c1[1])} ${n(cx - c2[0])} ${n(by - c2[1])} ${n(cx)} ${n(t)}` +
    `C${n(cx + c2[0])} ${n(by - c2[1])} ${n(cx + c1[0])} ${n(by - c1[1])} ${n(Rr)} ${n(by)}`
  );
}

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
    draw(w, h, p, { sw }) {
      const out = [];
      const cx = w / 2;
      const gap = p.dots ? Math.max(sw * 2.2, h * 0.12) : 0;
      const dotR = p.dots ? Math.max(sw * 0.8, h * 0.045) : 0;
      const rx = w / 2;
      const ry = h - gap - dotR;
      out.push(path(halfArc(cx, h, rx, ry) + (p.filled ? 'Z' : ''), p.filled));
      if (!p.filled) {
        if (p.inner) out.push(path(halfArc(cx, h, rx * 0.68, ry * 0.68)));
        const ir = p.inner ? 0.5 : 0.75;
        if (p.center === 'dot') out.push(circle(cx, h - ry * 0.25, Math.max(rx * 0.14, sw)));
        if (p.center === 'drop') out.push(path(dropPath(cx, h - ry * ir * 0.95, h - sw, rx * ir * 0.3), true));
        if (p.center === 'fan')
          out.push(
            fanShape(cx, h, Math.min(rx, ry) * ir * 0.95, {
              petals: 5, petalStyle: 'leaf', core: 'solid', rim: false, tipDots: false, filledPetals: true,
            }, sw)
          );
      }
      if (p.dots) {
        for (let i = 0; i < 5; i++) {
          const a = Math.PI * (0.18 + 0.64 * (i / 4));
          out.push(circle(cx - Math.cos(a) * (rx * 0.98 + gap * 0.3), h - Math.sin(a) * (ry + gap), dotR));
        }
      }
      let edge = '';
      if (p.edgeDrop && !p.dots) edge = path(dropPath(0, h * 0.04, h * 0.42, w * 0.05), true);
      return { body: out.join(''), edge };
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
    draw(w, h, p, { sw }) {
      const out = [];
      const cx = w / 2;
      const f = p.finial ? h * 0.13 : 0;
      const ah = h - f;
      const bw = (w / 2) * (p.shape === 'onion' ? 0.9 : 0.98);
      out.push(path(archPath(cx, h, bw, ah, p.shape)));
      let lastBw = bw;
      let lastAh = ah;
      for (let k = 1; k <= p.nest; k++) {
        const s = 1 - (k * 0.62) / p.nest;
        lastBw = bw * s;
        lastAh = ah * Math.pow(s, 0.8);
        const isLast = k === p.nest;
        const d = archPath(cx, h, lastBw, lastAh, p.shape);
        out.push(path(isLast && p.filledInner ? d + 'Z' : d, isLast && p.filledInner));
      }
      if (!p.filledInner) {
        if (p.center === 'drop') out.push(path(dropPath(cx, h - lastAh * 0.75, h - sw * 1.5, lastBw * 0.4), true));
        else if (p.center === 'fan')
          out.push(fanShape(cx, h, Math.min(lastBw, lastAh) * 0.8, {
            petals: 5, petalStyle: 'leaf', core: 'solid', rim: false, tipDots: false, filledPetals: true,
          }, sw));
        else out.push(circle(cx, h - lastAh * 0.35, Math.max(lastBw * 0.22, sw)));
      }
      if (p.finial) {
        out.push(path(dropPath(cx, 0, f * 0.95, f * 0.32), true));
      }
      let edge = '';
      if (p.edgeDot) edge = circle(0, h - ah * 0.72, Math.max(w * 0.035, sw * 0.8));
      return { body: out.join(''), edge };
    },
  },

  // Fächer / Halb-Mandala
  fan: {
    label: 'Fächer',
    fillerM: [2, 3],
    aspect: { main: [0.5, 0.55], small: [0.48, 0.52] },
    variant: (rng, c) => ({
      petals: rng.pick([5, 7, 7, 9, 11]),
      petalStyle: rng.pick(['leaf', 'leaf', 'drop', 'line']),
      core: rng.pick(['solid', 'rings', 'dot']),
      rim: rng.chance(0.5),
      tipDots: c > 0.35 && rng.chance(0.6),
      filledPetals: rng.chance(0.35),
      edgeDrop: rng.chance(0.5),
    }),
    draw(w, h, p, { sw }) {
      const R = Math.min(w / 2, h) * 0.97;
      const body = fanShape(w / 2, h, R, p, sw);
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
    draw(w, h, p, { sw }) {
      const cx = w / 2;
      const r = Math.min(w * 0.22 * p.size, h * 0.25);
      const stem = p.pointIn ? h * 0.15 : 0;
      const by = h - stem;
      const ty = p.pointIn ? 0 : h * 0.04;
      let body = path(dropPath(cx, ty, by, r), p.filled);
      if (!p.filled && p.innerDot) body += circle(cx, by - r, Math.max(r * 0.38, sw * 0.8));
      let edge = p.alt ? path(dropPath(0, by * 0.4, by, r * 0.5), true) : '';
      if (p.pointIn) {
        // Spitze zur Grundlinie (Anhänger): innerhalb [0, by] spiegeln + Stiel zur Linie
        const m = `matrix(1 0 0 -1 0 ${n(by)})`;
        body = g(body, m) + line(cx, by, cx, h);
        edge = edge ? g(edge, m) : '';
      }
      return { body, edge };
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
    draw(w, h, p, { sw }) {
      const pts = [[0, h], [w / 2, 0], [w, h]];
      if (p.kind === 'fill') return { body: poly(pts, true, true), edge: '' };
      if (p.kind === 'chevron')
        return { body: poly(pts) + poly([[w * 0.22, h], [w / 2, h * 0.45], [w * 0.78, h]]), edge: '' };
      let body = poly(pts, true);
      if (p.kind === 'dot') body += circle(w / 2, h * 0.66, Math.max(w * 0.09, sw));
      return { body, edge: '' };
    },
  },

  // Gitter / Rauten-Netz
  lattice: {
    label: 'Gitter',
    aspect: { main: [0.5, 0.65], small: [0.8, 1.0] },
    fillerM: [1, 2],
    variant: (rng) => ({ dots: rng.chance(0.8), sideDots: rng.chance(0.6) }),
    draw(w, h, p, { sw }) {
      let body = line(0, 0, w, h) + line(0, h, w, 0);
      let edge = '';
      const r = Math.max(Math.min(w, h) * 0.07, sw * 0.8);
      if (p.dots) edge = circle(0, h / 2, r);
      if (p.sideDots) body += circle(w / 2, h * 0.18, r * 0.7) + circle(w / 2, h * 0.82, r * 0.7);
      return { body, edge };
    },
  },

  // Spirale / Ranke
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
      const steps = 70;
      for (let i = 0; i <= steps; i++) {
        const th = (T * i) / steps;
        const r = R * (1 - (0.85 * th) / T);
        const a = -Math.PI / 2 + th; // oben beginnen, im Uhrzeigersinn einrollen
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      const [sx, sy] = pts[0];
      // Welle steigt von der Grundlinie zum Kamm und rollt nach vorn ein (Vitruvianische Welle)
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
    draw(w, h, p, { sw }) {
      const k = p.n;
      const sx = w / (2 * k + 1);
      const sy = h / k;
      const left = [[0, h]];
      for (let i = 0; i < k; i++) {
        left.push([i * sx, h - (i + 1) * sy]);
        left.push([(i + 1) * sx, h - (i + 1) * sy]);
      }
      const right = left.slice().reverse().map(([x, y]) => [w - x, y]);
      let body = poly([...left, ...right], !p.filled ? false : true, p.filled);
      if (p.inner && !p.filled) {
        const s = 0.5;
        const pts = [...left, ...right].map(([x, y]) => [w / 2 + (x - w / 2) * s, h - (h - y) * s]);
        body += poly(pts, true, true);
      } else if (p.inner && p.filled) {
        body += '';
      } else {
        body += circle(w / 2, h - sy * 0.5, Math.max(sx * 0.25, sw));
      }
      return { body, edge: '' };
    },
  },

  // Art-déco-Sonne / Strahlenfächer
  sunburst: {
    label: 'Strahlen',
    aspect: { main: [0.5, 0.55], small: [0.48, 0.52] },
    variant: (rng, c) => ({ rays: rng.pick([7, 9, 11, 13]), arcs: rng.int(1, 1 + Math.round(c * 2)), alt: rng.chance(0.5) }),
    draw(w, h, p, { sw }) {
      const cx = w / 2;
      const R = Math.min(w / 2, h) * 0.97;
      const r0 = R * 0.3;
      const out = [path(halfDisc(cx, h, r0 * 0.8), true)];
      for (let i = 0; i <= p.rays; i++) {
        const th = Math.PI - (Math.PI * i) / p.rays;
        const rr = p.alt && i % 2 ? R * 0.72 : R * 0.96;
        out.push(line(cx + Math.cos(th) * r0, h - Math.sin(th) * r0, cx + Math.cos(th) * rr, h - Math.sin(th) * rr));
      }
      for (let a = 0; a < p.arcs; a++) out.push(path(halfArc(cx, h, R * (0.98 - a * 0.22))));
      return { body: out.join(''), edge: '' };
    },
  },

  // Rauten
  diamonds: {
    label: 'Rauten',
    aspect: { main: [0.8, 1.1], small: [0.7, 1.0] },
    variant: (rng) => ({ filled: rng.chance(0.5), inner: rng.chance(0.5), edgeDot: rng.chance(0.6) }),
    draw(w, h, p, { sw }) {
      const D = (s) => [[w / 2, h / 2 - (h / 2) * s], [w / 2 + w * 0.42 * s, h / 2], [w / 2, h / 2 + (h / 2) * s], [w / 2 - w * 0.42 * s, h / 2]];
      let body = poly(D(1), true, p.filled);
      if (!p.filled) body += p.inner ? poly(D(0.45), true, true) : circle(w / 2, h / 2, Math.max(w * 0.07, sw));
      const edge = p.edgeDot ? circle(0, h / 2, Math.max(w * 0.05, sw * 0.8)) : '';
      return { body, edge };
    },
  },
};

// ---------------------------------------------------------------------------
// Trennlinien (laufen über die ganze Bandlänge, keine Kacheln)

export const SEPARATORS = {
  single: { label: 'Linie' },
  double: { label: 'Doppellinie' },
  thick: { label: 'Balken' },
};

/** Höhe einer Trennlinie in mm, abhängig von Linienstärke und Kachelbreite. */
export function separatorHeight(kind, sw, w) {
  if (kind === 'single') return sw;
  if (kind === 'thick') return Math.max(sw * 2.5, w * 0.06);
  return sw * 2 + Math.max(sw * 1.5, w * 0.05); // double
}

export function drawSeparator(kind, L, h, sw) {
  if (kind === 'thick') return `<rect x="0" y="0" width="${n(L)}" height="${n(h)}" fill="#000" stroke="none"/>`;
  if (kind === 'single') return line(0, h / 2, L, h / 2);
  return line(0, sw / 2, L, sw / 2) + line(0, h - sw / 2, L, h - sw / 2);
}
