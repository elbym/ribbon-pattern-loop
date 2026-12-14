// Kleine SVG-Helfer. Alle Maße sind Millimeter.

export const n = (v) => +v.toFixed(3);

const fillAttr = (filled) => (filled ? ' fill="#000"' : '');

export const path = (d, filled = false) => `<path d="${d}"${fillAttr(filled)}/>`;

export const circle = (cx, cy, r, filled = true) =>
  `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${fillAttr(filled)}/>`;

export const line = (x1, y1, x2, y2) =>
  `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}"/>`;

export const poly = (pts, closed = false, filled = false) =>
  path('M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L') + (closed ? 'Z' : ''), filled);

export const g = (content, transform) =>
  content ? (transform ? `<g transform="${transform}">${content}</g>` : content) : '';

/** Standardform des Tropfens (Form-Editor kann sie ersetzen). */
export const DROP_DEFAULT = { a: 0.25, b: 0.45, d: 0.35, e: 1 };

/** Kontrollpunkte der rechten Tropfenhälfte. */
export function dropCtrl(cx, ty, by, r, s = DROP_DEFAULT) {
  const c = by - r; // Mittelpunkt des runden Endes
  const L = Math.max(c - ty, 0.001);
  return { c, L, c1: [cx + r * s.a, ty + L * s.b], c2: [cx + r * s.e, c - L * s.d] };
}

/**
 * Tropfen mit Spitze oben.
 * cx: Mitte, ty: Spitze, by: unterster Punkt, r: Radius des runden Endes, s: Form (optional).
 */
export function dropPath(cx, ty, by, r, s = DROP_DEFAULT) {
  const { c, c1, c2 } = dropCtrl(cx, ty, by, r, s);
  const mx = (x) => 2 * cx - x;
  return (
    `M${n(cx)} ${n(ty)}` +
    `C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(cx + r)} ${n(c)}` +
    `A${n(r)} ${n(r)} 0 0 1 ${n(cx - r)} ${n(c)}` +
    `C${n(mx(c2[0]))} ${n(c2[1])} ${n(mx(c1[0]))} ${n(c1[1])} ${n(cx)} ${n(ty)}Z`
  );
}

/** Hängender Tropfen: Spitze bei y = from, rundes Ende bei y = to (to < from, also nach außen). */
export const hangDrop = (cx, from, to, r, filled = false) =>
  g(path(dropPath(cx, to, from, r), filled), `rotate(180 ${n(cx)} ${n((from + to) / 2)})`);

/** Halbkreis-Fläche (gefüllt) auf der Grundlinie by. */
export function halfDisc(cx, by, r) {
  return `M${n(cx - r)} ${n(by)}A${n(r)} ${n(r)} 0 0 1 ${n(cx + r)} ${n(by)}Z`;
}

/** Halbkreis-Bogen (offen) auf der Grundlinie by. */
export function halfArc(cx, by, rx, ry = rx) {
  return `M${n(cx - rx)} ${n(by)}A${n(rx)} ${n(ry)} 0 0 1 ${n(cx + rx)} ${n(by)}`;
}

/** Standardform des Blattes als Kubik-Kontrollpunkte [u, v]:
 *  u = Anteil entlang der Achse (0 = Ansatz, 1 = Spitze), v = Abstand quer in Einheiten der halben Breite.
 *  Diese Werte entsprechen genau der alten Quadratkurve. */
export const LEAF_DEFAULT = { c1: [1 / 3, 4 / 3], c2: [2 / 3, 4 / 3] };

export function leafCtrl(bx, by, tx, ty, hw, s = LEAF_DEFAULT) {
  const ux = tx - bx;
  const uy = ty - by;
  const len = Math.hypot(ux, uy) || 1;
  const px = -uy / len;
  const py = ux / len;
  const P = (u, v) => [bx + ux * u + px * v * hw, by + uy * u + py * v * hw];
  return { A: P(...s.c1), B: P(...s.c2), A2: P(s.c1[0], -s.c1[1]), B2: P(s.c2[0], -s.c2[1]) };
}

/** Blatt von Punkt B nach Spitze T mit halber Breite hw; s = eigene Form (optional). */
export function leafPath(bx, by, tx, ty, hw, s) {
  if (!s) {
    const mx = (bx + tx) / 2;
    const my = (by + ty) / 2;
    const len = Math.hypot(tx - bx, ty - by) || 1;
    const px = (-(ty - by) / len) * hw * 2;
    const py = ((tx - bx) / len) * hw * 2;
    return (
      `M${n(bx)} ${n(by)}Q${n(mx + px)} ${n(my + py)} ${n(tx)} ${n(ty)}` +
      `Q${n(mx - px)} ${n(my - py)} ${n(bx)} ${n(by)}Z`
    );
  }
  const { A, B, A2, B2 } = leafCtrl(bx, by, tx, ty, hw, s);
  const f = (p) => `${n(p[0])} ${n(p[1])}`;
  return `M${n(bx)} ${n(by)}C${f(A)} ${f(B)} ${n(tx)} ${n(ty)}C${f(B2)} ${f(A2)} ${n(bx)} ${n(by)}Z`;
}
