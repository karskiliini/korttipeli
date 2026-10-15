import { describe, expect, it } from 'vitest';
import type { LabeledMove } from '@korttipeli/engine';
import { swipeAdd, swipeEnabled, swipeFinish } from '../src/game/swipe.ts';

const pl = (cards: string[]): LabeledMove => ({ move: { type: 'play', cards }, label: cards.join(' ') }) as LabeledMove;
const hand = ['7H', '7S', '7D', 'KD', '7C'];
const moves = [pl(['7H']), pl(['7S']), pl(['7D']), pl(['7C']), pl(['7H', '7S']), pl(['7H', '7D']), pl(['7S', '7D']), pl(['7H', '7S', '7D']), pl(['KD'])];

describe('swipeAdd', () => {
  it('ensimmäinen kortti hyväksytään, samanarvoiset lisätään lajiteltuna', () => {
    expect(swipeAdd([], 1, hand, moves)).toEqual([1]);
    expect(swipeAdd([1], 0, hand, moves)).toEqual([0, 1]);
    expect(swipeAdd([0, 1], 2, hand, moves)).toEqual([0, 1, 2]);
  });
  it('eriarvoinen kortti ohitetaan, liukuma jatkuu sen yli', () => {
    let p = swipeAdd([], 2, hand, moves);
    p = swipeAdd(p, 3, hand, moves);
    expect(p).toEqual([2]);
    p = swipeAdd(p, 4, hand, moves); // 7C: ei laillista siirtoa 7D+7C -> ohitetaan
    expect(p).toEqual([2]);
  });
  it('sama kortti kahdesti ei tuplaannu; indeksi alueen ulkopuolella ohitetaan', () => {
    expect(swipeAdd([0], 0, hand, moves)).toEqual([0]);
    expect(swipeAdd([0], 9, hand, moves)).toEqual([0]);
  });
  it('pelin rajat: mustat kakkoset vain yksitellen', () => {
    const h = ['2S', '2C'];
    const m = [pl(['2S']), pl(['2C'])];
    expect(swipeAdd([0], 1, h, m)).toEqual([0]);
  });
  it('paskahousun punaiset ja mustat kakkoset ovat eri arvoja', () => {
    const h = ['2H', '2D', '2S', '2C'];
    const m = [pl(['2H']), pl(['2D']), pl(['2H', '2D']), pl(['2S']), pl(['2C'])];
    expect(swipeAdd([0], 1, h, m)).toEqual([0, 1]);
    expect(swipeAdd([0, 1], 2, h, m)).toEqual([0, 1]);
  });
});

describe('swipeFinish', () => {
  it('yhden kortin liukuma on tavallinen klikkaus', () => {
    expect(swipeFinish([0], hand, moves)).toEqual({ kind: 'single' });
    expect(swipeFinish([], hand, moves)).toEqual({ kind: 'single' });
  });
  it('laillinen joukko lyödään', () => {
    const r = swipeFinish([0, 1], hand, moves);
    expect(r.kind).toBe('play');
    expect(r.kind === 'play' && r.move.move).toEqual({ type: 'play', cards: ['7H', '7S'] });
  });
  it('laiton joukko jää valituksi', () => {
    expect(swipeFinish([0, 1], hand, [pl(['7H']), pl(['7S'])])).toEqual({ kind: 'keep', indices: [0, 1] });
  });
});

describe('swipeEnabled', () => {
  it('vain omalla vuorolla, ei kasinossa ja kun usean kortin siirto on mahdollinen', () => {
    expect(swipeEnabled(true, false, moves)).toBe(true);
    expect(swipeEnabled(false, false, moves)).toBe(false);
    expect(swipeEnabled(true, true, moves)).toBe(false);
    expect(swipeEnabled(true, false, [pl(['7H']), pl(['KD'])])).toBe(false);
  });
});
