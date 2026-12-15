// Selbstprüfung der Engine: npm run check. Bricht beim ersten Fehler ab.
import assert from 'node:assert/strict';
import { renderLily, LILY_LOOKS, lilySliders, lilyLookVariant, cleanLily, generate, kitFrom, MOTIFS, STYLES, PARTS, createRng, cleanParts, GARTER_PRESETS, compose, OPTIONS, bend, coneMap, limb, printPages } from '../src/engine/index.js';
import { stipple, hatchIn, pointInPoly } from '../src/engine/geom.js';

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
        for (const sw of [0.4, 0.5, 0.6]) for (const inset of [0, 0.1]) for (const span of [1, 2]) {
          const p = cleanParts('swag', { ...MOTIFS.swag.variant(createRng(1), 0.5), shape, sizes, rows, inset, span, inner: 'none', edgeDot: false });
          const t = MOTIFS.swag.draw(w, w * 0.6, p, { sw, thin: (s) => s });
          const read = (s, dx) => [...s.matchAll(/<circle cx="(.*?)" cy="(.*?)" r="(.*?)"/g)].map((m) => [+m[1] + dx, +m[2], +m[3]]);
          const dots = (span > 1 ? [-1, 0, 1, 2] : [0, 1]).flatMap((i) => [...read(t.edge, i * w), ...read(t.body, i * w)]);
          for (let i = 0; i < dots.length; i++)
            for (let j = 0; j < i; j++) {
              const [a, b] = [dots[i], dots[j]];
              const gap = Math.hypot(a[0] - b[0], a[1] - b[1]) - a[2] - b[2] - sw;
              assert.ok(gap > 0.295, `Girlande zu eng: ${shape}/${sizes}/${rows} Reihen, Spannweite ${span}, Kachel ${w}, Linie ${sw}: ${gap.toFixed(2)} mm`);
            }
        }

// Vorlagen: Die Nummern ergeben noch das versprochene Hauptmotiv
for (const t of GARTER_PRESETS)
  assert.ok(compose({ seed: t.seed, style: 'garter', complexity: 0.7 }).rows.some((r) => r.role === 'main' && r.motif === t.main), `Vorlage ${t.label}`);

// Dotwork: zwischen zwei Punkten bleiben mindestens 0,3 mm Haut
{
  const r = 0.15;
  const dots = stipple({ poly: [[0, 0], [20, 0], [20, 20], [0, 20]] }, { seed: 1, r, clear: 0.6 });
  assert.ok(dots.length > 100);
  dots.forEach(([x, y], i) => dots.slice(i + 1).forEach(([a, b]) => assert.ok(Math.hypot(a - x, b - y) >= 2 * r + 0.3 - 1e-9, 'Dotwork zu dicht')));
}

// Vorschau auf der Haut: Rand trifft die Punkte, Maßstab = sichtbare Breite · π / Umfang, Wölbung nur entlang der Achse
{
  const pts = [[100, 50], [300, 50], [120, 250], [280, 250]];
  const m = limb(pts, 0.2, 500);
  const near = (p, q) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6, `${p} statt ${q}`);
  near(m.point(-Math.PI / 2, 0), pts[0]);
  near(m.point(Math.PI / 2, 0), pts[1]);
  near(m.point(Math.PI / 2, 200 / m.px), pts[3]);
  near(m.point(0, 0), [200, 70]);
  assert.ok(Math.abs(m.px - (200 * Math.PI) / 500) < 1e-9);
}

// 3. Netz: Linien bleiben in der Kontur und im Loch frei
{
  const box = (a, b) => [[a, a], [b, a], [b, b], [a, b]];
  const lines = hatchIn([box(0, 10), box(4, 6)], 1, 0.96, [5, 5]);
  assert.ok(lines.length > 10);
  for (const [a, b] of lines)
    for (let t = 0.02; t < 1; t += 0.04) {
      const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      assert.ok(pointInPoly(x, y, box(-0.01, 10.01)) && !pointInPoly(x, y, box(4.01, 5.99)), 'Netz ragt über die Kontur');
    }
}

// 4. Kegelform: Maße stimmen, Enden liegen auf Strahlen durch den Mittelpunkt, jeder Stil lässt sich biegen
{
  const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `Kegelform: ${a} statt ${b}`);
  for (const lower of [530, 400, 600]) {
    const { R, map } = coneMap(550, lower, 40);
    for (const [y, girth] of [[0, 550], [40, lower]]) {
      let sum = 0;
      for (let i = 0; i < 2000; i++) {
        const [a, b] = [map([(550 * i) / 2000, y]), map([(550 * (i + 1)) / 2000, y])];
        sum += Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
      near(sum, girth, 0.01);
    }
    const center = [275, R];
    for (const x of [0, 550]) {
      const [a, b] = [map([x, 0]), map([x, 40])];
      near(Math.hypot(a[0] - b[0], a[1] - b[1]), 40);
      near((a[0] - center[0]) * (b[1] - center[1]) - (a[1] - center[1]) * (b[0] - center[0]), 0, 1e-4);
    }
  }
  const all = Object.fromEntries(OPTIONS.map((o) => [o.key, true]));
  for (const style of Object.keys(STYLES))
    for (let seed = 1; seed <= 25; seed++)
      for (const opts of [{}, all]) {
        const a = generate({ seed, style, complexity: 0.8, symmetric: seed % 2 === 0, length: 550, repeats: 22, strokeWidth: 0.5, opts });
        // Fast gerader Kegel: jede Zahl im Kreis-Element bleibt fast gleich, und nichts wird NaN
        const b = bend(a, { lower: 530, dist: 60 });
        assert.ok(b && !/NaN|undefined|transform=/.test(b.svg), `Kegelform: ${style} ${seed}`);
        assert.equal(b.svg.match(/<(path|circle)/g).length, a.svg.match(/<(path|circle|rect|ellipse)/g).length);
      }
  const band = generate({ seed: 1, style: 'garter', complexity: 0.5, symmetric: false, length: 550, repeats: 22, strokeWidth: 0.5 });
  assert.equal(bend(band, { lower: 550, dist: 40 }), band);
  assert.equal(bend(band, { lower: 50, dist: 10 }), null);
  assert.equal(printPages(band.svg).length, 3);
}


// Lilie: jede Nummer in jedem Look ergibt ein gültiges, rein schwarzes SVG; Punkte halten 0,3 mm Abstand
for (const look of Object.keys(LILY_LOOKS))
  for (let seed = 1; seed <= 12; seed++) {
    const p = lilyLookVariant(look, seed);
    for (const [k, v] of Object.entries(p))
      if (typeof v === 'number') assert.ok(Math.abs(cleanLily(p)[k] - v) < 1e-3, `Lilie ${look} ${seed}: ${k} außerhalb der Regler`);
    const { svg, width, height } = renderLily({ seed, look, ...lilySliders(look, seed) });
    assert.ok(width > 10 && height > 20 && !/NaN|Infinity/.test(svg), `Lilie ${look} ${seed}: kaputt`);
    assert.ok(!/#(?!000\b)[0-9a-f]{3,6}|white|#fff/i.test(body(svg)), `Lilie ${look} ${seed}: nicht nur Schwarz`);
    const dots = [...svg.matchAll(/<circle cx="(.*?)" cy="(.*?)" r="(.*?)"/g)].map((m) => m.slice(1).map(Number));
    for (let i = 0; i < dots.length; i++)
      for (let j = 0; j < i; j++) {
        const gap = Math.hypot(dots[i][0] - dots[j][0], dots[i][1] - dots[j][1]) - dots[i][2] - dots[j][2];
        assert.ok(gap > 0.295, `Lilie ${look} ${seed}: Punkte zu eng (${gap.toFixed(2)} mm)`);
      }
  }

console.log('Alles in Ordnung.');
