// Druckseiten: teilt eine Vorlage auf A4-Seiten im Querformat auf (Maßstab 1:1).
// Nachbarseiten überlappen sich um 10 mm. Passkreuze liegen mitten in der Überlappung auf beiden Seiten an
// derselben Stelle der Vorlage. Unten steht je Seite eine 50-mm-Kontrollstrecke.

import { n } from './svg.js';

/** Nutzfläche bei 10 mm Seitenrand. 1 mm Luft in der Höhe, damit der Browser keine Leerseite anhängt. */
export const PAGE = { w: 277, h: 189, foot: 9, overlap: 10 };

export function printPages(svg) {
  const [x0, y0, W, H] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const content = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/<desc>.*?<\/desc>/s, '');
  const area = PAGE.h - PAGE.foot;
  const [sx, sy] = [PAGE.w - PAGE.overlap, area - PAGE.overlap];
  const count = (size, page, step) => Math.max(1, Math.ceil((size - page) / step - 1e-9) + 1);
  const cols = count(W, PAGE.w, sx);
  const rows = count(H, area, sy);
  // Vorlage auf der gesamten Blattfläche mittig
  const ox = x0 - ((cols - 1) * sx + PAGE.w - W) / 2;
  const oy = y0 - ((rows - 1) * sy + area - H) / 2;
  const cross = (x, y) => `<path d="M${n(x - 4)} ${n(y)}h8M${n(x)} ${n(y - 4)}v8"/>`;
  // Eigene Namen für den Ausschnitt: Auf der Seite gibt es die Vorschau mit derselben ID, beim Drucken ist sie unsichtbar
  const own = (i) => content.replaceAll('id="band"', `id="band-s${i}"`).replaceAll('url(#band)', `url(#band-s${i})`);
  const pages = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const marks = [];
      const half = PAGE.overlap / 2;
      for (const x of [c > 0 && half, c < cols - 1 && PAGE.w - half].filter(Boolean)) marks.push(cross(x, 12), cross(x, area - 12));
      for (const y of [r > 0 && half, r < rows - 1 && area - half].filter(Boolean)) marks.push(cross(12, y), cross(PAGE.w - 12, y));
      const fy = PAGE.h - 3;
      pages.push(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}mm" height="${PAGE.h}mm" viewBox="0 0 ${PAGE.w} ${PAGE.h}">` +
        `<svg x="0" y="0" width="${PAGE.w}" height="${area}" viewBox="${n(ox + c * sx)} ${n(oy + r * sy)} ${PAGE.w} ${area}">${own(pages.length)}</svg>` +
        `<g fill="none" stroke="#000" stroke-width="0.2">${marks.join('')}<path d="M1 ${fy}h50M1 ${fy - 2}v4M51 ${fy - 2}v4"/></g>` +
        `<text x="54" y="${fy + 1}" font-family="sans-serif" font-size="3.5">50 mm – bitte nachmessen · Seite ${pages.length + 1} von ${rows * cols}</text></svg>`
      );
    }
  return pages;
}
