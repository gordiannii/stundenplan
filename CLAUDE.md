# Stundenplan – Arbeitsregeln

Offline-PWA zum Erstellen und Teilen von Stundenplänen, Betreiber: Falk / FMCreators. Öffentliches Repo,
veröffentlicht über GitHub Pages aus `main`. Details: `README.md`, Datenformat: `FORMAT.md`.

## Sprache und Stil
- Oberfläche, Texte, Kommentare und Commit-Nachrichten auf **Deutsch**, Du-Form.
- Kein Build-Schritt, keine Bibliotheken: ES-Module, wie sie sind. Alle Pfade **relativ** (Pages-Unterordner).
- Groß und einfach bedienbar am Handy (Kinder, Eltern); alles mit Antippen erreichbar, Ziehen ist Zusatz.

## Daten
- Kein Server, kein Konto: Pläne nur im Browser, Teilen nur per Link-Fragment (`#p=`) oder Datei.
- `FORMAT.md` ist der Vertrag mit anderen Programmen (Familien-Dashboard). Änderungen abwärtskompatibel;
  sonst `version` erhöhen und Import älterer Versionen behalten.
- Importierte Pläne sind fremde Daten: nur über `normalize()` übernehmen, nur als Text anzeigen (kein innerHTML).

## Ablauf
- Claude arbeitet in einem eigenen Zweig und öffnet einen Pull Request gegen `main`; vorher `git pull`.
- Vor jedem Commit: `npm test`; Oberflächenänderungen im Browser prüfen (Playwright, Handy und Desktop).
- Bei Änderungen an ausgelieferten Dateien `CACHE` in `sw.js` hochzählen.
