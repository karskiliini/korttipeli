import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const tsx = readFileSync(new URL('../src/components/CasinoSummary.tsx', import.meta.url), 'utf8');

describe('kasinon yhteenveto: CSS (visuaalisen tarkistuksen löydökset)', () => {
  it('koholla oleva pistekortti ei peitä seuraavan rivin kortin yläkulmaa (rivioväli >= nosto)', () => {
    const lift = Number(/translateY\(\$\{toward \* (\d+)\}px\)/.exec(tsx)?.[1]);
    const rowGap = Number(/\.cs-pile \{[^}]*gap: (\d+)px/.exec(css)?.[1]);
    const pad = Number(/\.cs-pile \{[^}]*padding: (\d+)px/.exec(css)?.[1]);
    expect(lift).toBeGreaterThan(0);
    expect(rowGap).toBeGreaterThanOrEqual(lift);
    expect(pad).toBeGreaterThanOrEqual(lift);
  });
  it('pata + pistekortti: kultareuna ei jää sinisen ääriviivan alle', () => {
    const off = Number(/\.cs-card\.spade\.point \{[^}]*outline-offset: (\d+)px/.exec(css)?.[1]);
    expect(off).toBeGreaterThanOrEqual(3); // box-shadow-levitys on 2px
  });
  it('jaon paneeli alkaa mitatun yläpalkin alta (CSS-muuttuja), ei kiinteästä arvauksesta', () => {
    expect(/^\.deal-panel \{[^}]*top: calc\(var\(--topbar-h, \d+px\) \+ \d+px\)/m.test(css)).toBe(true);
    expect(css).toMatch(/max-height: calc\(100dvh - var\(--topbar-h/);
    const ts = readFileSync(new URL('../src/components/TableScreen.tsx', import.meta.url), 'utf8');
    expect(ts).toMatch(/setProperty\('--topbar-h'/);
    expect(ts).toMatch(/new ResizeObserver\(/);
  });
});
