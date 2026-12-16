# Umsetzungsplan: Hüfte, Bauch und andere Körperlinien

Ziel: Vorlagen wie auf den 15 Bildern in `~/Bilder/tattoo/bauch/` und `~/Bilder/tattoo/bauch2/` erzeugen. Die Bilder sind
nur Inspiration, nichts wird 1:1 nachgebaut.

## Was anders ist als beim Armband

Fast keine Vorlage läuft um den Körper herum. Typisch ist:

- **Offene Form entlang einer Kurve** (Hüftknochen, Beckenlinie, Rippenbogen, Schlüsselbein).
- **Paare sind der Normalfall:** links und rechts gespiegelt. Oft treffen sich beide Hälften in der Mitte (Schlüsselbein
  5f5f, V über dem Schambein aadaf). Ausnahme ist die **senkrechte Achse** (Nabel, Brustbein, Wirbelsäule), die schon in
  sich symmetrisch ist.
- **Paar und Achse gehören oft zusammen** (752e, 949a, e12a): Hüftlinien links und rechts, dazu Ornamente auf der Mitte.
- **Breite ändert sich** entlang der Form, von haarfein bis ca. 20 mm breit. Das geht mit `stroke` nicht, diese Formen
  werden als **gefüllte Flächen** gezeichnet.
- **Enden:** meist spitz, aber auch schräg oder gerade abgeschnitten (949a).
- Größe: 100 … 350 mm lang.

Dieselben Formen kommen auch an Schlüsselbein, Unterbrust und Rücken vor (5f5f, dc23, e12a). Die Leitkurve kennt keinen
Körperteil, deshalb heißt der neue Reiter **„Körper“** und nicht „Hüfte & Bauch“. Er ist gebaut wie Feder und Lilie:
eigene Nummer, Looks + Regler. Leitkurve, Anfasser und Paar gibt es nur dort.

### Gruppen

| Gruppe | Bilder | Was | Stufe |
|---|---|---|---|
| A: Stränge | ffa2, 5761, a588, 5f5f, 5358, aadaf, dc23, e12a (Seiten), 949a (Bauch) | Look „Schwung“: Striche mit veränderlicher Breite, gefächert, mit Akzenten | 1 |
| B: Gemusterte Bänder | 1c73 (breite Stränge mit Muster), 8591 (Band mit Aussparungen) | Aussparungen in Flächen | 2 |
| C: Band entlang einer Kurve | 8591, f6b5 (Punktbänder) | Look „Band“: vorhandene Bänder + Leitkurve | 2 |
| D: Neo-Tribal | 844f, 949a (Brust) | Look „Tribal“: Dornen um eine Mittellinie | 3 |
| E: Achse | 752e, 949a, e12a | Look „Achse“ + Kombination mit Paar | 4 |

**Reihenfolge:** Die Stränge kommen auf 9 von 15 Bildern vor und bringen alles mit, was die anderen Looks brauchen
(Reiter, Leitkurve, Anfasser, Paar, Strich mit veränderlicher Breite). Deshalb kommen sie zuerst und der Look „Band“ erst
danach.

## Leitplanken

- **Alte Muster und Links bleiben gleich.** Neue Werte nur hinten anhängen (`OPTIONS`), neue Felder nicht in bestehenden
  `variant()` würfeln (siehe `plan-strumpfband.md`).
- Tattoo-Regeln gelten weiter: nur Schwarz, keine weißen Flächen, Abstände ≥ 0,3 mm. **Spitzen** dürfen dünner werden
  (die Nadel läuft aus), aber **Lücken** zwischen zwei Formen nie unter 0,3 mm. Überlappen ist erlaubt (alles schwarz).
- Aussparungen in schwarzen Flächen nur als Pfad mit `fill-rule="evenodd"`, wie im Kern der Feder. Ausgespart werden nur
  Formen, die selbst als Fläche gebaut sind (2.1), keine Strich-Motive (das bräuchte den Konturen-Export).
- Kein `clipPath` und keine Masken: Kurve, Kegelform und späterer Konturen-Export arbeiten auf der Geometrie.
- Alles aus dem URL-Hash durch eine `clean…`-Funktion mit Grenzen.
- Die Kurve wirkt erst **nach** dem Würfeln: Ziehen an den Anfassern ändert nie die Nummer oder die Bausteine.

## Stufe 1: Reiter „Körper“, Leitkurve, Paar, Look „Schwung“ (Gruppe A)

**Stand:** umgesetzt (Branch `plan-koerper`). Abweichungen: „Schwung“ ist auf drei Looks (Startwerte) verteilt: „Feine
Linien“, „Breite Stränge“, „Fahne“. Die Enden-Art gilt für alle Stränge gemeinsam, nicht je Strang. Stränge, die sich zu
nahe kommen, ohne zu verschmelzen, entfallen statt gekürzt zu werden. Der Drucker teilt das Paar nur, wenn es breiter als
eine Seite ist.

### 1.0 Reiter

- Modus `koerper` in `MODES`, Hash-Präfix `k`: `kseed`, `klook`, `kb` (Bausteine, durch `cleanBody`), eigener Zurück-Verlauf
  (`histories`), Favoriten über `bodyParams`. Neue Datei `src/engine/body.js` mit `renderBody()`, wie `renderLily()`.
- Looks = Startwerte (`bodyVariant(look, rng)`), Regler aus `BODY_PARAMS`, Bausteine aus `BODY_PARTS` (kit.js).

### 1.1 Leitkurve (`src/engine/spine.js`, neu)

- Kubische Bézierkurve, höchstens zwei Stücke (S-Form). Punkte in mm. Am Übergang liegen die Steuerpunkte auf einer
  Geraden (glatt), das erzwingt `spine.js`, nicht die Oberfläche.
- Tabelle der Bogenlänge, damit Positionen in mm gleichmäßig auf die Kurve fallen. Abbildung
  `(s, y) → Kurvenpunkt(s) + Normale(s) · y`, gebraucht von allen Looks und in Stufe 2 von `bend.js`.
- **Vorlagen als Startpunkt:** „Hüftbogen“, „Beckenlinie“ (V zur Mitte), „S-Schwung“, „Schlüsselbein“ (flacher Bogen,
  trifft die Mitte), „Rippenbogen“. Danach formt man die Kurve mit Anfassern (1.3). Regler nur für die Länge (skaliert).
- Prüfung: Breite der Form kleiner als der kleinste Krümmungsradius auf der Innenseite, sonst überschlägt sie sich.

### 1.2 Paar (Standard)

- Es wird **immer ein Paar** gezeichnet: Ansicht, Export und Druck zeigen beide Seiten, an einer senkrechten Mittelachse
  gespiegelt. Bearbeitet wird die rechte Seite, die linke folgt sofort.
- Spiegeln heißt: **eine** Geometrie, zweimal ausgegeben (`scale(-1,1)`), nie getrennt würfeln.
- Regler **„Abstand zur Mitte“** in mm, ab 0. Bei 0 treffen sich beide Hälften auf der Achse (5f5f, aadaf). Dort müssen sie
  entweder überlappen oder 0,3 mm Lücke lassen, dazwischen schiebt `body.js` den Abstand auf einen der beiden Werte.
- Regler **„Abstand der Hüftknochen“** (am Körper gemessen) als Startwert für die Vorlagen „Hüftbogen“ und „Beckenlinie“.
- Schalter **„Nur eine Seite“** für Einzelstücke (dc23). Im Hash steht nur die Abweichung (`k1=1`).
- Druck: Passen beide Seiten nicht auf eine Seite, kommt jede Seite auf eigene Blätter, mit der Mittelachse als Passlinie.
- Werte im Hash (`sp=` Vorlage + Punkte auf 0,5 mm gerundet, Abstand) und in `<desc>`.

### 1.3 Anfasser auf der Leitkurve (`src/spine-edit.js`, neu)

- Punkte der Kurve als ziehbare Kreise **über der Vorschau**, nur auf der rechten Seite. Steuerpunkte mit dünner
  Hilfslinie zu ihrem Kurvenpunkt. Nicht im Export.
- Pointer Events wie in `editor.js` (`setPointerCapture`, `getScreenCTM().inverse()`), nur in mm statt 0 … 100. Die
  Umrechnung in ein kleines gemeinsames Hilfsstück ziehen, statt sie zu kopieren.
- Beim Ziehen per `requestAnimationFrame` neu zeichnen; die Bausteine bleiben, nur die Kurve ändert sich.
- Handy: Anfasser mindestens 44 px Trefferfläche, Größe unabhängig vom Zoom (wie `--z` in skin.js). Ein Zug = ein Schritt
  für „Zurück“.
- Doppeltippen auf die Kurve teilt sie (höchstens zwei Stücke), Doppeltippen auf den Übergang fügt sie wieder zusammen.
  Ziehen am Übergang bewegt seine beiden Steuerpunkte mit.
- Grenzen: Punkte bleiben in einem Rahmen von 400 × 400 mm. Würde sich die Form überschlagen (1.1), wird der Anfasser rot
  und der letzte gültige Stand bleibt stehen.
- `cleanSpine()` prüft die Punkte aus dem Hash (Anzahl, Zahlen, Rahmen).

### 1.4 Strich mit veränderlicher Breite (`geom.js`)

- Helfer `taperStroke(pts, width(t), ends)`: linke und rechte Kante entlang der Normalen, als **eine** gefüllte Fläche.
  Gebraucht von allen Looks außer „Band“.
- Breitenverlauf: Maximalbreite in mm (0,3 … 20), dickste Stelle (0 … 1), wie schnell es zu den Enden schmaler wird.
- Enden je Seite: `spitz`, `schräg` (Winkel), `gerade`, `rund`.

### 1.5 Look „Schwung“

Mehrere Stränge entlang der Leitkurve. Jeder Strang hat einen eigenen Versatz zur Kurve, eine eigene Breite, einen eigenen
Anfang und ein eigenes Ende (versetzte Enden wie in ffa2 und 5f5f).

- **Fächerung:** Der Versatz ändert sich entlang der Kurve. So laufen Stränge an einem Ende zusammen und am anderen
  auseinander (aadaf, 5f5f). Wo sie sich näher als 0,3 mm kommen, enden sie oder laufen ineinander.
- **Unterbrechung:** ein Abschnitt eines breiten Strangs in Blöcke zerlegt (dc23).
- **Akzente** an Strängen oder in Lücken:
  - Punkte: einzeln, als Reihe, als Rosette aus 4 Punkten (ffa2, 5358)
  - kurze Querstriche `|||` (e12a)
  - Federstriche: kurze gebogene Striche auf einer Seite, zum Ende hin kleiner (a588)
  - Hakenreihe: kleine Haken unter einem breiten Strang, wie ein Kamm (949a)
- Mindestabstand über das Punktraster `dotGrid()` aus geom.js, wie bei der Feder. Die **Reihenfolge** der Stränge bestimmt,
  welche lang werden.
- Bausteine: Anzahl Stränge (1 … 6), je Strang Breite, Versatz, Anfang, Ende, Enden-Art; Fächerung; Akzente mit Art, Anzahl,
  Größe, Seite.

**Fertig, wenn:** ffa2, 5761, a588, 5f5f, 5358, aadaf, dc23 und die Hüftlinien aus e12a und 949a erkennbar getroffen werden
und `npm run check` keine Lücke < 0,3 mm findet.

## Stufe 2: Aussparungen und Look „Band“ (Gruppen B und C)

**Stand:** umgesetzt. Abweichungen: Aussparungen nur im breitesten Strang. `inlay` und die Punktraute gibt es nur über den
Baukasten (würfeln würde alte Seeds ändern). Enden des Bandes: spitz, Tropfen (statt allgemein „Abschluss“) oder gerade.
An der Mittelachse: Reicht das Band (oder seine Spitze) über die Achse oder kommt ihr näher als 2 mm, wird jede Hälfte an der
Achse abgeschnitten und stößt auf Gehrung an ihr Spiegelbild (Ende an der Achse: ohne Spitze, um ganze Kacheln verlängert).
Spitze: Die äußeren Linien beginnen am Rand der Zeichnung, alle Trennlinien laufen dazwischen in die Spitze.

### 2.1 Aussparungen (`geom.js`)

- Helfer `cutouts(region, shape, size, gap)`: einfache Formen entlang eines Strangs, als Löcher im selben Pfad (`evenodd`).
- Formen: Raute, Kreuz, Pfeilspitze, Doppelkeil, Querstrich, Mäander-Haken. Jede ist von Anfang an eine geschlossene Fläche.
- Grenzen: Aussparung ≥ 0,8 mm (läuft sonst zu), Schwarz zwischen zwei Aussparungen und zum Rand ≥ 0,5 mm. Wo der Strang
  zu schmal wird, enden die Aussparungen.
- Im Look „Schwung“ als Akzent je Strang: breite Stränge mit Muster (1c73). Das feine Mäandermuster aus dem Bild ist zu fein
  zum Stechen; die Aussparungen bleiben gröber.

### 2.2 `bend.js` verallgemeinern

`bend.js` trennt schon heute die Abbildung (`coneMap()` liefert `map`) vom Umrechnen des SVG.

- Den Teil von `bend()` ab der Prüfung des Bogens als `bendWith(band, map)` herauslösen. Kegelform = `coneMap().map`,
  Leitkurve = Abbildung aus `spine.js`. Die Kegelform muss danach bitgleich rendern (Prüfung 1).
- Kreise bleiben Kreise (Punkte, Dotwork), wie heute.

### 2.3 Look „Band“

- Stil, Nummer und Baukasten kommen aus dem Reiter „Band“ (`bandParams()`), beim ersten Öffnen übernommen und danach im
  Look gespeichert (`kband=` im Hash, durch `cleanKit`). Knopf „Muster aus Reiter Band übernehmen“ holt es neu.
- Länge = Kurvenlänge, Dichte so, dass die Motive ihre Größe in mm behalten (wie `bandFor` in limb.js).
- Beim Ziehen an den Anfassern wird das gerade Band gestreckt und nur neu gebogen. Erst beim Loslassen wird es für die
  neue Länge neu gerendert, damit die Kacheln wieder aufgehen.
- **Enden:** `spitz` (Trennlinien laufen über das letzte Motiv hinaus zu einer Spitze zusammen, Motivzeilen enden mit der
  letzten ganzen Kachel) oder `Abschluss` (Tropfen/Punkt als Endstück).
- Neue Trennlinie **`inlay`** (motifs.js): gefüllter Streifen mit Aussparungen aus 2.1 (8591). Kachel wie bei den anderen
  Trennlinien, damit der Streifen aufgeht.
- Eventuell fehlt ein Motiv „Punktraute“ aus 4 Punkten (f6b5). Dann in `motifs.js` ergänzen.

**Fertig, wenn:** 1c73, 8591 und f6b5 erkennbar getroffen werden.

## Stufe 3: Look „Tribal“ (Gruppe D)

**Stand:** umgesetzt als Paar-Look. Abweichungen: Dornen sind Sicheln (Winkel + Krümmung) oder Schlaufen; Schlaufen verbinden
einen Dorn mit der Mittellinie, nicht zwei Dornen miteinander. Kreise am Dornende gibt es nicht, nur Punkte. Die Spitzenlänge
der Mittellinie steuert „Verjüngung zu den Enden“. Senkrecht auf der Achse (949a, Brust): Element „Tribal“ der Achse (Stufe 4).

- Mittellinie als `taperStroke`, davon zweigen **Dornen** ab: kurze, gebogene `taperStroke`s, beidseitig, spiegelbildlich
  zur Mittellinie oder versetzt. Dornen dürfen sich zu Schlaufen verbinden (844f), die Innenfläche bleibt Haut.
- Dazu Kreise und Punkte am Ende von Dornen (949a, Brust).
- Bausteine: Anzahl Dornen, Länge, Krümmung, Symmetrie, Schlaufen an/aus, Punkte an den Enden, Spitzenlänge der Mittellinie.
- Eingeschlossene Hautinseln < 0,8 mm vermeiden (laufen zu). Prüfung in `check.js` über ein Raster.
- Als Paar (844f) oder **senkrecht auf der Achse** gespiegelt (949a, Brust). Das Zweite nutzt den Platz aus Stufe 4.

**Fertig, wenn:** 844f und das Brustornament aus 949a getroffen werden.

## Stufe 4: Look „Achse“ und Kombination mit dem Paar (Gruppe E)

**Stand:** umgesetzt (axis.js, „Mitte dazu“ in body.js, Anfasser in axis-edit.js). Abweichungen: „Punkte“ ist ein Dreieck
aus drei Punkten, die Spitzen oben/unten sind schmale Tropfen über und unter der Gruppe. Bei „Mitte dazu“ entfallen
Elemente, die dem Paar näher als 0,3 mm kommen (statt das Paar zu verschieben). Die Lage der Mitte ist ein Versatz zur Mitte
der Zeichnung des Paares. Tribal senkrecht auf der Achse (949a, Brust) ist ein Element der Achse („Tribal“), geht also
auch als „Mitte dazu“ über einem Paar (Brust + Bauch).

### 4.1 Achse

- Senkrecht, links/rechts gespiegelt. **Gruppen** von Elementen entlang der Achse, mit Lücken dazwischen (Nabel, oder
  wie in e12a mehrere kleine Ornamente die Wirbelsäule entlang).
- Elemente aus vorhandenen Grundformen (`svg.js`: Tropfen, Blatt; Raute, Bogen, Punkte, Halbmond), dazu Spitzen nach oben
  und unten, Strich und Punkt (949a).
- Bausteine je Gruppe: Elemente, Größe, Abstand, Länge der Spitzen, seitliche Ausläufer; Lücken in mm.
- Keine Leitkurve. Anfasser verschieben hier Gruppen und Lücken entlang der Achse.

### 4.2 Paar + Achse

- Schalter **„Mitte dazu“** bei jedem Paar-Look: zusätzlich eine Achse auf der Mittellinie, mit eigener Nummer und eigenen
  Bausteinen (im Hash mit Präfix `km`). Export und Druck enthalten beides, mit gemeinsamer Mittellinie.
- Mehr nicht: kein freies Anordnen beliebig vieler Teile.

**Fertig, wenn:** 752e (Mitte + Hüftlinien), 949a (Brust + Bauch) und e12a (Wirbelsäule + Seiten) getroffen werden.

## Nebenher: Vorschau auf der Haut

Die Zylinder-Vorschau (`limb.js`) passt nicht: Bauch, Hüfte und Rücken sind eher flach.

**Stand:** flache Darstellung umgesetzt (skin.js, Reiter „Körper“): zwei Punkte auf einer bekannten Strecke (Maßstab,
Drehung), Form am Foto verschieben, zusätzlich drehen, Multiplizieren und Glanz wie beim Band, gemerkt je Foto. Geht mit
eigenen Fotos. Die beiden Unsplash-Fotos fehlen noch (Download aus dieser Umgebung nicht möglich): als `src/photos/bauch.jpg`
und `huefte.jpg` ablegen, Eintrag in `BODY_PLACES`, Quelle ins README und in den „Über“-Dialog.

Zwei neue Stellen in `PLACES`, beide Fotos von Margo Evardson auf Unsplash (Unsplash-Lizenz, frei, kein Gesicht).
Quelle ins README und in den „Über“-Dialog, wie bei den Pexels-Fotos. Zuschnitt wie bei den anderen Fotos in `src/photos/`.

| Stelle | Datei | Foto | Wofür |
|---|---|---|---|
| „Bauch & Hüfte“ (von vorn) | `bauch.jpg` | `dJb5mbzHuZ0` (schwarzer Bikini) | Paar + Mitte, Achse am Nabel, Beckenlinie |
| „Hüfte seitlich“ | `huefte.jpg` | `yGjYQXdcSgQ` (roter Bikini am Wasser) | einseitige Formen, lange Schwünge über die Seite |

- **Von vorn:** gerade und symmetrisch, die Hände liegen an der Taille, Beckenlinie und Leiste sind auf beiden Seiten frei.
  Die Mittelachse des Paares liegt auf dem Nabel. Kleine Blüte auf dem Bikini, stört nicht.
- **Seitlich:** leicht gedreht, keine Hand auf der Hüfte. Die Mittelachse liegt hier nicht in Bildmitte, sie wird wie die
  Bandpunkte von Hand gesetzt. Nasse Haut mit Tropfen und hartes Licht: `glossMap` daran prüfen.
- Das Bauchfoto `pMQgDg_8z88` (Hand auf der Hüfte) wird nicht verwendet.
- Unterbrust, Schlüsselbein und Rücken bekommen später eigene Fotos.
- Darstellung flach: verschieben, drehen, skalieren über die vorhandenen Anfasser, das Paar an einer Mittelachse gespiegelt.
  Maßstab über eine bekannte Strecke im Foto (Breite der Taille in mm). Gemerkt wird je Foto wie heute (`bandmuster.haut`).
- Multiplizieren und Glanz (`glossMap`) aus skin.js weiterverwenden.
- Nach Stufe 1, wenn es Formen zum Anzeigen gibt.

## Hinweis: Wölbung des Körpers

Bauch, Hüfte und Schlüsselbein sind in zwei Richtungen gewölbt, eine flache Schablone lässt sich dort nicht
verzerrungsfrei anlegen. Bei langen Formen von vorn bis zur Seite (5761, 1c73) stimmen die Maße deshalb nur
ungefähr; die Tätowiererin oder der Tätowierer passt beim Aufbringen an. Das Programm löst das nicht. Kurzer Hinweis in der
App (beim Druck) und im README.

## Zurückgestellt

- Leitkurve aus dem Foto abnehmen (Punkte auf der Haut setzen, Kurve daraus).
- Freies Anordnen mehrerer Teile auf einem Blatt (über „Paar + Achse“ hinaus).

## Nicht geplant

- Barockranke (8acbc): gestrichen, zu aufwendig für den Nutzen.
- Graue Schattierung. Ersatz: Linien oder Dotwork.
- Feine Muster unter 0,8 mm in breiten Flächen (1c73). Ersatz: gröbere Aussparungen.
- Freihand-Zeichnen.

## Prüfung (nach jeder Stufe)

1. **Alte Muster** wie in `plan-strumpfband.md` (Render vorher/nachher, `diff -r`), dazu `garter` und `lilie 4 1`.
   Erwartet: kein Unterschied. Besonders Stufe 2.2 (Kegelform über `bendWith`).
2. **`npm run check`** um neue Prüfungen ergänzen: Leitkurve (Enden auf der Kurve, kein Überschlag, glatter Übergang),
   Paar (linke Seite = gespiegelte rechte, an der Achse überlappend oder ≥ 0,3 mm Lücke), Lücken ≥ 0,3 mm in `body.js`,
   Aussparungen ≥ 0,8 mm, keine zu kleinen Hautinseln (Tribal).
3. **`npm run render -- koerper 4 1`** je Look (in `scripts/render.js` ergänzen), PNGs ansehen.
4. **Oberfläche** mit `npm run dev`, auch am Handy: Reiter, Zurück, geteilter Link, Paar (Abstand, „Nur eine Seite“),
   „Mitte dazu“, Anfasser mit Maus und Finger, SVG-Export, Druck.

## Doku

Nach jeder Stufe `CLAUDE.md` (neue Dateien `spine.js`, `body.js`, `spine-edit.js`, Reiter, Hash-Präfixe `k`/`km`,
`bendWith`, `taperStroke`, `cutouts`) und README ergänzen.
