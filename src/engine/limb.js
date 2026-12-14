// Band auf Haut: Abbildung des geraden Bandes auf ein Bein oder einen Arm im Foto (leicht konischer Zylinder).
//
// Vier Punkte im Bild: a1/a2 = linker/rechter Rand in Höhe der Band-Oberkante, b1/b2 = dasselbe weiter unten.
// Daraus folgen Lage, Neigung und Verjüngung. Der Maßstab ergibt sich von selbst: sichtbare Breite = Umfang / π.

const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

/**
 * @param {number[][]} points  [a1, a2, b1, b2] in Bildpunkten
 * @param {number} tilt    Wölbung: Tiefe des Bogens im Verhältnis zur halben Breite, Vorzeichen = Blick von oben/unten
 * @param {number} length  Bandlänge = Umfang in mm
 * @returns {{ px: number, point: (theta: number, mm: number) => number[] }}
 *   px = Bildpunkte je mm; point: theta = Winkel um das Bein (0 = vorn, ±π/2 = Rand), mm = Höhe ab Oberkante
 */
export function limb([a1, a2, b1, b2], tilt, length) {
  const A = lerp(a1, a2, 0.5);
  const B = lerp(b1, b2, 0.5);
  const len = Math.max(1, Math.hypot(B[0] - A[0], B[1] - A[1]));
  const axis = [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
  const px = (Math.hypot(a2[0] - a1[0], a2[1] - a1[1]) * Math.PI) / length;
  return {
    px,
    point(theta, mm) {
      const t = (mm * px) / len;
      const l = lerp(a1, b1, t);
      const r = lerp(a2, b2, t);
      const c = lerp(l, r, (1 + Math.sin(theta)) / 2);
      const sag = Math.cos(theta) * tilt * 0.5 * Math.hypot(r[0] - l[0], r[1] - l[1]);
      return [c[0] + axis[0] * sag, c[1] + axis[1] * sag];
    },
  };
}
