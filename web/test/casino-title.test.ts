import { describe, expect, it } from 'vitest';
import { casinoResultTitle } from '../src/components/CasinoSummary.tsx';
import { translate } from '../src/i18n/index.ts';

const unit = (u: number, seats: number[]) => ({ unit: u, seats, pile: [], pointCards: [], breakdown: [], total: 0, cumulative: 0 });
const deal = (units: ReturnType<typeof unit>[]) => ({ dealNo: 1, units, removed: [], dead: [], complete: true });
const names = ['Minä', 'Pekka', 'Liisa', 'Botti 1'];
const name = (i: number) => names[i];
const t = (locale: 'fi' | 'en') => (key: 'result.casinoWon' | 'result.casinoLost' | 'result.casinoWonPlural' | 'result.casinoLostPlural', p: { names: string; points: number }) => translate(locale, key, p);

describe('casinoResultTitle', () => {
  it('kasino: voittajan nimi ja pisteet', () => {
    const d = { lowerIsBetter: false, deals: [deal([unit(0, [0]), unit(1, [1])])] };
    const r = { winners: [1], losers: [0], scores: [10, 14] };
    expect(casinoResultTitle(r, d, name, t('fi'))).toBe('Pekka voitti 14 pisteellä');
    expect(casinoResultTitle(r, d, name, t('en'))).toBe('Pekka won with 14 points');
  });
  it('laistokasino pareittain: häviäjäparin nimet', () => {
    const d = { lowerIsBetter: true, deals: [deal([unit(0, [0, 2]), unit(1, [1, 3])])] };
    const r = { winners: [1, 3], losers: [0, 2], scores: [21, 5, 21, 5] };
    expect(casinoResultTitle(r, d, name, t('fi'))).toBe('Minä + Liisa hävisivät 21 pisteellä');
    expect(casinoResultTitle(r, d, name, t('en'))).toBe('Minä + Liisa lost with 21 points');
  });
  it('kasino: useampi voittaja eri yksiköissä käyttää monikkoa', () => {
    const d = { lowerIsBetter: false, deals: [deal([unit(0, [0]), unit(1, [1]), unit(2, [3])])] };
    const r = { winners: [1, 3], losers: [0, 2], scores: [10, 14, 0, 14] };
    expect(casinoResultTitle(r, d, name, t('fi'))).toBe('Pekka, Botti 1 voittivat 14 pisteellä');
    expect(casinoResultTitle(r, d, name, t('en'))).toBe('Pekka, Botti 1 won with 14 points');
  });
  it('tasapeli: null (käytetään palvelimen tekstiä)', () => {
    const d = { lowerIsBetter: true, deals: [deal([unit(0, [0]), unit(1, [1])])] };
    expect(casinoResultTitle({ winners: [0, 1], losers: [], scores: [3, 3] }, d, name, t('fi'))).toBeNull();
  });
});
