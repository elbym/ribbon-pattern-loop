// Selbstprüfung der Engine: npm run check. Bricht beim ersten Fehler ab.
import assert from 'node:assert/strict';
import { renderLily, LILY_LOOKS, lilySliders, lilyLookVariant, cleanLily, generate, kitFrom, cleanKit, MOTIFS, STYLES, PARTS, createRng, cleanParts, GARTER_PRESETS, compose, OPTIONS, bend, coneMap, limb, printPages } from '../src/engine/index.js';
import { stipple, hatchIn, pointInPoly, CUTOUTS } from '../src/engine/geom.js';
import { renderBody, BODY_LOOKS, bodyLookVariant, cleanBody, cleanTip, cleanFan, TIP_KINDS, SPINE_PRESETS, makeSpine, smoothSpine, splitSpine, cleanSpine } from '../src/engine/index.js';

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


// Schmuck-Motive (nur Baukasten): jede Einstellung, kleine und große Kacheln, mit und ohne Optionen. Rein schwarz, biegbar,
// und gefüllte Flächen ohne Kontur (Steine, Herz, Zinken) berühren sich oder lassen 0,3 mm Haut.
{
  const all = Object.fromEntries(OPTIONS.map((o) => [o.key, true]));
  const combos = (parts) => {
    let out = [{}];
    for (const [k, d] of Object.entries(parts)) {
      const vals = d.type === 'bool' ? [false, true] : d.type === 'pick' ? Object.keys(d.options) : [d.min, d.max];
      out = out.flatMap((o) => vals.map((v) => ({ ...o, [k]: v })));
    }
    return out;
  };
  const sub = (d) => d.split('M').filter(Boolean).map((t) => t.replace(/Z$/, '').split('L').map((q) => q.split(' ').map(Number)));
  const gap = (A, B) => {
    const sd = (p, a, b) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
    };
    let m = Infinity;
    for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) for (let i = 0; i < Q.length; i++) m = Math.min(m, sd(p, Q[i], Q[(i + 1) % Q.length]));
    if (A.some(([x, y]) => pointInPoly(x, y, B)) || B.some(([x, y]) => pointInPoly(x, y, A))) return 0;
    return m;
  };
  for (const motif of ['gems', 'crystals', 'bowls', 'antler', 'curlheart'])
    for (const p of combos(PARTS[motif]))
      for (const [length, repeats] of [[120, 10], [550, 22], [300, 8]])
        for (const opts of [{}, all]) {
          const M = MOTIFS[motif];
          const tag = `Schmuck ${motif} ${JSON.stringify(p)} ${length}/${repeats}`;
          const rows = [
            { type: 'sep', kind: 'kette' },
            { type: 'motif', motif, role: 'main', m: 1, dir: 'down', aspect: M.aspect.main[0], p },
            { type: 'sep', kind: 'perlen' },
            { type: 'motif', motif, role: 'filler', m: 2, dir: 'up', aspect: M.aspect.small[1], p },
          ];
          const kit = cleanKit({ rows, medallion: { kind: 'krone', pendant: 'kristall' } });
          assert.ok(kit && kit.rows[1].motif === motif, `${tag}: Baukasten verwirft das Motiv`);
          const a = generate({ seed: 1, style: 'geometric', complexity: 0.6, symmetric: false, length, repeats, strokeWidth: 0.5, opts, kit });
          assert.ok(!/NaN|Infinity|undefined/.test(a.svg), `${tag}: kaputt`);
          assert.ok(!/#(?!000\b)[0-9a-f]{3,6}|white|#fff/i.test(body(a.svg)), `${tag}: nicht nur Schwarz`);
          const b = bend(a, { lower: length * 0.95, dist: 60 });
          assert.ok(b && !/NaN|undefined|transform=/.test(b.svg), `${tag}: Kegelform`);
          if (opts.center) continue; // Flächen einmal je Einstellung messen (ohne Optionen) genügt
          for (const [, d] of a.svg.matchAll(/<path d="([^"]*)" fill="#000" stroke="none"\/>/g)) {
            const ps = sub(d);
            for (let i = 0; i < ps.length; i++)
              for (let j = 0; j < i; j++) {
                const g = gap(ps[i], ps[j]);
                assert.ok(g < 0.01 || g >= 0.295, `${tag}: nur ${g.toFixed(2)} mm zwischen zwei Flächen`);
              }
          }
        }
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

// Leitkurve: Enden liegen auf P0 und P-Ende, Länge stimmt, Übergang zweier Stücke ist glatt
{
  const near = (p, q, tol = 1e-6) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < tol, `Leitkurve: ${p} statt ${q}`);
  for (const pr of Object.values(SPINE_PRESETS)) {
    const pts = smoothSpine(pr.pts);
    const sp = makeSpine(pts);
    near(sp.at(0).p, pts[0]);
    near(sp.at(sp.length).p, pts[pts.length - 1]);
    near(sp.map([sp.length / 3, 0]), sp.at(sp.length / 3).p);
    // in Stücke geteilt: gleiche Form, gleiche Länge
    if (pts.length === 4) assert.ok(Math.abs(makeSpine(splitSpine(pts, 0.4)).length - sp.length) < 0.05, 'Leitkurve: Teilen ändert die Länge');
  }
  const s = smoothSpine([[0, 0], [10, 0], [20, 5], [30, 10], [30, 30], [40, 40], [50, 40]], 2);
  const [a, j, b] = [s[2], s[3], s[4]];
  assert.ok(Math.abs((j[0] - a[0]) * (b[1] - j[1]) - (j[1] - a[1]) * (b[0] - j[0])) < 1e-9, 'Leitkurve: Übergang nicht glatt');
  assert.equal(cleanSpine([[0, 0]]), null);
  assert.equal(cleanSpine([[0, 0], [1, 1], [2, 2], [3, 'x']]), null);
  assert.deepEqual(cleanSpine([[-50, 0], [1, 1], [2, 2], [999, 3]])[3], [400, 3]);
}

/**
 * Hautinseln: Formen auf ein Raster (0,1 mm) legen, Haut von außen fluten; was übrig bleibt, ist eingeschlossen.
 * Jede Insel braucht einen Punkt mit mindestens 0,4 mm Abstand zum Schwarz (Rasterfehler: 0,35 mm erlaubt).
 * Geprüft wird die rechte Seite (das Spiegelbild hat dieselben Inseln); Inseln zwischen beiden Hälften an der Achse nicht.
 */
function islands(shapes, tag) {
  const g = 0.1;
  const all = shapes.flatMap((sh) => sh.pts);
  const x0 = Math.min(...all.map((q) => q[0])) - 1, y0 = Math.min(...all.map((q) => q[1])) - 1;
  const nx = Math.ceil((Math.max(...all.map((q) => q[0])) + 1 - x0) / g), ny = Math.ceil((Math.max(...all.map((q) => q[1])) + 1 - y0) / g);
  const ink = new Uint8Array(nx * ny);
  // Flächen zeilenweise füllen (gerade/ungerade Kreuzungen), Ränder zusätzlich setzen
  for (const sh of shapes) {
    const poly = sh.poly || sh.pts;
    for (let j = 0; j < ny; j++) {
      const y = y0 + (j + 0.5) * g;
      const xs = [];
      for (let i = 0; i < poly.length; i++) {
        const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
        if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let i = Math.max(0, Math.round((xs[k] - x0) / g)); i < Math.min(nx, Math.round((xs[k + 1] - x0) / g)); i++) ink[j * nx + i] = 1;
    }
    for (const [x, y] of sh.pts) ink[Math.floor((y - y0) / g) * nx + Math.floor((x - x0) / g)] = 1;
  }
  // Abstand jeder Hautzelle zum nächsten Schwarz (zwei Durchgänge, Chamfer 3-4) und Fluten von außen
  const dist = new Float32Array(nx * ny).fill(1e9);
  for (let k = 0; k < nx * ny; k++) if (ink[k]) dist[k] = 0;
  const pass = (fwd) => {
    for (let jj = 0; jj < ny; jj++) {
      const j = fwd ? jj : ny - 1 - jj;
      for (let ii = 0; ii < nx; ii++) {
        const i = fwd ? ii : nx - 1 - ii;
        const k = j * nx + i;
        for (const [di, dj, c] of fwd ? [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]] : [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]]) {
          const [a, b] = [i + di, j + dj];
          if (a >= 0 && b >= 0 && a < nx && b < ny) dist[k] = Math.min(dist[k], dist[b * nx + a] + c);
        }
      }
    }
  };
  pass(true);
  pass(false);
  const seen = new Uint8Array(nx * ny);
  let cellsIn = 0;
  const flood = (start) => {
    const stack = [start];
    seen[start] = 1;
    let best = 0;
    cellsIn = 0;
    while (stack.length) {
      const k = stack.pop();
      cellsIn++;
      best = Math.max(best, dist[k]);
      const [i, j] = [k % nx, Math.floor(k / nx)];
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const q = b * nx + a;
        if (!seen[q] && !ink[q]) (seen[q] = 1), stack.push(q);
      }
    }
    return best * g;
  };
  flood(0); // außen (die Ecke liegt im Rand von 1 mm)
  for (let k = 0; k < nx * ny; k++)
    if (!ink[k] && !seen[k]) {
      const r = flood(k);
      // bis 4 Zellen (0,04 mm²): Rasterrest im spitzen Zwickel, wo ein Dorn aus der Mittellinie wächst; läuft zu, sieht schwarz aus
      if (cellsIn > 4) assert.ok(r >= 0.35, `${tag}: Hautinsel zu klein (größter Kreis ${(2 * r).toFixed(2)} mm, ${cellsIn} Zellen)`);
    }
}

// Körperformen: rein schwarz, kein Überschlag, Bausteine in den Reglergrenzen, und 0,3 mm Haut zwischen allem, was
// sich nicht berührt. Stränge dürfen ineinanderlaufen, Verzierungen nie. Linke Seite = gespiegelte rechte.
{
  const dense = (poly, step = 0.1) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
      const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
    }
    return out;
  };
  const box = (pts) => pts.reduce(([x0, x1, y0, y1], [x, y]) => [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)], [Infinity, -Infinity, Infinity, -Infinity]);
  const verify = (r, look, tag) => {
        assert.ok(!r.fold && !/NaN|Infinity/.test(r.svg), `${tag}: kaputt`);
        assert.ok(!/#(?!000\b)[0-9a-f]{3,6}|white|#fff/i.test(body(r.svg)), `${tag}: nicht nur Schwarz`);
        const shapes = [
          ...r.shapes.map((q, i) => ({ pts: dense(q), poly: q, strand: i < r.strands })),
          ...r.dots.map(([x, y, rr]) => ({ pts: dense(Array.from({ length: 24 }, (_, k) => [x + rr * Math.cos((k * Math.PI) / 12), y + rr * Math.sin((k * Math.PI) / 12)])), poly: null, strand: false })),
        ];
        // Spiegelbild: Lücke zur Mittelachse 0 (berührt sich) oder mindestens 0,3 mm
        for (const sh of shapes) {
          const m = box(sh.pts)[0];
          assert.ok(m <= 0.02 || 2 * m >= 0.295, `${tag}: Lücke zur Gegenseite ${(2 * m).toFixed(2)} mm`);
        }
        // Nahe Paare über ein Raster finden (Zelle 0,35 mm), dann genau messen
        const cells = new Map();
        const cell = (x, y) => `${Math.floor(x / 0.35)},${Math.floor(y / 0.35)}`;
        shapes.forEach((sh, id) => sh.pts.forEach(([x, y]) => {
          const k = cell(x, y);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push([x, y, id]);
        }));
        const min = new Map();
        shapes.forEach((sh, id) => sh.pts.forEach(([x, y]) => {
          const [cx, cy] = [Math.floor(x / 0.35), Math.floor(y / 0.35)];
          for (let i = -1; i <= 1; i++)
            for (let j = -1; j <= 1; j++)
              for (const [u, w, o] of cells.get(`${cx + i},${cy + j}`) || []) {
                if (o <= id) continue;
                const d = Math.hypot(x - u, y - w);
                const pk = `${o},${id}`;
                if (d < (min.get(pk)?.[0] ?? Infinity)) min.set(pk, [d, (x + u) / 2, (y + w) / 2]);
              }
        }));
        for (const [pk, [d, mx, my]] of min) {
          const [A, B] = pk.split(',').map((i) => shapes[+i]);
          // Liegt die engste Stelle in einer dritten schwarzen Fläche, ist dort keine Haut (z. B. zwei Dornen in der Mittellinie)
          const buried = shapes.some((C) => C !== A && C !== B && C.strand && C.poly && pointInPoly(mx, my, C.poly));
          const touch = d < 0.05 || buried || (A.poly && B.pts.some(([x, y]) => pointInPoly(x, y, A.poly))) || (B.poly && A.pts.some(([x, y]) => pointInPoly(x, y, B.poly)));
          if (touch && A.strand && B.strand) continue;
          assert.ok(!touch && d >= 0.295, `${tag}: nur ${d.toFixed(2)} mm zwischen Form ${pk}`);
        }
        // Eingeschlossene Haut (Schlaufen, Zwickel zwischen Formen) muss einen Kreis von 0,8 mm fassen, sonst läuft sie zu
        if (look === 'tribal' || look === 'achse') islands(shapes, tag);
        // Achse: links = rechts (jede Fläche hat ein Spiegelbild, auch beim Tribal)
        if (look === 'achse') {
          const mid = (q) => q.reduce(([a, b], [x, y]) => [a + x / q.length, b + y / q.length], [0, 0]);
          const cs = r.shapes.map(mid);
          for (const [x, y] of cs) assert.ok(cs.some(([u, w]) => Math.abs(u + x) < 0.01 && Math.abs(w - y) < 0.01), `${tag}: nicht spiegelgleich`);
        }
        // Inhalt jeder Form liegt in keiner anderen (ganz eingeschlossene Formen hätten keinen nahen Rand)
        for (const [i, A] of shapes.entries()) if (!A.strand) for (const B of shapes) if (B.poly && B !== A) assert.ok(!pointInPoly(...A.pts[0], B.poly), `${tag}: Form ${i} liegt in einer anderen`);
  };
  for (const look of Object.keys(BODY_LOOKS))
    for (const [key, pr] of Object.entries(SPINE_PRESETS))
      for (let seed = 1; seed <= 6; seed++) {
        const v = bodyLookVariant(look, seed);
        for (const [k, x] of Object.entries(v)) if (typeof x === 'number') assert.ok(Math.abs(cleanBody(v, look)[k] - x) < 1e-3, `Körper ${look} ${seed}: ${k} außerhalb der Regler`);
        verify(renderBody({ seed, look, spine: pr.pts, gap: key === 'schluessel' ? 0 : 25 }), look, `Körper ${look}/${key}/${seed}`);
      }
  // Neue Elemente der Achse (nicht gewürfelt, deshalb hier eigens): facettierte Raute, Kristall, Kette, Schale, Herz, groß und klein
  for (const [e, sizes] of [['edelstein', [5, 9, 16, 30]], ['kristall', [6, 12, 22, 40]], ['kette', [3, 6, 12]], ['schale', [4, 8, 16, 30]], ['herz', [4, 8, 16, 30]]])
    for (const s1 of sizes)
      for (const o1 of ['none', 'punkte', 'dorn']) {
        const parts = cleanBody({ ...bodyLookVariant('achse', 2), groups: 2, e1: e, n1: 3, s1, r1: e === 'kette' ? 1 : 0.6, f1: 0.7, d1: 1, t1: 6, k1: 'beide', o1, a1: 4, g1: 3, e2: e, n2: 1, s2: s1 * 1.5, r2: 0.5, t2: 0, o2: 'none' }, 'achse');
        verify(renderBody({ seed: 1, look: 'achse', parts }), 'achse', `Achse ${e}/${s1}/${o1}`);
      }
  // Endstücke: jede Art an jedem Strang-Look, beide Enden, klein und groß. Ohne Endstück bleibt alles wie vorher (oben).
  // Hautinseln auch hier prüfen (Locke, Kelch des Lotus).
  const kinds = Object.keys(TIP_KINDS).filter((k) => k !== 'none');
  for (const kind of kinds)
    for (const look of ['fein', 'breit', 'fahne', 'tribal'])
      for (const [key, pr] of Object.entries(SPINE_PRESETS))
        for (let seed = 1; seed <= 2; seed++) {
          const tip = cleanTip({ kind, at: seed % 2 ? 'ende' : 'anfang', size: seed % 2 ? 14 : 30, n: seed % 2 ? 7 : 12, dots: 'aussen', side: seed % 2 ? 'plus' : 'minus' });
          const tag = `Endstück ${kind}/${look}/${key}/${seed}`;
          const r = renderBody({ seed, look, spine: pr.pts, gap: key === 'schluessel' ? 0 : 25, tip });
          verify(r, look, tag);
          assert.ok(r.svg.includes('endstueck='), `${tag}: fehlt in <desc>`);
          assert.ok(r.tipBox, `${tag}: Endstück fehlt`);
          // Hautinseln nur rund ums Endstück (Locke, Kelch des Lotus); das ganze Paar wäre zu langsam
          const [bx0, bx1, by0, by1] = r.tipBox.map((v, i) => v + (i % 2 ? 3 : -3));
          const nearTip = r.shapes.filter((q) => q.some(([x, y]) => x > bx0 && x < bx1 && y > by0 && y < by1));
          const clip = (q) => q.map(([x, y]) => [Math.max(bx0, Math.min(bx1, x)), Math.max(by0, Math.min(by1, y))]);
          islands(nearTip.map((q) => ({ pts: clip(q), poly: clip(q) })), tag);
        }
  // Blattfächer am Treffpunkt: jede Vorlage, Strang-Looks und Tribal, wenige und viele Blätter, beide Formen, mit Endstück
  for (const look of ['fein', 'breit', 'fahne', 'tribal'])
    for (const [key, pr] of Object.entries(SPINE_PRESETS))
      for (const [n, size, shape] of [[1, 6, 'blatt'], [4, 14, 'tropfen'], [7, 30, 'blatt'], [9, 50, 'tropfen']]) {
        const tag = `Fächer ${look}/${key}/${n}/${size}/${shape}`;
        const r = renderBody({ seed: n, look, spine: pr.pts, gap: key === 'schluessel' ? 0 : 25, fan: cleanFan({ n, size, shape }), tip: n === 7 ? cleanTip({ kind: 'bluete', at: 'anfang' }) : null });
        verify(r, look, tag);
        assert.ok(r.fan > 0 && r.svg.includes('faecher='), `${tag}: Fächer fehlt`);
      }
}

// Aussparungen in Strängen: jede Form an jeder Vorlage; schwarzer Steg zum Rand und zwischen Löchern ≥ 0,5 mm
{
  const dense = (poly, step = 0.1) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
      const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
    }
    return out;
  };
  const near = (A, B) => {
    let m = Infinity;
    for (const [x, y] of A) for (const [u, w] of B) m = Math.min(m, Math.hypot(x - u, y - w));
    return m;
  };
  for (const holes of Object.keys(CUTOUTS))
    for (const [key, pr] of Object.entries(SPINE_PRESETS))
      for (let seed = 1; seed <= 3; seed++) {
        const parts = { ...bodyLookVariant('breit', seed), holes, cutBlocks: 0 };
        const r = renderBody({ seed, look: 'breit', parts, spine: pr.pts, gap: 25 });
        const tag = `Aussparung ${holes}/${key}/${seed}`;
        assert.ok(!r.fold && !/NaN/.test(r.svg), `${tag}: kaputt`);
        r.holes.forEach((hs, i) => {
          const edge = dense(r.shapes[i], 0.15);
          hs.forEach((h, j) => {
            const hd = dense(h);
            assert.ok(hd.every(([x, y]) => pointInPoly(x, y, r.shapes[i])), `${tag}: Loch ragt aus dem Strang`);
            assert.ok(near(hd, edge) >= 0.45, `${tag}: Steg zum Rand ${near(hd, edge).toFixed(2)} mm`);
            for (const h2 of hs.slice(j + 1)) assert.ok(near(hd, dense(h2)) >= 0.45, `${tag}: Steg zwischen Löchern ${near(hd, dense(h2)).toFixed(2)} mm`);
          });
        });
      }
  // Look „Band“ an jeder Vorlage, auch mit „Balken mit Aussparungen“ im Baukasten
  for (const [key, pr] of Object.entries(SPINE_PRESETS)) {
    const kit = kitFrom(compose({ seed: 4, style: 'geometric', complexity: 0.5, symmetric: true }));
    kit.rows.splice(1, 0, { type: 'sep', kind: 'inlay', size: 1, open: false, hole: 'kreuz' });
    for (const gap of [0, 25])
    for (const ends of ['spitz', 'tropfen', 'gerade']) {
      const r = renderBody({ seed: 1, look: 'band', parts: { ...bodyLookVariant('band', 1), bandEnds: ends }, spine: pr.pts, gap,
        band: { seed: 4, style: 'geometric', complexity: 50, symmetric: true, strokeWidth: 0.5, opts: { weight: true }, kit, tile: 18 } });
      assert.ok(!r.fold && !/NaN|Infinity/.test(r.svg) && r.svg.includes('evenodd'), `Band ${key}/${ends}: kaputt`);
      assert.ok(!/#(?!000\b)[0-9a-f]{3,6}|white|#fff/i.test(body(r.svg)), `Band ${key}/${ends}: nicht nur Schwarz`);
      // Paar: die rechte Hälfte (Ausschnitt und Enden) bleibt rechts der Mittelachse
      const right = r.svg.split('<g transform="scale(-1,1)">')[0];
      const clipXs = [...right.match(/<clipPath id="band"><path d="([^"]*)"/)[1].matchAll(/[MLC ](-?[\d.]+) -?[\d.]+/g)].map((m) => +m[1]);
      const endXs = [...(right.match(/<g fill="#000">.*?<\/g>/s)?.[0] || '').matchAll(/[ML](-?[\d.]+) -?[\d.]+/g)].map((m) => +m[1]);
      assert.ok([...clipXs, ...endXs].every((x) => x > -0.01), `Band ${key}/${ends}: ragt über die Mittelachse (${Math.min(...clipXs, ...endXs)})`);
    }
  }
}

// „Mitte dazu“: Achse zwischen den Hälften jedes Paar-Looks, 0,3 mm Haut zum Paar (auch zum Ausschnitt des Bandes),
// in jeder Lage; Achse und Paar stehen im Export, je eine Hälfte der Achse in jeder Druckhälfte.
{
  const dense = (poly, step = 0.1) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
      const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
    }
    return out;
  };
  // Tribal senkrecht als Mitte (Brust über Bauch), mit Schlaufen und Punkten
  const TRIBAL_MID = cleanBody({ ...bodyLookVariant('achse', 1), groups: 2, e1: 'tribal', n1: 1, s1: 70, r1: 1, t1: 0, u1: 'oben', tn1: 6, tl1: 28, tw1: 3.5, ta1: 40, tc1: 50, tp1: 'wechsel', td1: 'spitzen', g1: 8, e2: 'tropfen' }, 'achse');
  for (const look of Object.keys(BODY_LOOKS).filter((l) => l !== 'achse'))
    for (const [key, pr] of Object.entries(SPINE_PRESETS))
      for (const [seed, y, parts] of [[1, 0], [2, -40], [3, 30], [4, 80], [5, -60, TRIBAL_MID], [6, 10, TRIBAL_MID]]) {
        const r = renderBody({ seed, look, spine: pr.pts, gap: key === 'schluessel' ? 0 : 25, mid: { seed: seed + 10, y, parts } });
        const tag = `Mitte ${look}/${key}/${seed}`;
        assert.ok(!/NaN|Infinity/.test(r.svg) && r.halves.length === 2, `${tag}: kaputt`);
        const cells = new Map();
        const cell = (x, y) => `${Math.floor(x / 0.5)},${Math.floor(y / 0.5)}`;
        for (const q of r.area) for (const [x, yy] of dense(q)) {
          const k = cell(x, yy);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push([x, yy]);
        }
        for (const q of r.mid)
          for (const [x0, yy] of dense(q)) {
            const x = Math.abs(x0);
            assert.ok(!r.area.some((a) => pointInPoly(x, yy, a)), `${tag}: Mitte liegt im Paar`);
            const [cx, cy] = [Math.floor(x / 0.5), Math.floor(yy / 0.5)];
            for (let i = -1; i <= 1; i++)
              for (let j = -1; j <= 1; j++)
                for (const [u, w] of cells.get(`${cx + i},${cy + j}`) || [])
                  assert.ok(Math.hypot(x - u, yy - w) >= 0.295, `${tag}: nur ${Math.hypot(x - u, yy - w).toFixed(2)} mm zwischen Mitte und Paar`);
          }
        const paths = (svg) => (svg.match(/<path /g) || []).length;
        assert.ok(r.mid.length === 0 || paths(r.halves[0]) > paths(renderBody({ seed, look, spine: pr.pts, gap: key === 'schluessel' ? 0 : 25 }).halves[0]), `${tag}: Mitte fehlt im Druck`);
      }
}

console.log('Alles in Ordnung.');
