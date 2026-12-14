// Komposition: würfelt aus Seed + Stil + Verspieltheit den Aufbau des Bandes.
// Das Ergebnis ("design") ist reine Daten und unabhängig von Länge, Dichte, Linienstärke.
// So bleibt das Muster gleich, wenn man an diesen Reglern dreht.
//
// Zwei Zufallsströme:
//   rng  – Struktur und Grundvarianten
//   fx   – Werte für die Ornament-Optionen (Wechselvariante, Begleitlinien-Art, Zwickel, Mittelstück).
//          Wird IMMER gewürfelt, auch wenn die Option aus ist. So ändert das Ein-/Ausschalten einer
//          Option nichts am übrigen Muster. Nur "Organisch" verändert die Motivauswahl selbst.

import { createRng } from './rng.js';
import { MOTIFS } from './motifs.js';
import { STYLES, pool } from './styles.js';

/**
 * @param {object} o
 * @param {number} o.seed
 * @param {string} o.style       Schlüssel aus STYLES
 * @param {number} o.complexity  Verspieltheit 0…1
 * @param {boolean} o.symmetric  Band oben/unten gespiegelt
 * @param {boolean} o.organic    organische Formen (Paisley, Lotus, Ranke, Blätter) zulassen
 */
export function compose({ seed, style = 'mehndi', complexity = 0.5, symmetric = false, organic = false }) {
  const rng = createRng(seed);
  const fx = createRng(seed * 7919 + 13);
  const st = STYLES[style] || STYLES.mehndi;
  const c = Math.max(0, Math.min(1, complexity));
  const P = (role) => pool(st, role, organic);

  const motifRow = (role, m, dir = 'up', avoid) => {
    const poolObj = P(role === 'main' ? 'main' : role);
    let key = rng.weighted(poolObj);
    if (avoid && key === avoid && Object.keys(poolObj).length > 1) key = rng.weighted(poolObj);
    const M = MOTIFS[key];
    if (!m) m = rng.int(...(M.fillerM || [2, 4])); // 0 = Wiederholungsfaktor aus dem Motiv
    const [lo, hi] = role === 'main' && m === 1 ? M.aspect.main : M.aspect.small;
    const row = { type: 'motif', motif: key, role, m, dir, aspect: rng.range(lo, hi), p: M.variant(rng, c, role) };
    if (M.aspectFor) row.aspect = M.aspectFor(row.p); // z. B. Knoten: Seitenverhältnis aus dem Raster
    // Ornament-Werte (eigener Strom, siehe oben). Gespiegelte Zeilen erben sie -> symmetrisch.
    row.fx = {
      alt: M.variant(fx, c, role), // zweite Variante für "Rhythmus"
      echoStyle: fx.chance(0.5) ? 'line' : 'dots',
      gusset: fx.pick(['drop', 'sprig', 'dots']),
    };
    return row;
  };
  const sep = () => ({ type: 'sep', kind: rng.weighted(st.seps) });

  if (st.layout === 'lace') return lace();
  if (st.layout === 'garter') return garter();

  const half = [];
  const main = motifRow('main', 1);
  half.push(main, sep());

  const nFill = c < 0.2 ? 0 : c < 0.55 ? 1 : c < 0.85 ? rng.int(1, 2) : 2;
  let last = main.motif;
  for (let i = 0; i < nFill; i++) {
    const r = motifRow('filler', 0, 'up', last);
    last = r.motif;
    half.push(r, sep());
  }
  if (c > 0.7 && rng.chance(0.55)) {
    half.push(motifRow('main', 2, rng.chance(0.5) ? 'up' : 'down', main.motif), sep());
  }

  let rows;
  if (symmetric) {
    if (c > 0.4) half.push(motifRow('filler', 0, 'up', last)); // Mitte = Spiegelachse
    rows = mirrorRows(half);
  } else {
    rows = half;
    if (rng.chance(0.45 + c * 0.45)) {
      rows.push(motifRow('fringe', rng.int(2, 3), 'down'));
    } else if (rows[rows.length - 1].type === 'sep' && rng.chance(0.5)) {
      rows[rows.length - 1] = { type: 'sep', kind: 'double' };
    }
    // Gewürfelt wird vom Hauptmotiv aus. Getragen hängt es nach unten: Abschluss oben, Hauptmotiv unten.
    rows = flipRows(rows);
    return finish(rows, rows);
  }

  return finish(half, rows);

  // Spitzenband: Linie, Halb-Mandalas daran, darunter Punktgirlanden.
  // Gerichtet aufgebaut (Linie oben), gespiegelt liegt die Linie in der Mitte.
  function lace() {
    const line = sep();
    const main = motifRow('main', 1, 'up');
    const swag = motifRow('fringe', 1, 'up');
    const extra = c > 0.6 && rng.chance(0.5) ? [motifRow('filler', 0, 'up'), { type: 'sep', kind: 'single' }] : [];
    const half = [swag, main, ...extra, line]; // Spiegelachse = Linie
    const rows = symmetric
      ? mirrorRows(half)
      : half.slice().reverse().map((r) => (r.type === 'motif' ? { ...r, dir: 'down' } : r));
    return finish(symmetric ? half : rows, rows);
  }

  // Strumpfband: (Borte,) Linie, Hauptmotiv, Girlande. Die Girlande ist um eine halbe Kachel versetzt und
  // hängt dadurch an den Spitzen des Hauptmotivs. Gespiegelt liegt die Linie in der Mitte (ohne Borte).
  function garter() {
    // Feste Werte auch in die Wechselvariante (Rhythmus) schreiben
    const set = (row, v) => ({ ...row, p: { ...row.p, ...v }, fx: { ...row.fx, echoStyle: 'line', alt: { ...row.fx.alt, ...v } } });
    const line = sep();
    let main = set(motifRow('main', 1), {});
    if (main.motif === 'mandala') main = { ...set(main, { gap: rng.pick(['none', 'dot']) }), aspect: 0.5 }; // reicht so bis an den Rand
    if (main.motif === 'arch')
      main = { ...set(main, { shape: 'pointed', net: rng.int(4, 6), nest: rng.int(1, 2), finial: false }), aspect: rng.range(0.6, 0.8) };
    // Blumenspitze (Netz, Bogenkante) trägt sich selbst; die Sonnenscheibe liegt zwischen zwei Linien
    const flower = main.motif === 'rosette' && main.p.kind === 'flower';
    if (main.motif === 'rosette')
      main = set(main, { kind: main.p.kind, net: rng.int(8, 12), border: flower, fringe: flower && rng.chance(0.6) });
    const plain = flower && rng.chance(0.65); // ohne Girlande
    // Groß und klein im Wechsel: Hauptmotiv schmaler, das kleine Motiv liegt um eine halbe Kachel versetzt in derselben Höhe
    let small = null;
    if (c > 0.4 && !['scroll', 'rosette'].includes(main.motif) && rng.chance(0.3)) {
      const width = 0.68;
      main = { ...set(main, { gap: 'none', between: 'none', edgeDot: false }), width };
      main.fx.gusset = 'none';
      small = set(motifRow('small', 1), { gap: 'none', between: 'none', eyelet: false });
      small = { ...small, width: 0.3, shift: 0.5, overlap: width * main.aspect, fx: { ...small.fx, gusset: 'none' } };
      if (small.motif === 'mandala') // so klein laufen mehrere Kränze zu
        small = { ...set(small, { petals: 3, layers: 1, lobes: 5, rim: 'lobes', core: 'heart', rays: false }), aspect: 0.5 };
    }
    // Schnörkel tragen gern gekreuzte Ketten: Sie reichen von Spitze zu übernächster Spitze
    const span = !small && rng.chance(main.motif === 'scroll' ? 0.7 : 0.15) ? 2 : 1;
    const swag = {
      ...set(motifRow('fringe', 1), {
        inset: 0,
        edgeDot: false,
        pendant: rng.weighted({ drop: 4, diamond: 2, flower: 2, none: 1 }),
        space: rng.pick([1, 1.2, 1.4]),
        rows: c > 0.5 && rng.chance(span > 1 ? 0.6 : 0.4) ? 2 : 1,
        ...(span > 1 ? { span, inner: 'none' } : {}),
      }),
      aspect: span > 1 ? rng.range(1, 1.35) : rng.range(0.68, 0.88),
      shift: span > 1 ? 0 : 0.5,
    };
    // Borte bewusst schlicht: Innenformen laufen bei dieser Größe zu
    let trim = set(motifRow('trim', rng.int(4, 6)), { filled: false, inner: false, dots: false, center: 'none', edgeDrop: false });
    trim = { ...trim, fx: { ...trim.fx, echoStyle: 'none', gusset: 'none' } };
    const hang = [...(main.motif === 'rosette' && !flower ? [{ type: 'sep', kind: 'single', open: true }] : []), ...(plain ? [] : [swag])]; // unter dem Hauptmotiv
    const half = [...hang.slice().reverse(), ...(small ? [small] : []), main, line];
    if (symmetric) return finish(half, mirrorRows(half));
    const down = (r) => ({ ...r, dir: 'down' });
    const rows = [...(rng.chance(0.3 + c * 0.5) ? [trim] : []), line, down(main), ...(small ? [down(small)] : []), ...hang.map((r) => (r.type === 'sep' ? r : down(r)))];
    return finish(rows, rows);
  }

  function finish(base, rows) {
    const medallion = {
      fan: { ...MOTIFS.fan.variant(fx, Math.max(c, 0.6)), rim: true },
      lotus: MOTIFS.lotus.variant(fx, c),
      pendant: fx.pick(['drops', 'chain', 'tassel']),
      // ab hier nach allen älteren fx-Aufrufen, sonst ändern sich alte Muster
      arch: { shape: 'pointed', nest: fx.int(1, 2), center: 'mandala', net: fx.pick([0, 0, 7]), finial: false, filledInner: false, edgeDot: false },
      ...(st.layout === 'garter' ? { kind: 'arch' } : {}),
    };
    return { seed, style, complexity: c, symmetric, organic, base, rows, medallion };
  }
}

/** Stellt eine Zeilenfolge auf den Kopf. */
const flipRows = (rows) => rows.slice().reverse().map((r) => (r.type === 'motif' ? { ...r, dir: r.dir === 'up' ? 'down' : 'up' } : r));

/** Spiegelt eine Zeilenfolge an ihrer letzten Zeile (die Achse kommt nur einmal vor). */
export const mirrorRows = (base) => [...base, ...flipRows(base.slice(0, -1))];

/** Ersetzt den gewürfelten Aufbau durch einen eigenen aus dem Baukasten (geprüftes kit aus cleanKit). */
export const applyKit = (design, kit) => ({
  ...design,
  kit,
  base: kit.rows,
  rows: design.symmetric ? mirrorRows(kit.rows) : kit.rows,
  medallion: { ...design.medallion, ...kit.medallion },
});

/** Kurzbeschreibung für die Oberfläche, z. B. "Mehndi-Bogen · Doppellinie · Perlen" */
export function describe(design) {
  return design.rows
    .filter((r) => r.type === 'motif')
    .map((r) => MOTIFS[r.motif].label + (r.dir === 'down' ? ' ↓' : ''))
    .join(' · ');
}
