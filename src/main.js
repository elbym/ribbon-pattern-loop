// Oberfläche: verbindet Regler mit der Engine. Zustand liegt in `state` und im URL-Hash.
import { generate, bend, printPages, describe, compose, STYLES, GARTER_PRESETS, OPTIONS, FORMS, formsIn, randomSeed, renderFeather, FEATHER_PARAMS, featherSliders, LOOKS, cleanKit, kitFrom, cleanFeather, featherPartsOf, lookVariant, renderLily, lilyLookVariant, lilySliders, LILY_PARAMS, LILY_LOOKS, LILY_PARTS, cleanLily, renderBody, cleanBand, bodyLookVariant, axisLookVariant, cleanAxis, AXIS_PARTS, axisPartsFor, MID_Y, BODY_LOOKS, BODY_PARAMS, bodyPartsFor, cleanBody, cleanTip, tipPartsFor, TIP_KINDS, cleanFan, FAN_PARTS, SPINE_PRESETS, makeSpine, scaleSpine, cleanSpine, roundSpine, presetGap, PAGE } from './engine/index.js';
import { createAxisEdit } from './axis-edit.js';
import { createSpineEdit } from './spine-edit.js';
import { createEditor } from './editor.js';
import { createKit, controls, refill } from './kit.js';
import { createSkin } from './skin.js';
import { createFavorites } from './favorites.js';

const $ = (id) => document.getElementById(id);

const DEFAULTS = {
  seed: 0,
  style: 'mehndi',
  repeats: 10,
  complexity: 55,
  stroke: 0.5,
  symmetric: false,
  length: 200,
  // Kegelform: Umfang unten und Abstand der Messstellen in mm (Umfang oben = Länge)
  cone: false,
  lower: 190,
  dist: 40,
  // Ornament-Optionen: Bitmaske in Reihenfolge von OPTIONS
  // Standard: Strichstärken, Begleitlinien, Organisch, Zwickel
  opts: 0b01001011,
};
const optOn = (k) => !!(state.opts & (1 << OPTIONS.findIndex((o) => o.key === k)));
const optsObj = () => Object.fromEntries(OPTIONS.map((o) => [o.key, optOn(o.key)]));

const state = { ...DEFAULTS, ...readHash(), shapes: loadShapes(), kit: cleanKit(readJson('b')) };
if (!state.seed) state.seed = randomSeed();
if (!STYLES[state.style]) state.style = DEFAULTS.style;
// Band, Einzelfeder und Lilie haben je eine eigene Nummer, damit Würfeln im einen Reiter die anderen nicht verändert
const feather = readFeather();
const lily = readLily();
const body = readBody();
const MODES = ['band', 'feder', 'lilie', 'koerper'];
const toMode = (t) => (MODES.includes(t) ? t : 'band');
let mode = toMode(new URLSearchParams(location.hash.slice(1)).get('t'));
const active = () => ({ feder: feather, lilie: lily, koerper: body }[mode] || state);
const histories = { band: [], feder: [], lilie: [], koerper: [] };
/** Merkt den Stand für „Zurück“: Nummer und eigener Aufbau, beim Band auch der Stil. */
const pushState = () => {
  const s = active();
  const snap =
    mode === 'feder' ? { seed: s.seed, parts: s.parts, look: s.look, curve: s.curve, width: s.width, density: s.density, eye: s.eye }
    : mode === 'lilie' ? { seed: s.seed, parts: s.parts, look: s.look, curve: s.curve, bloom: s.bloom, turn: s.turn, open: s.open }
    : mode === 'koerper' ? { seed: s.seed, parts: s.parts, look: s.look, spine: s.spine, preset: s.preset, gap: s.gap, hip: s.hip, single: s.single, band: s.band, mid: s.mid, midSeed: s.midSeed, midParts: s.midParts, midY: s.midY, tip: s.tip, fan: s.fan }
    : { seed: s.seed, style: s.style, kit: s.kit };
  histories[mode].push(structuredClone(snap));
  if (histories[mode].length > 50) histories[mode].shift();
};
let current = null;

// --- Vorschau auf der Haut -----------------------------------------------------
/** Dichte für eine andere Länge, bei der die Kacheln (fast) gleich groß bleiben. Obergrenze wie der Regler. */
const repeatsFor = (mm) => Math.max(3, Math.min(40, Math.round((state.repeats * mm) / state.length)));
const skin = createSkin({
  onView(on) {
    $('preview').hidden = on;
    const what = mode === 'koerper' ? 'Form' : 'Band';
    $('tap').textContent = on ? `· ${what} ziehen zum Verschieben, mit zwei Fingern oder + vergrößern` : '· Antippen zum Zoomen';
  },
  formFor: () => current.svg,
  bandFor: (mm) => makeBand(mm, repeatsFor(mm)),
  setLength(mm) {
    state.repeats = repeatsFor(mm);
    state.length = mm;
    for (const k of ['length', 'repeats']) $(k).value = state[k];
    update();
  },
});

// --- Reiter Band / Einzelfeder / Lilie ----------------------------------------
const tabs = [...document.querySelectorAll('[role=tab]')];
function showMode() {
  for (const t of tabs) {
    const on = t.dataset.mode === mode;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
  }
  $('panelBand').hidden = mode !== 'band';
  $('panelFeather').hidden = mode !== 'feder';
  $('panelLily').hidden = mode !== 'lilie';
  $('panelBody').hidden = mode !== 'koerper';
  $('bandHint').hidden = mode !== 'band';
  $('bodyHint').hidden = mode !== 'koerper';
  $('preview').classList.toggle('tall', mode !== 'band');
  $('preview').classList.remove('zoom');
  skin.show(mode === 'band' ? 'band' : mode === 'koerper' ? 'body' : null);
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => {
    mode = t.dataset.mode;
    dragging = false;
    showMode();
    update();
    resetKit();
  });
  t.addEventListener('keydown', (e) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    next.focus();
    next.click();
  });
});

// --- Stil-Chips ------------------------------------------------------------
const styleOrder = ['mehndi', 'lace', 'garter', 'celtic', 'deco', 'geometric', 'antik', 'mixed'];
for (const key of styleOrder) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.textContent = STYLES[key].label;
  b.dataset.style = key;
  b.addEventListener('click', () => {
    pushState();
    state.style = key;
    state.kit = null;
    // Strumpfband: Maße für den Oberschenkel vorschlagen, solange Länge und Dichte unberührt sind
    if (key === 'garter' && state.length === DEFAULTS.length && state.repeats === DEFAULTS.repeats) {
      $('length').value = state.length = 550;
      $('repeats').value = state.repeats = 22;
    }
    update();
    kit.reset();
  });
  $('styles').append(b);
}

// Vorlagen: fertige Startpunkte für das Strumpfband. „Zurück“ stellt auch Verspieltheit, Optionen und Spiegeln wieder her.
for (const t of GARTER_PRESETS) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.type = 'button';
  b.textContent = t.label;
  b.addEventListener('click', () => {
    pushState();
    const { complexity, opts, symmetric } = state;
    Object.assign(histories.band.at(-1), { complexity, opts, symmetric });
    const bit = 1 << OPTIONS.findIndex((o) => o.key === 'center');
    Object.assign(state, { seed: t.seed, kit: null, complexity: 70, symmetric: false, opts: t.center ? opts | bit : opts & ~bit });
    syncInputs();
    update();
    kit.reset();
  });
  $('presets').append(b);
}
/** Regler nachziehen, wenn sich der Zustand ohne sie geändert hat. */
function syncInputs() {
  for (const k of ['repeats', 'complexity', 'stroke', 'length', 'lower', 'dist']) $(k).value = state[k];
  for (const k of ['symmetric', 'cone']) $(k).checked = state[k];
  for (const k of Object.keys(FEATHER_PARAMS)) $(fId(k)).value = feather[k];
  for (const k of ['dotwork', 'pearls']) $(fId(k)).checked = feather[k];
  for (const k of Object.keys(LILY_PARAMS)) $(lId(k)).value = lily[k];
  for (const k of ['gap', 'hip']) $(kId(k)).value = body[k];
  $('kSingle').checked = body.single;
  $('kMid').checked = body.mid;
  $('kMidY').value = body.midY;
  if (openForm) editor.set(state.shapes[openForm] || defaultShape(openForm));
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
    kit.draw();
  });
  $('opts').append(b);
});
$('optsRandom').addEventListener('click', () => {
  // Strichstärken bleibt an, der Rest wird gewürfelt
  state.opts = (Math.floor(Math.random() * 256) | 1) & 0xff;
  $('optHint').textContent = '';
  update();
  kit.draw();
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
        pushState();
        state.seed = seed;
        state.style = style;
        state.kit = null;
        update();
        kit.reset();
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
      if (key === 'complexity') kit.draw();
    }
  });
};
bind('repeats', 'repeats');
bind('complexity', 'complexity', (v) => Math.max(0.001, Number(v)));
bind('stroke', 'stroke');
bind('length', 'length');

// Kegelform. lower und dist werden beim Tippen begrenzt übernommen, Unfertiges (leer, 0) wird ignoriert.
const CONE = { lower: [20, 1000], dist: [10, 300] };
for (const [k, [min, max]] of Object.entries(CONE)) {
  $(k).value = state[k];
  $(k).addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (!(v >= min && v <= max)) return;
    state[k] = v;
    update();
  });
}
$('cone').checked = state.cone;
$('cone').addEventListener('change', (e) => {
  state.cone = e.target.checked;
  // Vorschlag: 5 % schmaler, solange der Wert nicht zur Länge passt
  if (state.cone && Math.abs(state.lower / state.length - 1) > 0.3) $('lower').value = state.lower = Math.round(state.length * 0.95);
  update();
});

$('symmetric').checked = state.symmetric;
$('symmetric').addEventListener('change', (e) => {
  state.symmetric = e.target.checked;
  update();
  kit.draw();
});

/** Neues Muster aus einer Nummer: ersetzt auch einen eigenen Aufbau (mit „Zurück“ wieder da). */
function newSeed(seed) {
  pushState();
  // Einzelfeder und Lilie: auch die Form-Regler kommen aus der Nummer
  Object.assign(active(),
    mode === 'feder' ? { seed, parts: null, ...featherSliders(feather.look, seed) }
    : mode === 'lilie' ? { seed, parts: null, ...lilySliders(lily.look, seed) }
    : mode === 'koerper' ? { seed, parts: null }
    : { seed, kit: null });
  update();
  resetKit();
}
const resetKit = () => (mode === 'feder' ? drawFeatherKit() : mode === 'lilie' ? drawLilyKit() : mode === 'koerper' ? (drawBodyKit(), drawMidKit(), drawTipKit(), drawFanKit()) : kit.reset());

$('seed').addEventListener('change', (e) => {
  const v = parseInt(e.target.value, 10);
  if (v > 0) {
    newSeed(v);
  }
});

$('dice').addEventListener('click', () => {
  newSeed(randomSeed());
});
$('back').addEventListener('click', () => {
  if (!histories[mode].length) return;
  Object.assign(active(), histories[mode].pop());
  syncInputs();
  update();
  resetKit();
});

// Regler der Einzelfeder: Element-ID = f + Schlüssel (fLength, fCurve, …)
const fId = (k) => 'f' + k[0].toUpperCase() + k.slice(1);
const fUnit = { length: ' mm', stroke: ' mm' };
for (const [k, r] of Object.entries(FEATHER_PARAMS)) {
  const el = $(fId(k));
  el.min = r.min;
  el.max = r.max;
  el.value = feather[k];
  el.addEventListener('input', () => {
    feather[k] = Number(el.value);
    scheduleUpdate();
  });
}
for (const k of ['dotwork', 'pearls']) {
  $(fId(k)).checked = feather[k];
  $(fId(k)).addEventListener('change', (e) => {
    feather[k] = e.target.checked;
    update();
  });
}

// --- Baukasten --------------------------------------------------------------
// Erste Änderung macht aus dem gewürfelten Muster einen eigenen Aufbau (state.kit).
// Ein Reglerzug ist EIN Schritt für „Zurück“: dragging merkt, dass der Stand schon gesichert ist.
let dragging = false;
function step(change, done) {
  if (!dragging) pushState();
  dragging = !done;
  change();
  if (done) update();
  else scheduleUpdate();
}
const kit = createKit($('kit'), {
  kit: () => state.kit || kitFrom(current.design),
  opt: optOn,
  edit: (fn, done) =>
    step(() => {
      state.kit ||= kitFrom(current.design);
      fn(state.kit);
    }, done),
});

for (const [key, label] of Object.entries(LOOKS)) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.type = 'button';
  b.textContent = label;
  b.dataset.look = key;
  b.addEventListener('click', () => {
    if (key === feather.look) return;
    pushState();
    // Ornament steht gerade, die anderen brauchen etwas Schwung
    const curve = key === 'ornament' ? 0 : feather.curve || FEATHER_PARAMS.curve.def;
    Object.assign(feather, { look: key, parts: null, curve });
    update();
    drawFeatherKit();
  });
  $('looks').append(b);
}
const featherParts = () => feather.parts || cleanFeather(feather.look, lookVariant(feather.look, feather.seed));
function drawFeatherKit() {
  for (const k of ['curve', 'width', 'density', 'eye']) $(fId(k)).value = feather[k];
  $('fPearlsRow').hidden = feather.look !== 'klassisch';
  refill($('fKit'), controls(featherPartsOf(feather.look), featherParts(), (k, v, done) => {
    step(() => (feather.parts = { ...featherParts(), [k]: v }), done);
  }, 'fp'));
}

// --- Lilie ------------------------------------------------------------------------
// Regler: Element-ID = l + Schlüssel (lLength, lCurve, …)
const lId = (k) => 'l' + k[0].toUpperCase() + k.slice(1);
for (const [k, r] of Object.entries(LILY_PARAMS)) {
  const el = $(lId(k));
  el.min = r.min;
  el.max = r.max;
  el.value = lily[k];
  el.addEventListener('input', () => {
    lily[k] = Number(el.value);
    scheduleUpdate();
  });
}
for (const [key, label] of Object.entries(LILY_LOOKS)) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.type = 'button';
  b.textContent = label;
  b.dataset.lily = key;
  b.addEventListener('click', () => {
    if (key === lily.look) return;
    pushState();
    Object.assign(lily, { look: key, parts: null });
    update();
    drawLilyKit();
  });
  $('lLooks').append(b);
}
const lilyParts = () => lily.parts || cleanLily(lilyLookVariant(lily.look, lily.seed));
function drawLilyKit() {
  for (const k of Object.keys(LILY_PARAMS)) $(lId(k)).value = lily[k];
  refill($('lKit'), controls(LILY_PARTS, lilyParts(), (k, v, done) => {
    step(() => (lily.parts = { ...lilyParts(), [k]: v }), done);
  }, 'lp'));
}

// --- Körper -----------------------------------------------------------------------
// Leitkurve mit Anfassern in der Vorschau; gezeichnet wird immer ein Paar (außer „Nur eine Seite“).
const kId = (k) => 'k' + k[0].toUpperCase() + k.slice(1);
const spineLength = (pts) => makeSpine(pts).length;
// Look „Band“: Muster aus dem Reiter Band (bei der ersten Wahl kopiert). Eigene Formen gelten immer die aktuellen.
const bandSnapshot = () => ({
  seed: state.seed, style: state.style, complexity: state.complexity, symmetric: state.symmetric, strokeWidth: state.stroke,
  opts: state.opts, kit: state.kit, tile: state.length / state.repeats,
});
const maskObj = (m) => Object.fromEntries(OPTIONS.map((o, i) => [o.key, !!(m & (1 << i))]));
const midParts = () => body.midParts || cleanAxis(axisLookVariant(body.midSeed));
const bodyInput = (o) => ({
  ...o,
  band: o.band ? { ...o.band, opts: maskObj(o.band.opts), shapes: state.shapes } : undefined,
  mid: o.mid && o.look !== 'achse' ? { seed: o.midSeed, parts: midParts(), y: o.midY } : null,
});
const bodyFolds = (o) => renderBody({ ...bodyInput(o), quick: true }).fold; // Überschlag hängt nicht vom Strecken ab
const spineEdit = createSpineEdit($('preview'), {
  get: () => ({ pts: body.spine, gap: body.gap }),
  valid: (pts) => !bodyFolds({ ...body, parts: bodyParts(), spine: pts }),
  change: (pts, done) => step(() => Object.assign(body, { spine: pts, preset: null }), done),
});
// Anfasser auf der Achse: Lücken zwischen Gruppen, bei „Mitte dazu“ auch die Lage der ganzen Mitte
let axisStart = null; // Stand bei Zugbeginn
const axisEdit = createAxisEdit($('preview'), {
  get: () => current?.axis && { ...current.axis, move: body.look !== 'achse' },
  gap(i, dy, done) {
    const own = body.look === 'achse';
    axisStart ||= own ? bodyParts() : midParts();
    const r = AXIS_PARTS['g' + i];
    const v = +Math.max(r.min, Math.min(r.max, axisStart['g' + i] + dy)).toFixed(1);
    step(() => (own ? (body.parts = { ...axisStart, ['g' + i]: v }) : (body.midParts = { ...axisStart, ['g' + i]: v })), done);
    if (done) {
      axisStart = null;
      own ? drawBodyKit() : drawMidKit();
    }
  },
  move(dy, done) {
    axisStart ||= { y: body.midY };
    step(() => (body.midY = Math.round(Math.max(MID_Y.min, Math.min(MID_Y.max, axisStart.y + dy)))), done);
    if (done) {
      axisStart = null;
      $('kMidY').value = body.midY;
    }
  },
});
for (const [key, label] of Object.entries(BODY_LOOKS)) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.type = 'button';
  b.textContent = label;
  b.dataset.body = key;
  b.addEventListener('click', () => {
    if (key === body.look) return;
    pushState();
    Object.assign(body, { look: key, parts: null });
    if (key === 'band' && !body.band) body.band = bandSnapshot();
    update();
    drawBodyKit();
  });
  $('kLooks').append(b);
}
for (const [key, pr] of Object.entries(SPINE_PRESETS)) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.type = 'button';
  b.textContent = pr.label;
  b.dataset.spine = key;
  b.addEventListener('click', () => {
    pushState();
    Object.assign(body, { spine: structuredClone(pr.pts), preset: key, gap: presetGap(key, body.hip) });
    syncInputs();
    update();
  });
  $('kPresets').append(b);
}
// Länge: skaliert die Kurve um ihren Anfang. Ein Zug = ein Schritt für „Zurück“ (Ausgangsform in lenBase).
let lenBase = null;
for (const [ev, done] of [['input', false], ['change', true]])
  $('kLength').addEventListener(ev, (e) => {
    if (!dragging || !lenBase) lenBase = body.spine;
    const pts = scaleSpine(lenBase, Number(e.target.value));
    if (!bodyFolds({ ...body, parts: bodyParts(), spine: pts })) step(() => (body.spine = pts), done);
    if (done) lenBase = null;
  });
for (const k of ['gap', 'hip']) {
  const el = $(kId(k));
  el.min = BODY_PARAMS[k].min;
  el.max = BODY_PARAMS[k].max;
  el.value = body[k];
  for (const [ev, done] of [['input', false], ['change', true]])
    el.addEventListener(ev, () =>
      step(() => {
        body[k] = Number(el.value);
        // Hüftknochen verschieben eine unveränderte Hüft-Vorlage mit
        if (k === 'hip' && body.preset && SPINE_PRESETS[body.preset].hip) $('kGap').value = body.gap = presetGap(body.preset, body.hip);
      }, done));
}
$('kTake').addEventListener('click', () => {
  pushState();
  body.band = bandSnapshot();
  update();
});
$('kSingle').checked = body.single;
$('kSingle').addEventListener('change', (e) => {
  pushState();
  body.single = e.target.checked;
  update();
});
const bodyParts = () => body.parts || cleanBody(bodyLookVariant(body.look, body.seed), body.look);
function drawBodyKit() {
  const parts = bodyParts();
  const axis = body.look === 'achse';
  refill($('kKit'), controls(axis ? axisPartsFor(parts) : bodyPartsFor(parts.count, body.look), parts, (k, v, done) => {
    step(() => (body.parts = axis ? axisSet(bodyParts(), k, v) : { ...bodyParts(), [k]: v }), done);
    if ((k === 'count' || k === 'groups' || (axis && /^e\d$/.test(k))) && done) drawBodyKit();
  }, 'kp'));
}
/** Baustein einer Achse ändern. Wird eine Gruppe zum Tribal, passen Größe und Anzahl der kleinen Elemente nicht: Startwerte. */
function axisSet(parts, k, v) {
  const out = { ...parts, [k]: v };
  const i = k.slice(1);
  if (/^e\d$/.test(k) && v === 'tribal' && parts[k] !== 'tribal')
    Object.assign(out, { ['n' + i]: 1, ['s' + i]: Math.max(50, parts['s' + i]), ['r' + i]: 1, ['f' + i]: 1, ['t' + i]: 0, ['tn' + i]: Math.max(4, parts['tn' + i]), ['tl' + i]: Math.max(20, parts['tl' + i]), ['tw' + i]: Math.max(3, parts['tw' + i]) });
  return out;
}
// Endstück an einem Ende der Linie: eigener Zustand, bleibt beim Neu-Würfeln und beim Wechsel des Looks
for (const [key, label] of Object.entries(TIP_KINDS)) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.type = 'button';
  b.textContent = label;
  b.dataset.tip = key;
  b.addEventListener('click', () => {
    if (key === body.tip.kind) return;
    pushState();
    body.tip = { ...body.tip, kind: key };
    update();
    drawTipKit();
  });
  $('kTips').append(b);
}
function drawTipKit() {
  refill($('kTipKit'), controls(tipPartsFor(body.tip.kind), body.tip, (k, v, done) => step(() => (body.tip = { ...body.tip, [k]: v }), done), 'kt'));
}
// Blattfächer am Treffpunkt des Paares (hängt wie das Endstück nicht an der Nummer)
function drawFanKit() {
  refill($('kFanKit'), controls(FAN_PARTS, body.fan, (k, v, done) => step(() => (body.fan = { ...body.fan, [k]: v }), done), 'kf'));
}
// „Mitte dazu“: Achse mit eigener Nummer und eigenen Bausteinen
function drawMidKit() {
  const parts = midParts();
  refill($('kMidKit'), controls(axisPartsFor(parts), parts, (k, v, done) => {
    step(() => (body.midParts = axisSet(midParts(), k, v)), done);
    if ((k === 'groups' || /^e\d$/.test(k)) && done) drawMidKit();
  }, 'km'));
}
$('kMid').addEventListener('change', (e) => {
  pushState();
  body.mid = e.target.checked;
  update();
});
$('kMidNew').addEventListener('click', () => {
  pushState();
  Object.assign(body, { midSeed: randomSeed(), midParts: null });
  update();
  drawMidKit();
});
$('kMidY').min = MID_Y.min;
$('kMidY').max = MID_Y.max;
$('kMidY').value = body.midY;
for (const [ev, done] of [['input', false], ['change', true]])
  $('kMidY').addEventListener(ev, () => step(() => (body.midY = Number($('kMidY').value)), done));

// --- Favoriten ----------------------------------------------------------------
createFavorites({
  capture: () => ({
    t: mode,
    q: new URLSearchParams(mode === 'feder' ? featherParams() : mode === 'lilie' ? lilyParams() : mode === 'koerper' ? bodyParams() : bandParams()).toString(),
    shapes: mode === 'band' ? structuredClone(state.shapes) : {},
    label: $('desc').textContent.slice(0, 200),
    svg: mode === 'band' ? makeBand(state.length, state.repeats).svg : current.svg, // gerade, auch bei Kegelform
  }),
  /** Ersetzt nur Band, Feder, Lilie ODER Körperform. „Zurück“ stellt den ganzen vorherigen Stand wieder her. */
  open(fav) {
    mode = toMode(fav.t);
    dragging = false;
    pushState();
    Object.assign(histories[mode].at(-1), structuredClone(active()));
    if (mode === 'feder') Object.assign(feather, readFeather(fav.q));
    else if (mode === 'lilie') Object.assign(lily, readLily(fav.q));
    else if (mode === 'koerper') Object.assign(body, readBody(fav.q));
    else {
      // Eigene Formen des Favoriten gelten, überschreiben aber nicht die im Browser gemerkten
      Object.assign(state, DEFAULTS, readHash(fav.q), { shapes: structuredClone(fav.shapes || {}), kit: cleanKit(readJson('b', fav.q)) });
      if (!Object.hasOwn(STYLES, state.style)) state.style = DEFAULTS.style;
    }
    showMode();
    syncInputs();
    update();
    resetKit();
  },
});

// --- Export ----------------------------------------------------------------
const fileName = () =>
  mode === 'feder' ? `pfauenfeder-${feather.seed}.svg` : mode === 'lilie' ? `lilie-${lily.look}-${lily.seed}.svg`
  : mode === 'koerper' ? `koerper-${body.look}-${body.seed}.svg` : `bandmuster-${state.style}-${state.seed}.svg`;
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

// Drucken: A4-Seiten im Maßstab 1:1. In eingebetteten Ansichten (Claude-Artifact) ist der Druckdialog gesperrt.
$('print').hidden = window.self !== window.top;
$('print').addEventListener('click', () => {
  // Paar, das nicht auf ein Blatt passt: jede Seite für sich, mit der Mittelachse als Passlinie
  const pages = current.halves && current.width > PAGE.w ? current.halves.flatMap((h) => printPages(h)) : printPages(current.svg);
  $('pages').innerHTML = pages.join('');
  window.print();
});

$('aboutOpen').addEventListener('click', () => $('about').showModal());

// Vorschau antippen = vergrößern (auf dem Handy seitlich scrollen)
$('preview').addEventListener('click', () => {
  $('preview').classList.toggle('zoom');
  if (mode === 'koerper') spineEdit.draw(), axisEdit.draw();
});

// --- Rendern ---------------------------------------------------------------
function update() {
  if (mode === 'feder') updateFeather();
  else if (mode === 'lilie') updateLily();
  else if (mode === 'koerper') updateBody();
  else updateBand();
  spineEdit.show(mode === 'koerper' && body.look !== 'achse');
  axisEdit.show(mode === 'koerper');
  $('seed').value = active().seed;
  $('back').disabled = !histories[mode].length;
  writeHash();
}

/** Vorschau: feste mm-Angaben entfernen, damit die Grafik die Fläche füllt */
function showSvg() {
  $('preview').innerHTML = current.svg.replace(/ width="[^"]+mm" height="[^"]+mm"/, ' width="100%"');
}

function updateFeather() {
  current = renderFeather(feather);
  showSvg();
  $('desc').textContent = `Einzelne Pfauenfeder · ${LOOKS[feather.look]}`;
  document.querySelectorAll('.chip[data-look]').forEach((c) => {
    c.classList.toggle('on', c.dataset.look === feather.look);
    c.setAttribute('aria-pressed', c.dataset.look === feather.look);
  });
  $('dims').textContent = `${current.width.toFixed(1)} × ${current.height.toFixed(1)} mm`;
  for (const k of Object.keys(FEATHER_PARAMS)) {
    $(fId(k) + 'Out').textContent = (k === 'stroke' ? feather[k].toFixed(2) : feather[k]) + (fUnit[k] || ' %');
  }
}

function updateLily() {
  current = renderLily(lily);
  showSvg();
  $('desc').textContent = `Lilie · ${LILY_LOOKS[lily.look]}`;
  document.querySelectorAll('.chip[data-lily]').forEach((c) => {
    c.classList.toggle('on', c.dataset.lily === lily.look);
    c.setAttribute('aria-pressed', c.dataset.lily === lily.look);
  });
  $('dims').textContent = `${current.width.toFixed(1)} × ${current.height.toFixed(1)} mm`;
  const unit = { length: ' mm', stroke: ' mm' };
  for (const k of Object.keys(LILY_PARAMS)) $(lId(k) + 'Out').textContent = (k === 'stroke' ? lily[k].toFixed(2) : lily[k]) + (unit[k] || ' %');
}

function updateBody() {
  current = renderBody({ ...bodyInput({ ...body, parts: bodyParts() }), quick: dragging });
  skin.redraw();
  const axis = body.look === 'achse';
  $('kTake').hidden = body.look !== 'band';
  $('kCurve').hidden = axis;
  $('kAxisHint').hidden = !axis && !(body.mid && !body.single);
  $('kAxisHint').textContent = axis
    ? 'Die Anfasser in der Vorschau nach oben oder unten ziehen: ändert die Lücken zwischen den Gruppen.'
    : 'Den Anfasser neben der Mitte nach oben oder unten ziehen: verschiebt die Mitte (die übrigen ändern die Lücken).';
  $('kMidAll').hidden = axis || body.single;
  $('kTipAll').hidden = axis || body.look === 'band';
  $('kFanAll').hidden = axis || body.look === 'band' || body.single;
  for (const c of document.querySelectorAll('.chip[data-tip]')) {
    c.classList.toggle('on', c.dataset.tip === body.tip.kind);
    c.setAttribute('aria-pressed', c.dataset.tip === body.tip.kind);
  }
  $('kMidBox').hidden = !body.mid;
  $('kMid').checked = body.mid;
  $('kMidYOut').textContent = `${body.midY > 0 ? '+' : ''}${body.midY} mm`;
  showSvg();
  const where = body.preset ? SPINE_PRESETS[body.preset].label : 'eigene Kurve';
  $('desc').textContent = axis
    ? 'Körper · Achse (Mittelachse, gespiegelt)'
    : `Körper · ${BODY_LOOKS[body.look]} · ${where} · ${body.single ? 'eine Seite' : body.mid ? 'Paar mit Mitte' : 'Paar'}`;
  $('dims').textContent = `${current.width.toFixed(0)} × ${current.height.toFixed(0)} mm`;
  for (const c of document.querySelectorAll('.chip[data-body]')) {
    c.classList.toggle('on', c.dataset.body === body.look);
    c.setAttribute('aria-pressed', c.dataset.body === body.look);
  }
  for (const c of document.querySelectorAll('.chip[data-spine]')) c.classList.toggle('on', c.dataset.spine === body.preset);
  const len = Math.round(spineLength(body.spine));
  if (!dragging) $('kLength').value = len;
  $('kLengthOut').textContent = `${len} mm`;
  $('kGapOut').textContent = `${body.gap} mm`;
  $('kHipOut').textContent = `${body.hip} mm`;
  $('kHip').disabled = !(body.preset && SPINE_PRESETS[body.preset].hip);
  $('kHint').textContent = current.fold
    ? 'Die Form ist für diese Kurve zu breit und überschlägt sich. Kurve flacher ziehen oder Stränge schmaler machen.'
    : 'Punkte in der Vorschau ziehen. Zweimal auf die Kurve tippen teilt sie (S-Form), zweimal auf den Mittelpunkt fügt sie wieder zusammen.';
}

/** Gerades Band mit den aktuellen Einstellungen, Länge und Dichte wählbar. */
function makeBand(length, repeats) {
  return generate({
    seed: state.seed,
    style: state.style,
    complexity: state.complexity / 100,
    symmetric: state.symmetric,
    length,
    repeats,
    strokeWidth: state.stroke,
    opts: optsObj(),
    shapes: state.shapes,
    kit: state.kit,
  });
}

function updateBand() {
  current = makeBand(state.length, state.repeats);
  skin.update(state.length);
  $('presetsField').hidden = state.style !== 'garter';
  $('coneFields').hidden = !state.cone;
  if (state.cone) {
    const bent = bend(current, state);
    $('coneHint').textContent = bent
      ? 'Umfang oben = Länge, gemessen an der Oberkante des Bandes. Umfang unten im angegebenen Abstand darunter messen.'
      : 'Mit diesen Maßen entsteht kein brauchbarer Bogen, gezeigt wird das gerade Band. Bitte Umfang und Abstand prüfen.';
    if (bent) current = bent;
  }
  $('kitHint').textContent = state.kit
    ? 'Eigener Aufbau. „Neu würfeln“ oder ein anderer Stil ersetzt ihn, mit ← kommt er zurück.'
    : 'Zeile antippen, um sie zu ändern. Das gewürfelte Muster ist nur der Startpunkt.';
  $('complexityField').hidden = !!state.kit;
  showSvg();
  $('desc').textContent = describe(current.design);
  $('dims').textContent = `${Math.round(current.width)} × ${current.height.toFixed(1)} mm`;
  $('repeatsOut').textContent = `${state.repeats}×`;
  $('complexityOut').textContent = `${Math.round(state.complexity)} %`;
  $('strokeOut').textContent = `${state.stroke.toFixed(2)} mm`;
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
}

// --- Zustand im URL-Hash (Link teilen = gleiches Muster) -------------------
const bandParams = () => ({
  s: state.seed, st: state.style, r: state.repeats, c: Math.round(state.complexity),
  w: state.stroke, m: state.symmetric ? 1 : 0, l: state.length, o: state.opts,
  ...(state.cone ? { k: `${state.lower},${state.dist}` } : {}),
  ...(state.kit ? { b: packJson(state.kit) } : {}),
});
/** Feder-Werte mit Präfix f */
const featherParams = () => ({
  ...Object.fromEntries(['seed', ...Object.keys(FEATHER_PARAMS)].map((k) => ['f' + k, feather[k]])),
  flook: feather.look,
  fo: (feather.dotwork ? 1 : 0) | (feather.pearls ? 2 : 0),
  ...(feather.parts ? { fb: packJson(feather.parts) } : {}),
});
/** Lilien-Werte mit Präfix li */
const lilyParams = () => ({
  ...Object.fromEntries(['seed', ...Object.keys(LILY_PARAMS)].map((k) => ['li' + k, lily[k]])),
  lilook: lily.look,
  ...(lily.parts ? { lib: packJson(lily.parts) } : {}),
});
/** Körper-Werte mit Präfix k (k allein = Kegelform des Bandes) */
const bodyParams = () => ({
  kseed: body.seed, klook: body.look, ksp: roundSpine(body.spine).flat().join(','), kg: body.gap, kh: body.hip,
  ...(body.preset ? { kpr: body.preset } : {}),
  ...(body.single ? { k1: 1 } : {}),
  ...(body.parts ? { kb: packJson(body.parts) } : {}),
  ...(body.band ? { kband: packJson(body.band) } : {}),
  ...(body.mid ? { kmid: 1 } : {}),
  kmseed: body.midSeed, kmy: body.midY,
  ...(body.midParts ? { kmb: packJson(body.midParts) } : {}),
  ...(body.tip.kind !== 'none' ? { kt: packJson(body.tip) } : {}),
  ...(body.fan.n > 0 ? { kf: packJson(body.fan) } : {}),
});
function writeHash() {
  try {
    const p = new URLSearchParams({ ...bandParams(), t: mode, ...featherParams(), ...lilyParams(), ...bodyParams() }); // t = aktiver Reiter
    window.history.replaceState(null, '', '#' + p.toString());
  } catch { /* in eingebetteten Ansichten evtl. nicht erlaubt */ }
}
// Eigener Aufbau im Link: JSON als base64url. Gelesenes läuft immer durch cleanKit / cleanParts.
function packJson(o) {
  return btoa(JSON.stringify(o)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function readJson(key, hash = location.hash.slice(1)) {
  try {
    return JSON.parse(atob(new URLSearchParams(hash).get(key).replaceAll('-', '+').replaceAll('_', '/')));
  } catch {
    return null; // fehlt oder beschädigt
  }
}
function readFeather(hash = location.hash.slice(1)) {
  const p = new URLSearchParams(hash);
  const o = { seed: parseInt(p.get('fseed'), 10) };
  if (!(o.seed > 0)) o.seed = randomSeed();
  for (const [k, r] of Object.entries(FEATHER_PARAMS)) {
    const v = p.has('f' + k) ? Number(p.get('f' + k)) : NaN;
    o[k] = Number.isFinite(v) ? Math.max(r.min, Math.min(r.max, v)) : r.def;
  }
  const bits = p.has('fo') ? Number(p.get('fo')) : 1;
  // Links von vor den Looks kennen nur die klassische Feder
  const look = p.get('flook');
  o.look = look && Object.hasOwn(LOOKS, look) ? look : p.has('fseed') ? 'klassisch' : 'natur';
  const parts = readJson('fb', hash);
  return { ...o, parts: parts && cleanFeather(o.look, parts), dotwork: !!(bits & 1), pearls: !!(bits & 2) };
}
function readLily(hash = location.hash.slice(1)) {
  const p = new URLSearchParams(hash);
  const o = { seed: parseInt(p.get('liseed'), 10) };
  if (!(o.seed > 0)) o.seed = randomSeed();
  for (const [k, r] of Object.entries(LILY_PARAMS)) {
    const v = p.has('li' + k) ? Number(p.get('li' + k)) : NaN;
    o[k] = Number.isFinite(v) ? Math.max(r.min, Math.min(r.max, v)) : r.def;
  }
  const look = p.get('lilook');
  o.look = look && Object.hasOwn(LILY_LOOKS, look) ? look : 'fein';
  // Ohne Link: Regler passend zur gewürfelten Nummer
  if (!p.has('liseed')) Object.assign(o, lilySliders(o.look, o.seed));
  const parts = readJson('lib', hash);
  return { ...o, parts: parts && cleanLily(parts) };
}
function readBody(hash = location.hash.slice(1)) {
  const p = new URLSearchParams(hash);
  const o = { seed: parseInt(p.get('kseed'), 10) };
  if (!(o.seed > 0)) o.seed = randomSeed();
  const look = p.get('klook');
  o.look = look && Object.hasOwn(BODY_LOOKS, look) ? look : 'fein';
  const pr = p.get('kpr');
  o.preset = pr && Object.hasOwn(SPINE_PRESETS, pr) ? pr : null;
  const nums = (p.get('ksp') || '').split(',').map(Number);
  const pairs = nums.length % 2 ? null : Array.from({ length: nums.length / 2 }, (_, i) => [nums[2 * i], nums[2 * i + 1]]);
  o.spine = cleanSpine(pairs);
  if (!o.spine) [o.spine, o.preset] = [structuredClone(SPINE_PRESETS[o.preset || 'huefte'].pts), o.preset || 'huefte'];
  for (const [k, key] of [['hip', 'kh'], ['gap', 'kg']]) {
    const r = BODY_PARAMS[k];
    const v = p.has(key) ? Number(p.get(key)) : NaN;
    o[k] = Number.isFinite(v) ? Math.round(Math.max(r.min, Math.min(r.max, v))) : k === 'gap' && o.preset ? presetGap(o.preset, o.hip) : r.def;
  }
  o.single = p.get('k1') === '1';
  const parts = readJson('kb', hash);
  // „Mitte dazu“: eigene Nummer, Lage und Bausteine
  o.mid = p.get('kmid') === '1';
  o.midSeed = parseInt(p.get('kmseed'), 10);
  if (!(o.midSeed > 0)) o.midSeed = randomSeed();
  const my = p.has('kmy') ? Number(p.get('kmy')) : NaN;
  o.midY = Number.isFinite(my) ? Math.round(Math.max(MID_Y.min, Math.min(MID_Y.max, my))) : MID_Y.def;
  const mp = readJson('kmb', hash);
  o.midParts = mp && cleanAxis(mp);
  o.tip = cleanTip(readJson('kt', hash)); // ohne kt: kein Endstück
  o.fan = cleanFan(readJson('kf', hash)); // ohne kf: kein Fächer
  return { ...o, parts: parts && cleanBody(parts, o.look), band: cleanBand(readJson('kband', hash), STYLES) };
}
function readHash(hash = location.hash.slice(1)) {
  try {
    const p = new URLSearchParams(hash);
    if (!p.has('s')) return {};
    const o = {
      seed: +p.get('s'), style: p.get('st'), repeats: +p.get('r'), complexity: p.has('c') ? Math.max(0.001, +p.get('c')) : undefined, // 0 ist gültig
      stroke: +p.get('w'), symmetric: p.get('m') === '1', length: +p.get('l'),
      opts: p.has('o') ? +p.get('o') : undefined,
    };
    const [lower, dist] = (p.get('k') || '').split(',').map(Number);
    if (lower >= 20 && lower <= 1000 && dist >= 10 && dist <= 300) Object.assign(o, { cone: true, lower, dist });
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => (k === 'symmetric' || k === 'opts' ? v !== undefined : v)));
  } catch {
    return {};
  }
}

showMode();
updateBand(); // der Baukasten braucht immer ein aktuelles Band
kit.draw();
drawFeatherKit();
drawLilyKit();
drawBodyKit();
drawMidKit();
drawTipKit();
drawFanKit();
update();
