// Leitkurve für Körperformen (Reiter „Körper“): eine oder zwei kubische Bézierkurven in mm.
//
// Punkte: [P0, C1, C2, P1] oder [P0, C1, C2, J, C3, C4, P2]. x zeigt von der Mittelachse weg (rechte Körperseite),
// y nach unten. Am Übergang J liegen C2, J und C3 auf einer Geraden (glatt), das erzwingt smoothSpine().
//
// Eine Form wird „gerade“ gezeichnet, in Koordinaten (s, y): s = Bogenlänge entlang der Kurve, y = Abstand quer dazu
// (positiv = rechts der Laufrichtung). map() legt sie auf die Kurve, wie bend.js ein Band auf den Kegel.

/** Rahmen, in dem die Punkte liegen dürfen (mm, x ab Mittelachse). */
export const FRAME = { x0: 0, x1: 400, y0: -200, y1: 200 };

/** Vorlagen. hip: Lage hängt am „Abstand der Hüftknochen“ (weitester Kurvenpunkt = Hüftknochen), sonst gap in mm. */
export const SPINE_PRESETS = {
  huefte: { label: 'Hüftbogen', hip: true, pts: [[100, -110], [112, -40], [98, 20], [62, 80]] },
  becken: { label: 'Beckenlinie', hip: true, pts: [[130, 0], [100, 30], [50, 62], [12, 88]] },
  s: { label: 'S-Schwung', gap: 30, pts: [[62, -120], [112, -92], [112, -40], [82, 0], [52, 40], [52, 80], [92, 112]] },
  schluessel: { label: 'Schlüsselbein', gap: 0, pts: [[0, 0], [40, 12], [92, -8], [150, -42]] },
  rippen: { label: 'Rippenbogen', gap: 15, pts: [[22, -60], [62, -38], [104, -58], [132, -110]] },
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);

/**
 * Hält den Übergang zweier Stücke glatt: Der gegenüberliegende Steuerpunkt wird auf die Gerade durch den gezogenen
 * Steuerpunkt und J gedreht, seine Länge bleibt. moved = Index des zuletzt bewegten Punkts.
 */
export function smoothSpine(pts, moved = 2) {
  if (pts.length !== 7) return pts;
  const out = pts.map((p) => [...p]);
  const J = out[3];
  const [from, to] = moved === 4 ? [4, 2] : [2, 4];
  const d = sub(J, out[from]);
  const l = len(d);
  if (l < 1e-6) return out;
  const keep = len(sub(out[to], J)) || l;
  out[to] = [J[0] + (d[0] / l) * keep, J[1] + (d[1] / l) * keep];
  return out;
}

function bez(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
}

const STEPS = 240; // Abtastung je Stück für die Bogenlänge

/**
 * Kurve mit Bogenlängen-Tabelle.
 * @returns {{ length, at(s) => { p, t, n, k }, map([s, y]) => [x, y] }}
 *   t = Tangente, n = Normale (rechts der Laufrichtung), k = Krümmung (positiv: Kurve biegt zur Normalen hin).
 *   Außerhalb von 0 … length wird geradlinig verlängert.
 */
export function makeSpine(pts) {
  const segs = pts.length === 7 ? [pts.slice(0, 4), pts.slice(3, 7)] : [pts.slice(0, 4)];
  const P = [];
  for (const [i, sg] of segs.entries()) for (let j = i ? 1 : 0; j <= STEPS; j++) P.push(bez(...sg, j / STEPS));
  const S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + len(sub(P[i], P[i - 1])));
  const L = S[S.length - 1];
  const tangent = (i) => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(P.length - 1, i + 1)];
    const d = sub(b, a);
    const l = len(d) || 1;
    return [d[0] / l, d[1] / l];
  };
  const T = P.map((_, i) => tangent(i));
  // Krümmung aus der Drehung der Tangente über ein kurzes Stück (robust auch bei ungleichmäßiger Abtastung)
  const K = P.map((_, i) => {
    const a = Math.max(0, i - 2);
    const b = Math.min(P.length - 1, i + 2);
    const ds = S[b] - S[a];
    if (ds < 1e-9) return 0;
    const cross = T[a][0] * T[b][1] - T[a][1] * T[b][0];
    const dot = T[a][0] * T[b][0] + T[a][1] * T[b][1];
    return Math.atan2(cross, dot) / ds;
  });

  function at(s) {
    if (s <= 0 || s >= L) {
      const i = s <= 0 ? 0 : P.length - 1;
      const t = T[i];
      const d = s <= 0 ? s : s - L;
      return { p: [P[i][0] + t[0] * d, P[i][1] + t[1] * d], t, n: [-t[1], t[0]], k: 0 };
    }
    let lo = 0;
    let hi = S.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (S[m] <= s) lo = m;
      else hi = m;
    }
    const f = (s - S[lo]) / (S[hi] - S[lo] || 1);
    const p = [P[lo][0] + (P[hi][0] - P[lo][0]) * f, P[lo][1] + (P[hi][1] - P[lo][1]) * f];
    let t = [T[lo][0] + (T[hi][0] - T[lo][0]) * f, T[lo][1] + (T[hi][1] - T[lo][1]) * f];
    const l = len(t) || 1;
    t = [t[0] / l, t[1] / l];
    return { p, t, n: [-t[1], t[0]], k: K[lo] + (K[hi] - K[lo]) * f };
  }
  // Mit y nach unten zeigt n = (-t.y, t.x) nach rechts der Laufrichtung, und eine Kurve, die nach rechts dreht,
  // hat positives k. Ein Punkt im Abstand y überschlägt sich, sobald 1 - k·y ≤ 0.
  const map = ([s, y]) => {
    const { p, n } = at(s);
    return [p[0] + n[0] * y, p[1] + n[1] * y];
  };
  return { length: L, at, map };
}

/** Skaliert die Kurve um ihren Anfang, sodass sie die Länge L bekommt. */
export function scaleSpine(pts, L) {
  const cur = makeSpine(pts).length;
  const f = L / cur;
  const [x0, y0] = pts[0];
  return pts.map(([x, y]) => [x0 + (x - x0) * f, y0 + (y - y0) * f]);
}

/** Abstand zur Mittelachse für eine Vorlage: bei hip so, dass der weiteste Kurvenpunkt auf dem Hüftknochen liegt. */
export function presetGap(key, hip) {
  const pr = SPINE_PRESETS[key];
  if (!pr.hip) return pr.gap;
  const far = Math.max(...pr.pts.filter((_, i) => i % 3 === 0).map(([x]) => x));
  return Math.max(0, Math.round(hip / 2 - far));
}

/** Teilt ein Stück an der Stelle t (de Casteljau) → zwei Stücke. */
export function splitSpine(pts, t = 0.5) {
  if (pts.length !== 4) return pts;
  const lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const [p0, p1, p2, p3] = pts;
  const a = lerp(p0, p1);
  const b = lerp(p1, p2);
  const c = lerp(p2, p3);
  const d = lerp(a, b);
  const e = lerp(b, c);
  const j = lerp(d, e);
  return [p0, a, d, j, e, c, p3];
}

/** Fügt zwei Stücke wieder zu einem zusammen (Steuerpunkte so, dass die Enden ihre Richtung behalten). */
export function joinSpine(pts) {
  if (pts.length !== 7) return pts;
  const [p0, c1, , , , c4, p2] = pts;
  const k = 1.6; // Steuerpunkte etwas weiter hinaus, damit die Kurve ungefähr so weit ausholt wie vorher
  return [p0, [p0[0] + (c1[0] - p0[0]) * k, p0[1] + (c1[1] - p0[1]) * k], [p2[0] + (c4[0] - p2[0]) * k, p2[1] + (c4[1] - p2[1]) * k], p2];
}

const clampTo = (v, a, b) => Math.max(a, Math.min(b, v));

/** Punkte aus dem URL-Hash prüfen: 4 oder 7 Zahlenpaare im Rahmen. Sonst null. */
export function cleanSpine(raw) {
  if (!Array.isArray(raw) || (raw.length !== 4 && raw.length !== 7)) return null;
  const out = [];
  for (const p of raw) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
    out.push([clampTo(p[0], FRAME.x0, FRAME.x1), clampTo(p[1], FRAME.y0, FRAME.y1)]);
  }
  return smoothSpine(out);
}

/** Punkte gerundet auf 0,5 mm (für Hash und <desc>). */
export const roundSpine = (pts) => pts.map(([x, y]) => [Math.round(x * 2) / 2, Math.round(y * 2) / 2]);
