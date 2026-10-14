import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

describe('punaisen kurkon hylkäys: CSS (visuaalisen tarkistuksen löydökset)', () => {
  it('käsikortin nosto mahtuu .handin yläpolsterin sisään (muuten overflow leikkaa kortin)', () => {
    const pad = Number(/\.hand \{[^}]*padding: (\d+)px/.exec(css)?.[1]);
    const lifts = [...(/@keyframes rk-lift \{([^@]*?)\}\s*\n/.exec(css)?.[1] ?? '').matchAll(/translateY\(-(\d+)px\)/g)].map((m) => Number(m[1]));
    expect(pad).toBeGreaterThan(0);
    expect(lifts.length).toBeGreaterThan(0);
    for (const l of lifts) expect(l).toBeLessThanOrEqual(pad);
  });
  it('yritetty kortti ei himmene ja on naapureiden päällä', () => {
    expect(css).toMatch(/\.hand-card\.rk-try \{[^}]*z-index: 6/);
    expect(css).toMatch(/\.hand-card\.rk-try \.card \{[^}]*opacity: 1/);
  });
  it('"Ei sallittu" -banneri on avatarin yläpuolella eikä peitä sitä', () => {
    expect(css).toMatch(/\.rk-reject \{[^}]*top: -30px/);
  });
});
