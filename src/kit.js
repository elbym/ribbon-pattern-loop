// Baukasten-Oberfläche: Zeilenliste, Motivauswahl mit Vorschaubildern und Regler aus den PARTS-Beschreibungen.
// Schieberegler bauen die Liste NICHT neu auf (sonst bricht das Ziehen ab); nur strukturelle Änderungen tun das.

import {
  PARTS, ROW_PARTS, SEP_PARTS, FX_PARTS, MEDALLION_PARTS, MAX_ROWS, MOTIFS, ECHO_MOTIFS, GUSSET_BOX,
  knotNodes, setKnotBreak, cleanParts, newRow, newSep, rowLabel, thumb, createRng, randomSeed,
} from './engine/index.js';

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

/** Ein Bedienelement zu einer Beschreibung { type, label, … }. set(wert, fertig): fertig = false während des Ziehens. */
function control(def, value, set, key) {
  if (def.type === 'bool') {
    const i = el('input', { type: 'checkbox', checked: value });
    i.dataset.k = key;
    i.addEventListener('change', () => set(i.checked, true));
    return el('label', { className: 'toggle' }, i, el('span', { textContent: def.label }));
  }
  if (def.type === 'pick') {
    const s = el('select');
    for (const [k, label] of Object.entries(def.options)) s.append(el('option', { value: k, textContent: label }));
    s.value = String(value);
    s.dataset.k = key;
    s.addEventListener('change', () => set(s.value, true));
    return el('label', { className: 'pick' }, el('span', { textContent: def.label }), s);
  }
  if (def.type === 'seed') {
    const b = el('button', { type: 'button', className: 'btn ghost small', textContent: `${def.label}: andere Variante` });
    b.dataset.k = key;
    b.addEventListener('click', () => set(randomSeed(), true));
    return b;
  }
  const fmt = (v) => String(+(+v).toFixed(2)).replace('.', ',');
  const o = el('output', { textContent: fmt(value) });
  const i = el('input', { type: 'range', min: def.min, max: def.max, step: def.step });
  i.value = value;
  i.dataset.k = key;
  i.addEventListener('input', () => {
    o.textContent = fmt(i.value);
    set(Number(i.value), false);
  });
  i.addEventListener('change', () => set(Number(i.value), true));
  return el('label', { className: 'field' }, el('span', { className: 'label' }, el('span', { textContent: def.label }), o), i);
}

/** Alle Bedienelemente einer Beschreibung. change(key, wert, fertig). */
export const controls = (defs, values, change, prefix = '') =>
  Object.entries(defs).map(([k, d]) => control(d, values[k] ?? d.def, (v, done) => change(k, v, done), prefix + k));

/** Baut den Inhalt neu auf und stellt den Tastaturfokus wieder her. */
export function refill(root, kids) {
  const key = root.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  root.replaceChildren(...kids);
  if (key) root.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

/**
 * @param {HTMLElement} root
 * @param {object} api
 * @param {() => object} api.kit        aktueller Aufbau (eigener oder aus dem gewürfelten Muster abgeleitet)
 * @param {(fn, done) => void} api.edit fn(kit) ändert den Aufbau; done = false während des Ziehens
 * @param {(key) => boolean} api.opt    Ornament-Option an?
 */
export function createKit(root, api) {
  let sel = null; //     Nummer der geöffneten Zeile
  let palette = null; // 'add' | 'swap' | null
  const samples = Object.fromEntries(Object.keys(MOTIFS).map((k) => [k, thumb(newRow(k, { role: 'main' }))]));

  const rowEdit = (fn) => (k, v, done) => {
    const i = sel;
    api.edit((kit) => fn(kit.rows[i], k, v), done);
    if (done) draw();
  };
  const button = (text, label, key, onClick, disabled = false, cls = 'btn ghost small') => {
    const b = el('button', { type: 'button', className: cls, textContent: text, disabled });
    if (label !== text) {
      b.setAttribute('aria-label', label);
      b.title = label;
    }
    b.dataset.k = key;
    b.addEventListener('click', onClick);
    return b;
  };
  const structure = (fn) => {
    api.edit(fn, true);
    draw();
  };

  function paletteGrid() {
    const grid = el('div', { className: 'palette' });
    for (const [key, M] of Object.entries(MOTIFS)) {
      const b = el('button', { type: 'button', className: 'tile' });
      b.innerHTML = samples[key];
      b.append(el('span', { textContent: M.label }));
      b.addEventListener('click', () => {
        const mode = palette;
        palette = null;
        structure((kit) => {
          if (mode === 'swap') {
            const old = kit.rows[sel];
            kit.rows[sel] = { ...newRow(key, { role: old.role, m: old.m, dir: old.dir }), line: old.line, shift: old.shift, width: old.width, overlap: old.overlap };
          } else {
            const at = sel === null ? kit.rows.length : sel + 1;
            kit.rows.splice(at, 0, newRow(key));
            sel = at;
          }
        });
        root.querySelector(`[data-k="row${sel}"]`)?.focus({ preventScroll: true });
      });
      grid.append(b);
    }
    return grid;
  }

  function details(kit) {
    const row = kit.rows[sel];
    const last = kit.rows.length - 1;
    const swap = (d) => () => {
      const i = sel;
      sel += d;
      structure((k) => ([k.rows[i], k.rows[i + d]] = [k.rows[i + d], k.rows[i]]));
    };
    const box = el('div', { className: 'rowedit' });
    const isMotif = row.type === 'motif';
    const motifs = kit.rows.filter((r) => r.type === 'motif').length;
    box.append(
      el('div', { className: 'rowtools' },
        button('↑', 'Zeile nach oben', 'up', swap(-1), sel === 0),
        button('↓', 'Zeile nach unten', 'down', swap(1), sel === last),
        button('Verdoppeln', 'Verdoppeln', 'dup', () => {
          const i = sel++;
          structure((k) => k.rows.splice(i, 0, structuredClone(k.rows[i])));
        }, kit.rows.length >= MAX_ROWS),
        button('Löschen', 'Löschen', 'del', () => {
          const i = sel;
          sel = null;
          structure((k) => k.rows.splice(i, 1));
        }, isMotif && motifs < 2)
      )
    );
    if (!isMotif) {
      box.append(...controls(SEP_PARTS, row, rowEdit((r, k, v) => (r[k] = v)), 's'));
      return box;
    }

    box.append(
      el('div', { className: 'rowtools' },
        button('Anderes Motiv …', 'Anderes Motiv …', 'swap', () => {
          palette = palette === 'swap' ? null : 'swap';
          draw();
        }),
        button('Variante würfeln', 'Variante würfeln', 'vary', () =>
          structure((k) => {
            const r = k.rows[sel];
            r.p = cleanParts(r.motif, MOTIFS[r.motif].variant(createRng(randomSeed()), 0.7, r.role));
            fixAspect(r);
          }))
      )
    );
    if (palette === 'swap') box.append(paletteGrid());

    box.append(el('h3', { textContent: 'Form' }));
    box.append(...controls(PARTS[row.motif], row.p, rowEdit((r, k, v) => {
      r.p[k] = v;
      r.p = cleanParts(r.motif, r.p);
      fixAspect(r);
    }), 'p'));
    if (row.motif === 'knot') {
      box.append(el('p', { className: 'opthint', textContent: 'Kreuzungen aufbrechen (wird automatisch gespiegelt):' }));
      const type = { type: 'pick', options: { x: 'Kreuzung', h: 'waagerecht offen', v: 'senkrecht offen' } };
      for (const [a, b] of knotNodes(row.p))
        box.append(control({ ...type, label: `Spalte ${a + 1}, Reihe ${b}` }, row.p.breaks[`${a},${b}`] || 'x', (v) =>
          structure((k) => setKnotBreak(k.rows[sel].p, a, b, v)), `x${a},${b}`));
    }

    box.append(el('h3', { textContent: 'Zeile' }));
    const { aspect, ...rest } = ROW_PARTS;
    box.append(...controls(MOTIFS[row.motif].aspectFor ? rest : ROW_PARTS, row, rowEdit((r, k, v) => (r[k] = v)), 'r'));
    box.append(control({ type: 'bool', label: 'Hauptzeile (kräftiger, mit Rhythmus und Mittelstück)' }, row.role === 'main', (v) =>
      structure((k) => (k.rows[sel].role = v ? 'main' : 'filler')), 'main'));
    const fx = {};
    if (api.opt('echo') && ECHO_MOTIFS.has(row.motif)) fx.echoStyle = FX_PARTS.echoStyle;
    if (api.opt('gussets') && GUSSET_BOX[row.motif]) fx.gusset = FX_PARTS.gusset;
    box.append(...controls(fx, row.fx, rowEdit((r, k, v) => (r.fx[k] = v)), 'f'));

    if (api.opt('rhythm') && row.role === 'main' && !['paisley', 'knot'].includes(row.motif)) {
      box.append(el('h3', { textContent: 'Wechselform (Rhythmus)' }));
      box.append(...controls(PARTS[row.motif], row.fx.alt, rowEdit((r, k, v) => (r.fx.alt[k] = v)), 'a'));
    }
    return box;
  }

  const fixAspect = (r) => {
    const M = MOTIFS[r.motif];
    if (M.aspectFor) r.aspect = M.aspectFor(r.p);
  };

  function draw() {
    const kit = api.kit();
    if (sel !== null && sel >= kit.rows.length) sel = null;
    if (sel === null && palette === 'swap') palette = null;
    const list = el('ol', { className: 'rows' });
    kit.rows.forEach((r, i) => {
      const open = i === sel;
      const b = el('button', { type: 'button', className: 'row' });
      b.innerHTML = thumb(r);
      b.append(el('span', { textContent: rowLabel(r) }));
      if (r.type === 'motif') b.append(el('small', { textContent: (r.m > 1 ? `${r.m}× ` : '') + (r.dir === 'down' ? '↓' : '') }));
      b.dataset.k = 'row' + i;
      b.setAttribute('aria-expanded', open);
      b.addEventListener('click', () => {
        sel = open ? null : i;
        palette = null;
        draw();
      });
      const li = el('li', { className: open ? 'open' : '' }, b);
      if (open) li.append(details(kit));
      list.append(li);
    });
    const full = kit.rows.length >= MAX_ROWS;
    const kids = [
      list,
      el('div', { className: 'rowtools' },
        button('+ Motiv', 'Motivzeile hinzufügen', 'add', () => {
          palette = palette === 'add' ? null : 'add';
          draw();
        }, full),
        button('+ Trennlinie', 'Trennlinie hinzufügen', 'addsep', () => {
          const at = sel === null ? kit.rows.length : sel + 1;
          sel = at;
          structure((k) => k.rows.splice(at, 0, newSep()));
        }, full),
        button('Neu beginnen', 'Neu beginnen mit einer Zeile', 'clear', () => {
          sel = 0;
          palette = 'swap';
          structure((k) => (k.rows = [newRow('arch', { role: 'main' }), newSep()]));
        })
      ),
    ];
    if (palette === 'add') kids.push(paletteGrid());
    if (api.opt('center'))
      kids.push(...controls(MEDALLION_PARTS, kit.medallion, (k, v) => structure((x) => (x.medallion[k] = v)), 'm'));
    refill(root, kids);
  }

  return { draw, reset() { sel = null; palette = null; draw(); } };
}
