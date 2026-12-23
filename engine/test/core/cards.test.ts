import { describe, it, expect } from 'vitest';
import {
  SUITS,
  card,
  rankOf,
  suitOf,
  isCard,
  standardDeck,
  deckOfRanks,
  sortCards,
  removeCards,
  hasCards,
  sameMultiset,
  groupByRank,
  cardName,
  isJoker,
  JOKER_BLACK,
  JOKER_RED,
} from '../../src/core/cards.ts';

describe('standardDeck', () => {
  it('has 52 unique cards with correct first and last', () => {
    const deck = standardDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck).size).toBe(52);
    expect(deck[0]).toBe('AC');
    expect(deck[51]).toBe('KS');
  });
});

describe('card / rankOf / suitOf', () => {
  it('round-trips for all 52 cards', () => {
    for (const c of standardDeck()) {
      expect(card(rankOf(c), suitOf(c))).toBe(c);
    }
    for (const s of SUITS) {
      for (let r = 1; r <= 13; r++) {
        expect(isCard(card(r, s))).toBe(true);
      }
    }
  });

  it('maps rank characters correctly', () => {
    expect(rankOf('AC')).toBe(1);
    expect(rankOf('9H')).toBe(9);
    expect(rankOf('TS')).toBe(10);
    expect(rankOf('JD')).toBe(11);
    expect(rankOf('QD')).toBe(12);
    expect(rankOf('KS')).toBe(13);
    expect(suitOf('7H')).toBe('H');
  });

  it('throws on invalid rank in card()', () => {
    expect(() => card(0, 'C')).toThrow(RangeError);
    expect(() => card(14, 'C')).toThrow(RangeError);
    expect(() => card(1.5, 'C')).toThrow(RangeError);
  });

  it('throws on invalid card strings', () => {
    expect(() => rankOf('A')).toThrow(Error);
    expect(() => rankOf('ACD')).toThrow(Error);
    expect(() => rankOf('1C')).toThrow(Error);
    expect(() => rankOf('AX')).toThrow(Error);
    expect(() => suitOf('AX')).toThrow(Error);
    expect(() => suitOf('')).toThrow(Error);
  });

  it('isCard accepts valid and rejects invalid values', () => {
    expect(isCard('AC')).toBe(true);
    expect(isCard('1C')).toBe(false);
    expect(isCard('ACD')).toBe(false);
    expect(isCard('AX')).toBe(false);
    expect(isCard(5)).toBe(false);
    expect(isCard(undefined)).toBe(false);
  });
});

describe('deckOfRanks', () => {
  it('uses suit-major order with the given ranks', () => {
    expect(deckOfRanks([1, 13])).toEqual(['AC', 'KC', 'AD', 'KD', 'AH', 'KH', 'AS', 'KS']);
  });

  it('returns empty array for no ranks', () => {
    expect(deckOfRanks([])).toEqual([]);
  });
});

describe('sortCards', () => {
  it('sorts by rank with suit tie-break by default', () => {
    expect(sortCards(['KS', 'AC', '7H', '7C'])).toEqual(['AC', '7C', '7H', 'KS']);
  });

  it('supports a custom rankValue', () => {
    const input = ['AC', 'KC', '2C'];
    const sorted = sortCards(input, (c) => -rankOf(c));
    expect(sorted).toEqual(['KC', '2C', 'AC']);
  });

  it('does not mutate the input', () => {
    const input = ['KS', 'AC'];
    sortCards(input);
    expect(input).toEqual(['KS', 'AC']);
  });
});

describe('removeCards', () => {
  it('removes one occurrence and preserves order', () => {
    expect(removeCards(['AC', '2C', 'AC'], ['AC'])).toEqual(['2C', 'AC']);
  });

  it('removes multiple occurrences for duplicates in cards', () => {
    expect(removeCards(['AC', 'AC', '2C'], ['AC', 'AC'])).toEqual(['2C']);
  });

  it('throws when a card is missing', () => {
    expect(() => removeCards(['AC'], ['KS'])).toThrow(Error);
    expect(() => removeCards(['AC'], ['AC', 'AC'])).toThrow(Error);
  });

  it('does not mutate the input', () => {
    const from = ['AC', '2C'];
    removeCards(from, ['AC']);
    expect(from).toEqual(['AC', '2C']);
  });
});

describe('hasCards', () => {
  it('checks multiset containment', () => {
    expect(hasCards(['AC', 'AC', '2C'], ['AC', 'AC'])).toBe(true);
    expect(hasCards(['AC'], ['AC', 'AC'])).toBe(false);
    expect(hasCards(['AC'], ['KS'])).toBe(false);
    expect(hasCards([], [])).toBe(true);
  });
});

describe('sameMultiset', () => {
  it('ignores order', () => {
    expect(sameMultiset(['AC', '2C'], ['2C', 'AC'])).toBe(true);
    expect(sameMultiset([], [])).toBe(true);
  });

  it('respects multiplicities', () => {
    expect(sameMultiset(['AC', 'AC'], ['AC', '2C'])).toBe(false);
    expect(sameMultiset(['AC', 'AC'], ['AC'])).toBe(false);
  });
});

describe('groupByRank', () => {
  it('groups cards by rank in order of appearance', () => {
    const groups = groupByRank(['AC', 'AD', '2C']);
    expect(groups.size).toBe(2);
    expect(groups.get(1)).toEqual(['AC', 'AD']);
    expect(groups.get(2)).toEqual(['2C']);
  });
});

describe('cardName', () => {
  it('returns Finnish names in suit-rank form', () => {
    expect(cardName('QS')).toBe('pata-rouva');
    expect(cardName('7C')).toBe('risti-7');
    expect(cardName('AH')).toBe('hertta-ässä');
    expect(cardName('TD')).toBe('ruutu-10');
    expect(cardName('KC')).toBe('risti-kuningas');
    expect(cardName('JD')).toBe('ruutu-jätkä');
  });
});

describe('jokerit', () => {
  it('ovat kortteja, joilla on arvo mutta ei maata, eivätkä kuulu tavalliseen pakkaan', () => {
    expect([JOKER_RED, JOKER_BLACK].map(isCard)).toEqual([true, true]);
    expect([rankOf(JOKER_BLACK), rankOf(JOKER_RED)]).toEqual([14, 15]);
    expect(() => suitOf(JOKER_RED)).toThrow();
    expect(standardDeck().some(isJoker)).toBe(false);
    expect(isJoker('AC')).toBe(false);
    expect(isCard('XC')).toBe(false);
    expect(cardName(JOKER_RED)).toBe('punainen jokeri');
    expect(sortCards(['XR', 'AS', 'XB', 'KC', 'XR'])).toEqual(['AS', 'KC', 'XB', 'XR', 'XR']);
  });
});
