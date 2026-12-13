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

/**
 * Tropfen mit Spitze oben.
 * cx: Mitte, ty: Spitze, by: unterster Punkt, r: Radius des runden Endes.
 */
export function dropPath(cx, ty, by, r) {
  const c = by - r; // Mittelpunkt des runden Endes
  const L = Math.max(c - ty, 0.001);
  return (
    `M${n(cx)} ${n(ty)}` +
    `C${n(cx + r * 0.25)} ${n(ty + L * 0.45)} ${n(cx + r)} ${n(c - L * 0.35)} ${n(cx + r)} ${n(c)}` +
    `A${n(r)} ${n(r)} 0 0 1 ${n(cx - r)} ${n(c)}` +
    `C${n(cx - r)} ${n(c - L * 0.35)} ${n(cx - r * 0.25)} ${n(ty + L * 0.45)} ${n(cx)} ${n(ty)}Z`
  );
}

/** Halbkreis-Fläche (gefüllt) auf der Grundlinie by. */
export function halfDisc(cx, by, r) {
  return `M${n(cx - r)} ${n(by)}A${n(r)} ${n(r)} 0 0 1 ${n(cx + r)} ${n(by)}Z`;
}

/** Halbkreis-Bogen (offen) auf der Grundlinie by. */
export function halfArc(cx, by, rx, ry = rx) {
  return `M${n(cx - rx)} ${n(by)}A${n(rx)} ${n(ry)} 0 0 1 ${n(cx + rx)} ${n(by)}`;
}

/** Blatt (Vesica) von Punkt B nach Spitze T mit halber Breite hw. */
export function leafPath(bx, by, tx, ty, hw) {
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
