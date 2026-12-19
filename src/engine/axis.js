// Look „Achse“ (Reiter „Körper“): Ornament senkrecht auf der Mittelachse, links/rechts gespiegelt.
//
// Gruppen von Elementen untereinander, mit Lücken dazwischen (z. B. Nabel oder mehrere kleine Ornamente die
// Wirbelsäule entlang). x = 0 ist die Achse, y zeigt nach unten. Alles ist gefüllte Fläche.
// Abstände: Elemente einer Gruppe stehen im Abstand d (≥ 0,6 mm) übereinander; da jedes Element auf seiner Höhe
// liegt, ist der Abstand zweier Elemente nie kleiner als ihr senkrechter Abstand. Seitliche Ausläufer werden nur
// gesetzt, wo das Punktraster 0,3 mm frei meldet.

import { createRng } from './rng.js';
import { dotGrid, pointInPoly, taperStroke } from './geom.js';
import { makeSpine } from './spine.js';
import { gem, rhombus, kite } from './gem.js';
import { drawTribal } from './body.js'; // Kreis-Import: wird erst beim Zeichnen gebraucht

export const MAX_GROUPS = 4;
export const AXIS_ELEMENTS = {
  tropfen: 'Tropfen', blatt: 'Blatt', raute: 'Raute', punkt: 'Punkt', punkte: 'drei Punkte', halbmond: 'Halbmond',
  bogen: 'Bogen', strich: 'Querstrich', tribal: 'Tribal', edelstein: 'Raute facettiert', kristall: 'Kristall',
  kette: 'Kette (Strich, Punkt)', schale: 'Schale mit Punkten', herz: 'Herz aus zwei Schlaufen',
};
/** Elemente, die gewürfelt werden (Reihenfolge fest, sonst ändern sich alte Nummern). Tribal kommt am Ende dazu. */
const ROLLED = ['tropfen', 'blatt', 'raute', 'punkt', 'punkte', 'halbmond', 'bogen', 'strich'];

const CLEAR = 0.3;
const SLACK = 0.1;
const MIN_W = 0.8; //  schmalstes Element in mm
const MIN_LINE = 0.6; // dünnste Fläche (Bogen, Querstrich)

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Würfelt die Bausteine einer Achse. Alle Gruppen werden gewürfelt, damit „Gruppen“ die übrigen nicht ändert. */
export function axisVariant(rng) {
  const p = { groups: rng.pick([1, 2, 2, 3, 3, 4]) };
  for (let i = 1; i <= MAX_GROUPS; i++) {
    const e = rng.pick(ROLLED);
    Object.assign(p, {
      ['e' + i]: e,
      ['n' + i]: e === 'bogen' ? rng.int(1, 3) : rng.int(1, 5),
      ['s' + i]: +rng.range(3, 12).toFixed(1),
      ['r' + i]: +(e === 'strich' ? rng.range(1.5, 3) : rng.range(0.45, 1)).toFixed(2),
      ['f' + i]: +(rng.chance(0.5) ? rng.range(0.5, 1.2) : 1).toFixed(2),
      ['d' + i]: +rng.range(0.8, 3).toFixed(1),
      ['u' + i]: rng.pick(['oben', 'unten', 'unten', 'wechsel']),
      ['t' + i]: +(rng.chance(0.45) ? rng.range(4, 18) : 0).toFixed(1),
      ['k' + i]: rng.pick(['beide', 'oben', 'unten']),
      ['o' + i]: rng.pick(['none', 'none', 'punkte', 'tropfen', 'dorn']),
      ['a' + i]: +rng.range(2, 8).toFixed(1),
      ['g' + i]: +rng.range(3, 20).toFixed(1),
      // Tribal (Mittellinie mit Dornen, senkrecht auf der Achse): feste Werte, gewürfelt wird erst unten
      ['tn' + i]: 4, ['tl' + i]: 12, ['tw' + i]: 2, ['ta' + i]: 45, ['tc' + i]: 30, ['tv' + i]: 'oben', ['tp' + i]: 'none', ['td' + i]: 'none',
    });
  }
  // Am Ende gewürfelt, damit die Werte oben gleich bleiben: manche Gruppe wird ein Tribal-Ornament
  for (let i = 1; i <= MAX_GROUPS; i++) {
    const t = {
      s: +rng.range(30, 80).toFixed(1), r: +rng.range(0.6, 1.4).toFixed(2), tn: rng.int(3, 8), tl: +rng.range(12, 35).toFixed(1),
      tw: +rng.range(1.8, 4.5).toFixed(2), ta: Math.round(rng.range(25, 60)), tc: Math.round(rng.range(25, 80)),
      tv: rng.pick(['oben', 'unten']), tp: rng.pick(['none', 'none', 'alle', 'wechsel']), td: rng.pick(['none', 'spitzen']),
    };
    if (rng.chance(0.2)) {
      Object.assign(p, Object.fromEntries(Object.entries(t).map(([k, v]) => [k + i, v])));
      Object.assign(p, { ['e' + i]: 'tribal', ['n' + i]: 1, ['t' + i]: 0, ['f' + i]: 1 });
    }
  }
  return p;
}

export const axisLookVariant = (seed) => axisVariant(createRng(seed));

// --- Elemente ----------------------------------------------------------------------
// Jedes Element liegt mittig auf (0, 0), Breite w, Höhe h, Spitze oben (y < 0). Ergebnis: Liste von Flächen.

const ring = (N, f) => Array.from({ length: N }, (_, i) => f((2 * Math.PI * i) / N));
// Tropfen: x = sin a · sin(a/2) (Spitze bei a = 0 gerade auslaufend), größte Breite für die Normierung
let DROP_X = 0;
for (let a = 0; a < Math.PI * 2; a += 0.001) DROP_X = Math.max(DROP_X, Math.sin(a) * Math.sin(a / 2));
const circle = (cx, cy, r) => ring(32, (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]);


/**
 * Kleine Schleifen aus einem Umriss entfernen: An einer scharfen Wende (Spitze des Herzens) kreuzt sich die Innenkante
 * des Strichs selbst und schließt ein winziges Dreieck Haut ein. Kreuzen sich zwei nicht benachbarte Kanten nah
 * beieinander, entfallen die Punkte dazwischen und der Schnittpunkt kommt an ihre Stelle.
 */
function untangle(poly) {
  const cut = (p, q, r, s) => {
    const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
    if (Math.abs(d) < 1e-12) return null;
    const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
    const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
    return t > 0 && t < 1 && u > 0 && u < 1 ? [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])] : null;
  };
  let out = poly;
  const span = Math.max(4, Math.floor(poly.length / 6));
  for (let i = 0; i < out.length - 2; i++)
    for (let j = i + 2; j < Math.min(out.length - 1, i + span); j++) {
      const x = cut(out[i], out[i + 1], out[j], out[j + 1]);
      if (x) {
        out = [...out.slice(0, i + 1), x, ...out.slice(j + 1)];
        break;
      }
    }
  return out;
}
function element(kind, w, h) {
  switch (kind) {
    case 'tropfen':
      return [ring(48, (a) => [((w / 2) * Math.sin(a) * Math.sin(a / 2)) / DROP_X, (-h / 2) * Math.cos(a)])];
    case 'blatt':
      return [ring(48, (a) => [(w / 2) * Math.sin(a) * Math.abs(Math.sin(a)), (-h / 2) * Math.cos(a)])];
    case 'raute':
      return [[[0, -h / 2], [w / 2, 0], [0, h / 2], [-w / 2, 0]]];
    case 'punkt':
      return [circle(0, 0, Math.max(0.4, Math.min(w, h) / 2))];
    case 'punkte': {
      // Dreieck aus drei Punkten: einer oben, zwei darunter
      const r = Math.max(0.4, Math.min(h / 1.9, w / 3.4) / 2);
      const d = 2 * r + Math.max(0.6, r * 0.6);
      return [circle(0, -d * 0.433, r), circle(-d / 2, d * 0.433, r), circle(d / 2, d * 0.433, r)];
    }
    case 'halbmond': {
      // Außenkreis minus nach oben versetzter Innenkreis: Hörner zeigen nach oben
      const R = Math.max(w, h) / 2;
      const k = clamp(Math.min(w, h) * 0.35, MIN_W, 1.4 * R);
      const H = R + k / 2;
      const yc = H / 2 - R;
      const t0 = Math.asin(k / (2 * R));
      const out = [];
      for (let i = 0; i <= 40; i++) {
        const t = lerp(-t0, Math.PI + t0, i / 40);
        out.push([R * Math.cos(t), yc + R * Math.sin(t)]);
      }
      for (let i = 39; i >= 1; i--) {
        const t = lerp(t0, Math.PI - t0, i / 40);
        out.push([R * Math.cos(t), yc - k + R * Math.sin(t)]);
      }
      return [out];
    }
    case 'bogen': {
      // Spitzbogen, unten offen: Außen- und Innenkante derselben Form, unten bündig
      const W = Math.max(w, 2 * MIN_LINE + 0.8);
      const lw = clamp(Math.min(W, h) * 0.14, MIN_LINE, (W - 0.8) / 2);
      const curve = (cw, ch) => (v) => [Math.sign(v) * (1 - (1 - Math.abs(v)) ** 2) * (cw / 2), h / 2 - ch * (1 - Math.abs(v))];
      const outer = curve(W, h);
      const inner = curve(W - 2 * lw, h - 2 * lw);
      const N = 30;
      const pts = [];
      for (let i = -N; i <= N; i++) pts.push(outer(i / N));
      for (let i = N; i >= -N; i--) pts.push(inner(i / N));
      return [pts];
    }
    case 'strich': {
      // waagerechte Linse, spitz auslaufend
      const th = clamp(h * 0.22, MIN_LINE, 3);
      return [ring(48, (a) => [(w / 2) * Math.cos(a), (th / 2) * Math.sin(a) * Math.abs(Math.sin(a))])];
    }
    case 'edelstein':
      return gem(rhombus(w, h), Math.min(w, h) * 0.08);
    case 'kristall':
      return gem(kite(w, h), Math.min(w, h) * 0.08);
    case 'kette': {
      // senkrechter Strich oben, Punkt darunter; als Gruppe wiederholt: Strich, Punkt, Strich, Punkt …
      const bl = Math.max(1.2, h * 0.55);
      const gap = 0.6;
      const r = Math.max(0.4, Math.min(clamp(w / 5, 0.4, 2), (h - bl - gap) / 2));
      const bw = clamp(w / 6, MIN_LINE, 1.6);
      const H = bl + gap + 2 * r;
      const bar = ring(48, (a) => [(bw / 2) * Math.sin(a) * Math.abs(Math.sin(a)), -H / 2 + bl / 2 - (bl / 2) * Math.cos(a)]);
      return [bar, circle(0, H / 2 - r, r)];
    }
    case 'schale': {
      // nach oben offener Bogen, an den Enden je ein Punkt, darin ein Tropfen (Spitze oben)
      const R = Math.max(1.2, w / 2);
      const lw = clamp(R * 0.16, MIN_LINE, 2);
      const [t0, t1] = [25 * (Math.PI / 180), 155 * (Math.PI / 180)];
      const thick = (t) => lw * (0.55 + 0.45 * Math.sin(Math.PI * ((t - t0) / (t1 - t0))));
      const out = [];
      for (let i = 0; i <= 40; i++) {
        const t = lerp(t0, t1, i / 40);
        out.push([R * Math.cos(t), R * Math.sin(t)]);
      }
      for (let i = 40; i >= 0; i--) {
        const t = lerp(t0, t1, i / 40);
        out.push([(R - thick(t)) * Math.cos(t), (R - thick(t)) * Math.sin(t)]);
      }
      const polys = [out];
      // Punkte: auf dem Kreis weiter, mit 0,6 mm Abstand zum Ende des Bogens
      const rd = clamp(R * 0.12, 0.4, 1.5);
      const rm = R - (lw * 0.55) / 2;
      const dt = (0.6 + rd + (lw * 0.55) / 2) / rm;
      for (const t of [t0 - dt, t1 + dt]) polys.push(circle(rm * Math.cos(t), rm * Math.sin(t), rd));
      // Tropfen in der Schale, 0,8 mm über dem Boden
      const dh = (R - lw) * 0.8;
      const dw = Math.max(MIN_W, dh * 0.5);
      if (dh >= 2 * MIN_W && dw / 2 + 0.8 < (R - lw) * Math.cos(t0)) {
        const yb = R - lw - 0.8;
        polys.push(element('tropfen', dw, dh)[0].map(([x, y]) => [x, y + yb - dh / 2]));
      }
      return polys;
    }
    case 'herz': {
      // ein Strich: von der Locke links über den linken Bogen zur Spitze unten, den rechten Bogen hinauf in die Locke rechts.
      // Die Locken rollen sich innen ein; darin ein Tropfen, wenn Platz ist.
      const sx = w / 32;
      const sy = h / 30;
      const lw = clamp(Math.min(w, h) * 0.07, MIN_LINE, 2.5);
      // Zu klein für Innenraum (Haut darin liefe zu): gefülltes Herz
      if (Math.min(w, h) < 3.5)
        return [Array.from({ length: 64 }, (_, i) => {
          const t = (2 * Math.PI * i) / 64;
          return [16 * Math.sin(t) ** 3 * sx, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * sy + 2 * sy];
        })];
      const half = [];
      // rechte Hälfte der Herzkurve von unten (t = π) bis kurz vor die Kerbe oben
      // Ende vor der Kerbe so wählen, dass die Bögen dort 0,5 mm Abstand zur Mitte halten (kleine Herzen)
      let tEnd = 0.55;
      while (tEnd < 1.4 && 16 * Math.sin(tEnd) ** 3 * sx < 0.25 + lw / 2) tEnd += 0.02;
      for (let i = 0; i <= 60; i++) {
        const t = lerp(Math.PI, tEnd, i / 60);
        half.push([16 * Math.sin(t) ** 3 * sx, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * sy + 2 * sy]);
      }
      // Locke: weiter in der Laufrichtung, dann nach innen-unten einrollen
      const [a, b] = [half[half.length - 2], half[half.length - 1]];
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const rc = Math.max(lw * 1.6, Math.min(w, h) * 0.12);
      let [x, y] = b;
      // Kleine Herzen: Locke weniger weit einrollen, sonst läuft die Haut darin zu (Innenraum ≥ 0,8 mm)
      const turn = 2 * rc * 0.55 - lw >= 1.2 ? 1.25 * Math.PI : 0.7 * Math.PI;
      for (let i = 1; i <= 30; i++) {
        ang -= turn / 30; // gegen den Uhrzeigersinn auf dem Bildschirm: nach links, dann nach unten
        const r = rc * (1 - 0.45 * (i / 30));
        x += Math.cos(ang) * ((r * turn) / 30);
        y += Math.sin(ang) * ((r * turn) / 30);
        half.push([x, y]);
      }
      // Die Locken dürfen sich in der Mitte nicht näher als 0,5 mm kommen: Ende der Locke kürzen
      while (half.length > 62 && half[half.length - 1][0] < 0.25 + lw * 0.3) half.pop();
      const left = half.slice(1).reverse().map(([u, v]) => [-u, v]);
      const path = [...left, ...half];
      const N = path.length - 1;
      const mid = N / 2;
      // dick an den Bögen, schmal unten und an den Locken
      const wAt = (q) => {
        const d = Math.abs(q * N - mid) / mid; // 0 unten, 1 an den Enden
        return lw * (d < 0.12 ? 0.55 + (0.45 * d) / 0.12 : d > 0.75 ? Math.max(0.25, 1 - (d - 0.75) / 0.25 * 0.75) : 1);
      };
      const polys = [untangle(taperStroke(path, wAt, ['spitz', 'spitz']))];
      // Tropfen innen, so groß, dass er 0,6 mm Abstand zum Strich hält
      const rim = path.map((q, i) => [q, wAt(i / N) / 2]);
      for (let dh = h * 0.3; dh >= 2 * MIN_W; dh *= 0.85) {
        const dw = Math.max(MIN_W, dh * 0.5);
        const drop = element('tropfen', dw, dh)[0].map(([u, v]) => [u, v + h * 0.12]);
        if (drop.every(([u, v]) => rim.every(([[px, py], r]) => Math.hypot(u - px, v - py) - r >= 0.6))) {
          polys.push(drop);
          break;
        }
      }
      return polys;
    }
    default:
      return [];
  }
}

/**
 * Tribal senkrecht: Mittellinie der Länge h (dickste Stelle unten, wenn die Spitze nach oben zeigt), Dornen beidseitig.
 * drawTribal (body.js) zeichnet auf einer geraden, senkrechten Leitkurve durch x = 0 nur eine Seite; die andere ist ihr
 * Spiegelbild (sonst kürzt die Abstandsprüfung links und rechts verschieden). Die Dornen beider Seiten treffen sich nur
 * in der Mittellinie.
 * @returns {{ polys, dots: [][] }} Mittellinie und Dornen (berühren sich), Punkte als eigene Flächen
 */
function tribalElement(h, w1, up, p, i) {
  const spine = makeSpine([[0, -h / 2], [0, -h / 6], [0, h / 6], [0, h / 2]]);
  const f = drawTribal(spine, {
    w1, peak: up ? 0.62 : 0.38, taper: 2, endA: 'spitz', endB: 'spitz', slant: 1,
    thorns: p['tn' + i], thornLen: p['tl' + i], thornW: p['tw' + i], thornAngle: p['ta' + i], thornCurl: p['tc' + i],
    thornSym: 'einseitig', thornDir: p['tv' + i] === 'unten' ? 'vor' : 'zurueck', loops: p['tp' + i], thornDots: p['td' + i],
    dotD: clamp(w1 * 0.4, 0.8, 1.8), side: 'plus',
  });
  const mirror = (q) => q.map(([x, y]) => [-x, y]);
  const [core, ...thorns] = f.polys;
  const dots = f.dots.map(([x, y, r]) => circle(x, y, r));
  return { polys: [core, ...thorns, ...thorns.map(mirror)], dots: [...dots, ...dots.map(mirror)] };
}

const box = (polys) => {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const q of polys) for (const [x, y] of q) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  return [x0, x1, y0, y1];
};
const move = (polys, dx, dy, sy = 1) => polys.map((q) => q.map(([x, y]) => [x + dx, sy * y + dy]));

/** Randpunkte im Abstand von höchstens step. */
function boundary(poly, step = 0.2) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  return out;
}

/**
 * Zeichnet die Achse ab y = top nach unten.
 * @param {object} p Bausteine (axisVariant / cleanAxis)
 * @param {object} o { top, keep }: keep = { taken(x, y, d), inside(x, y) } für die rechte Seite (x ≥ 0) eines Paares;
 *   Elemente, die ihm näher als 0,3 mm kämen, entfallen.
 * @returns {{ polys, strands, groups: { y0, y1 }[], height }} strands: die ersten Flächen (Tribal) dürfen sich berühren
 */
export function drawAxis(p, { top = 0, keep = null } = {}) {
  const groups = [];
  const items = []; // { polys, up, out } in Endkoordinaten
  let y = top;
  const count = clamp(Math.round(p.groups), 1, MAX_GROUPS);
  for (let i = 1; i <= count; i++) {
    const [e, n, s, r, f, d] = [p['e' + i], Math.max(1, Math.round(p['n' + i])), p['s' + i], p['r' + i], p['f' + i], Math.max(0.6, p['d' + i])];
    const list = [];
    const spike = (up) => ({ kind: 'tropfen', w: clamp(s * r * 0.35, MIN_W, 3), h: Math.max(2 * MIN_W, p['t' + i]), up, spike: true });
    if (p['t' + i] > 0 && p['k' + i] !== 'unten') list.push(spike(true));
    for (let j = 0; j < n; j++) {
      const size = s * lerp(1, f, n === 1 ? 0 : j / (n - 1));
      const up = p['u' + i] === 'oben' || (p['u' + i] === 'wechsel' && j % 2 === 0);
      if (e === 'tribal') list.push({ kind: e, h: Math.max(10, size), w1: Math.max(1.5, (size * r) / 12), up });
      else list.push({ kind: e, w: Math.max(MIN_W, size * r), h: Math.max(MIN_W, size), up });
    }
    if (p['t' + i] > 0 && p['k' + i] !== 'oben') list.push(spike(false));
    const y0 = y;
    for (const it of list) {
      if (it.kind === 'tribal') {
        // eigene Richtung (dickste Stelle), nicht gespiegelt; Punkte stehen hinter den Spitzen
        const t = tribalElement(it.h, it.w1, it.up, p, i);
        const [, , b0, b1] = box([...t.polys, ...t.dots]);
        items.push({ polys: move(t.polys, 0, y - b0), dots: move(t.dots, 0, y - b0), up: it.up, tribal: true, group: i });
        y += b1 - b0 + d;
        continue;
      }
      const raw = element(it.kind, it.w, it.h);
      const flip = it.up ? 1 : -1;
      const [, , b0, b1] = box(move(raw, 0, 0, flip));
      items.push({ polys: move(raw, 0, y - b0, flip), up: it.up, spike: !!it.spike, group: i });
      y += b1 - b0 + d;
    }
    y -= d;
    groups.push({ y0, y1: y });
    y += Math.max(0.6, p['g' + i]);
  }
  const height = groups[groups.length - 1].y1 - top;

  // Paar daneben: Elemente, die ihm zu nahe kommen, entfallen (die Achse ist symmetrisch, geprüft wird rechts)
  const blocked = (polys) => keep && polys.some((q) => boundary(q).some(([x, yy]) => keep.taken(Math.abs(x), yy, CLEAR + SLACK) || keep.inside(Math.abs(x), yy)));
  const placed = items.filter((it) => !blocked(it.polys));
  const ink = dotGrid(0.5);
  // Tribal-Teile zuerst: sie berühren sich (Mittellinie und Dornen) und zählen als Stränge
  const strands = placed.filter((it) => it.tribal).flatMap((it) => it.polys);
  const polys = [...strands];
  for (const it of placed) if (!it.tribal) polys.push(...it.polys);
  for (const it of placed) if (it.tribal) for (const q of it.dots) if (!blocked([q])) polys.push(q);
  for (const q of polys) boundary(q).forEach(([x, yy]) => ink.add(x, yy));

  // Seitliche Ausläufer an der breitesten Stelle jedes Elements, rechts gezeichnet und links gespiegelt
  const inside = (x, yy) => polys.some((q) => pointInPoly(x, yy, q));
  const tryAdd = (shape) => {
    const pts = shape.flatMap((q) => boundary(q));
    if (pts.some(([x, yy]) => ink.taken(x, yy, CLEAR + SLACK) || inside(x, yy)) || blocked(shape)) return false;
    for (const q of shape) {
      const m = q.map(([x, yy]) => [-x, yy]);
      for (const v of [q, m]) boundary(v).forEach(([x, yy]) => ink.add(x, yy)), polys.push(v);
    }
    return true;
  };
  for (const it of placed) {
    const o = p['o' + it.group];
    if (it.spike || it.tribal || o === 'none') continue;
    const a = Math.max(1, p['a' + it.group]);
    let [hx, hy] = [-Infinity, 0];
    for (const q of it.polys) for (const [x, yy] of q) if (x > hx) [hx, hy] = [x, yy];
    const gap = Math.max(0.6, a * 0.1);
    if (o === 'punkte') {
      const r1 = clamp(a * 0.12, 0.4, 1.5);
      const r2 = Math.max(0.4, r1 * 0.65);
      const x1 = hx + gap + r1;
      if (tryAdd([circle(x1, hy, r1)])) tryAdd([circle(x1 + r1 + Math.max(0.6, r1 * 0.5) + r2, hy, r2)]);
    } else if (o === 'tropfen') {
      const wd = clamp(a * 0.38, MIN_W, 4);
      // Spitze zeigt nach außen: Tropfen um 90° gedreht
      const q = element('tropfen', wd, a)[0].map(([x, yy]) => [-yy, x]);
      tryAdd(move([q], hx + gap + a / 2, hy));
    } else if (o === 'dorn') {
      // schwingt nach außen und zur Spitze des Elements hin
      const root = clamp(a * 0.2, MIN_LINE, 2.5);
      const sy = it.up ? -1 : 1;
      const pts = [];
      for (let k = 0; k <= 20; k++) {
        const ang = (k / 20) * (Math.PI / 3);
        pts.push([hx + gap + root / 2 + (a * Math.sin(ang)) / (Math.PI / 3), hy + (sy * a * (1 - Math.cos(ang))) / (Math.PI / 3)]);
      }
      tryAdd([taperStroke(pts, (u) => root * (1 - u), ['rund', 'spitz'])]);
    }
  }
  return { polys, strands: strands.length, groups, height };
}
