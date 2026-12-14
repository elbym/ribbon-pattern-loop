// Selbstprüfung der Engine: npm run check. Bricht beim ersten Fehler ab.
import assert from 'node:assert/strict';
import { generate, kitFrom, MOTIFS, STYLES, PARTS, createRng, cleanParts } from '../src/engine/index.js';

const numbers = (s) => (s.match(/-?\d+\.?\d*/g) || []).map(Number);
const body = (svg) => svg.replace(/<desc>.*?<\/desc>/s, '');

// 1. Gewürfeltes Muster und derselbe Aufbau aus dem Baukasten sehen gleich aus (Rundung in cleanKit: < 0,02 mm)
for (const style of Object.keys(STYLES)) {
  for (let seed = 1; seed <= 40; seed++) {
    for (const symmetric of [false, true]) {
      const o = { seed, style, complexity: 0.7, symmetric, length: 200, repeats: 8, strokeWidth: 0.5, opts: { rhythm: true, center: true } };
      const a = generate(o);
      const b = generate({ ...o, kit: kitFrom(a.design) });
      const p = numbers(body(a.svg));
      const q = numbers(body(b.svg));
      assert.equal(p.length, q.length, `Baukasten ≠ Würfel: ${style} ${seed}`);
      p.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 0.02, `Baukasten ≠ Würfel: ${style} ${seed} (${v} / ${q[i]})`));
    }
  }
}

// 2. Girlandenpunkte laufen nicht zusammen: mindestens 0,3 mm frei (Kontur mitgerechnet), auch zur Nachbarkachel
for (const shape of Object.keys(PARTS.swag.shape.options))
  for (const sizes of Object.keys(PARTS.swag.sizes.options))
    for (const rows of [1, 2])
      for (const w of [20, 23, 25])
        for (const sw of [0.4, 0.5, 0.6]) {
          const p = cleanParts('swag', { ...MOTIFS.swag.variant(createRng(1), 0.5), shape, sizes, rows, inner: 'none', edgeDot: false });
          const t = MOTIFS.swag.draw(w, w * 0.6, p, { sw, thin: (s) => s });
          const read = (s, dx) => [...s.matchAll(/<circle cx="(.*?)" cy="(.*?)" r="(.*?)"/g)].map((m) => [+m[1] + dx, +m[2], +m[3]]);
          const dots = [...read(t.edge, 0), ...read(t.body, 0), ...read(t.edge, w), ...read(t.body, w)];
          for (let i = 0; i < dots.length; i++)
            for (let j = 0; j < i; j++) {
              const [a, b] = [dots[i], dots[j]];
              const gap = Math.hypot(a[0] - b[0], a[1] - b[1]) - a[2] - b[2] - sw;
              assert.ok(gap > 0.295, `Girlande zu eng: ${shape}/${sizes}/${rows} Reihen, Kachel ${w}, Linie ${sw}: ${gap.toFixed(2)} mm`);
            }
        }

console.log('Alles in Ordnung.');
