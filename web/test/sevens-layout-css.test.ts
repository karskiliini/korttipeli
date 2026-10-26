import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Staattinen suoja Risti-seiskan asettelulle. Oikean selaimen geometriatarkistus (rajalaatikot, hover, 5 näyttökokoa):
// node web/scripts/sevens-geometry.mjs (ks. skriptin otsikko).
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

describe('Risti-seiska: pakat ja seiska eivät ole limittäin', () => {
  it('sarakkeessa on pystyväli (--sv-rowgap) eikä negatiivisia marginaaleja sivupakoilla', () => {
    expect(css).toMatch(/\.sevens-col \{[^}]*gap: var\(--sv-rowgap\)/);
    expect(css).not.toMatch(/\.sevens-side[^{]*\{[^}]*margin-(top|bottom): calc\([^}]*-1\)/);
    expect(css).not.toMatch(/\.sevens-side\.(high|low) \{[^}]*z-index/);
  });
  it('pakka ja seiska ovat virtausasettelussa ja täyttävät kortin korkeuden', () => {
    expect(css).toMatch(/\.sevens-side, \.sevens-seven \{[^}]*position: relative[^}]*height: calc\(var\(--sv-card\) \* 1\.4\)/);
  });
});

describe('käden viuhka: osoitettu kortti näkyy kokonaan', () => {
  it('hover/focus nostaa kortin päällimmäiseksi (.hand-card on position: relative)', () => {
    expect(css).toMatch(/\.hand-card \{[^}]*position: relative/);
    expect(css).toMatch(/\.hand-card:hover, \.hand-card:focus-within \{[^}]*z-index: \d+/);
  });
  it('käden alapolsteri mahduttaa kierrettyjen reunakorttien kulmat (overflow-x: auto leikkaa myös pystysuunnassa)', () => {
    const hand = /\n\.hand \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(hand).toContain('overflow-x: auto');
    expect(Number(/padding: \d+px calc\(.*\) (\d+)px/.exec(hand)?.[1])).toBeGreaterThanOrEqual(16);
  });
});
