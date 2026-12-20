// Elemente der Achse (Look „Achse“, „Mitte dazu“) und Bausteine, die auch die Bänder nutzen (Herz, Schale, Steine).
// Reine Geometrie: jedes Element liegt mittig auf (0, 0), Breite w, Höhe h, Spitze oben (y < 0); Ergebnis: Liste von
// gefüllten Flächen in mm.

import { taperStroke } from './geom.js';
import { gem, rhombus, kite } from './gem.js';

export const MIN_W = 0.8; //  schmalstes Element in mm
export const MIN_LINE = 0.6; // dünnste Fläche (Bogen, Querstrich)

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// --- Elemente ----------------------------------------------------------------------
// Jedes Element liegt mittig auf (0, 0), Breite w, Höhe h, Spitze oben (y < 0). Ergebnis: Liste von Flächen.

const ring = (N, f) => Array.from({ length: N }, (_, i) => f((2 * Math.PI * i) / N));
// Tropfen: x = sin a · sin(a/2) (Spitze bei a = 0 gerade auslaufend), größte Breite für die Normierung
let DROP_X = 0;
for (let a = 0; a < Math.PI * 2; a += 0.001) DROP_X = Math.max(DROP_X, Math.sin(a) * Math.sin(a / 2));
export const circle = (cx, cy, r) => ring(32, (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]);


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
export function element(kind, w, h) {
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
