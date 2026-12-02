# Stundenplan-Format, Version 1

Ein Stundenplan ist ein JSON-Objekt für **ein Kind bzw. eine Klasse**. Die App exportiert es als Datei
(`stundenplan-<name>.json`) oder gepackt im Link (`…#p=<code>`). Andere Programme – etwa das Familien-Dashboard –
lesen dieselbe Datei.

```json
{
  "format": "stundenplan",
  "version": 1,
  "name": "Fynn",
  "klasse": "6b",
  "farbe": "#1F9D66",
  "stunden": [
    { "nr": 1, "von": "08:00", "bis": "08:45" },
    { "nr": 2, "von": "08:45", "bis": "09:30" }
  ],
  "faecher": [
    { "id": "k3f9a2", "name": "Mathematik", "kurz": "M", "farbe": "#3A86FF", "raum": "204" }
  ],
  "woche": {
    "mo": [ { "stunde": 1, "fach": "k3f9a2" } ],
    "di": [ { "stunde": 2, "fach": "k3f9a2", "raum": "Physiksaal" } ],
    "mi": [], "do": [], "fr": []
  },
  "termine": [],
  "geaendert": "2026-12-02T20:15:00.000Z"
}
```

## Felder

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `format` | ja | immer `"stundenplan"` |
| `version` | ja | `1`. Leser lehnen höhere Versionen ab, die sie nicht kennen |
| `name` | ja | Kind oder Bezeichnung, bis 40 Zeichen |
| `klasse` | nein | z. B. `"6b"`, bis 10 Zeichen |
| `farbe` | nein | `#RRGGBB`, Farbe des Plans (z. B. Spalte im Dashboard) |
| `stunden` | ja | Stundenzeiten, aufsteigend, `nr` ab 1, Zeiten `HH:MM`; Pausen ergeben sich aus den Lücken |
| `faecher` | ja | `id` (1–16 Zeichen `A–Z a–z 0–9 _ -`), `name`, `kurz` (bis 6), `farbe` `#RRGGBB`, optional `raum` |
| `woche` | ja | je Tag `mo`…`fr` eine Liste von Einträgen: `stunde` (Nummer aus `stunden`), `fach` (ID), optional `raum` (überschreibt den Raum des Fachs) |
| `termine` | nein | Nachmittagstermine/AGs: `tag`, `von`, `bis`, `titel` (in der App noch nicht bearbeitbar) |
| `geaendert` | nein | Zeitpunkt der letzten Änderung (ISO 8601) |

**A/B-Wochen (vorgesehen):** Einträge und Termine dürfen `"ab": "A"` oder `"ab": "B"` tragen. Ohne `ab` gilt der Eintrag
jede Woche. Je Tag und Stunde gibt es höchstens einen Eintrag pro Woche (jede, A, B). Die App bearbeitet das noch nicht,
behält es aber beim Import.

## Regeln für Leser

- Unbekannte Felder ignorieren (spätere Versionen können Felder ergänzen, ohne `version` zu erhöhen).
- Einträge, die auf unbekannte Fächer oder Stunden zeigen, ignorieren.
- Texte nur als Text anzeigen, nie als HTML – Pläne kommen über geteilte Links von anderen.

## Link

`#p=` gefolgt von `z` + base64url(deflate-raw(JSON)) oder – für Browser ohne `CompressionStream` – `j` + base64url(JSON).
Der Teil hinter `#` wird nie an einen Server geschickt.
