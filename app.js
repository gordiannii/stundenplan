// Stundenplan-App: Pläne liegen nur im Browser (localStorage). Teilen per Link (#p=…) oder JSON-Datei.

import {
  TAGE, TAG_NAMEN, TAG_KURZ, FARBEN, leererPlan, normalize, pausen, eintrag, setze, loescheFach,
  setzeStunden, standardStunden, kuerzelVorschlag, neueId,
} from './plan.js';
import { kodiere, dekodiere, ausDatei, alsDatei } from './share.js';

const $ = (id) => document.getElementById(id);
const KEY = 'stundenplan.v1';

function el(tag, attrs = {}, ...kinder) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style') n.setAttribute('style', v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kinder.flat()) if (c != null && c !== false) n.append(c);
  return n;
}

// ---------- Speicher ----------

let zustand = { plaene: [], aktiv: null };

function laden() {
  try {
    const roh = JSON.parse(localStorage.getItem(KEY));
    const plaene = (roh?.plaene ?? []).map((p) => {
      try {
        return normalize(p);
      } catch {
        return null;
      }
    }).filter(Boolean);
    if (plaene.length) zustand = { plaene, aktiv: plaene.some((p) => p.id === roh.aktiv) ? roh.aktiv : plaene[0].id };
  } catch {
    // leer oder gesperrt: frisch anfangen
  }
  if (!zustand.plaene.length) {
    const p = leererPlan('Mein Stundenplan');
    zustand = { plaene: [p], aktiv: p.id };
  }
}

function speichern() {
  try {
    localStorage.setItem(KEY, JSON.stringify(zustand));
  } catch {
    meldung('Speichern im Browser ging nicht – bitte den Plan als Datei sichern.');
  }
}

const plan = () => zustand.plaene.find((p) => p.id === zustand.aktiv);

// ---------- Rückgängig ----------

let rueck = null;
function merken() {
  rueck = JSON.stringify(zustand);
}
function rueckgaengig() {
  if (!rueck) return;
  zustand = JSON.parse(rueck);
  rueck = null;
  speichern();
  alles();
  meldung('Rückgängig gemacht');
}

let toastTimer;
function meldung(text, mitRueck = false) {
  $('toast-text').textContent = text;
  $('toast-undo').hidden = !mitRueck;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), mitRueck ? 6000 : 2500);
}
$('toast-undo').addEventListener('click', () => {
  $('toast').hidden = true;
  rueckgaengig();
});

/** Änderung am aktiven Plan: vorher merken (für Rückgängig), danach speichern und neu zeichnen. */
function aendern(fn, text = null) {
  merken();
  fn(plan());
  plan().geaendert = new Date().toISOString();
  speichern();
  alles();
  if (text) meldung(text, true);
}

// ---------- Auswahl (Fach antippen, dann Stunde antippen) ----------

let auswahl = null;
function waehle(id) {
  auswahl = auswahl === id ? null : id;
  document.body.classList.toggle('waehlt', !!auswahl);
  zeichneChips();
}

// ---------- Zeichnen ----------

const fach = (id) => plan().faecher.find((f) => f.id === id);

function zeichneKopf() {
  const sel = $('plan-select');
  sel.replaceChildren(...zustand.plaene.map((p) =>
    el('option', { value: p.id, selected: p.id === zustand.aktiv }, p.klasse ? `${p.name} · ${p.klasse}` : p.name)));
  document.title = `${plan().name} · Stundenplan`;
}

function zeichneChips() {
  const p = plan();
  const box = $('chips');
  if (!p.faecher.length) {
    box.replaceChildren(el('div', { class: 'leer-start' },
      'Noch keine Fächer.',
      el('button', { type: 'button', class: 'primary small', onclick: typischeFaecher }, 'Typische Fächer wählen'),
      el('button', { type: 'button', class: 'small', onclick: () => fachDialog() }, 'Eigenes Fach')));
    $('faecher-hinweis').textContent = 'Leg zuerst die Fächer an.';
    return;
  }
  $('faecher-hinweis').textContent = auswahl
    ? `„${fach(auswahl)?.name}“: jetzt Stunden antippen. Nochmal tippen beendet.`
    : 'Fach antippen, dann Stunden antippen – oder ziehen. Langes Drücken: bearbeiten.';
  box.replaceChildren(...p.faecher.map((f) => {
    const chip = el('button', {
      type: 'button',
      class: 'chip',
      style: `--c:${f.farbe}`,
      'aria-pressed': String(auswahl === f.id),
      'data-fach': f.id,
      title: `${f.name}${f.raum ? ` · Raum ${f.raum}` : ''}`,
    }, el('span', { class: 'kurz' }, f.kurz), f.name);
    ziehbar(chip, { fach: f.id }, {
      tippen: () => waehle(f.id),
      lang: () => fachDialog(f),
    });
    return chip;
  }));
}

const heuteTag = () => TAGE[new Date().getDay() - 1] ?? null;

function zeichneRaster() {
  const p = plan();
  const heute = heuteTag();
  const r = $('raster');
  const kinder = [el('div', {})];
  for (const t of TAGE) kinder.push(el('div', { class: `kopf-zelle${t === heute ? ' heute' : ''}`, role: 'columnheader', title: TAG_NAMEN[t] }, TAG_KURZ[t]));
  const ps = pausen(p.stunden);
  for (const s of p.stunden) {
    kinder.push(el('div', { class: 'zeit' }, el('b', {}, `${s.nr}.`), s.von));
    for (const t of TAGE) {
      const e = eintrag(p, t, s.nr);
      const f = e && fach(e.fach);
      const z = el('button', {
        type: 'button',
        class: `zelle${f ? ' voll' : ''}${t === heute ? ' heute' : ''}`,
        style: f ? `--c:${f.farbe}` : null,
        'data-tag': t,
        'data-stunde': s.nr,
        'aria-label': `${TAG_NAMEN[t]}, ${s.nr}. Stunde${f ? `: ${f.name}` : ': frei'}`,
      }, f ? [
        el('span', { class: 'k' }, f.kurz),
        el('span', { class: 'n' }, f.name),
        (e.raum || f.raum) ? el('span', { class: 'r' }, e.raum || f.raum) : null,
      ] : null);
      if (f) {
        ziehbar(z, { fach: f.id, von: { tag: t, stunde: s.nr } }, { tippen: () => zelleTippen(t, s.nr) });
      } else {
        z.addEventListener('click', () => zelleTippen(t, s.nr));
      }
      kinder.push(z);
    }
    const pause = ps.find((x) => x.nachStunde === s.nr);
    if (pause) kinder.push(el('div', { class: 'pause' }, pause.minuten >= 30 ? `Mittag · ${pause.minuten} min` : `Pause · ${pause.minuten} min`));
  }
  r.replaceChildren(...kinder);
}

function alles() {
  zeichneKopf();
  zeichneChips();
  zeichneRaster();
}

// ---------- Stunden antippen ----------

function zelleTippen(tag, stunde) {
  if (auswahl) {
    const vorher = eintrag(plan(), tag, stunde);
    if (vorher?.fach === auswahl) {
      aendern((p) => setze(p, tag, stunde, null));
      return;
    }
    aendern((p) => setze(p, tag, stunde, auswahl));
    return;
  }
  const e = eintrag(plan(), tag, stunde);
  if (!e) {
    meldung('Erst oben ein Fach antippen, dann die Stunde.');
    return;
  }
  stundeDialog(tag, stunde, e);
}

// ---------- Ziehen (Maus, Stift und Finger über Pointer-Ereignisse) ----------

/**
 * Macht ein Element ziehbar. Kurzes Tippen → `tippen`, langes Drücken (0,5 s) → `lang`,
 * Ziehen auf eine Stunde → dort ablegen; eine Stunde aus dem Raster gezogen → leeren.
 */
function ziehbar(node, daten, { tippen, lang }) {
  node.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const start = { x: ev.clientX, y: ev.clientY };
    let geist = null;
    let ziel = null;
    let fertig = false;
    // Finger im Raster: erst nach kurzem Halten ziehen, damit Wischen weiter scrollt
    const finger = ev.pointerType === 'touch' && daten.von;
    let bereit = !finger;
    const langTimer = setTimeout(() => {
      if (finger) {
        bereit = true;
        navigator.vibrate?.(15);
      } else if (lang && !geist) {
        fertig = true;
        aufraeumen();
        lang();
      }
    }, finger ? 300 : 500);
    if (!finger) node.setPointerCapture(ev.pointerId);

    const bewegen = (e) => {
      const weit = Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8;
      if (!geist && weit) {
        if (!bereit) return aufraeumen(); // Finger wischt: scrollen lassen
        clearTimeout(langTimer);
        if (finger) node.setPointerCapture(e.pointerId);
        const f = fach(daten.fach);
        geist = el('div', { class: 'chip geist', style: `--c:${f.farbe}` }, el('span', { class: 'kurz' }, f.kurz), f.name);
        document.body.append(geist);
        document.body.classList.add('zieht');
      }
      if (!geist) return;
      e.preventDefault();
      geist.style.left = `${e.clientX}px`;
      geist.style.top = `${e.clientY}px`;
      const unter = document.elementFromPoint(e.clientX, e.clientY)?.closest('.zelle');
      if (unter !== ziel) {
        ziel?.classList.remove('ziel');
        ziel = unter;
        ziel?.classList.add('ziel');
      }
    };
    const loslassen = () => {
      clearTimeout(langTimer);
      if (fertig) return;
      fertig = true;
      const warGezogen = !!geist;
      const z = ziel;
      aufraeumen();
      if (!warGezogen) {
        tippen?.();
        return;
      }
      const von = daten.von;
      if (z) {
        const tag = z.dataset.tag;
        const stunde = Number(z.dataset.stunde);
        if (von && von.tag === tag && von.stunde === stunde) return;
        aendern((p) => {
          if (von) setze(p, von.tag, von.stunde, null); // verschieben
          setze(p, tag, stunde, daten.fach);
        });
      } else if (von) {
        aendern((p) => setze(p, von.tag, von.stunde, null), `${fach(daten.fach).name} entfernt`);
      }
    };
    function aufraeumen() {
      clearTimeout(langTimer);
      node.removeEventListener('pointermove', bewegen);
      node.removeEventListener('pointerup', loslassen);
      node.removeEventListener('pointercancel', abbrechen);
      ziel?.classList.remove('ziel');
      geist?.remove();
      geist = null;
      document.body.classList.remove('zieht');
    }
    function abbrechen() {
      fertig = true;
      aufraeumen();
    }
    node.addEventListener('pointermove', bewegen);
    node.addEventListener('pointerup', loslassen);
    node.addEventListener('pointercancel', abbrechen);
  });
  node.addEventListener('contextmenu', (e) => e.preventDefault());
  // Tastatur: Enter/Leertaste wie Tippen
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tippen?.();
    }
  });
}

// ---------- Dialoge ----------

function farbwahl(box, aktuell, beiWahl) {
  const legend = box.querySelector('legend');
  box.replaceChildren(legend, ...FARBEN.map((c) => el('button', {
    type: 'button',
    class: 'farbe',
    style: `background:${c}`,
    'aria-label': `Farbe ${c}`,
    'aria-pressed': String(c === aktuell),
    onclick: (e) => {
      box.querySelectorAll('.farbe').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      beiWahl(c);
    },
  })));
}

function fachDialog(f = null) {
  const dlg = $('dlg-fach');
  const p = plan();
  let farbe = f?.farbe ?? FARBEN[p.faecher.length % FARBEN.length];
  let kurzVonHand = !!f;
  $('fach-titel').textContent = f ? 'Fach bearbeiten' : 'Neues Fach';
  $('fach-name').value = f?.name ?? '';
  $('fach-kurz').value = f?.kurz ?? '';
  $('fach-raum').value = f?.raum ?? '';
  $('fach-loeschen').hidden = !f;
  farbwahl($('fach-farben'), farbe, (c) => (farbe = c));
  $('fach-name').oninput = () => {
    if (!kurzVonHand) $('fach-kurz').value = kuerzelVorschlag($('fach-name').value, p.faecher.map((x) => x.kurz));
  };
  $('fach-kurz').oninput = () => (kurzVonHand = true);
  $('fach-loeschen').onclick = () => {
    dlg.close('abbrechen');
    aendern((pl) => loescheFach(pl, f.id), `„${f.name}“ gelöscht`);
    if (auswahl === f.id) waehle(null);
  };
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    const name = $('fach-name').value.trim();
    if (!name) return;
    const daten = {
      name,
      kurz: $('fach-kurz').value.trim() || kuerzelVorschlag(name, p.faecher.map((x) => x.kurz)),
      farbe,
      ...($('fach-raum').value.trim() ? { raum: $('fach-raum').value.trim() } : {}),
    };
    aendern((pl) => {
      if (f) Object.assign(pl.faecher.find((x) => x.id === f.id), daten, daten.raum ? {} : { raum: undefined });
      else pl.faecher.push({ id: neueId(), ...daten });
      pl.faecher.forEach((x) => x.raum === undefined && delete x.raum);
    });
  };
  dlg.returnValue = '';
  dlg.showModal();
  if (!f) $('fach-name').focus();
}

const TYPISCH = [
  ['Deutsch', '#E4572E'], ['Mathematik', '#3A86FF'], ['Englisch', '#C2185B'], ['Latein', '#8D6E63'],
  ['Französisch', '#7B2CBF'], ['Biologie', '#8AB17D'], ['Natur und Technik', '#2A9D8F'], ['Physik', '#4361EE'],
  ['Chemie', '#F3A712'], ['Geographie', '#1F9D66'], ['Geschichte', '#E9C46A'], ['Wirtschaft und Recht', '#607D8B'],
  ['Religion', '#7B2CBF'], ['Ethik', '#7B2CBF'], ['Musik', '#C2185B'], ['Kunst', '#F3A712'],
  ['Sport', '#2A9D8F'], ['Informatik', '#4361EE'], ['Intensivierung', '#607D8B'], ['Klassenleiterstunde', '#8D6E63'],
];

function typischeFaecher() {
  const dlg = $('dlg-typisch');
  const vorhanden = new Set(plan().faecher.map((f) => f.name));
  $('typisch-liste').replaceChildren(...TYPISCH.filter(([n]) => !vorhanden.has(n)).map(([n, c]) =>
    el('label', {}, el('input', { type: 'checkbox', value: n, 'data-farbe': c }), n)));
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    const neu = [...$('typisch-liste').querySelectorAll('input:checked')];
    if (!neu.length) return;
    aendern((p) => {
      for (const i of neu) {
        p.faecher.push({ id: neueId(), name: i.value, kurz: kuerzelVorschlag(i.value, p.faecher.map((x) => x.kurz)), farbe: i.dataset.farbe });
      }
    });
  };
  dlg.returnValue = '';
  dlg.showModal();
}

function stundeDialog(tag, stunde, e) {
  const dlg = $('dlg-stunde');
  const f = fach(e.fach);
  const s = plan().stunden.find((x) => x.nr === stunde);
  $('stunde-titel').textContent = `${TAG_NAMEN[tag]}, ${stunde}. Stunde (${s.von}–${s.bis})`;
  $('stunde-fach').textContent = f.name;
  $('stunde-raum').value = e.raum ?? '';
  $('stunde-raum').placeholder = f.raum ? `wie beim Fach: ${f.raum}` : 'z. B. Turnhalle';
  $('stunde-leeren').onclick = () => {
    dlg.close('abbrechen');
    aendern((p) => setze(p, tag, stunde, null), `${f.name} entfernt`);
  };
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    const raum = $('stunde-raum').value.trim();
    aendern((p) => {
      const x = p.woche[tag].find((y) => y.stunde === stunde && !y.ab);
      if (!x) return;
      if (raum && raum !== f.raum) x.raum = raum;
      else delete x.raum;
    });
  };
  dlg.returnValue = '';
  dlg.showModal();
}

function einstellungen() {
  const dlg = $('dlg-einst');
  const p = plan();
  let farbe = p.farbe;
  let stunden = p.stunden.map((s) => ({ ...s }));
  $('einst-name').value = p.name;
  $('einst-klasse').value = p.klasse;
  farbwahl($('einst-farben'), farbe, (c) => (farbe = c));

  function zeichneStunden() {
    $('einst-stunden').replaceChildren(...stunden.map((s, i) => el('div', { class: 'stunde-zeile' },
      el('b', {}, `${i + 1}.`),
      el('input', { type: 'time', value: s.von, 'aria-label': `${i + 1}. Stunde von`, oninput: (e) => (s.von = e.target.value) }),
      el('span', {}, '–'),
      el('input', { type: 'time', value: s.bis, 'aria-label': `${i + 1}. Stunde bis`, oninput: (e) => (s.bis = e.target.value) }),
      el('button', {
        type: 'button', class: 'small ghost', 'aria-label': `${i + 1}. Stunde entfernen`,
        onclick: () => {
          stunden.splice(i, 1);
          zeichneStunden();
        },
      }, '✕'))));
  }
  zeichneStunden();
  $('einst-stunde-plus').onclick = () => {
    const letzte = stunden.at(-1);
    const [h, m] = (letzte?.bis ?? '07:15').split(':').map(Number);
    const plus = (min) => {
      const t = h * 60 + m + min;
      return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    };
    stunden.push({ nr: stunden.length + 1, von: plus(0), bis: plus(45) });
    zeichneStunden();
  };
  $('einst-standard').onclick = () => {
    stunden = standardStunden();
    zeichneStunden();
  };
  $('einst-loeschen').textContent = 'Plan löschen';
  $('einst-loeschen').onclick = () => {
    if ($('einst-loeschen').dataset.sicher !== '1') {
      $('einst-loeschen').dataset.sicher = '1';
      $('einst-loeschen').textContent = 'Wirklich löschen?';
      return;
    }
    delete $('einst-loeschen').dataset.sicher;
    dlg.close('abbrechen');
    merken();
    zustand.plaene = zustand.plaene.filter((x) => x.id !== p.id);
    if (!zustand.plaene.length) zustand.plaene.push(leererPlan('Mein Stundenplan'));
    zustand.aktiv = zustand.plaene[0].id;
    speichern();
    alles();
    meldung(`„${p.name}“ gelöscht`, true);
  };
  dlg.onclose = () => {
    delete $('einst-loeschen').dataset.sicher;
    if (dlg.returnValue !== 'ok') return;
    const vorher = p.stunden.length;
    aendern((pl) => {
      pl.name = $('einst-name').value.trim() || pl.name;
      pl.klasse = $('einst-klasse').value.trim();
      pl.farbe = farbe;
      try {
        setzeStunden(pl, stunden);
      } catch {
        meldung('Die Stundenzeiten waren ungültig und wurden nicht übernommen.');
      }
    });
    if (plan().stunden.length < vorher) meldung('Gespeichert – Stunden ohne Zeit wurden entfernt.', true);
  };
  dlg.returnValue = '';
  dlg.showModal();
}

// ---------- Teilen, Export, Import ----------

const basisUrl = () => location.href.split('#')[0].split('?')[0];

async function linkTeilen() {
  const p = plan();
  const url = `${basisUrl()}#p=${await kodiere(p)}`;
  const titel = `Stundenplan ${p.name}${p.klasse ? ` (${p.klasse})` : ''}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: titel, text: `${titel} – antippen zum Übernehmen:`, url });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    meldung('Link kopiert – jetzt z. B. in WhatsApp einfügen.');
  } catch {
    $('import-link').value = url;
    meldung('Link steht im Feld „Link einfügen“ – dort markieren und kopieren.');
  }
}

function dateiSpeichern() {
  const p = plan();
  const name = `stundenplan-${(p.name + (p.klasse ? `-${p.klasse}` : '')).toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '')}.json`;
  const a = el('a', { href: URL.createObjectURL(new Blob([alsDatei(p)], { type: 'application/json' })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function importFehler(text) {
  $('import-fehler').textContent = text;
  $('import-fehler').hidden = !text;
}

/** Vorschau und Übernahme eines Plans aus Link oder Datei. */
function uebernehmen(neu) {
  const dlg = $('dlg-import');
  const belegt = neu.woche ? Object.values(neu.woche).reduce((n, l) => n + l.length, 0) : 0;
  const gleich = zustand.plaene.find((p) => p.name === neu.name && p.klasse === neu.klasse);
  $('import-info').textContent =
    `„${neu.name}${neu.klasse ? ` (${neu.klasse})` : ''}“ mit ${neu.faecher.length} Fächern und ${belegt} Stunden.` +
    (gleich ? ' Einen Plan mit diesem Namen gibt es schon.' : '');
  $('import-ersetzen').hidden = !gleich;
  dlg.onclose = () => {
    if (dlg.returnValue !== 'neu' && dlg.returnValue !== 'ersetzen') return;
    merken();
    if (dlg.returnValue === 'ersetzen') {
      neu.id = gleich.id;
      zustand.plaene = zustand.plaene.map((p) => (p.id === gleich.id ? neu : p));
    } else {
      neu.id = neueId();
      // Erster Start ohne eigene Eingaben: den leeren Startplan ersetzen
      const leerStart = zustand.plaene.length === 1 && !zustand.plaene[0].faecher.length;
      zustand.plaene = leerStart ? [neu] : [...zustand.plaene, neu];
    }
    zustand.aktiv = neu.id;
    speichern();
    alles();
    $('dlg-teilen').close();
    meldung(`„${neu.name}“ übernommen`, true);
  };
  dlg.returnValue = '';
  dlg.showModal();
}

async function ausLink(text) {
  importFehler('');
  const teil = String(text).includes('#') ? String(text).slice(String(text).indexOf('#')) : String(text);
  try {
    uebernehmen(await dekodiere(teil));
  } catch (e) {
    importFehler(e.message);
  }
}

// ---------- Start ----------

$('plan-select').addEventListener('change', (e) => {
  zustand.aktiv = e.target.value;
  auswahl = null;
  document.body.classList.remove('waehlt');
  speichern();
  alles();
});
$('plan-neu').addEventListener('click', () => {
  merken();
  const p = leererPlan(`Plan ${zustand.plaene.length + 1}`);
  zustand.plaene.push(p);
  zustand.aktiv = p.id;
  speichern();
  alles();
  einstellungen();
});
$('fach-neu').addEventListener('click', () => fachDialog());
$('btn-einstellungen').addEventListener('click', einstellungen);
$('btn-teilen').addEventListener('click', () => {
  importFehler('');
  $('import-link').value = '';
  $('dlg-teilen').showModal();
});
$('teilen-link').addEventListener('click', linkTeilen);
$('teilen-datei').addEventListener('click', dateiSpeichern);
$('import-link-ok').addEventListener('click', () => ausLink($('import-link').value));
$('import-datei').addEventListener('change', async (e) => {
  importFehler('');
  const datei = e.target.files?.[0];
  e.target.value = '';
  if (!datei) return;
  try {
    uebernehmen(ausDatei(await datei.text()));
  } catch (err) {
    importFehler(err.message);
  }
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.target.closest('input')) {
    e.preventDefault();
    rueckgaengig();
  }
  if (e.key === 'Escape' && auswahl) waehle(null);
});

laden();
alles();

// Geteilter Link: #p=… → Vorschau, danach die Adresse wieder säubern
if (location.hash.startsWith('#p=')) {
  const teil = location.hash;
  history.replaceState(null, '', basisUrl());
  dekodiere(teil).then(uebernehmen).catch((e) => meldung(e.message));
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
