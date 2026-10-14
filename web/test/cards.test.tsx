import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardBack, CardFace, CardView } from '../src/components/CardView.tsx';
import { cardVariant, faceLetter, pipPositions, rankText, symbolLabel } from '../src/game/cards.ts';
import { colorFor, initials } from '../src/game/avatars.ts';

describe('korttiesitys', () => {
  it('kansainväliset ja suomalaiset indeksit', () => {
    expect([ 'AS', 'TH', 'JD', 'QC', 'KS', '7H'].map((c) => rankText(c, false))).toEqual(['A', '10', 'J', 'Q', 'K', '7']);
    expect(['AS', 'TH', 'JD', 'QC', 'KS', '7H'].map((c) => rankText(c, true))).toEqual(['1', '10', '11', '12', '13', '7']);
  });
  it('kuvakortin kirjain ja symbolilabel', () => {
    expect(faceLetter('QH')).toBe('Q');
    expect(faceLetter('7H')).toBeNull();
    expect(symbolLabel('TS')).toBe('♠10');
  });
  it('pip-määrä vastaa arvoa', () => {
    for (let r = 1; r <= 10; r++) expect(pipPositions(r)).toHaveLength(r);
    expect(pipPositions(12)).toHaveLength(0);
  });
  it('SVG-kortti sisältää indeksin ja värin', () => {
    const red = renderToStaticMarkup(<CardFace card="KH" finnish />);
    expect(red).toContain('>13<');
    expect(red).toContain('#c62828');
    expect(renderToStaticMarkup(<CardFace card="AS" />)).toContain('>A<');
    expect(renderToStaticMarkup(<CardBack />)).toContain('svg');
  });
  it('CardView osoittaa valmiin kortti-SVG:n polkuun', () => {
    expect(renderToStaticMarkup(<CardView card="TD" finnish />)).toContain('/cards/finnish/TD.svg');
    expect(renderToStaticMarkup(<CardView card={null} />)).toContain('/cards/standard/back.svg');
  });
  it('nelivärinen pakka valitsee -4color-variantin', () => {
    expect([cardVariant(false, false), cardVariant(true, false), cardVariant(false, true), cardVariant(true, true)])
      .toEqual(['standard', 'finnish', 'standard-4color', 'finnish-4color']);
    expect(renderToStaticMarkup(<CardView card="KH" fourColor />)).toContain('/cards/standard-4color/KH.svg');
    expect(renderToStaticMarkup(<CardView card="7S" finnish fourColor />)).toContain('/cards/finnish-4color/7S.svg');
    expect(renderToStaticMarkup(<CardView card={null} fourColor />)).toContain('/cards/standard-4color/back.svg');
  });
  it('avatarin nimikirjaimet ja väri', () => {
    expect(initials('Da Vinci')).toBe('DV');
    expect(initials('Testi')).toBe('T');
    expect(initials('')).toBe('?');
    expect(colorFor('x', 'napoleon')).toBe('#1F4E9C');
    expect(colorFor('Joku', null)).toMatch(/^hsl/);
  });
});
