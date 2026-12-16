// Anfasser auf der Mittelachse (Reiter „Körper“, Look „Achse“ und „Mitte dazu“): senkrecht ziehen.
//
// Ein Anfasser je Lücke zwischen zwei Gruppen ändert deren Größe; bei „Mitte dazu“ verschiebt ein weiterer Anfasser
// (rechts neben der Achse) die ganze Mitte. Wie bei der Leitkurve liegen die Anfasser als eigene Gruppe im Vorschau-SVG
// (nicht im Export), ihre Größe hängt nicht vom Zoom ab.

const NS = 'http://www.w3.org/2000/svg';

/**
 * @param {HTMLElement} root Vorschau-Container
 * @param {object} api
 * @param {() => ({ groups: { y0, y1 }[], half: number, move: boolean } | null)} api.get  half = halbe Breite der Achse,
 *   move = Anfasser für die ganze Mitte
 * @param {(i: number, dy: number, done: boolean) => void} api.gap  Lücke unter Gruppe i (1 …) um dy ab Zugbeginn
 * @param {(dy: number, done: boolean) => void} api.move  ganze Mitte um dy ab Zugbeginn
 */
export function createAxisEdit(root, api) {
  let on = false;
  let drag = null; // { what, y0, box }
  let swallowClick = false;

  const svg = () => root.querySelector('svg');
  const toY = (e) => {
    const s = svg();
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(s.getScreenCTM().inverse()).y;
  };

  function draw() {
    const s = svg();
    if (!s) return;
    s.querySelector('.axisedit')?.remove();
    const a = on && api.get();
    if (!a || !a.groups.length) return;
    const vb = s.viewBox.baseVal;
    // Während eines Zugs wächst der Ausschnitt nur, sonst springt das Bild unter dem Finger
    let box = [vb.x, vb.y, vb.x + vb.width, vb.y + vb.height];
    if (drag) box = drag.box = drag.box ? [Math.min(drag.box[0], box[0]), Math.min(drag.box[1], box[1]), Math.max(drag.box[2], box[2]), Math.max(drag.box[3], box[3])] : box;
    const mm0 = (box[2] - box[0]) / (s.getBoundingClientRect().width || 1);
    // Rand für die Anfasser (12 Bildschirmpixel)
    box = [box[0], Math.min(box[1], a.groups[0].y0 - 14 * mm0), box[2], Math.max(box[3], a.groups.at(-1).y1 + 14 * mm0)];
    s.setAttribute('viewBox', `${box[0]} ${box[1]} ${box[2] - box[0]} ${box[3] - box[1]}`);
    const mm = (box[2] - box[0]) / (s.getBoundingClientRect().width || 1);
    const handle = (what, x, y, cls) =>
      `<g class="h ${cls}${drag?.what === what ? ' act' : ''}" data-a="${what}" transform="translate(${x} ${y})">` +
      `<circle class="hit" r="${20 * mm}"/><circle class="dot" r="${6.5 * mm}"/></g>`;
    let html = '';
    for (let i = 1; i < a.groups.length; i++) {
      const y = (a.groups[i - 1].y1 + a.groups[i].y0) / 2;
      html += `<path class="guide" d="M${-12 * mm} ${y}H${12 * mm}"/>` + handle('g' + i, 0, y, 'ctrl');
    }
    if (a.move) {
      const [y0, y1] = [a.groups[0].y0, a.groups.at(-1).y1];
      const x = a.half + 4;
      html += `<path class="guide" d="M${x} ${y0}V${y1}"/>` + handle('move', x, (y0 + y1) / 2, 'anchor');
    }
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'axisedit');
    g.innerHTML = html;
    s.append(g);
  }

  root.addEventListener('pointerdown', (e) => {
    if (!on) return;
    const h = e.target.closest('[data-a]');
    if (!h) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // nicht zugleich die Leitkurve greifen
    swallowClick = true;
    drag = { what: h.dataset.a, y0: toY(e), box: null, moved: false, dy: 0 };
    root.setPointerCapture(e.pointerId);
    draw();
  }, true);
  root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.dy = toY(e) - drag.y0;
    drag.moved = true;
    if (drag.what === 'move') api.move(drag.dy, false);
    else api.gap(+drag.what.slice(1), drag.dy, false);
  });
  const end = () => {
    if (!drag) return;
    const { what, moved, dy } = drag;
    drag = null;
    if (!moved) return draw();
    if (what === 'move') api.move(dy, true);
    else api.gap(+what.slice(1), dy, true);
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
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
