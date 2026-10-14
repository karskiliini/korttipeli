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
  it('kapealla näytöllä jaon paneeli alkaa rivittyneen yläpalkin alta', () => {
    const base = Number(/^\.deal-panel \{[^}]*top: (\d+)px/m.exec(css)?.[1]);
    const narrow = /@media \(max-width: 600px\) \{\s*\.deal-panel \{[^}]*top: (\d+)px/.exec(css);
    expect(narrow).not.toBeNull();
    // yksirivinen yläpalkki ~56 px; kaksirivinen (otsikko + valinnat) vähintään ~100 px
    expect(Number(narrow?.[1])).toBeGreaterThanOrEqual(110);
    expect(Number(narrow?.[1])).toBeGreaterThan(base);
  });
});
