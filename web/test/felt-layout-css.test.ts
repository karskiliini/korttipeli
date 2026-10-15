import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const mobile = /@media \(max-width: 900px\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ?? '';
const tabletAndUp = /@media \(min-width: 601px\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ?? '';
const desktopMidrange = /@media \(min-width: 901px\) and \(max-width: 1600px\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ?? '';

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

describe('mobiilipöytä: poistopakka ei peitä keskialueen pinoja (2 ja 4 paikkaa)', () => {
  it('poistopakka osallistuu normaalivirtaan enintään 900 px leveällä näytöllä', () => {
    expect(mobile).toMatch(/\.felt\[data-seats='2'\] \.felt-content, \.felt\[data-seats='4'\] \.felt-content \{[^}]*display: flex[^}]*flex-direction: column/);
    expect(mobile).toMatch(/\.felt\[data-seats='2'\] \.removed-side, \.felt\[data-seats='4'\] \.removed-side \{[^}]*position: static[^}]*transform: none/);
  });

  it('leveän näytön poistopakka säilyy huovan reunaan asemoituna', () => {
    expect(css).toMatch(/\.removed-side \{[^}]*position: absolute[^}]*top: 50%[^}]*right: clamp\(12px, 5%, 64px\)/);
  });
});

describe('2 pelaajan pöytä: ylävastustajan käsi ei peitä keskialueen pinoja', () => {
  it('siirtää yläslotin viuhkan ja merkit yhdessä sivuun tabletilla ja leveämmällä', () => {
    expect(tabletAndUp).toMatch(/\.felt\[data-seats='2'\] \.seat\[data-slot='1'\] :is\(\.seat-hand, \.seat-infos\) \{[^}]*transform: translateX\(clamp\(-170px, -14vw, -110px\)\)/);
  });

  it('ei muuta 390 px:n asettelua', () => {
    expect(css).toMatch(/@media \(min-width: 601px\)/);
    expect(tabletAndUp).not.toContain("data-slot='0'");
  });
});

describe('2 pelaajan pöytä: poistopakka ei peitä keskialueen pinoja työpöytäleveyksillä', () => {
  it('varaa poistopakalle kortin leveyden ja pinovälin 901–1600 px leveydellä', () => {
    expect(desktopMidrange).toMatch(/\.felt\[data-seats='2'\] \.felt-center \{[^}]*right: calc\(clamp\(12px, 5%, 64px\) \+ var\(--card-pile\) \+ 22px\)/);
  });

  it('ei muuta mobiilisääntöä tai vastustajan viuhkan sijoittelua', () => {
    expect(mobile).not.toContain('1600px');
    expect(desktopMidrange).not.toContain("data-slot='1'");
  });
});
