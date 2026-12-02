// Teilen per Link: Plan → JSON → deflate → base64url, hinter „#p=“.
// Der Teil hinter # geht nie an einen Server (auch nicht an GitHub Pages).

import { exportieren, normalize } from './plan.js';

const b64url = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (str) => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function pipe(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

const MAX_LINK = 16_000; // so lang wird ein Plan nie; schützt vor riesigen Links beim Entpacken
const MAX_JSON = 200_000;

/** Kodiert einen Plan für den Link. Erstes Zeichen: „z“ = gepackt, „j“ = ungepackt (ältere Browser). */
export async function kodiere(plan) {
  const json = new TextEncoder().encode(JSON.stringify(exportieren(plan)));
  if (typeof CompressionStream === 'function') return 'z' + b64url(await pipe(json, new CompressionStream('deflate-raw')));
  return 'j' + b64url(json);
}

/** Liest einen Plan aus dem Link-Teil (mit oder ohne „#p=“). Wirft Error bei Unsinn. */
export async function dekodiere(teil) {
  const code = String(teil ?? '').replace(/^#?p=/, '');
  if (!code || code.length > MAX_LINK || !/^[zj][A-Za-z0-9_-]+$/.test(code)) throw new Error('Der Link enthält keinen Stundenplan.');
  let bytes;
  try {
    bytes = unb64url(code.slice(1));
    if (code[0] === 'z') {
      if (typeof DecompressionStream !== 'function') throw new Error('Dieser Browser kann den Link nicht öffnen. Bitte die Datei teilen lassen.');
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    }
  } catch (err) {
    throw err.message?.startsWith('Dieser Browser') ? err : new Error('Der Link ist beschädigt oder unvollständig.');
  }
  if (bytes.length > MAX_JSON) throw new Error('Der Link ist zu groß.');
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('Der Link ist beschädigt oder unvollständig.');
  }
  return normalize(data);
}

/** Inhalt einer JSON-Datei lesen. */
export function ausDatei(textInhalt) {
  if (textInhalt.length > MAX_JSON) throw new Error('Die Datei ist zu groß für einen Stundenplan.');
  let data;
  try {
    data = JSON.parse(textInhalt);
  } catch {
    throw new Error('Die Datei ist kein gültiges JSON.');
  }
  return normalize(data);
}

export function alsDatei(plan) {
  return JSON.stringify(exportieren(plan), null, 2) + '\n';
}
