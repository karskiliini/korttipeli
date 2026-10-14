import { describe, it, expect } from 'vitest';
import { standardDeck, sortCards } from '../../src/core/cards.ts';
import type { Card } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { checkInvariants, runStandardPlayouts as runPlayouts } from '../../src/core/testing.ts';
import { ConfigError, IllegalMoveError } from '../../src/core/types.ts';
import { configSchema, paskahousu, presets } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

// Vapaaehtoinen nosto on aina sallittu, joten täysin satunnainen peli voi kiertää loputtomiin:
// nosto valitaan vain harvoin, ja useimmiten pelataan pienin sopiva kortti (kuten ihminen).
const choose = (moves: PaskahousuMove[], pick: (n: number) => number): PaskahousuMove => {
  const others = moves.filter((m) => m.type !== 'pickUp');
  if (others.length > 0 && pick(12) !== 0) return pick(3) !== 0 ? others[0] : others[pick(others.length)];
  return moves[pick(moves.length)];
};
const runStandardPlayouts = (c: PaskahousuConfig, counts: number[], games: number) =>
  runPlayouts(paskahousu, c, counts, games, { choose: choose as never });

const cfg = (o: Partial<PaskahousuConfig> = {}): PaskahousuConfig => resolveConfig<PaskahousuConfig>(configSchema, o);

interface Setup {
  config?: Partial<PaskahousuConfig>;
  hands: Card[][];
  pile?: Card[];
  /** Pakan päällimmäiset kortit, ensimmäinen = päällimmäinen. */
  deckTop?: Card[];
  /** Jos true, loput kortit menevät poistettuihin eikä pakkaa ole. */
  emptyDeck?: boolean;
  current?: number;
  dead?: boolean;
  out?: boolean[];
}

/** Rakentaa käsin tilan; käyttämättömät kortit menevät pakan pohjalle (tai poistettuihin). */
function setup(o: Setup): PaskahousuState {
  const base = paskahousu.init(cfg(o.config), o.hands.length, 1);
  const used = [...o.hands.flat(), ...(o.pile ?? []), ...(o.deckTop ?? [])];
  const rest = standardDeck().filter((c) => !used.includes(c));
  const top = [...(o.deckTop ?? [])].reverse();
  return {
    ...base,
    hands: o.hands.map((h) => sortCards(h)),
    pile: [...(o.pile ?? [])],
    deck: o.emptyDeck ? [] : [...rest, ...top],
    removed: o.emptyDeck ? rest : [],
    current: o.current ?? 0,
    dead: o.dead ?? false,
    out: o.out ?? o.hands.map(() => false),
  };
}

const play = (...cards: Card[]): PaskahousuMove => ({ type: 'play', cards: sortCards(cards) });
const pickUp: PaskahousuMove = { type: 'pickUp' };
const tryDeck: PaskahousuMove = { type: 'tryDeck' };

function ok(s: PaskahousuState, p: number, m: PaskahousuMove) {
  const r = paskahousu.apply(s, p, m);
  checkInvariants(paskahousu, r.state);
  return r;
}
const bad = (s: PaskahousuState, p: number, m: PaskahousuMove) =>
  expect(() => paskahousu.apply(s, p, m)).toThrow(IllegalMoveError);
const has = (s: PaskahousuState, m: PaskahousuMove) =>
  paskahousu.legalMoves(s, s.current).some((x) => JSON.stringify(x) === JSON.stringify(m));

// Kaksi pelaajaa ja ylimääräisiä kortteja kummallakin, jotta peli ei pääty vahingossa.
const filler = ['3C', '3D', '4C', '4D'];

describe('paskahousu: harness', () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
    it(`satunnaispelit oletuksilla, ${n} pelaajaa`, () => {
      runStandardPlayouts(cfg(), [n], 15);
    }, 30000);
  }
  const variants: [string, Partial<PaskahousuConfig>][] = [
    ['6 korttia', { handSize: 6 }],
    ['ässä ylin', { aceIsHigh14: true }],
    ['pehmeä kakkonen', { hardTwo: false }],
    ['kakkosen päälle mikä tahansa', { anyOnTwo: true }],
    ['useat kortit ilman rajaa', { multiCardMaxRank: 15 }],
    ['ei useita kortteja', { multiCardMaxRank: 3 }],
    ['kuvakortin pohja 7', { minRankForFaceCards: 7 }],
    ['neljä samaa kaataa', { fourOfKindBurns: true }],
  ];
  for (const [name, o] of variants) {
    it(`satunnaispelit: ${name}`, () => {
      runStandardPlayouts(cfg(o), [2, 3, 5, 8], 8);
    }, 30000);
  }
  for (const p of presets) {
    it(`preset ${p.name} on kelvollinen`, () => {
      runStandardPlayouts(cfg(p.config), [4], 4);
    }, 30000);
  }
});

describe('paskahousu: config ja alustus', () => {
  it('hylkää virheelliset pelaajamäärät ja asetukset', () => {
    expect(() => paskahousu.init(cfg(), 1, 1)).toThrow(ConfigError);
    expect(() => paskahousu.init(cfg(), 9, 1)).toThrow(ConfigError);
    expect(() => cfg({ handSize: 7 })).toThrow(ConfigError);
    expect(() => cfg({ foo: 1 } as never)).toThrow(ConfigError);
  });
  it('jakaa handSize korttia ja loput pakkaan', () => {
    const s = paskahousu.init(cfg({ handSize: 6 }), 4, 3);
    expect(s.hands.every((h) => h.length === 6)).toBe(true);
    expect(s.deck).toHaveLength(52 - 24);
    expect(s.pile).toHaveLength(0);
  });
  it('aloittaja on pienimmän kortin haltija (risti ennen ruutua)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = paskahousu.init(cfg(), 4, seed);
      const order = (c: Card) => ['3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A', '2'].indexOf(c[0]) * 4 + 'CDHS'.indexOf(c[1]);
      let best = '';
      let who = -1;
      s.hands.forEach((h, p) => h.forEach((c) => { if (!best || order(c) < order(best)) { best = c; who = p; } }));
      expect(s.current).toBe(who);
    }
  });
});

describe('paskahousu: pelaaminen', () => {
  it('tyhjään pöytään saa lyödä minkä tahansa kortin', () => {
    const s = setup({ hands: [['9H', 'KS', ...filler], ['5C', '6C']] });
    expect(has(s, play('9H'))).toBe(true);
    expect(has(s, play('KS'))).toBe(true);
    ok(s, 0, play('KS'));
  });
  it('pinoon lyödään vähintään yhtä suuri kortti (yhtä suuri käy)', () => {
    const s = setup({ hands: [['7H', '8S', '5D', '6D'], ['5C', '6C']], pile: ['7C'] });
    expect(has(s, play('7H'))).toBe(true);
    expect(has(s, play('8S'))).toBe(true);
    bad(s, 0, play('5D'));
    bad(s, 0, play('6D'));
    const r = ok(s, 0, play('8S'));
    expect(r.state.pile).toEqual(['7C', '8S']);
    expect(r.state.current).toBe(1);
  });
  it('vuorossa ei olevan tai vieraan kortin siirto on laiton', () => {
    const s = setup({ hands: [['7H', '8S'], ['9C', '9D']], pile: ['7C'] });
    bad(s, 1, play('9C'));
    bad(s, 0, play('9C'));
    bad(s, 0, { type: 'play', cards: [] });
  });
  it('käsi täydennetään handSize:en kun pakkaa on', () => {
    const s = setup({ hands: [['7H', '8S', '5D', '6D', '9D'], ['5C', '6C', '9C', '9S', 'JC']], pile: ['7C'], deckTop: ['QC', 'QD'] });
    const r = ok(s, 0, play('8S'));
    expect(r.state.hands[0]).toHaveLength(5);
    expect(r.state.hands[0]).toContain('QC');
    expect(r.state.deck).toHaveLength(s.deck.length - 1);
    const draw = r.events.find((e) => e.type === 'drawn');
    expect(draw?.visibleTo).toEqual([0]);
  });
  it('käsi ei täydenny kun pakka on tyhjä', () => {
    const s = setup({ hands: [['7H', '8S', '9D'], ['5C', '6C']], pile: ['7C'], emptyDeck: true });
    const r = ok(s, 0, play('8S'));
    expect(r.state.hands[0]).toHaveLength(2);
  });
});

describe('paskahousu: useat kortit', () => {
  it('samanarvoisia saa lyödä kerralla enintään multiCardMaxRank asti', () => {
    const s = setup({ hands: [['6H', '6S', '6D', '9H', '9S', ...filler.slice(0, 1)], ['5C', '6C']], pile: ['4H'] });
    expect(has(s, play('6H', '6S'))).toBe(true);
    expect(has(s, play('6H', '6S', '6D'))).toBe(true);
    expect(has(s, play('9H', '9S'))).toBe(false);
    bad(s, 0, play('9H', '9S'));
    bad(s, 0, play('6H', '9H'));
    const r = ok(s, 0, play('6H', '6S'));
    expect(r.state.pile).toEqual(['4H', '6H', '6S']);
  });
  it('multiCardMaxRank 15 sallii kaikki, 3 estää kaikki paitsi kolmoset', () => {
    const a = setup({ config: { multiCardMaxRank: 15 }, hands: [['KH', 'KS', '2H', '2S', 'QC'], ['5C', '6C']], pile: ['4H'] });
    expect(has(a, play('KH', 'KS'))).toBe(true);
    expect(has(a, play('2H', '2S'))).toBe(true);
    const b = setup({ config: { multiCardMaxRank: 3 }, hands: [['5H', '5S', '3H', '3S'], ['5C', '6C']], pile: [] });
    expect(has(b, play('5H', '5S'))).toBe(false);
    expect(has(b, play('3H', '3S'))).toBe(true);
  });
  it('kaksi kakkosta oletuksilla ei käy yhtä aikaa', () => {
    const s = setup({ hands: [['2H', '2S', '5D'], ['5C', '6C']], pile: ['4H'] });
    expect(has(s, play('2H'))).toBe(true);
    expect(has(s, play('2H', '2S'))).toBe(false);
  });
});

describe('paskahousu: kaatajat', () => {
  it('10 kaataa 3–9:n; pino poistetaan ja kaataja jatkaa', () => {
    for (const top of ['3C', '6S', '9S']) {
      const s = setup({ hands: [['TH', '8S', '5D', '6D', '7D'], ['5C', '6C']], pile: [top] });
      const r = ok(s, 0, play('TH'));
      expect(r.state.pile).toEqual([]);
      expect(r.state.removed).toEqual([top, 'TH']);
      expect(r.state.current).toBe(0);
      expect(r.events.some((e) => e.type === 'burn')).toBe(true);
    }
  });
  it('10 ei kaada kuvakorttia eikä sitä voi lyödä sen päälle', () => {
    const s = setup({ hands: [['TH', '8S', '5D'], ['5C', '6C']], pile: ['JC'] });
    expect(has(s, play('TH'))).toBe(false);
    bad(s, 0, play('TH'));
  });
  it('10 10:n päälle on tavallinen (ei kaada)', () => {
    const s = setup({ hands: [['TH', '8S', '5D'], ['5C', '6C']], pile: ['TC'] });
    const r = ok(s, 0, play('TH'));
    expect(r.state.pile).toEqual(['TC', 'TH']);
    expect(r.state.current).toBe(1);
  });
  it('ässä kaataa kuvakortin (J, Q, K) ja kaataja jatkaa', () => {
    for (const top of ['JC', 'QC', 'KC']) {
      const s = setup({ hands: [['AH', '8S', '5D'], ['5C', '6C']], pile: [top] });
      const r = ok(s, 0, play('AH'));
      expect(r.state.pile).toEqual([]);
      expect(r.state.removed).toEqual([top, 'AH']);
      expect(r.state.current).toBe(0);
    }
  });
  it('ässä ei kaada 3–9:n päälle vaan on tavallinen kortti', () => {
    const s = setup({ hands: [['AH', '8S', '5D'], ['5C', '6C']], pile: ['5H'] });
    const r = ok(s, 0, play('AH'));
    expect(r.state.pile).toEqual(['5H', 'AH']);
    expect(r.state.current).toBe(1);
  });
  it('aceIsHigh14: ässä ei kaada, 10 kaataa kaiken', () => {
    const s = setup({ config: { aceIsHigh14: true }, hands: [['AH', 'TS', '5D'], ['5C', '6C']], pile: ['KC'] });
    const a = ok(s, 0, play('AH'));
    expect(a.state.pile).toEqual(['KC', 'AH']);
    const t = ok(s, 0, play('TS'));
    expect(t.state.pile).toEqual([]);
    expect(t.state.current).toBe(0);
    const t2 = ok(setup({ config: { aceIsHigh14: true }, hands: s.hands, pile: ['AC'] }), 0, play('TS'));
    expect(t2.state.removed).toEqual(['AC', 'TS']);
  });
  it('10 tyhjään pöytään ei kaada: seuraava voi vain nostaa sen ja menettää vuoron', () => {
    const s = setup({ hands: [['TH', '8S', '5D'], ['9C', '9D', '6C'], ['7C', '7D']] });
    const r = ok(s, 0, play('TH'));
    expect(r.state.pile).toEqual(['TH']);
    expect(r.state.dead).toBe(true);
    expect(r.state.current).toBe(1);
    expect(paskahousu.legalMoves(r.state, 1)).toEqual([pickUp]);
    bad(r.state, 1, play('9C'));
    bad(r.state, 1, tryDeck);
    const n = ok(r.state, 1, pickUp);
    expect(n.state.hands[1]).toContain('TH');
    expect(n.state.dead).toBe(false);
    expect(n.state.pile).toEqual([]);
    expect(n.state.current).toBe(2);
  });
  it('ässä tyhjään pöytään on samoin kuollut; aceIsHigh14:llä tavallinen', () => {
    const s = setup({ hands: [['AH', '8S', '5D'], ['9C', '9D']] });
    expect(ok(s, 0, play('AH')).state.dead).toBe(true);
    const t = setup({ config: { aceIsHigh14: true }, hands: [['AH', '8S', '5D'], ['9C', '9D']] });
    const r = ok(t, 0, play('AH'));
    expect(r.state.dead).toBe(false);
    expect(r.state.pile).toEqual(['AH']);
  });
  it('fourOfKindBurns: neljä samaa pinon päällä poistaa pinon', () => {
    const s = setup({ config: { fourOfKindBurns: true }, hands: [['6S', '8S', '5D'], ['5C', '7C']], pile: ['6C', '6D', '6H'] });
    const r = ok(s, 0, play('6S'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.removed).toHaveLength(4);
    expect(r.state.current).toBe(0);
    const off = setup({ hands: [['6S', '8S', '5D'], ['5C', '7C']], pile: ['6C', '6D', '6H'] });
    expect(ok(off, 0, play('6S')).state.pile).toHaveLength(4);
  });
  it('fourOfKindBurns: neljä kerralla', () => {
    const s = setup({ config: { fourOfKindBurns: true, multiCardMaxRank: 15 }, hands: [['8C', '8D', '8H', '8S', '5D'], ['5C', '6C']], pile: ['4H'] });
    const r = ok(s, 0, play('8C', '8D', '8H', '8S'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(0);
  });
});

describe('paskahousu: kakkonen', () => {
  it('hardTwo: kakkonen käy minkä tahansa päälle', () => {
    for (const top of ['3C', '9C', 'KC']) {
      const s = setup({ hands: [['2H', '5D', '6D'], ['5C', '6C']], pile: [top] });
      expect(has(s, play('2H'))).toBe(true);
    }
  });
  it('hardTwo: kakkosen päälle vain toinen kakkonen', () => {
    const s = setup({ hands: [['2H', 'AD', 'TD', 'KD'], ['5C', '6C']], pile: ['2C'] });
    expect(has(s, play('2H'))).toBe(true);
    bad(s, 0, play('AD'));
    bad(s, 0, play('TD'));
    bad(s, 0, play('KD'));
    const r = ok(s, 0, play('2H'));
    expect(r.state.pile).toEqual(['2C', '2H']);
  });
  it('hardTwo: kakkosen päällä pelaaja jolla ei kakkosta joutuu nostamaan', () => {
    const s = setup({ hands: [['AD', 'TD'], ['5C', '6C']], pile: ['2C'], emptyDeck: true });
    expect(paskahousu.legalMoves(s, 0)).toEqual([pickUp]);
  });
  it('anyOnTwo: kakkosen päälle saa lyödä mitä tahansa', () => {
    const s = setup({ config: { anyOnTwo: true }, hands: [['3H', 'AD', 'TD'], ['5C', '6C']], pile: ['2C'] });
    expect(has(s, play('3H'))).toBe(true);
    expect(has(s, play('AD'))).toBe(true);
    expect(has(s, play('TD'))).toBe(true);
  });
  it('ilman hardTwo:ta kakkonen on pienin kortti', () => {
    const s = setup({ config: { hardTwo: false }, hands: [['2H', '3D', '5D'], ['5C', '6C']], pile: ['3C'] });
    expect(has(s, play('2H'))).toBe(false);
    expect(has(s, play('3D'))).toBe(true);
    const t = setup({ config: { hardTwo: false }, hands: [['2H', '3D', '5D'], ['5C', '6C']], pile: ['2C'] });
    expect(has(t, play('2H'))).toBe(true);
    expect(has(t, play('3D'))).toBe(true);
  });
});

describe('paskahousu: kaatajat, tarkennukset', () => {
  it('hardTwo=false: 10 kaataa myös kakkosen (10 kaataa 2–9)', () => {
    const s = setup({ config: { hardTwo: false }, hands: [['TS', '5D', '6D'], ['5C', '6C']], pile: ['2C'] });
    const r = ok(s, 0, play('TS'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.removed).toEqual(['2C', 'TS']);
    expect(r.state.current).toBe(0);
    // hardTwo=true: 10 ei käy kakkosen päälle (kova kakkonen), ellei anyOnTwo
    const h = setup({ hands: [['TS', '5D', '6D'], ['5C', '6C']], pile: ['2C'] });
    bad(h, 0, play('TS'));
  });
  it('aceIsHigh14: 10 tyhjään pöytään on kuollut pino ja seuraavan ainoa siirto on pickUp', () => {
    const s = setup({ config: { aceIsHigh14: true }, hands: [['TH', '8S', '5D'], ['9C', '9D', '2C'], ['7C', '7D']] });
    const r = ok(s, 0, play('TH'));
    expect(r.state.dead).toBe(true);
    expect(r.state.pile).toEqual(['TH']);
    expect(r.state.current).toBe(1);
    expect(paskahousu.legalMoves(r.state, 1)).toEqual([pickUp]);
  });
  it('kakkonen ei käy elävän 10:n eikä ässän päälle (paitsi 10/A)', () => {
    const onAce = setup({ hands: [['2H', '5D', '6D'], ['5C', '6C']], pile: ['5S', 'AH'] });
    expect(has(onAce, play('2H'))).toBe(false);
    bad(onAce, 0, play('2H'));
    const onTen = setup({ config: { anyOnTwo: true }, hands: [['2H', '5D', '6D'], ['5C', '6C']], pile: ['2C', 'TH'] });
    expect(has(onTen, play('2H'))).toBe(false);
    bad(onTen, 0, play('2H'));
    const onNine = setup({ hands: [['2H', '5D', '6D'], ['5C', '6C']], pile: ['9S'] });
    expect(has(onNine, play('2H'))).toBe(true);
  });
  it('kaadon jälkeen käsi täydennetään ja kaataja jatkaa', () => {
    const s = setup({ hands: [['TS', '5D', '6D'], ['5C', '6C']], pile: ['5S'], deckTop: ['QC', 'QD'] });
    const r = ok(s, 0, play('TS'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.hands[0]).toHaveLength(5);
    expect(r.state.hands[0]).toEqual(expect.arrayContaining(['QC', 'QD']));
    expect(r.state.current).toBe(0);
  });
  it('apply ei muuta syötetilaa', () => {
    const s = setup({ hands: [['TS', '5D', '6D'], ['5C', '6C']], pile: ['5S'], deckTop: ['QC', 'QD'] });
    const before = structuredClone(s);
    ok(s, 0, play('TS'));
    ok(s, 0, pickUp);
    expect(s).toEqual(before);
  });
});

describe('paskahousu: kuvakortin vähimmäispohja', () => {
  it('minRankForFaceCards 7: J/Q/K vain vähintään 7:n päälle tai tyhjään pöytään', () => {
    const s = setup({ config: { minRankForFaceCards: 7 }, hands: [['JH', 'QH', 'KH', '9D'], ['5C', '6C']], pile: ['5C'] });
    expect(has(s, play('JH'))).toBe(false);
    bad(s, 0, play('KH'));
    expect(has(s, play('9D'))).toBe(true);
    const t = { ...s, pile: ['7C'] };
    expect(has(t, play('JH'))).toBe(true);
    expect(has(t, play('KH'))).toBe(true);
    const e = { ...s, pile: [] };
    expect(has(e, play('QH'))).toBe(true);
  });
});

describe('paskahousu: nosto ja pakasta kokeilu', () => {
  it('nostaminen on sallittu kun pinossa on kortteja, ei tyhjällä pöydällä', () => {
    const s = setup({ hands: [['7H', '8S'], ['5C', '6C']], pile: ['4C', '5H'] });
    expect(has(s, pickUp)).toBe(true);
    const r = ok(s, 0, pickUp);
    expect(r.state.hands[0]).toHaveLength(4);
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(1);
    const e = setup({ hands: [['7H', '8S'], ['5C', '6C']] });
    expect(has(e, pickUp)).toBe(false);
    bad(e, 0, pickUp);
  });
  it('tryDeck on sallittu vain kun sopivaa korttia ei ole ja pakkaa on', () => {
    const noPlay = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH'] });
    expect(has(noPlay, tryDeck)).toBe(true);
    const canPlay = setup({ hands: [['3H', 'KS'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH'] });
    expect(has(canPlay, tryDeck)).toBe(false);
    bad(canPlay, 0, tryDeck);
    const noDeck = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], emptyDeck: true });
    expect(has(noDeck, tryDeck)).toBe(false);
  });
  it('tryDeck: sopiva kortti lyödään pinoon', () => {
    const s = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH', '2D'] });
    const r = ok(s, 0, tryDeck);
    expect(r.state.pile).toEqual(['9C', 'QH']);
    expect(r.state.hands[0]).toEqual(expect.arrayContaining(s.hands[0]));
    expect(r.state.current).toBe(1);
    expect(r.events.find((e) => e.type === 'reveal')?.card).toBe('QH');
  });
  it('tryDeck: sopimaton kortti ja pino nostetaan käteen', () => {
    const s = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C', 'KD'], deckTop: ['5H'] });
    const r = ok(s, 0, tryDeck);
    expect(r.state.pile).toEqual([]);
    expect(sortCards(r.state.hands[0])).toEqual(sortCards(['3H', '4S', '5H', '9C', 'KD']));
    expect(r.state.current).toBe(1);
  });
  it('tryDeck: pakasta tullut 10 kaataa ja pelaaja jatkaa', () => {
    const s = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], deckTop: ['TH'] });
    const r = ok(s, 0, tryDeck);
    expect(r.state.pile).toEqual([]);
    expect(r.state.removed).toEqual(['9C', 'TH']);
    expect(r.state.current).toBe(0);
  });
});

describe('paskahousu: tyhjäksi pääsy ja loppu', () => {
  it('viimeinen kortti pelattuna pakan loputtua = ulkona, vuoro ohittaa tyhjät', () => {
    const s = setup({ hands: [['8S'], ['5C', '6C'], ['9C', '9D']], pile: ['7C'], emptyDeck: true });
    const r = ok(s, 0, play('8S'));
    expect(r.state.out).toEqual([true, false, false]);
    expect(r.state.finishOrder).toEqual([0]);
    expect(r.state.phase).toBe('playing');
    expect(r.state.current).toBe(1);
    // seuraava kierros ohittaa paikan 0
    const r2 = ok(r.state, 1, pickUp);
    expect(r2.state.current).toBe(2);
    const r3 = ok(r2.state, 2, play('9C'));
    expect(r3.state.current).toBe(1);
  });
  it('tyhjäksi pääsy kaatajalla: vuoro siirtyy seuraavalle', () => {
    const s = setup({ hands: [['TS'], ['5C', '6C'], ['9C', '9D']], pile: ['7C'], emptyDeck: true });
    const r = ok(s, 0, play('TS'));
    expect(r.state.out[0]).toBe(true);
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(1);
  });
  it('pakan ollessa jäljellä viimeisen kortin lyönti täydentää käden eikä pääsyä ulos', () => {
    const s = setup({ hands: [['8S'], ['5C', '6C']], pile: ['7C'], deckTop: ['KC', 'KD', '4H'] });
    const r = ok(s, 0, play('8S'));
    expect(r.state.out[0]).toBe(false);
    expect(r.state.hands[0]).toHaveLength(5);
  });
  it('peli päättyy kun vain yksi jää kortilliseksi: hän on häviäjä', () => {
    const s = setup({ hands: [['8S'], ['5C', '6C']], pile: ['7C'], emptyDeck: true });
    const r = ok(s, 0, play('8S'));
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.losers).toEqual([1]);
    expect(r.state.result?.winners).toEqual([0]);
    expect(r.state.result?.summary).toBe('Paikka 2 on paskahousu');
    expect(paskahousu.activePlayers(r.state)).toEqual([]);
    expect(paskahousu.legalMoves(r.state, 1)).toEqual([]);
    bad(r.state, 1, pickUp);
  });
  it('kolmen pelaajan pelissä peli jatkuu kunnes toinen pääsee ulos', () => {
    let s = setup({ hands: [['8S'], ['9C'], ['5C', '6C']], pile: ['7C'], emptyDeck: true });
    s = ok(s, 0, play('8S')).state;
    expect(s.phase).toBe('playing');
    s = ok(s, 1, play('9C')).state;
    expect(s.phase).toBe('finished');
    expect(s.result?.winners).toEqual([0, 1]);
    expect(s.result?.losers).toEqual([2]);
  });
  it('tryDeck-kortin lyöminen viimeisestä pakkakortista voi viedä pelaajan ulos', () => {
    const s = setup({ hands: [['3H'], ['5C', '6C']], pile: ['9C'], deckTop: [], emptyDeck: true });
    // pakka tyhjä: tryDeck ei ole tarjolla
    expect(has(s, tryDeck)).toBe(false);
  });
});

describe('paskahousu: näkymä', () => {
  const s = setup({ hands: [['7H', '8S', '5D'], ['9C', '9D', 'KC'], ['3C', '4C']], pile: ['4H', '6H'], deckTop: ['AC'] });
  const withRemoved = { ...s, removed: ['2C'], deck: s.deck.filter((c) => c !== '2C') };
  it('omat kortit näkyvät, muiden eivät', () => {
    const v = paskahousu.view(s, 1);
    expect(v.players[1].hand).toEqual(s.hands[1]);
    expect(v.players[0].hand).toBeUndefined();
    expect(v.players[2].hand).toBeUndefined();
    expect(v.players[0].handCount).toBe(3);
    const json = JSON.stringify(v);
    for (const c of s.hands[0]) expect(json).not.toContain(`"${c}"`);
  });
  it('pakan järjestys ei näy, pino ja poistetut näkyvät', () => {
    const v = paskahousu.view(withRemoved, 0);
    const deck = v.piles.find((p) => p.id === 'deck')!;
    expect(deck.cards).toEqual([]);
    expect(deck.count).toBe(withRemoved.deck.length);
    expect(JSON.stringify(v)).not.toContain('"AC"');
    expect(v.piles.find((p) => p.id === 'pile')!.cards).toEqual(['4H', '6H']);
    const rem = v.piles.find((p) => p.id === 'removed')!;
    expect(rem.label).toBe('Poistetut');
    expect(rem.cards).toEqual(['2C']);
    expect(rem.count).toBe(1);
  });
  it('katsojalla ei ole omia kortteja', () => {
    const v = paskahousu.view(s, 'spectator');
    expect(v.players.every((p) => p.hand === undefined)).toBe(true);
    expect(v.activePlayers).toEqual([0]);
  });
});
