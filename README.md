# Bandmuster-Generator

Erzeugt einzelne Pfauenfedern, Lilien, Körperformen für Hüfte, Bauch und Schlüsselbein und geometrische Ornamentbänder (Mehndi, Keltisch, Art déco, Geometrisch, Antik, Spitze, Strumpfband, Gemischt) als Tattoo-Vorlage und exportiert sie als
Schwarz-Weiß-SVG mit echten Millimetermaßen.

**Direkt im Browser ausprobieren:** https://elbym.github.io/ribbon-pattern-loop/

## Starten

```bash
npm install
npm run dev      # öffnet http://localhost:5173 – mit --host auch vom Handy im selben WLAN erreichbar
npm run build    # erzeugt dist/index.html (eine einzige Datei, läuft ohne Server)
```

## Körper

Der Reiter „Körper“ legt Stränge mit veränderlicher Breite auf eine Kurve, z. B. entlang Hüftknochen, Beckenlinie,
Schlüsselbein oder Rippenbogen. Gezeichnet wird ein Paar, links und rechts gespiegelt („Nur eine Seite“ für Einzelstücke).
Die Kurve kommt aus einer Vorlage und lässt sich in der Vorschau an den Punkten ziehen; zweimal auf die Kurve tippen teilt
sie für eine S-Form. Looks: feine Linien, breite Stränge (mit Unterbrechung, Punkten, Haken, Aussparungen), Fahne
(Federstriche), Band: das Muster aus dem Reiter „Band“ entlang der Kurve gebogen, mit spitzen, runden oder geraden Enden,
und Tribal: eine Mittellinie mit sichelförmigen Dornen oder Schlaufen, gespiegelt, versetzt oder einseitig.
Bei allen Strang-Looks (außer „Band“) kann ein Ende statt spitz auszulaufen in einem Endstück beginnen: Blüte, Lotus,
Knospe, Flamme, Locke, Punktrosette, Gabel (Geweih), Anhänger (Kette mit Kristall), Ranke (Wellenlinie mit Blättern und
Locke) oder Krone (Raute mit Tropfen und Strahl), wahlweise mit Punkten außen. Das Endstück bleibt beim Neu-Würfeln erhalten.
Bei Paaren kann am Treffpunkt der beiden Linien ein Blattfächer auf der Mittelachse sitzen (spitze Blätter oder Tropfen).
Der Look „Achse“ setzt Gruppen kleiner Ornamente senkrecht auf die Mittelachse (Nabel, Brustbein, Wirbelsäule): Tropfen,
Blätter, Rauten, Punkte, Halbmonde, Bögen, Querstriche, Tribal (Mittellinie mit gespiegelten Dornen), facettierte
Rauten, Kristalle, Ketten aus Strich und Punkt, Schalen mit Punkten und Herzen aus zwei Schlaufen, dazu Spitzen
und seitliche Ausläufer. Mit „Mitte dazu“ kommt so
eine Achse mit eigener Nummer zwischen die Hälften eines Paares; die Anfasser in der Vorschau verschieben Lücken und Lage.
Im Baukasten des Bandes gibt es dafür zusätzlich die Trennlinie „Balken mit Aussparungen“ und Punkte als Raute.
Unter der Vorschau lässt sich die Form flach auf ein eigenes Foto legen: zwei Punkte auf eine Strecke bekannter Länge
setzen (z. B. die Taille), dann stimmt die Größe; das Foto bleibt auf dem Gerät. Mitgeliefert sind Fotos für
Bauch & Hüfte (von vorn) und Hüfte seitlich.
Bauch und Hüfte sind gewölbt: Bei langen Formen stimmen die Maße der flachen Schablone nur ungefähr.

## Favoriten

„♡ Dieses Muster merken“ speichert Band oder Feder samt eigener Formen mit Vorschaubild. Die Favoriten liegen nur in diesem
Browser; für andere Geräte den Link kopieren, als dauerhafte Kopie das SVG herunterladen.

## Vorschau auf der Haut

Unter dem Muster lässt sich das Band auf Oberschenkel, Oberarm, Unterarm, Wade oder einem eigenen Foto ansehen. Eigene
Fotos bleiben im Browser und werden nicht hochgeladen. Die Vorschau ist eine Näherung, die Passform zeigt der Papierausdruck.

Fotos (zugeschnitten, [Pexels-Lizenz](https://www.pexels.com/license/)), alle aus einem Shooting von
[ROCKETMANN TEAM](https://www.pexels.com/@rocketmann-prod/): [Oberarm,
Unterarm und Oberschenkel](https://www.pexels.com/photo/woman-in-black-tank-top-and-shorts-sitting-on-the-floor-9486710/),
[Wade](https://www.pexels.com/photo/photo-of-people-s-feet-on-tiptoe-9486774/).

Körperformen (Bauch und Hüfte): zwei Fotos von Margo Evardson auf Unsplash (verkleinert,
[Unsplash-Lizenz](https://unsplash.com/license)): [Bauch & Hüfte](https://unsplash.com/photos/dJb5mbzHuZ0),
[Hüfte seitlich](https://unsplash.com/photos/yGjYQXdcSgQ).

## Bedienung

- **Neu würfeln**: neue Variante. Die Nummer daneben stellt ein Muster exakt wieder her.
- **Baukasten**: Zeile antippen und Motiv, Form, Höhe, Wiederholungen, Linienstärke, Versatz und Richtung einstellen.
  Zeilen hinzufügen, verschieben, verdoppeln, löschen. „Zurück“ (←) nimmt Schritte zurück.
  Nur im Baukasten (nicht gewürfelt) gibt es Schmuck-Motive: facettierte Rauten, Kristall-Fransen, Schalen-Bögen,
  Geweih-Zweige und Herzen mit Locken, dazu die Trennlinien „Strich-Punkt-Kette“ und „Doppellinie mit Punkten“, das
  Mittelstück „Krone“ und den Anhänger „Kette mit Kristall“. Steine mit Facetten brauchen breite Bänder (etwa ab 15 mm
  Zeilenhöhe, z. B. am Oberschenkel); kleiner werden sie einfacher gezeichnet.
- **Stil**: legt fest, welche Grundformen vorkommen.
- **Dichte**: wie oft sich das Hauptmotiv über die Länge wiederholt.
- **Verspieltheit**: mehr Zeilen, mehr Details.
- **Linienstärke** in mm.
- **Spiegeln**: Band ist oben und unten gleich.
- **Länge** in mm, z. B. Armumfang. Das Muster schließt dann nahtlos.

Im Reiter **Einzelfeder** entsteht eine einzelne, filigrane Pfauenfeder mit eigener Nummer in vier
Looks: Fließend, Ornament, Locken, Klassisch. Regler: Länge, Schwung
(Vorzeichen = Richtung), Breite der Fahne, Dichte der Äste, Größe des Auges und Linienstärke.

Im Reiter **Lilie** entsteht eine Lilie mit Stiel, Knospen und Blättern in vier Looks: Feinlinie, Schattiert
(Punktschattierung), Kontrast (schwarze Blätter) und Zweig (mehrere Blüten). „Neu würfeln“ würfelt Aufbau und Regler.
Regler: Höhe, Schwung des Stiels, Größe der Blüte, Blickwinkel (seitlich bis von vorn), Öffnung und Linienstärke;
unter **Bausteine der Lilie** lässt sich jedes Detail einzeln einstellen.

**Kegelform** biegt das Band zum Bogen, z. B. für den Oberschenkel: Umfang oben (= Länge), Umfang unten und den Abstand
der beiden Messstellen eingeben. **Drucken (A4, 1:1)** teilt die Schablone auf Seiten mit Passkreuzen auf.

Zum Drucken der Schablone bei 100 % drucken und die 50-mm-Strecke nachmessen.
