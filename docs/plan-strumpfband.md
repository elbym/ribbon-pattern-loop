# Umsetzungsplan: Stil „Strumpfband“

Ziel: Muster wie auf den 25 Vorlagebildern (Strumpfband-Tattoos) erzeugen. Die Bilder sind nur Inspiration,
nichts wird 1:1 nachgebaut.

| Gruppe | Bilder | Stufe |
|---|---|---|
| A: Blüten oder Mandalas an einer Linie, oft mit Punktgirlanden | 8 | 1, Rest in 3 |
| B: Herzen mit Spiralen, darunter Girlanden | 2 | 1 |
| C: Spitze Bögen mit Netzfüllung, Ketten und Tropfen | 4 | 1 |
| D: Schnörkelband mit gekreuzten Ketten | 3 | 3 |
| E: Echte Spitze, Blumen auf Netzgrund | 3 | 5 |
| F: Großes spitzes Mittelstück mit Anhänger | 3 | 4 |
| G: Sonnenscheiben, Bogenband mit Borten | 2 | Bogenband 1, Scheiben 5 |

Stufe 2 macht aus dem Muster eine brauchbare Oberschenkel-Schablone (Kegelform, A4-Druck).

Jede Stufe ist für sich nutzbar und wird einzeln gemergt. Ein Push auf `main` veröffentlicht die App.

**Stand:** Stufe 0 bis 5 und die Vorlagen sind umgesetzt (Branch `strumpfband`). Offen ist nur die Prüfung auf Papier: Schablone
ausdrucken, zusammenkleben, nachmessen. Abweichungen vom Plan: Die Vorlagen sind Musternummern (`GARTER_PRESETS`) statt
Baukasten-Daten, und statt eines Schalters nur für die Ansicht gilt „Kegelform“ für Vorschau, Export und Druck. Statt
`spill` meldet die Girlande `span`.

## Leitplanken

- **Alte Muster bleiben gleich**, außer den beiden Korrekturen in Stufe 0. Neue Felder in bestehenden Motiven werden
  **nicht** in `variant()` gewürfelt, sonst verschieben sich die Seeds. Sie stehen in `PARTS` (kit.js), und der neue Stil
  setzt sie selbst.
- **Auch die Wechselvariante setzen.** `fx.alt` kommt ebenfalls aus `variant()` und kennt die neuen Felder nicht. Sonst
  wechselt bei „Rhythmus“ z. B. ein Netzbogen mit einem Bogen ohne Netz. Der Stil setzt seine Werte in `p` **und** `fx.alt`.
- **Standard = Aussehen ohne das Feld.** Gewürfelte Muster kommen ohne die neuen Felder in `draw()` an, der Baukasten
  ergänzt sie aus `PARTS`. Beide Wege müssen dasselbe Bild ergeben.
- `STYLES.garter` steht **nach** `mixed`, wie `lace`. So behält „Gemischt“ seine Seeds.
- Tattoo-Regeln gelten weiter: nur Schwarz, keine weißen Abdeckflächen, Details ab ca. 0,3 mm. Das gilt auch für
  **Zwischenräume**, gemessen inklusive Kontur: Gefüllte Formen erben den Strich und werden ringsum um die halbe
  Linienstärke größer.
- Alles aus dem URL-Hash prüfen: Aufbau über `cleanKit` und die `*_PARTS`-Tabellen, neue Zahlen auf ihre Grenzen.

## Stufe 0: Vorbereitung und Korrekturen

- [x] `tmp/` in `.gitignore` eintragen (fremde Fotos gehören nicht ins Repo).
- [x] **`scripts/render.js`:** Länge und Dichte als 5. und 6. Argument annehmen (Standard 200 und 8).
- [x] **`scripts/check.js`** (`npm run check`), ohne Test-Framework, bricht bei Fehlern ab:
  - Gewürfeltes Muster und dasselbe nach `kitFrom()` rendern gleich, abgesehen von `<desc>` und Rundung. `cleanKit`
    rundet Werte, deshalb sind Abweichungen unter 0,02 mm erlaubt.
  - Zwischen zwei Girlandenpunkten bleiben mindestens 0,3 mm frei, bei 20 bis 25 mm Kachelbreite und 0,4 bis 0,6 mm Linie.
- [x] Vergleichsstand für alle Stile rendern, siehe „Prüfung“.

Dann zwei Korrekturen als **eigene Commits**. Sie ändern bewusst alte Muster im Stil „Spitze“. Danach einen neuen
Vergleichsstand rendern.

- [x] **Punktabstand der Girlande** (`SWAG` in `lace.js`). Heute bleiben bei 0,5 mm Linie zwischen normalen Punkten nur
  ca. 0,13 mm, am Scheitel überlappen sie.
  - Schrittweite mindestens Summe der beiden Radien + Linienstärke + 0,3 mm. Maßgeblich ist das größte Nachbarpaar
    der gewählten Punktgröße. Anzahl der Punkte abrunden.
  - Neben dem Scheitelpunkt liegen linker und rechter Punkt bei steilem V eng beieinander: zu nahe Punkte weglassen.
- [x] **Girlande und Mittelstück** (`render.js`). Bei gespiegelten Bändern läuft die obere Girlande durch das
  Mittelstück, weil sie vor ihm an der Reihe ist. Versetzte Girlanden stoßen seitlich an.
  - Lage des Mittelstücks **vor** der Zeilenschleife bestimmen, sie hängt nur von Länge und Dichte ab.
  - Jede Girlandenkachel weglassen, die in das Mittelstück hineinragt: Abstand der Mitten − halbe Kachelbreite < Radius.

## Stufe 1: Stil „Strumpfband“

Diese Stufe braucht für die hängenden Girlanden keine Änderung am Zeilenaufbau in `render.js`.

### 1.1 Girlande erweitern (`SWAG` in `lace.js`)

| Feld | Werte | Standard |
|---|---|---|
| `inset` | Abstand vom Kachelrand, 0 … 0,2 | 0,1 (wie heute) |
| `pendant` | keiner, Tropfen, Raute, Blüte | keiner |
| `space` | Faktor auf den Punktabstand, 1 … 2 | 1 |

- `inset = 0`: Nachbargirlanden treffen sich auf der Kachelgrenze. Den gemeinsamen Punkt nur einmal zeichnen (als `edge`).
- Der Anhänger liegt **innerhalb** der Kachelhöhe. Die Kette wird dafür entsprechend flacher.
- Girlande an den Spitzen aufhängen: `shift = 0.5`, `inset = 0`. Das Hauptmotiv muss bis an den Zeilenrand reichen. Beim
  Mandala setzt der Stil dafür das Seitenverhältnis fest auf 0,5.

### 1.2 Motiv `heart` (neue Datei `src/engine/garter.js`)

- Spitze oben (y = 0), Bögen auf der Grundlinie, dort in Spiralen eingerollt. Linke Hälfte berechnen, rechte spiegeln.
- Felder: `turns` (Windungen), `nest` (innere Konturen), `center` (Tropfen, Punkte, Bögen, leer), `between` (Schuppen
  oder Tropfen zwischen den Herzen), `eyelet` (Öse an der Spitze).
- Die Spirale als Helfer `curlPts()` in `geom.js`, Stufe 3 nutzt ihn wieder. Das bestehende Motiv `spiral` bleibt unberührt.
- In `ECHO_MOTIFS` aufnehmen, `regions` für Dotwork liefern, `PARTS` ergänzen. **Nicht** in `GUSSET_BOX` eintragen:
  Zwickel ersetzen das `edge`-Element, also die Form zwischen den Herzen.

### 1.3 Netzbogen: kein neues Motiv

`arch` zeichnet schon den spitzen Bogen. Es bekommt ein Feld `net` (Maschen über die Breite, 0 … 8, Standard 0 = aus).
Mit Netz entfallen Mittelform und gefüllter Innenbogen.

- Das Netz liegt im innersten Bogen. Dotwork liegt zwischen äußerem und erstem innerem Bogen, beides stört sich nicht.
- Neuer Helfer `hatchIn(rings, spacing, angle)` in `geom.js`: parallele Linien mit allen Konturen schneiden,
  Schnittpunkte sortieren, paarweise verbinden (gerade/ungerade). Löcher sind einfach weitere Konturen.
- Geometrisch schneiden statt `clipPath`, damit Kegelform und der spätere Konturen-Export funktionieren.
- Lichte Maschenweite mindestens 0,8 mm (gleiche Grenze wie bei den Knoten), sonst weniger Maschen.
- Eigene Bogenformen aus dem Form-Editor wirken über `archPts()` automatisch mit.

### 1.4 Stil `garter` (`styles.js`, `compose.js`, `main.js`)

Aufbau von oben nach unten (`layout: 'garter'`, eigene Funktion neben `lace()`):

1. Borte: `scallop` mit m = 4 … 6, zeigt nach oben (nur ungespiegelt, nicht immer). Feste, schlichte Werte: keine
   Innenbögen, Punkte oder Mittelform, sonst läuft sie zu einem schwarzen Streifen zu.
2. Linie: `single`, `double` oder `thick`
3. Hauptmotiv: `mandala`, `heart` oder `arch` mit Netz, m = 1, zeigt nach unten. Beim Mandala `gap` auf `none` oder
   `dot`, weil die Linse sonst in die Girlande ragt.
4. Girlande mit Anhänger, an den Spitzen aufgehängt

- Gespiegelt liegt die Linie in der Mitte, wie bei „Spitze“.
- **Versatz:** Die Option verschiebt jede zweite Motivzeile. Die Borte würde diese Zählung verschieben, deshalb bekommt sie
  die neue Rolle `trim`: zählt nicht mit und wird nicht versetzt. Die Rolle auch in `cleanRow` erlauben.
- `garter` in `styleOrder` (main.js) eintragen, Name „Strumpfband“.
- Beim Wechsel auf den Stil Länge 550 mm und Dichte 22 einstellen, aber nur wenn beide Regler noch auf dem Standard stehen.
- Der Dichteregler bleibt bei höchstens 24. Auf den Herzbildern sind es geschätzt 18 bis 22 Motive um das ganze Bein.

**Fertig, wenn:** B, C und die einfachen Bänder aus A erkennbar getroffen werden und die Girlanden an den Motiven hängen.

## Stufe 2: Schablone für den Oberschenkel

### 2.1 Kegelform (neue Datei `src/engine/bend.js`)

Ein Oberschenkel läuft kegelförmig zu, ein gerades Band liegt dort schief an. Das Band wird deshalb zum Bogen.

- Eingaben: Umfang oben `U1` (= Länge), Umfang unten `U2`, Abstand der beiden Messstellen `D`.
- Radius der Oberkante `R = U1 · D / (U1 − U2)`, Winkel `U1 / R`. Ein Punkt (x, y) landet bei Winkel `x / R` und
  Radius `R − y`. Beispiel: 550 und 530 mm im Abstand von 40 mm ergeben R = 1100 mm und rund 29°.
- `U2 = U1` heißt: gerade, Ausgabe unverändert. `U2 > U1` biegt in die andere Richtung.
- Arbeitet auf dem fertigen SVG, ohne DOM: Gruppen-Transformationen auflösen, Pfadpunkte umrechnen, lange Linien
  unterteilen, Kreisbögen abtasten. Kreise bleiben Kreise, Linienstärken bleiben gleich. Auch der Band-Ausschnitt wird zum Bogen.
- Die App zeigt weiter das gerade Band, mit Umschalter für die gebogene Ansicht. Werte im Hash und in `<desc>` ablegen.
- Prüfung in `check.js`: Beide Bandenden haben oben und unten den richtigen Abstand und liegen auf Strahlen durch den Mittelpunkt.
- Der geplante Kreis-Modus kann dieselbe Umrechnung nutzen.

### 2.2 Druck auf A4

- Knopf „Drucken (A4)“: Seiten im Querformat mit 10 mm Rand und 10 mm Überlappung, bei Bedarf auch untereinander.
  Das gerade 550-mm-Band braucht drei Seiten.
- Jede Seite mit Passmarken, Seitennummer und einer 50-mm-Kontrollstrecke.
- Umsetzung mit Druck-CSS und `window.print()`, keine PDF-Bibliothek. Im Claude-Artifact prüfen, ob Drucken erlaubt ist, sonst
  den Knopf dort ausblenden.

**Fertig, wenn:** die ausgedruckte, zusammengeklebte Schablone nachgemessen stimmt und an einem kegelförmigen Gegenstand
ohne Versatz schließt.

## Stufe 3: Schnörkel, mehrstufige Ketten, Motivwechsel

- [x] **Motiv `scroll`** (`garter.js`): gespiegelte C- und S-Ranken aus `curlPts()`, Blattfächer, Zierspitze oben.
- [x] **Zeilenwert `overlap`** in `ROW_PARTS` (0 … 1,5 Kachelbreiten, Standard 0): schiebt die Zeile in ihre Nachbarzeile.
  - Richtung immer **zur eigenen Grundlinie**: bei `down` nach oben, bei `up` nach unten. Beim Spiegeln dreht sich `dir`
    um, deshalb bleibt das Band ohne Sonderfall symmetrisch.
  - `down`: `y` vor dem Zeichnen verringern. `up`: danach. Ohne Nachbarzeile auf dieser Seite wirkungslos.
  - `minY`/`maxY` je Zeile mitführen, damit die viewBox nichts abschneidet.
- [x] **Zeilenwert `width`** in `ROW_PARTS` (0,3 … 1, Standard 1): zeichnet das Motiv schmaler, mittig in seiner Kachel.
  - Zwei überlappende Zeilen, eine mit `shift = 0.5`, ergeben „groß und klein im Wechsel“, auch mit verschiedenen Motiven.
    Das klappt auch bei ungerader Dichte und braucht keine Sonderprüfung für ein zweites Motiv.
- [x] Beide Werte beim Motivtausch im Baukasten übernehmen (`src/kit.js`, wie `line` und `shift`).
- [x] **Gekreuzte Ketten:** `SWAG` bekommt `span` (1 oder 2 Kacheln, Standard 1). Mehrere Stufen sind zwei Girlandenzeilen
  mit `overlap`. Die Regel zum Freihalten des Mittelstücks muss `span` berücksichtigen.
- [x] **Überstand an der Naht:** `render.js` zeichnet nur Kacheln, die selbst im Band liegen. Ketten mit `span = 2` ragen in
  die Nachbarkachel. `draw()` liefert dafür `spill: true`, dann werden auch die Kacheln direkt vor und nach dem Band
  gezeichnet. Das Abschneiden übernimmt der vorhandene Band-Ausschnitt.

**Fertig, wenn:** D getroffen wird und große und kleine Motive aus A abwechseln können.

## Stufe 4: Mittelstück

- [x] **Spitze Form:** `MEDALLION_PARTS.kind` um `arch` erweitern (vorhandener Bogen, auch mit Netz). Die Werte in
  `finish()` **nach** allen bisherigen `fx`-Aufrufen würfeln, sonst ändern sich alte Muster.
- [x] **Anhänger an der Spitze:** Er hängt heute an der Bandunterkante und schwebt deshalb frei unter dem Mittelstück.
  Zeigt das Mittelstück nach unten und liegen darunter nur Girlanden, soll er an dessen Spitze beginnen. Das ändert alte
  „Spitze“-Bänder mit Mittelstück.
- [x] **Anhänger Feder**, möglichst mit `drawFeather()` aus `feather.js`. Nur in `MEDALLION_PARTS.pendant`, nicht in den
  Würfel aufnehmen.

**Fertig, wenn:** ein Band wie in F mit regelmäßigen Seiten und spitzem Mittelstück entsteht.

## Stufe 5: Rosette und Blumenspitze

- [x] **Motiv `rosette`** (`garter.js`): volle Blüte in Aufsicht mit 2 bis 3 Blattkränzen. Verdeckte Linien wie beim
  Mandala über die Hüllkurve weglassen, hier über den vollen Kreis. Mit breiten Blättern eine Blume (E), mit Ringen und
  Strahlen eine Sonnenscheibe (G).
- [x] **Netzgrund** als Feld der Rosette: `hatchIn()` mit der Blütenkontur als Loch, plus etwas Abstand zur Kontur.
- [x] **Bogenkante** unten mit Innenbögen und kurzen Fransen.
- [x] Auswahl im Stil „Strumpfband“ oder eigener Stil: erst nach den ersten Ergebnissen entscheiden.

**Fertig, wenn:** E bei 550 mm Länge und 0,4 mm Linie lesbar bleibt und kein Netz zuläuft.

## Nebenher: fertige Vorlagen

Je Gruppe ein abgestimmtes Band als Startpunkt, gespeichert im vorhandenen Baukasten-Format. Jede Stufe liefert die
Vorlagen für ihre Gruppen mit. Sie sind zugleich der Beleg, dass die Stufe ihr Ziel erreicht. In der App reicht eine
Reihe Knöpfe beim Stil „Strumpfband“.

## Zurückgestellt

- Punktgröße der Girlande und dünne Linie statt Punkten: erst wenn sie wirklich fehlen.
- Schlüssel-Anhänger: kommt nur in einem Motiv vor.
- Neue Formen im Form-Editor: nachziehen, wenn die Regler im Baukasten nicht reichen.

## Nicht geplant

- Graue Verläufe. Ersatz ist die vorhandene Option „Dotwork“.
- Bänder, bei denen jede Stelle anders aussieht. Das widerspricht dem Kachelprinzip.

## Prüfung (nach jeder Stufe)

1. **Alte Muster.** Vor der Änderung und danach ausführen, jeweils in einen anderen, leeren Zielordner:

   ```bash
   ZIEL=/tmp/vorher     # danach: /tmp/nachher
   for opt in "" all; do
     rm -rf out
     for s in mehndi deco geometric antik celtic mixed lace; do npm run render -- $s 6 1 $opt; done
     npm run render -- feder 4 1
     mkdir -p "$ZIEL" && cp -r out "$ZIEL/${opt:-ohne}"
   done
   ```

   Danach `diff -r /tmp/vorher /tmp/nachher`. Erwartet ist kein Unterschied, mit zwei Ausnahmen:
   - Stufe 0: Bänder mit Punktgirlande. Andere Stile dürfen sich nicht ändern.
   - Stufe 4: „Spitze“ im Ordner `all`, nur der Anhänger.
2. **`npm run check`** läuft ohne Fehler.
3. **Naht.** Ein PNG zweimal nebeneinander legen (`magick a.png a.png +append naht.png`) und die Mitte ansehen, auch mit
   `shift`, `overlap` und ungerader Dichte.
4. **Neuer Stil.** Je einmal ohne Optionen und mit `all` in 200 mm/Dichte 8 und 550 mm/Dichte 22 rendern, PNGs ansehen.
   Außerdem „Rhythmus“, „Versatz“ und „Mittelstück“ einzeln, auch gespiegelt.
5. **Oberfläche** mit `npm run dev`, auch am Handy: neue Regler, „Zurück“, geteilter Link, gespiegelt, SVG-Export.

## Doku

Nach jeder Stufe `CLAUDE.md` (neue Dateien, Motive, Rolle `trim`, Zeilenwerte, `spill`, `npm run check`) und die
Stil-Liste in `README.md` ergänzen.
