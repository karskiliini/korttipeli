import { describe, it, expect } from 'vitest';
import { sameMultiset } from '../../src/core/cards.ts';
import type { Card } from '../../src/core/cards.ts';
import { resolveConfig, summarizeConfig } from '../../src/core/config.ts';
import { checkInvariants, runStandardPlayouts as runPlayouts } from '../../src/core/testing.ts';
import { ConfigError } from '../../src/core/types.ts';
import { configSchema, paskahousu, presets } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

const cfg = (o: Partial<PaskahousuConfig> = {}): PaskahousuConfig => resolveConfig<PaskahousuConfig>(configSchema, o);

const choose = (moves: PaskahousuMove[], pick: (n: number) => number): PaskahousuMove => {
  const ready = moves.find((m) => m.type === 'ready');
  if (ready) return pick(3) === 0 ? moves[pick(moves.length)] : ready;
  const others = moves.filter((m) => m.type !== 'pickUp');
  if (others.length > 0 && pick(12) !== 0) return pick(3) !== 0 ? others[0] : others[pick(others.length)];
  return moves[pick(moves.length)];
};

/** Monijoukkovähennys. */
function minus(all: Card[], used: Card[]): Card[] {
  const rest = [...all];
  for (const c of used) rest.splice(rest.indexOf(c), 1);
  return rest;
}

/** Käsin rakennettu kahden pakan tila; loput kortit poistettuihin, ei pakkaa. */
function setup(o: { config?: Partial<PaskahousuConfig>; hands: Card[][]; pile?: Card[]; tableUp?: (Card | null)[][]; swapping?: boolean }): PaskahousuState {
  const c = cfg({ twoDecks: true, ...o.config });
  const base = paskahousu.init(c, o.hands.length, 1);
  const used = [...o.hands.flat(), ...(o.pile ?? []), ...(o.tableUp ?? []).flat().filter((x): x is Card => x !== null)];
  return {
    ...base,
    starter: null,
    starterAnnounced: true,
    hands: o.hands.map((h) => [...h]),
    pile: [...(o.pile ?? [])],
    deck: [],
    removed: minus(paskahousu.fullDeck(c, o.hands.length), used),
    removedBeforeDeal: [],
    burnHistory: [],
    current: 0,
    tableUp: o.tableUp ?? o.hands.map(() => []),
    hidden: o.hands.map(() => []),
    swapping: o.swapping ?? false,
    swapReady: o.hands.map(() => false),
  };
}

describe('paskahousu: kaksi pakkaa (twoDecks)', () => {
  it('pakka on 104 korttia ja korttien säilyvyys pitää (monijoukko)', () => {
    const c = cfg({ twoDecks: true });
    expect(paskahousu.fullDeck(c, 4)).toHaveLength(104);
    expect(paskahousu.fullDeck(cfg(), 4)).toHaveLength(52);
    const s = paskahousu.init(c, 4, 3);
    expect(sameMultiset(paskahousu.allCards(s), paskahousu.fullDeck(c, 4))).toBe(true);
    checkInvariants(paskahousu, s);
  });

  for (const n of [5, 6, 7, 8]) {
    it(`ruotsalainen, ${n} pelaajaa: satunnaispelit`, () => {
      runPlayouts(paskahousu, cfg({ faceDownTableCards: true, twoDecks: true }), [n], 10, { choose: choose as never });
    }, 60000);
  }
  it('ruotsalainen 6 korttia + neljä samaa + ilman vaihtoa, 8 pelaajaa', () => {
    runPlayouts(paskahousu, cfg({ faceDownTableCards: true, twoDecks: true, handSize: 6, fourOfKindBurns: true, tableCardSwap: false }), [8], 8, { choose: choose as never });
  }, 60000);
  it('tavallinen paskahousu ja valepaska kahdella pakalla', () => {
    runPlayouts(paskahousu, cfg({ twoDecks: true, fourOfKindBurns: true, multiCardMaxRank: 15 }), [2, 5, 8], 6, { choose: choose as never });
    runPlayouts(paskahousu, cfg({ twoDecks: true, bluffMode: 'valepaska' }), [3, 6], 6, { choose: choose as never });
  }, 60000);

  it('validointi: ruotsalainen 6 pelaajalla ilman twoDecks -> virhe joka ehdottaa twoDecks', () => {
    expect(() => paskahousu.init(cfg({ faceDownTableCards: true }), 6, 1)).toThrow(ConfigError);
    expect(() => paskahousu.init(cfg({ faceDownTableCards: true }), 6, 1)).toThrow(/twoDecks/);
    expect(() => paskahousu.init(cfg({ faceDownTableCards: true, twoDecks: true }), 6, 1)).not.toThrow();
    // twoDecks=false: käytös ennallaan (4 pelaajaa ok, 5 ei)
    expect(() => paskahousu.init(cfg({ faceDownTableCards: true }), 4, 1)).not.toThrow();
    expect(() => paskahousu.init(cfg({ faceDownTableCards: true }), 5, 1)).toThrow(ConfigError);
  });

  it('esiasetus ja asetusyhteenveto', () => {
    expect(presets.find((p) => p.name === 'Ruotsalainen (2 pakkaa)')?.config).toEqual({ faceDownTableCards: true, twoDecks: true });
    expect(summarizeConfig(configSchema, cfg({ twoDecks: true }))).toContain('Kaksi pakkaa: kyllä');
    expect(summarizeConfig(configSchema, cfg())).toContain('Kaksi pakkaa: ei');
  });

  it('kaksi identtistä korttia: lyönti poistaa vain yhden, siirrot ilman kaksoiskappaleita', () => {
    const s = setup({ hands: [['7H', '7H', '9C'], ['4D', '4D', '5C']], config: { multiCardMaxRank: 7 } });
    const moves = paskahousu.legalMoves(s, 0);
    const plays = moves.filter((m) => m.type === 'play') as Extract<PaskahousuMove, { type: 'play' }>[];
    const keys = plays.map((m) => m.cards.join(','));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('7H');
    expect(keys).toContain('7H,7H');
    const r = paskahousu.apply(s, 0, { type: 'play', cards: ['7H'] });
    expect(r.state.hands[0]).toEqual(['7H', '9C']);
    expect(r.state.pile).toEqual(['7H']);
    checkInvariants(paskahousu, r.state);
    const r2 = paskahousu.apply(s, 0, { type: 'play', cards: ['7H', '7H'] });
    expect(r2.state.hands[0]).toEqual(['9C']);
    expect(r2.state.pile).toEqual(['7H', '7H']);
  });

  it('kaksi samaa pöytäkorttia: lyönti ja vaihto koskevat vain yhtä', () => {
    const tableUp: (Card | null)[][] = [['8S', '8S', '9D'], ['3C', '3D', '4C']];
    const s = setup({ config: { faceDownTableCards: true, tableCardSwap: false, multiCardMaxRank: 7 }, hands: [[], ['6C']], tableUp });
    const pt = paskahousu.legalMoves(s, 0).filter((m) => m.type === 'playTable');
    expect(pt.map((m) => (m as { card: string }).card).sort()).toEqual(['8S', '9D']);
    const r = paskahousu.apply(s, 0, { type: 'playTable', card: '8S' });
    expect(r.state.tableUp[0]).toEqual([null, '8S', '9D']);
    expect(r.state.pile).toEqual(['8S']);

    const sw = setup({ config: { faceDownTableCards: true }, hands: [['KC'], ['6C']], tableUp, swapping: true });
    const swaps = paskahousu.legalMoves(sw, 0).filter((m) => m.type === 'swap');
    expect(swaps).toHaveLength(3 - 1); // KC <-> 8S ja KC <-> 9D
    const r2 = paskahousu.apply(sw, 0, { type: 'swap', cards: ['KC'], table: '8S' });
    expect(r2.state.tableUp[0]).toEqual(['KC', '8S', '9D']);
    expect(r2.state.hands[0]).toEqual(['8S']);
    checkInvariants(paskahousu, r2.state);
  });

  it('neljä samaa kaataa: kaksi pakkaa, identtiset kortit', () => {
    const s = setup({ config: { fourOfKindBurns: true, fourOfKindChoice: false, multiCardMaxRank: 15 }, hands: [['5H', '5H', '9C'], ['4C']], pile: ['5C', '5C'] });
    const r = paskahousu.apply(s, 0, { type: 'play', cards: ['5H', '5H'] });
    expect(r.state.pile).toEqual([]);
    expect(r.events.some((e) => e.type === 'burn')).toBe(true);
    expect(r.state.current).toBe(0); // kaataja jatkaa
    checkInvariants(paskahousu, r.state);
  });

  it('neljä samaa kaataa: kolme päällä + yksi; viisi päällimmäistä samaa myös; ilman optiota ei', () => {
    const s = setup({ config: { fourOfKindBurns: true, fourOfKindChoice: false, multiCardMaxRank: 15 }, hands: [['5H', '9C'], ['4C']], pile: ['5C', '5C', '5D'] });
    expect(paskahousu.apply(s, 0, { type: 'play', cards: ['5H'] }).state.pile).toEqual([]);
    const s2 = setup({ config: { fourOfKindBurns: true, fourOfKindChoice: false, multiCardMaxRank: 15 }, hands: [['5H', '5S', '5S', '9C'], ['4C']], pile: ['5C', '5C'] });
    expect(paskahousu.apply(s2, 0, { type: 'play', cards: ['5H', '5S', '5S'] }).state.pile).toEqual([]);
    const s3 = setup({ hands: [['5H', '9C'], ['4C']], pile: ['5C', '5C', '5D'] });
    expect(paskahousu.apply(s3, 0, { type: 'play', cards: ['5H'] }).state.pile).toHaveLength(4);
  });

  it('valepaska kahdella pakalla: siirrot ilman kaksoiskappaleita, epäily toimii, pino piilossa', () => {
    const s = setup({ config: { bluffMode: 'valepaska' }, hands: [['7H', '7H', '9C'], ['4D', '4D']] });
    const plays = paskahousu.legalMoves(s, 0).filter((m) => m.type === 'play') as Extract<PaskahousuMove, { type: 'play' }>[];
    const keys = plays.map((m) => `${m.cards.join(',')}/${m.claim}`);
    expect(new Set(keys).size).toBe(keys.length);
    const r = paskahousu.apply(s, 0, { type: 'play', cards: ['7H'], claim: '7' });
    expect(r.state.hands[0]).toEqual(['7H', '9C']);
    const v = paskahousu.view(r.state, 1);
    expect(v.piles.find((p) => p.id === 'pile')!.cards).toEqual([]);
    const c = paskahousu.apply(r.state, 1, { type: 'challenge' });
    expect(c.events.find((e) => e.type === 'reveal')).toMatchObject({ lie: false });
    checkInvariants(paskahousu, c.state);
  });

  it('view ei paljasta muiden käsiä eikä piilokortteja', () => {
    const s = paskahousu.init(cfg({ faceDownTableCards: true, twoDecks: true }), 6, 5);
    const v = paskahousu.view(s, 0);
    expect(v.players[1].hand).toBeUndefined();
    expect(v.piles.filter((p) => p.id.startsWith('hidden-')).every((p) => p.cards.length === 0)).toBe(true);
  });
});
