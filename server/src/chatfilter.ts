// Chatin sanasuodatin (App Store 1.2): korvaa listan sanat tähdillä. Lista on datatiedostossa `chat-filter-words.txt`.
// Kokonaisen sanan vastaavuus, isot/pienet kirjaimet eivät merkitse; loppu-* sallii taivutusmuodot. Ei yritä tunnistaa kierrettyjä kirjoitusasuja.

import { readFileSync } from 'node:fs';

const WORD = String.raw`[\p{L}\p{N}_]`;

/** Rakentaa suodattimen sanalistasta (rivit kuten tiedostossa: kommentit `#` ja tyhjät ohitetaan). */
export function buildChatFilter(listText: string): (text: string) => string {
  const parts: string[] = [];
  for (const line of listText.split('\n')) {
    const w = line.trim().toLowerCase();
    if (w === '' || w.startsWith('#')) continue;
    const prefix = w.endsWith('*');
    const base = (prefix ? w.slice(0, -1) : w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (base === '') continue;
    parts.push(prefix ? `${base}${WORD}*` : base);
  }
  if (parts.length === 0) return (text) => text;
  const re = new RegExp(`(?<!${WORD})(?:${parts.join('|')})(?!${WORD})`, 'giu');
  return (text) => text.replace(re, (m) => '*'.repeat([...m].length));
}

let defaultFilter: ((text: string) => string) | null = null;

/** Suodattaa viestin oletussanalistalla (ladataan laiskasti). */
export function filterChat(text: string): string {
  defaultFilter ??= buildChatFilter(readFileSync(new URL('./chat-filter-words.txt', import.meta.url), 'utf8'));
  return defaultFilter(text);
}
