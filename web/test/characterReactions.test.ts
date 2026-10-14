import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AVATAR_IDS } from '@korttipeli/protocol';
import { CHARACTER_REACTIONS } from '../src/game/reactions.ts';

const swiftDir = new URL('../../ios/KorttipeliKit/Sources/KorttipeliUI/', import.meta.url);
const swift = readFileSync(new URL('CharacterReactions.swift', swiftDir), 'utf8');
const catalog = JSON.parse(readFileSync(new URL('Resources/Localizable.xcstrings', swiftDir), 'utf8')) as {
  strings: Record<string, { localizations?: Record<string, unknown> }>;
};

const ROW = /"([a-z-]+)": CharacterReactionPair\(win: r\(\.(\w+), \.(emoji|text)\("([^"]+)"\)\), lose: r\(\.(\w+), \.(emoji|text)\("([^"]+)"\)\)\)/g;
const rows = [...swift.matchAll(ROW)].map((m) => ({
  id: m[1],
  win: { motion: m[2], [m[3]]: m[4] },
  lose: { motion: m[5], [m[6]]: m[7] },
}));

describe('iOS:n hahmoreaktiotaulukko vs. protokolla ja web', () => {
  it('iOS-taulukon id:t vastaavat protokollan AVATAR_IDS:ää', () => {
    expect(rows.map((r) => r.id).sort()).toEqual([...AVATAR_IDS].sort());
    // Kaikki taulukon rivit tunnistettiin (ei jäänyt jäsentämättä)
    expect((swift.match(/CharacterReactionPair\(win:/g) ?? []).length).toBe(rows.length);
  });
  it('iOS- ja web-taulukon sisältö on sama', () => {
    for (const r of rows) expect(CHARACTER_REACTIONS[r.id], r.id).toEqual({ win: r.win, lose: r.lose });
  });
  it('iOS:n kuplatekstit on käännetty String Catalogissa (en)', () => {
    const texts = [...swift.matchAll(/\.text\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) expect(catalog.strings[t]?.localizations?.en, t).toBeTruthy();
  });
});
