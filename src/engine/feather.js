// Pfauenfeder: EINE Geometrie für zwei Verwendungen.
//   PEACOCK         Motiv-Kachel fürs Band (Schaft gerade, auf die Kachel begrenzt)
//   renderFeather() einzelne, filigrane Feder als eigenes SVG (Reiter "Einzelfeder")
//
// Aufbau: Schaft (Mittellinie nach Bogenlänge) -> Auge am Ende -> Äste.
// Äste wachsen schrittweise und enden, bevor sie einem anderen Ast oder dem Auge näher als `gap`
// kommen (Punktraster). So laufen auch dichte Federn beim Stechen nicht zu.

import { createRng } from './rng.js';
import { drawPlume, plumeVariant, LOOKS } from './plume.js';
import { n, path } from './svg.js';
import { smoothPath, resample, stipple, pointInPoly } from './geom.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => t * t * (3 - 2 * t);
/** Kleinster lichter Abstand zwischen zwei Linien in mm. */
const CLEAR = 0.3;
/** Punkt ohne Kontur: r ist der echte Radius, sonst käme die halbe Strichstärke dazu. */
const dot = (x, y, r) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#000" stroke="none"/>`;

/** Würfelt die Variante einer Feder (reine Daten, unabhängig von Maßen). */
export function featherVariant(rng) {
  return {
    seed: rng.int(1, 999999),
    tip: rng.range(0.3, 0.62), //       wie spitz das Auge unten zuläuft
    tall: rng.range(1.22, 1.5), //      Höhe/Breite des Auges
    band: rng.pick(['rays', 'pearls', 'scales']), // Füllung des äußeren Augenrings
    core: rng.pick(['heart', 'heart', 'drop']),
    hole: rng.chance(0.6), //           Aussparung im schwarzen Kern
    angle: rng.range(0.75, 0.98), //    Abgangswinkel der Äste (rad)
    bend: rng.range(0.25, 0.6), //      Krümmung der Äste zur Spitze hin
    ragged: rng.range(0.05, 0.16), //   Unregelmäßigkeit der Astlängen
    sway: rng.range(-0.35, 0.35), //    Gegenschwung im Schaft (S-Form)
  };
}

/** Punktraster für Mindestabstände; `id` = Linie, zu der ein Punkt gehört. */
function spacingGrid(gap) {
  const map = new Map();
  const key = (x, y) => Math.floor(x / gap) + ':' + Math.floor(y / gap);
  return {
    add(x, y, id) {
      const k = key(x, y);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push([x, y, id]);
    },
    free(x, y, id, { d = gap, eye = true } = {}) {
      const m = Math.ceil(d / gap);
      for (let i = -m; i <= m; i++)
        for (let j = -m; j <= m; j++)
          for (const [qx, qy, q] of map.get(key(x + i * gap, y + j * gap)) || [])
            if (q !== id && (eye || q !== 'eye') && Math.hypot(qx - x, qy - y) < d) return false;
      return true;
    },
  };
}

/** Augenumriss im lokalen System: v zeigt zur Federspitze, unten spitz zulaufend. */
function eyePts(rx, ry, tip, steps = 72) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const a = (TAU * i) / steps; // 0 = oben, im Uhrzeigersinn
    const c = Math.cos(a);
    const low = Math.max(0, -c);
    out.push([rx * Math.sin(a) * (1 - tip * low * low), ry * c * (c < 0 ? 1 + tip * 0.55 : 1)]);
  }
  return out;
}

/** Schwarzer Kern: Ellipse mit Kerbe unten (Herz/Niere) oder Tropfen. */
function corePts(rx, ry, kind, tip) {
  if (kind === 'drop') return eyePts(rx, ry, tip);
  return eyePts(rx, ry, 0).map(([u, v], i, a) => {
    const d = Math.abs((TAU * i) / a.length - Math.PI);
    return [u, v + ry * 0.75 * Math.exp((-d * d) / 0.12)];
  });
}

/**
 * Zeichnet eine Feder.
 * @param {object} o
 * @param {number} o.x, o.y     Fußpunkt des Schafts (mm)
 * @param {number} o.L          Länge Fuß -> Augenmitte
 * @param {number} o.rx         halbe Augenbreite
 * @param {number} o.width      Länge der längsten Äste
 * @param {number} o.curve      Gesamtbiegung des Schafts in rad
 * @param {number} o.sw         kräftige Linie, o.thinW feine Linie
 * @param {number} o.gap        Achsabstand der Äste (wird auf das Tattoo-Minimum angehoben)
 * @param {Array}  [o.bounds]   [xMin, xMax, yMin, yMax]: Äste enden davor
 * @param {boolean} [o.halo]    Begleitlinie um das Auge
 * @param {string} [o.haloStyle] 'line' | 'dots'
 * @param {boolean} [o.pearls]  Punkte an den Astspitzen
 * @param {object} p            featherVariant()
 * @returns {{ body, regions, bbox }}
 */
export function drawFeather({ x, y, L, rx, width, curve = 0, sw, thinW, gap, bounds, halo, haloStyle = 'line', pearls }, p) {
  const rng = createRng(p.seed);
  const fine = []; // dünne Linien
  const bold = []; // kräftige Konturen und Flächen
  const min = thinW + CLEAR;
  gap = Math.max(gap, min);
  const bbox = [Infinity, -Infinity, Infinity, -Infinity];
  const see = (pts, r = sw / 2) => {
    for (const [a, b] of pts) {
      bbox[0] = Math.min(bbox[0], a - r); bbox[1] = Math.max(bbox[1], a + r);
      bbox[2] = Math.min(bbox[2], b - r); bbox[3] = Math.max(bbox[3], b + r);
    }
    return pts;
  };

  // Fuß des Auges als Anteil der Schaftlänge. Ab dort läuft der Schaft gerade, damit er mittig ins Auge trifft.
  const ry = rx * p.tall;
  const wreathF = halo ? 1 + Math.max(sw * 2.2, min * 1.4, rx * 0.12) / rx : 1;
  const low = ry * (1 + p.tip * 0.55); // Augenmitte -> unterster Punkt
  const sEnd = 1 - (low * wreathF) / L;

  // --- Schaft: Richtung th (0 = nach oben) aufintegrieren
  const N = 240;
  const spine = [];
  let px = x;
  let py = y;
  for (let i = 0; i <= N; i++) {
    const s = Math.min(1, i / N / sEnd);
    const th = curve * (s * s - 0.25) + curve * p.sway * Math.sin(TAU * s);
    spine.push([px, py, th]);
    px += (Math.sin(th) * L) / N;
    py -= (Math.cos(th) * L) / N;
  }
  const at = (s) => spine[clamp(Math.round(s * N), 0, N)];
  const [ex, ey, eth] = spine[N];
  const ca = Math.cos(eth);
  const sa = Math.sin(eth);
  const loc = ([u, v]) => [ex + u * ca + v * sa, ey + u * sa - v * ca];

  // --- Auge
  const ring = (f) => eyePts(rx * f, ry * f, p.tip).map(loc);
  const outer = ring(1);
  bold.push(path(smoothPath(see(outer), true)));
  if (halo) {
    const h = ring(wreathF);
    const closed = see([...h, h[0]]);
    if (haloStyle === 'dots') {
      const r = Math.max(thinW * 0.75, 0.18);
      bold.push(resample(closed, Math.max(r * 3.4, 2 * r + CLEAR)).map(([a, b]) => dot(a, b, r)).join(''));
    } else fine.push(path(smoothPath(h, true)));
  }

  // Ringe und Kern: kleine Augen bekommen weniger Ebenen
  const regions = [];
  const roomy = rx * 0.14 - sw / 2 - CLEAR >= 0.2; // passt eine Füllung in den äußeren Ring?
  const f1 = p.ring ?? 0.72;
  const f2 = Math.max(f1 - 0.22, (p.coreSize ?? 0.36) + 0.08);
  if (rx > 5 * min) {
    fine.push(path(smoothPath(ring(f1), true)));
    if (roomy && p.band !== 'none') {
      const a = ring(0.985);
      const b = ring(f1 + 0.015);
      if (p.band === 'rays') {
        const A = [...a, a[0]];
        const B = [...b, b[0]];
        let last = null;
        for (let i = 0; i < 72 * 6; i++) {
          const k = Math.floor(i / 6);
          const t = (i % 6) / 6;
          const P = [lerp(B[k][0], B[k + 1][0], t), lerp(B[k][1], B[k + 1][1], t)];
          const Q = [lerp(A[k][0], A[k + 1][0], t), lerp(A[k][1], A[k + 1][1], t)];
          if (last && Math.hypot(P[0] - last[0], P[1] - last[1]) < min * 1.25) continue;
          if (last && i > 420 && Math.hypot(P[0] - B[0][0], P[1] - B[0][1]) < min * 1.25) continue;
          last = P;
          const len = 0.55 + 0.3 * (k % 2);
          fine.push(path(smoothPath([P, [lerp(P[0], Q[0], len), lerp(P[1], Q[1], len)]])));
        }
      } else {
        const mid = ring((1 + f1) / 2);
        const M = [...mid, mid[0]];
        const r = rx * (1 - f1) * 0.5;
        const total = M.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - M[i - 1][0], q[1] - M[i - 1][1]) : 0), 0);
        if (p.band === 'pearls') {
          const rr = clamp(r * 0.5, 0.2, r - sw / 2 - CLEAR);
          const k = Math.floor(total / (rr * 2 + Math.max(CLEAR * 1.5, rr * 0.9)));
          for (const [u, v] of resample(M, total / k)) bold.push(dot(u, v, rr));
        } else {
          // Schuppen: Bögen vom inneren Ring nach außen
          const C = [...b, b[0]];
          const tl = C.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - C[i - 1][0], q[1] - C[i - 1][1]) : 0), 0);
          const k = Math.max(8, Math.round(tl / (r * 1.9)));
          const feet = resample(C, tl / k);
          feet.forEach((q, i) => {
            const z = feet[(i + 1) % feet.length];
            const m = [(q[0] + z[0]) / 2, (q[1] + z[1]) / 2];
            const dx = z[0] - q[0];
            const dy = z[1] - q[1];
            const l = Math.hypot(dx, dy) || 1;
            const o = [(dy / l) * r * 1.9, (-dx / l) * r * 1.9];
            fine.push(`<path d="M${n(q[0])} ${n(q[1])}Q${n(m[0] + o[0])} ${n(m[1] + o[1])} ${n(z[0])} ${n(z[1])}"/>`);
          });
        }
      }
    }
    if (rx * (f1 - f2) > 1.6 * min) {
      fine.push(path(smoothPath(ring(f2), true)));
      regions.push({ poly: ring(f1), holes: [ring(f2)], grad: [...ring(f1), ring(f1)[0]] });
    }
  }
  const cf = rx > 5 * min ? p.coreSize ?? 0.36 : 0.5;
  const core = corePts(rx * cf, ry * cf, p.core, p.tip).map(loc);
  let d = smoothPath(core, true);
  // Aussparung als Loch in EINEM Pfad (evenodd) – keine weiße Fläche auf Schwarz
  const hr = rx * cf * 0.3;
  if (p.hole && hr > 0.45) d += smoothPath(eyePts(hr, hr * 1.15, 0, 16).map(([u, v]) => loc([u, v + ry * cf * 0.42])), true);
  bold.push(`<path d="${d}" fill="#000" fill-rule="evenodd" stroke="none"/>`);

  // --- Äste
  const grid = spacingGrid(gap);
  const wreath = ring(wreathF);
  const stop = [...wreath, wreath[0]];
  for (const [a, b] of resample(stop, min * 0.4)) grid.add(a, b, 'eye');
  const tips = [];
  const ds = Math.min(0.25, gap * 0.4);
  let id = 0;

  /** Ast ab (bx, by) in Richtung th; side = ±1 (Krümmung zur Federspitze). */
  const barb = (bx, by, th, side, len, { grace = gap * 1.3, minLen = gap * 2, loose = 0, eye = true } = {}) => {
    const me = ++id;
    const pts = [[bx, by]];
    const steps = Math.ceil(len / ds);
    let a = bx;
    let b = by;
    const wob = loose * (rng.next() - 0.5);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const dir = th - side * p.bend * t + wob * Math.sin(t * 5);
      a += Math.sin(dir) * ds;
      b -= Math.cos(dir) * ds;
      if (bounds && (a < bounds[0] || a > bounds[1] || b < bounds[2] || b > bounds[3])) break;
      if (pointInPoly(a, b, wreath)) break;
      if (i * ds > grace && !grid.free(a, b, me, { eye })) break;
      pts.push([a, b]);
    }
    const reach = (pts.length - 1) * ds;
    if (reach < minLen) return false;
    for (const [u, v] of pts) grid.add(u, v, me);
    const every = Math.max(1, Math.round(clamp(reach / 8, 0.6, 3) / ds));
    const thinned = pts.filter((_, i) => i % every === 0 && i < pts.length - every / 2);
    thinned.push(pts[pts.length - 1]);
    fine.push(path(smoothPath(see(thinned, thinW / 2))));
    if (reach > len * 0.8) tips.push([pts[pts.length - 1], pts[pts.length - 2], me]);
    return true;
  };

  // Längenprofil: unten kurz, zur Mitte voll. Wenige "Windlücken" lassen die Fahne natürlich wirken.
  const phase = rng.range(0, TAU);
  const ragged = (s, side) =>
    1 - p.ragged * (0.5 + 0.5 * Math.sin(s * 23 + phase + side)) - p.ragged * 0.7 * rng.next();
  const quillW = (s) => (p.quill ?? 1) * lerp(Math.max(sw * 1.4, Math.min(L * 0.0065, 1)), sw * 0.6, s);
  const from = p.bare ?? 0.13;
  const step = gap / Math.sin(p.angle) / L;
  for (const side of [-1, 1]) {
    // Erst jeden 4. Ast in voller Länge, dann die dazwischen: verteilt lange und kurze Äste gleichmäßig
    const roots = [];
    for (let s = sEnd - step * 0.5; s > from; s -= step) roots.push(s);
    const order = [0, 2, 1, 3].flatMap((k) => roots.filter((_, i) => i % 4 === k));
    for (const s of order) {
      const [qx, qy, th] = at(s);
      const t = (s - from) / (sEnd - from);
      const len = width * lerp(0.3, 1, smooth(clamp(t * 1.5, 0, 1))) * ragged(s, side);
      barb(qx, qy, th + side * p.angle, side, len, { grace: gap * 1.6, loose: lerp(0.9, 0.12, clamp(t * 2.5, 0, 1)) });
    }
  }
  // Strahlenkranz um das Auge: unten tangential wie die Äste, oben radial
  const ringPts = resample(stop, gap * 0.98);
  const rays = ringPts.map((q, i) => {
    const prev = ringPts[(i + ringPts.length - 1) % ringPts.length];
    const next = ringPts[(i + 1) % ringPts.length];
    const u = (q[0] - ex) * ca + (q[1] - ey) * sa;
    const v = (q[0] - ex) * sa - (q[1] - ey) * ca;
    const nrm = Math.atan2(next[1] - prev[1], next[0] - prev[0]); // Kontur läuft im Uhrzeigersinn -> Normale nach außen
    let rel = nrm - eth;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel)); // 0 = zur Spitze
    const side = Math.sign(u) || 1;
    const out = Math.abs(rel);
    const launch = side * Math.min(out * 0.8, p.angle);
    return { q, launch, side, up: clamp((v / ry + 1) / 2, 0, 1), out };
  });
  for (const r of rays) {
    if (r.up < 0.04) continue;
    const len = width * lerp(0.95, 0.5, smooth(r.up)) * ragged(r.up, r.side);
    const a = eth + r.launch;
    const off = min * 0.9;
    const bx = r.q[0] + Math.sin(a) * off;
    const by = r.q[1] - Math.cos(a) * off;
    const centre = Math.min(1, Math.abs(r.launch) / 0.5); // in der Mitte gerade
    barb(bx, by, a, r.side * centre, len, { grace: 0, eye: false });
  }
  // Zwischenäste füllen, wo der Kranz nach außen auseinanderläuft
  for (const k of [0.3, 0.55]) {
    rays.forEach((r, i) => {
      const z = rays[(i + 1) % rays.length];
      if (r.up < 0.04 || z.side !== r.side) return;
      const a = eth + (r.launch + z.launch) / 2;
      const len = width * lerp(0.95, 0.5, smooth(r.up));
      const m = [(r.q[0] + z.q[0]) / 2, (r.q[1] + z.q[1]) / 2];
      const bend = r.side * p.bend * k * 0.5 * Math.min(1, Math.abs(r.launch) / 0.5);
      barb(m[0] + Math.sin(a - bend) * len * k, m[1] - Math.cos(a - bend) * len * k, a - bend, r.side * 0.6, len * (0.9 - k), { grace: 0, minLen: Math.max(gap * 2, len * 0.2) });
    });
  }

  // --- Perlen an den Astspitzen
  if (pearls) {
    const r = Math.max(thinW * 1.2, 0.3);
    for (const [[a, b], [a0, b0], me] of tips) {
      const l = Math.hypot(a - a0, b - b0) || 1;
      const q = [a + ((a - a0) / l) * (r + CLEAR), b + ((b - b0) / l) * (r + CLEAR)];
      if (bounds && (q[0] - r < bounds[0] || q[0] + r > bounds[1] || q[1] - r < bounds[2])) continue;
      if (!grid.free(q[0], q[1], -1, { d: r + CLEAR * 0.9 })) continue;
      if (!grid.free(q[0], q[1], me, { d: r * 2 + CLEAR })) continue;
      grid.add(q[0], q[1], 'pearl' + me);
      see([q], r);
      bold.push(dot(q[0], q[1], r));
    }
  }

  // --- Schaft als gefüllte, zur Spitze schmaler werdende Fläche; Kiel unten spitz
  const left = [];
  const right = [];
  for (let i = 0; i <= 40; i++) {
    const s = (i / 40) * (1 - low / L);
    const [qx, qy, th] = at(s);
    const hw = (quillW(s) / 2) * Math.min(1, 0.25 + s * 12);
    left.push([qx - Math.cos(th) * hw, qy - Math.sin(th) * hw]);
    right.push([qx + Math.cos(th) * hw, qy + Math.sin(th) * hw]);
  }
  see(left);
  bold.push(`<path d="${smoothPath(left)}L${smoothPath(right.reverse()).slice(1)}Z" fill="#000" stroke="none"/>`);

  return { fine: fine.join(''), bold: bold.join(''), regions, bbox };
}

/** Punktschattierung der Augenringe als SVG. */
const shade = (regions, seed, thinW) => {
  const r = Math.max(thinW * 0.6, 0.2);
  return regions
    .flatMap((reg) => stipple(reg, { seed, r, clear: thinW / 2 + r + CLEAR }))
    .map(([a, b]) => dot(a, b, r))
    .join('');
};

/** Motiv-Kachel fürs Band. Schnittstelle siehe motifs.js. */
export const PEACOCK = {
  label: 'Pfauenfeder',
  organic: true,
  aspect: { main: [1.5, 1.85], small: [1.3, 1.6] },
  fillerM: [2, 3],
  variant: (rng) => featherVariant(rng),
  draw(w, h, p, ctx) {
    const big = Math.min(w, h) >= 8;
    const rx = w * (big ? 0.21 : 0.24);
    const ey = h * (big ? 0.34 : 0.36);
    const f = drawFeather({
      x: w / 2, y: h, L: h - ey, rx, width: w * 0.62, sw: ctx.sw, thinW: ctx.thinW,
      gap: Math.max(ctx.thinW + 0.45, w * 0.042),
      bounds: [ctx.thinW / 2 + 0.2, w - ctx.thinW / 2 - 0.2, ctx.thinW, h - ctx.sw],
      halo: ctx.echoGap > 0, haloStyle: ctx.echoStyle,
    }, p);
    const thin = `<g stroke-width="${n(ctx.thinW)}">${f.fine}</g>`;
    // Schattierung hier statt über `regions`: die Punkte des Renderers erben die Kontur und laufen im engen Ring zusammen
    return { body: thin + f.bold + (ctx.dotwork ? shade(f.regions, p.seed, ctx.thinW) : ''), edge: '' };
  },
};

/** Regler der Einzelfeder: Grenzen gelten für Oberfläche und URL-Hash. */
export const FEATHER_PARAMS = {
  length: { min: 40, max: 400, def: 150 }, //     Gesamtlänge in mm (ungefähr, siehe Maßanzeige)
  stroke: { min: 0.2, max: 0.8, def: 0.25 }, //   Linienstärke in mm
  curve: { min: -100, max: 100, def: 45 }, //     Schwung, Vorzeichen = Richtung
  width: { min: 10, max: 100, def: 55 }, //       Breite der Fahne
  density: { min: 0, max: 100, def: 75 }, //      Dichte der Äste
  eye: { min: 0, max: 100, def: 50 }, //          Größe des Auges
};

/** Einzelne Feder als eigenständiges SVG in Millimetern. */
export function renderFeather({ seed, look = 'natur', dotwork = true, pearls = false, parts = null, ...o }) {
  if (!Object.hasOwn(LOOKS, look)) look = 'natur';
  const v = {};
  for (const [k, r] of Object.entries(FEATHER_PARAMS)) v[k] = Number.isFinite(o[k]) ? clamp(o[k], r.min, r.max) : r.def;
  const p = parts || lookVariant(look, seed);
  const sw = v.stroke;
  const len = v.length;
  const info = `Pfauenfeder seed=${seed} look=${look} laenge=${len}mm linie=${sw}mm schwung=${v.curve} breite=${v.width} dichte=${v.density} auge=${v.eye} punkte=${dotwork} perlen=${pearls}${parts ? ' bausteine=' + JSON.stringify(parts) : ''}`;
  if (look !== 'klassisch') {
    const f = drawPlume({
      length: len, rx: len * lerp(0.06, 0.135, v.eye / 100), reach: len * lerp(0.1, 0.36, v.width / 100),
      curve: (v.curve / 100) * 1.1, sw, gap: (sw + CLEAR) * lerp(2.6, 1, Math.sqrt(v.density / 100)), dotwork,
    }, p, look);
    return featherSvg(`${f.lines}</g><g>${f.fills}`, f.bbox, sw, info);
  }
  const rx = len * lerp(0.05, 0.105, v.eye / 100);
  const barbLen = len * lerp(0.08, 0.34, v.width / 100);
  const L = Math.max(len * 0.5, len - rx * p.tall - barbLen * 0.5);
  const f = drawFeather({
    x: 0, y: 0, L, rx, width: barbLen, curve: (v.curve / 100) * 1.5, sw: sw * 1.5, thinW: sw,
    gap: (sw + CLEAR) * lerp(3.2, 1, v.density / 100), pearls,
  }, p);
  const dots = dotwork ? shade(f.regions, seed + 7, sw) : '';
  return featherSvg(`${f.fine}<g stroke-width="${n(sw * 1.5)}">${f.bold}</g>${dots}`, f.bbox, sw, info);
}

/** Gewürfelte Bausteine eines Looks (Startpunkt für den Baukasten). */
export const lookVariant = (look, seed) => ({
  ...(look === 'klassisch' ? featherVariant(createRng(seed)) : plumeVariant(look, createRng(seed))),
  ...lookExtras(look, createRng(seed * 7919 + 17)),
});

/**
 * Bausteine, die ein Look früher fest vorgab. Eigener Zufallsstrom, damit die übrigen Werte einer Nummer
 * gleich bleiben. Meist bleibt der typische Wert des Looks (keep), sonst etwas anderes – so bleibt der Look erkennbar.
 */
function lookExtras(look, rng) {
  const keep = (def, others, k = 0.6) => (rng.chance(k) ? def : rng.pick(others));
  const quill = rng.range(0.8, 1.5);
  if (look === 'klassisch')
    return { coreSize: rng.range(0.3, 0.42), ring: rng.range(0.66, 0.8), bare: rng.range(0.08, 0.2), quill };
  const x = { quill, shade: rng.range(0.45, 0.95), spread: rng.range(0.85, 1.2) };
  if (look === 'ornament')
    return {
      ...x, core: keep('drop', ['heart', 'iris']), inner: keep(true, [false], 0.7), petalShape: keep('pointed', ['round']),
      fill: keep('dots', ['lines'], 0.7), double: keep(true, [false], 0.7), tails: keep(true, [false], 0.7),
      tipDots: keep(true, [false], 0.7), symmetric: true,
    };
  if (look === 'locken')
    return {
      ...x, core: keep('iris', ['heart', 'drop']), rows: keep(0, [1, 2]), inner: keep(false, [true]),
      petals: rng.int(16, 30), petalShape: keep('round', ['pointed']), fill: keep('lines', ['dots']), double: keep(false, [true], 0.75),
      tipDots: keep(false, [true]), buds: keep(false, [true], 0.75), pendant: keep('none', ['chain', 'drop'], 0.75),
    };
  return {
    ...x, core: keep('heart', ['drop', 'iris']), rows: keep(1, [0, 2]), inner: keep(false, [true]),
    petalShape: keep('round', ['pointed']), fill: keep('dots', ['lines'], 0.7), double: keep(false, [true], 0.75),
    tails: keep(true, [false], 0.7), tipDots: keep(false, [true]), buds: keep(false, [true], 0.75),
    pendant: keep('none', ['chain', 'drop'], 0.75), symmetric: keep(false, [true], 0.8),
  };
}

/** Gewürfelte Form-Regler der Einzelfeder (Schwung, Breite, Dichte, Auge) zu einer Nummer. */
export function featherSliders(look, seed) {
  const rng = createRng(seed * 104729 + 3);
  const curve = Math.round(rng.range(20, 80)) * (rng.chance(0.5) ? 1 : -1);
  return {
    curve: look === 'ornament' ? 0 : curve,
    width: Math.round(rng.range(35, 80)),
    density: Math.round(rng.range(45, 90)),
    eye: Math.round(rng.range(30, 75)),
  };
}

function featherSvg(content, [x0, x1, y0, y1], sw, desc) {
  const pad = 1;
  const W = x1 - x0 + 2 * pad;
  const H = y1 - y0 + 2 * pad;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="${n(x0 - pad)} ${n(y0 - pad)} ${n(W)} ${n(H)}">` +
    `<desc>${desc}</desc><g fill="none" stroke="#000" stroke-width="${n(sw)}" stroke-linecap="round" stroke-linejoin="round">${content}</g></svg>`;
  return { svg, width: W, height: H };
}
