# Stand zum Weitermachen (Körperformen, Branch `plan-koerper`)

Plan: `docs/plan-huefte-bauch.md`. Stufe 1 ist fertig (Commit 89777ee). **Stufe 2 ist größtenteils umgesetzt, noch nicht fertig geprüft.**

## Stufe 2: was schon drin ist

- **Aussparungen** (`geom.js`): `CUTOUTS` (Raute, Kreuz, Pfeilspitze, Doppelkeil, Querstrich, Haken), `cutoutShape(kind, cx, cy, hh)`,
  `cutoutHeight(d, frac)`, Grenzen `CUT_MIN` 0,8 mm (Loch) und `CUT_BRIDGE` 0,5 mm (schwarzer Steg).
- **Stränge mit Löchern** (`body.js`): Baustein `holes` / `holeSize`, nur im breitesten Strang, Löcher im selben Pfad (`fill-rule="evenodd"`).
  Im Look „Breite Stränge“ in 30 % der Würfe (`holes` wird **am Ende** des `breit`-Zweigs gewürfelt, ändert ältere Werte nicht).
  `renderBody` liefert zusätzlich `holes` (je Strang eine Liste von Polygonen).
- **Trennlinie `inlay`** „Balken mit Aussparungen“ (`motifs.js`, `drawSeparator(kind, L, h, sw, { w, x0, hole })`): nur über den
  Baukasten, nicht gewürfelt (sonst ändern sich alte Seeds). Feld `hole` in `SEP_PARTS`.
- **Punkte als Raute** aus 4 Punkten: `dots`-Motiv mit `cluster: 'diamond'` (nur Baukasten, `PARTS.dots.cluster`).
- **`bendWith(band, map, note, [x0, x1])`** aus `bend()` herausgezogen (`bend.js`); `bend()` ruft es auf.
- **Look „Band“** (`body.js`, `renderBand`): gerades Band aus `compose` + `applyKit` + `render`, Länge = Kurvenlänge,
  Kachelbreite `tile` bleibt (Wiederholungen passen sich an), mittig auf die Kurve gebogen; Enden `bandEnds`
  (spitz / tropfen / gerade), Länge `bandTip` × Bandhöhe. Paar: linke Seite mit eigenem clipPath `bandL`.
  Ohne übernommenes Muster gilt `BAND_DEFAULT`.
- **Oberfläche** (`main.js`, `index.html`): Look-Chip „Band“ kopiert beim ersten Wählen das Muster aus dem Reiter Band
  (`bandSnapshot`), Knopf `kTake` „Muster aus Reiter „Band“ übernehmen“. Hash `kband` (JSON, läuft durch `cleanBand` in kit.js,
  darin `cleanKit`). `bodyPartsFor(count, look)` zeigt im Look „Band“ nur `bandEnds`/`bandTip`, sonst diese beiden nicht.
- **Prüfung** (`scripts/check.js`): neuer Block am Ende: alle Aussparungsformen × Vorlagen × Seeds 1–3 (Loch im Strang,
  Stege ≥ 0,45 mm), Look „Band“ mit `inlay`-Zeile an jeder Vorlage und allen Enden.

## Offen / als Nächstes

1. `npm run check` schlägt beim Commit noch fehl (AssertionError, Meldung nicht mehr ausgelesen; Lauf dauert ca. 100 s).
   Zuerst `node scripts/check.js 2>&1 | grep -B2 -A8 AssertionError` ansehen. Vermutung: In engen
   Biegungen werden die Stege zwischen Löchern auf der Innenseite gestaucht (Faktor 1 − k·y). Falls das zuschlägt:
   Lochabstand in `holesFor` (body.js) durch `max(0.25, 1 − k·y)` teilen.
2. Regressionstest wie in CLAUDE.md: `npm run render` (ohne Optionen und `all`, dazu feder, lilie, koerper) gegen Stand
   89777ee vergleichen. Erwartung: Band, Feder, Lilie gleich; Körper „breit“ kann sich durch `holes` ändern (gewollt).
   `drawSeparator` und `dots` zeichnen ohne neue Felder wie vorher.
3. Oberfläche prüfen (`npm run dev`, Handy): Look „Band“, Knopf Übernehmen, Link mit `kband` neu laden, Zurück, Favorit.
   Beim Ziehen der Anfasser wird das Band jedes Mal ganz neu gerendert (40–200 ms) **und** für die Überschlag-Prüfung
   noch einmal. Wenn das ruckelt: Plan 2.3 (während des Zugs nur neu biegen) umsetzen.
4. `scripts/render.js`: Stil `koerper` deckt den Look „Band“ über die Looks ab. Kontrollieren, ob die Bilder gut aussehen.
5. Doku: CLAUDE.md (Abschnitt Körperformen: Aussparungen, Look „Band“, `kband`, `inlay`), README, Stand-Notiz im Plan.
6. Dann Stufe 3 (Tribal), Stufe 4 (Achse + „Mitte dazu“), Haut-Vorschau mit den zwei Unsplash-Fotos (siehe Plan).

## Hinweise

- Nicht auf `main` pushen ohne Rückfrage (veröffentlicht die App).
- Schnelle Sichtprüfung: Testskripte aus der Sitzung lagen im Scratchpad (nicht im Repo). Muster:
  `renderBody({ seed, look: 'band', parts, spine: SPINE_PRESETS.huefte.pts, gap, band })` → SVG schreiben → `rsvg-convert`.
