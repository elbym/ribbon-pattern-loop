# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Bandmuster-Generator

Generator für geometrische Ornamentbänder (Mehndi, Keltisch, Art déco, Geometrisch, Antik) als **Tattoo-Vorlage**.
Ausgabe: Schwarz-Weiß-SVG mit echten Maßen in Millimetern. Bedienung am Handy und am Desktop.

Projektsprache: Deutsch (UI-Texte, Kommentare, Commit-Messages).

## Befehle

```bash
npm install
npm run dev              # Entwicklungsserver (auch im WLAN erreichbar, fürs Handy)
npm run build            # dist/index.html – EINE Datei, JS+CSS eingebettet
npm run render -- mehndi 6 100   # Beispielbänder nach out/ (SVG + PNG, wenn rsvg-convert da ist)
                         # Argumente: [stil] [anzahl] [startSeed] [optionen] [länge] [dichte]; je Seed 3 Varianten
npm run render -- feder 4 1      # Einzelfedern
npm run render -- lilie 4 1      # Lilien (alle Looks)
npm run render -- koerper 5 1    # Körperformen (alle Looks, Kurven-Vorlage wechselt je Nummer)
npm run render -- endstueck 2 1  # Endstücke (jede Art an jedem Strang-Look)
```

`npm run check` prüft Baukasten = Würfel, Punktabstände, Netz, Kegelform, Leitkurve und Abstände der Körperformen. Sonst gibt es **keine Tests und kein Linting**. Da die Engine deterministisch ist, dient `render` als Regressionstest
(läuft auch ohne `npm install`): vor der Änderung rendern, `out/` wegkopieren, danach erneut rendern und mit
`diff -r` vergleichen. Einmal ohne Optionen und einmal mit `all` prüfen. Das Skript nutzt ohne Angabe Länge 200, Dichte 8
und nie eigene Formen; Form-Editor und die Oberfläche mit `npm run dev` prüfen.

## Aufbau

```
src/engine/        reine Logik, kein DOM – läuft im Browser und in Node
  rng.js           Zufall mit Seed (mulberry32). Nie Math.random() in der Engine!
  svg.js           SVG-Helfer (Pfade, Tropfen, Blatt, Halbkreis)
  geom.js          Konturen als Punktlisten, Abtasten, Abstände, Dotwork-Streuung (stipple)
  motifs.js        Grundformen (eine Kachel je Motiv) + Trennlinien
  knot.js          Keltische Knoten (Flechtband auf diagonalem Raster), als Motiv `knot` eingebunden
  lace.js          Spitzenband: Motive `mandala` (Halb-Mandala) und `swag` (Punktgirlande)
  garter.js        Strumpfband: Motive `heart`, `scroll`, `rosette`
  bend.js          Kegelform: biegt das fertige SVG zum Bogen (ohne DOM); `bendWith` biegt mit beliebiger Abbildung
  limb.js          Vorschau auf der Haut: Band -> Zylinder im Foto (nur Geometrie)
  pages.js         A4-Druckseiten mit Passkreuzen
  feather.js       Pfauenfeder: Motiv `peacock` fürs Band und Einzelfeder (`renderFeather`)
  kit.js           Baukasten-Daten: PARTS (Regler je Motiv), cleanKit (Prüfung), Vorschaubilder
  plume.js         Einzelfeder in den Looks fließend, Ornament, Locken (`drawPlume`)
  lily.js          Lilie als Einzelmotiv (`renderLily`): 3D-Blüte, Knospen, Blätter, verdeckte Linien
  spine.js         Leitkurve (1–2 Bézierstücke) mit Bogenlänge, Abbildung (s, y) → Kurve, Vorlagen `SPINE_PRESETS`
  body.js          Körperformen (`renderBody`): Stränge entlang der Leitkurve, Verzierungen, Paar, „Mitte dazu“
  tip.js           Endstück einer Körperlinie (`drawTip`): Blüte, Lotus, Knospe, Flamme, Locke, Punktrosette, Gabel, Anhänger, Ranke, Krone
  gem.js           facettierte Steine (`gem`): Rahmen als Schlüsselloch-Polygon + vier Facetten; Raute, Kristall
  axis.js          Look „Achse“: Gruppen von Elementen auf der Mittelachse (`drawAxis`, `axisVariant`)
  elements.js      Elemente der Achse als reine Geometrie (`element`): Tropfen … Herz; auch von jewel.js genutzt
  jewel.js         Schmuck-Motive fürs Band (nur Baukasten): `gems`, `crystals`, `bowls`, `antler`, `curlheart`; Krone, Kristall-Anhänger
  styles.js        Stil-Vorgaben: welche Motive in welcher Rolle wie oft (Gewichte)
  compose.js       Seed + Stil + Verspieltheit -> Aufbau des Bandes (Daten)
  render.js        Aufbau + Maße + Ornament-Optionen -> SVG-String; OPTIONS-Liste
  shapes.js        bearbeitbare Grundformen (FORMS) für den Form-Editor
  index.js         öffentliche Schnittstelle; generate() = compose() + render()
index.html         Markup der Oberfläche (IDs werden in main.js angesprochen)
src/main.js        Oberfläche, Regler, Export
src/kit.js         Baukasten-Oberfläche (Zeilenliste, Motivauswahl, Regler aus PARTS)
src/skin.js        Vorschau auf der Haut (Canvas, Fotos, Anfasser)
src/photos/        zugeschnittene Pexels-Fotos aus einem Shooting (Quellen im README und im „Über“-Dialog)
src/favorites.js   Favoriten mit Vorschaubild (localStorage `bandmuster.favoriten`)
src/editor.js      Form-Editor: ziehbare Anfasser (Pointer Events), viewBox 0…100
src/spine-edit.js  Anfasser der Leitkurve direkt in der Vorschau (Reiter „Körper“)
src/axis-edit.js   Anfasser auf der Mittelachse: Lücken zwischen Gruppen, Lage der Mitte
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
- Ungespiegelte Bänder hängen: Abschluss oben, Hauptmotiv unten mit der Spitze nach unten (`flipRows` in compose.js).
- Die Reihenfolge der `rng`-Aufrufe in `compose()` bestimmt das Ergebnis. Änderungen dort verändern alle
  bisherigen Seed-Nummern; das ist okay, aber bewusst entscheiden.

### Zustand der Oberfläche (`main.js`)
- Jede Änderung geht über `state` → `update()`: rendert das ganze Band neu und schreibt den URL-Hash.
- Der Hash enthält alle Regler, aber **nicht** die eigenen Formen (`state.shapes`, nur `localStorage`).
  Ein geteilter Link zeigt deshalb die Standardformen bzw. die eigenen Formen des Empfängers.
- Favoriten speichern dieselben Parameter wie der Link (`bandParams` / `featherParams`) plus eigene Formen.
- Neuer Regler: `DEFAULTS`, `bind()`, `syncInputs()`, `bandParams()`/`readHash()` und `update()` ergänzen, dazu das Markup in `index.html`.

### Ornament-Optionen (Schalter „Ornament“ in der Oberfläche)
Pro Muster frei an/aus. Reihenfolge = Bitmaske im URL-Hash (`o=`), definiert in `OPTIONS` (render.js).

| Option | Wirkung | Wo |
|---|---|---|
| Strichstärken (`weight`) | Hauptzeilen 1,5 × Linie, Innendetails dünn (`ctx.thin()`) | render.js, Motive |
| Begleitlinien (`echo`) | Hauptform um `ctx.echoGap` eingerückt, außen Linie oder Punktreihe (`echoDraw`) | Motive in `ECHO_MOTIFS` |
| Dotwork (`dotwork`) | Motive liefern `regions`, render.js setzt feine, gleich große Punkte (`stipple`): Verlauf nur über den Abstand, nie unter 0,3 mm | geom.js |
| Organisch (`organic`) | Paisley, Lotus, Ranke, Blätter kommen in die Motiv-Pools (`styles.js` → `organic`) | compose.js |
| Rhythmus (`rhythm`) | Hauptzeile wechselt zwischen `p` und `fx.alt` (Paisley: gespiegelt) | render.js |
| Mittelstück (`center`) | Fächer bzw. Lotus ersetzt 2–3 Mittelkacheln, darunter ein Anhänger | render.js |
| Zwickel (`gussets`) | Zierelement in der Lücke zwischen Hauptmotiven (`GUSSET_BOX`, `drawGusset`) | motifs.js |
| Versatz (`offset`) | jede zweite Motivzeile um eine halbe Kachel verschoben | render.js |

- Alle Zufallswerte für Optionen kommen aus einem **eigenen Strom** (`fx` in compose.js) und werden immer
  gewürfelt. Schalter ändern daher nicht das übrige Muster. Ausnahme: „Organisch“ ändert die Motivauswahl.
- Begleitlinien/Dotwork werden unter ca. 6–7 mm Kachelgröße automatisch weggelassen (zu fein fürs Tattoo).
- Rhythmus bei ungerader Dichte: an der Naht stehen zwei gleiche Varianten nebeneinander. Bei Armbändern
  gerade Dichte empfehlen.
- Mittelstück und Anhänger vergrößern die Bandhöhe (viewBox wird über minY/maxY berechnet).
- Neue Option: in `OPTIONS` nur **hinten anhängen** (sonst ändern sich alte Links). Außerdem anpassen: `ALL` in
  `scripts/render.js` und die feste 8-Bit-Maske bei `optsRandom` in `main.js`.

### Form-Editor („Formen anpassen“)
- Bearbeitbar: Mehndi-Bogen (`ARCH_PRESETS` + tipH/baseW), Paisley (`PAISLEY_DEFAULT`, Bauch fest),
  Tropfen (`DROP_DEFAULT`), Blatt (`LEAF_DEFAULT`, wirkt auf Blätter, Ranke, Lotus und Fächerblätter).
- Eigene Formen liegen in `state.shapes`, werden in `localStorage` (`bandmuster.formen`) gemerkt und als
  `render(..., { shapes })` → `ctx.shapes` an die Motive gegeben. Sie gelten für jedes Muster, unabhängig vom Seed.
- Ohne eigene Form rendern alle Motive exakt wie vorher (Standardwerte = alte Konstanten).
- Beim Ziehen wird das Band per `requestAnimationFrame` neu gerendert → Wirkung sofort sichtbar.
- Neue bearbeitbare Form: Kontrollpunkte als Parameter in der Engine herausziehen, Eintrag in `FORMS`
  (shapes.js) und eine `SPECS`-Beschreibung (draw/apply) in editor.js.
- Export: eigene Formen stehen als JSON in `<desc>` (formen=…).

### Keltische Knoten (`knot.js`, Stil „Keltisch“)
- Diagonales Raster: Knotenpunkte (a, b) mit a + b gerade, b = 0 … 2n. Rand = Abprall, innen Kreuzung oder
  Bruchstelle ('h' waagerechte / 'v' senkrechte Wand). Kachel = Periode von P Spalten (P gerade) → nahtlos.
- Über/Unter: an Kreuzung (a, b) liegt der „/“-Strang oben, wenn a gerade ist. Ergibt immer sauberes
  Wechselspiel, auch mit Bruchstellen und über Kachelgrenzen hinweg. Nicht ändern ohne Grund.
- Bruchstellen werden links/rechts und oben/unten gespiegelt gewürfelt (klassische Symmetrie).
  Alle Kreuzungen gebrochen (= lose Ringe) wird verworfen.
- Seitenverhältnis kommt aus dem Raster: `aspectFor(p) = 2n / P` (compose.js ruft das auf).
- Darstellung: `ribbon` (Band mit zwei Konturen), `ribbon2` (mit dünner Mittellinie), `line` (Einzelstrang).
  Zu kleine Bänder fallen automatisch auf `line` zurück (Innenraum < 0,8 mm würde zulaufen).
- Unten liegende Stränge werden an der Kreuzung um Bandbreite + Lücke unterbrochen (keine weißen Flächen nötig).
- Spalte a = 0 wird als `edge` gezeichnet (auch am Bandende vorhanden).
- Rhythmus: Wechselvariante behält n und P, nur die Bruchstellen ändern sich.
- `variant(rng, c, role)` bekommt die Rolle: Füllzeilen sind einreihig (n = 1, Kordel).

### Baukasten (`engine/kit.js`, `src/kit.js`)
- Das gewürfelte Muster ist nur der Startpunkt. Die erste Änderung kopiert es nach `state.kit` (`kitFrom`); ab dann
  bestimmt das Kit den Aufbau (`applyKit`). `kit = null` heißt: Muster kommt allein aus der Nummer.
- `kit.rows` ist die Grundfolge **vor** dem Spiegeln (`design.base`); `mirrorRows` spiegelt an der letzten Zeile.
- `PARTS` beschreibt jeden Wert aus `variant()` (bool / pick / num / seed). Daraus entstehen Regler und Prüfung.
  Grenzen müssen alle Werte umfassen, die `variant()` würfeln kann.
- **Sicherheit:** Kit und Feder-Bausteine kommen aus dem URL-Hash (`b`, `fb`) und landen per `innerHTML` in der Seite.
  Immer durch `cleanKit` / `cleanParts` schicken, nie direkt übernehmen.
- Schieberegler dürfen die Liste beim Ziehen nicht neu aufbauen (`done = false`). Ein Zug = ein Schritt für „Zurück“.

### Ausschnitt der Haut-Vorschau (skin.js, „Ausschnitt vergrößern“)
- CSS-Transform auf `.skinbox` (Foto + Anfasser), Zustand `zoom` { s, x, y }, Stufe 1…5. Zwei Finger zoomen und
  verschieben, Strg + Mausrad bzw. Trackpad-Geste zoomt an der Maus, „+“ holt die Bandmitte in die Bildmitte, „1:1“ setzt zurück.
- Ein Finger verschiebt weiter das Band; kommt ein zweiter dazu, bricht das Ziehen ab (`zoom.pinching`).
- Ziehen rechnet über `getBoundingClientRect` und stimmt deshalb auch gezoomt. Anfasser behalten ihre Größe (`--z`).
- Zurückgesetzt wird beim Wechsel des Fotos und bei Größenänderung des Fensters.

### Spitzenband (`lace.js`, Stil „Spitze“)
- Aufbau fest (`layout: 'lace'` in styles.js → `lace()` in compose.js): Linie, Halb-Mandalas daran, darunter
  Punktgirlanden. Gespiegelt liegt die Linie in der Mitte. Stil steht absichtlich **nach** `mixed` in `STYLES`,
  damit „Gemischt“ seine Seeds behält.
- Mandala: Blattkränze als Wellenlinien r(θ); äußere Kränze werden nur gezeichnet, wo sie über die Hüllkurve
  der inneren hinausragen (`visibleRuns`). Der Anhänger zwischen zwei Blüten ist `edge` und ragt in die Girlandenzeile.
- Girlande und Mandala haben beide m = 1, damit jede Girlande unter einer Blüte sitzt („Versatz“ bricht das bewusst).
- Mittelstück: Girlandenkacheln, die hineinragen, entfallen (Lage steht vor der Zeilenschleife fest) (render.js, `under`).

### Strumpfband (`garter.js`, Stil „Strumpfband“)
- Aufbau fest (`garter()` in compose.js): Borte (Rolle `trim`, zählt beim Versatz nicht mit), Linie, Hauptmotiv, Girlande.
  Die Girlande hängt an den Spitzen: `shift = 0.5`, `inset = 0`; bei `span = 2` (gekreuzt) `shift = 0`.
- Felder, die nur in `PARTS` stehen (`net`, `inset`, `space`, `pendant`, `span`), **nicht** in `variant()` würfeln, sonst ändern
  sich alte Seeds. `set()` schreibt sie auch in `fx.alt`, sonst fehlen sie bei „Rhythmus“.
- Zeilenwerte `overlap` (rückt zur eigenen Grundlinie in die Nachbarzeile) und `width` (schmaler in der Kachel): zusammen
  mit `shift = 0.5` ergeben zwei Zeilen „groß und klein im Wechsel“.
- Girlandenpunkte: sichtbarer Abstand mindestens `DOT_GAP`. Gefüllte Formen erben die Kontur und werden um sw/2 größer.
- Vorlagen-Knöpfe: `GARTER_PRESETS` (styles.js) sind Musternummern. Nach Änderungen am Würfel in `garter()` neue aussuchen.
- Trennlinie `open`: am Mittelstück unterbrochen.
- `bend.js` wirft bei unbekannten SVG-Elementen oder Pfadbefehlen. Neue Motive deckt `npm run check` mit ab.

### Vorschau auf der Haut (`limb.js`, `src/skin.js`)
- Rendert ein eigenes, **gerades** Band für den Umfang der Stelle (`bandFor`), die Dichte wird mitskaliert: Motive behalten ihre
  Größe in mm, auch wenn die Schablone eine andere Länge hat. Kegelform gilt nur für die Schablone.
- Vier Punkte `[a1, a2, b1, b2]`: a = Oberkante des Bandes, b = weiter vom Körper weg. Maßstab: sichtbare Breite = Umfang / π.
- Das Band wird einmal gerastert und in 180 Längsstreifen gezeichnet. Ziehen und Drehen rastert nicht neu.
- Glanz: `glossMap` berechnet aus dem Foto, wo die Haut glänzt; dort wird das Band vor dem Multiplizieren abgeschwächt.
- Gemerkt werden nur Punkte (relativ 0…1) und Regler je Foto in `localStorage` (`bandmuster.haut`): mitgelieferte unter dem
  Schlüssel aus `PLACES`, eigene unter einem Fingerabdruck aus 16 × 16 Pixeln (`foto:…`, höchstens 20). Gespeichert wird nur nach
  einer Änderung (`remember()`), „Punkte und Regler zurücksetzen“ löscht den Eintrag. Geänderte Vorgaben in `PLACES` sieht nur,
  wer für diese Stelle nichts gemerkt hat.
- Reiter „Körper“ (`show('body')`): Körperform **flach** aufs Foto (`drawFormView`). Zwei Punkte = bekannte Strecke (`span`
  mm, z. B. Taille) → Maßstab und Drehung; Mittelachse der Form in ihrer Mitte plus Versatz `off` (mm, Ziehen am Foto),
  `angle` dreht die Form zusätzlich. Die Form ist `current.svg` (gerastert als `formTile`), `skin.redraw()` nach jeder
  Änderung. Ansichten und Fotos je Art getrennt (`all.band` / `all.body`, gemerkt unter `koerper:…`). Feste Fotos in
  `BODY_PLACES` (`bauch`, `huefte`, Unsplash): Eintrag mit `src`, `label`, `points` [links, rechts], `span`.
- Eigene Fotos nie speichern oder in den Link schreiben. Neue Stelle: Bild nach `src/photos/`, Eintrag in `PLACES`.
  Nur Ausschnitte ohne Gesicht und Logo, Quelle ins README und in den „Über“-Dialog (index.html).

### Pfauenfeder (`feather.js`)
- `drawFeather()` zeichnet die Band-Kachel und den Look „Klassisch“ der Einzelfeder.
- Die anderen Looks (`LOOKS`) zeichnet `drawPlume()` in plume.js. Ein Look ist vor allem ein Satz Startwerte (`plumeVariant`),
  die Regler stehen in `PLUME_PARTS` (kit.js). Eigene Geometrie hat nur „Locken“ (Strähnen mit Ober- und Unterkante).
- „Neu würfeln“ würfelt **alle** Bausteine: `lookVariant` = Look-Variante + `lookExtras` (eigener Zufallsstrom; Werte, die
  ein Look früher fest vorgab, bleiben meist beim typischen Wert, damit der Look erkennbar bleibt). Dazu kommen die
  Form-Regler Schwung, Breite, Dichte, Auge aus `featherSliders(look, seed)`; Länge und Linienstärke bleiben.
- In plume.js steht alles Gezeichnete im Punktraster `ink`. Neue Elemente erst mit `ink.free()` prüfen, dann eintragen.
- Mindestabstand: Äste wachsen schrittweise und enden, bevor sie einem anderen Ast näher als `gap` kommen
  (`spacingGrid`, nie unter Linie + 0,3 mm). Deshalb bestimmt die **Reihenfolge** der Äste, welche lang werden.
- Aussparung im schwarzen Kern: ein Pfad mit `fill-rule="evenodd"`, keine weiße Fläche.
- Reiter „Einzelfeder“ (main.js): eigener Zustand `feather` mit eigener Nummer und eigenem Zurück-Verlauf
  (`active()`, `histories`). `current.design` gibt es dort nicht. Im Hash: `t=feder` und Werte mit Präfix `f`.
  Ohne `flook` gilt „Klassisch“ (alte Links).
- Neuer Feder-Regler: Eintrag in `FEATHER_PARAMS` und `<input id="f…">` + `<output id="f…Out">` in `index.html`;
  Grenzen, Anbindung und Hash kommen aus `FEATHER_PARAMS`.

### Lilie (`lily.js`, Reiter „Lilie“)
- Blüte = kleines 3D-Modell: sechs Blütenblätter (Mittellinie + Breite, Innenseite leicht gewölbt) um die Achse.
  Blickwinkel `turn` kippt die Achse zum Betrachter (0 = seitlich, 100 = von vorn), senkrecht projiziert.
- Verdeckte Linien: jedes Teil hat `z` und eine Umrissfläche `occ`; Linien werden dort abgeschnitten, wo ein Teil mit
  größerem z davor liegt (Enden per Halbierung genau an den Rand). Reihenfolge: Blüten > Knospen > Stiele > Blätter > Beiwerk.
- Schwarze Flächen (Blätter „schwarz“/„halb schwarz“) nur, wenn nichts davor liegt, sonst Umriss. Stiele zählen dabei
  nicht (schwarz auf schwarz). Knospen und Blätter probieren mehrere Lagen und nehmen die mit der wenigsten Überdeckung.
- Sprenkel, Punktschattierung, Punktspur: Punktraster `ink` hält 0,3 mm Abstand zu allem Gezeichneten (`npm run check` prüft Punkte).
- Wie die Feder: eigener Zustand `lily`, eigene Nummer und eigener Zurück-Verlauf. Hash-Präfix `li` (`liseed`, `lilook`,
  `lib` = Bausteine, immer durch `cleanLily`). Looks = Startwerte (`lilyVariant`), Regler aus `LILY_PARAMS`,
  Bausteine aus `LILY_PARTS` (kit.js), gewürfelte Regler aus `lilySliders(look, seed)`.
- Neue Bausteine bekommen in `lilyVariant` einen festen Standardwert (ohne `rng`), der wie vorher zeichnet, und werden nur im
  jeweiligen Look gewürfelt; so bleiben alte Nummern und Links gleich. Beispiel: Look „Dotwork“ (`petalTip`, `ruffle`, `fold`,
  `shadeFrom`, `anther`, `droop`, `taper`, `leafS`, `slimBuds`, `trail: 'spray'`). Die Streupunkte haben einen eigenen Zufallsstrom.

### Körperformen (`spine.js`, `body.js`, `src/spine-edit.js`, Reiter „Körper“)
- Plan und weitere Stufen: `docs/plan-huefte-bauch.md`. Umgesetzt sind Stufe 1 (Look-Gruppe „Schwung“), Stufe 2
  (Aussparungen, Look „Band“), Stufe 3 (Look „Tribal“) und Stufe 4 (Look „Achse“, „Mitte dazu“).
- Leitkurve: Punkte in mm, x ab der Mittelachse (rechte Körperseite), y nach unten. 4 Punkte = ein Stück, 7 = zwei Stücke;
  am Übergang hält `smoothSpine` C2, J, C3 auf einer Geraden. `cleanSpine` prüft Punkte aus dem Hash (Rahmen `FRAME`).
- Gezeichnet wird gerade in (s, y) und mit `spine.map` auf die Kurve gelegt. Überschlag (1 − k·y ≤ 0) meldet `fold`; die
  Anfasser werden dann rot und der letzte gültige Stand bleibt.
- Alles ist gefüllte Fläche (`taperStroke` in geom.js für Verzierungen, `outline` in body.js für Stränge), kein `stroke`.
- Abstände: Stränge mit zu enger Lücke laufen ineinander (Lücke geschlossen, auf der Innenseite von Biegungen mit Faktor
  1/(1 − k·y)); Stränge, die sich sonst zu nahe kommen, entfallen. Verzierungen nur, wo das Punktraster (`dotGrid`, Ränder
  alle 0,2 mm, +0,1 mm Aufschlag) 0,3 mm frei meldet. Stränge näher als 0,15 mm an der Achse werden an sie gezogen (laufen
  mit dem Spiegelbild zusammen). `npm run check` misst alles nach.
- Paar = eine Geometrie, links als `scale(-1,1)` wiederholt. `halves` enthält beide Seiten einzeln mit Mittelachse als
  Passlinie; der Druck nimmt sie, wenn das Paar breiter als eine Seite ist.
- Looks sind Startwerte (`bodyVariant`), Bausteine in `BODY_PARTS` (kit.js, je Strang `w/y/a/b` + Nummer), durch `cleanBody`.
  `bodyPartsFor(count)` zeigt nur die Regler der vorhandenen Stränge.
- Zustand `body` in main.js, Hash: `kseed`, `klook`, `ksp` (Punkte auf 0,5 mm), `kpr` (Vorlage), `kg` (Abstand zur Mitte),
  `kh` (Hüftknochen), `k1` (nur eine Seite), `kb` (Bausteine), `kt` (Endstück), `kf` (Fächer). Achtung: `k` allein ist die Kegelform des Bandes.
- Aussparungen (`CUTOUTS`, `cutoutShape`, `cutoutHeight` in geom.js): Löcher im selben Pfad (`fill-rule="evenodd"`), Loch
  ≥ `CUT_MIN` 0,8 mm, schwarzer Steg ≥ `CUT_BRIDGE` 0,5 mm. In body.js (`holesFor`) nur im breitesten Strang; Abstände werden
  auf der gebogenen Form gemessen (Punktraster), weil die Innenseite von Biegungen gestaucht wird. `holes` wird im Look
  „Breite Stränge“ **am Ende** gewürfelt, damit ältere Werte gleich bleiben.
- Look „Band“ (`renderBand`): gerades Band aus `compose` + `applyKit` + `render`, Länge = Kurvenlänge, Kachelbreite `tile`
  bleibt, mittig auf die Kurve gebogen mit `bendWith(band, map, …)` aus bend.js (die Kegelform nutzt dieselbe Funktion).
  Muster kommt aus dem Reiter Band (`bandSnapshot` in main.js, beim ersten Wählen des Looks oder per Knopf `kTake`), im Hash
  als `kband` (JSON, immer durch `cleanBand` in kit.js, darin `cleanKit`). Ohne übernommenes Muster gilt `BAND_DEFAULT`.
  Enden `bandEnds` (spitz / tropfen / gerade), Länge `bandTip` × Bandhöhe; `bodyPartsFor(count, look)` zeigt nur diese.
  Spitze: äußere Linien ab dem Rand der Zeichnung, dazwischen laufen die Trennlinien hinein (`render()` liefert ihre Lage
  als `lines`); innere enden, bevor sie der Nachbarlinie näher als Linie + 0,3 mm kommen.
- Mittelachse (Paar): Ragt die rechte Hälfte über x = 0, wird der Ausschnitt `band` durch das an der Achse beschnittene
  Polygon ersetzt (`clipRight`), ebenso die Enden. Ein Ende näher als `AXIS_SNAP` (2 mm) an der Achse bekommt keine Spitze,
  sondern wird um ganze Kacheln verlängert (`lastExt`), bis beide Kanten die Achse erreichen → Gehrung mit dem Spiegelbild.
- Beim Ziehen (`quick: true`) wird das zuletzt gerenderte gerade Band nur gestreckt und neu gebogen; beim Loslassen
  rendert `update()` es für die neue Länge neu, damit die Kacheln aufgehen.
- Nur über den Baukasten, nicht gewürfelt (sonst ändern sich alte Seeds): Trennlinie `inlay` „Balken mit Aussparungen“
  (Feld `hole` in `SEP_PARTS`) und `dots` mit `cluster: 'diamond'` (Punktraute).
- Look „Tribal“ (`drawTribal`): Mittellinie = Strang 1 (`w1`, `peak`, `taper`, Enden), daraus wachsen Dornen (`thorn…`) als
  Sicheln (Krümmung höchstens bis fast parallel, sonst liefen sie zurück in die Mittellinie) oder als Schlaufen (`loops`:
  Bogen um 2 · Winkel, landet wieder auf der Mittellinie). Dornen und Mittellinie zählen als Stränge (dürfen sich berühren).
  Die Wurzel muss ganz in der Mittellinie liegen (Breite begrenzt), sonst ragt ihre gerade Kante als Ecke heraus. Dornen
  werden gekürzt, bis sie 0,3 mm frei sind; die dicksten Stellen zuerst. Schlaufen nur, wenn die Hautinsel einen Kreis von
  0,8 mm fasst (`fitsCircle`), sonst normaler Dorn. Die Tribal-Felder stehen in `bodyVariant` mit festen Werten (ohne rng)
  und werden nur im Look gewürfelt. `npm run check` prüft Hautinseln über ein Raster (`islands`, Reste ≤ 4 Zellen zählen
  nicht) und wertet zwei Stränge, deren engste Stelle in einer dritten schwarzen Fläche liegt, als verbunden.
- Look „Achse“ (axis.js): keine Leitkurve, symmetrisch um x = 0, Gruppen untereinander. Bausteine eigene: `AXIS_PARTS`
  (kit.js, je Gruppe `e n s r f u d t k o a g` + Nummer), `cleanBody(raw, look)` prüft sie für `achse`, `bodyPartsFor`
  zeigt nur vorhandene Gruppen. Elemente einer Gruppe stehen im Abstand `d` übereinander (senkrechter Abstand = kleinster
  Abstand); Spitzen sind schmale Tropfen über/unter der Gruppe; Ausläufer (rechts gezeichnet, links gespiegelt) nur, wo
  das Punktraster 0,3 mm frei meldet. Ergebnis `axis.groups` (y0/y1 je Gruppe) für die Anfasser.
- Element „Tribal“ der Achse (`tribalElement`): `drawTribal` aus body.js auf einer senkrechten, geraden Leitkurve, nur
  eine Seite (`thornSym: 'einseitig'`), die andere gespiegelt (sonst kürzt die Abstandsprüfung beide Seiten verschieden).
  Felder `tn tl tw ta tc tv tp td` + Nummer; `s` = Länge, `r` = Breite der Mittellinie (× Länge / 12). Tribal-Teile stehen
  vorn in `polys` und zählen als Stränge (`strands`). Gewürfelt wird Tribal **am Ende** von `axisVariant` (eigene Schleife,
  `ROLLED` = feste Liste der übrigen Elemente), damit die übrigen Werte gleich bleiben. axis.js ↔ body.js importieren sich
  gegenseitig (geht, weil `drawTribal` erst beim Zeichnen gebraucht wird). `axisPartsFor(parts)` zeigt Tribal-Regler nur bei
  Tribal-Gruppen; `axisSet` (main.js) setzt beim Umschalten auf Tribal passende Startwerte.
- „Mitte dazu“ (jeder Paar-Look, nicht bei „nur eine Seite“): `renderBody({ …, mid: { seed, parts, y } })` → `addMid`.
  Das Paar liefert seine rechte Fläche als `area` (Band: beschnittener Ausschnitt und Enden); Achsen-Elemente, die ihr
  näher als 0,3 mm kommen, entfallen. y = Versatz zur Mitte der Zeichnung. Druckhälften bekommen je die an der Achse
  geschnittene Hälfte. Hash: `kmid`, `kmseed`, `kmy`, `kmb` (durch `cleanAxis`).
- Endstück (tip.js, Strang-Looks und Tribal, nicht „Band“/„Achse“): eigener Zustand `body.tip`, hängt **nicht** an der
  Nummer (bleibt beim Neu-Würfeln und Look-Wechsel, alte Seeds unverändert), Hash `kt` (durch `cleanTip`, Regler `TIP_PARTS`
  in kit.js). Sitzt an Strang 1 (bzw. der Mittellinie) am Anfang oder Ende; dort läuft der Strang nicht auf 0 aus, sondern
  bleibt als Stiel `stemWidth` breit, die Enden-Art dieser Seite wird `gerade`. `drawTip` zeichnet in (u, v) ab dem
  Strangende, `placeTip` (body.js) legt es starr an (Tangente am Ende, nicht gebogen). `core` berührt den Strang und zählt
  als Strang (muss 0,3 mm frei von allen anderen Strängen sein, sonst kleiner probiert; zu Strang 1 nur am Übergang), `free`
  (Blätter, Punkte) wird wie Verzierungen geprüft; spiegelbildliche Teile entfallen nur gemeinsam. Endstück steht vor den
  übrigen Verzierungen (die weichen ihm aus), beim Tribal vor den Dornen. Lücken innerhalb des Endstücks ≥ 0,45 mm.
  `npm run check` prüft jede Art an jedem Strang-Look samt Hautinseln ums Endstück; `npm run render -- endstueck 2 1`.
  „Gabel“: Zinken wurzeln in der Stange (core, berühren sich dort); Zinken einer Seite, die sich außerhalb der Stange
  näher als 0,45 mm kämen, entfallen paarweise (`tooClose`). „Anhänger“: kurze Spitze (core), dahinter eine Kette aus
  Punkten, Tropfen, Raute und Kristall (free, Steine aus gem.js). „Ranke“: Wellenlinie mit wechselnden Blättern, endet in
  einer Locke (Seite über `side`). „Krone“: Spitze (core), facettierte Raute, Tropfenpaare, Punkt, Tropfen, Strahl.
- Blattfächer am Treffpunkt (`placeFan` in body.js, Paar-Looks außer „Band“/„Achse“): eigener Zustand `body.fan`
  (`FAN_PARTS`, `cleanFan` in kit.js, Hash `kf`, n = 0 = aus), hängt nicht an der Nummer. Sitzt auf der Achse auf Höhe des
  Kurvenendes, das ihr näher liegt, öffnet sich in Laufrichtung der Kurve (fast waagerecht: nach unten). Nur die rechte
  Hälfte wird gezeichnet (an der Achse beschnitten). Innenradius wächst, bis alle Blätter breit genug sind und das mittlere
  0,3 mm frei ist; andere Blätter, die etwas berühren, entfallen. Steht nach dem Zurechtrücken an der Achse in `f.polys`.
- Steine (gem.js): Rahmen ≥ 0,6 mm, Haut zum Stein 0,8 mm (Hautinsel läuft nicht zu), Facetten-Fugen 0,6 mm. Der Rahmen ist
  **ein** Polygon mit Schlitz der Breite 0 (äußerer Umriss, dann innerer rückwärts), damit er ohne Löcher/`evenodd` durch
  Achse, Endstück und Prüfung geht. Zu klein: erst ohne Facetten, dann gefüllt. Achsen-Elemente `edelstein`, `kristall`,
  `kette` (Strich + Punkt), `schale` (Bogen mit Punkten an den Enden) und `herz` (ein Strich: zwei Schlaufen, die sich
  unten treffen und oben nach innen einrollen) stehen in `AXIS_ELEMENTS`, aber **nicht** in `ROLLED` (alte Nummern bleiben); `npm run check`
  prüft sie eigens.
- Anfasser liegen als Gruppe `.spine` im Vorschau-SVG (nicht im Export), Größe in Bildschirm-Pixeln; der Ausschnitt der
  Vorschau wird so erweitert, dass jeder Anfasser greifbar ist (wächst während eines Zugs nur). Die Anfasser der Achse
  (`.axisedit`, axis-edit.js) greifen in der Capture-Phase, damit nicht zugleich die Leitkurve gezogen wird.

### Schmuck-Motive (`jewel.js`, nur Baukasten)
- `gems` (facettierte Rauten/Kristalle), `crystals` (Kristall-Fransen), `bowls` (Schalen-Bögen, `open` = Kachel kopfüber),
  `antler` (Geweih-Zweige), `curlheart` (Herz der Achse, umgedreht). Stehen in `MOTIFS` und `PARTS`, aber in **keinem Stil**
  (alte Nummern bleiben gleich). Trennlinien `kette` und `perlen` (motifs.js, je Kachel nahtlos, Lücke `SEP_GAP`),
  Mittelstück `krone` (`drawCrown`: Endstück „Krone“ aus tip.js, bleibt in der Zeilenhöhe) und Anhänger `kristall`
  (`crystalPendant`) nur über `MEDALLION_PARTS`.
- Flächen sind gefüllte Polygone mit `stroke="none"` (`fillPolys`), sonst liefen die Facetten-Fugen (0,6 mm) zu. Rand zur
  Nachbarzeile `rim(sw)`; Zwischenstücke werden verkleinert, bis sie 0,35 mm frei sind (`gapBetween`).
- `npm run check` rendert jede Einstellung aus `PARTS` in drei Kachelgrößen, prüft Schwarz, Kegelform und die Lücken
  zwischen den Flächen; `npm run render -- schmuck 3 1 all`.

### Neues Motiv hinzufügen
1. Eintrag in `MOTIFS` (motifs.js): `label`, `aspect`, optional `fillerM`, `variant(rng, c)`, `draw(w, h, p, ctx)`.
   Für Begleitlinien `ctx.echoGap` beachten und in `ECHO_MOTIFS` aufnehmen, für Dotwork `regions` liefern,
   Innendetails mit `ctx.thin()` umschließen, für Zwickel einen Eintrag in `GUSSET_BOX`.
2. In `styles.js` bei passenden Stilen gewichten (organische Formen unter `organic`).
3. In `PARTS` (kit.js) alle Felder aus `variant()` beschreiben, sonst fehlt das Motiv im Baukasten.
4. `npm run render -- mehndi 4 1 all` und die PNGs in `out/` ansehen (4. Argument: Optionen, kommagetrennt oder `all`).

### Neuen Stil hinzufügen
Eintrag in `STYLES` (styles.js) **und** in `styleOrder` (main.js), sonst fehlt der Knopf in der Oberfläche.
„Gemischt“ (`mixed`) wird aus allen Stilen zusammengelegt: neue Stile und Gewichte ändern dort auch bestehende Seeds.

## Tattoo-Anforderungen (nicht verletzen)
- Nur Schwarz (`#000`), keine Grautöne, keine Verläufe, kein weißer Strich auf Schwarz.
- SVG mit `width/height` in mm und `viewBox` in mm. Ausdruck bei 100 %.
- Feinste Details nicht unter ca. 0,3 mm (Linienstärke-Untergrenze 0,2 mm im Regler, Punkte ≥ Linienstärke).
- Export enthält in `<desc>` alle Parameter (Seed, Stil, …), damit ein Muster reproduzierbar ist.

## Bedienkonzept
Grundansicht bewusst schlicht, Details erst nach Antippen einer Zeile im **Baukasten**. Außerdem: Stil, Ornament-Schalter, Neu würfeln (+ Zurück, Seed-Nr.), Dichte, Verspieltheit,
Linienstärke, Spiegeln, Länge in mm. Standard-Optionen: Strichstärken, Begleitlinien, Organisch, Zwickel.

**Weitere Steuerparameter dürfen später gerne als zusätzliche Slider aufgenommen werden.** Dafür am besten
einen einklappbaren Bereich „Feineinstellungen“ anlegen, damit die Grundansicht schlicht bleibt.
Kandidaten (intern teils schon als Zufallswerte vorhanden):
- Abstand/Größe der Zierpunkte, Dotwork-Dichte
- Abstand der Begleitlinie
- Größe des Mittelstücks
- feste Bandhöhe in mm (heute ergibt sich die Höhe aus Länge und Dichte)
- einzelne Zeilen sperren und nur den Rest neu würfeln

## Geplante Ausbaustufen
1. **Feineinstellungen** (Slider oben).
2. **Kreis-Modus**: Band auf einen Ring legen → Mandala-Ring. Kacheln polar transformieren.
3. **Keltische Knoten erweitern**: Spiralen und Tierornamente, Ecken/Abschlüsse für nicht umlaufende Bänder,
   Bruchstellen im Form-Editor per Antippen setzen. (Grundgenerator ist umgesetzt, siehe oben.)
4. **Konturen-Export**: Striche in geschlossene Flächen umwandeln (für Schneideplotter/Stencil-Software,
   z. B. mit paper.js oder clipper). Heute exportieren Linien als `stroke`.
5. Presets als JSON speichern/laden (inkl. eigener Formen).
6. Form-Editor erweitern: Lotus-Anordnung, Fächer, Bogenkante; Anfasser direkt im Band; Undo.

## Hinweise
- Jeder Push auf `main` veröffentlicht die App über `.github/workflows/pages.yml`:
  https://elbym.github.io/ribbon-pattern-loop/
- Die Vorlage-Bilder des Nutzers stammen von Stock-Seiten – nur als Inspiration, nichts 1:1 nachbauen.
- `dist/index.html` läuft auch als Claude-Artifact; dort gehen Downloads über `claude.use("downloads")`,
  sonst über einen Blob-Link (siehe main.js).
