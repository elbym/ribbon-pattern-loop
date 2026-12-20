// Renderer: design (aus compose) + Maße + Ornament-Optionen -> SVG-String in Millimetern.

import { MOTIFS, GUSSET_BOX, drawGusset, separatorHeight, drawSeparator } from './motifs.js';
import { n, g, circle, line, path, dropPath } from './svg.js';
import { stipple } from './geom.js';
import { createRng } from './rng.js';
import { drawCrown, crystalPendant } from './jewel.js';

/** Ornament-Optionen (Reihenfolge = Reihenfolge in der Oberfläche). */
export const OPTIONS = [
  { key: 'weight', label: 'Strichstärken', hint: 'Konturen kräftig, Details fein' },
  { key: 'echo', label: 'Begleitlinien', hint: 'zweite Linie oder Punktreihe um die Hauptformen' },
  { key: 'dotwork', label: 'Dotwork', hint: 'Punktschattierung in Flächen' },
  { key: 'organic', label: 'Organisch', hint: 'Paisley, Lotus, Ranken, Blätter' },
  { key: 'rhythm', label: 'Rhythmus', hint: 'zwei Varianten im Wechsel' },
  { key: 'center', label: 'Mittelstück', hint: 'großes Motiv in der Mitte, mit Anhänger' },
  { key: 'gussets', label: 'Zwickel', hint: 'Zierelemente in den Lücken' },
  { key: 'offset', label: 'Versatz', hint: 'Zeilen um eine halbe Kachel verschoben' },
];

export const ECHO_MOTIFS = new Set(['scallop', 'arch', 'fan', 'drops', 'sunburst', 'diamonds', 'paisley', 'lotus', 'peacock', 'mandala', 'heart']);

/**
 * @param {object} design         Ergebnis von compose()
 * @param {object} o
 * @param {number} o.length       Bandlänge in mm (z. B. Armumfang)
 * @param {number} o.repeats      Anzahl Hauptmotive über die Länge (Dichte)
 * @param {number} o.strokeWidth  Linienstärke in mm
 * @param {object} o.opts         Ornament-Optionen { weight, echo, dotwork, rhythm, center, gussets, offset }
 * @param {object} o.shapes       eigene Formen aus dem Form-Editor { arch, paisley, drop, leaf }
 * @returns {{ svg: string, width: number, height: number }}
 */
export function render(design, { length = 200, repeats = 8, strokeWidth = 0.6, opts = {}, shapes = {} } = {}) {
  const L = length;
  const w = L / repeats;
  const sw = strokeWidth;
  const thinW = Math.max(sw * 0.55, Math.min(sw, 0.3));
  const parts = [];
  const overlays = [];
  let y = 0; //       Oberkante der nächsten Zeile
  let bottom = 0; //  tiefste Unterkante bisher (bei Überlappung tiefer als y)
  const lines = []; // Mittellinie der äußeren Striche jeder Trennlinie [oben, unten] (für Spitzen im Look „Band“ der Körperformen)
  let minY = 0;
  let maxY = 0;
  let motifIdx = 0;
  let firstMedallionX = null;
  let tipY = null; // Spitze eines nach unten zeigenden Mittelstücks

  // Mittelstück: ersetzt 2–3 Kacheln der Hauptzeile. Steht vorab fest, damit auch Girlanden VOR der Hauptzeile Platz lassen.
  let medallion = null;
  if (opts.center && repeats >= 3 && design.rows.some((r) => r.type === 'motif' && r.role === 'main' && r.m === 1)) {
    const even = repeats % 2 === 0;
    const cx = even ? L / 2 : (Math.floor(repeats / 2) + 0.5) * w;
    medallion = { cx, R: even ? w * 0.97 : w * 1.47 };
  }

  const makeCtx = (rowSw, size) => ({
    sw: rowSw,
    thinW: opts.weight ? Math.min(thinW, rowSw) : rowSw,
    thin: (s) => (opts.weight && s ? `<g stroke-width="${n(Math.min(thinW, rowSw))}">${s}</g>` : s),
    echoGap: opts.echo && size >= 6 ? Math.max(rowSw * 2.2, size * 0.09) : 0,
    echoStyle: 'line',
    dotwork: !!opts.dotwork && size >= 7,
    shapes,
  });

  const dotsFor = (regions, ctx, seed) => {
    if (!regions?.length) return '';
    // Feine Punkte ohne Kontur: 0,3 mm Durchmesser, nie dünner als die feine Linie
    const r = Math.max(thinW / 2, 0.15);
    const clear = ctx.sw * 0.5 + r + 0.25;
    const dots = regions.flatMap((reg, i) => stipple(reg, { seed: seed + i * 7, r, clear })).map(([x, yy]) => circle(x, yy, r));
    return dots.length ? `<g stroke="none">${dots.join('')}</g>` : '';
  };

  design.rows.forEach((row, ri) => {
    if (row.type === 'sep') {
      const h = separatorHeight(row.kind, sw, w, row.size);
      // Äußere Linien können am Mittelstück unterbrochen sein, sonst laufen sie quer hindurch
      const spans = row.open && medallion ? [[0, medallion.cx - medallion.R], [medallion.cx + medallion.R, L]] : [[0, L]];
      for (const [a, b] of spans) parts.push(`<g transform="translate(${n(a)} ${n(y)})">${drawSeparator(row.kind, b - a, h, sw, { w, x0: a, hole: row.hole })}</g>`);
      if (row.kind === 'single' || row.kind === 'kette') lines.push([y + h / 2, y + h / 2]);
      else if (row.kind !== 'gap') lines.push([y + sw / 2, y + h - sw / 2]);
      y += h;
      bottom = Math.max(bottom, y);
      return;
    }
    const M = MOTIFS[row.motif];
    const tw = w / row.m;
    const reps = repeats * row.m;
    const mw = tw * (row.width ?? 1); // schmaler gezeichnet, mittig in der Kachel
    const h = mw * row.aspect;
    // Überlappung: Die Zeile rückt zu ihrer Grundlinie hin in die Nachbarzeile (down: nach oben, up: nach unten)
    const overlap = (row.overlap || 0) * tw;
    if (row.dir === 'down' && ri > 0) y -= overlap;
    minY = Math.min(minY, y);
    let rowSw = opts.weight && row.role === 'main' ? sw * 1.5 : sw;
    if (row.line && row.line !== 1) rowSw = Math.max(0.2, rowSw * row.line);
    const size = Math.min(mw, h);
    const ctx = makeCtx(rowSw, size);
    if (!ECHO_MOTIFS.has(row.motif) || row.fx?.echoStyle === 'none') ctx.echoGap = 0;
    ctx.echoStyle = row.fx?.echoStyle || 'line';

    const seedBase = design.seed * 31 + ri * 101;
    const A = M.draw(mw, h, row.p, ctx);
    const bodyA = A.body + dotsFor(A.regions, ctx, seedBase);
    let bodyB = bodyA;
    if (opts.rhythm && row.role === 'main' && row.fx?.alt) {
      let alt = row.fx.alt;
      if (row.motif === 'paisley') alt = { ...row.p, mirror: !row.p.mirror };
      if (row.motif === 'knot') alt = { ...alt, n: row.p.n, P: row.p.P }; // gleiches Raster, andere Bruchstellen
      const B = M.draw(mw, h, alt, ctx);
      bodyB = B.body + dotsFor(B.regions, ctx, seedBase + 5000);
    }
    let edge = A.edge;
    if (opts.gussets && GUSSET_BOX[row.motif] && row.fx?.gusset !== 'none') edge = drawGusset(row.fx?.gusset || 'drop', tw, h, GUSSET_BOX[row.motif], ctx);

    // Die Borte (trim) zählt beim Versatz nicht mit, sonst hinge er davon ab, ob eine da ist
    const trim = row.role === 'trim';
    const off = ((opts.offset && !trim && motifIdx % 2 === 1 ? 0.5 : 0) + (row.shift || 0)) % 1 * tw;
    if (!trim) motifIdx++;

    const med = row.role === 'main' && row.m === 1 ? medallion : null;
    // Punktgirlanden und überlappende Zeilen: jede Kachel entfällt, die in das Mittelstück hineinragt
    const under = !med && (row.motif === 'swag' || row.overlap) ? medallion : null;

    let tiles = '';
    const inset = (tw - mw) / 2;
    const reach = (mw * (A.span || 1)) / 2; // halbe Breite des Kachelinhalts
    for (let i = A.span > 1 ? -2 : -1; i <= reps; i++) {
      const x = i * tw + off;
      let content = '';
      const tileVisible = A.span > 1 || (x + tw > 0 && x < L - 1e-6); // breite Ketten ragen in die Nachbarkachel
      const skipTile = (med && Math.abs(x + tw / 2 - med.cx) < med.R * 0.98) || (under && Math.abs(x + tw / 2 - under.cx) - reach < under.R - 1e-6);
      if (tileVisible && !skipTile) {
        const b = ((i % 2) + 2) % 2 === 0 ? bodyA : bodyB;
        content += inset ? g(b, `translate(${n(inset)} 0)`) : b;
      }
      const edgeVisible = x >= -1e-6 && x <= L + 1e-6;
      const skipEdge = (med && Math.abs(x - med.cx) < med.R * (A.wideEdge ? 1.1 : 0.9)) || (under && Math.abs(x - under.cx) < under.R * 0.9 + Math.max(0, reach - tw / 2));
      if (edge && edgeVisible && !skipEdge) content += edge;
      if (content) tiles += `<g transform="translate(${n(x)} 0)">${content}</g>`;
    }

    const t = row.dir === 'down' ? `translate(0 ${n(y + h)}) scale(1 -1)` : `translate(0 ${n(y)})`;
    const sAttr = rowSw !== sw ? ` stroke-width="${n(rowSw)}"` : '';
    parts.push(`<g transform="${t}"${sAttr}>${tiles}</g>`);

    if (med) {
      const kind = design.medallion.kind || (design.organic ? 'lotus' : 'fan');
      const medW = 2 * med.R;
      // Krone bleibt in ihrer Zeile (Strahl und Punkt liefen sonst in die Nachbarzeile)
      const medH = kind === 'fan' ? med.R : kind === 'krone' ? h : medW * (kind === 'arch' ? 0.75 : 0.62);
      const mctx = makeCtx(rowSw, Math.min(medW, medH) * 0.6);
      mctx.echoStyle = row.fx?.echoStyle || 'line';
      if (row.fx?.echoStyle === 'none') mctx.echoGap = 0;
      // Krone (jewel.js): nur aus dem Baukasten, gefüllte Flächen ohne Kontur
      const D = kind === 'krone' ? { body: drawCrown(medW, medH, design.medallion.krone, rowSw) } : MOTIFS[kind].draw(medW, medH, design.medallion[kind], mctx);
      const content = D.body + dotsFor(D.regions, mctx, design.seed * 31 + 9999);
      overlays.push(
        `<g transform="${t}"${sAttr}><g transform="translate(${n(med.cx - med.R)} ${n(h - medH)})">${content}</g></g>`
      );
      if (row.dir === 'down') maxY = Math.max(maxY, y + medH);
      else minY = Math.min(minY, y + h - medH);
      if (firstMedallionX === null) firstMedallionX = med.cx;
      // Darunter nur ausgesparte Girlanden: Der Anhänger hängt direkt an der Spitze statt an der Bandunterkante
      const below = design.rows.slice(ri + 1);
      if (row.dir === 'down' && below.every((r) => r.open || r.motif === 'swag' || r.overlap)) tipY = y + medH;
    }
    bottom = Math.max(bottom, y + h);
    y = bottom - (row.dir === 'up' && ri < design.rows.length - 1 ? overlap : 0);
  });

  const H = bottom;
  maxY = Math.max(maxY, H);

  // Anhänger unter dem Mittelstück (nur bei nicht gespiegelten Bändern)
  if (opts.center && !design.symmetric && design.medallion.pendant !== 'none' && firstMedallionX !== null) {
    const cx = firstMedallionX;
    const u = w * 0.45;
    const y0 = tipY ?? H;
    const kind = design.medallion.pendant;
    let s = '';
    if (kind === 'kristall') {
      const P = crystalPendant(cx, y0, u, sw);
      s += P.svg;
      maxY = Math.max(maxY, P.bottom);
    } else if (kind === 'chain') {
      let yy = y0;
      [0.16, 0.13, 0.1].forEach((f) => {
        s += circle(cx, yy + u * f + u * 0.1, Math.max(u * f, sw * 0.6));
        yy += u * (2 * f + 0.12);
      });
      s += path(dropPath(cx, yy, yy + u * 0.7, u * 0.18), true);
      maxY = Math.max(maxY, yy + u * 0.7);
    } else if (kind === 'feather') {
      // Feder-Motiv kopfüber: Kiel oben am Faden
      const fw = w * 0.7;
      const fh = fw * 1.7;
      const top = y0 + u * 0.5;
      const F = MOTIFS.peacock.draw(fw, fh, MOTIFS.peacock.variant(createRng(design.seed)), makeCtx(sw, fw));
      s += line(cx, y0, cx, top) + g(F.body, `translate(${n(cx - fw / 2)} ${n(top + fh)}) scale(1 -1)`);
      maxY = Math.max(maxY, top + fh);
    } else if (kind === 'tassel') {
      s += line(cx, y0, cx, y0 + u * 0.35);
      s += circle(cx, y0 + u * 0.55, u * 0.2, false);
      s += path(dropPath(cx, y0 + u * 0.78, y0 + u * 1.7, u * 0.26), true);
      maxY = Math.max(maxY, y0 + u * 1.7);
    } else {
      s += line(cx, y0, cx, y0 + u * 0.4);
      // Spitze nach oben am Faden, rundes Ende unten
      s += path(dropPath(cx, y0 + u * 0.4, y0 + u * 1.5, u * 0.3), true);
      s += circle(cx, y0 + u * 1.8, Math.max(u * 0.11, sw * 0.7));
      maxY = Math.max(maxY, y0 + u * 1.95);
    }
    overlays.push(s);
  }

  const pad = sw * 1.5;
  const vbY = minY - pad;
  const vbH = maxY - minY + 2 * pad;
  const on = OPTIONS.filter((o) => opts[o.key]).map((o) => o.key).join(',') || 'keine';
  const desc = `Bandmuster seed=${design.seed} stil=${design.style} verspieltheit=${design.complexity.toFixed(2)} symmetrisch=${design.symmetric} laenge=${L}mm wiederholungen=${repeats} linie=${sw}mm optionen=${on}${Object.keys(shapes).length ? ' formen=' + JSON.stringify(shapes, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)) : ''}${design.kit ? ' aufbau=' + JSON.stringify(design.kit) : ''}`;

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(L)}mm" height="${n(vbH)}mm" viewBox="0 ${n(vbY)} ${n(L)} ${n(vbH)}">` +
    `<desc>${desc}</desc>` +
    `<defs><clipPath id="band"><rect x="0" y="${n(vbY)}" width="${n(L)}" height="${n(vbH)}"/></clipPath></defs>` +
    `<g clip-path="url(#band)" fill="none" stroke="#000" stroke-width="${n(sw)}" stroke-linecap="round" stroke-linejoin="round">` +
    parts.join('') +
    overlays.join('') +
    `</g></svg>`;

  return { svg, width: L, height: vbH, lines };
}
