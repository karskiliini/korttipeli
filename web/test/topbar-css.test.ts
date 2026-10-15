import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

describe('yläpalkki kapealla näytöllä (visuaalisen tarkistuksen löydös: lobby 390 px leveällä levisi 580 px leveäksi)', () => {
  it('<= 600 px: .topbar ja .who rivittyvät', () => {
    const block = /@media \(max-width: 600px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(block).toMatch(/\.topbar, \.topbar \.who \{ flex-wrap: wrap; \}/);
  });
});
