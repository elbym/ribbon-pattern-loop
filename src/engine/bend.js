// Kegelform: biegt ein fertiges, gerades Band zum Bogen (Schablone für Oberschenkel, Unterarm …).
//
// Maße: Umfang oben = Bandlänge (gilt bei y = 0), Umfang unten = lower, Abstand der beiden Messstellen = dist.
// Abgewickelt ist das ein Kreisringstück: Radius der Oberkante R = L · dist / (L − lower), Winkel L / R.
// Ist lower größer als L, wird R negativ und der Bogen öffnet sich in die andere Richtung (gleiche Formel).
//
// Arbeitet auf dem SVG-Text ohne DOM: Transformationen werden aufgelöst, Pfadpunkte umgerechnet. Kreise bleiben
// Kreise, Linienstärken bleiben gleich. Unbekannte Elemente oder Befehle werfen einen Fehler statt falsch zu zeichnen.

import { n } from './svg.js';

const STEP = 4; // mm: so lang darf ein Kurvenstück höchstens sein, bevor es geteilt wird

const mul = ([a, b, c, d, e, f], [A, B, C, D, E, F]) => [
  a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f,
];
const apply = ([a, b, c, d, e, f], [x, y]) => [a * x + c * y + e, b * x + d * y + f];

function matrix(transform) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, name, args] of transform.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = args.trim().split(/[\s,]+/).map(Number);
    if (name === 'translate') m = mul(m, [1, 0, 0, 1, v[0], v[1] || 0]);
    else if (name === 'scale') m = mul(m, [v[0], 0, 0, v[1] ?? v[0], 0, 0]);
    else if (name === 'matrix') m = mul(m, v);
    else if (name === 'rotate') {
      const t = (v[0] * Math.PI) / 180;
      const [cx, cy] = [v[1] || 0, v[2] || 0];
      m = mul(mul(mul(m, [1, 0, 0, 1, cx, cy]), [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else throw new Error(`Kegelform: unbekannte Transformation ${name}`);
  }
  return m;
}

const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const asCubic = (p, q) => [p, lerp(p, q, 1 / 3), lerp(p, q, 2 / 3), q];

/** Ellipsenbogen (SVG-Befehl A) als Kubikstücke, siehe SVG-Spezifikation F.6.5. */
function arcCubics(p, rx, ry, deg, large, sweep, q) {
  if (!rx || !ry || (p[0] === q[0] && p[1] === q[1])) return [asCubic(p, q)];
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const phi = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(p[0] - q[0]) / 2, (p[1] - q[1]) / 2];
  const [x1, y1] = [c * dx + s * dy, c * dy - s * dx];
  const grow = Math.sqrt(Math.max(1, (x1 / rx) ** 2 + (y1 / ry) ** 2));
  rx *= grow;
  ry *= grow;
  const den = (rx * y1) ** 2 + (ry * x1) ** 2;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 - den) / den);
  const [u, v] = [(k * rx * y1) / ry, (-k * ry * x1) / rx];
  const [cx, cy] = [c * u - s * v + (p[0] + q[0]) / 2, s * u + c * v + (p[1] + q[1]) / 2];
  const a0 = Math.atan2((y1 - v) / ry, (x1 - u) / rx);
  let da = Math.atan2((-y1 - v) / ry, (-x1 - u) / rx) - a0;
  if (sweep && da < 0) da += 2 * Math.PI;
  if (!sweep && da > 0) da -= 2 * Math.PI;
  const parts = Math.ceil(Math.abs(da) / (Math.PI / 4) - 1e-9) || 1;
  const d = da / parts;
  const h = (4 / 3) * Math.tan(d / 4);
  const at = (x, y) => [cx + c * rx * x - s * ry * y, cy + s * rx * x + c * ry * y];
  return Array.from({ length: parts }, (_, i) => {
    const [a, b] = [a0 + i * d, a0 + (i + 1) * d];
    return [
      at(Math.cos(a), Math.sin(a)), at(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)),
      at(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)), at(Math.cos(b), Math.sin(b)),
    ];
  });
}

const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, A: 7, Z: 0 };

/** Pfad umrechnen: alles wird zu kurzen Kubikkurven, deren Kontrollpunkte f abbildet. */
function bendPath(d, f) {
  const out = [];
  const P = (p) => f(p).map(n).join(' ');
  let cur = [0, 0];
  let start = cur;
  const emit = ([a, b, c, e]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]) + Math.hypot(e[0] - c[0], e[1] - c[1]);
    if (len > STEP) {
      const [ab, bc, ce] = [lerp(a, b, 0.5), lerp(b, c, 0.5), lerp(c, e, 0.5)];
      const [l, r] = [lerp(ab, bc, 0.5), lerp(bc, ce, 0.5)];
      const m = lerp(l, r, 0.5);
      emit([a, ab, l, m]);
      emit([m, r, ce, e]);
    } else out.push(`C${P(b)} ${P(c)} ${P(e)}`);
  };
  const to = (q) => {
    if (Math.hypot(q[0] - cur[0], q[1] - cur[1]) > 1e-9) emit(asCubic(cur, q));
    cur = q;
  };
  for (const [, cmd, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const size = ARGS[cmd];
    if (size === undefined) throw new Error(`Kegelform: unbekannter Pfadbefehl ${cmd}`);
    const v = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    if (cmd === 'Z') {
      to(start);
      out.push('Z');
      continue;
    }
    for (let i = 0; i < v.length; i += size) {
      const a = v.slice(i, i + size);
      if (cmd === 'M' && i === 0) {
        cur = start = a;
        out.push('M' + P(a));
      } else if (cmd === 'M' || cmd === 'L') to(a);
      else if (cmd === 'H') to([a[0], cur[1]]);
      else if (cmd === 'V') to([cur[0], a[0]]);
      else if (cmd === 'C') {
        emit([cur, a.slice(0, 2), a.slice(2, 4), a.slice(4)]);
        cur = a.slice(4);
      } else if (cmd === 'Q') {
        const [c, e] = [a.slice(0, 2), a.slice(2)];
        emit([cur, lerp(cur, c, 2 / 3), lerp(e, c, 2 / 3), e]);
        cur = e;
      } else {
        const e = a.slice(5);
        arcCubics(cur, a[0], a[1], a[2], a[3], a[4], e).forEach(emit);
        cur = e;
      }
    }
  }
  return out.join('');
}

/** Abbildung gerades Band -> Kreisringstück, Mitte des Bandes bleibt stehen. */
export function coneMap(L, lower, dist) {
  const R = (L * dist) / (L - lower);
  return {
    R,
    angle: Math.abs(L / R),
    map: ([x, y]) => {
      const t = (x - L / 2) / R;
      return [L / 2 + (R - y) * Math.sin(t), R - (R - y) * Math.cos(t)];
    },
  };
}

/**
 * @param {{ svg, width, height }} band  Ergebnis von render()
 * @param {{ lower: number, dist: number }} o  Umfang unten und Abstand der Messstellen in mm
 * @returns {{ svg, width, height }} gebogenes Band; null, wenn die Maße keinen brauchbaren Bogen ergeben
 */
export function bend(band, { lower, dist }) {
  const L = band.width;
  if (Math.abs(L - lower) < 0.5) return band;
  const { R, angle, map } = coneMap(L, lower, dist);
  const [y0, H] = band.svg.match(/viewBox="0 (\S+) \S+ (\S+)"/).slice(1).map(Number);
  // Der Bogen darf sich nicht schließen und muss innen noch Platz haben
  if (angle > 5.5 || Math.min(Math.abs(R - y0), Math.abs(R - y0 - H)) < H * 0.25 || (R - y0) * (R - y0 - H) <= 0) return null;
  return bendWith(band, map, ` umfang_unten=${lower}mm messabstand=${dist}mm`);
}

/**
 * Biegt ein gerades Band mit einer beliebigen Abbildung map([x, y]) → [x, y] (Kegelform, Leitkurve).
 * note wird an <desc> angehängt. extent: x-Bereich, der in die Maße eingeht (Standard: das Band selbst; größer, wenn
 * außerhalb des Ausschnitts noch etwas gezeichnet ist, z. B. Spitzen an den Enden).
 */
export function bendWith(band, map, note = '', [ex0, ex1] = [0, band.width]) {
  const L = band.width;
  const [y0, H] = band.svg.match(/viewBox="\S+ (\S+) \S+ (\S+)"/).slice(1).map(Number);
  const outline = `M0 ${y0}H${L}V${y0 + H}H0Z`;
  const edge = [];
  for (let i = 0; i <= 200; i++) {
    const x = ex0 + ((ex1 - ex0) * i) / 200;
    edge.push(map([x, y0]), map([x, y0 + H]));
  }
  const xs = edge.map((p) => p[0]);
  const ys = edge.map((p) => p[1]);
  const [bx, by] = [Math.min(...xs), Math.min(...ys)];
  const [bw, bh] = [Math.max(...xs) - bx, Math.max(...ys) - by];

  const stack = [[1, 0, 0, 1, 0, 0]];
  const attr = (s, k) => s.match(new RegExp(` ${k}="([^"]*)"`))?.[1];
  const drop = (s, ...keys) => keys.reduce((a, k) => a.replace(new RegExp(` ${k}="[^"]*"`), ''), s);
  const inner = band.svg
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>$/, '')
    .replace(/<desc>.*?<\/desc><defs>.*?<\/defs>/s, '')
    .replace(/<(\/?)(\w+)([^>]*?)(\/?)>/g, (all, close, tag, rest) => {
      const top = stack[stack.length - 1];
      if (tag === 'g') {
        if (close) stack.pop();
        else stack.push(attr(rest, 'transform') ? mul(top, matrix(attr(rest, 'transform'))) : top);
        return close ? all : `<g${drop(rest, 'transform')}>`;
      }
      const m = attr(rest, 'transform') ? mul(top, matrix(attr(rest, 'transform'))) : top;
      const f = (p) => map(apply(m, p));
      const num = (k) => Number(attr(rest, k) || 0);
      if (tag === 'circle') {
        const [x, y] = f([num('cx'), num('cy')]);
        const r = num('r') * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
        return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"${drop(rest, 'cx', 'cy', 'r', 'transform')}/>`;
      }
      let d;
      let keep;
      if (tag === 'path') {
        d = attr(rest, 'd');
        keep = drop(rest, 'd', 'transform');
      } else if (tag === 'rect') {
        const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(num);
        d = `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
        keep = drop(rest, 'x', 'y', 'width', 'height', 'transform');
      } else if (tag === 'ellipse') {
        const [x, y, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map(num);
        d = `M${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}A${rx} ${ry} 0 0 1 ${x - rx} ${y}Z`;
        keep = drop(rest, 'cx', 'cy', 'rx', 'ry', 'transform');
      } else throw new Error(`Kegelform: unbekanntes Element ${tag}`);
      return `<path d="${bendPath(d, f)}"${keep}/>`;
    });

  const desc = band.svg.match(/<desc>(.*?)<\/desc>/s)[1] + note;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(bw)}mm" height="${n(bh)}mm" viewBox="${n(bx)} ${n(by)} ${n(bw)} ${n(bh)}">` +
    `<desc>${desc}</desc><defs><clipPath id="band"><path d="${bendPath(outline, map)}"/></clipPath></defs>${inner}</svg>`;
  return { ...band, svg, width: bw, height: bh };
}
