// Vorschau auf der Haut: legt das gerade Band auf ein Foto (feste Bilder oder eigenes). Geometrie: engine/limb.js.
// Reiter „Körper“: die Körperform flach aufs Foto (Bauch, Hüfte und Rücken sind eher flach als zylindrisch). Zwei Punkte auf
// einer bekannten Strecke (z. B. Taille links und rechts) geben Maßstab und Drehung; die Mittelachse der Form liegt in ihrer
// Mitte und lässt sich durch Ziehen am Foto verschieben (Versatz `off` in mm).
// Eigene Fotos bleiben im Browser: kein Hochladen, kein Speichern. Gemerkt werden nur Punkte und Regler je Foto
// (localStorage `bandmuster.haut`), bei eigenen Fotos unter einem Fingerabdruck der Pixel.
import { limb } from './engine/index.js';
import { pointInPoly } from './engine/geom.js';
import oberschenkel from './photos/oberschenkel.jpg';
import oberarm from './photos/oberarm.jpg';
import unterarm from './photos/unterarm.jpg';
import wade from './photos/wade.jpg';
import bauch from './photos/bauch.jpg';
import huefte from './photos/huefte.jpg';

const $ = (id) => document.getElementById(id);

// points: [a1, a2, b1, b2] im Bild (siehe limb.js), vom Körper weg. girth = typischer Umfang in mm (einstellbar)
const PLACES = {
  oberschenkel: { label: 'Oberschenkel', src: oberschenkel, girth: 550, tilt: 15, points: [[432, 464], [358, 606], [354, 420], [286, 549]] },
  oberarm: { label: 'Oberarm', src: oberarm, girth: 320, tilt: 10, points: [[300, 431], [519, 369], [330, 527], [536, 465]] },
  unterarm: { label: 'Unterarm', src: unterarm, girth: 250, tilt: 10, points: [[355, 257], [476, 202], [387, 336], [508, 276]] },
  wade: { label: 'Wade', src: wade, girth: 370, tilt: 10, points: [[159, 347], [333, 292], [199, 467], [373, 412]] },
};
// Körperformen: points = [links, rechts] einer bekannten Strecke (span mm), hier die Taille von vorn
const BODY_PLACES = {
  bauch: { label: 'Bauch & Hüfte', src: bauch, span: 260, points: [[598, 240], [938, 240]] },
  huefte: { label: 'Hüfte seitlich', src: huefte, span: 260, off: [58, 0], points: [[490, 480], [940, 480]] }, // off: Achse auf den Nabel
};
const HANDLES = ['Linker Rand oben', 'Rechter Rand oben', 'Linker Rand unten', 'Rechter Rand unten'];
const BODY_HANDLES = ['Linker Punkt der Messstrecke', 'Rechter Punkt der Messstrecke'];
const BODY_OWN = [[0.3, 0.45], [0.7, 0.45]];
const SPAN = 300; // Vorgabe: Breite der Taille von vorn in mm
const GLOSS = 70; // Vorgabe für den Regler „Glanz“ in %
const MAX = 1600; // größte Kantenlänge eigener Fotos in Bildpunkten
const OWN = [[0.3, 0.4], [0.7, 0.4], [0.3, 0.65], [0.7, 0.65]]; // Startpunkte auf eigenen Fotos (relativ)

const STORE = 'bandmuster.haut';
const KEEP = 20; // so viele eigene Fotos merken
const SAVED = ['girth', 'tilt', 'turn', 'gloss', 'span', 'angle', 'off'];
const loadAll = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '{}') || {};
  } catch {
    return {};
  }
};
/** Gemerkte Einstellung prüfen; Punkte relativ zur Bildgröße (0…1), n = Anzahl der Punkte. */
function stored(id, n) {
  const e = loadAll()[id];
  const pair = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v));
  const ok = e && Array.isArray(e.points) && e.points.length === n && e.points.every((p) => pair(p) && p.every((v) => v >= 0 && v <= 1));
  if (!ok) return null;
  const out = { points: e.points };
  for (const k of SAVED) if (Number.isFinite(e[k])) out[k] = e[k];
  if (pair(e.off) && e.off.every((v) => Math.abs(v) <= 2000)) out.off = e.off;
  return out;
}
function store(id, entry) {
  const all = loadAll();
  delete all[id]; // neu hinten anstellen: älteste eigene Fotos fallen zuerst heraus
  if (entry) all[id] = { ...entry, t: Date.now() };
  const own = Object.keys(all).filter((k) => k.includes('foto:'));
  for (const k of own.slice(0, Math.max(0, own.length - KEEP))) delete all[k];
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch { /* voll oder gesperrt: dann eben nicht merken */ }
}
/** Fingerabdruck eines Fotos aus 16 × 16 Pixeln (gleiches Foto = gleiche Nummer, auch mit anderem Dateinamen). */
function fingerprint(image) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, 16, 16);
  let h = 2166136261;
  for (const v of g.getImageData(0, 0, 16, 16).data) h = Math.imul(h ^ (v >> 3), 16777619); // grob, gegen Rundungsrauschen
  return `foto:${image.width}x${image.height}:${(h >>> 0).toString(36)}`;
}

const smoothstep = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Glanzkarte: Deckkraft = wie stark die Haut dort glänzt. Zwei Anteile: große helle Flächen (Streiflicht) und kleine
 * Glanzpunkte (heller als ihre Umgebung). „Hell“ richtet sich nach der Haut zwischen den vier Punkten, nicht nach dem Hintergrund.
 */
function glossMap(image, [a1, a2, b1, b2]) {
  const { width: w, height: h } = image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const read = () => {
    const d = g.getImageData(0, 0, w, h);
    const lum = new Float32Array(w * h);
    for (let i = 0; i < lum.length; i++) lum[i] = (0.3 * d.data[4 * i] + 0.59 * d.data[4 * i + 1] + 0.11 * d.data[4 * i + 2]) / 255;
    return lum;
  };
  g.drawImage(image, 0, 0);
  const sharp = read();
  // Weichzeichnen durch Verkleinern und Vergrößern (ctx.filter fehlt in älteren Safari-Versionen)
  const small = document.createElement('canvas');
  small.width = 48;
  small.height = Math.max(1, Math.round((48 * h) / w));
  const s = small.getContext('2d');
  s.imageSmoothingQuality = 'high';
  s.drawImage(image, 0, 0, small.width, small.height);
  g.drawImage(small, 0, 0, w, h);
  const soft = read();

  const skin = [];
  for (let y = 0; y < h; y += 5) for (let x = 0; x < w; x += 5) if (pointInPoly(x, y, [a1, a2, b2, b1])) skin.push(soft[y * w + x]);
  skin.sort((p, q) => p - q);
  const at = (q) => skin[Math.floor(q * (skin.length - 1))] ?? 1;
  const lo = at(0.6);
  const hi = Math.max(at(0.99), lo + 0.12); // gleichmäßig beleuchtete Haut soll kaum „glänzen“
  const out = g.createImageData(w, h);
  for (let i = 0; i < sharp.length; i++)
    out.data[4 * i + 3] = 255 * Math.max(smoothstep(lo, hi, soft[i]) * 0.75, smoothstep(0.05, 0.22, sharp[i] - soft[i]));
  g.putImageData(out, 0, 0);
  return canvas;
}

/**
 * @param {{ onView: (on: boolean) => void, bandFor: (mm: number) => object, setLength: (mm: number) => void, formFor: () => string }} cb
 *   bandFor liefert das GERADE Band für einen Umfang, mit unveränderter Größe der Motive in mm; formFor das SVG der Körperform
 * @returns {{ update: (length: number) => void, redraw: () => void, show: (kind: 'band' | 'body' | null) => void }}
 *   length = eingestellte Bandlänge
 */
export function createSkin({ onView, bandFor, setLength, formFor }) {
  const canvas = $('skinCanvas');
  const ctx = canvas.getContext('2d');
  const layer = document.createElement('canvas'); // nur das Band, wird danach mit dem Foto multipliziert
  const all = { band: {}, body: {} }; // je Art und Ansicht: { girth, image, points, tilt, turn } bzw. { span, angle, off, … }
  let kind = 'band'; //  'band' (Zylinder) oder 'body' (flach)
  let views = all.band;
  let view = null; // null = flaches Muster
  let enabled = true; // false im Reiter „Einzelfeder“ und „Lilie“
  const cur = { band: null, body: null }; // zuletzt gewählte Ansicht je Art (bleibt beim Wechsel der Reiter)
  let formTile = null; // gerasterte Körperform: { svg, width, canvas, vb }
  let length = 0; // eingestellte Bandlänge; gezeichnet wird für view.girth
  let band = null;
  let fresh = false; // band passt noch zu Muster und Umfang
  let tile = null; // gerastertes Band: { svg, width, canvas, pad }
  let busy = false;
  let frame = 0;
  let wanted = null; // zuletzt angetippte Ansicht: langsam ladende Bilder dürfen sie nicht überholen

  const on = () => enabled && !!view;
  const schedule = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };

  // --- Zeichnen ---------------------------------------------------------------
  /** Band als Bild in passender Auflösung. Läuft asynchron; danach wird neu gezeichnet. */
  async function raster(svg, width) {
    busy = true;
    try {
      const [, y, w, h] = svg.match(/viewBox="0 (\S+) (\S+) (\S+)"/).map(Number);
      const height = Math.max(1, Math.round((width * h) / w));
      const img = new Image();
      img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace(/ width="[^"]+mm" height="[^"]+mm"/, ` width="${width}" height="${height}"`));
      await img.decode();
      const c = document.createElement('canvas');
      const pad = Math.ceil(width / 50); // Anfang hinten noch einmal, damit Streifen über die Naht reichen
      c.width = width + pad;
      c.height = height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, width, height);
      g.drawImage(img, width, 0, width, height);
      tile = { svg, width, canvas: c, y, h };
    } catch {
      tile = { svg, width, canvas: null }; // nicht darstellbar: Foto ohne Band statt Endlosschleife
    }
    busy = false;
    schedule();
  }

  function draw() {
    if (!on()) return;
    if (kind === 'body') return drawFormView();
    if (!fresh) band = bandFor(view.girth);
    fresh = true;
    const { image, points, tilt, turn } = view;
    if (canvas.width !== image.width || canvas.height !== image.height) {
      canvas.width = layer.width = image.width;
      canvas.height = layer.height = image.height;
    }
    const map = limb(points, tilt / 100, band.width);
    const width = Math.round(Math.min(4096, Math.max(400, map.px * band.width)));
    if (!busy && (tile?.svg !== band.svg || width / tile.width > 1.3 || width / tile.width < 0.6)) raster(band.svg, width);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(image, 0, 0);
    if (tile?.canvas) {
      drawBand(map, turn);
      onSkin(points);
    }
    placeHandles();
  }

  /** Ebene `layer` (schwarz auf durchsichtig) aufs Foto: Glanz abziehen, dann multiplizieren. quad = Hautfläche für den Glanz. */
  function onSkin(quad) {
    const { image } = view;
    // Glanz liegt über der Farbe: dort das Band abschwächen, damit das Foto durchscheint
    if (view.gloss) {
      view.glossMap ||= glossMap(image, quad);
      const g = layer.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = view.gloss / 100;
      g.drawImage(view.glossMap, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    // Multiplizieren und leicht abschwächen: Licht und Schatten der Haut bleiben sichtbar
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.86;
    ctx.drawImage(layer, 0, 0);
  }
  function placeHandles() {
    const { image, points } = view;
    for (const [i, p] of points.entries()) {
      const s = $('skinHandles').children[i].style;
      s.left = `${(p[0] / image.width) * 100}%`;
      s.top = `${(p[1] / image.height) * 100}%`;
    }
  }

  // --- Körperform flach -----------------------------------------------------------
  /** Lage der Form im Foto: Bildpunkte je mm, Drehung, Mittelachse (Punkt x = 0, y = 0 der Form). */
  function formFrame() {
    const [a, b] = view.points;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = d / view.span;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + (view.angle * Math.PI) / 180;
    const [c, s] = [Math.cos(ang), Math.sin(ang)];
    const o = [(a[0] + b[0]) / 2 + k * (c * view.off[0] - s * view.off[1]), (a[1] + b[1]) / 2 + k * (s * view.off[0] + c * view.off[1])];
    return { k, c, s, o, d };
  }
  /** Hautfläche um die Messstrecke (für die Glanzkarte). */
  function formQuad() {
    const [a, b] = view.points;
    const [nx, ny] = [-(b[1] - a[1]) * 0.3, (b[0] - a[0]) * 0.3];
    return [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]];
  }
  async function rasterForm(svg, width) {
    busy = true;
    try {
      const vb = svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).slice(1).map(Number);
      const height = Math.max(1, Math.round((width * vb[3]) / vb[2]));
      const img = new Image();
      img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace(/ width="[^"]+mm" height="[^"]+mm"/, ` width="${width}" height="${height}"`));
      await img.decode();
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      c.getContext('2d').drawImage(img, 0, 0, width, height);
      formTile = { svg, width, canvas: c, vb };
    } catch {
      formTile = { svg, width, canvas: null, vb: [0, 0, 1, 1] };
    }
    busy = false;
    schedule();
  }
  function drawFormView() {
    const { image } = view;
    if (canvas.width !== image.width || canvas.height !== image.height) {
      canvas.width = layer.width = image.width;
      canvas.height = layer.height = image.height;
    }
    const svg = formFor();
    const f = formFrame();
    const vb = svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).slice(1).map(Number);
    const width = Math.round(Math.min(4096, Math.max(200, f.k * vb[2])));
    if (!busy && (formTile?.svg !== svg || width / formTile.width > 1.3 || width / formTile.width < 0.6)) rasterForm(svg, width);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(image, 0, 0);
    if (formTile?.canvas) {
      const g = layer.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, layer.width, layer.height);
      g.imageSmoothingQuality = 'high';
      g.setTransform(f.k * f.c, f.k * f.s, -f.k * f.s, f.k * f.c, f.o[0], f.o[1]);
      const [x, y, w, h] = formTile.vb;
      g.drawImage(formTile.canvas, x, y, w, h);
      onSkin(formQuad());
    }
    placeHandles();
  }

  /** Schmale Längsstreifen: jeder ist fast gerade, deshalb reicht je Streifen eine affine Abbildung. */
  function drawBand(map, turn) {
    const g = layer.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, layer.width, layer.height);
    g.imageSmoothingQuality = 'high';
    const N = 180;
    const { width: W, canvas: src, y, h } = tile;
    const sw = W / 2 / N;
    for (let i = 0; i < N; i++) {
      const t0 = (i / N - 0.5) * Math.PI;
      const t1 = t0 + Math.PI / N;
      const sx = (((t0 / (2 * Math.PI) + 0.5 + turn / 360) % 1) + 1) % 1 * W;
      const [p, q, r, s] = [map.point(t0, y), map.point(t1, y), map.point(t0, y + h), map.point(t1, y + h)];
      // Breite aus dem breiteren Ende, sonst klaffen dort Lücken
      const top = Math.hypot(q[0] - p[0], q[1] - p[1]) >= Math.hypot(s[0] - r[0], s[1] - r[1]);
      const u = top ? [q[0] - p[0], q[1] - p[1]] : [s[0] - r[0], s[1] - r[1]];
      g.setTransform(u[0] / sw, u[1] / sw, (r[0] - p[0]) / src.height, (r[1] - p[1]) / src.height, p[0], p[1]);
      const over = sw * 1.4; // etwas überlappen gegen feine Nähte
      g.drawImage(src, sx, 0, over, src.height, 0, 0, over, src.height);
    }
  }

  // --- Ansicht wählen -----------------------------------------------------------
  function select(key) {
    if (!view || !key || views[key] !== view) resetZoom();
    view = key ? views[key] : null;
    cur[kind] = view ? key : null;
    for (const c of $('skinViews').children) {
      c.classList.toggle('on', c.dataset.view === (key || ''));
      c.setAttribute('aria-pressed', c.dataset.view === (key || ''));
    }
    if (view) {
      fresh = false;
      $('skinGirth').value = view.girth;
      $('skinTurn').value = view.turn;
      $('skinTilt').value = view.tilt;
      $('skinGloss').value = view.gloss;
      $('skinSpan').value = view.span;
      $('skinAngle').value = view.angle;
      $('skinPoints').checked = key === 'eigen' || kind === 'body';
      $('skinReset').hidden = !view.saved;
    }
    sync();
  }

  function sync() {
    $('skinStage').hidden = !on();
    $('skinFields').hidden = !on();
    $('skinViews').hidden = !enabled;
    $('skinHandles').hidden = !$('skinPoints').checked;
    onView(on());
    if (!on()) return;
    $('skinTurnOut').textContent = `${view.turn}°`;
    $('skinTiltOut').textContent = `${view.tilt} %`;
    $('skinGlossOut').textContent = `${view.gloss} %`;
    $('skinAngleOut').textContent = `${view.angle}°`;
    for (const id of ['skinGirthRow', 'skinTurnRow', 'skinTiltRow']) $(id).hidden = kind === 'body';
    for (const id of ['skinSpanRow', 'skinAngleRow']) $(id).hidden = kind !== 'body';
    hint();
    schedule();
  }

  function hint() {
    if (kind === 'body') {
      $('skinFit').hidden = true;
      $('skinHint').textContent =
        'Flache Näherung: Wölbung und Perspektive werden nicht abgebildet. Die zwei Punkte auf eine Strecke legen, deren Länge du kennst ' +
        '(z. B. die Taille links und rechts), und die Länge eintragen; die Mittelachse der Form liegt in ihrer Mitte. ' +
        'Das Foto ziehen, um die Form zu verschieben.' + (view === views.eigen ? ' Dein Foto bleibt auf diesem Gerät.' : '');
      return;
    }
    const { girth } = view;
    const off = Math.abs(length - girth) >= 1;
    $('skinHint').textContent =
      (view === views.eigen
        ? 'Die vier Punkte auf die Ränder von Arm oder Bein ziehen, die oberen beiden auf die Oberkante des Bandes. Den Umfang dort eintragen, dann stimmt die Größe. Dein Foto bleibt auf diesem Gerät. '
        : 'Näherung: Muskeln und Perspektive werden nicht genau abgebildet. ') +
      (off ? `Gezeigt wird das Muster für ${girth} mm Umfang, deine Schablone ist ${Math.round(length)} mm lang.` : '');
    $('skinFit').hidden = !off;
    $('skinFit').textContent = `Schablone auf ${girth} mm Länge setzen`;
  }

  async function open(key) {
    wanted = key;
    $('skinError').textContent = '';
    if (key && !views[key]) {
      const P = places()[key];
      const image = new Image();
      image.src = P.src;
      try {
        await image.decode();
      } catch {
        $('skinError').textContent = 'Das Bild konnte nicht geladen werden.';
        return;
      }
      views[key] = withStored({ ...defaults(), ...P, id: kind === 'body' ? 'koerper:' + key : key, image, points: P.points.map((p) => [...p]), turn: 0, gloss: GLOSS });
    }
    if (wanted === key) select(key);
  }

  async function openFile(file) {
    wanted = 'eigen';
    $('skinError').textContent = '';
    try {
      const bmp = await createImageBitmap(file); // berücksichtigt die Drehung aus der Kamera
      const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      const image = document.createElement('canvas');
      image.width = Math.max(1, Math.round(bmp.width * k));
      image.height = Math.max(1, Math.round(bmp.height * k));
      image.getContext('2d').drawImage(bmp, 0, 0, image.width, image.height);
      bmp.close();
      const at = (x, y) => [x * image.width, y * image.height];
      const id = fingerprint(image);
      views.eigen = withStored(kind === 'body'
        ? { ...defaults(), id: 'koerper:' + id, span: views.eigen?.span ?? SPAN, image, points: BODY_OWN.map(([x, y]) => at(x, y)) }
        : { ...defaults(), id, girth: views.eigen?.girth ?? length, image, points: OWN.map(([x, y]) => at(x, y)) });
      if (wanted === 'eigen') select('eigen');
    } catch {
      $('skinError').textContent = 'Dieses Foto kann der Browser nicht öffnen. Bitte als JPG oder PNG versuchen.';
    }
  }

  /** Übernimmt gemerkte Punkte und Regler; `defaults` hält die Ausgangswerte für „Zurücksetzen“. */
  function withStored(v) {
    v.defaults = { points: v.points.map((p) => [...p]), ...Object.fromEntries(SAVED.map((k) => [k, structuredClone(v[k])])) };
    const e = stored(v.id, v.points.length);
    if (!e) return v;
    const { width: w, height: h } = v.image;
    return { ...v, ...e, points: e.points.map(([x, y]) => [x * w, y * h]), saved: true };
  }
  /** Nach jeder Änderung durch die Nutzerin bzw. den Nutzer: Punkte und Regler merken. */
  function remember() {
    if (!view) return;
    const { width: w, height: h } = view.image;
    store(view.id, { points: view.points.map(([x, y]) => [x / w, y / h]), ...Object.fromEntries(SAVED.map((k) => [k, view[k]])) });
    view.saved = true;
    $('skinReset').hidden = false;
  }
  $('skinReset').addEventListener('click', () => {
    store(view.id, null);
    Object.assign(view, { ...structuredClone(view.defaults), saved: false, glossMap: null });
    select(Object.keys(views).find((k) => views[k] === view));
  });

  const places = () => (kind === 'body' ? BODY_PLACES : PLACES);
  /** Startwerte aller Regler (beide Arten), damit „Zurücksetzen“ und Speichern alles kennen. */
  const defaults = () => ({ tilt: 10, turn: 0, gloss: GLOSS, girth: length, span: SPAN, angle: 0, off: [0, 0] });
  const chip = (key, label, click) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.type = 'button';
    b.textContent = label;
    b.dataset.view = key;
    b.addEventListener('click', click);
    $('skinViews').append(b);
  };
  /** Ansichten und Anfasser für die gewählte Art (Band: vier Punkte, Körperform: zwei). */
  function build() {
    $('skinViews').replaceChildren();
    chip('', kind === 'body' ? 'Form' : 'Muster', () => open(null));
    // Erneutes Antippen wählt ein anderes Foto
    chip('eigen', 'Eigenes Foto …', () => (views.eigen && view !== views.eigen ? open('eigen') : $('skinFile').click()));
    for (const [key, P] of Object.entries(places())) chip(key, P.label, () => open(key));
    $('skinHandles').replaceChildren();
    (kind === 'body' ? BODY_HANDLES : HANDLES).forEach((label, i) => handle(label, i));
  }
  $('skinFile').addEventListener('change', (e) => {
    if (e.target.files[0]) openFile(e.target.files[0]);
    e.target.value = ''; // dasselbe Foto darf noch einmal gewählt werden
  });

  // --- Bedienung ----------------------------------------------------------------
  for (const [id, key] of [['skinTurn', 'turn'], ['skinTilt', 'tilt'], ['skinGloss', 'gloss']])
    $(id).addEventListener('input', (e) => {
      view[key] = Number(e.target.value);
      remember();
      sync();
    });
  $('skinGirth').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (!(v >= 50 && v <= 1000)) return; // Unfertiges beim Tippen ignorieren
    view.girth = v;
    fresh = false;
    remember();
    sync();
  });
  $('skinPoints').addEventListener('change', sync);
  $('skinFit').addEventListener('click', () => setLength(view.girth));
  $('skinSpan').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (!(v >= 20 && v <= 1000)) return;
    view.span = v;
    remember();
    sync();
  });
  $('skinAngle').addEventListener('input', (e) => {
    view.angle = Number(e.target.value);
    remember();
    sync();
  });

  /** Verschiebt die Punkte gemeinsam und stoppt am Bildrand, ohne die Form zu verzerren. */
  const move = (pts, dx, dy) => {
    const stop = (d, k, max) => Math.max(-Math.min(...pts.map((p) => p[k])), Math.min(max - Math.max(...pts.map((p) => p[k])), d));
    const [x, y] = [stop(dx, 0, view.image.width), stop(dy, 1, view.image.height)];
    for (const p of pts) {
      p[0] += x;
      p[1] += y;
    }
    schedule();
  };
  /** Nach dem Verschieben gilt andere Haut als Maßstab. Während des Ziehens bleibt die alte Glanzkarte (spart Zeit). */
  const relight = () => {
    view.glossMap = null;
    remember();
    schedule();
  };
  /** Ziehen mit Maus, Finger oder Stift; pts() liefert die Punkte, die mitgehen. */
  function draggable(el, pts) {
    let last = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      last = [e.clientX, e.clientY];
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!last) return;
      if (zoom.pinching) {
        last = null; // zweiter Finger: Zoomen statt Band verschieben
        return;
      }
      const k = view.image.width / canvas.getBoundingClientRect().width;
      move(pts(), (e.clientX - last[0]) * k, (e.clientY - last[1]) * k);
      last = [e.clientX, e.clientY];
    });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => {
      if (last) relight();
      last = null;
    });
  }
  // Körperform: Ziehen am Foto verschiebt nur die Form (Versatz in mm), die Messstrecke bleibt liegen
  canvas.addEventListener('pointerdown', (e) => {
    if (kind !== 'body' || e.button) return;
    let last = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
    const moveForm = (ev) => {
      if (zoom.pinching) return;
      const px = view.image.width / canvas.getBoundingClientRect().width;
      const f = formFrame();
      const [dx, dy] = [((ev.clientX - last[0]) * px) / f.k, ((ev.clientY - last[1]) * px) / f.k];
      // Bildrichtung in Richtung der Form drehen
      view.off = [view.off[0] + f.c * dx + f.s * dy, view.off[1] - f.s * dx + f.c * dy];
      last = [ev.clientX, ev.clientY];
      schedule();
    };
    const up = () => {
      canvas.removeEventListener('pointermove', moveForm);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      remember();
    };
    canvas.addEventListener('pointermove', moveForm);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  });
  draggable(canvas, () => (kind === 'body' ? [] : view.points));
  function handle(label, i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${label}, mit Pfeiltasten verschieben`);
    draggable(b, () => [view.points[i]]);
    b.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const s = (e.shiftKey ? 0.03 : 0.005) * view.image.width;
      move([view.points[i]], d[0] * s, d[1] * s);
      relight();
    });
    $('skinHandles').append(b);
  }

  // --- Ausschnitt vergrößern ---------------------------------------------------------
  // CSS-Transform auf .skinbox (Foto + Anfasser). Ziehen rechnet über getBoundingClientRect und bleibt deshalb richtig.
  // Zwei Finger: zoomen und verschieben. Knöpfe: + holt das Band in die Mitte, 1:1 zeigt wieder das ganze Foto.
  const zoom = { s: 1, x: 0, y: 0, pinching: false };
  const MAXZ = 5;
  const box = canvas.parentElement;
  const stage = $('skinStage');
  function applyZoom() {
    const W = box.offsetWidth;
    const H = box.offsetHeight;
    zoom.s = Math.max(1, Math.min(MAXZ, zoom.s));
    zoom.x = Math.min(0, Math.max(W * (1 - zoom.s), zoom.x)); // Foto füllt seine Fläche immer aus
    zoom.y = Math.min(0, Math.max(H * (1 - zoom.s), zoom.y));
    box.style.transform = zoom.s === 1 ? '' : `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})`;
    box.style.setProperty('--z', zoom.s);
    $('zoomOut').disabled = zoom.s === 1;
    $('zoomIn').disabled = zoom.s >= MAXZ;
    $('zoomFit').hidden = zoom.s === 1;
  }
  const resetZoom = () => {
    Object.assign(zoom, { s: 1, x: 0, y: 0 });
    applyZoom();
  };
  /** Bildschirmpunkt -> Punkt in der ungezoomten Box. */
  const origin = () => {
    const r = stage.getBoundingClientRect();
    return [r.left + stage.clientLeft + box.offsetLeft, r.top + stage.clientTop + box.offsetTop];
  };
  /** Zoomstufe s, Inhaltspunkt c landet an der Stelle at (beides in Box-Koordinaten). */
  const zoomTo = (s, c, at) => {
    zoom.s = Math.max(1, Math.min(MAXZ, s));
    zoom.x = at[0] - zoom.s * c[0];
    zoom.y = at[1] - zoom.s * c[1];
    applyZoom();
  };
  /** Mitte des Bandes (die vier Punkte) in Box-Koordinaten. */
  const bandCenter = () => {
    const k = box.offsetWidth / view.image.width;
    const pts = view.points;
    return [k * pts.reduce((a, p) => a + p[0], 0) / pts.length, k * pts.reduce((a, p) => a + p[1], 0) / pts.length];
  };
  const step = (f) => zoomTo(zoom.s * f, bandCenter(), [box.offsetWidth / 2, box.offsetHeight / 2]);
  $('zoomIn').addEventListener('click', () => step(1.6));
  $('zoomOut').addEventListener('click', () => (zoom.s / 1.6 <= 1.05 ? resetZoom() : step(1 / 1.6)));
  $('zoomFit').addEventListener('click', resetZoom);

  // Zwei Finger (Pointer Events laufen vom Foto bzw. Anfasser zur Bühne hoch)
  const touches = new Map();
  let pinch = null;
  const pair = () => {
    const [a, b] = [...touches.values()];
    return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 };
  };
  stage.addEventListener('pointerdown', (e) => {
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size !== 2) return;
    zoom.pinching = true;
    const { mid, d } = pair();
    const [ox, oy] = origin();
    pinch = { s: zoom.s, d, c: [(mid[0] - ox - zoom.x) / zoom.s, (mid[1] - oy - zoom.y) / zoom.s] };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (!pinch || touches.size !== 2) return;
    const { mid, d } = pair();
    const [ox, oy] = origin();
    zoomTo((pinch.s * d) / pinch.d, pinch.c, [mid[0] - ox, mid[1] - oy]);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stage.addEventListener(t, (e) => {
      if (!touches.delete(e.pointerId)) return;
      if (touches.size < 2) pinch = null;
      if (!touches.size) zoom.pinching = false;
    });
  // Trackpad-Geste bzw. Strg + Mausrad: zoomen an der Mausposition
  stage.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey || !on()) return;
      e.preventDefault();
      const [ox, oy] = origin();
      const at = [e.clientX - ox, e.clientY - oy];
      zoomTo(zoom.s * Math.exp(-e.deltaY / 200), [(at[0] - zoom.x) / zoom.s, (at[1] - zoom.y) / zoom.s], at);
    },
    { passive: false }
  );
  addEventListener('resize', resetZoom);

  build();
  select(null);
  return {
    update(mm) {
      length = mm;
      fresh = false;
      if (on()) sync();
    },
    /** Körperform hat sich geändert: neu zeichnen. */
    redraw() {
      if (on() && kind === 'body') schedule();
    },
    show(k) {
      enabled = !!k;
      if (k && k !== kind) {
        kind = k;
        views = all[k];
        view = null;
        build();
        select(cur[k]);
      }
      sync();
    },
  };
}
