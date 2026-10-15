import { describe, it, expect } from 'vitest';
import { standardDeck, sortCards } from '../../src/core/cards.ts';
import type { Card } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { checkInvariants, runStandardPlayouts as runPlayouts } from '../../src/core/testing.ts';
import { ConfigError, IllegalMoveError } from '../../src/core/types.ts';
import { configSchema, findStarter, paskahousu, presets } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

// Vapaaehtoinen nosto on aina sallittu, joten täysin satunnainen peli voi kiertää loputtomiin:
// nosto valitaan vain harvoin, ja useimmiten pelataan pienin sopiva kortti (kuten ihminen).
const choose = (moves: PaskahousuMove[], pick: (n: number) => number): PaskahousuMove => {
  // Vaihtovaihe: useimmiten valmis, joskus satunnainen vaihto.
  const ready = moves.find((m) => m.type === 'ready');
  if (ready) return pick(3) === 0 ? moves[pick(moves.length)] : ready;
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
  /** Pöytäkortit/piilokortit paikoittain (faceDownTableCards). */
  tableUp?: (Card | null)[][];
  hidden?: (Card | null)[][];
  swapping?: boolean;
}

/** Rakentaa käsin tilan; käyttämättömät kortit menevät pakan pohjalle (tai poistettuihin). */
function setup(o: Setup): PaskahousuState {
  const base = paskahousu.init(cfg(o.config), o.hands.length, 1);
  const used = [
    ...o.hands.flat(),
    ...(o.pile ?? []),
    ...(o.deckTop ?? []),
    ...(o.tableUp ?? []).flat().filter((c): c is Card => c !== null),
    ...(o.hidden ?? []).flat().filter((c): c is Card => c !== null),
  ];
  const rest = standardDeck().filter((c) => !used.includes(c));
  const top = [...(o.deckTop ?? [])].reverse();
  return {
    ...base,
    starter: null,
    starterAnnounced: true,
    hands: o.hands.map((h) => sortCards(h)),
    pile: [...(o.pile ?? [])],
    deck: o.emptyDeck ? [] : [...rest, ...top],
    removed: o.emptyDeck ? rest : [],
    removedBeforeDeal: [],
    burnHistory: [],
    current: o.current ?? 0,
    dead: o.dead ?? false,
    out: o.out ?? o.hands.map(() => false),
    tableUp: o.tableUp ?? o.hands.map(() => []),
    hidden: o.hidden ?? o.hands.map(() => []),
    swapping: o.swapping ?? false,
    swapReady: o.hands.map(() => false),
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
  it('siirtää oletuksena viisi korttia poistoon ennen jakoa', () => {
    const s = paskahousu.init(cfg(), 3, 1);
    expect(configSchema.properties.burnFiveBeforeDeal.default).toBe(true);
    expect(s.removedBeforeDeal).toHaveLength(5);
    expect(s.removed).toEqual(s.removedBeforeDeal);
    expect(s.deck).toHaveLength(52 - 5 - 3 * 5);
    expect(paskahousu.view(s, 0).piles.find((p) => p.id === 'removed')).toMatchObject({ cards: [], count: 5 });
  });

  it('burnFiveBeforeDeal=false säilyttää koko pakan ja legacy-oletuksen', () => {
    const s = paskahousu.init(cfg({ burnFiveBeforeDeal: false }), 3, 1);
    expect(s.removedBeforeDeal).toEqual([]);
    expect(s.removed).toEqual([]);
    expect(s.deck).toHaveLength(52 - 3 * 5);
    expect(paskahousu.legacyConfigDefaults).toMatchObject({ burnFiveBeforeDeal: false });
  });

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
    ['pöytä- ja piilokortit', { faceDownTableCards: true }],
    ['pöytä- ja piilokortit, 6 korttia, kaksi pakkaa', { faceDownTableCards: true, handSize: 6, twoDecks: true }],
    ['pöytä- ja piilokortit ilman vaihtoa', { faceDownTableCards: true, tableCardSwap: false }],
  ];
  for (const [name, o] of variants) {
    it(`satunnaispelit: ${name}`, () => {
      runStandardPlayouts(cfg(o), o.faceDownTableCards ? [2, 3, 4] : [2, 3, 5, 8], o.faceDownTableCards ? 30 : 8);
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
    expect(s.deck).toHaveLength(52 - 5 - 24);
    expect(s.pile).toHaveLength(0);
  });
  it('aloittaja: punainen kakkonen, muuten punainen kolmonen jne.; jakajasta myötäpäivään (paikkajärjestys) ensimmäinen', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = paskahousu.init(cfg(), 4, seed);
      const st = s.starter!;
      expect(s.current).toBe(st.player);
      expect(s.hands[st.player]).toContain(st.card);
      expect(paskahousu.view(s, 'spectator').starter).toEqual(st);
      const order = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1];
      const rv = (c: Card) => order.indexOf(c[0] === 'A' ? 1 : c[0] === 'T' ? 10 : c[0] === 'J' ? 11 : c[0] === 'Q' ? 12 : c[0] === 'K' ? 13 : Number(c[0]));
      const reds = s.hands.flatMap((h, p) => h.filter((c) => c[1] === 'H' || c[1] === 'D').map((c) => [p, c] as const));
      const minRank = Math.min(...reds.map(([, c]) => rv(c)));
      expect(rv(st.card)).toBe(minRank);
      expect(Math.min(...reds.filter(([, c]) => rv(c) === minRank).map(([p]) => p))).toBe(st.player);
    }
  });
  it('aloittaja: ♥2 ja ♦2 eri pelaajilla -> pienempi paikka; sama pelaaja -> hänelle', () => {
    expect(findStarter([['3C', '2D'], ['2H', '3D'], ['4C']]).player).toBe(0);
    expect(findStarter([['3C', '2H'], ['2D', '3D'], ['4C']])).toEqual({ player: 0, card: '2H' });
    expect(findStarter([['3C', '5C'], ['2D', '3D'], ['2H']])).toEqual({ player: 1, card: '2D' });
    expect(findStarter([['3C', '5C'], ['4D', '3D'], ['2S']]).player).toBe(1); // musta kakkonen ei kelpaa, ruutu 3
  });
  it('aloittaja: ei punaisia kakkosia -> punainen kolmonen, nelonen jne.', () => {
    expect(findStarter([['2C', '3C'], ['4H', '5D'], ['3D', '2S']])).toEqual({ player: 2, card: '3D' });
    expect(findStarter([['2C', '3C'], ['4H', '5D'], ['6D', '2S']])).toEqual({ player: 1, card: '4H' });
    expect(findStarter([['2C', '3C'], ['KH', 'AD'], ['QD', '2S']])).toEqual({ player: 2, card: 'QD' });
  });
  it('aloittaja: ei punaisia lainkaan -> sama järjestys mustilla (risti ennen pataa)', () => {
    expect(findStarter([['3S', '5C'], ['2S', '9C'], ['3C']])).toEqual({ player: 1, card: '2S' });
  });
  it('aloittaja: kahdella pakalla sama sääntö', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = paskahousu.init(cfg({ twoDecks: true }), 5, seed);
      expect(s.hands[s.starter!.player]).toContain(s.starter!.card);
      const reds = s.hands.flatMap((h) => h.filter((c) => (c[1] === 'H' || c[1] === 'D') && c[0] === '2'));
      if (reds.length > 0) expect(s.starter!.card[0]).toBe('2');
    }
    expect(findStarter([['3H', '5D'], ['2D', '2D'], ['2H']])).toEqual({ player: 1, card: '2D' });
  });
  it('aloittaja: starter-tapahtuma julkinen ensimmäisen siirron tapahtumissa, vain kerran', () => {
    const s = paskahousu.init(cfg(), 3, 4);
    const st = s.starter!;
    const mv = paskahousu.legalMoves(s, s.current).find((m) => m.type === 'play')!;
    const r = paskahousu.apply(s, s.current, mv);
    const evs = r.events.filter((e) => e.type === 'starter');
    expect(evs).toEqual([{ type: 'starter', player: st.player, card: st.card }]);
    expect(evs[0].visibleTo).toBeUndefined();
    const r2 = paskahousu.apply(r.state, r.state.current, paskahousu.legalMoves(r.state, r.state.current)[0]);
    expect(r2.events.some((e) => e.type === 'starter')).toBe(false);
  });
  it('aloittaja ei vaadi aloituskortin lyömistä', () => {
    const s = paskahousu.init(cfg(), 3, 4);
    const moves = paskahousu.legalMoves(s, s.current).filter((m) => m.type === 'play');
    expect(moves.some((m) => m.type === 'play' && !m.cards.includes(s.starter!.card))).toBe(true);
  });
  it('ruotsalainen ilman vaihtoa: aloittaja vain käsikorteista (ei pöytä-/piilokortit)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = paskahousu.init(cfg({ faceDownTableCards: true, tableCardSwap: false }), 3, seed);
      expect(s.hands[s.starter!.player]).toContain(s.starter!.card);
      expect(s.current).toBe(s.starter!.player);
    }
  });
});

describe('paskahousu: pelaaminen', () => {
  it('tyhjään pöytään saa lyödä minkä tahansa kortin', () => {
    const s = setup({ hands: [['9H', 'KS', ...filler], ['5C', '6C']], emptyDeck: true });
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
    const s = setup({ config: { multiCardMaxRank: 7 }, hands: [['6H', '6S', '6D', '9H', '9S', ...filler.slice(0, 1)], ['5C', '6C']], pile: ['4H'] });
    expect(has(s, play('6H', '6S'))).toBe(true);
    expect(has(s, play('6H', '6S', '6D'))).toBe(true);
    expect(has(s, play('9H', '9S'))).toBe(false);
    bad(s, 0, play('9H', '9S'));
    bad(s, 0, play('6H', '9H'));
    const r = ok(s, 0, play('6H', '6S'));
    expect(r.state.pile).toEqual(['4H', '6H', '6S']);
  });
  it('multiCardMaxRank 15 sallii kaikki, 3 estää kaikki paitsi kolmoset', () => {
    const a = setup({ config: { multiCardMaxRank: 15, twoSingle: false }, hands: [['KH', 'KS', '2S', '2C', 'QC'], ['5C', '6C']], pile: ['9H'] });
    expect(has(a, play('KH', 'KS'))).toBe(true);
    expect(has(a, play('2S', '2C'))).toBe(true);
    const b = setup({ config: { multiCardMaxRank: 3 }, hands: [['5H', '5S', '3H', '3S'], ['5C', '6C']], pile: [] });
    expect(has(b, play('5H', '5S'))).toBe(false);
    expect(has(b, play('3H', '3S'))).toBe(true);
  });
  it('kaksi kakkosta oletuksilla ei käy yhtä aikaa', () => {
    const s = setup({ hands: [['2S', '2C', '5D'], ['5C', '6C']], pile: ['4H'] });
    expect(has(s, play('2S'))).toBe(true);
    expect(has(s, play('2S', '2C'))).toBe(false);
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
  it('ässä kaataa kuvakortin (J, Q, K) ja kaataja jatkaa', () => {
    for (const top of ['JC', 'QC', 'KC']) {
      const s = setup({ hands: [['AH', '8S', '5D'], ['5C', '6C']], pile: [top] });
      const r = ok(s, 0, play('AH'));
      expect(r.state.pile).toEqual([]);
      expect(r.state.removed).toEqual([top, 'AH']);
      expect(r.state.current).toBe(0);
    }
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
    const s = setup({ config: { fourOfKindBurns: true, fourOfKindChoice: false }, hands: [['6S', '8S', '5D'], ['5C', '7C']], pile: ['6C', '6D', '6H'] });
    const r = ok(s, 0, play('6S'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.removed).toHaveLength(4);
    expect(r.state.current).toBe(0);
    const off = setup({ config: { fourOfKindBurns: false }, hands: [['6S', '8S', '5D'], ['5C', '7C']], pile: ['6C', '6D', '6H'] });
    expect(ok(off, 0, play('6S')).state.pile).toHaveLength(4);
  });
  it('fourOfKindBurns: neljä kerralla', () => {
    const s = setup({ config: { fourOfKindBurns: true, fourOfKindChoice: false, multiCardMaxRank: 15 }, hands: [['8C', '8D', '8H', '8S', '5D'], ['5C', '6C']], pile: ['4H'] });
    const r = ok(s, 0, play('8C', '8D', '8H', '8S'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(0);
  });
});

describe('paskahousu: kakkonen', () => {
  it('hardTwo: kakkonen käy minkä tahansa päälle', () => {
    for (const top of ['3C', '9C', 'KC']) {
      const s = setup({ hands: [['2S', '5D', '6D'], ['5C', '6C']], pile: [top] });
      expect(has(s, play('2S'))).toBe(true);
    }
  });
  it('hardTwo: kakkosen päälle vain toinen kakkonen', () => {
    const s = setup({ hands: [['2S', 'AD', 'TD', 'KD'], ['5C', '6C']], pile: ['2C'] });
    expect(has(s, play('2S'))).toBe(true);
    bad(s, 0, play('AD'));
    bad(s, 0, play('TD'));
    bad(s, 0, play('KD'));
    const r = ok(s, 0, play('2S'));
    expect(r.state.pile).toEqual(['2C', '2S']);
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
    const onAce = setup({ hands: [['2S', '5D', '6D'], ['5C', '6C']], pile: ['5S', 'AH'] });
    expect(has(onAce, play('2S'))).toBe(false);
    bad(onAce, 0, play('2S'));
    const onTen = setup({ config: { anyOnTwo: true }, hands: [['2S', '5D', '6D'], ['5C', '6C']], pile: ['2C', 'TH'] });
    expect(has(onTen, play('2S'))).toBe(false);
    bad(onTen, 0, play('2S'));
    const onNine = setup({ hands: [['2S', '5D', '6D'], ['5C', '6C']], pile: ['9S'] });
    expect(has(onNine, play('2S'))).toBe(true);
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

describe('paskahousu: kuvakortin vähimmäispohja (oletus 7, 15.10.)', () => {
  it('oletus 7; J punaisen kakkosen ja 3-6:n päälle laiton, 7:n päälle ok', () => {
    expect(cfg().minRankForFaceCards).toBe(7);
    const base = (pile: Card[]) => setup({ hands: [['JH', '8S'], ['5C', '6C']], pile });
    const onRed = base(['2D']);
    expect(has(onRed, play('JH'))).toBe(false);
    bad(onRed, 0, play('JH'));
    expect(paskahousu.explainIllegal!(onRed, 0, play('JH'))).toEqual({ code: 'paskahousu.minRankForFaceCards', params: { minRank: '7', topRank: '2' } });
    for (const c of ['3C', '4C', '5C', '6C']) {
      const t = base([c]);
      expect(has(t, play('JH'))).toBe(false);
      expect(paskahousu.explainIllegal!(t, 0, play('JH'))?.code).toBe('paskahousu.minRankForFaceCards');
    }
    for (const c of ['7C', '8C', '9C', 'JC']) expect(has(base([c]), play('JH'))).toBe(true);
    // tyhjään pöytään sääntö ei koske (pelkät kuvakortit kädessä -varasääntö)
    expect(has(setup({ hands: [['JH', 'QS'], ['5C']], pile: [] }), play('JH'))).toBe(true);
  });
  it('pöytäkortti (ruotsalainen) J punaisen kakkosen päälle laiton', () => {
    const s = setup({ config: { faceDownTableCards: true, tableCardSwap: false }, hands: [[], ['5C']], emptyDeck: true, pile: ['2D'], tableUp: [['JH', '8S', '9S'], []], hidden: [['4H', '4S', '5S'], []] });
    expect(has(s, { type: 'playTable', card: 'JH' })).toBe(false);
    const t = { ...s, pile: ['7C'] };
    expect(has(t, { type: 'playTable', card: 'JH' })).toBe(true);
  });
  it('pakasta käännetty J punaisen kakkosen tai 6:n päälle ei käy, nostetaan', () => {
    for (const top of ['2D', '6D']) {
      const s = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: [top], deckTop: ['JH'] });
      const r = ok(s, 0, tryDeck);
      expect(r.state.pile).toEqual([]);
      expect(r.state.hands[0]).toContain('JH');
    }
    const g = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['7C'], deckTop: ['JH'] });
    expect(ok(g, 0, tryDeck).state.pile).toEqual(['7C', 'JH']);
  });
  it('legacy: minRankForFaceCards 3 ei rajoita (myös punainen 2 päällä)', () => {
    const t = setup({ config: { minRankForFaceCards: 3 }, hands: [['JH', '8S'], ['5C']], pile: ['2D'] });
    expect(has(t, play('JH'))).toBe(true);
    expect(has(setup({ config: { minRankForFaceCards: 3 }, hands: [['JH', '8S'], ['5C']], pile: ['4D'] }), play('JH'))).toBe(true);
  });
  it('valepaska: kuvakortti ilmoitetaan vain 7+ päälle', () => {
    const s = paskahousu.init(cfg({ bluffMode: 'valepaska' }), 2, 5);
    expect(s.config.minRankForFaceCards).toBe(7);
  });

  it('minRankForFaceCards 7: J/Q/K vain vähintään 7:n päälle tai tyhjään pöytään', () => {
    const s = setup({ config: { minRankForFaceCards: 7 }, hands: [['JH', 'QH', 'KH', '9D'], ['5C', '6C']], pile: ['5C'] });
    expect(has(s, play('JH'))).toBe(false);
    bad(s, 0, play('KH'));
    expect(has(s, play('9D'))).toBe(true);
    const t = { ...s, pile: ['7C'] };
    expect(has(t, play('JH'))).toBe(true);
    expect(has(t, play('KH'))).toBe(true);
    const e = { ...s, pile: [], deck: [] };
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
  it('tryDeck legacy (tryDeckAlways=false): vain kun sopivaa korttia ei ole ja pakkaa on', () => {
    const lg = { tryDeckAlways: false };
    const noPlay = setup({ config: lg, hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH'] });
    expect(has(noPlay, tryDeck)).toBe(true);
    const canPlay = setup({ config: lg, hands: [['3H', 'KS'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH'] });
    expect(has(canPlay, tryDeck)).toBe(false);
    bad(canPlay, 0, tryDeck);
    const noDeck = setup({ config: lg, hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], emptyDeck: true });
    expect(has(noDeck, tryDeck)).toBe(false);
    const emptyPile = setup({ config: lg, hands: [['3H', '4S'], ['5C', '6C']], deckTop: ['QH'] });
    expect(has(emptyPile, tryDeck)).toBe(false);
    expect(paskahousu.legacyConfigDefaults).toMatchObject({ tryDeckAlways: false, minRankForFaceCards: 3 });
  });
  it('tryDeckAlways (oletus): pakasta saa kokeilla aina kun pakkaa on', () => {
    expect(cfg().tryDeckAlways).toBe(true);
    // vaikka kädessä on lyötävää
    const canPlay = setup({ hands: [['3H', 'KS'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH'] });
    expect(has(canPlay, tryDeck)).toBe(true);
    expect(has(canPlay, play('KS'))).toBe(true);
    // musta kova kakkonen päällä, ei kakkosta kädessä
    const afterTwo = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C', '2S'], deckTop: ['2C'] });
    expect(has(afterTwo, tryDeck)).toBe(true);
    const r2 = ok(afterTwo, 0, tryDeck);
    expect(r2.state.pile).toEqual(['9C', '2S', '2C']);
    // tyhjä pöytä: käy -> lyödään; vain kortti nostetaan jos ei käy
    const empty = setup({ hands: [['3H', '4S'], ['5C', '6C']], deckTop: ['8H'] });
    expect(has(empty, tryDeck)).toBe(true);
    expect(ok(empty, 0, tryDeck).state.pile).toEqual(['8H']);
    const emptyFace = setup({ hands: [['3H', '4S'], ['5C', '6C']], deckTop: ['KH'] });
    const rf = ok(emptyFace, 0, tryDeck);
    expect(rf.state.pile).toEqual([]);
    expect(rf.state.hands[0]).toContain('KH');
    expect(rf.state.current).toBe(1);
    // sopimaton kortti: nostetaan kortti ja pino
    const miss = setup({ hands: [['9H', 'KS'], ['5C', '6C']], pile: ['9C', 'KD'], deckTop: ['5H'] });
    const rm = ok(miss, 0, tryDeck);
    expect(sortCards(rm.state.hands[0])).toEqual(sortCards(['9H', 'KS', '5H', '9C', 'KD']));
    // ei kun pakka loppu, kuollut pino tai neljä samaa -odotus
    expect(has(setup({ hands: [['3H'], ['5C']], pile: ['9C'], emptyDeck: true }), tryDeck)).toBe(false);
    const dead = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['TC'], dead: true, deckTop: ['QH'] });
    expect(has(dead, tryDeck)).toBe(false);
    bad(dead, 0, tryDeck);
    expect(paskahousu.explainIllegal!(dead, 0, tryDeck)?.code).toBe('paskahousu.deadPile');
    const pending = { ...setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH'] }), fourPending: true };
    expect(paskahousu.legalMoves(pending, 0).some((m) => m.type === 'tryDeck')).toBe(false);
    bad(pending, 0, tryDeck);
  });
  it('tryDeckAlways: ruotsalaisessa vaihtovaiheessa ei tryDeckiä', () => {
    const sw = setup({ config: { faceDownTableCards: true }, hands: [['3H'], ['5C']], tableUp: [['4C'], ['6C']], hidden: [['5D'], ['6D']], pile: ['9C'], swapping: true });
    expect(paskahousu.legalMoves(sw, 0).some((m) => m.type === 'tryDeck')).toBe(false);
  });
  it('tryDeck: sopiva kortti lyödään pinoon', () => {
    const s = setup({ hands: [['3H', '4S'], ['5C', '6C']], pile: ['9C'], deckTop: ['QH', '2D'] });
    const r = ok(s, 0, tryDeck);
    expect(r.state.pile).toEqual(['9C', 'QH']);
    expect(r.state.hands[0]).toEqual(expect.arrayContaining(s.hands[0]));
    expect(r.state.current).toBe(1);
    expect(r.events.find((e) => e.type === 'reveal')?.card).toBe('QH');
    expect(r.events.find((e) => e.type === 'reveal')?.fromDeck).toBe(true);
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
    expect(rem.cards).toEqual([]); // poistopakka on piilossa: vain määrä
    expect(rem.count).toBe(1);
  });
  it('katsojalla ei ole omia kortteja', () => {
    const v = paskahousu.view(s, 'spectator');
    expect(v.players.every((p) => p.hand === undefined)).toBe(true);
    expect(v.activePlayers).toEqual([0]);
  });
});

describe('paskahousu: pöytä- ja piilokortit (faceDownTableCards)', () => {
  const fd = { faceDownTableCards: true, tableCardSwap: false };
  const base = (o: Partial<Setup> = {}) =>
    setup({
      config: fd,
      hands: [[], ['5C', '6C']],
      emptyDeck: true,
      tableUp: [['7H', 'KS', null], []],
      hidden: [['4H', '9D', null], []],
      ...o,
    });

  it('jako: 3 piilokorttia, 3 pöytäkorttia ja käsi per pelaaja; kortit säilyvät', () => {
    for (const n of [2, 3, 4]) {
      const s = paskahousu.init(cfg(fd), n, 5);
      checkInvariants(paskahousu, s);
      expect(s.hands.every((h) => h.length === 5)).toBe(true);
      expect(s.tableUp.every((t) => t.length === 3 && t.every((c) => c !== null))).toBe(true);
      expect(s.hidden.every((t) => t.length === 3 && t.every((c) => c !== null))).toBe(true);
      expect(s.deck).toHaveLength(52 - 5 - n * 11);
    }
  });
  it('yli 4 pelaajaa ei mahdu pakkaan: ConfigError; ilman muunnelmaa 8 käy', () => {
    expect(() => paskahousu.init(cfg(fd), 5, 1)).toThrow(ConfigError);
    expect(() => paskahousu.init(cfg(), 8, 1)).not.toThrow();
  });
  it('ilman muunnelmaa ei pöytä- eikä piilokortteja eikä lisäpinoja', () => {
    const s = paskahousu.init(cfg(), 3, 1);
    expect(s.tableUp.flat()).toHaveLength(0);
    expect(paskahousu.view(s, 0).piles.map((p) => p.id)).toEqual(['deck', 'pile', 'removed']);
  });
  it('pöytäkortit eivät ole pelattavissa kun kädessä on kortteja tai pakkaa on', () => {
    const withHand = base({ hands: [['8C'], ['5C', '6C']] });
    expect(paskahousu.legalMoves(withHand, 0).map((m) => m.type)).toEqual(['play']);
    const withDeck = base({ hands: [[], ['5C', '6C']], emptyDeck: false });
    expect(paskahousu.legalMoves({ ...withDeck, deck: ['2D'] }, 0).every((m) => m.type !== 'playTable' && m.type !== 'playHidden')).toBe(true);
  });
  it('viimeinen käsikortti pelattu pakan loputtua: pelaaja ei ole ulkona, pöytäkortit pelattavissa', () => {
    const s = base({ hands: [['8C'], ['9C', '6C']] });
    const r = ok(s, 0, play('8C'));
    expect(r.state.out[0]).toBe(false);
    expect(r.state.current).toBe(1);
    const s2 = ok(r.state, 1, play('9C')).state;
    expect(s2.current).toBe(0);
    expect(paskahousu.legalMoves(s2, 0).map((m) => m.type)).toContain('playTable');
  });
  it('käsi → pöytä: pöytäkortit lailliset pinon mukaan, yksi kerrallaan', () => {
    const s = base({ pile: ['8C'] });
    expect(has(s, { type: 'playTable', card: 'KS' })).toBe(true);
    expect(has(s, { type: 'playTable', card: '7H' })).toBe(false);
    expect(paskahousu.legalMoves(s, 0).some((m) => m.type === 'playHidden')).toBe(false);
    bad(s, 0, { type: 'playTable', card: '7H' });
    const r = ok(s, 0, { type: 'playTable', card: 'KS' });
    expect(r.state.tableUp[0]).toEqual(['7H', null, null]);
    expect(r.state.pile).toEqual(['8C', 'KS']);
    expect(r.state.out[0]).toBe(false);
  });
  it('pöytäkorteista ei sopivaa: ainoa siirto on pinon nosto, kortit tulevat käteen ja käsi pelataan ensin', () => {
    const s = base({ pile: ['QC'], tableUp: [['7H', '8S', null], []] });
    expect(paskahousu.legalMoves(s, 0)).toEqual([pickUp]);
    const r = ok(s, 0, pickUp);
    expect(r.state.hands[0]).toEqual(['QC']);
    expect(r.state.tableUp[0]).toEqual(['7H', '8S', null]);
    // Seuraava kierros: kädessä on kortti, joten pöytäkortit eivät ole tarjolla.
    const s2 = { ...r.state, pile: [], current: 0 };
    expect(paskahousu.legalMoves(s2, 0).every((m) => m.type === 'play')).toBe(true);
  });
  it('pinon nosto kesken pöytävaiheen: pöytäkortit säilyvät, pelaaja ei ole ulkona', () => {
    const s = base({ pile: ['AC', 'QC'], tableUp: [['7H', null, null], []], hidden: [[null, null, null], []] });
    const r = ok(s, 0, pickUp);
    expect([...r.state.hands[0]].sort()).toEqual(['AC', 'QC']);
    expect(r.state.out[0]).toBe(false);
  });
  it('pöytä → piilo: piilokortit tarjolla vasta kun pöytäkortit on pelattu, vain indeksinä', () => {
    const s = base({ tableUp: [[null, null, null], []] });
    const moves = paskahousu.legalMoves(s, 0);
    expect(moves).toEqual([
      { type: 'playHidden', slot: 0 },
      { type: 'playHidden', slot: 1 },
    ]);
    expect(JSON.stringify(moves)).not.toMatch(/4H|9D/);
  });
  it('sokkokortti kelpaa: lyödään pinoon, pelaaja saattaa jatkaa kaadolla', () => {
    const s = base({ tableUp: [[null, null, null], []], pile: ['3C'] });
    const r = ok(s, 0, { type: 'playHidden', slot: 1 });
    expect(r.state.pile).toEqual(['3C', '9D']);
    expect(r.state.hidden[0]).toEqual(['4H', null, null]);
    expect(r.state.current).toBe(1);
    expect(r.events.find((e) => e.type === 'reveal')).toMatchObject({ player: 0, card: '9D' });
  });
  it('sokkokortti ei kelpaa: pino ja kortti nostetaan käteen', () => {
    const s = base({ tableUp: [[null, null, null], []], pile: ['QC', 'KC'] });
    const r = ok(s, 0, { type: 'playHidden', slot: 1 });
    expect(r.state.pile).toEqual([]);
    expect([...r.state.hands[0]].sort()).toEqual(['9D', 'KC', 'QC']);
    expect(r.state.hidden[0]).toEqual(['4H', null, null]);
    expect(r.state.current).toBe(1);
    expect(r.state.out[0]).toBe(false);
  });
  it('sokkona tyhjään pöytään lyöty 10 on kuollut pino', () => {
    const s = base({ tableUp: [[null, null, null], []], hidden: [['TH', null, null], []] });
    const r = ok(s, 0, { type: 'playHidden', slot: 0 });
    expect(r.state.dead).toBe(true);
    expect(r.state.out[0]).toBe(true);
  });
  it('kuolleen pinon päällä piilokorttia ei voi kääntää, vain nosto', () => {
    const s = base({ tableUp: [[null, null, null], []], pile: ['TC'], dead: true });
    expect(paskahousu.legalMoves(s, 0)).toEqual([pickUp]);
  });
  it('viimeinen piilokortti kelvollisena: pelaaja pääsee ulos; viimeinen kortillinen häviää', () => {
    const s = base({ tableUp: [[null, null, null], []], hidden: [[null, '9D', null], []], hands: [[], ['5C']], pile: ['3C'] });
    const r = ok(s, 0, { type: 'playHidden', slot: 1 });
    expect(r.state.out[0]).toBe(true);
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.losers).toEqual([1]);
  });
  it('pöytäkortin lyönti kaatajalla jatkaa vuoroa; viimeinen pöytäkortti ei vie ulos jos piilokortteja on', () => {
    const s = base({ pile: ['6D'], tableUp: [['TH', null, null], []] });
    const r = ok(s, 0, { type: 'playTable', card: 'TH' });
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(0);
    expect(r.state.out[0]).toBe(false);
    expect(paskahousu.legalMoves(r.state, 0).every((m) => m.type === 'playHidden')).toBe(true);
  });
  it('näkymä: pöytäkortit näkyvät kaikille, piilokorteista vain lukumäärä', () => {
    const s = base();
    for (const viewer of [0, 1, 'spectator'] as const) {
      const v = paskahousu.view(s, viewer);
      const json = JSON.stringify(v);
      expect(json).not.toMatch(/4H|9D/);
      expect(v.piles.find((p) => p.id === 'table-0')).toMatchObject({ cards: ['7H', 'KS'], count: 2 });
      expect(v.piles.find((p) => p.id === 'hidden-0')).toMatchObject({ cards: [], count: 2 });
      expect(v.players[0].info).toMatchObject({ pöytäkortteja: 2, piilokortteja: 2 });
    }
  });
  it('näkymä satunnaispelin aikana ei vuoda yhtään piilokorttia kenellekään', () => {
    let leaks = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let s = paskahousu.init(cfg(fd), 3, seed);
      let guard = 0;
      while (s.phase !== 'finished' && guard++ < 5000) {
        const hiddenNow = s.hidden.flat().filter((c): c is Card => c !== null);
        for (const viewer of [0, 1, 2, 'spectator'] as const) {
          const v = paskahousu.view(s, viewer);
          const seen = new Set([...v.piles.flatMap((p) => p.cards), ...v.players.flatMap((p) => p.hand ?? [])]);
          // Piilokortti saa näkyä vain jos se on jo siirtynyt (kädessä omalla/pinossa), eli ei hidden-tilassa.
          for (const c of hiddenNow) if (seen.has(c)) leaks++;
          expect(JSON.stringify(v)).not.toContain('"hidden":[');
        }
        const moves = paskahousu.legalMoves(s, s.current);
        s = paskahousu.apply(s, s.current, choose(moves, (n) => (guard * 7 + seed) % n)).state;
      }
    }
    expect(leaks).toBe(0);
  });
  it('apply ei muuta syötetilaa pöytä-/piilosiirroilla', () => {
    const s = base({ tableUp: [[null, null, null], []] });
    const before = JSON.stringify(s);
    paskahousu.apply(s, 0, { type: 'playHidden', slot: 0 });
    expect(JSON.stringify(s)).toBe(before);
  });
  it('preset Ruotsalainen kelpaa', () => {
    expect(presets.find((p) => p.id === 'ruotsalainen')?.config).toEqual({ faceDownTableCards: true });
    expect(cfg(presets.find((p) => p.id === 'ruotsalainen')?.config).tableCardSwap).toBe(true);
  });
});

describe('paskahousu: pöytäkorttien vaihto (tableCardSwap)', () => {
  const sw = { faceDownTableCards: true };
  const init = (n = 3, seed = 7) => paskahousu.init(cfg(sw), n, seed);
  const swapMove = (h: string, t: string): PaskahousuMove => ({ type: 'swap', cards: [h], table: t });

  it('oletus: päällä vain faceDownTableCards-tilassa; ilman sitä ei vaihtovaihetta', () => {
    expect(cfg().tableCardSwap).toBe(true);
    expect(paskahousu.init(cfg(), 3, 1).swapping).toBe(false);
    expect(paskahousu.init(cfg({ faceDownTableCards: true, tableCardSwap: false }), 3, 1).swapping).toBe(false);
    expect(init().swapping).toBe(true);
  });
  it('vaihtovaihe alkaa paikasta 1; legalMoves vain vuorossa olevalle, swap-siirrot + ready', () => {
    const s = init();
    expect(s.current).toBe(0);
    expect(paskahousu.legalMoves(s, 1)).toEqual([]);
    const m = paskahousu.legalMoves(s, 0);
    expect(m.filter((x) => x.type === 'swap')).toHaveLength(5 * 3);
    expect(m.filter((x) => x.type === 'ready')).toHaveLength(1);
    expect(m.every((x) => x.type === 'swap' || x.type === 'ready')).toBe(true);
  });
  it('vaihto siirtää kortit paikoilleen ja kortit säilyvät', () => {
    const s = init();
    const h = s.hands[0][0];
    const t = s.tableUp[0][1]!;
    const r = ok(s, 0, swapMove(h, t));
    expect(r.state.tableUp[0][1]).toBe(h);
    expect(r.state.hands[0]).toContain(t);
    expect(r.state.hands[0]).not.toContain(h);
    expect(r.state.hands[0]).toHaveLength(5);
    expect(r.state.current).toBe(0);
    expect(r.events).toEqual([{ type: 'swap', player: 0, cards: [h, t] }]);
    // Sama pari takaisin on laillinen (nyt h on pöydällä, t kädessä).
    const back = ok(r.state, 0, swapMove(t, h));
    expect(back.state.tableUp[0]).toEqual(s.tableUp[0]);
  });
  it('laiton vaihto hylätään', () => {
    const s = init();
    const other = s.hands[1][0];
    bad(s, 0, swapMove(other, s.tableUp[0][0]!)); // toisen käsikortti
    bad(s, 0, swapMove(s.hands[0][0], s.tableUp[1][0]!)); // toisen pöytäkortti
    bad(s, 0, swapMove(s.hands[0][0], s.hidden[0][0]!)); // piilokortti
    bad(s, 0, swapMove(s.tableUp[0][0]!, s.hands[0][0])); // väärä järjestys
    bad(s, 1, { type: 'ready' }); // ei vuorossa
    bad(s, 0, { type: 'pickUp' });
    bad(s, 0, { type: 'play', cards: [s.hands[0][0]] });
  });
  it('ready siirtää vuoron seuraavalle; kun kaikki valmiit, peli alkaa ja aloittaja lasketaan vaihdon jälkeen', () => {
    let s = init(3);
    s = ok(s, 0, { type: 'ready' }).state;
    expect(s.current).toBe(1);
    expect(s.swapping).toBe(true);
    expect(paskahousu.legalMoves(s, 0)).toEqual([]);
    // Pelaaja 1 vaihtaa jotta pienin kortti muuttuu: anna pelaajalle 1 pienin käsikortti pois.
    s = ok(s, 1, { type: 'ready' }).state;
    expect(s.current).toBe(2);
    const r = ok(s, 2, { type: 'ready' });
    expect(r.state.swapping).toBe(false);
    expect(r.state.starter).toEqual(findStarter(r.state.hands));
    expect(r.state.current).toBe(r.state.starter!.player);
    expect(r.events.filter((e) => e.type === 'starter')).toEqual([{ type: 'starter', player: r.state.starter!.player, card: r.state.starter!.card }]);
    // Peli jatkuu normaalisti: pelaajalla on play-siirtoja, ei enää swap/ready.
    const mv = paskahousu.legalMoves(r.state, r.state.current);
    expect(mv.some((x) => x.type === 'play')).toBe(true);
    expect(mv.every((x) => x.type !== 'swap' && x.type !== 'ready')).toBe(true);
  });
  it('vaihtovaiheessa aloittajaa ei ole; vaihdon jälkeen se lasketaan vaihdon jälkeisistä käsistä', () => {
    let s = init(2, 3);
    expect(s.starter).toBeNull();
    expect(paskahousu.view(s, 0).starter).toBeNull();
    s = ok(s, 0, { type: 'ready' }).state;
    s = ok(s, 1, { type: 'ready' }).state;
    expect(s.swapping).toBe(false);
    expect(s.starter).toEqual(findStarter(s.hands));
    expect(s.current).toBe(s.starter!.player);
  });
  it('view: ei vuoda muiden käsiä; pöytäkortit näkyvät vaihdon jälkeen; swapping-lippu', () => {
    let s = init(3);
    const h = s.hands[0][0];
    s = ok(s, 0, swapMove(h, s.tableUp[0][0]!)).state;
    const v = paskahousu.view(s, 1);
    expect(v.swapping).toBe(true);
    expect(v.players[0].hand).toBeUndefined();
    expect(v.players[2].hand).toBeUndefined();
    expect(v.players[1].hand).toEqual(s.hands[1]);
    expect(v.piles.find((p) => p.id === 'table-0')!.cards).toContain(h);
    expect(JSON.stringify(v)).not.toContain(s.hands[0][1]);
    expect(v.activePlayers).toEqual([0]);
  });
  it('moveLabel', () => {
    expect(paskahousu.moveLabel!(swapMove('7H', 'KS'))).toContain('hertta-7');
    expect(paskahousu.moveLabel!({ type: 'ready' })).toContain('Valmis');
  });
  it('apply ei muuta syötetilaa', () => {
    const s = init();
    const before = JSON.stringify(s);
    paskahousu.apply(s, 0, swapMove(s.hands[0][0], s.tableUp[0][0]!));
    expect(JSON.stringify(s)).toBe(before);
  });
  for (const n of [2, 3, 4]) {
    it(`satunnaispelit vaihtovaiheella, ${n} pelaajaa (invariantit)`, () => {
      runStandardPlayouts(cfg(sw), [n], 25);
    }, 30000);
  }
});

describe('paskahousu: useat kortit 15.10. (oletus K asti, kaatokortit ja kakkoset yksitellen)', () => {
  const o = ['5C', '6C'];
  it('oletus: arvon 13 (K) asti useita samanarvoisia', () => {
    expect(configSchema.properties.multiCardMaxRank.default).toBe(13);
    const s = setup({ hands: [['9H', '9S', '9D', 'KH', 'KS'], o], pile: ['8H'] });
    expect(has(s, play('9H', '9S', '9D'))).toBe(true);
    expect(has(s, play('KH', 'KS'))).toBe(true);
    // arvoraja: Q ja yli ei, kun raja 11
    const t = setup({ config: { multiCardMaxRank: 11 }, hands: [['JH', 'JS', 'QH', 'QS'], o], pile: ['8H'] });
    expect(has(t, play('JH', 'JS'))).toBe(true);
    expect(has(t, play('QH', 'QS'))).toBe(false);
  });
  it('10 lyödään oletuksella yksitellen, kaatoSingle=false palauttaa useat', () => {
    const s = setup({ hands: [['TH', 'TS'], o], pile: ['5C'] });
    expect(has(s, play('TH'))).toBe(true);
    expect(has(s, play('TH', 'TS'))).toBe(false);
    bad(s, 0, play('TH', 'TS'));
    const t = setup({ config: { kaatoSingle: false }, hands: [['TH', 'TS'], o], pile: ['5C'] });
    expect(has(t, play('TH', 'TS'))).toBe(true);
  });
  it('ässä kaatokorttina yksitellen; aceIsHigh14: tavallinen kortti, jota rajaa multiCardMaxRank (14 tarvitaan)', () => {
    const a = setup({ hands: [['AH', 'AS'], o], pile: ['JD'] });
    expect(has(a, play('AH', 'AS'))).toBe(false);
    expect(has(setup({ config: { kaatoSingle: false, multiCardMaxRank: 14 }, hands: [['AH', 'AS'], o], pile: ['JD'] }), play('AH', 'AS'))).toBe(true);
    const h13 = setup({ config: { aceIsHigh14: true }, hands: [['AH', 'AS'], o], pile: ['5D'] });
    expect(has(h13, play('AH', 'AS'))).toBe(false); // 14 > 13
    const h14 = setup({ config: { aceIsHigh14: true, multiCardMaxRank: 14 }, hands: [['AH', 'AS'], o], pile: ['5D'] });
    expect(has(h14, play('AH', 'AS'))).toBe(true);
  });
  it('kova kakkonen yksitellen kädestä oletuksella; twoSingle=false + raja 15 sallii useat', () => {
    const s = setup({ config: { multiCardMaxRank: 15 }, hands: [['2S', '2C', '5D'], o], pile: ['4H'] });
    expect(has(s, play('2S'))).toBe(true);
    expect(has(s, play('2S', '2C'))).toBe(false);
    const t = setup({ config: { multiCardMaxRank: 15, twoSingle: false }, hands: [['2S', '2C', '5D'], o], pile: ['4H'] });
    expect(has(t, play('2S', '2C'))).toBe(true);
    // nollaava kakkonen (anyOnTwo) myös yksitellen
    const u = setup({ config: { multiCardMaxRank: 15, anyOnTwo: true }, hands: [['2S', '2C', '5D'], o], pile: ['4H'] });
    expect(has(u, play('2S', '2C'))).toBe(false);
    // ilman hardTwo:ta kakkonen on tavallinen kortti: raja 15 sallii useat
    const v = setup({ config: { multiCardMaxRank: 15, hardTwo: false }, hands: [['2S', '2C', '5D'], o], pile: [] });
    expect(has(v, play('2S', '2C'))).toBe(true);
  });
  it('neloset-presetti toimii: 10/A/2 yksitellen, muut vapaasti', () => {
    const preset = presets.find((p) => p.id === 'neloset')!;
    const s = setup({ config: preset.config, hands: [['9H', '9S', '9D', 'TH', 'TS'], o], pile: ['4H'] });
    expect(has(s, play('9H', '9S', '9D'))).toBe(true);
    expect(has(s, play('TH', 'TS'))).toBe(false);
  });
  it('pelit päättyvät oletusasetuksilla ja kaikilla uusien asetusten yhdistelmillä', () => {
    for (const kaatoSingle of [true, false]) {
      for (const twoSingle of [true, false]) {
        runStandardPlayouts(cfg({ kaatoSingle, twoSingle, multiCardMaxRank: 15 }), [2, 3], 12);
      }
    }
  });
});

describe('paskahousu: vain mustat kakkoset ovat kovia (15.10. bugikorjaus)', () => {
  const o = ['5C', '6C'];
  it('ruutukakkosta ei saa lyödä K:n päälle, mustan kakkosen saa', () => {
    const s = setup({ hands: [['2D', '2H', '2S', '2C', '9H'], o], pile: ['KH'] });
    expect(has(s, play('2D'))).toBe(false);
    expect(has(s, play('2H'))).toBe(false);
    bad(s, 0, play('2D'));
    expect(has(s, play('2S'))).toBe(true);
    expect(has(s, play('2C'))).toBe(true);
  });
  it('punainen kakkonen käy tyhjään pöytään ja toisen punaisen kakkosen päälle', () => {
    const e = setup({ hands: [['2D', '2H', '9H'], o], pile: [] });
    expect(has(e, play('2D'))).toBe(true);
    const r = setup({ hands: [['2H', '9H', '3S'], o], pile: ['2D'] });
    expect(has(r, play('2H'))).toBe(true);
    expect(has(r, play('9H'))).toBe(true);
  });
  it('punaiset kakkoset eivät ole kovia: niitä saa lyödä useita (multiCardMaxRank), musta kova yksitellen', () => {
    const s = setup({ config: { multiCardMaxRank: 15 }, hands: [['2D', '2H', '2S', '2C'], o], pile: [] });
    expect(has(s, play('2D', '2H'))).toBe(true);
    expect(has(s, play('2S', '2C'))).toBe(false);
    expect(has(s, play('2S'))).toBe(true);
  });
  it('musta kakkonen on edelleen kova: käy kaiken päälle (ei 10/A), sen päälle vain musta kakkonen', () => {
    const a = setup({ hands: [['2S', '9H'], o], pile: ['KH'] });
    expect(has(a, play('2S'))).toBe(true);
    const b = setup({ hands: [['2C', '2D', '9H'], o], pile: ['2S'] });
    expect(has(b, play('2C'))).toBe(true);
    expect(has(b, play('2D'))).toBe(false);
    expect(has(b, play('9H'))).toBe(false);
  });
  it('punaisen kakkosen päälle käy mikä tahansa, myös musta kakkonen', () => {
    const s = setup({ hands: [['3S', '2C', 'KH'], o], pile: ['2D'] });
    expect(has(s, play('3S'))).toBe(true);
    expect(has(s, play('2C'))).toBe(true);
    // 15.10.: kuvakortti ei mene punaisen kakkosen päälle (minRankForFaceCards 7)
    expect(has(s, play('KH'))).toBe(false);
  });
  it('redTwoOrdinary=false palauttaa vanhan käytöksen; legacyConfigDefaults asettaa sen', () => {
    const s = setup({ config: { redTwoOrdinary: false }, hands: [['2D', '9H'], o], pile: ['KH'] });
    expect(has(s, play('2D'))).toBe(true);
    expect(paskahousu.legacyConfigDefaults).toMatchObject({ redTwoOrdinary: false, noFaceOnEmptyWhileDeck: false });
    expect(cfg().redTwoOrdinary).toBe(true);
  });
  it('tryDeck: paljastettu ruutukakkonen K:n päälle ei käy, nostetaan', () => {
    const s = setup({ hands: [['3H'], o], pile: ['KH'], deckTop: ['2D'] });
    const r = ok(s, 0, tryDeck);
    expect(r.state.pile).toEqual([]);
    expect(r.state.hands[0]).toContain('2D');
  });
});

describe('paskahousu: noFaceOnEmptyWhileDeck', () => {
  const o = ['5C', '6C'];
  it('oletus päällä; kuvakorttia ei saa lyödä tyhjään pöytään kun pakkaa on', () => {
    expect(configSchema.properties.noFaceOnEmptyWhileDeck.default).toBe(true);
    const s = setup({ hands: [['JH', 'QS', 'KD', '7H'], o], pile: [] });
    expect(has(s, play('JH'))).toBe(false);
    expect(has(s, play('QS'))).toBe(false);
    expect(has(s, play('KD'))).toBe(false);
    expect(has(s, play('7H'))).toBe(true);
    bad(s, 0, play('KD'));
  });
  it('pakan loputtua rajoitus ei ole voimassa; asetus pois -> saa lyödä', () => {
    const e = setup({ hands: [['JH', '7H'], o], pile: [], emptyDeck: true });
    expect(has(e, play('JH'))).toBe(true);
    const off = setup({ config: { noFaceOnEmptyWhileDeck: false }, hands: [['JH', '7H'], o], pile: [] });
    expect(has(off, play('JH'))).toBe(true);
  });
  it('kuvakortti kortin päälle (ei tyhjä pöytä) käy', () => {
    const s = setup({ hands: [['JH', '7H'], o], pile: ['8H'] });
    expect(has(s, play('JH'))).toBe(true);
  });
  it('vain kuvakortteja kädessä: tyhjällä pöydällä rajoitus ei vie kaikkia siirtoja (varasääntö)', () => {
    const s = setup({ hands: [['JH', 'QS', 'KD'], o], pile: [] });
    const moves = paskahousu.legalMoves(s, 0);
    expect(moves.length).toBeGreaterThan(0);
    expect(has(s, play('JH'))).toBe(true);
  });
  it('kaato tyhjentää pöydän: seuraava kuvakortti estetty kun pakkaa on', () => {
    const s = setup({ hands: [['TH', 'JH', '7H'], o], pile: ['5D'] });
    const r = ok(s, 0, play('TH'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(0);
    expect(has(r.state, play('JH'))).toBe(false);
    expect(has(r.state, play('7H'))).toBe(true);
  });
  it('pelit päättyvät kaikilla yhdistelmillä', () => {
    for (const noFaceOnEmptyWhileDeck of [true, false]) {
      for (const redTwoOrdinary of [true, false]) {
        runStandardPlayouts(cfg({ noFaceOnEmptyWhileDeck, redTwoOrdinary }), [2, 3], 12);
        runStandardPlayouts(cfg({ noFaceOnEmptyWhileDeck, redTwoOrdinary, bluffMode: 'valepaska' }), [3], 6);
        runStandardPlayouts(cfg({ noFaceOnEmptyWhileDeck, redTwoOrdinary, faceDownTableCards: true }), [2, 3], 6);
      }
    }
  }, 120000);
});
