# CLAUDE.md – Bandmuster-Generator

Generator für geometrische Ornamentbänder (Mehndi, Art déco, Geometrisch, Antik) als **Tattoo-Vorlage**.
Ausgabe: Schwarz-Weiß-SVG mit echten Maßen in Millimetern. Bedienung am Handy und am Desktop.

Projektsprache: Deutsch (UI-Texte, Kommentare, Commit-Messages).

## Befehle

```bash
npm install
npm run dev              # Entwicklungsserver (auch im WLAN erreichbar, fürs Handy)
npm run build            # dist/index.html – EINE Datei, JS+CSS eingebettet
npm run render -- mehndi 6 100   # Beispielbänder nach out/ (SVG + PNG, wenn rsvg-convert da ist)
```

## Aufbau

```
src/engine/        reine Logik, kein DOM – läuft im Browser und in Node
  rng.js           Zufall mit Seed (mulberry32). Nie Math.random() in der Engine!
  svg.js           SVG-Helfer (Pfade, Tropfen, Blatt, Halbkreis)
  motifs.js        Grundformen (eine Kachel je Motiv) + Trennlinien
  styles.js        Stil-Vorgaben: welche Motive in welcher Rolle wie oft (Gewichte)
  compose.js       Seed + Stil + Verspieltheit -> Aufbau des Bandes (Daten)
  render.js        Aufbau + Maße -> SVG-String
src/main.js        Oberfläche, Regler, Export
scripts/render.js  Beispielbilder für visuelle Kontrolle
```

### Prinzip
- Ein Band ist ein **Stapel von Zeilen**: Motivzeilen und Trennlinien.
- Jede Motivzeile wiederholt **eine Kachel**. Kachelbreite = Bandlänge / (Dichte × m), m ist ein ganzzahliger
  Faktor pro Zeile. Dadurch geht jede Zeile immer exakt auf → **nahtlos**, wenn Länge = Armumfang.
- Motive zeichnen im lokalen Kachel-Koordinatensystem: Grundlinie unten (y = h), Spitze oben (y = 0).
  Nach unten zeigende Zeilen spiegelt der Renderer.
- `edge`-Elemente liegen genau auf der Kachelgrenze und werden zusätzlich am Bandende gezeichnet.
- `compose()` würfelt nur Struktur und Varianten. Länge, Dichte und Linienstärke wirken erst in `render()`,
  deshalb bleibt das Muster gleich, wenn man an diesen Reglern dreht. **Diese Trennung beibehalten.**
- Die Reihenfolge der `rng`-Aufrufe in `compose()` bestimmt das Ergebnis. Änderungen dort verändern alle
  bisherigen Seed-Nummern; das ist okay, aber bewusst entscheiden.

### Neues Motiv hinzufügen
1. Eintrag in `MOTIFS` (motifs.js): `label`, `aspect`, optional `fillerM`, `variant(rng, c)`, `draw(w, h, p, ctx)`.
2. In `styles.js` bei passenden Stilen gewichten.
3. `npm run render` und die PNGs in `out/` ansehen.

## Tattoo-Anforderungen (nicht verletzen)
- Nur Schwarz (`#000`), keine Grautöne, keine Verläufe, kein weißer Strich auf Schwarz.
- SVG mit `width/height` in mm und `viewBox` in mm. Ausdruck bei 100 %.
- Feinste Details nicht unter ca. 0,3 mm (Linienstärke-Untergrenze 0,2 mm im Regler, Punkte ≥ Linienstärke).
- Export enthält in `<desc>` alle Parameter (Seed, Stil, …), damit ein Muster reproduzierbar ist.

## Bedienkonzept
Bewusst **wenige Regler**: Stil, Neu würfeln (+ Zurück, Seed-Nr.), Dichte, Verspieltheit, Linienstärke,
Spiegeln, Länge in mm.

**Weitere Steuerparameter dürfen später gerne als zusätzliche Slider aufgenommen werden.** Dafür am besten
einen einklappbaren Bereich „Feineinstellungen“ anlegen, damit die Grundansicht schlicht bleibt.
Kandidaten (intern teils schon als Zufallswerte vorhanden):
- Höhe des Hauptmotivs (heute `aspect` aus Zufallsbereich in compose.js)
- Anzahl Füllzeilen (heute aus Verspieltheit abgeleitet)
- Füllanteil schwarz/Kontur (Bias statt Zufall pro Zeile)
- Anzahl Blütenblätter / Strahlen im Fächer
- Verschachtelungstiefe der Mehndi-Bögen
- Abstand/Größe der Zierpunkte
- Trennlinien-Art erzwingen (Linie / Doppellinie / Balken)
- feste Bandhöhe in mm (heute ergibt sich die Höhe aus Länge und Dichte)
- einzelne Zeilen sperren und nur den Rest neu würfeln

## Geplante Ausbaustufen
1. **Feineinstellungen** (Slider oben).
2. **Kreis-Modus**: Band auf einen Ring legen → Mandala-Ring. Kacheln polar transformieren.
3. **Keltische Knoten**: eigener Generator (Flechtband auf Raster mit Über-/Unter-Kreuzungen und Bruchstellen),
   nicht über das Kachelsystem lösbar.
4. **Konturen-Export**: Striche in geschlossene Flächen umwandeln (für Schneideplotter/Stencil-Software,
   z. B. mit paper.js oder clipper). Heute exportieren Linien als `stroke`.
5. Presets als JSON speichern/laden.

## Hinweise
- Die Vorlage-Bilder des Nutzers stammen von Stock-Seiten – nur als Inspiration, nichts 1:1 nachbauen.
- `dist/index.html` läuft auch als Claude-Artifact; dort gehen Downloads über `claude.use("downloads")`,
  sonst über einen Blob-Link (siehe main.js).
