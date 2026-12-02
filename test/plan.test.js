import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leererPlan, normalize, pausen, setze, eintrag, loescheFach, setzeStunden, kuerzelVorschlag, exportieren, TAGE } from '../plan.js';
import { kodiere, dekodiere, ausDatei, alsDatei } from '../share.js';

function beispiel() {
  const p = leererPlan('Fynn');
  p.klasse = '6b';
  p.faecher.push({ id: 'm', name: 'Mathematik', kurz: 'M', farbe: '#3A86FF', raum: '204' });
  p.faecher.push({ id: 'd', name: 'Deutsch', kurz: 'D', farbe: '#E4572E' });
  setze(p, 'mo', 1, 'm');
  setze(p, 'mo', 2, 'm');
  setze(p, 'di', 3, 'd');
  return p;
}

test('Leerer Plan: Mo–Fr, 9 Stunden von 8 bis 16 Uhr', () => {
  const p = leererPlan();
  assert.deepEqual(Object.keys(p.woche), TAGE);
  assert.equal(p.stunden[0].von, '08:00');
  assert.equal(p.stunden.at(-1).bis, '16:00');
  assert.deepEqual(normalize(p).stunden, p.stunden);
});

test('Pausen werden aus den Lücken berechnet', () => {
  const ps = pausen(leererPlan().stunden);
  assert.deepEqual(ps.map((x) => [x.nachStunde, x.minuten]), [[2, 15], [4, 15], [6, 45]]);
});

test('Setzen, ersetzen, leeren, Fach löschen', () => {
  const p = beispiel();
  assert.equal(eintrag(p, 'mo', 1).fach, 'm');
  setze(p, 'mo', 1, 'd');
  assert.equal(eintrag(p, 'mo', 1).fach, 'd');
  setze(p, 'mo', 1, null);
  assert.equal(eintrag(p, 'mo', 1), null);
  loescheFach(p, 'm');
  assert.equal(eintrag(p, 'mo', 2), null);
  assert.equal(p.faecher.length, 1);
});

test('Stundenzeiten ändern entfernt Einträge in weggefallenen Stunden', () => {
  const p = beispiel();
  setzeStunden(p, p.stunden.slice(0, 2));
  assert.equal(p.stunden.length, 2);
  assert.equal(eintrag(p, 'mo', 2).fach, 'm');
  assert.equal(p.woche.di.length, 0);
});

test('Import ist streng: falsches Format, neuere Version, Unsinn wird bereinigt', () => {
  assert.throws(() => normalize({ format: 'liste' }), /kein Stundenplan/);
  assert.throws(() => normalize({ ...leererPlan(), version: 2 }), /neueren Version/);
  const p = normalize({
    ...beispiel(),
    name: '<img src=x onerror=alert(1)>' + 'x'.repeat(100),
    hacker: true,
    faecher: [{ id: 'm', name: 'Mathe', farbe: 'red; background:url(x)' }, { id: 'm', name: 'doppelt' }, { id: 'böse id', name: 'x' }],
    woche: { mo: [{ stunde: 1, fach: 'm' }, { stunde: 1, fach: 'm' }, { stunde: 99, fach: 'm' }, { stunde: 2, fach: 'gibtsnicht' }], sa: [{ stunde: 1, fach: 'm' }] },
  });
  assert.equal(p.name.length, 40, 'Text gekürzt (angezeigt wird ohnehin nur als Text)');
  assert.equal(p.hacker, undefined);
  assert.equal(p.faecher.length, 1);
  assert.equal(p.faecher[0].farbe, '#E4572E', 'ungültige Farbe ersetzt');
  assert.deepEqual(p.woche.mo, [{ stunde: 1, fach: 'm' }]);
  assert.equal(p.woche.sa, undefined);
});

test('A/B-Wochen und Termine bleiben beim Import erhalten', () => {
  const p = beispiel();
  p.woche.mi.push({ stunde: 1, fach: 'm', ab: 'A' }, { stunde: 1, fach: 'd', ab: 'B' });
  p.termine.push({ tag: 'do', von: '14:00', bis: '15:30', titel: 'Fußball-AG' });
  const n = normalize(p);
  assert.equal(eintrag(n, 'mi', 1, 'A').fach, 'm');
  assert.equal(eintrag(n, 'mi', 1, 'B').fach, 'd');
  assert.equal(n.termine[0].titel, 'Fußball-AG');
});

test('Kürzel-Vorschlag weicht Doppelungen aus', () => {
  assert.equal(kuerzelVorschlag('Mathematik'), 'M');
  assert.equal(kuerzelVorschlag('Musik', ['M']), 'Mu');
  assert.equal(kuerzelVorschlag('Sport', ['S', 'Sp']), 'Spo');
});

test('Teilen per Link: hin und zurück, kurz genug für WhatsApp', async () => {
  const p = beispiel();
  const code = await kodiere(p);
  assert.match(code, /^z[A-Za-z0-9_-]+$/);
  assert.ok(code.length < 1000, `Link-Teil ist ${code.length} Zeichen lang`);
  const zurueck = await dekodiere('#p=' + code);
  assert.deepEqual({ ...zurueck, id: 'x' }, { ...exportieren(p), id: 'x' });
});

test('Kaputte Links werden verständlich abgelehnt', async () => {
  await assert.rejects(dekodiere('#p=zAAAA'), /beschädigt/);
  await assert.rejects(dekodiere('#p=<script>'), /keinen Stundenplan/);
  await assert.rejects(dekodiere('#p=z' + 'A'.repeat(20_000)), /keinen Stundenplan/);
});

test('Datei: Export ist lesbares JSON und lässt sich wieder importieren', () => {
  const p = beispiel();
  const datei = alsDatei(p);
  assert.ok(datei.includes('"format": "stundenplan"'));
  assert.equal(JSON.parse(datei).id, undefined, 'keine interne ID in der Datei');
  assert.equal(ausDatei(datei).faecher[0].name, 'Mathematik');
  assert.throws(() => ausDatei('kein json'), /kein gültiges JSON/);
});
