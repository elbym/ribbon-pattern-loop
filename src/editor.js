// Form-Editor: eine Grundform groß mit ziehbaren Anfassern.
// Jede Bewegung ruft onChange(neueForm) auf; main.js rendert daraufhin das Band neu.
// Koordinaten im Editor: viewBox 0…100. Funktioniert mit Maus, Stift und Touch (Pointer Events).

import { archPath, paisleyUnit, PAISLEY_BODY, dropPath, dropCtrl, leafPath, leafCtrl, smoothPath } from './engine/index.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const f = (v) => +v.toFixed(2);

// Jede Form: draw(shape) -> { paths, guides, handles }, apply(id, x, y, shape) -> shape
const SPECS = {
  arch: {
    draw(s) {
      const cx = 50, by = 92;
      const bw = 40 * s.baseW, ah = 84 * s.tipH;
      const P = (k) => [cx - s[k][0] * bw, by - s[k][1] * ah];
      return {
        paths: [archPath(cx, by, bw, ah, null, s)],
        thin: [archPath(cx, by, bw * 0.6, ah * 0.66, null, s), `M4 ${by}H96`],
        guides: [[[cx - bw, by], P('c1')], [P('c2'), [cx, by - ah]]],
        handles: [
          { id: 'c1', p: P('c1'), label: 'Bauch' },
          { id: 'c2', p: P('c2'), label: 'Schulter' },
          { id: 'tip', p: [cx, by - ah], label: 'Spitze', kind: 'anchor' },
          { id: 'base', p: [cx - bw, by], label: 'Breite', kind: 'anchor' },
        ],
      };
    },
    apply(id, x, y, s) {
      const cx = 50, by = 92;
      const bw = 40 * s.baseW, ah = 84 * s.tipH;
      if (id === 'tip') return { ...s, tipH: f(clamp((by - y) / 84, 0.4, 1)) };
      if (id === 'base') return { ...s, baseW: f(clamp((cx - x) / 40, 0.5, 1.15)) };
      return { ...s, [id]: [f(clamp((cx - x) / bw, -0.3, 1.6)), f(clamp((by - y) / ah, -0.1, 1.3))] };
    },
  },

  paisley: {
    draw(s) {
      const T = (p) => [5 + p[0] * 90, 5 + p[1] * 90];
      const B = PAISLEY_BODY;
      const pts = paisleyUnit(s).map(T);
      const R = T([B.cx + B.rx, B.cy]);
      const L = T([B.cx - B.rx, B.cy]);
      const keys = ['T', 's1c1', 's1c2', 's2c1', 's2c2', 'M', 's3c1', 's3c2'];
      const labels = { T: 'Spitze', M: 'Rücken' };
      return {
        paths: [smoothPath(pts, true)],
        thin: [],
        guides: [[T(s.T), T(s.s1c1)], [T(s.s1c2), R], [L, T(s.s2c1)], [T(s.s2c2), T(s.M)], [T(s.M), T(s.s3c1)], [T(s.s3c2), T(s.T)]],
        handles: keys.map((k) => ({ id: k, p: T(s[k]), label: labels[k], kind: k === 'T' || k === 'M' ? 'anchor' : 'ctrl' })),
      };
    },
    apply(id, x, y, s) {
      return { ...s, [id]: [f(clamp((x - 5) / 90, -0.1, 1.1)), f(clamp((y - 5) / 90, 0, 1))] };
    },
  },

  drop: {
    geo: { cx: 50, ty: 6, by: 94, r: 24 },
    draw(s) {
      const { cx, ty, by, r } = this.geo;
      const { c, c1, c2 } = dropCtrl(cx, ty, by, r, s);
      return {
        paths: [dropPath(cx, ty, by, r, s)],
        thin: [],
        guides: [[[cx, ty], c1], [c2, [cx + r, c]]],
        handles: [
          { id: 'c1', p: c1, label: 'Spitze' },
          { id: 'c2', p: c2, label: 'Schulter' },
        ],
      };
    },
    apply(id, x, y, s) {
      const { cx, ty, by, r } = this.geo;
      const c = by - r;
      const L = c - ty;
      if (id === 'c1') return { ...s, a: f(clamp((x - cx) / r, -0.5, 2.5)), b: f(clamp((y - ty) / L, 0, 1.2)) };
      return { ...s, e: f(clamp((x - cx) / r, 0, 2.5)), d: f(clamp((c - y) / L, -0.3, 1.2)) };
    },
  },

  leaf: {
    geo: { bx: 6, ty: 50, tx: 94, hw: 15 },
    draw(s) {
      const { bx, ty, tx, hw } = this.geo;
      const { A, B } = leafCtrl(bx, ty, tx, ty, hw, s);
      return {
        paths: [leafPath(bx, ty, tx, ty, hw, s)],
        thin: [`M${bx} ${ty}L${bx + (tx - bx) * 0.78} ${ty}`],
        guides: [[[bx, ty], A], [B, [tx, ty]]],
        handles: [
          { id: 'c1', p: A, label: 'Ansatz' },
          { id: 'c2', p: B, label: 'Spitze' },
        ],
      };
    },
    apply(id, x, y, s) {
      const { bx, ty, tx, hw } = this.geo;
      return { ...s, [id]: [f(clamp((x - bx) / (tx - bx), -0.2, 1.2)), f(clamp((y - ty) / hw, 0, 3))] };
    },
  },
};

/**
 * @param {SVGSVGElement} svg   leeres <svg viewBox="0 0 100 100">
 * @param {(shape:object)=>void} onChange
 */
export function createEditor(svg, onChange) {
  let form = null;
  let shape = null;
  let active = null;

  const draw = () => {
    if (!form) return;
    const d = SPECS[form].draw(shape);
    const guide = d.guides.map(([a, b]) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`).join('');
    const handles = d.handles
      .map(
        (h) =>
          `<g class="h ${h.kind || 'ctrl'}${active === h.id ? ' act' : ''}" data-id="${h.id}" transform="translate(${h.p[0]} ${h.p[1]})">` +
          `<circle class="hit" r="7"/>` +
          (h.kind === 'anchor' ? `<rect x="-2.6" y="-2.6" width="5.2" height="5.2"/>` : `<circle r="2.8"/>`) +
          (h.label ? `<text y="${h.p[1] < 12 ? 9 : -5}">${h.label}</text>` : '') +
          `</g>`
      )
      .join('');
    svg.innerHTML =
      `<g class="ed-thin">${d.thin.map((p) => `<path d="${p}"/>`).join('')}</g>` +
      `<g class="ed-shape">${d.paths.map((p) => `<path d="${p}"/>`).join('')}</g>` +
      `<g class="ed-guide">${guide}</g>` +
      handles;
  };

  const toLocal = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, p.y];
  };

  svg.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.h');
    if (!h) return;
    active = h.dataset.id;
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
    draw();
  });
  svg.addEventListener('pointermove', (e) => {
    if (!active) return;
    // Anfasser bleiben immer im sichtbaren Feld
    const [x, y] = toLocal(e).map((v) => clamp(v, 3, 97));
    shape = SPECS[form].apply(active, x, y, shape);
    draw();
    onChange(shape);
  });
  const end = () => {
    if (!active) return;
    active = null;
    draw();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  return {
    open(newForm, newShape) {
      form = newForm;
      shape = newShape;
      active = null;
      draw();
    },
    set(newShape) {
      shape = newShape;
      draw();
    },
  };
}
