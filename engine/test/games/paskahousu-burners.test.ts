import { describe, it, expect } from 'vitest';
import { standardDeck, sortCards } from '../../src/core/cards.ts';
import type { Card } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { clientView } from '../../src/core/moves.ts';
import { checkInvariants, runStandardPlayouts } from '../../src/core/testing.ts';
import { IllegalMoveError } from '../../src/core/types.ts';
import { configSchema, paskahousu } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

const cfg = (o: Partial<PaskahousuConfig> = {}): PaskahousuConfig => resolveConfig<PaskahousuConfig>(configSchema, o);

function setup(o: { config?: Partial<PaskahousuConfig>; hands: Card[][]; pile?: Card[]; current?: number; emptyDeck?: boolean }): PaskahousuState {
  const base = paskahousu.init(cfg(o.config), o.hands.length, 1);
  const used = [...o.hands.flat(), ...(o.pile ?? [])];
  const rest = standardDeck().filter((c) => !used.includes(c));
  return {
    ...base,
    starter: null,
    starterAnnounced: true,
    hands: o.hands.map((h) => sortCards(h)),
    pile: [...(o.pile ?? [])],
    deck: o.emptyDeck ? [] : rest,
    removed: o.emptyDeck ? rest : [],
    removedBeforeDeal: [],
    burnHistory: [],
    current: o.current ?? 0,
    out: o.hands.map(() => false),
    tableUp: o.hands.map(() => []),
    hidden: o.hands.map(() => []),
    swapReady: o.hands.map(() => false),
  };
}
const play = (...cards: Card[]): PaskahousuMove => ({ type: 'play', cards: sortCards(cards) });
const has = (s: PaskahousuState, m: PaskahousuMove, p = s.current) => paskahousu.legalMoves(s, p).some((x) => JSON.stringify(x) === JSON.stringify(m));
const ex = (s: PaskahousuState, m: PaskahousuMove) => paskahousu.explainIllegal!(s, s.current, m);
const filler: Card[] = ['3C', '3D', '4C', '4D'];
const o: Card[] = ['5S', '6S', '8S'];
const burnFour: PaskahousuMove = { type: 'burnFour' };
const keepFour: PaskahousuMove = { type: 'keepFour' };

describe('paskahousu: kaatokorttien kiinteät perussäännöt', () => {
  it('ässän saa lyödä vain kuvakortin päälle ja se kaataa', () => {
    for (const face of ['JH', 'QS', 'KD']) {
      const s = setup({ hands: [['AS', ...filler], o], pile: [face] });
      expect(has(s, play('AS'))).toBe(true);
      const r = paskahousu.apply(s, 0, play('AS'));
      checkInvariants(paskahousu, r.state);
      expect(r.state.pile).toEqual([]);
      expect(r.state.current).toBe(0);
      expect(r.events.some((e) => e.type === 'burn')).toBe(true);
    }
  });
  it('ässä muiden päälle on laiton: 3–9, 10, ässä, punainen 2', () => {
    for (const top of ['3H', '9H', 'TH', 'AH', '2D']) {
      const s = setup({ hands: [['AS', ...filler], o], pile: [top] });
      expect(has(s, play('AS'))).toBe(false);
      expect(ex(s, play('AS'))).toEqual({ code: 'paskahousu.aceOnlyOnFace', params: { topRank: top === '2D' ? '2' : top[0] } });
      expect(() => paskahousu.apply(s, 0, play('AS'))).toThrow(IllegalMoveError);
    }
  });
  it('10 saa lyödä vain 2–9:n päälle (myös punainen 2) ja se kaataa', () => {
    for (const top of ['3H', '9H', '2D']) {
      const s = setup({ hands: [['TS', ...filler], o], pile: [top] });
      expect(has(s, play('TS'))).toBe(true);
      const r = paskahousu.apply(s, 0, play('TS'));
      expect(r.state.pile).toEqual([]);
      expect(r.state.current).toBe(0);
    }
  });
  it('10 kuvakortin, ässän tai 10:n päälle on laiton', () => {
    for (const top of ['JH', 'QH', 'KH', 'AH', 'TH']) {
      const s = setup({ hands: [['TS', ...filler], o], pile: [top] });
      expect(has(s, play('TS'))).toBe(false);
      expect(ex(s, play('TS'))).toEqual({ code: 'paskahousu.tenOnlyOnLow', params: { topRank: top[0] } });
    }
  });
  it('musta kova kakkonen: edelleen vain kakkonen sen päälle', () => {
    const s = setup({ hands: [['TS', 'AS', '2C', ...filler], o], pile: ['2S'] });
    expect(has(s, play('TS'))).toBe(false);
    expect(has(s, play('AS'))).toBe(false);
    expect(has(s, play('2C'))).toBe(true);
    expect(ex(s, play('AS'))?.code).toBe('paskahousu.onTwoOnlyTwo');
  });
  it('tyhjään pöytään lyöty 10/A on edelleen kuollut pino', () => {
    for (const c of ['TS', 'AS'] as Card[]) {
      const s = setup({ hands: [[c, ...filler], o] });
      expect(has(s, play(c))).toBe(true);
      const r = paskahousu.apply(s, 0, play(c));
      expect(r.state.dead).toBe(true);
      expect(r.state.current).toBe(1);
    }
  });
  it('aceIsHigh14: ässä on tavallinen ylin kortti, sääntö ei koske', () => {
    const s = setup({ config: { aceIsHigh14: true }, hands: [['AS', 'TS', ...filler], o], pile: ['9H'] });
    expect(has(s, play('AS'))).toBe(true);
    expect(has(s, play('TS'))).toBe(true);
    const k = setup({ config: { aceIsHigh14: true }, hands: [['TS', ...filler], o], pile: ['KH'] });
    expect(has(k, play('TS'))).toBe(true);
  });
  it('valepaska: ilmoitukset noudattavat samaa sääntöä', () => {
    const s = setup({ config: { bluffMode: 'valepaska' }, hands: [['5C', ...filler], o] });
    s.pile = ['9H'];
    s.claims = [9];
    expect(has(s, { type: 'play', cards: ['5C'], claim: 'A' })).toBe(false);
    expect(has(s, { type: 'play', cards: ['5C'], claim: 'T' })).toBe(true);
    s.claims = [12];
    expect(has(s, { type: 'play', cards: ['5C'], claim: 'A' })).toBe(true);
    expect(has(s, { type: 'play', cards: ['5C'], claim: 'T' })).toBe(false);
  });
  it('kaatokorttien perussääntö koskee myös palautettua vanhaa configia', () => {
    const legacy = { ...cfg(), ...paskahousu.legacyConfigDefaults };
    const s = setup({ config: legacy, hands: [['AS', ...filler], o], pile: ['9H'] });
    expect(has(s, play('AS'))).toBe(false);
  });
});

describe('paskahousu: neljä samaa valintana', () => {
  const four = (extra: Partial<PaskahousuConfig> = {}) =>
    setup({ config: { multiCardMaxRank: 15, ...extra }, hands: [['7S', '7C', 'JH', ...filler], o], pile: ['7H', '7D'] });
  it('oletukset: fourOfKindBurns päällä, valinta päällä; legacy ilman valintaa', () => {
    expect(configSchema.properties.fourOfKindBurns.default).toBe(true);
    expect(configSchema.properties.fourOfKindChoice.default).toBe(true);
    expect(paskahousu.legacyConfigDefaults).toMatchObject({ fourOfKindBurns: false, fourOfKindChoice: false });
  });
  it('neljännen jälkeen lyöjällä on vain burnFour/keepFour', () => {
    const r = paskahousu.apply(four(), 0, play('7S', '7C'));
    checkInvariants(paskahousu, r.state);
    expect(r.state.pile).toHaveLength(4);
    expect(r.state.current).toBe(0);
    expect(paskahousu.legalMoves(r.state, 0)).toEqual([burnFour, keepFour]);
    expect(paskahousu.legalMoves(r.state, 1)).toEqual([]);
    expect(r.events.some((e) => e.type === 'burn')).toBe(false);
  });
  it('muut siirrot hylätään koodilla paskahousu.fourChoicePending', () => {
    const r = paskahousu.apply(four(), 0, play('7S', '7C'));
    expect(ex(r.state, { type: 'pickUp' })).toEqual({ code: 'paskahousu.fourChoicePending' });
    expect(ex(r.state, play('JH'))).toEqual({ code: 'paskahousu.fourChoicePending' });
    expect(() => paskahousu.apply(r.state, 0, { type: 'pickUp' })).toThrow(IllegalMoveError);
    expect(() => paskahousu.apply(r.state, 1, burnFour)).toThrow(IllegalMoveError);
  });
  it('burnFour: sama burn-tapahtuma, pino poistetaan, lyöjä jatkaa', () => {
    const r1 = paskahousu.apply(four(), 0, play('7S', '7C'));
    const r2 = paskahousu.apply(r1.state, 0, burnFour);
    checkInvariants(paskahousu, r2.state);
    expect(r2.events).toContainEqual({ type: 'burn', player: 0, count: 4 });
    expect(r2.state.pile).toEqual([]);
    expect(r2.state.removed).toHaveLength(4);
    expect(r2.state.current).toBe(0);
    expect(paskahousu.legalMoves(r2.state, 0).some((m) => m.type === 'play')).toBe(true);
  });
  it('keepFour: pino jää, vuoro seuraavalle', () => {
    const r1 = paskahousu.apply(four(), 0, play('7S', '7C'));
    const r2 = paskahousu.apply(r1.state, 0, keepFour);
    checkInvariants(paskahousu, r2.state);
    expect(r2.state.pile).toHaveLength(4);
    expect(r2.state.current).toBe(1);
    expect(r2.events.some((e) => e.type === 'burn')).toBe(false);
    expect(has(r2.state, { type: 'pickUp' }, 1)).toBe(true);
  });
  it('laiton burnFour/keepFour ilman odottavaa valintaa', () => {
    const s = four();
    expect(ex(s, burnFour)).toEqual({ code: 'paskahousu.noFourChoice' });
    expect(() => paskahousu.apply(s, 0, keepFour)).toThrow(IllegalMoveError);
  });
  it('neljäs kortti kolmen päälle (eri lyöjien kortit) tarjoaa valinnan', () => {
    const s = setup({ hands: [['7S', ...filler], o], pile: ['7H', '7D', '7C'] });
    const r = paskahousu.apply(s, 0, play('7S'));
    expect(paskahousu.legalMoves(r.state, 0)).toEqual([burnFour, keepFour]);
  });
  it('punaiset ja mustat kakkoset eivät yhdessä ole neljä samaa', () => {
    const s = setup({
      hands: [['2C', ...filler], o],
      pile: ['2H', '2D', '2S'],
    });
    const r = paskahousu.apply(s, 0, play('2C'));
    expect(r.state.pile).toEqual(['2H', '2D', '2S', '2C']);
    expect(r.state.fourPending).toBe(false);
    expect(r.events.some((e) => e.type === 'burn')).toBe(false);
  });
  it('keepFourin jälkeen viides samanarvoinen tarjoaa valinnan uudelleen', () => {
    const s = setup({ config: { twoDecks: true }, hands: [['7S', ...filler], ['7S', '8C', '9C']], pile: ['7H', '7D', '7C', '7S'] });
    const r = paskahousu.apply(s, 0, play('7S'));
    expect(r.state.pile).toHaveLength(5);
    expect(paskahousu.legalMoves(r.state, 0)).toEqual([burnFour, keepFour]);
  });
  it('refillAfterFourChoice: oletus päällä, legacy pois', () => {
    expect(configSchema.properties.refillAfterFourChoice.default).toBe(true);
    expect(paskahousu.legacyConfigDefaults).toMatchObject({ refillAfterFourChoice: false });
  });
  const small = (extra: Partial<PaskahousuConfig> = {}) =>
    setup({ config: { multiCardMaxRank: 15, ...extra }, hands: [['7S', '7C', 'JH'], o], pile: ['7H', '7D'] });
  it('T7: neljäs lyönti ei nosta; burnFour -> burn sitten draw; keepFour -> draw', () => {
    const r1 = paskahousu.apply(small(), 0, play('7S', '7C'));
    expect(r1.events.some((e) => e.type === 'draw' || e.type === 'drawn')).toBe(false);
    const r2 = paskahousu.apply(r1.state, 0, burnFour);
    checkInvariants(paskahousu, r2.state);
    expect(r2.events.map((e) => e.type)).toEqual(['burn', 'draw', 'drawn']);
    expect(r2.state.hands[0]).toHaveLength(cfg().handSize);
    const r3 = paskahousu.apply(r1.state, 0, keepFour);
    checkInvariants(paskahousu, r3.state);
    expect(r3.events.map((e) => e.type)).toEqual(['draw', 'drawn']);
    expect(r3.state.hands[0]).toHaveLength(cfg().handSize);
    expect(r3.state.current).toBe(1);
  });
  it('T7 legacy (refillAfterFourChoice=false): nosto heti lyönnin jälkeen kuten ennen', () => {
    const r1 = paskahousu.apply(small({ refillAfterFourChoice: false }), 0, play('7S', '7C'));
    expect(r1.events.map((e) => e.type)).toEqual(['play', 'draw', 'drawn']);
    const r2 = paskahousu.apply(r1.state, 0, burnFour);
    expect(r2.events.map((e) => e.type)).toEqual(['burn']);
    const r3 = paskahousu.apply(r1.state, 0, keepFour);
    expect(r3.events).toEqual([]);
  });
  it('T7: käsi tyhjenee neljännellä mutta pakkaa jää: ei ulos, valinta, nosto valinnan jälkeen', () => {
    const s = setup({ hands: [['7S'], o], pile: ['7H', '7D', '7C'] });
    const r1 = paskahousu.apply(s, 0, play('7S'));
    expect(r1.state.out[0]).toBe(false);
    expect(r1.state.fourPending).toBe(true);
    expect(paskahousu.legalMoves(r1.state, 0)).toEqual([burnFour, keepFour]);
    const r2 = paskahousu.apply(r1.state, 0, burnFour);
    checkInvariants(paskahousu, r2.state);
    expect(r2.state.hands[0]).toHaveLength(cfg().handSize);
    expect(r2.events.map((e) => e.type)).toEqual(['burn', 'draw', 'drawn']);
  });
  it('fourOfKindChoice=false: vanha automaattikaato', () => {
    const r = paskahousu.apply(four({ fourOfKindChoice: false }), 0, play('7S', '7C'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(0);
    expect(r.events).toContainEqual({ type: 'burn', player: 0, count: 4 });
  });
  it('fourOfKindBurns=false: ei kaatoa eikä valintaa', () => {
    const r = paskahousu.apply(four({ fourOfKindBurns: false }), 0, play('7S', '7C'));
    expect(r.state.pile).toHaveLength(4);
    expect(r.state.current).toBe(1);
  });
  it('viimeisen kortin lyönyt pääsee ulos: kaato automaattisesti, ei valintaa', () => {
    const s = setup({ emptyDeck: true, hands: [['7S'], o], pile: ['7H', '7D', '7C'] });
    const r = paskahousu.apply(s, 0, play('7S'));
    expect(r.state.out[0]).toBe(true);
    expect(r.state.pile).toEqual([]);
    expect(r.events.some((e) => e.type === 'burn')).toBe(true);
    expect(paskahousu.legalMoves(r.state, 1).some((m) => m.type === 'burnFour')).toBe(false);
  });
  it('näkymä: fourChoice-lippu vain odottavan valinnan aikana, ei vuoda piilotietoa', () => {
    const r = paskahousu.apply(four(), 0, play('7S', '7C'));
    expect(clientView(paskahousu, r.state, 0).fourChoice).toBe(true);
    expect(clientView(paskahousu, r.state, 1).fourChoice).toBe(true);
    expect(clientView(paskahousu, four(), 0).fourChoice).toBe(false);
    expect(clientView(paskahousu, r.state, 0).legalMoves.map((m) => m.move)).toEqual([burnFour, keepFour]);
    expect(clientView(paskahousu, r.state, 1).legalMoves).toEqual([]);
    expect(clientView(paskahousu, r.state, 1).players[0].hand).toBeUndefined();
  });
  it('valepaska: neljän samaa kaato ei käytä valintaa vaan epäily/hyväksy-ikkunaa', () => {
    const s = setup({ config: { bluffMode: 'valepaska', multiCardMaxRank: 15 }, hands: [['7S', '7C', ...filler], o] });
    s.pile = ['7H', '7D'];
    s.claims = [7, 7];
    s.lastPlay = { player: 1, count: 2 };
    const r = paskahousu.apply(s, 0, { type: 'play', cards: sortCards(['7S', '7C']), claim: '7' });
    expect(r.state.burnPending).toBe(true);
    expect(r.state.current).toBe(1);
    expect(paskahousu.legalMoves(r.state, 1).map((m) => m.type).sort()).toEqual(['accept', 'challenge']);
  });
});

describe('paskahousu: kaatohistoria paljastetaan vasta pelin päätyttyä', () => {
  it('tallentaa kaadot ryhmittäin muodostumisjärjestyksessä ja merkitsee kaatokortin', () => {
    const s = setup({ emptyDeck: true, hands: [['TS'], ['6C']], pile: ['5H'] });
    s.removedBeforeDeal = ['AC', 'AD', 'AH', 'AS', '2C'];
    const before = clientView(paskahousu, s, 0);
    expect(before.result).toBeNull();
    for (const card of s.removedBeforeDeal) expect(JSON.stringify(before)).not.toContain(`"${card}"`);

    const r = paskahousu.apply(s, 0, play('TS'));
    expect(r.state.phase).toBe('finished');
    expect(r.state.burnHistory).toEqual([{ cards: ['5H', 'TS'], burnCard: 'TS' }]);
    expect(r.state.result?.details).toMatchObject({
      burnHistory: [{ cards: ['5H', 'TS'], burnCard: 'TS' }],
      removedBeforeDeal: ['AC', 'AD', 'AH', 'AS', '2C'],
    });
  });
});

describe('paskahousu: käden järjestys (punaiset kakkoset pienimpiä)', () => {
  const valueOf = (c: Card): number => {
    const r = c[0] === 'A' ? 14 : c[0] === 'T' ? 10 : c[0] === 'J' ? 11 : c[0] === 'Q' ? 12 : c[0] === 'K' ? 13 : Number(c[0]);
    if (r === 2) return c[1] === 'H' || c[1] === 'D' ? 2 : 15;
    return r;
  };
  it('punainen 2 vasemmalla, musta 2 oikealla (init, nosto)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = paskahousu.init(cfg(), 3, seed);
      for (const h of s.hands) expect(h.map(valueOf)).toEqual([...h.map(valueOf)].sort((a, b) => a - b));
    }
    const s = setup({ hands: [['KC', '2S', '3H'], ['5C']], pile: ['2D', '2C'].slice(0, 1) });
    const r = paskahousu.apply(s, 0, { type: 'pickUp' });
    expect(r.state.hands[0]).toEqual(['2D', '3H', 'KC', '2S']);
  });
  it('legacy (redTwoOrdinary=false): kaikki kakkoset oikealla kuten ennen', () => {
    const s = paskahousu.init(cfg({ redTwoOrdinary: false }), 3, 7);
    for (const h of s.hands) {
      const v = h.map((c) => (c[0] === '2' ? 15 : valueOf(c)));
      expect(v).toEqual([...v].sort((a, b) => a - b));
    }
  });
});

describe('paskahousu: satunnaispelit uusilla säännöillä', () => {
  const choose = (moves: PaskahousuMove[], pick: (n: number) => number): PaskahousuMove => {
    const bf = moves.find((m) => m.type === 'burnFour');
    if (bf) return pick(3) === 0 ? moves[pick(moves.length)] : bf;
    const ready = moves.find((m) => m.type === 'ready');
    if (ready) return pick(3) === 0 ? moves[pick(moves.length)] : ready;
    const others = moves.filter((m) => m.type !== 'pickUp');
    if (others.length > 0 && pick(12) !== 0) return pick(3) !== 0 ? others[0] : others[pick(others.length)];
    return moves[pick(moves.length)];
  };
  const variants: [string, Partial<PaskahousuConfig>][] = [
    ['oletukset', {}],
    ['neloset-esiasetus', { fourOfKindBurns: true, multiCardMaxRank: 15 }],
    ['ilman valintaa', { fourOfKindChoice: false }],
    ['legacy', { fourOfKindChoice: false, fourOfKindBurns: false }],
    ['ruotsalainen', { faceDownTableCards: true }],
    ['valepaska', { bluffMode: 'valepaska' }],
  ];
  for (const [name, v] of variants) {
    it(`satunnaispelit: ${name}`, () => {
      runStandardPlayouts(paskahousu, cfg(v), v.faceDownTableCards ? [2, 3, 4] : [2, 3, 5], v.faceDownTableCards ? 20 : 8, { choose: choose as never });
    }, 60000);
  }
});
