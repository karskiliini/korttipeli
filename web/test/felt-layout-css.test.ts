import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const mobile = /@media \(max-width: 900px\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ?? '';
const tabletAndUp = /@media \(min-width: 601px\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ?? '';

describe('mobiilipöytä: oman paikan avatar ei peitä tilariviä (2 ja 4 paikkaa)', () => {
  it('mobiilisääntö löytyy', () => {
    expect(mobile).toContain('.felt-center');
  });
  it('keskialue on normaalivuossa ja huopa kasvaa sisällön mukana', () => {
    expect(mobile).toMatch(/\.felt\[data-seats='2'\], \.felt\[data-seats='4'\] \{[^}]*display: flex[^}]*flex-direction: column/);
    expect(mobile).toMatch(/\.felt\[data-seats='2'\] \.felt-center, \.felt\[data-seats='4'\] \.felt-center \{[^}]*position: static[^}]*inset: auto/);
  });
  it('ylä- ja alapolsteri varaa tilan ylä- ja alapaikan avatarille (>= 110 px)', () => {
    const pad = Number(/\.felt\[data-seats='2'\] \.felt-content, \.felt\[data-seats='4'\] \.felt-content \{[^}]*padding: (\d+)px 0/.exec(mobile)?.[1]);
    expect(pad).toBeGreaterThanOrEqual(110);
  });
  it('7–8 paikan ja 3 paikan asettelu pysyy absoluuttisena (ei flex-sääntöä niille)', () => {
    expect(mobile).not.toMatch(/data-seats='(3|7|8)'\][^{]*\{[^}]*position: relative/);
  });
});

describe('poistopakka ei ole minkään paikan päällä (SPEC 22.10.)', () => {
  it('ei erillistä absoluuttisesti reunaan asemoitua poistopakkaa: pieni pino nostopakan vieressä keskialueella', () => {
    expect(css).not.toContain('.removed-side');
    expect(css).toMatch(/\.pile-pair \{[^}]*display: flex/);
    expect(css).toMatch(/\.pile\.small \{[^}]*--card-pile: clamp\(/);
    expect(css).not.toMatch(/\.pile-pair \{[^}]*position: (absolute|fixed)/);
    expect(css).not.toMatch(/\.pile\.small \{[^}]*position: (absolute|fixed)/);
  });
});

describe('2 pelaajan pöytä (601 px ylöspäin): pystyvirta, jossa mikään ei peitä mitään', () => {
  it('huopa on flex-sarake, jossa vastustaja, keskialue ja oma paikka ovat vuossa', () => {
    expect(tabletAndUp).toMatch(/\.felt\[data-seats='2'\] \{[^}]*display: flex[^}]*flex-direction: column[^}]*justify-content: space-between/);
    expect(tabletAndUp).toMatch(/\.felt\[data-seats='2'\] \.seat \{[^}]*position: relative[^}]*transform: none !important/);
    expect(tabletAndUp).toMatch(/\.seat\[data-slot='1'\] \{[^}]*order: 1/);
    expect(tabletAndUp).toMatch(/\.felt-content \{[^}]*order: 2/);
    expect(tabletAndUp).toMatch(/\.seat\[data-slot='0'\] \{[^}]*order: 3/);
  });

  it('keskialue (pinot ja poistopakka) on normaalivirrassa', () => {
    expect(tabletAndUp).toMatch(/\.felt-content \{[^}]*display: grid[^}]*grid-template-columns: minmax\(0, 1fr\) auto/);
    expect(tabletAndUp).toMatch(/\.felt\[data-seats='2'\] \.felt-center \{[^}]*position: static[^}]*inset: auto/);
  });

  it('pelialue vierittyy, ettei huopa leikkaannu', () => {
    expect(tabletAndUp).toMatch(/\.stage:has\(\.felt\[data-seats='2'\]\) \{[^}]*overflow-y: auto/);
  });

  it('ei vanhoja absoluuttisia korjaussääntöjä (viuhkan siirto, 901–1600 px:n oikea reuna)', () => {
    expect(css).not.toContain('translateX(clamp(-170px');
    expect(css).not.toContain('max-width: 1600px');
  });

  it('ei muuta 390 px:n asettelua', () => {
    expect(tabletAndUp).not.toMatch(/@media/);
  });
});

describe('kasino/laisto: 20 pöytäkorttia ilman peittymistä tai vaakavieritystä', () => {
  it('pöytäkortit rivittyvät näkyvinä ja skaalautuvat keskialueen leveyteen', () => {
    expect(css).toMatch(/\.pile-cards\.spread \{[^}]*display: flex[^}]*flex-wrap: wrap[^}]*max-width: 100%[^}]*height: auto/);
    expect(css).toMatch(/\.pile-cards\.spread > span \{[^}]*position: static/);
    expect(css).not.toMatch(/\.pile-cards\.spread \{[^}]*overflow(?:-x)?: (?:auto|scroll|hidden)/);
  });

  it('kääntöpakka ankkuroidaan pelaajan viereen myös leveän kahden pelaajan normaalivirrassa', () => {
    expect(css).toMatch(/\.captured-pile \{[^}]*position: absolute/);
    expect(tabletAndUp).toMatch(/\.felt\[data-seats='2'\] \.seat \{[^}]*position: relative/);
  });
});
