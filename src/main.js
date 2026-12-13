// Oberfläche: verbindet Regler mit der Engine. Zustand liegt in `state` und im URL-Hash.
import { generate, describe, compose, STYLES, OPTIONS, FORMS, formsIn, randomSeed } from './engine/index.js';
import { createEditor } from './editor.js';

const $ = (id) => document.getElementById(id);

const DEFAULTS = {
  seed: 0,
  style: 'mehndi',
  repeats: 10,
  complexity: 55,
  stroke: 0.5,
  symmetric: false,
  length: 200,
  // Ornament-Optionen: Bitmaske in Reihenfolge von OPTIONS
  // Standard: Strichstärken, Begleitlinien, Organisch, Zwickel
  opts: 0b01001011,
};
const optOn = (k) => !!(state.opts & (1 << OPTIONS.findIndex((o) => o.key === k)));
const optsObj = () => Object.fromEntries(OPTIONS.map((o) => [o.key, optOn(o.key)]));

const state = { ...DEFAULTS, ...readHash(), shapes: loadShapes() };
if (!state.seed) state.seed = randomSeed();
if (!STYLES[state.style]) state.style = DEFAULTS.style;
const seedHistory = [];
let current = null;

// --- Stil-Chips ------------------------------------------------------------
const styleOrder = ['mehndi', 'celtic', 'deco', 'geometric', 'antik', 'mixed'];
for (const key of styleOrder) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.textContent = STYLES[key].label;
  b.dataset.style = key;
  b.addEventListener('click', () => {
    state.style = key;
    update();
  });
  $('styles').append(b);
}

// --- Ornament-Schalter -------------------------------------------------------
OPTIONS.forEach((o, i) => {
  const b = document.createElement('button');
  b.className = 'chip opt';
  b.type = 'button';
  b.textContent = o.label;
  b.title = o.hint;
  b.dataset.bit = i;
  b.addEventListener('click', () => {
    state.opts ^= 1 << i;
    $('optHint').textContent = `${o.label}: ${o.hint}`;
    update();
  });
  $('opts').append(b);
});
$('optsRandom').addEventListener('click', () => {
  // Strichstärken bleibt an, der Rest wird gewürfelt
  state.opts = (Math.floor(Math.random() * 256) | 1) & 0xff;
  $('optHint').textContent = '';
  update();
});

// --- Form-Editor -------------------------------------------------------------
// Eigene Formen gelten für alle Muster (unabhängig vom Seed) und werden im Browser gemerkt.
let openForm = null;
let raf = 0;
const scheduleUpdate = () => {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    update();
  });
};
const editor = createEditor($('edSvg'), (shape) => {
  state.shapes[openForm] = shape;
  saveShapes();
  scheduleUpdate();
});

const defaultShape = (form) => {
  if (form === 'arch') {
    const row = current?.design.rows.find((r) => r.motif === 'arch');
    return FORMS.arch.defaults(row?.p.shape);
  }
  return FORMS[form].defaults();
};

Object.entries(FORMS).forEach(([key, F]) => {
  const b = document.createElement('button');
  b.className = 'chip form';
  b.type = 'button';
  b.textContent = F.label;
  b.dataset.form = key;
  b.addEventListener('click', () => {
    if (openForm === key) {
      openForm = null;
      $('editor').hidden = true;
    } else {
      openForm = key;
      $('editor').hidden = false;
      editor.open(key, state.shapes[key] || defaultShape(key));
      $('editor').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    update();
  });
  $('forms').append(b);
});

$('edReset').addEventListener('click', () => {
  delete state.shapes[openForm];
  saveShapes();
  editor.set(defaultShape(openForm));
  update();
});

// Würfelt so lange, bis die geöffnete Form im Muster vorkommt
$('edFind').addEventListener('click', () => {
  const F = FORMS[openForm];
  if (F.organic) state.opts |= 1 << OPTIONS.findIndex((o) => o.key === 'organic');
  const organic = optOn('organic');
  const tryStyles = [state.style, 'mehndi', 'mixed'];
  for (const style of tryStyles) {
    for (let k = 0; k < 400; k++) {
      const seed = randomSeed();
      const d = compose({ seed, style, complexity: state.complexity / 100, symmetric: state.symmetric, organic });
      if (formsIn(d).includes(openForm)) {
        seedHistory.push(state.seed);
        state.seed = seed;
        state.style = style;
        update();
        return;
      }
    }
  }
});

function loadShapes() {
  try {
    return JSON.parse(localStorage.getItem('bandmuster.formen') || '{}') || {};
  } catch {
    return {};
  }
}
function saveShapes() {
  try {
    localStorage.setItem('bandmuster.formen', JSON.stringify(state.shapes));
  } catch { /* Speicher nicht verfügbar */ }
}

// --- Regler ---------------------------------------------------------------
const bind = (id, key, parse = Number) => {
  const el = $(id);
  el.value = state[key];
  el.addEventListener('input', () => {
    const v = parse(el.value);
    if (Number.isFinite(v) && v > 0) {
      state[key] = v;
      update();
    }
  });
};
bind('repeats', 'repeats');
bind('complexity', 'complexity', (v) => Math.max(0.001, Number(v)));
bind('stroke', 'stroke');
bind('length', 'length');

$('symmetric').checked = state.symmetric;
$('symmetric').addEventListener('change', (e) => {
  state.symmetric = e.target.checked;
  update();
});

$('seed').value = state.seed;
$('seed').addEventListener('change', (e) => {
  const v = parseInt(e.target.value, 10);
  if (v > 0) {
    seedHistory.push(state.seed);
    state.seed = v;
    update();
  }
});

$('dice').addEventListener('click', () => {
  seedHistory.push(state.seed);
  if (seedHistory.length > 50) seedHistory.shift();
  state.seed = randomSeed();
  update();
});
$('back').addEventListener('click', () => {
  if (!seedHistory.length) return;
  state.seed = seedHistory.pop();
  update();
});

// --- Export ----------------------------------------------------------------
const fileName = () => `bandmuster-${state.style}-${state.seed}.svg`;
const exportSvg = () => '<?xml version="1.0" encoding="UTF-8"?>\n' + current.svg;

// In einem Claude-Artifact laufen Downloads über die "downloads"-Fähigkeit,
// sonst (lokal / eigener Server) über einen normalen Blob-Link.
let claudeDownloads = null;
try {
  window.claude?.use?.('downloads').then((d) => (claudeDownloads = d)).catch(() => {});
} catch { /* außerhalb von Claude */ }

$('download').addEventListener('click', async () => {
  const btn = $('download');
  if (claudeDownloads) {
    try {
      await claudeDownloads.save({ filename: fileName(), data: exportSvg() });
    } catch (e) {
      if (e?.code !== 'declined') {
        btn.textContent = 'Nicht möglich – bitte „SVG kopieren“';
        setTimeout(() => (btn.textContent = 'SVG herunterladen'), 2500);
      }
    }
    return;
  }
  const blob = new Blob([exportSvg()], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName();
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});

$('copy').addEventListener('click', async () => {
  const btn = $('copy');
  try {
    await navigator.clipboard.writeText(exportSvg());
    btn.textContent = 'Kopiert ✓';
  } catch {
    btn.textContent = 'Kopieren nicht möglich';
  }
  setTimeout(() => (btn.textContent = 'SVG kopieren'), 1800);
});

// Vorschau antippen = vergrößern (auf dem Handy seitlich scrollen)
$('preview').addEventListener('click', () => $('preview').classList.toggle('zoom'));

// --- Rendern ---------------------------------------------------------------
function update() {
  current = generate({
    seed: state.seed,
    style: state.style,
    complexity: state.complexity / 100,
    symmetric: state.symmetric,
    length: state.length,
    repeats: state.repeats,
    strokeWidth: state.stroke,
    opts: optsObj(),
    shapes: state.shapes,
  });
  // Vorschau: feste mm-Angaben entfernen, damit die Grafik die Breite füllt
  $('preview').innerHTML = current.svg.replace(/ width="[^"]+mm" height="[^"]+mm"/, ' width="100%"');
  $('desc').textContent = describe(current.design);
  $('dims').textContent = `${Math.round(current.width)} × ${current.height.toFixed(1)} mm`;
  $('seed').value = state.seed;
  $('repeatsOut').textContent = `${state.repeats}×`;
  $('complexityOut').textContent = `${Math.round(state.complexity)} %`;
  $('strokeOut').textContent = `${state.stroke.toFixed(2)} mm`;
  $('back').disabled = !seedHistory.length;
  document.querySelectorAll('.chip[data-style]').forEach((c) => c.classList.toggle('on', c.dataset.style === state.style));
  const used = formsIn(current.design);
  document.querySelectorAll('.chip.form').forEach((c) => {
    c.classList.toggle('on', c.dataset.form === openForm);
    c.classList.toggle('mod', !!state.shapes[c.dataset.form]);
    c.classList.toggle('absent', !used.includes(c.dataset.form));
  });
  if (openForm) {
    $('edHint').textContent = used.includes(openForm)
      ? `Punkte ziehen – ${FORMS[openForm].hint}.`
      : 'Diese Form kommt im aktuellen Muster nicht vor. „Muster mit dieser Form“ würfelt eins.';
    $('edFind').hidden = used.includes(openForm);
  }
  document.querySelectorAll('.chip.opt').forEach((c) => {
    const on = !!(state.opts & (1 << +c.dataset.bit));
    c.classList.toggle('on', on);
    c.setAttribute('aria-pressed', on);
  });
  writeHash();
}

// --- Zustand im URL-Hash (Link teilen = gleiches Muster) -------------------
function writeHash() {
  try {
    const p = new URLSearchParams({
      s: state.seed, st: state.style, r: state.repeats, c: Math.round(state.complexity),
      w: state.stroke, m: state.symmetric ? 1 : 0, l: state.length, o: state.opts,
    });
    window.history.replaceState(null, '', '#' + p.toString());
  } catch { /* in eingebetteten Ansichten evtl. nicht erlaubt */ }
}
function readHash() {
  try {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('s')) return {};
    const o = {
      seed: +p.get('s'), style: p.get('st'), repeats: +p.get('r'), complexity: +p.get('c'),
      stroke: +p.get('w'), symmetric: p.get('m') === '1', length: +p.get('l'),
      opts: p.has('o') ? +p.get('o') : undefined,
    };
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => (k === 'symmetric' || k === 'opts' ? v !== undefined : v)));
  } catch {
    return {};
  }
}

update();
