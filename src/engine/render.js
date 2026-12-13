// Renderer: design (aus compose) + Maße -> SVG-String in Millimetern.

import { MOTIFS, separatorHeight, drawSeparator } from './motifs.js';
import { n } from './svg.js';

/**
 * @param {object} design         Ergebnis von compose()
 * @param {object} o
 * @param {number} o.length       Bandlänge in mm (z. B. Armumfang)
 * @param {number} o.repeats      Anzahl Hauptmotive über die Länge (Dichte)
 * @param {number} o.strokeWidth  Linienstärke in mm
 * @returns {{ svg: string, width: number, height: number }}
 */
export function render(design, { length = 200, repeats = 8, strokeWidth = 0.6 } = {}) {
  const L = length;
  const w = L / repeats;
  const sw = strokeWidth;
  const ctx = { sw };
  const parts = [];
  let y = 0;

  for (const row of design.rows) {
    if (row.type === 'sep') {
      const h = separatorHeight(row.kind, sw, w);
      parts.push(`<g transform="translate(0 ${n(y)})">${drawSeparator(row.kind, L, h, sw)}</g>`);
      y += h;
      continue;
    }
    const M = MOTIFS[row.motif];
    const tw = w / row.m;
    const reps = repeats * row.m;
    const h = tw * row.aspect;
    const { body, edge } = M.draw(tw, h, row.p, ctx);
    let tiles = '';
    for (let i = 0; i <= reps; i++) {
      const x = n(i * tw);
      const content = (i < reps ? body : '') + (edge || '');
      if (content) tiles += `<g transform="translate(${x} 0)">${content}</g>`;
    }
    const t = row.dir === 'down' ? `translate(0 ${n(y + h)}) scale(1 -1)` : `translate(0 ${n(y)})`;
    parts.push(`<g transform="${t}">${tiles}</g>`);
    y += h;
  }

  const H = y;
  const pad = sw; // Platz für Strichstärke oben/unten
  const vbY = -pad;
  const vbH = H + 2 * pad;
  const desc = `Bandmuster seed=${design.seed} stil=${design.style} verspieltheit=${design.complexity.toFixed(2)} symmetrisch=${design.symmetric} laenge=${L}mm wiederholungen=${repeats} linie=${sw}mm`;

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(L)}mm" height="${n(vbH)}mm" viewBox="0 ${n(vbY)} ${n(L)} ${n(vbH)}">` +
    `<desc>${desc}</desc>` +
    `<defs><clipPath id="band"><rect x="0" y="${n(vbY)}" width="${n(L)}" height="${n(vbH)}"/></clipPath></defs>` +
    `<g clip-path="url(#band)" fill="none" stroke="#000" stroke-width="${n(sw)}" stroke-linecap="round" stroke-linejoin="round">` +
    parts.join('') +
    `</g></svg>`;

  return { svg, width: L, height: vbH };
}
