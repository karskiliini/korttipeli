// iOS:n String Catalog sisältää moottorin Msg-mallit (eng.*) täsmälleen samoina kuin engine/src/i18n/msg-fi.ts ja msg-en.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENG_EN, ENG_FI } from '../../engine/src/index.ts';

interface Unit { stringUnit?: { value: string } }
const catalog = JSON.parse(
  readFileSync(new URL('../../ios/KorttipeliKit/Sources/KorttipeliUI/Resources/Localizable.xcstrings', import.meta.url), 'utf8'),
) as { strings: Record<string, { localizations?: Record<string, Unit> }> };

describe('iOS String Catalog vs moottorin Msg-sanakirjat', () => {
  it('jokainen msg-fi.ts-avain löytyy katalogista samalla suomenkielisellä tekstillä', () => {
    for (const [key, text] of Object.entries(ENG_FI)) {
      expect(catalog.strings[key]?.localizations?.fi?.stringUnit?.value, key).toBe(text);
    }
  });

  it('jokainen msg-en.ts-avain löytyy katalogista samalla englanninkielisellä tekstillä', () => {
    for (const [key, text] of Object.entries(ENG_EN)) {
      expect(catalog.strings[key]?.localizations?.en?.stringUnit?.value, key).toBe(text);
    }
  });

  it('katalogissa ei ole ylimääräisiä eng.*-avaimia', () => {
    const known = new Set([...Object.keys(ENG_FI), ...Object.keys(ENG_EN)]);
    for (const key of Object.keys(catalog.strings)) if (key.startsWith('eng.')) expect(known.has(key), key).toBe(true);
  });
});
