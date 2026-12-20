// Schmuck-Motive für Bänder (aus den Ornamenten der Hirsch-Vorlage abgeleitet, nicht nachgebaut):
// facettierte Rauten, Kristall-Fransen, Schalen-Bögen, Geweih-Zweige, Herz mit Locken.
// Dazu das Mittelstück „Krone“ und der Anhänger „Kette mit Kristall“ (render.js).
//
// Diese Motive werden NICHT gewürfelt (stehen in keinem Stil), sondern nur über den Baukasten gewählt: so bleiben
// alle alten Musternummern gleich.
//
// Kachel wie bei allen Motiven: x 0 … w, Grundlinie y = h, Spitze zeigt nach y = 0.
// Flächen (Steine, Herz, Zinken) sind gefüllte Polygone OHNE Kontur (stroke="none"): Die geerbte Kontur würde die
// Fugen der Facetten (0,6 mm) zulaufen lassen. Linien (Grundlinie, Bögen) zeichnen mit der Strichstärke der Zeile.

import { n, path, circle, line, dropPath } from './svg.js';
import { taperStroke } from './geom.js';
import { gem, rhombus, kite } from './gem.js';
import { element } from './elements.js';
import { drawTip } from './tip.js';

const CLEAR = 0.35; // Haut zwischen zwei Formen (0,3 mm + Aufschlag)
/** Rand zur Nachbarzeile (Trennlinie mit halber Strichstärke): Spitzen laufen nicht in sie hinein. */
const rim = (sw) => sw / 2 + 0.45;

/** Gefüllte Polygone als ein Pfad ohne Kontur. */
export const fillPolys = (polys) =>
  polys.length ? `<path d="${polys.map((q) => 'M' + q.map(([x, y]) => `${n(x)} ${n(y)}`).join('L') + 'Z').join('')}" fill="#000" stroke="none"/>` : '';

const move = (polys, dx, dy, sy = 1) => polys.map((q) => q.map(([x, y]) => [x + dx, dy + sy * y]));

/** Kleinster Abstand zwischen den Rändern zweier Polygonlisten (Punkte gegen Kanten, grob genug für Prüfungen). */
function gapBetween(A, B) {
  const segDist = (p, a, b) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  let m = Infinity;
  for (const P of A) for (const Q of B) for (const p of P) for (let i = 0; i < Q.length; i++) m = Math.min(m, segDist(p, Q[i], Q[(i + 1) % Q.length]));
  for (const P of B) for (const Q of A) for (const p of P) for (let i = 0; i < Q.length; i++) m = Math.min(m, segDist(p, Q[i], Q[(i + 1) % Q.length]));
  return m;
}

/** Tropfen als Polygon, Spitze oben (y < 0), mittig auf (0, 0). */
const dropPoly = (w, h) => element('tropfen', w, h)[0];
/** Kristall mit der langen Spitze oben (y < 0): beginnt oben, im Uhrzeigersinn, Schulter unten bei 20 % unter der Mitte. */
const kiteUp = (w, h) => [[0, -h / 2], [w / 2, 0.2 * h], [0, h / 2], [-w / 2, 0.2 * h]];
const dot = (cx, cy, r) => Array.from({ length: 24 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 12), cy + r * Math.sin((i * Math.PI) / 12)]);

// ---------------------------------------------------------------------------------------------------------------

export const GEMS = {
  label: 'Facettierte Rauten',
  aspect: { main: [0.95, 1.25], small: [0.85, 1.1] },
  variant: (rng) => ({ shape: rng.pick(['raute', 'kristall']), edge: rng.pick(['dot', 'gem', 'none']) }),
  draw(w, h, p, ctx) {
    // Stein mittig; Kristall mit der langen Spitze zur Spitze der Zeile (y = 0)
    const sh = h - 2 * Math.max(rim(ctx.sw), h * 0.04);
    const sw = Math.min(w * 0.64, sh * (p.shape === 'kristall' ? 0.62 : 0.84));
    const outer = p.shape === 'kristall' ? kiteUp(sw, sh) : rhombus(sw, sh);
    const frame = Math.max(0.6, ctx.sw * 1.2);
    const stone = move(gem(outer, frame), w / 2, h / 2);
    let edge = '';
    if (p.edge === 'dot') {
      const r = Math.min(Math.max(w * 0.05, ctx.sw * 0.8), (w - sw) / 2 - CLEAR);
      if (r >= 0.35) edge = fillPolys([dot(0, h / 2, r)]);
    } else if (p.edge === 'gem') {
      // kleine gefüllte Raute zwischen zwei Steinen, so groß, dass sie 0,35 mm frei bleibt
      const neigh = [...move([outer], w / 2, h / 2), ...move([outer], -w / 2, h / 2)];
      for (let f = 1; f > 0.3; f -= 0.1) {
        const q = move([rhombus((w - sw) * 0.8 * f, sh * 0.42 * f)], 0, h / 2);
        if (gapBetween(q, neigh) >= CLEAR) {
          edge = fillPolys(q);
          break;
        }
      }
    }
    return { body: fillPolys(stone), edge };
  },
};

export const CRYSTALS = {
  label: 'Kristall-Fransen',
  aspect: { main: [1.2, 1.6], small: [1, 1.3] },
  variant: (rng) => ({ short: rng.chance(0.7), stem: rng.chance(0.6), dot: rng.chance(0.5) }),
  draw(w, h, p, ctx) {
    // Kristall hängt an der Grundlinie (y = h): Krone unten an der Linie, lange Spitze nach y = 0
    const stem = p.stem ? Math.max(0.8, h * 0.08) : 0;
    const r = Math.max(0.4, w * 0.04);
    const dotH = p.dot ? 2 * r + 0.6 : 0;
    const one = (cw, ch) => {
      return gem(kiteUp(cw, ch), Math.max(0.6, ctx.sw * 1.1));
    };
    const draw = (cx, cw, ch) => {
      const yb = h - stem; // Unterkante (Krone) des Kristalls
      const polys = move(one(cw, ch), cx, yb - ch / 2);
      let s = '';
      if (stem) s += line(cx, h, cx, yb - Math.min(ch * 0.15, 0.5));
      if (p.dot && yb - ch - 0.6 - 2 * r >= 0) polys.push(dot(cx, yb - ch - 0.6 - r, r));
      return s + fillPolys(polys);
    };
    const H = h - stem - dotH - rim(ctx.sw);
    const body = draw(w / 2, w * 0.42, H);
    const edge = p.short ? draw(0, w * 0.3, H * 0.55) : '';
    return { body, edge };
  },
};

export const BOWLS = {
  label: 'Schalen-Bögen',
  aspect: { main: [0.45, 0.65], small: [0.4, 0.6] },
  variant: (rng) => ({ drop: rng.pick(['fill', 'line', 'none']), edge: rng.pick(['dot', 'spike', 'none']), inner: rng.chance(0.4), open: rng.pick(['linie', 'aussen']) }),
  draw(w, h, p, ctx) {
    const { sw } = ctx;
    // Treffpunkt: Lücke zwischen zwei Bögen, darin Punkt oder Spitze
    const rd = Math.max(sw * 0.9, Math.min(w * 0.045, h * 0.08));
    const gx = p.edge === 'none' ? sw * 0.8 + 0.2 : rd + sw / 2 + CLEAR + sw / 2;
    const top = Math.max(rd + sw / 2 + rim(sw), h * 0.22);
    const cx = w / 2;
    const rx = w / 2 - gx;
    // Boden: liegt auf der Grundlinie; kopfüber (zur Linie hin offen) hält er Abstand zur Nachbarzeile
    const foot = p.open === 'linie' ? rim(sw) + sw / 2 : sw / 2;
    const ry = h - top - foot;
    const arc = (ax, ay) => {
      const pts = [];
      for (let i = 0; i <= 48; i++) {
        const t = Math.PI - (Math.PI * i) / 48; // links oben → unten → rechts oben
        pts.push([cx + ax * Math.cos(t), top + ay * Math.sin(t)]);
      }
      return 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');
    };
    let body = path(arc(rx, ry));
    let bottom = h - foot - sw / 2; // innere Kante des Bodens
    if (p.inner) {
      const gi = sw * 1.5 + CLEAR;
      if (rx - gi > 1 && ry - gi > 1) {
        body += ctx.thin(path(arc(rx - gi, ry - gi)));
        bottom -= gi;
      }
    }
    if (p.drop !== 'none') {
      const by = bottom - CLEAR - sw;
      const ty = top + (by - top) * 0.2;
      const r = Math.min(rx * 0.22, (by - ty) * 0.3);
      if (by - ty > 1.2 && r > 0.4) body += path(dropPath(cx, ty, by, r), p.drop === 'fill');
    }
    let edge = '';
    if (p.edge === 'dot') edge = circle(0, top, rd);
    if (p.edge === 'spike') {
      const r = Math.max(0.35, gx - sw - CLEAR);
      edge = path(dropPath(0, Math.max(rim(sw) + sw / 2, top - (h - top) * 0.35), top + (h - top) * 0.35, Math.min(r, rd)), true);
    }
    // „zur Linie hin offen“: ganze Kachel kopfüber (Schalen hängen unter der Linie, Tropfen zeigt zur Linie)
    if (p.open === 'linie') {
      const flip = (x) => (x ? `<g transform="translate(0 ${n(h)}) scale(1 -1)">${x}</g>` : '');
      return { body: flip(body), edge: flip(edge) };
    }
    return { body, edge };
  },
};

export const ANTLER = {
  label: 'Geweih-Zweige',
  aspect: { main: [0.7, 1], small: [0.6, 0.85] },
  variant: (rng) => ({ tines: rng.int(1, 3), lean: rng.pick(['rechts', 'links']), both: rng.chance(0.4), fork: rng.chance(0.4), tipDot: rng.chance(0.3) }),
  draw(w, h, p, ctx) {
    const { sw } = ctx;
    const k = Math.max(1, Math.min(3, Math.round(p.tines)));
    const yl = p.both ? h / 2 : h - sw / 2;
    const room = (p.both ? h / 2 : h) - sw - 0.5; // Spitze hält Abstand zum Zeilenrand (Nachbarzeile)
    const dir = p.lean === 'links' ? -1 : 1;
    const polys = [];
    const rootW = Math.max(sw * 1.5, 0.7);
    const rTip = Math.max(0.35, sw * 0.7);
    const reach = Math.min((w / k) * 0.42, room * 0.45); // seitlicher Ausschlag der Zinke
    for (let i = 0; i < k; i++) {
      const up = !p.both || i % 2 === 0 ? -1 : 1; // -1: nach y = 0
      const x0 = ((i + 0.5) * w) / k - (dir * reach) / 2;
      const L = room - (p.tipDot ? 2 * rTip + 0.5 : 0);
      // Zinke: wächst steil aus der Linie und biegt oben zur Seite (wie eine Geweihstange)
      const at = (t) => [x0 + dir * reach * t ** 1.8, yl + up * L * t];
      const pts = Array.from({ length: 25 }, (_, j) => at(j / 24));
      polys.push(taperStroke(pts, (q) => rootW * (1 - q) ** 0.8, ['gerade', 'spitz']));
      if (p.fork) {
        // Nebenzinke ab 40 % der Länge, zur anderen Seite, halb so lang
        const s0 = at(0.4);
        const f = Array.from({ length: 15 }, (_, j) => {
          const t = j / 14;
          return [s0[0] - dir * reach * 0.55 * t ** 1.3, s0[1] + up * L * 0.42 * t];
        });
        polys.push(taperStroke(f, (q) => rootW * 0.7 * (1 - q) ** 0.8, ['gerade', 'spitz']));
      }
      if (p.tipDot) {
        const [ex, ey] = pts[24];
        const [px, py] = pts[22];
        const l = Math.hypot(ex - px, ey - py) || 1;
        const d = rTip + 0.5;
        polys.push(dot(ex + ((ex - px) / l) * d, ey + ((ey - py) / l) * d, rTip));
      }
    }
    return { body: line(0, yl, w, yl) + fillPolys(polys), edge: '' };
  },
};

export const CURLHEART = {
  label: 'Herz mit Locken',
  aspect: { main: [0.85, 1.05], small: [0.8, 1] },
  variant: (rng) => ({ edge: rng.pick(['dot', 'drop', 'none']) }),
  draw(w, h, p) {
    // Herz der Achse (Spitze unten) umgedreht: Spitze zur Spitze der Zeile
    // An der tatsächlichen Ausdehnung ausrichten: Spitze und Bögen halten Abstand zu den Nachbarzeilen
    const fit = (W, H) => {
      const q = move(element('herz', W, H), 0, 0, -1);
      const ys = q.flat().map(([, y]) => y);
      return { q, y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    const room = h - 2 * rim(0.5); // frei zu beiden Nachbarzeilen (keine schmale Hautritze an der Linie)
    let f = fit(w * 0.82, h * 0.9);
    if (f.y1 - f.y0 > room) f = fit(w * 0.82, (h * 0.9 * room) / (f.y1 - f.y0));
    const heart = move(f.q, w / 2, h - rim(0.5) - f.y1);
    let edge = '';
    if (p.edge !== 'none') {
      const neigh = [...heart, ...move(heart, -w, 0)];
      for (let f = 1; f > 0.3; f -= 0.08) {
        const q =
          p.edge === 'dot'
            ? [dot(0, h * 0.72, Math.max(0.4, w * 0.06 * f))]
            : [dropPoly(Math.max(0.8, w * 0.1 * f), Math.max(1.6, h * 0.36 * f)).map(([x, y]) => [x, y + h * 0.3])];
        if (gapBetween(q, neigh) >= CLEAR) {
          edge = fillPolys(q);
          break;
        }
      }
    }
    return { body: fillPolys(heart), edge };
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Mittelstück „Krone“ und Anhänger „Kette mit Kristall“

/**
 * Krone im Feld medW × medH (Grundlinie y = medH, Spitze nach y = 0), aus dem Endstück „Krone“: Spitze aus der Zeile,
 * facettierte Raute mit Tropfen-Zacken, Punkt, Tropfen und Strahl. p = { n, dots }.
 */
export function drawCrown(medW, medH, p = {}, sw = 0.5) {
  const t = { kind: 'krone', n: p.n ?? 7, dots: p.dots ?? 'aussen', size: 10 };
  const extent = (S) => {
    const { core, free } = drawTip({ ...t, size: S }, sw);
    const all = [...core, ...free].flat();
    return { core, free, len: Math.max(...all.map(([u]) => u)), wid: 2 * Math.max(...all.map(([, v]) => Math.abs(v))) };
  };
  let S = medH;
  for (let i = 0; i < 3; i++) {
    const e = extent(S);
    S *= Math.min((medH * 0.95) / e.len, (medW * 0.9) / e.wid);
  }
  const { core, free } = extent(S);
  const cx = medW / 2;
  // (u, v) → u nach oben ab der Grundlinie
  const map = (polys) => polys.map((q) => q.map(([u, v]) => [cx + v, medH - u]));
  return fillPolys([...map(core), ...map(free)]);
}

/** Anhänger: zwei Perlen und ein Kristall (Spitze unten), ab y0 nach unten. u = Grundmaß. → { svg, bottom } */
export function crystalPendant(cx, y0, u, sw) {
  const polys = [];
  let y = y0;
  for (const f of [0.12, 0.09]) {
    const r = Math.max(u * f, sw * 0.6, 0.4);
    y += 0.5;
    polys.push(dot(cx, y + r, r));
    y += 2 * r;
  }
  y += 0.5;
  const [cw, ch] = [Math.max(1.6, u * 0.55), Math.max(3, u * 1.2)];
  polys.push(...move(gem(kite(cw, ch), Math.max(0.6, sw * 1.1)), cx, y + ch / 2));
  return { svg: fillPolys(polys), bottom: y + ch };
}
