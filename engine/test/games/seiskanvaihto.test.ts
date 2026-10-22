import { describe, expect, it } from 'vitest';
import { sameMultiset } from '../../src/core/cards.ts';
import type { Card, Suit } from '../../src/core/cards.ts';
import { defaultConfig, resolveConfig } from '../../src/core/config.ts';
import { seedRng } from '../../src/core/rng.ts';
import { runStandardPlayouts } from '../../src/core/testing.ts';
import { ConfigError, IllegalMoveError } from '../../src/core/types.ts';
import { seiskanvaihto as game } from '../../src/games/seiskanvaihto.ts';
import type { SeiskanvaihtoConfig, SeiskanvaihtoMove, SeiskanvaihtoState } from '../../src/games/seiskanvaihto.ts';

const base = (over: Partial<SeiskanvaihtoConfig> = {}): SeiskanvaihtoConfig =>
  resolveConfig<SeiskanvaihtoConfig>(game.configSchema, over);

interface Setup {
  hands: Card[][];
  top: Card;
  suit?: Suit;
  stock?: Card[];
  discard?: Card[]; // ennen päällimmäistä
  current?: number;
  draws?: number;
}

function mk(setup: Setup, config: Partial<SeiskanvaihtoConfig> = {}): SeiskanvaihtoState {
  const s = game.init(base(config), setup.hands.length, 1);
  return {
    ...s,
    hands: setup.hands,
    stock: setup.stock ?? ['2C', '3C', '4C', '5C', '6C', '8C', '9C', 'TC', 'JC', 'QC'],
    discard: [...(setup.discard ?? []), setup.top],
    suit: setup.suit ?? (setup.top[1] as Suit),
    current: setup.current ?? 0,
    draws: setup.draws ?? 0,
    idlePasses: 0,
    direction: 1,
  };
}

const play = (cards: Card[], lappu?: boolean): SeiskanvaihtoMove =>
  lappu === undefined ? { type: 'play', cards } : { type: 'play', cards, lappu };
const seven = (c: Card, suit: Suit, lappu?: boolean): SeiskanvaihtoMove =>
  lappu === undefined ? { type: 'seven', cards: [c], suit } : { type: 'seven', cards: [c], suit, lappu };
const types = (s: SeiskanvaihtoState, p = s.current): string[] => game.legalMoves(s, p).map((m) => m.type);

describe('seiskanvaihto: satunnaispelit', () => {
  it('oletusconfig 2–6 pelaajaa', () => {
    runStandardPlayouts(game, base(), [2, 3, 4, 5, 6], 12, { maxMoves: 5000 });
  });
  it('kaksi pakkaa 2, 7 ja 10 pelaajaa', () => {
    runStandardPlayouts(game, base({ twoDecks: true }), [2, 7, 10], 6, { maxMoves: 8000 });
  });
  const variants: Partial<SeiskanvaihtoConfig>[] = [
    { maxDraws: '5' },
    { maxDraws: 'untilPlayable' },
    { aceEffect: 'none' },
    { aceEffect: 'nextDraws1' },
    { aceEffect: 'nextDraws3' },
    { lappuPenalty: 3 },
    { mustEndWithSingle: true },
    { canEndWithSeven: true },
    { queenReverses: true },
  ];
  for (const v of variants) {
    it(`muunnelma ${JSON.stringify(v)}`, () => {
      runStandardPlayouts(game, base(v), [2, 4], 8, { maxMoves: 5000 });
    });
  }
  it('presetit toimivat', () => {
    for (const p of game.presets) runStandardPlayouts(game, base(p.config), [3], 6, { maxMoves: 5000 });
  });
});

describe('seiskanvaihto: config ja jako', () => {
  it('oletukset ja virheelliset arvot', () => {
    expect(defaultConfig<SeiskanvaihtoConfig>(game.configSchema).aceEffect).toBe('allDraw1');
    expect(() => base({ maxDraws: '4' as never })).toThrow(ConfigError);
    expect(() => game.init(base(), 1, 1)).toThrow(ConfigError);
    expect(() => game.init(base(), 7, 1)).toThrow(ConfigError); // yli 6 vaatii twoDecks
    expect(() => game.init(base(), 11, 1)).toThrow(ConfigError);
  });
  it('jako: 7 korttia kullekin, aloituskortti pöytään', () => {
    const s = game.init(base(), 4, 3);
    expect(s.hands.map((h) => h.length)).toEqual([7, 7, 7, 7]);
    expect(s.discard).toHaveLength(1);
    expect(s.stock).toHaveLength(52 - 28 - 1);
    expect(s.suit).toBe(s.discard[0][1]);
    expect(game.fullDeck(base({ twoDecks: true }), 8)).toHaveLength(104);
    expect(sameMultiset(game.allCards(game.init(base({ twoDecks: true }), 8, 2)), game.fullDeck(base({ twoDecks: true }), 8))).toBe(true);
  });
  it('seiskaaloituskortti: maa on kortin maa eikä seiskaa voi lyödä päälle', () => {
    const s = mk({ hands: [['7H', '9S', 'KD'], ['2C', '3C']], top: '7D' });
    expect(s.suit).toBe('D');
    expect(game.legalMoves(s, 0).some((m) => m.type === 'seven')).toBe(false);
    expect(game.legalMoves(s, 0)).toContainEqual(play(['KD']));
    expect(game.legalMoves(s, 0)).not.toContainEqual(play(['9S']));
  });
});

describe('seiskanvaihto: lyönti (maa tai numero)', () => {
  const s = mk({ hands: [['3H', '5S', 'KD', '9H'], ['2C', '4C']], top: '8H' });
  it('samaa maata ja samaa numeroa käy', () => {
    const moves = game.legalMoves(s, 0);
    expect(moves).toContainEqual(play(['3H']));
    expect(moves).toContainEqual(play(['9H']));
    const t = mk({ hands: [['8S', '5S', 'KD'], ['2C', '4C']], top: '8H' });
    expect(game.legalMoves(t, 0)).toContainEqual(play(['8S']));
  });
  it('väärä kortti on laiton', () => {
    expect(() => game.apply(s, 0, play(['5S']))).toThrow(IllegalMoveError);
    expect(() => game.apply(s, 0, play(['KD']))).toThrow(IllegalMoveError);
  });
  it('lyönti vaihtaa maan ja vuoron', () => {
    const r = game.apply(s, 0, play(['3H']));
    expect(r.state.suit).toBe('H');
    expect(r.state.current).toBe(1);
    expect(r.state.discard.at(-1)).toBe('3H');
    expect(r.state.hands[0]).toHaveLength(3);
  });
  it('numerolla lyönti vaihtaa maan kortin maahan', () => {
    const t = mk({ hands: [['8S', '5S', 'KD'], ['2C', '4C']], top: '8H' });
    expect(game.apply(t, 0, play(['8S'])).state.suit).toBe('S');
  });
  it('väärän pelaajan vuoro on laiton', () => {
    expect(() => game.apply(s, 1, play(['2C']))).toThrow(IllegalMoveError);
  });
});

describe('seiskanvaihto: usean saman numeron lyönti', () => {
  const s = mk({ hands: [['5H', '5S', '5D', 'KC', 'KS'], ['2C', '4C']], top: '9H' });
  it('ensimmäisen pitää sopia, viimeinen määrää maan', () => {
    const moves = game.legalMoves(s, 0);
    expect(moves).toContainEqual(play(['5H', '5S']));
    expect(moves).toContainEqual(play(['5H', '5D', '5S']));
    // 5S ei sovi ensimmäiseksi (maa H, ylin 9)
    expect(moves).not.toContainEqual(play(['5S', '5H']));
    const r = game.apply(s, 0, play(['5H', '5D', '5S']));
    expect(r.state.suit).toBe('S');
    expect(r.state.discard.slice(-3)).toEqual(['5H', '5D', '5S']);
    expect(r.state.hands[0]).toEqual(['KC', 'KS']);
  });
  it('eri numeroita ei voi lyödä yhdessä', () => {
    expect(() => game.apply(s, 0, play(['5H', 'KC']))).toThrow(IllegalMoveError);
  });
  it('numeroltaan sopivan ryhmän voi aloittaa millä tahansa maalla', () => {
    const t = mk({ hands: [['9S', '9D', 'KC', 'KS'], ['2C', '4C']], top: '9H' });
    expect(game.legalMoves(t, 0)).toContainEqual(play(['9S', '9D']));
    expect(game.legalMoves(t, 0)).toContainEqual(play(['9D', '9S']));
  });
  it('mustEndWithSingle: koko kättä ei voi lyödä usealla kortilla', () => {
    const t = mk({ hands: [['5H', '5S'], ['2C', '4C']], top: '9H' }, { mustEndWithSingle: true });
    expect(() => game.apply(t, 0, play(['5H', '5S']))).toThrow(IllegalMoveError);
    expect(game.legalMoves(t, 0)).toContainEqual(play(['5H'], true));
    const u = mk({ hands: [['5H', '5S'], ['2C', '4C']], top: '9H' });
    expect(game.apply(u, 0, play(['5H', '5S'])).state.phase).toBe('finished');
  });
});

describe('seiskanvaihto: seiska', () => {
  it('seiska käy minkä tahansa päälle ja nimeää maan', () => {
    const s = mk({ hands: [['7C', 'KD', '2S'], ['2C', '4C']], top: '9H' });
    const r = game.apply(s, 0, seven('7C', 'D'));
    expect(r.state.suit).toBe('D');
    expect(r.state.current).toBe(1);
    expect(game.legalMoves(s, 0).filter((m) => m.type === 'seven')).toHaveLength(4);
  });
  it('seiskaa ei voi lyödä seiskan päälle', () => {
    const s = mk({ hands: [['7C', 'KD', '2S'], ['2C', '4C']], top: '7H' });
    expect(() => game.apply(s, 0, seven('7C', 'D'))).toThrow(IllegalMoveError);
  });
  it('seiskan jälkeen vain nimetty maa käy', () => {
    const s = mk({ hands: [['7C', 'KD', '2S'], ['2D', '4C', '9H']], top: '9H' });
    const t = game.apply(s, 0, seven('7C', 'D')).state;
    const moves = game.legalMoves(t, 1);
    expect(moves).toContainEqual(play(['2D']));
    expect(moves).not.toContainEqual(play(['9H']));
    expect(() => game.apply(t, 1, play(['9H']))).toThrow(IllegalMoveError);
  });
  it('seiskoja vain yksi kerrallaan (ei play-siirtoa seiskoille)', () => {
    const s = mk({ hands: [['7C', '7D', 'KD'], ['2C', '4C']], top: '9H' });
    expect(() => game.apply(s, 0, play(['7C', '7D']))).toThrow(IllegalMoveError);
    expect(() => game.apply(s, 0, play(['7C']))).toThrow(IllegalMoveError);
  });
  it('seiskalla ei saa lopettaa (oletus)', () => {
    const s = mk({ hands: [['7C'], ['2C', '4C']], top: '9H' });
    expect(() => game.apply(s, 0, seven('7C', 'H'))).toThrow(IllegalMoveError);
    expect(types(s)).toEqual(['draw']);
  });
  it('canEndWithSeven: seiskalla saa lopettaa', () => {
    const s = mk({ hands: [['7C'], ['2C', '4C']], top: '9H' }, { canEndWithSeven: true });
    const r = game.apply(s, 0, seven('7C', 'H'));
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.winners).toEqual([0]);
  });
  it('seiska ei ole viimeinen kortti, kun käsi on suurempi', () => {
    const s = mk({ hands: [['7C', 'KD'], ['2C', '4C']], top: '9H' });
    expect(game.apply(s, 0, seven('7C', 'S', true)).state.hands[0]).toEqual(['KD']);
  });
});

describe('seiskanvaihto: ässä', () => {
  const hands = (): Card[][] => [['AH', 'KD', '2S'], ['2C', '4C'], ['3C', '5C']];
  it('allDraw1: muut nostavat 1', () => {
    const s = mk({ hands: hands(), top: '9H' });
    const r = game.apply(s, 0, play(['AH']));
    expect(r.state.hands.map((h) => h.length)).toEqual([2, 3, 3]);
    expect(r.state.current).toBe(1);
    // nosto näkyy vain nostajalle
    const priv = r.events.filter((e) => e.type === 'drawn');
    expect(priv).toHaveLength(2);
    expect(priv.every((e) => (e.visibleTo as number[]).length === 1 && e.visibleTo?.[0] === e.player)).toBe(true);
  });
  it('none: ei vaikutusta', () => {
    const s = mk({ hands: hands(), top: '9H' }, { aceEffect: 'none' });
    expect(game.apply(s, 0, play(['AH'])).state.hands.map((h) => h.length)).toEqual([2, 2, 2]);
  });
  it('nextDraws1: seuraava nostaa 1 ja jää väliin', () => {
    const s = mk({ hands: hands(), top: '9H' }, { aceEffect: 'nextDraws1' });
    const r = game.apply(s, 0, play(['AH']));
    expect(r.state.hands.map((h) => h.length)).toEqual([2, 3, 2]);
    expect(r.state.current).toBe(2);
  });
  it('nextDraws3: seuraava nostaa 3', () => {
    const s = mk({ hands: hands(), top: '9H' }, { aceEffect: 'nextDraws3' });
    expect(game.apply(s, 0, play(['AH'])).state.hands.map((h) => h.length)).toEqual([2, 5, 2]);
  });
  it('ässä numerolla ässän päälle ja kaksi ässää nostattaa kahdesti', () => {
    const s = mk({ hands: [['AH', 'AS', 'KD', 'KS'], ['2C', '4C'], ['3C', '5C']], top: 'AD' });
    const r = game.apply(s, 0, play(['AH', 'AS']));
    expect(r.state.hands.map((h) => h.length)).toEqual([2, 4, 4]);
  });
  it('viimeisen kortin ässä ei nostata ketään vaan päättää pelin', () => {
    const s = mk({ hands: [['AH'], ['2C', '4C']], top: '9H' });
    const r = game.apply(s, 0, play(['AH']));
    expect(r.state.phase).toBe('finished');
    expect(r.state.hands[1]).toHaveLength(2);
  });
});

describe('seiskanvaihto: rouva', () => {
  it('queenReverses kääntää suunnan', () => {
    const s = mk({ hands: [['QH', 'KD', 'KS'], ['2C', '4C'], ['3C', '5C']], top: '9H', current: 0 }, { queenReverses: true });
    const r = game.apply(s, 0, play(['QH']));
    expect(r.state.direction).toBe(-1);
    expect(r.state.current).toBe(2);
  });
  it('oletuksena ei käännä', () => {
    const s = mk({ hands: [['QH', 'KD', 'KS'], ['2C', '4C'], ['3C', '5C']], top: '9H' });
    const r = game.apply(s, 0, play(['QH']));
    expect(r.state.direction).toBe(1);
    expect(r.state.current).toBe(1);
  });
});

describe('seiskanvaihto: nosto ja ohi', () => {
  const hand: Card[][] = [['2S', 'KD'], ['2C', '4C']];
  it('ilman sopivaa korttia voi nostaa, ei ohi heti', () => {
    const s = mk({ hands: hand, top: '9H' });
    expect(types(s)).toEqual(['draw']);
    expect(() => game.apply(s, 0, { type: 'pass' })).toThrow(IllegalMoveError);
  });
  it('nosto lisää kortin ja pysyy omalla vuorolla', () => {
    const s = mk({ hands: hand, top: '9H' });
    const r = game.apply(s, 0, { type: 'draw' });
    expect(r.state.hands[0]).toHaveLength(3);
    expect(r.state.current).toBe(0);
    expect(r.state.draws).toBe(1);
    expect(r.events.some((e) => e.type === 'drawn' && e.visibleTo?.[0] === 0)).toBe(true);
  });
  it('kolmen noston jälkeen ohi sallitaan, nosto ei', () => {
    const s = mk({ hands: hand, top: '9H', draws: 3 });
    expect(types(s)).toEqual(['pass']);
    expect(() => game.apply(s, 0, { type: 'draw' })).toThrow(IllegalMoveError);
    const r = game.apply(s, 0, { type: 'pass' });
    expect(r.state.current).toBe(1);
    expect(r.state.draws).toBe(0);
  });
  it('maxDraws 5', () => {
    const s = mk({ hands: hand, top: '9H', draws: 3 }, { maxDraws: '5' });
    expect(types(s)).toEqual(['draw']);
    expect(types({ ...s, draws: 5 })).toEqual(['pass']);
  });
  it('untilPlayable: ei ohi niin kauan kuin pakkaa riittää', () => {
    const s = mk({ hands: hand, top: '9H', draws: 9 }, { maxDraws: 'untilPlayable' });
    expect(types(s)).toEqual(['draw']);
  });
  it('taktinen ohi: nostojen jälkeen saa ohittaa vaikka lyötävää on', () => {
    const s = mk({ hands: [['2S', 'KD', '9S'], ['2C', '4C']], top: '9H', draws: 3 });
    expect(types(s)).toContain('pass');
    expect(game.apply(s, 0, { type: 'pass' }).state.current).toBe(1);
  });
  it('lyötävän kortin kanssa ei saa nostaa eikä ohittaa ennen nostoja', () => {
    const s = mk({ hands: [['9S', 'KD'], ['2C', '4C']], top: '9H' });
    expect(types(s)).not.toContain('draw');
    expect(types(s)).not.toContain('pass');
  });
  it('seiskaa ei saa pantata: lyötävä seiska estää ohin', () => {
    const s = mk({ hands: [['7S', 'KD'], ['2C', '4C']], top: '9H', draws: 3 });
    expect(types(s)).not.toContain('pass');
    expect(() => game.apply(s, 0, { type: 'pass' })).toThrow(IllegalMoveError);
  });
  it('kun nostettavaa ei ole, ohi sallitaan', () => {
    const s = mk({ hands: hand, top: '9H', stock: [], discard: [] });
    expect(types(s)).toEqual(['pass']);
  });
  it('nostopakan loputtua poistopino sekoitetaan (päällimmäinen jää)', () => {
    const s = mk({ hands: hand, top: '9H', stock: [], discard: ['3D', '4D', '5D'] });
    const r = game.apply(s, 0, { type: 'draw' });
    expect(r.state.discard).toEqual(['9H']);
    expect(r.state.hands[0]).toHaveLength(3);
    expect(r.state.stock).toHaveLength(2);
    expect(r.events.some((e) => e.type === 'reshuffle')).toBe(true);
    expect(sameMultiset([...r.state.stock, ...r.state.hands[0], ...r.state.discard], ['3D', '4D', '5D', '9H', '2S', 'KD'])).toBe(true);
    expect(r.state.rng).not.toEqual(s.rng);
  });
  it('turvasääntö: kaikkien passaus päättää pelin vähiten kortteja omaavan voittoon', () => {
    let s = mk({ hands: [['2S', 'KD', '3S'], ['2C', '4C'], ['2D', '3D', '4D']], top: '9H', stock: [], discard: [] });
    for (let i = 0; i < 3; i++) s = game.apply(s, s.current, { type: 'pass' }).state;
    expect(s.phase).toBe('finished');
    expect(s.result?.winners).toEqual([1]);
    expect(game.activePlayers(s)).toEqual([]);
  });
});

describe('seiskanvaihto: lappu', () => {
  const s = mk({ hands: [['9S', '9D', 'KC'], ['2C', '4C']], top: '9H' });
  it('lappu-lippu vaaditaan kun käteen jää yksi kortti', () => {
    expect(() => game.apply(s, 0, play(['9S', '9D']))).toThrow(IllegalMoveError); // lappu-kenttä puuttuu
    const moves = game.legalMoves(s, 0);
    expect(moves).toContainEqual(play(['9S', '9D'], true));
    expect(moves).toContainEqual(play(['9S', '9D'], false));
    expect(moves).toContainEqual(play(['9S']));
    expect(moves).not.toContainEqual(play(['9S'], true));
  });
  it('Lappu sanottu: ei sakkoa', () => {
    const t = mk({ hands: [['9S', 'KC'], ['2C', '4C']], top: '9H' });
    const r = game.apply(t, 0, play(['9S'], true));
    expect(r.state.hands[0]).toEqual(['KC']);
  });
  it('Lappu unohtui: nostaa 5 korttia', () => {
    const t = mk({ hands: [['9S', 'KC'], ['2C', '4C']], top: '9H' });
    const r = game.apply(t, 0, play(['9S'], false));
    expect(r.state.hands[0]).toHaveLength(6);
    expect(r.events.some((e) => e.type === 'lappuPenalty')).toBe(true);
  });
  it('lappuPenalty 3', () => {
    const t = mk({ hands: [['9S', 'KC'], ['2C', '4C']], top: '9H' }, { lappuPenalty: 3 });
    expect(game.apply(t, 0, play(['9S'], false)).state.hands[0]).toHaveLength(4);
  });
  it('seiskallakin voi jäädä lappuun', () => {
    const t = mk({ hands: [['7S', 'KC'], ['2C', '4C']], top: '9H' });
    expect(() => game.apply(t, 0, seven('7S', 'H'))).toThrow(IllegalMoveError);
    expect(game.apply(t, 0, seven('7S', 'H', false)).state.hands[0]).toHaveLength(6);
  });
});

describe('seiskanvaihto: voitto', () => {
  it('ensimmäisenä kortit pois voittaa', () => {
    const s = mk({ hands: [['2S'], ['2C', '4C']], top: '9S' });
    const r = game.apply(s, 0, play(['2S']));
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.winners).toEqual([0]);
    expect(r.state.result?.losers).toEqual([]);
    expect(r.state.result?.summary).toContain('Paikka 1');
    expect(game.legalMoves(r.state, 1)).toEqual([]);
    expect(() => game.apply(r.state, 1, { type: 'pass' })).toThrow(IllegalMoveError);
  });
  it('usean kortin lyönti kädestä voittaa', () => {
    const s = mk({ hands: [['5H', '5S'], ['2C', '4C']], top: '9H' });
    expect(game.apply(s, 0, play(['5H', '5S'])).state.result?.winners).toEqual([0]);
  });
});

describe('seiskanvaihto: näkymä', () => {
  const s = game.init(base(), 3, 7);
  it('oma käsi näkyy, muiden ei, pakan järjestys ei', () => {
    const v = game.view(s, 1);
    expect(v.players[1].hand).toEqual(s.hands[1]);
    expect(v.players[0].hand).toBeUndefined();
    expect(v.players[2].hand).toBeUndefined();
    expect(v.players[0].handCount).toBe(7);
    const stock = v.piles.find((p) => p.id === 'stock');
    expect(stock?.cards).toEqual([]);
    expect(stock?.count).toBe(s.stock.length);
    expect(JSON.stringify(v)).not.toContain(JSON.stringify(s.stock));
    expect(v.piles.find((p) => p.id === 'discard')?.cards).toEqual([s.discard[0]]);
    expect(v.activePlayers).toEqual([0]);
  });
  it('lyöntipakka näkyy kokonaan lyöntijärjestyksessä (ei vain päällimmäinen)', () => {
    const t = mk({ hands: [['5H', 'KC', '2D'], ['9H', 'KD'], ['2S', '3S']], top: '4H', discard: ['AC', 'JD'] });
    const r = game.apply(t, 0, play(['5H']));
    const v = game.view(r.state, 1);
    const d = v.piles.find((p) => p.id === 'discard');
    expect(d?.cards).toEqual(['AC', 'JD', '4H', '5H']);
    expect(d?.count).toBe(4);
    expect(game.view(r.state, 'spectator').piles.find((p) => p.id === 'discard')?.cards).toEqual(['AC', 'JD', '4H', '5H']);
  });
  it('katsojalla ei ole omia kortteja', () => {
    const v = game.view(s, 'spectator');
    expect(v.players.every((p) => p.hand === undefined)).toBe(true);
    expect(v.currentSuit).toBe(s.suit);
  });
  it('tila säilyy muuttumattomana ja moveLabel on suomea', () => {
    const before = JSON.stringify(s);
    const m = game.legalMoves(s, 0)[0];
    game.apply(s, 0, m);
    expect(JSON.stringify(s)).toBe(before);
    expect(game.moveLabel({ type: 'draw' })).toBe('Nosta kortti');
    expect(game.moveLabel({ type: 'pass' })).toBe('Ohi');
    expect(game.moveLabel(seven('7C', 'H'))).toContain('hertta');
    expect(seedRng(1)).toBeTruthy();
  });
});
