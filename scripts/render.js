// Rendert Beispielbänder als SVG (und PNG, falls rsvg-convert installiert ist).
// Aufruf: npm run render -- [stil] [anzahl] [startSeed]
//   z. B. npm run render -- mehndi 6 100
// Stil "feder" rendert Einzelfedern in allen Looks: npm run render -- feder 4 1
// Stil "lilie" rendert Lilien in allen Looks:        npm run render -- lilie 4 1
// Stil "koerper" rendert Körperformen (Paar) in allen Looks, Kurven-Vorlage wechselt je Nummer: npm run render -- koerper 5 1
// Stil "endstueck" rendert jedes Endstück an den Strang-Looks (Ende/Anfang im Wechsel): npm run render -- endstueck 2 1
// Stil "schmuck" rendert die Schmuck-Motive (nur Baukasten) mit den neuen Trennlinien, Krone und Kristall-Anhänger:
//   npm run render -- schmuck 3 1 all
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { generate, describe, renderFeather, LOOKS, renderLily, LILY_LOOKS, lilySliders, renderBody, BODY_LOOKS, SPINE_PRESETS, presetGap, TIP_KINDS, TIP_DEFAULT, MOTIFS, createRng, cleanKit } from '../src/engine/index.js';

// Optional 4. Argument: Optionen, kommagetrennt, z. B. weight,echo,organic  (oder "all", "-" = keine)
// Optional 5. und 6. Argument: Länge in mm und Dichte, z. B. npm run render -- lace 4 1 all 550 22
const [style = 'mixed', count = '6', start = '1', optArg = '', length = '200', repeats = '8'] = process.argv.slice(2);
const ALL = ['weight', 'echo', 'dotwork', 'organic', 'rhythm', 'center', 'gussets', 'offset'];
const keys = optArg === 'all' ? ALL : optArg.split(',').filter(Boolean);
const opts = Object.fromEntries(keys.map((k) => [k, true]));
mkdirSync('out', { recursive: true });

function save(name, svg) {
  writeFileSync(`${name}.svg`, svg);
  try {
    execSync(`rsvg-convert -d 150 -p 150 -b white ${name}.svg -o ${name}.png`);
  } catch { /* kein rsvg-convert */ }
}

for (let i = 0; i < +count; i++) {
  const seed = +start + i;
  if (style === 'schmuck') {
    for (const motif of ['gems', 'crystals', 'bowls', 'antler', 'curlheart']) {
      const M = MOTIFS[motif];
      const p = M.variant(createRng(seed * 13 + motif.length), 0.7);
      const seps = ['kette', 'perlen'];
      const rows = [
        { type: 'sep', kind: seps[seed % 2] },
        { type: 'motif', motif, role: 'main', m: 1, dir: 'down', aspect: (M.aspect.main[0] + M.aspect.main[1]) / 2, p },
        { type: 'sep', kind: seps[(seed + 1) % 2] },
        { type: 'motif', motif, role: 'filler', m: 2, dir: 'down', aspect: M.aspect.small[0], p },
      ];
      const kit = cleanKit({ rows, medallion: { kind: seed % 2 ? 'krone' : 'fan', pendant: 'kristall' } });
      const { svg, width, height } = generate({ seed, style: 'geometric', complexity: 0.6, symmetric: false, length: +length, repeats: +repeats, strokeWidth: 0.5, opts, kit });
      save(`out/schmuck-${motif}-${seed}`, svg);
      console.log(`out/schmuck-${motif}-${seed}`, `${width.toFixed(1)} × ${height.toFixed(1)} mm`);
    }
    continue;
  }
  if (style === 'endstueck') {
    const keys = Object.keys(SPINE_PRESETS);
    const pk = keys[i % keys.length];
    for (const kind of Object.keys(TIP_KINDS).filter((k) => k !== 'none'))
      for (const look of ['fein', 'breit', 'fahne', 'tribal']) {
        const tip = { ...TIP_DEFAULT, kind, at: i % 2 ? 'anfang' : 'ende', dots: i % 2 ? 'none' : 'aussen' };
        const { svg, width, height } = renderBody({ seed, look, spine: SPINE_PRESETS[pk].pts, gap: presetGap(pk, 280), tip });
        save(`out/endstueck-${kind}-${look}-${pk}-${seed}`, svg);
        console.log(`out/endstueck-${kind}-${look}-${pk}-${seed}`, `${width.toFixed(1)} × ${height.toFixed(1)} mm`);
      }
    continue;
  }
  if (style === 'koerper') {
    const keys = Object.keys(SPINE_PRESETS);
    const pk = keys[i % keys.length];
    for (const look of Object.keys(BODY_LOOKS)) {
      const { svg, width, height } = renderBody({ seed, look, spine: SPINE_PRESETS[pk].pts, gap: presetGap(pk, 280) });
      save(`out/koerper-${look}-${pk}-${seed}`, svg);
      console.log(`out/koerper-${look}-${pk}-${seed}`, `${width.toFixed(1)} × ${height.toFixed(1)} mm`);
    }
    continue;
  }
  if (style === 'lilie') {
    for (const look of Object.keys(LILY_LOOKS)) {
      const { svg, width, height } = renderLily({ seed, look, ...lilySliders(look, seed) });
      save(`out/lilie-${look}-${seed}`, svg);
      console.log(`out/lilie-${look}-${seed}`, `${width.toFixed(1)} × ${height.toFixed(1)} mm`);
    }
    continue;
  }
  if (style === 'feder') {
    for (const look of Object.keys(LOOKS)) {
      const { svg, width, height } = renderFeather({ seed, look, curve: look === 'ornament' ? 0 : i % 2 ? -45 : 45 });
      save(`out/feder-${look}-${seed}`, svg);
      console.log(`out/feder-${look}-${seed}`, `${width.toFixed(1)} × ${height.toFixed(1)} mm`);
    }
    continue;
  }
  for (const [cx, sym] of [[0.3, false], [0.8, false], [0.6, true]]) {
    const { svg, design, height } = generate({
      seed, style, complexity: cx, symmetric: sym, length: +length, repeats: +repeats, strokeWidth: 0.5, opts,
    });
    const name = `out/${style}-${seed}-c${cx}${sym ? '-sym' : ''}`;
    save(name, svg);
    console.log(name, `${height.toFixed(1)}mm`, describe(design));
  }
}
