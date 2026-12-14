// Favoriten: gemerkte Muster mit Vorschaubild, nur in diesem Browser (localStorage).
// Ein Eintrag ist { t, q, shapes, label, img }: Reiter, Parameter wie im Link, eigene Formen, Beschreibung, PNG.
const KEY = 'bandmuster.favoriten';
const [W, H] = [240, 120]; // Vorschaubild in Bildpunkten
const $ = (id) => document.getElementById(id);

/** Immer frisch lesen: ein zweiter Tab kann inzwischen etwas gemerkt haben. */
function load() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((f) => typeof f?.q === 'string' && String(f.img).startsWith('data:image/png')) : [];
  } catch {
    return [];
  }
}
const same = (a, b) => a.t === b.t && a.q === b.q && JSON.stringify(a.shapes) === JSON.stringify(b.shapes);

/** Bänder füllen das Bild (Ausschnitt aus der Mitte), hohe Federn passen ganz hinein. */
async function thumbnail(svg) {
  const [w, h] = svg.match(/viewBox="\S+ \S+ (\S+) (\S+)"/).slice(1).map(Number);
  const k = (w > h ? Math.max : Math.min)(W / w, H / h);
  const [iw, ih] = [Math.round(w * k), Math.round(h * k)];
  const img = new Image();
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace(/ width="[^"]+mm" height="[^"]+mm"/, ` width="${iw}" height="${ih}"`));
  await img.decode();
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
  return c.toDataURL('image/png');
}

/**
 * @param {{ capture: () => { t, q, shapes, label, svg }, open: (fav) => void }} cb
 */
export function createFavorites({ capture, open }) {
  let deleted = null; // { fav, index } für „Rückgängig“

  const say = (text) => {
    $('favHint').textContent = text;
    $('favUndo').hidden = !deleted;
  };
  function save(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch {
      return false; // Speicher voll oder gesperrt
    }
  }
  function draw() {
    const list = load();
    $('favList').replaceChildren(
      ...list.map((fav) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fav';
        b.title = fav.label;
        const img = document.createElement('img');
        img.src = fav.img;
        img.alt = `Öffnen: ${fav.label}`;
        b.append(img);
        b.addEventListener('click', () => {
          deleted = null;
          open(fav);
          say('Geöffnet. Mit ← kommst du zum vorherigen Muster zurück.');
        });
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'favx';
        x.textContent = '×';
        x.setAttribute('aria-label', `Favorit löschen: ${fav.label}`);
        x.addEventListener('click', () => {
          const now = load();
          const index = now.findIndex((f) => same(f, fav));
          if (index >= 0) now.splice(index, 1);
          const ok = save(now);
          deleted = ok && index >= 0 ? { fav, index } : null;
          draw();
          say(ok ? 'Favorit gelöscht.' : 'Löschen nicht möglich.');
          if (deleted) $('favUndo').focus();
        });
        li.append(b, x);
        return li;
      }),
    );
    $('favList').hidden = !list.length;
  }

  $('favUndo').addEventListener('click', () => {
    const list = load();
    list.splice(deleted.index, 0, deleted.fav);
    const ok = save(list);
    if (ok) deleted = null;
    draw();
    say(ok ? 'Wieder da.' : 'Speichern nicht möglich.');
    $('favSave').focus();
  });
  $('favSave').addEventListener('click', async () => {
    const { svg, ...fav } = capture();
    deleted = null;
    if (load().some((f) => same(f, fav))) return say('Dieses Muster ist schon gemerkt.');
    let ok = false;
    try {
      fav.img = await thumbnail(svg);
      const list = load();
      ok = list.some((f) => same(f, fav)) || save([fav, ...list]); // Doppeltipp während des Vorschaubilds
    } catch { /* Meldung unten */ }
    draw();
    $('favList').scrollLeft = 0;
    say(ok ? 'Gemerkt, nur in diesem Browser.' : 'Merken nicht möglich. Bitte stattdessen das SVG herunterladen oder ein Lesezeichen setzen.');
  });
  window.addEventListener('storage', (e) => e.key === KEY && draw());
  draw();
}
