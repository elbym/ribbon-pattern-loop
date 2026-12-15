// Anfasser auf der Leitkurve (Reiter „Körper“): Punkte direkt in der Vorschau ziehen.
//
// Die Anfasser liegen als eigene Gruppe im Vorschau-SVG (nicht im Export) und nur auf der rechten Seite. Ihre Größe
// hängt nicht vom Zoom ab: Radien werden aus der angezeigten Breite des SVG in mm umgerechnet.
// Zweimal Tippen auf die Kurve teilt sie (S-Form), zweimal auf den Übergang fügt sie wieder zusammen.

import { FRAME, smoothSpine, splitSpine, joinSpine, makeSpine } from './engine/index.js';

const NS = 'http://www.w3.org/2000/svg';
const ANCHORS = new Set([0, 3, 6]);

/**
 * @param {HTMLElement} root  Vorschau-Container (bleibt bestehen, das SVG darin wird bei jedem Rendern ersetzt)
 * @param {object} api
 * @param {() => { pts, gap }} api.get
 * @param {(pts) => boolean} api.valid  false = Form würde sich überschlagen
 * @param {(pts, done: boolean) => void} api.change  done = false während des Ziehens
 */
export function createSpineEdit(root, api) {
  let on = false;
  let drag = null; // { i, start, moved, bad }
  let lastTap = null; // { what, t, x, y }
  let swallowClick = false;

  const svg = () => root.querySelector('svg');
  const toLocal = (e) => {
    const s = svg();
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(s.getScreenCTM().inverse());
    return [p.x, p.y];
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function draw() {
    const s = svg();
    if (!s) return;
    s.querySelector('.spine')?.remove();
    if (!on) return;
    const { pts, gap } = api.get();
    const P = pts.map(([x, y]) => [x + gap, y]);
    // Ausschnitt so erweitern, dass jeder Anfasser greifbar ist (nur in der Vorschau, der Export bleibt wie er ist)
    // Während eines Zugs wächst der Ausschnitt nur, sonst springt das Bild unter dem Finger.
    const vb = s.viewBox.baseVal;
    const m = 8;
    const box = [
      Math.min(vb.x, ...P.map((p) => p[0] - m)), Math.min(vb.y, ...P.map((p) => p[1] - m)),
      Math.max(vb.x + vb.width, ...P.map((p) => p[0] + m)), Math.max(vb.y + vb.height, ...P.map((p) => p[1] + m)),
    ];
    if (drag) drag.box = drag.box ? [Math.min(drag.box[0], box[0]), Math.min(drag.box[1], box[1]), Math.max(drag.box[2], box[2]), Math.max(drag.box[3], box[3])] : box;
    const [x0, y0, x1, y1] = drag ? drag.box : box;
    s.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
    const mm = (x1 - x0) / (s.getBoundingClientRect().width || 1); // mm je Bildschirmpixel
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'spine');
    const pairs = P.length === 7 ? [[0, 1], [2, 3], [3, 4], [5, 6]] : [[0, 1], [2, 3]];
    const segs = P.length === 7 ? [P.slice(0, 4), P.slice(3)] : [P];
    const d = segs.map(([a, b, c, e]) => `M${a}C${b} ${c} ${e}`).join('');
    g.innerHTML =
      `<path class="curvehit" d="${d}" style="stroke-width:${22 * mm}"/>` +
      `<path class="curve" d="${d}"/>` +
      pairs.map(([a, b]) => `<path class="guide" d="M${P[a]}L${P[b]}"/>`).join('') +
      P.map(([x, y], i) => {
        const cls = `${ANCHORS.has(i) ? 'anchor' : 'ctrl'}${drag?.i === i ? ' act' : ''}${drag?.i === i && drag.bad ? ' bad' : ''}`;
        return `<g class="h ${cls}" data-h="${i}" transform="translate(${x} ${y})"><circle class="hit" r="${22 * mm}"/><circle class="dot" r="${(ANCHORS.has(i) ? 7 : 5.5) * mm}"/></g>`;
      }).join('');
    s.append(g);
  }

  /** Nächster Kurvenparameter zu einem Punkt (nur für ein Stück). */
  function nearestT(pts, [x, y]) {
    const sp = makeSpine(pts);
    let best = [Infinity, 0.5];
    for (let k = 1; k < 100; k++) {
      const p = sp.at((sp.length * k) / 100).p;
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < best[0]) best = [d, k / 100];
    }
    // Länge ≠ Parameter, reicht aber zum Teilen
    return best[1];
  }

  function tap(what, e) {
    const now = performance.now();
    const dbl = lastTap && lastTap.what === what && now - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
    lastTap = dbl ? null : { what, t: now, x: e.clientX, y: e.clientY };
    return dbl;
  }

  root.addEventListener('pointerdown', (e) => {
    if (!on) return;
    const h = e.target.closest('[data-h]');
    const curve = e.target.closest('.curvehit');
    if (!h && !curve) return;
    e.preventDefault();
    swallowClick = true;
    const { pts, gap } = api.get();
    if (h) {
      const i = +h.dataset.h;
      if (tap('h' + i, e) && i === 3 && pts.length === 7) {
        api.change(joinSpine(pts), true);
        return;
      }
      drag = { i, start: pts.map((p) => [...p]), moved: false, bad: false };
      root.setPointerCapture(e.pointerId);
      draw();
    } else if (tap('curve', e) && pts.length === 4) {
      const [x, y] = toLocal(e);
      api.change(splitSpine(pts, nearestT(pts, [x - gap, y])), true);
    }
  });

  root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { gap } = api.get();
    const [x, y] = toLocal(e);
    const to = [clamp(x - gap, FRAME.x0, FRAME.x1), clamp(y, FRAME.y0, FRAME.y1)];
    const pts = drag.start.map((p) => [...p]);
    const [dx, dy] = [to[0] - pts[drag.i][0], to[1] - pts[drag.i][1]];
    pts[drag.i] = to;
    // Kurvenpunkt nimmt seine Steuerpunkte mit
    if (ANCHORS.has(drag.i))
      for (const j of [drag.i - 1, drag.i + 1]) if (pts[j]) pts[j] = [clamp(pts[j][0] + dx, FRAME.x0, FRAME.x1), clamp(pts[j][1] + dy, FRAME.y0, FRAME.y1)];
    const next = smoothSpine(pts, drag.i === 4 ? 4 : 2);
    drag.moved = true;
    drag.bad = !api.valid(next);
    if (!drag.bad) {
      drag.last = next;
      api.change(next, false); // ruft über update() auch draw() auf
    } else draw();
  });

  const end = () => {
    if (!drag) return;
    const { moved, last } = drag;
    drag = null;
    if (moved && last) api.change(last, true);
    else draw();
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  // Ziehen und Doppeltippen sollen die Vorschau nicht nebenbei vergrößern
  root.addEventListener('click', (e) => {
    if (swallowClick) {
      swallowClick = false;
      e.stopImmediatePropagation();
    }
  }, true);
  addEventListener('resize', () => draw());

  return {
    draw,
    show(v) {
      on = v;
      draw();
    },
  };
}
