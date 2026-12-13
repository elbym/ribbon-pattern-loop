// Rendert Beispielbänder als SVG (und PNG, falls rsvg-convert installiert ist).
// Aufruf: npm run render -- [stil] [anzahl] [startSeed]
//   z. B. npm run render -- mehndi 6 100
// Stil "feder" rendert Einzelfedern in allen Looks: npm run render -- feder 4 1
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { generate, describe, renderFeather, LOOKS } from '../src/engine/index.js';

// Optional 4. Argument: Optionen, kommagetrennt, z. B. weight,echo,organic  (oder "all")
const [style = 'mixed', count = '6', start = '1', optArg = ''] = process.argv.slice(2);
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
      seed, style, complexity: cx, symmetric: sym, length: 200, repeats: 8, strokeWidth: 0.5, opts,
    });
    const name = `out/${style}-${seed}-c${cx}${sym ? '-sym' : ''}`;
    save(name, svg);
    console.log(name, `${height.toFixed(1)}mm`, describe(design));
  }
}
