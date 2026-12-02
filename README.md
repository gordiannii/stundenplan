# Stundenplan

Stundenplan fürs Schulkind erstellen – mit Fächer-Bausteinen zum Antippen oder Ziehen, offline auf dem Handy,
ohne Anmeldung. Teilen per Link (z. B. in der Klassen-WhatsApp-Gruppe): Wer ihn öffnet, bekommt eine eigene Kopie.

**App:** https://gordiannii.github.io/stundenplan/

## So geht's

1. **Fächer anlegen:** „Typische Fächer wählen“ (bayerisches Gymnasium) oder „+ Fach“. Langes Drücken auf ein Fach:
   Name, Kürzel, Farbe, Raum ändern oder löschen.
2. **Stunden belegen:** Fach antippen, dann beliebig viele Stunden antippen (nochmal aufs Fach: fertig).
   Oder das Fach auf eine Stunde ziehen. Belegte Stunden lassen sich verschieben (am Handy kurz halten, dann ziehen)
   oder aus dem Raster ziehen, um sie zu leeren. Antippen einer belegten Stunde: eigener Raum oder leeren.
3. **Einstellungen (⚙︎):** Name, Klasse, Farbe und Stundenzeiten (Vorgabe: 9 Stunden von 8 bis 16 Uhr mit Pausen).
4. **Teilen:** Link teilen, als Datei speichern, Link oder Datei importieren. Mehrere Pläne (Geschwister) über das
   Auswahlfeld oben, „+“ legt einen neuen an.

Fast alles lässt sich mit „Rückgängig“ zurücknehmen (auch Strg+Z).

## Datenschutz

Die Pläne bleiben im Browser des Geräts (`localStorage`). Es gibt keinen Server, kein Konto, kein Tracking.
Ein geteilter Link enthält den Plan selbst hinter `#` – dieser Teil wird nie an einen Server übertragen,
auch nicht an GitHub. Wer den Link hat, kann den Plan lesen; also nur an Leute schicken, die ihn sehen sollen.

## Für Entwickler

- Kein Build-Schritt, keine Pakete: `index.html`, `app.js` (Oberfläche), `plan.js` (Datenmodell),
  `share.js` (Link/Datei), `sw.js` (offline). Alle Pfade relativ – läuft unter `/stundenplan/` wie unter einer eigenen Domain.
- Datenformat: [FORMAT.md](FORMAT.md) – das lesen auch andere Programme, z. B. ein Familien-Dashboard.
- Tests: `npm test` (Node 20+, nutzt nur eingebaute Module).
- Lokal: `python3 -m http.server` im übergeordneten Ordner, dann `http://localhost:8000/stundenplan/`.
- Veröffentlichung: GitHub Pages aus `main` (Root). Neue Dateien, die offline gebraucht werden, in `sw.js` (`SHELL`)
  eintragen und bei Änderungen `CACHE` hochzählen.
