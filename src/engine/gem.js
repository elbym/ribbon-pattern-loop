// Facettierte Steine (Reiter „Körper“): Raute und Kristall als Rahmen mit geschliffenem Stein darin.
//
// Ein Stein ist ein schwarzer Rahmen (Ring als ein Polygon mit Schlitz, „Schlüsselloch“: ohne Löcher und ohne
// fill-rule nutzbar) und darin, mit 0,8 mm Haut Abstand, ein Stein aus vier Facetten mit 0,6 mm Fugen.
// Die Haut im Rahmen fasst überall einen Kreis von 0,8 mm (läuft nicht zu). Ist der Stein zu klein, wird er
// einfacher: erst ohne Facetten, dann ganz gefüllt. Alle Formen sind spiegelgleich zu x = 0 und zentriert auf (0, 0),
// Spitze oben (y < 0), wie die Elemente der Achse.

const LINE = 0.6; //    Rahmenbreite (mindestens)
const CHANNEL = 0.8; // Haut zwischen Rahmen und Stein
const JOINT = 0.6; //   Fuge zwischen den Facetten
const MIN_STONE = 1.6; // kleinster Stein (Breite und Höhe), damit Facetten lohnen: × 2

/** Raute w × h. Beginnt oben, im Uhrzeigersinn (y nach unten). */
export const rhombus = (w, h) => [[0, -h / 2], [w / 2, 0], [0, h / 2], [-w / 2, 0]];
/** Kristall: kurze Krone oben, lange Spitze unten; Schulter bei 30 % der Höhe. */
export const kite = (w, h) => [[0, -h / 2], [w / 2, -h / 2 + 0.3 * h], [0, h / 2], [-w / 2, -h / 2 + 0.3 * h]];
/** Höhe der Schulter einer der beiden Formen (Facetten werden dort geteilt). */
const shoulder = (poly) => poly[1][1];

/** Konvexes Polygon (im Uhrzeigersinn, y nach unten) um d nach innen versetzt; null, wenn nichts übrig bleibt. */
export function inset(poly, d) {
  const n = poly.length;
  const lines = poly.map((a, i) => {
    const b = poly[(i + 1) % n];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l; // Normale nach innen (im Uhrzeigersinn mit y nach unten)
    const ny = dx / l;
    return { p: [a[0] + nx * d, a[1] + ny * d], d: [dx, dy] };
  });
  const out = lines.map((L1, i) => {
    const L0 = lines[(i - 1 + n) % n];
    const den = L0.d[0] * L1.d[1] - L0.d[1] * L1.d[0];
    if (Math.abs(den) < 1e-9) return L1.p;
    const t = ((L1.p[0] - L0.p[0]) * L1.d[1] - (L1.p[1] - L0.p[1]) * L1.d[0]) / den;
    return [L0.p[0] + L0.d[0] * t, L0.p[1] + L0.d[1] * t];
  });
  // Jede Kante muss in ihre alte Richtung zeigen, sonst ist das Polygon „durchgeschlagen“ (über die Mitte hinaus)
  const ok = out.every((a, i) => {
    const b = out[(i + 1) % n];
    return (b[0] - a[0]) * lines[i].d[0] + (b[1] - a[1]) * lines[i].d[1] > 1e-9;
  });
  return ok ? out : null;
}

/** Teil eines konvexen Polygons mit a·x + b·y ≤ c (Sutherland–Hodgman). */
function clip(poly, a, b, c) {
  const out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] - c;
    const fq = a * q[0] + b * q[1] - c;
    if (fp <= 0) out.push(p);
    if (fp <= 0 !== fq <= 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

/** Ring aus äußerem und innerem Umriss als ein Polygon (Schlitz oben bei x = 0, Breite 0). */
function keyhole(outer, inner) {
  return [...outer, outer[0], inner[0], ...inner.slice(1).reverse(), inner[0]];
}

const size = (q) => {
  const xs = q.map((p) => p[0]);
  const ys = q.map((p) => p[1]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
};

/**
 * Stein aus einer Grundform (rhombus/kite, beginnt oben). frame = Rahmenbreite in mm.
 * @returns {[x,y][][]} Rahmen und Facetten, oder nur der gefüllte Umriss
 */
export function gem(outer, frame = LINE) {
  const lw = Math.max(LINE, frame);
  const hole = inset(outer, lw);
  const stone = hole && inset(outer, lw + CHANNEL);
  if (!stone) return [outer];
  const [sw, sh] = size(stone);
  if (sw < MIN_STONE / 2 || sh < MIN_STONE / 2) return [outer];
  const ring = keyhole(outer, hole);
  if (sw < 2 * MIN_STONE || sh < 2 * MIN_STONE) return [ring, stone];
  // Vier Facetten: links/rechts der Mitte, über/unter der Schulter
  const ys = shoulder(stone);
  const g = JOINT / 2;
  const facets = [];
  for (const [a, c] of [[-1, -g], [1, -g]])
    for (const [b, e] of [[1, ys - g], [-1, -(ys + g)]]) {
      const q = clip(clip(stone, a, 0, c), 0, b, e);
      if (q.length > 2) facets.push(q);
    }
  return [ring, ...facets];
}
