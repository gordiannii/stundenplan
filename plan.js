// Stundenplan – Datenmodell, Format „stundenplan“ Version 1 (Beschreibung: FORMAT.md)
//
// Alles hier ist reine Logik ohne DOM, damit es im Browser und in Node-Tests gleich läuft.
// Importierte Pläne kommen von Fremden (geteilte Links): normalize() lässt nur bekannte Felder in
// erlaubter Form durch und kürzt alles Übrige. Angezeigt wird ohnehin nur als Text, nie als HTML.

export const FORMAT = 'stundenplan';
export const VERSION = 1;
export const TAGE = ['mo', 'di', 'mi', 'do', 'fr'];
export const TAG_NAMEN = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag' };
export const TAG_KURZ = { mo: 'Mo', di: 'Di', mi: 'Mi', do: 'Do', fr: 'Fr' };

export const FARBEN = [
  '#E4572E', '#F3A712', '#E9C46A', '#8AB17D', '#2A9D8F', '#1F9D66',
  '#3A86FF', '#4361EE', '#7B2CBF', '#C2185B', '#8D6E63', '#607D8B',
];

const MAX = { faecher: 40, stunden: 14, text: 40, kurz: 6, raum: 12, eintraege: 6, termine: 30 };
const ZEIT_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const FARBE_RE = /^#[0-9A-Fa-f]{6}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,16}$/;

/** Übliche Stundenzeiten (Bayern, Gymnasium), 8 bis 16 Uhr mit Pausen und Mittag – frei änderbar. */
export function standardStunden() {
  return [
    ['08:00', '08:45'], ['08:45', '09:30'],
    ['09:45', '10:30'], ['10:30', '11:15'],
    ['11:30', '12:15'], ['12:15', '13:00'],
    ['13:45', '14:30'], ['14:30', '15:15'], ['15:15', '16:00'],
  ].map(([von, bis], i) => ({ nr: i + 1, von, bis }));
}

export function neueId() {
  return Math.random().toString(36).slice(2, 10);
}

export function leererPlan(name = 'Neuer Plan') {
  return {
    format: FORMAT,
    version: VERSION,
    id: neueId(),
    name,
    klasse: '',
    farbe: '#1F9D66',
    stunden: standardStunden(),
    faecher: [],
    woche: Object.fromEntries(TAGE.map((t) => [t, []])),
    termine: [],
    geaendert: new Date().toISOString(),
  };
}

/** Kürzel aus dem Namen: „Mathematik“ → „M“, „Englisch“ → „E“, „Sport (m)“ → „Sp“ bei Doppelung. */
export function kuerzelVorschlag(name, belegt = []) {
  const wort = String(name).trim().replace(/[^\p{L}\p{N} ]/gu, '');
  if (!wort) return '';
  for (let n = 1; n <= 3; n++) {
    const k = wort.slice(0, n);
    const kk = k.charAt(0).toUpperCase() + k.slice(1).toLowerCase();
    if (!belegt.includes(kk)) return kk;
  }
  return wort.slice(0, 3);
}

const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max) : '');
const minuten = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/**
 * Plan prüfen und bereinigen. Wirft Error mit verständlicher Meldung, wenn es kein Stundenplan ist.
 * Unbekannte Felder fallen weg; Einträge, die auf unbekannte Fächer oder Stunden zeigen, ebenfalls.
 */
export function normalize(input) {
  if (!input || typeof input !== 'object' || input.format !== FORMAT) throw new Error('Das ist kein Stundenplan.');
  if (!Number.isInteger(input.version) || input.version < 1) throw new Error('Unbekannte Version des Stundenplans.');
  if (input.version > VERSION) throw new Error('Dieser Stundenplan stammt aus einer neueren Version der App. Bitte die App aktualisieren.');

  const stunden = (Array.isArray(input.stunden) ? input.stunden : [])
    .filter((s) => s && ZEIT_RE.test(s.von) && ZEIT_RE.test(s.bis) && minuten(s.bis) > minuten(s.von))
    .slice(0, MAX.stunden)
    .sort((a, b) => minuten(a.von) - minuten(b.von))
    .map((s, i) => ({ nr: i + 1, von: s.von, bis: s.bis }));
  if (!stunden.length) throw new Error('Der Stundenplan hat keine gültigen Stundenzeiten.');
  // Nummern im Import können anders gezählt sein: alte Nummer → neue Nummer
  const nrNeu = new Map();
  (input.stunden ?? []).forEach((s) => {
    const neu = stunden.find((x) => x.von === s?.von && x.bis === s?.bis);
    if (neu && Number.isInteger(s.nr)) nrNeu.set(s.nr, neu.nr);
  });

  const ids = new Set();
  const faecher = (Array.isArray(input.faecher) ? input.faecher : [])
    .filter((f) => f && ID_RE.test(f.id) && !ids.has(f.id) && ids.add(f.id))
    .slice(0, MAX.faecher)
    .map((f) => ({
      id: f.id,
      name: text(f.name, MAX.text) || f.id,
      kurz: text(f.kurz, MAX.kurz) || kuerzelVorschlag(text(f.name, MAX.text) || f.id),
      farbe: FARBE_RE.test(f.farbe) ? f.farbe : FARBEN[0],
      ...(text(f.raum, MAX.raum) ? { raum: text(f.raum, MAX.raum) } : {}),
    }));
  const fachIds = new Set(faecher.map((f) => f.id));

  const woche = {};
  for (const tag of TAGE) {
    const liste = Array.isArray(input.woche?.[tag]) ? input.woche[tag] : [];
    const belegt = new Set();
    woche[tag] = liste
      .map((e) => ({ ...e, stunde: nrNeu.get(e?.stunde) ?? e?.stunde }))
      .filter((e) => e && fachIds.has(e.fach) && stunden.some((s) => s.nr === e.stunde))
      .map((e) => {
        const out = { stunde: e.stunde, fach: e.fach };
        if (text(e.raum, MAX.raum)) out.raum = text(e.raum, MAX.raum);
        if (e.ab === 'A' || e.ab === 'B') out.ab = e.ab; // A/B-Wochen: im Format vorgesehen
        return out;
      })
      // je Stunde höchstens ein Eintrag je Woche (jede, A, B)
      .filter((e) => {
        const k = `${e.stunde}|${e.ab ?? '*'}`;
        if (belegt.has(k)) return false;
        belegt.add(k);
        return true;
      })
      .sort((a, b) => a.stunde - b.stunde);
  }

  // Termine (AGs, Nachmittag): im Format vorgesehen, in der Oberfläche noch nicht bearbeitbar
  const termine = (Array.isArray(input.termine) ? input.termine : [])
    .filter((t) => t && TAGE.includes(t.tag) && ZEIT_RE.test(t.von) && ZEIT_RE.test(t.bis) && text(t.titel, MAX.text))
    .slice(0, MAX.termine)
    .map((t) => ({ tag: t.tag, von: t.von, bis: t.bis, titel: text(t.titel, MAX.text), ...(t.ab === 'A' || t.ab === 'B' ? { ab: t.ab } : {}) }));

  return {
    format: FORMAT,
    version: VERSION,
    id: ID_RE.test(input.id) ? input.id : neueId(),
    name: text(input.name, MAX.text) || 'Stundenplan',
    klasse: text(input.klasse, 10),
    farbe: FARBE_RE.test(input.farbe) ? input.farbe : '#1F9D66',
    stunden,
    faecher,
    woche,
    termine,
    geaendert: typeof input.geaendert === 'string' && !Number.isNaN(Date.parse(input.geaendert)) ? input.geaendert : new Date().toISOString(),
  };
}

/** Pausen zwischen den Stunden (für die Anzeige): [{ nachStunde, von, bis, minuten }] ab 10 Minuten. */
export function pausen(stunden) {
  const out = [];
  for (let i = 1; i < stunden.length; i++) {
    const m = minuten(stunden[i].von) - minuten(stunden[i - 1].bis);
    if (m >= 10) out.push({ nachStunde: stunden[i - 1].nr, von: stunden[i - 1].bis, bis: stunden[i].von, minuten: m });
  }
  return out;
}

/** Eintrag einer Stunde an einem Tag (A/B-Wochen: erst passende Woche, sonst „jede Woche“). */
export function eintrag(plan, tag, stunde, ab = null) {
  const liste = plan.woche[tag] ?? [];
  return (ab && liste.find((e) => e.stunde === stunde && e.ab === ab)) || liste.find((e) => e.stunde === stunde && !e.ab) || null;
}

/** Fach in eine Stunde legen (ersetzt, was dort war). */
export function setze(plan, tag, stunde, fach) {
  plan.woche[tag] = plan.woche[tag].filter((e) => !(e.stunde === stunde && !e.ab));
  if (fach) plan.woche[tag].push({ stunde, fach });
  plan.woche[tag].sort((a, b) => a.stunde - b.stunde);
  plan.geaendert = new Date().toISOString();
}

/** Fach löschen – samt allen Stunden, in denen es lag. */
export function loescheFach(plan, id) {
  plan.faecher = plan.faecher.filter((f) => f.id !== id);
  for (const tag of TAGE) plan.woche[tag] = plan.woche[tag].filter((e) => e.fach !== id);
  plan.geaendert = new Date().toISOString();
}

/** Stundenzeiten ersetzen; Einträge in weggefallenen Stunden verschwinden. */
export function setzeStunden(plan, stunden) {
  const neu = normalize({ ...plan, stunden }).stunden;
  const nrs = new Set(neu.map((s) => s.nr));
  plan.stunden = neu;
  for (const tag of TAGE) plan.woche[tag] = plan.woche[tag].filter((e) => nrs.has(e.stunde));
  plan.geaendert = new Date().toISOString();
}

/** Zum Teilen/Exportieren: ohne interne ID (der Empfänger bekommt eine eigene). */
export function exportieren(plan) {
  const { id, ...rest } = normalize(plan);
  return rest;
}
