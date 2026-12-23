// Repon käytännöt jokaiselle pelille (.claude/skills/uusi-korttipeli). Uusi peli ilman sääntöjä, testejä,
// sääntöopasta tai asiakkaiden kytkentöjä kaatuu tähän.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/registry.ts';

const root = resolve(import.meta.dirname, '../../..');
const read = (path: string): string => readFileSync(resolve(root, path), 'utf8');

/** Vanhat sääntötiedostot, joiden nimi poikkeaa pelin id:stä. Uusi peli käyttää aina nimeä <id>.md. */
const RULES_FILE: Readonly<Record<string, string>> = {
  kasino: 'casino',
  laistokasino: 'laistocasino',
  ristiseiska: 'risti-seiska',
};

/** Tiedostot, joissa jokaisella pelillä on oltava oma avain (`<id>:` tai `"<id>":`). */
const KEYED_FILES = [
  'shared/protocol/src/index.ts',
  'web/src/game/ruleHints.ts',
  'ios/KorttipeliKit/Sources/KorttipeliUI/RuleHints.swift',
];

describe.each(GAMES.map((g) => g.id))('repon käytännöt: %s', (id) => {
  it('säännöt ovat tiedostossa rules/<peli>.md', () => {
    expect(existsSync(resolve(root, `rules/${RULES_FILE[id] ?? id}.md`))).toBe(true);
  });

  it('pelillä on moottoritesti', () => {
    const tests = readdirSync(resolve(root, 'engine/test/games'));
    expect(tests).toContain(`${id}.test.ts`);
  });

  it.each(['fi', 'en'])('sääntöopas on olemassa (%s)', (lang) => {
    expect(read(`engine/src/i18n/rules-${lang}.ts`)).toMatch(new RegExp(`\\b${id}\\b`));
  });

  it.each(KEYED_FILES)('kytkentä: %s', (file) => {
    expect(read(file)).toMatch(new RegExp(`(^|[\\s,{["'])${id}["']?\\s*:`, 'm'));
  });
});
