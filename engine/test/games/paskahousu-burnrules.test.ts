import { describe, it, expect } from 'vitest';
import { standardDeck, sortCards, rankOf } from '../../src/core/cards.ts';
import type { Card } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { playRandomGame } from '../../src/core/testing.ts';
import { IllegalMoveError } from '../../src/core/types.ts';
import { configSchema, paskahousu } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

// Regressio (käyttäjä 26.10.): 10 ei saa kaataa J/Q/K:ta eikä ässä 2–9:ää. Kaatosääntö on voimassa
// kaikissa asetusyhdistelmissä paitsi aceIsHigh14-variantissa (tarkoituksella "10 kaataa kaiken", ks. alla).

const cfg = (o: Partial<PaskahousuConfig> = {}): PaskahousuConfig => resolveConfig<PaskahousuConfig>(configSchema, o);

function setup(o: { config?: Partial<PaskahousuConfig>; hands: Card[][]; pile?: Card[]; claims?: number[]; table?: Card[][]; deck?: Card[] }): PaskahousuState {
  const base = paskahousu.init(cfg(o.config), o.hands.length, 1);
  const used = [...o.hands.flat(), ...(o.pile ?? []), ...(o.table ?? []).flat(), ...(o.deck ?? [])];
  const rest = standardDeck().filter((c) => !used.includes(c));
  return {
    ...base,
    starter: null,
    starterAnnounced: true,
    hands: o.hands.map((h) => sortCards(h)),
    pile: [...(o.pile ?? [])],
    claims: o.claims ?? [],
    deck: o.deck ?? rest,
    removed: o.deck ? rest : [],
    removedBeforeDeal: [],
    burnHistory: [],
    current: 0,
    swapping: false,
    out: o.hands.map(() => false),
    tableUp: o.hands.map((_, i) => [...(o.table?.[i] ?? [])]),
    hidden: o.hands.map(() => []),
    swapReady: o.hands.map(() => false),
  };
}
const play = (...cards: Card[]): PaskahousuMove => ({ type: 'play', cards: sortCards(cards) });
const legal = (s: PaskahousuState, m: PaskahousuMove) => paskahousu.legalMoves(s, s.current).some((x) => JSON.stringify(x) === JSON.stringify(m));
const filler: Card[] = ['3C', '3D', '4C', '4D'];
const o: Card[] = ['5S', '6S', '8S'];

const variants: [string, Partial<PaskahousuConfig>][] = [
  ['oletukset', {}],
  ['6 korttia', { handSize: 6 }],
  ['pehmeä kakkonen', { hardTwo: false }],
  ['kakkosen päälle mikä tahansa', { anyOnTwo: true }],
  ['ei punaista kakkosta erikseen', { redTwoOrdinary: false }],
  ['kuvakortin pohja 3', { minRankForFaceCards: 3 }],
  ['ei kaatoSingle', { kaatoSingle: false }],
  ['useat kortit ilman rajaa', { multiCardMaxRank: 15 }],
  ['neljä samaa', { fourOfKindBurns: true }],
  ['pöytä- ja piilokortit', { faceDownTableCards: true }],
  ['kaksi pakkaa', { twoDecks: true }],
  ['legacy', { ...paskahousu.legacyConfigDefaults }],
];
const highs = ['JH', 'QS', 'KD', 'JC', 'QD', 'KH'] as const;
const lows = ['3H', '4S', '5D', '6C', '7H', '8S', '9D', '2D'] as const;

describe('paskahousu: 10 ei kaada J/Q/K:ta, ässä ei kaada 2–9:ää (kaikki lähteet)', () => {
  for (const [name, v] of variants) {
    it(`käsi: ${name}`, () => {
      for (const top of highs) {
        const s = setup({ config: v, hands: [['TS', ...filler], o], pile: [top] });
        expect(legal(s, play('TS'))).toBe(false);
        expect(() => paskahousu.apply(s, 0, play('TS'))).toThrow(IllegalMoveError);
        expect(paskahousu.explainIllegal!(s, 0, play('TS'))).toEqual({ code: 'paskahousu.tenOnlyOnLow', params: { topRank: top[0] } });
      }
      for (const top of lows) {
        const s = setup({ config: v, hands: [['AS', ...filler], o], pile: [top] });
        expect(legal(s, play('AS'))).toBe(false);
        expect(() => paskahousu.apply(s, 0, play('AS'))).toThrow(IllegalMoveError);
        // Kun punainen 2 ei ole erikseen pienin (redTwoOrdinary pois), se on kova kakkonen ja selitys on onTwoOnlyTwo.
        if (top !== '2D') expect(paskahousu.explainIllegal!(s, 0, play('AS'))?.code).toBe('paskahousu.aceOnlyOnFace');
        else expect(paskahousu.explainIllegal!(s, 0, play('AS'))).not.toBeNull();
      }
    });
    it(`kaikki laillisat siirrot (botit valitsevat näistä): ${name}`, () => {
      for (const top of highs) {
        const s = setup({ config: v, hands: [['TS', 'TH', 'AS', '9C', 'JC', ...filler], o], pile: [top] });
        for (const m of paskahousu.legalMoves(s, 0)) {
          if (m.type === 'play') expect(m.cards.some((c) => rankOf(c) === 10), `10 laillinen ${top}:n päällä`).toBe(false);
        }
      }
      for (const top of lows) {
        const s = setup({ config: v, hands: [['TS', 'AS', 'AH', 'KC', ...filler], o], pile: [top] });
        for (const m of paskahousu.legalMoves(s, 0)) {
          if (m.type === 'play') expect(m.cards.some((c) => rankOf(c) === 1), `A laillinen ${top}:n päällä`).toBe(false);
        }
      }
    });
  }

  it('avoin pöytäkortti (ruotsalainen): 10 J/Q/K:n päälle ja A 2–9:n päälle laiton', () => {
    for (const top of ['QH', 'KS']) {
      const s = setup({ config: { faceDownTableCards: true }, hands: [['5C'], o], pile: [top], table: [['TS', 'AH', '8D'], []] });
      expect(paskahousu.legalMoves(s, 0)).not.toContainEqual({ type: 'playTable', card: 'TS' });
      expect(() => paskahousu.apply(s, 0, { type: 'playTable', card: 'TS' })).toThrow(IllegalMoveError);
    }
    const s = setup({ config: { faceDownTableCards: true }, hands: [['5C'], o], pile: ['7H'], table: [['AS', 'TD'], []] });
    expect(paskahousu.legalMoves(s, 0)).not.toContainEqual({ type: 'playTable', card: 'AS' });
    expect(() => paskahousu.apply(s, 0, { type: 'playTable', card: 'AS' })).toThrow(IllegalMoveError);
  });

  it('pakasta käännetty 10 Q:n päälle ei kaada: pelaaja nostaa pinon', () => {
    const s = setup({ hands: [['3C', '4C'], o], pile: ['QH'], deck: ['5D', 'TS'] });
    const r = paskahousu.apply(s, 0, { type: 'tryDeck' });
    expect(r.state.pile).toEqual([]);
    expect(r.state.hands[0]).toEqual(expect.arrayContaining(['QH', 'TS']));
    expect(r.events.some((e) => e.type === 'burn')).toBe(false);
  });
  it('pakasta käännetty ässä 7:n päälle ei kaada: pelaaja nostaa pinon', () => {
    const s = setup({ hands: [['3C', '4C'], o], pile: ['7H'], deck: ['5D', 'AS'] });
    const r = paskahousu.apply(s, 0, { type: 'tryDeck' });
    expect(r.state.pile).toEqual([]);
    expect(r.events.some((e) => e.type === 'burn')).toBe(false);
  });

  it('valepaska: ilmoitus 10 Q:n päälle ja ilmoitus A 2–9:n päälle ei ole laillinen', () => {
    const base = { config: { bluffMode: 'valepaska' as const }, hands: [['TS', 'AS', ...filler], o] };
    const q = setup({ ...base, pile: ['QH'], claims: [12] });
    expect(legal(q, { type: 'play', cards: ['TS'], claim: 'T' })).toBe(false);
    expect(legal(q, { type: 'play', cards: ['AS'], claim: 'T' })).toBe(false);
    expect(legal(q, { type: 'play', cards: ['TS'], claim: 'A' })).toBe(true);
    const seven = setup({ ...base, pile: ['7H'], claims: [7] });
    expect(legal(seven, { type: 'play', cards: ['AS'], claim: 'A' })).toBe(false);
    expect(legal(seven, { type: 'play', cards: ['TS'], claim: 'A' })).toBe(false);
    expect(legal(seven, { type: 'play', cards: ['TS'], claim: 'T' })).toBe(true);
  });

  it('satunnaispelit (botin tapaan laillisista siirroista): 10 ei lyödä J/Q/K:n eikä A 3–9:n päälle', () => {
    let checked = 0;
    for (const [, v] of variants) {
      for (const n of [2, 3]) {
        for (let seed = 1; seed <= 3; seed++) {
          const conf = cfg(v);
          const res = playRandomGame(paskahousu, conf, n, seed);
          let s = paskahousu.init(conf, n, seed);
          for (const { player, move: bm } of res.moves) {
            const move = bm as PaskahousuMove;
            if (move.type === 'play' && s.pile.length > 0 && !s.dead) {
              const top = rankOf(s.pile[s.pile.length - 1]);
              const r = rankOf(move.cards[0]);
              expect(r === 10 && top >= 11 && top <= 13, 'botti löi 10:n kuvakortin päälle').toBe(false);
              expect(r === 1 && top >= 3 && top <= 9, 'botti löi ässän 3–9:n päälle').toBe(false);
              checked++;
            }
            s = paskahousu.apply(s, player, move).state;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  }, 120000);
});

describe('paskahousu: aceIsHigh14-variantti (avoin tulkintakysymys 26.10.)', () => {
  it('nykyinen, tarkoituksellinen käytös: ässä tavallinen ylin kortti ja 10 kaataa minkä tahansa kortin (myös Q)', () => {
    const s = setup({ config: { aceIsHigh14: true }, hands: [['TS', ...filler], o], pile: ['QH'] });
    expect(legal(s, play('TS'))).toBe(true);
  });
  it('oletuksena aceIsHigh14 on pois päältä', () => {
    expect(cfg().aceIsHigh14).toBe(false);
  });
});
