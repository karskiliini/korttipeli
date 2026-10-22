import { describe, it, expect } from 'vitest';
import {
  kasino,
  handValue,
  tableValue,
  captureOptions,
  captureGroups,
  scoreRound,
  mokkiAfterSweep,
  dealNewDeal,
} from '../../src/games/kasino.ts';
import type { KasinoConfig, KasinoState, KasinoMove } from '../../src/games/kasino.ts';
import { defaultConfig, resolveConfig, summarizeConfig } from '../../src/core/config.ts';
import { runStandardPlayouts } from '../../src/core/testing.ts';
import { IllegalMoveError, ConfigError } from '../../src/core/types.ts';
import { seedRng } from '../../src/core/rng.ts';
import { cardName as cardNameOf } from '../../src/core/cards.ts';
import { clientView } from '../../src/core/moves.ts';

const def = (over: Partial<KasinoConfig> = {}): KasinoConfig =>
  resolveConfig<KasinoConfig>(kasino.configSchema, over);

/** Rakentaa tilan käsin: pelaajan 0 vuoro, annetut kädet ja pöytä (korttien säilyvyyttä ei tarkisteta). */
function setup(
  over: Partial<KasinoConfig>,
  n: number,
  hands: string[][],
  table: string[],
  extra: Partial<KasinoState> = {},
): KasinoState {
  const base = kasino.init(def(over), n, 1);
  return {
    ...base,
    hands: hands.map((h) => [...h]),
    table: [...table],
    deck: [],
    captured: base.captured.map(() => []),
    mokit: base.mokit.map(() => 0),
    current: 0,
    lastCapturer: null,
    dead: [],
    ...extra,
  };
}

const cap = (card: string, take: string[]): KasinoMove => ({ type: 'capture', cards: [card], take });
const trail = (card: string): KasinoMove => ({ type: 'trail', cards: [card] });
const DECK8 = ['2C', '3D', '4D', '5D', '6D', '8D', '8H', '8S'];

describe('kasino: konfiguraatio', () => {
  it('skeemalla on oletukset ja presetit', () => {
    const c = defaultConfig<KasinoConfig>(kasino.configSchema);
    expect(c.targetScore).toBe(16);
    expect(c.mokkiMode).toBe('normal');
    expect(kasino.presets.length).toBeGreaterThanOrEqual(1);
    for (const p of kasino.presets) resolveConfig(kasino.configSchema, p.config);
  });
  it('hylkää väärän pelaajamäärän ja parit muulla kuin 4 pelaajalla', () => {
    expect(() => kasino.init(def(), 1, 1)).toThrow(ConfigError);
    expect(() => kasino.init(def(), 5, 1)).toThrow(ConfigError);
    expect(() => kasino.init(def({ partnership: true }), 3, 1)).toThrow(ConfigError);
    expect(() => resolveConfig(kasino.configSchema, { targetScore: 18 })).toThrow(ConfigError);
  });
});

describe('kasino: arvot', () => {
  it('kädessä A=14, pata-2=15, ruutu-10=16, kuvat 11–13', () => {
    expect(handValue('AH')).toBe(14);
    expect(handValue('2S')).toBe(15);
    expect(handValue('2H')).toBe(2);
    expect(handValue('TD')).toBe(16);
    expect(handValue('TH')).toBe(10);
    expect(handValue('JC')).toBe(11);
    expect(handValue('QC')).toBe(12);
    expect(handValue('KC')).toBe(13);
  });
  it('pöydässä A=1, pata-2=2, ruutu-10=10', () => {
    expect(tableValue('AH')).toBe(1);
    expect(tableValue('2S')).toBe(2);
    expect(tableValue('TD')).toBe(10);
    expect(tableValue('7C')).toBe(7);
    expect(tableValue('KH')).toBe(13);
  });
});

describe('kasino: jako', () => {
  it.each([[2], [3], [4]])('%i pelaajaa: 4 korttia kullekin ja 4 pöytään', (n) => {
    const s = kasino.init(def(), n, 7);
    expect(s.hands.every((h) => h.length === 4)).toBe(true);
    expect(s.table).toHaveLength(4);
    expect(s.deck).toHaveLength(52 - 4 * n - 4);
    expect(s.current).toBe(0);
  });
  it('dealNewDeal on deterministinen', () => {
    expect(dealNewDeal(seedRng(3), 3)).toEqual(dealNewDeal(seedRng(3), 3));
  });
  it('kun kädet tyhjenevät, jaetaan 4 lisää vain pelaajille', () => {
    const s = setup({}, 2, [['9C'], ['8C']], ['KH'], { deck: ['2C', '3C', '4C', '5C', '6C', '7C', '8D', '9D'] });
    const r1 = kasino.apply(s, 0, trail('9C'));
    expect(r1.state.hands[0]).toHaveLength(0);
    const r2 = kasino.apply(r1.state, 1, trail('8C'));
    expect(r2.state.hands[0]).toHaveLength(4);
    expect(r2.state.hands[1]).toHaveLength(4);
    expect(r2.state.deck).toHaveLength(0);
    expect(r2.state.table).toEqual(['KH', '9C', '8C']);
  });
});

describe('kasino: ottaminen', () => {
  it('asiakasnäkymä kertoo ainoan maksimioton ryhmät ja mökin', () => {
    const s = setup({}, 2, [['JC'], ['3C']], ['6H', '5D', 'JS', '7C', '4D'], { deck: ['2C'] });
    const move = clientView(kasino, s, 0).legalMoves.find((m) => m.move.type === 'capture');
    expect((move as unknown as { details?: unknown })?.details).toEqual({
      captureGroups: [['4D', '7C'], ['5D', '6H'], ['JS']],
      captureValue: 11,
      mokki: true,
      mokkiCancelled: [],
    });
  });

  it('asiakasnäkymä ei lupaa mökkiä, kun mökit on poistettu käytöstä', () => {
    const s = setup({ mokkiMode: 'none' }, 2, [['JC'], ['3C']], ['6H', '5D', 'JS'], { deck: ['2C'] });
    const move = clientView(kasino, s, 0).legalMoves.find((m) => m.move.type === 'capture');
    expect(move?.details?.mokki).toBe(false);
  });

  it('käsikortti ottaa samanarvoisen pöytäkortin', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C']], ['7H', '5D', 'KD']);
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('7C', ['7H']));
    const r = kasino.apply(s, 0, cap('7C', ['7H']));
    expect(r.state.table).toEqual(['5D', 'KD']);
    expect([...r.state.captured[0]].sort()).toEqual(['7C', '7H']);
  });
  it('vastustajan otto kasvattaa vain ottajan kääntöpakkaa', () => {
    const s = setup({}, 2, [['3C'], ['7C']], ['7H'], { current: 1, deck: ['2C'] });
    const r = kasino.apply(s, 1, cap('7C', ['7H']));
    expect(r.state.captured[0]).toEqual([]);
    expect([...r.state.captured[1]].sort()).toEqual(['7C', '7H']);
  });
  it('ottaa summan: 4+3 = 7', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', 'KD']);
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('7C', ['3D', '4H']));
  });
  it('ottaa useita ryhmiä kerralla (4+3 ja 7)', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', '7D', 'KD']);
    const take = ['3D', '4H', '7D'];
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('7C', take));
    const result = kasino.apply(s, 0, cap('7C', take));
    expect(result.state.table).toEqual(['KD']);
    expect(result.events[0]).toMatchObject({
      type: 'capture',
      captureValue: 7,
      captureGroups: [['3D', '4H'], ['7D']],
    });
  });
  it('ottaminen ei ole pakollista, mutta valittu otto on maksimaalinen', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', '7D', 'KD']);
    const moves = kasino.legalMoves(s, 0);
    expect(moves).toContainEqual(trail('7C'));
    expect(moves).toContainEqual(cap('7C', ['3D', '4H', '7D']));
    expect(moves).not.toContainEqual(cap('7C', ['7D']));
    expect(moves).not.toContainEqual(cap('7C', ['3D', '4H']));
  });
  it('kortti voi kuulua vain yhteen ryhmään', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D']);
    const takes = kasino.legalMoves(s, 0).filter((m) => m.type === 'capture').map((m) => m.take);
    expect(takes).toEqual([['3D', '4H']]);
  });
  it('laiton: väärä summa', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '4D']);
    expect(() => kasino.apply(s, 0, cap('7C', ['4D', '4H']))).toThrow(IllegalMoveError);
  });
  it('laiton: joukkoa ei voi osittaa ryhmiin', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', '2H']);
    expect(() => kasino.apply(s, 0, cap('7C', ['2H', '3D', '4H']))).toThrow(IllegalMoveError);
  });
  it('laiton: tyhjä otto, kortti ei pöydässä, käsikortti ei kädessä, väärä vuoro', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['7H']);
    expect(() => kasino.apply(s, 0, cap('7C', []))).toThrow(IllegalMoveError);
    expect(() => kasino.apply(s, 0, cap('7C', ['7D']))).toThrow(IllegalMoveError);
    expect(() => kasino.apply(s, 0, trail('8C'))).toThrow(IllegalMoveError);
    expect(() => kasino.apply(s, 1, trail('3C'))).toThrow(IllegalMoveError);
  });
  it('apply ei muuta syötetilaa', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['7H']);
    const before = JSON.stringify(s);
    kasino.apply(s, 0, cap('7C', ['7H']));
    expect(JSON.stringify(s)).toBe(before);
  });
  it('käsiässä (14) ottaa summan 14, pata-2 (15) summan 15, ruutu-10 (16) summan 16', () => {
    const s = setup({}, 2, [['AH', '2S', 'TD'], ['3C', '4C', '5C']], ['5H', '9D', '6C', '9H', '7D']);
    const m = kasino.legalMoves(s, 0);
    expect(m).toContainEqual(cap('AH', ['5H', '9D']));
    expect(m).toContainEqual(cap('2S', ['6C', '9D']));
    expect(m).toContainEqual(cap('TD', ['7D', '9D']));
    expect(m.filter((x) => x.cards[0] === 'AH' && x.type === 'capture').every((x) => x.take!.length >= 2)).toBe(true);
  });
  it('pöydän ässää (1) ei oteta käsiässällä, ruutu-10 pöydässä (10) otetaan kympillä', () => {
    const s = setup({}, 2, [['AH', 'TH'], ['3C']], ['AD', 'TD']);
    const m = kasino.legalMoves(s, 0);
    expect(m.some((x) => x.type === 'capture' && x.cards[0] === 'AH')).toBe(false);
    expect(m).toContainEqual(cap('TH', ['TD']));
  });
  it('pöydän pata-2 on arvoltaan 2', () => {
    const s = setup({}, 2, [['5C'], ['3C']], ['2S', '3H']);
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('5C', ['2S', '3H']));
  });
  it('trail lisää kortin pöytään ja vuoro siirtyy', () => {
    const s = setup({}, 3, [['7C', '9C'], ['3C', '4C'], ['5C', '6C']], ['KH']);
    const r = kasino.apply(s, 0, trail('7C'));
    expect(r.state.table).toEqual(['KH', '7C']);
    expect(r.state.current).toBe(1);
  });
});

describe('kasino: kuvakortit', () => {
  it('faceCardsNumeric=false: kuva otetaan vain samalla kuvalla, ei summana', () => {
    const s = setup({ faceCardsNumeric: false }, 2, [['QC', 'KC'], ['3C']], ['JH', 'AD', 'QH']);
    const m = kasino.legalMoves(s, 0);
    expect(m).toContainEqual(cap('QC', ['QH']));
    expect(m.some((x) => x.type === 'capture' && x.take!.includes('JH') && x.take!.includes('AD'))).toBe(false);
  });
  it('faceCardsNumeric: J+A = 12 voidaan ottaa rouvalla', () => {
    const s = setup({ faceCardsNumeric: true }, 2, [['QC'], ['3C']], ['JH', 'AD']);
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('QC', ['AD', 'JH']));
  });
  it('kädessä kuva voi silti ottaa summan (K = 6+7)', () => {
    const s = setup({}, 2, [['KC'], ['3C']], ['6H', '7D']);
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('KC', ['6H', '7D']));
  });
});

describe('kasino: mökki', () => {
  it('pöydän tyhjennys antaa mökin', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: DECK8 });
    const r = kasino.apply(s, 0, cap('7C', ['7H']));
    expect(r.state.mokit).toEqual([1, 0]);
    expect(r.events.some((e) => e.type === 'mokki')).toBe(true);
  });
  it('ei mökkiä jos pöytään jää kortteja', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C', '4C']], ['7H', 'KD'], { deck: ['2C'] });
    expect(kasino.apply(s, 0, cap('7C', ['7H'])).state.mokit).toEqual([0, 0]);
  });
  it('kun kaikilla muilla on mökki, heiltä lähtee yksi', () => {
    const o = { mode: 'normal', blocked: false } as const;
    expect(mokkiAfterSweep([0, 1, 1], 0, o)).toEqual([0, 0, 0]);
    expect(mokkiAfterSweep([0, 1, 0], 0, o)).toEqual([1, 1, 0]);
    expect(mokkiAfterSweep([0, 2, 1], 0, o)).toEqual([0, 1, 0]);
  });
  it('kumoutuminen toimii pelissä (3 pelaajaa)', () => {
    const s = setup({}, 3, [['7C', '9C'], ['3C', '4C'], ['5C', '6C']], ['7H'], {
      mokit: [0, 1, 2],
      deck: [...DECK8, '9D', '9H', '9S', 'AC'],
    });
    expect(kasino.apply(s, 0, cap('7C', ['7H'])).state.mokit).toEqual([0, 0, 1]);
  });
  it('mokkiMode none: ei mökkejä', () => {
    const s = setup({ mokkiMode: 'none' }, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: ['2C'] });
    expect(kasino.apply(s, 0, cap('7C', ['7H'])).state.mokit).toEqual([0, 0]);
  });
  it('mokkiMode onlyOne: enintään yksi per pelaaja jaossa', () => {
    const o = { mode: 'onlyOne', blocked: false } as const;
    expect(mokkiAfterSweep([1, 0], 0, o)).toEqual([1, 0]);
    expect(mokkiAfterSweep([0, 0], 0, o)).toEqual([1, 0]);
    const s = setup({ mokkiMode: 'onlyOne' }, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: ['2C'], mokit: [1, 0] });
    expect(kasino.apply(s, 0, cap('7C', ['7H'])).state.mokit).toEqual([1, 0]);
  });
  it('viimeisessä jaossa (pakka tyhjä) ei mökkiä, mutta mokkiInLastDeal sallii', () => {
    const mk = (over: Partial<KasinoConfig>) => setup(over, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: [] });
    expect(kasino.apply(mk({}), 0, cap('7C', ['7H'])).state.mokit).toEqual([0, 0]);
    expect(kasino.apply(mk({ mokkiInLastDeal: true }), 0, cap('7C', ['7H'])).state.mokit).toEqual([1, 0]);
  });
  it('noMokkiAfter10: vähintään 10 pisteen yksikkö ei saa mökkiä', () => {
    const mk = (over: Partial<KasinoConfig>) =>
      setup(over, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: ['2C'], scoresAtDealStart: [10, 0], scores: [10, 0] });
    expect(kasino.apply(mk({ noMokkiAfter10: true }), 0, cap('7C', ['7H'])).state.mokit).toEqual([0, 0]);
    expect(kasino.apply(mk({}), 0, cap('7C', ['7H'])).state.mokit).toEqual([1, 0]);
  });
});

describe('kasino: kierroksen loppu', () => {
  const endState = (over: Partial<KasinoConfig> = {}, extra: Partial<KasinoState> = {}) =>
    setup(over, 2, [['9C'], []], ['KH', '5D'], { deck: [], lastCapturer: 1, ...extra });

  it('viimeinen ottaja saa pöydän jäännöksen', () => {
    const r = kasino.apply(endState(), 0, trail('9C'));
    expect(r.state.dealNo).toBe(2);
    const sweep = r.events.find((e) => e.type === 'sweepRest');
    expect(sweep).toMatchObject({ player: 1 });
    expect([...(sweep as unknown as { cards: string[] }).cards].sort()).toEqual(['5D', '9C', 'KH']);
  });
  it('jäännös ei ole mökki', () => {
    const r = kasino.apply(endState(), 0, trail('9C'));
    const sc = r.events.find((e) => e.type === 'dealScore') as unknown as { parts: { mokit: number }[] };
    expect(sc.parts.map((p) => p.mokit)).toEqual([0, 0]);
  });
  it('lastCaptureScores antaa jäännöksestä lisäpisteen', () => {
    const r = kasino.apply(endState({ lastCaptureScores: true }), 0, trail('9C'));
    const sc = r.events.find((e) => e.type === 'dealScore') as unknown as { parts: { bonus: number }[] };
    expect(sc.parts.map((p) => p.bonus)).toEqual([0, 1]);
  });
  it('jos kukaan ei ottanut, jäännös jää ottamatta', () => {
    const r = kasino.apply(endState({}, { lastCapturer: null }), 0, trail('9C'));
    expect(r.state.dealNo).toBe(2);
  });
  it('uusi jako: pisteet kertyvät, vuoro siirtyy jakajalta seuraavalle', () => {
    const r = kasino.apply(endState({}, { captured: [['AH', 'AD'], ['3C']] }), 0, trail('9C'));
    expect(r.state.dealer).toBe(0);
    expect(r.state.current).toBe(1);
    expect(r.state.hands.every((h) => h.length === 4)).toBe(true);
    expect(r.state.scores[0]).toBeGreaterThan(0);
  });
});

describe('kasino: pisteytys', () => {
  const sr = (piles: string[][], extra: Partial<Parameters<typeof scoreRound>[0]> = {}) =>
    scoreRound({
      piles,
      mokit: piles.map(() => 0),
      carryCards: 0,
      carrySpades: 0,
      splitTies: false,
      ...extra,
    });
  it('ruutu-10 2 p, pata-2 1 p, ässät 1 p/kpl', () => {
    const r = sr([['TD', '2S', 'AH', 'AC'], ['AD', 'AS']]);
    expect(r.parts[0]).toMatchObject({ tenOfDiamonds: 2, twoOfSpades: 1, aces: 2 });
    expect(r.parts[1]).toMatchObject({ aces: 2, tenOfDiamonds: 0 });
  });
  it('eniten kortteja 1 p, eniten patoja 2 p, mökit 1 p/kpl', () => {
    const r = sr([['3C', '4C', '5C', '6S'], ['3H', '4H', '7S', '8S']], { mokit: [2, 0] });
    expect(r.parts[1].spades).toBe(2);
    expect(r.parts[0].mokit).toBe(2);
    expect(r.points).toEqual([2, 2]);
    expect(sr([['3C', '4C', '5C'], ['3H', '4H']]).parts[0].cards).toBe(1);
  });
  it('tasapelissä kortti- ja patapiste siirtyy seuraavaan jakoon ja kertyy', () => {
    const r = sr([['3S', '4C'], ['5S', '6C']]);
    expect(r.points).toEqual([0, 0]);
    expect(r.carryCards).toBe(1);
    expect(r.carrySpades).toBe(2);
    const r2 = sr([['3S', '4C', '7C'], ['5H', '6C']], { carryCards: r.carryCards, carrySpades: r.carrySpades });
    expect(r2.parts[0].cards).toBe(2);
    expect(r2.parts[0].spades).toBe(4);
    expect(r2.carryCards).toBe(0);
    expect(r2.carrySpades).toBe(0);
  });
  it('splitTies: tasapelaajat saavat pisteen kumpikin', () => {
    const r = sr([['3S', '4C'], ['5S', '6C'], ['7C']], { splitTies: true });
    expect(r.points).toEqual([3, 3, 0]);
    expect(r.carryCards).toBe(0);
  });
  it('carry tulee mukaan jaon päätteessä', () => {
    const s = setup({}, 2, [['9C'], []], [], {
      deck: [],
      lastCapturer: 0,
      captured: [['3S', '4C'], ['5S', '6C']],
      carryCards: 1,
      carrySpades: 2,
    });
    const r = kasino.apply(s, 0, trail('9C'));
    expect(r.state.scores[0]).toBe(2);
    expect(r.state.carrySpades).toBe(4);
    expect(r.state.carryCards).toBe(0);
  });
});

describe('kasino: pelin päättyminen', () => {
  const nearEnd = (over: Partial<KasinoConfig>, scores: number[], captured: string[][]) =>
    setup(over, 2, [['9C'], []], [], { deck: [], lastCapturer: 0, scores, scoresAtDealStart: scores, captured });

  it('peli päättyy jaon lopussa kun tavoite 16 täyttyy', () => {
    const r = kasino.apply(nearEnd({}, [15, 3], [['3C', '4C', 'AH'], ['5D']]), 0, trail('9C'));
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.winners).toEqual([0]);
    expect(r.state.result?.losers).toEqual([1]);
  });
  it('ei pääty alle tavoitteen', () => {
    expect(kasino.apply(nearEnd({}, [5, 3], [['3C', '4C'], ['5D']]), 0, trail('9C')).state.phase).toBe('playing');
  });
  it('targetScore 21: 17 ei riitä, 21 riittää', () => {
    expect(kasino.apply(nearEnd({ targetScore: 21 }, [16, 3], [['3C'], ['5D']]), 0, trail('9C')).state.phase).toBe('playing');
    const r = kasino.apply(nearEnd({ targetScore: 21 }, [20, 3], [['3C'], ['5D']]), 0, trail('9C'));
    expect(r.state.result?.winners).toEqual([0]);
  });
  it('suurin pistemäärä voittaa kun molemmat ylittävät', () => {
    const r = kasino.apply(nearEnd({}, [17, 18], [['3C'], ['5D', '6D', 'AD']]), 0, trail('9C'));
    expect(r.state.result?.winners).toEqual([1]);
  });
  it('tasapisteissä yli tavoitteen pelataan uusi jako', () => {
    const s = setup({}, 2, [['9C'], []], [], {
      deck: [],
      lastCapturer: null,
      scores: [20, 20],
      scoresAtDealStart: [20, 20],
      captured: [['3C', 'AH'], ['5D', 'AD']],
    });
    const r = kasino.apply(s, 0, trail('9C'));
    expect(r.state.scores).toEqual([21, 21]);
    expect(r.state.phase).toBe('playing');
    expect(r.state.dealNo).toBe(2);
  });
  const stopSetup = (over: Partial<KasinoConfig>) =>
    setup(over, 2, [['7C', '9C'], ['3C', '4C']], ['AD', '6D', 'KD'], {
      deck: ['2C'],
      scores: [14, 0],
      scoresAtDealStart: [14, 0],
      captured: [['AH'], []],
    });
  it('stopImmediately: peli päättyy heti kun alustava pistemäärä täyttyy', () => {
    // 14 + aiempi ässä + otettu ässä = 16
    const r = kasino.apply(stopSetup({ stopImmediately: true }), 0, cap('7C', ['AD', '6D']));
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.winners).toEqual([0]);
  });
  it('stopImmediately: ei pääty ennen tavoitetta', () => {
    const r = kasino.apply(stopSetup({ stopImmediately: true }), 0, trail('9C'));
    expect(r.state.phase).toBe('playing');
  });
  it('ilman stopImmediatelyä sama otto jatkuu jaon loppuun', () => {
    expect(kasino.apply(stopSetup({}), 0, cap('7C', ['AD', '6D'])).state.phase).toBe('playing');
  });
  it('exactTarget: ylitys pudottaa pisteet, tasan osuminen voittaa', () => {
    const over = nearEnd({ exactTarget: true, overshootPenalty: 5 }, [15, 0], [['AH', 'AD', '3C'], ['5D']]);
    const r = kasino.apply(over, 0, trail('9C'));
    expect(r.state.phase).toBe('playing');
    expect(r.state.scores[0]).toBe(11);
    // 14 + ässä 1 + kortit 1 = 16
    const exact = nearEnd({ exactTarget: true }, [14, 0], [['AH', '3C', '4C', '5C'], ['5D']]);
    expect(kasino.apply(exact, 0, trail('9C')).state.result?.winners).toEqual([0]);
  });
});

describe('kasino: pareittain', () => {
  it('paikat 0+2 ja 1+3 jakavat otetut kortit', () => {
    const s = setup({ partnership: true }, 4, [['7C'], ['7S'], ['7D'], ['4C']], ['7H'], { deck: ['2C'] });
    expect(s.captured).toHaveLength(2);
    const r1 = kasino.apply(s, 0, cap('7C', ['7H']));
    const r2 = kasino.apply(r1.state, 1, trail('7S'));
    const r3 = kasino.apply(r2.state, 2, cap('7D', ['7S']));
    expect(r3.state.captured[0]).toHaveLength(4);
    expect(r3.state.captured[1]).toHaveLength(0);
  });
  it('voittajina molemmat parit', () => {
    const s = setup({ partnership: true }, 4, [['9C'], [], [], []], [], {
      deck: [],
      lastCapturer: 2,
      scores: [15, 2],
      scoresAtDealStart: [15, 2],
      captured: [['AH', '3C', '4C'], ['5D']],
    });
    const r = kasino.apply(s, 0, trail('9C'));
    expect(r.state.result?.winners).toEqual([0, 2]);
    expect(r.state.result?.losers).toEqual([1, 3]);
    const [a, b] = r.state.scores;
    expect(r.state.result?.scores).toEqual([a, b, a, b]);
  });
  it('mökki kumoutuu vastustajaparilta', () => {
    expect(mokkiAfterSweep([0, 1], 0, { mode: 'normal', blocked: false })).toEqual([0, 0]);
  });
});

describe('kasino: pakkakasino (refillImmediately)', () => {
  it('pelaaja nostaa uuden kortin heti pelaamansa tilalle, nosto näkyy vain hänelle', () => {
    const s = setup({ refillImmediately: true }, 2, [['7C', '9C'], ['3C']], ['KH'], { deck: ['2C', '3D'] });
    const r = kasino.apply(s, 0, trail('7C'));
    expect(r.state.hands[0]).toHaveLength(2);
    expect(r.state.deck).toHaveLength(1);
    expect(r.events.find((e) => e.type === 'draw')?.visibleTo).toEqual([0]);
  });
  it('kun pakka on tyhjä pelataan kädet loppuun', () => {
    runStandardPlayouts(kasino, def({ refillImmediately: true }), [2, 3, 4], 8);
  });
});

describe('kasino: captureOptions (yhteiskäyttö)', () => {
  const cfg = { faceCardsNumeric: false };
  it('palauttaa tyhjän listan kun mitään ei voi ottaa', () => {
    expect(captureOptions(['KH', '2D'], '9C', cfg)).toEqual([]);
  });
  it('ottaa kaikki samaan ottoon mahtuvat erilliset yhdistelmät', () => {
    const o = captureOptions(['4H', '3D', '7D'], '7C', cfg);
    expect(o).toEqual([['3D', '4H', '7D']]);
  });
  it('säilyttää vaihtoehdot vain kun niissä lähtee eri patakortit', () => {
    const withSpadeChoice = captureOptions(['2S', '2H', '2D', '5C', '9H'], '9C', cfg);
    expect(withSpadeChoice).toHaveLength(2);
    expect(withSpadeChoice.every((take) => take.includes('9H') && take.length === 4)).toBe(true);
    expect(withSpadeChoice.filter((take) => take.includes('2S'))).toHaveLength(1);

    const interchangeable = captureOptions(['2H', '2D', '2C', '5C', '9H'], '9C', cfg);
    expect(interchangeable).toHaveLength(1);
    expect(interchangeable[0]).toHaveLength(4);
    expect(interchangeable[0]).toContain('9H');
  });
  it('rajaa listan koon suurella pöydällä', () => {
    const table = ['AC', 'AD', 'AH', 'AS', '2C', '2D', '2H', '3C', '3D', '3H', '3S', '4C', '4D', '4H', '4S', '5C'];
    const o = captureOptions(table, '9C', cfg);
    expect(o.length).toBeLessThanOrEqual(300);
    expect(o.length).toBeGreaterThan(0);
    expect(new Set(o.map((x) => x.join())).size).toBe(o.length);
    expect(o.every((take) => !o.some((other) => take.length < other.length && take.every((c) => other.includes(c))))).toBe(true);
  });
  it('captureGroups käyttää pöytäarvoja A=1, pata-2=2 ja ruutu-10=10', () => {
    const cfg = { faceCardsNumeric: false };
    expect(captureGroups(['AH', '2S', '3D'], '6C', cfg)).toEqual([['AH', '2S', '3D']]);
    expect(captureGroups(['TD'], 'TH', cfg)).toEqual([['TD']]);
  });
});

describe('kasino: näkymä', () => {
  it('muiden käsikortit ja pakka eivät näy, katsojalla ei omia kortteja', () => {
    const s = kasino.init(def(), 3, 5);
    const v0 = kasino.view(s, 0);
    expect(v0.players[0].hand).toHaveLength(4);
    expect(v0.players[1].hand).toBeUndefined();
    expect(v0.players[2].hand).toBeUndefined();
    expect(v0.players[1].handCount).toBe(4);
    const deckPile = v0.piles.find((p) => p.id === 'deck')!;
    expect(deckPile.cards).toEqual([]);
    expect(deckPile.count).toBe(s.deck.length);
    expect(kasino.view(s, 'spectator').players.every((p) => p.hand === undefined)).toBe(true);
    const json = JSON.stringify(v0);
    for (const c of s.deck) expect(json).not.toContain(`"${c}"`);
    for (const c of [...s.hands[1], ...s.hands[2]]) expect(json).not.toContain(`"${c}"`);
    const jsonSpec = JSON.stringify(kasino.view(s, 'spectator'));
    for (const c of s.hands[0]) expect(jsonSpec).not.toContain(`"${c}"`);
  });
  it('tapahtumissa jaetut kädet ovat visibleTo-rajattuja', () => {
    const s = setup({}, 2, [['9C'], ['8C']], ['KH'], { deck: ['2C', '3C', '4C', '5C', '6C', '7C', '8D', '9D'] });
    const r = kasino.apply(kasino.apply(s, 0, trail('9C')).state, 1, trail('8C'));
    const deals = r.events.filter((e) => e.type === 'dealHand');
    expect(deals.map((e) => e.visibleTo)).toEqual([[0], [1]]);
  });
  it('moveLabel on suomea', () => {
    expect(kasino.moveLabel(trail('7C'))).toContain('Pöytää');
    expect(kasino.moveLabel(cap('7C', ['7H']))).toContain('ottaa');
  });
});

describe('kasino: satunnaispelit', () => {
  it.each([[2], [3], [4]])('oletuskonfiguraatio, %i pelaajaa', (n) => {
    runStandardPlayouts(kasino, def(), [n], 12);
  });
  it('tavoite 21', () => runStandardPlayouts(kasino, def({ targetScore: 21 }), [2, 3, 4], 6));
  it('stopImmediately', () => runStandardPlayouts(kasino, def({ stopImmediately: true }), [2, 3, 4], 6));
  it('exactTarget', () => runStandardPlayouts(kasino, def({ exactTarget: true, overshootPenalty: 3 }), [2, 3, 4], 5));
  it('faceCardsNumeric', () => runStandardPlayouts(kasino, def({ faceCardsNumeric: true }), [2, 3, 4], 5));
  it('lastCaptureScores + splitTies + mokkiInLastDeal', () =>
    runStandardPlayouts(kasino, def({ lastCaptureScores: true, splitTies: true, mokkiInLastDeal: true }), [2, 3, 4], 5));
  it.each(['none', 'onlyOne'] as const)('mokkiMode %s', (mode) =>
    runStandardPlayouts(kasino, def({ mokkiMode: mode, noMokkiAfter10: true }), [2, 3, 4], 5),
  );
  it('pareittain', () => runStandardPlayouts(kasino, def({ partnership: true }), [4], 10));
  it('pareittain + pakkakasino', () =>
    runStandardPlayouts(kasino, def({ partnership: true, refillImmediately: true }), [4], 5));
});

describe('kasino: rakennuskasino (buildingCasino)', () => {
  const B = { buildingCasino: true } as const;
  const bld = (card: string, take: string[], value: number, extra: Partial<KasinoMove> = {}): KasinoMove => ({
    type: 'build',
    cards: [card],
    take,
    value,
    ...extra,
  });
  const inc = (card: string, onto: number, value: number): KasinoMove => ({ type: 'build', cards: [card], value, onto });
  const build = (cards: string[], value: number, owner: number, parts = 1) => ({ cards, value, owner, parts });
  const has = (s: KasinoState, p: number, m: KasinoMove) =>
    kasino.legalMoves(s, p).some((x) => JSON.stringify(x) === JSON.stringify(m));

  it('konfiguraatio: oletus pois, ei esiasetusta, tavoite 16 oletuksena', () => {
    expect(def().buildingCasino).toBe(false);
    expect(kasino.init(def({ ...B, targetScore: 16 }), 2, 1).config.targetScore).toBe(16);
    expect(kasino.presets.find((p) => p.name === 'Rakennuskasino')).toBeUndefined();
    expect(kasino.init(def(), 2, 1).config.targetScore).toBe(16);
  });
  it('piilotettu avain: ei sääntöeditorissa eikä yhteenvedossa, mutta palvelin hyväksyy sen', () => {
    expect(kasino.configSchema.properties.buildingCasino.hidden).toBe(true);
    const lines = summarizeConfig(kasino.configSchema, def({ ...B, targetScore: 21 }));
    expect(lines.some((l) => l.startsWith('Rakennuskasino'))).toBe(false);
    expect(lines.length).toBe(Object.keys(kasino.configSchema.properties).length - 1);
    expect(() => resolveConfig(kasino.configSchema, { buildingCasino: true })).not.toThrow();
  });
  it('ilman muunnelmaa ei rakennussiirtoja', () => {
    const s = setup({}, 2, [['4H', '9C'], ['2H']], ['5S']);
    expect(kasino.legalMoves(s, 0).some((m) => m.type === 'build')).toBe(false);
  });

  it('rakennus: käsikortti pöytäkortin päälle, arvo = summa, kädessä oltava kaappauskortti', () => {
    const s = setup(B, 2, [['4H', '9C'], ['2H', '3D']], ['5S', 'KD']);
    expect(has(s, 0, bld('4H', ['5S'], 9))).toBe(true);
    // kuvakorttia ei summata
    expect(kasino.legalMoves(s, 0).some((m) => m.type === 'build' && (m.take ?? []).includes('KD'))).toBe(false);
    const r = kasino.apply(s, 0, bld('4H', ['5S'], 9));
    expect(r.state.builds).toEqual([build(['4H', '5S'], 9, 0)]);
    expect(r.state.table).toEqual(['KD']);
    expect(r.state.hands[0]).toEqual(['9C']);
    expect(r.events[0]).toMatchObject({ type: 'build', player: 0, card: '4H', take: ['5S'], value: 9, multi: false });
    // ei kaappauskorttia -> ei rakennusta
    const noHold = setup(B, 2, [['4H', '8C'], ['2H']], ['5S']);
    expect(noHold.hands[0]).toHaveLength(2);
    expect(kasino.legalMoves(noHold, 0).some((m) => m.type === 'build')).toBe(false);
    expect(() => kasino.apply(noHold, 0, bld('4H', ['5S'], 9))).toThrow(IllegalMoveError);
  });
  it('ässä rakentaa pöytäarvolla 1, käsiässä (14) kaappaa arvon 14', () => {
    const s = setup(B, 2, [['AH', 'AC'], ['2H']], ['6D', '7S', 'KD']);
    // A(1)+6+7 = 14, kädessä toinen ässä
    expect(has(s, 0, bld('AH', ['6D', '7S'], 14))).toBe(true);
  });

  it('omistajan pakko: oman rakennuksen voi kaapata, laajentaa tai korottaa, ei vain heittää korttia', () => {
    let s = setup(B, 2, [['4H', '9C', '3D'], ['2H', '6D', 'KS']], ['5S', 'KD']);
    s = kasino.apply(s, 0, bld('4H', ['5S'], 9)).state;
    s = kasino.apply(s, 1, trail('6D')).state;
    const mv = kasino.legalMoves(s, 0);
    expect(mv.some((m) => m.type === 'trail')).toBe(false);
    expect(has(s, 0, cap('9C', ['4H', '5S']))).toBe(true);
    // 3D ei saa ottaa mitään eikä pöytää
    expect(mv.filter((m) => m.cards?.[0] === '3D' && m.type !== 'build')).toEqual([]);
    expect(() => kasino.apply(s, 0, trail('3D'))).toThrow(IllegalMoveError);
    // muu otto ilman rakennusta on laiton: 9C ei voi ottaa pelkkää KD:ta (eikä se ole otettavissa)
    for (const m of mv) if (m.type === 'capture') expect(m.take).toEqual(expect.arrayContaining(['4H', '5S']));
  });
  it('omistajan pakko: otto ilman omaa rakennusta on laiton vaikka toinen otto olisi mahdollinen', () => {
    // p0 omistaa rakennuksen 9; kädessä myös 7C joka voisi ottaa irto-7:n
    const s = setup(B, 2, [['9C', '7C'], ['2H']], ['7D'], { builds: [build(['4H', '5S'], 9, 0)] });
    expect(has(s, 0, cap('7C', ['7D']))).toBe(false);
    expect(has(s, 0, cap('9C', ['4H', '5S']))).toBe(true);
    expect(has(s, 0, trail('7C'))).toBe(false);
  });

  it('rakennuksen kasvatus: vastustaja korottaa yksittäisen rakennuksen ja saa omistajuuden', () => {
    const s = setup(B, 2, [['9C', '3S'], ['2D', 'JC']], [], { builds: [build(['4H', '5S'], 9, 0)], current: 1 });
    const m = inc('2D', 0, 11);
    expect(has(s, 1, m)).toBe(true);
    const r = kasino.apply(s, 1, m);
    expect(r.state.builds).toEqual([build(['4H', '5S', '2D'], 11, 1)]);
    expect(r.events[0]).toMatchObject({ type: 'buildIncrease', player: 1, onto: 0, value: 11 });
    // vanha omistaja ei enää ole sidottu: saa heittää
    expect(has({ ...r.state, current: 0 }, 0, trail('3S'))).toBe(true);
    // ilman kaappauskorttia uudelle arvolle ei korotusta
    const s2 = setup(B, 2, [['9C', '3S'], ['2D', 'QC']], [], { builds: [build(['4H', '5S'], 9, 0)], current: 1 });
    expect(s2.hands[1]).toHaveLength(2);
    expect(has(s2, 1, inc('2D', 0, 11))).toBe(false);
  });
  it('omistaja voi korottaa omaa yksittäistä rakennustaan', () => {
    const s = setup(B, 2, [['2D', 'JC'], ['3S']], [], { builds: [build(['4H', '5S'], 9, 0)] });
    const r = kasino.apply(s, 0, inc('2D', 0, 11));
    expect(r.state.builds[0]).toMatchObject({ value: 11, owner: 0, parts: 1 });
  });

  it('monirakennus: omistaja lisää samanarvoisen joukon; sitä ei voi korottaa', () => {
    const s = setup(B, 2, [['3C', '9C'], ['AD', '2D', 'TH']], ['6D'], { builds: [build(['4H', '5S'], 9, 0)] });
    const m = bld('3C', ['6D'], 9, { multi: true });
    expect(has(s, 0, m)).toBe(true);
    const r = kasino.apply(s, 0, m);
    expect(r.state.builds).toEqual([build(['4H', '5S', '3C', '6D'], 9, 0, 2)]);
    expect(r.state.table).toEqual([]);
    expect(r.events[0]).toMatchObject({ type: 'build', multi: true, value: 9 });
    // vastustaja ei voi korottaa monirakennusta eikä lisätä siihen
    const opp = { ...r.state, current: 1 } as KasinoState;
    expect(kasino.legalMoves(opp, 1).some((x) => x.type === 'build')).toBe(false);
    // vastustaja voi kaapata kokonaan, ja sekin on mökki
    const r2 = kasino.apply({ ...opp, hands: [opp.hands[0], ['9H', 'TH']] }, 1, cap('9H', ['3C', '4H', '5S', '6D']));
    expect(r2.state.builds).toEqual([]);
    expect(r2.state.captured[1]).toHaveLength(5);
  });
  it('monirakennus vaatii vielä kaappauskortin kädessä', () => {
    const s = setup(B, 2, [['3C', '9C'], ['2H']], ['6D'], { builds: [build(['4H', '5S'], 9, 0)] });
    // 3C pelataan; 9C jää -> ok. Jos 9C olisi ainoa pelattava, ei rakennusta:
    const t = setup(B, 2, [['3C'], ['2H']], ['6D'], { builds: [build(['4H', '5S'], 9, 0)] });
    expect(kasino.legalMoves(t, 0)).toEqual([]);
    expect(has(s, 0, bld('3C', ['6D'], 9, { multi: true }))).toBe(true);
  });
  it('omistaja ei voi tehdä eriarvoista uutta rakennusta', () => {
    const s = setup(B, 2, [['2C', '9C', '5H'], ['3S']], ['3D'], { builds: [build(['4H', '5S'], 9, 0)] });
    expect(kasino.legalMoves(s, 0).some((m) => m.type === 'build' && m.value === 5 && m.onto === undefined)).toBe(false);
  });
  it('vastustajalla voi olla oma samanarvoinenkin erillinen rakennus (enintään yksi per paikka)', () => {
    const s = setup(B, 2, [['3C', '9C'], ['4D', '9D', '5C']], ['6D', '5D'], {
      builds: [build(['4H', '5S'], 9, 0)],
      current: 1,
    });
    expect(has(s, 1, bld('4D', ['5D'], 9))).toBe(true);
    const r = kasino.apply(s, 1, bld('4D', ['5D'], 9));
    expect(r.state.builds.map((b) => b.owner)).toEqual([0, 1]);
  });

  it('kaappaus rakennuksesta: käsikortin arvo = rakennuksen arvo, voi ottaa irtokortteja mukaan', () => {
    const s = setup(B, 2, [['2H'], ['9C', 'TH']], ['9D', '4C', '5C'], { builds: [build(['4H', '5S'], 9, 0)], current: 1 });
    const mv = kasino.legalMoves(s, 1).filter((m) => m.type === 'capture' && m.cards[0] === '9C');
    const takes = mv.map((m) => (m.take ?? []).join(','));
    expect(takes).toEqual(['4C,4H,5C,5S,9D']);
    // 10 ei ota arvon 9 rakennusta
    expect(kasino.legalMoves(s, 1).some((m) => m.cards?.[0] === 'TH' && m.type === 'capture' && (m.take ?? []).includes('4H'))).toBe(false);
    const r = kasino.apply(s, 1, cap('9C', ['4C', '4H', '5C', '5S', '9D']));
    expect(r.state.builds).toEqual([]);
    expect(r.state.table).toEqual([]);
    expect(r.events[0]).toMatchObject({ type: 'capture', builds: 1 });
  });
  it('rakennusta ei voi ottaa osittain eikä summana toisen arvoisena', () => {
    const s = setup(B, 2, [['2H'], ['TH', '5C']], ['AC'], { builds: [build(['4H', '5S'], 9, 0)], current: 1 });
    // 10 = rakennus(9)+A(1) ei sallittu
    expect(kasino.legalMoves(s, 1).some((m) => (m.take ?? []).includes('4H'))).toBe(false);
  });
  it('mökki vain jos myös rakennukset loppuvat; rakennuksen kaappaus tyhjentävänä on mökki', () => {
    const s = setup(B, 2, [['2H', '3H'], ['9C', 'TH']], [], { builds: [build(['4H', '5S'], 9, 0)], current: 1, deck: ['2C'] });
    const r = kasino.apply(s, 1, cap('9C', ['4H', '5S']));
    expect(r.state.mokit[1]).toBe(1);
    // loppuun jäävä rakennus: irtokortit otetaan, mökkiä ei
    const s2 = setup(B, 2, [['2H', '3H'], ['7C', 'TH']], ['7D'], { builds: [build(['4H', '5S'], 9, 0)], current: 1, deck: ['2C'] });
    const r2 = kasino.apply(s2, 1, cap('7C', ['7D']));
    expect(r2.state.table).toEqual([]);
    expect(r2.state.mokit[1]).toBe(0);
  });

  it('näkymä: rakennukset omina pinoinaan (kortit, arvo, omistaja)', () => {
    const s = setup(B, 3, [['9C'], ['2H'], ['3H']], ['KD'], { builds: [build(['4H', '5S'], 9, 1)] });
    const v = kasino.view(s, 'spectator');
    const p = v.piles.find((x) => x.id === 'build-1')!;
    expect(p.cards).toEqual(['4H', '5S']);
    expect(p.count).toBe(2);
    expect(p.label).toContain('9');
    expect(p.label).toContain('paikka 2');
    expect(v.piles.find((x) => x.id === 'table')!.cards).toEqual(['KD']);
    expect(v.builds).toEqual([build(['4H', '5S'], 9, 1)]);
  });
  it('moveLabel suomeksi rakennussiirroille', () => {
    expect(kasino.moveLabel(bld('4H', ['5S'], 9))).toBe(`Rakentaa 9: ${cardNameOf('4H')} + ${cardNameOf('5S')}`);
    expect(kasino.moveLabel(bld('3C', ['6D'], 9, { multi: true }))).toContain('Monirakennus 9');
    expect(kasino.moveLabel(inc('2D', 0, 11))).toContain('korottaa rakennuksen (paikka 1) arvoon 11');
  });

  it('pisteytys: kortit 3 p, padat 1 p, tasapeli kertyy 3 / 1', () => {
    const r = scoreRound({
      piles: [['3C', '4C', '5C', '6S'], ['3H', '4H', '7S', '8S']],
      mokit: [0, 0],
      carryCards: 0,
      carrySpades: 0,
      splitTies: false,
      cardPoints: 3,
      spadePoints: 1,
    });
    expect(r.parts[0].cards).toBe(0);
    expect(r.parts[1].spades).toBe(1);
    expect(r.carryCards).toBe(3);
    const r2 = scoreRound({
      piles: [['3C', '4C', '5C'], ['3H']],
      mokit: [0, 0],
      carryCards: r.carryCards,
      carrySpades: 0,
      splitTies: false,
      cardPoints: 3,
      spadePoints: 1,
    });
    expect(r2.parts[0].cards).toBe(6);
  });
  it('jaon lopussa pisteet 3/1 + ässät/erikoiskortit/mökit, peli jatkuu 21:een asti', () => {
    const s = setup({ ...B, targetScore: 21 }, 2, [['9C'], ['8C']], ['KH'], {
      captured: [['3C', '4C', '5C', '6C', '7C', 'AH', 'TD'], ['3H']],
      mokit: [1, 0],
      scores: [10, 0],
    });
    const r = kasino.apply(kasino.apply(s, 0, trail('9C')).state, 1, trail('8C'));
    const ev = r.events.find((e) => e.type === 'dealScore')!;
    // p0: TD 2 + A 1 + kortit 3 + padat 0 (ei patoja) + mökki 1 = 7 ; p1: 0
    expect(ev.points).toEqual([7, 0]);
    expect(r.state.phase).toBe('playing');
    expect(r.state.scores).toEqual([17, 0]);
  });
  it('perinteinen pisteytys ennallaan ilman muunnelmaa', () => {
    const r = scoreRound({ piles: [['3S', '4S'], ['3H']], mokit: [0, 0], carryCards: 0, carrySpades: 0, splitTies: false });
    expect(r.parts[0]).toMatchObject({ cards: 1, spades: 2 });
  });

  // Yksi testi per asetus: jokaisella oma aikabudjetti, joten kuorma ei kasaa niitä yhden 5 s rajan alle.
  it.each([
    ['perus', B],
    ['refillImmediately', { ...B, refillImmediately: true }],
    ['faceCardsNumeric', { ...B, faceCardsNumeric: true }],
    ['stopImmediately + splitTies', { ...B, stopImmediately: true, splitTies: true }],
  ] as [string, Partial<KasinoConfig>][])('satunnaispelit: invariantit (korttien säilyvyys, view) muunnelma päällä: %s', (_n, cfg) => {
    runStandardPlayouts(kasino, def(cfg), [2, 3, 4], 8);
  });
  it('satunnaispelit: invariantit muunnelma päällä: pareittain', () => {
    runStandardPlayouts(kasino, def({ ...B, partnership: true }), [4], 8);
  });
  it('satunnaispeleissä rakennuksia syntyy ja omistajalla on aina kaappauskortti, enintään yksi rakennus/paikka', () => {
    let builds = 0;
    let multis = 0;
    let incs = 0;
    for (const n of [2, 3, 4]) {
      for (let seed = 1; seed <= 12; seed++) {
        let s = kasino.init(def(B), n, seed);
        let r = seed * 7919;
        let guard = 0;
        while (s.phase !== 'finished' && guard++ < 5000) {
          r = (r * 1103515245 + 12345) & 0x7fffffff;
          const p = kasino.activePlayers(s)[0];
          const mv = kasino.legalMoves(s, p);
          const m = mv[r % mv.length];
          const res = kasino.apply(s, p, m);
          s = res.state;
          for (const e of res.events) {
            if (e.type === 'build') (e.multi ? multis++ : builds++);
            if (e.type === 'buildIncrease') incs++;
          }
          const owners = s.builds.map((b) => b.owner);
          expect(new Set(owners).size).toBe(owners.length);
          for (const b of s.builds) {
            expect(s.hands[b.owner].some((c) => handValue(c) === b.value)).toBe(true);
          }
        }
        expect(s.phase).toBe('finished');
      }
    }
    expect(builds).toBeGreaterThan(0);
    expect(multis + incs).toBeGreaterThan(0);
  });
});

describe('kasino: ottaminen ei pakollista', () => {
  it('kortin saa aina pöytää, vaikka sillä voisi ottaa', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C']], ['7H', 'KD'], { deck: ['2C'] });
    const moves = kasino.legalMoves(s, 0);
    expect(moves).toContainEqual(cap('7C', ['7H']));
    expect(moves).toContainEqual(trail('7C'));
    expect(moves).toContainEqual(trail('9C'));
    expect(kasino.apply(s, 0, trail('7C')).state.table).toEqual(['7H', 'KD', '7C']);
  });
});

describe('kasino: kahdeksan korttia syrjään (removeEightCards)', () => {
  it('oletuksena pois; vain kaksinpelissä', () => {
    expect(defaultConfig<KasinoConfig>(kasino.configSchema).removeEightCards).toBe(false);
    expect(() => kasino.init(def({ removeEightCards: true }), 3, 1)).toThrow(ConfigError);
    expect(() => kasino.init(def({ removeEightCards: true }), 4, 1)).toThrow(ConfigError);
    expect(() => kasino.init(def({ removeEightCards: true }), 2, 1)).not.toThrow();
  });
  it('8 korttia pois pakasta, allCards säilyttää 52 korttia ja pino näkyy vain määränä', () => {
    const s = kasino.init(def({ removeEightCards: true }), 2, 5);
    expect(s.removed).toHaveLength(8);
    expect(s.deck).toHaveLength(52 - 8 - 8 - 4);
    expect(new Set(kasino.allCards(s)).size).toBe(52);
    const v = kasino.view(s, 0);
    expect(v.piles.find((p) => p.id === 'removed')).toMatchObject({ cards: [], count: 8 });
    const json = JSON.stringify(v);
    for (const c of s.removed ?? []) expect(json).not.toContain(`"${c}"`);
  });
  it('satunnaispelit: korttien säilyvyys ja päättyminen', () => {
    runStandardPlayouts(kasino, def({ removeEightCards: true }), [2], 5);
  });
});

describe('kasino: summaotto (regressio 15.10.)', () => {
  it('pöydän A=1, 2♠=2 ja 10♦=10 maksimaalisessa summaotossa', () => {
    const ace = setup({}, 2, [['3C'], ['4C']], ['3H', 'AH', '2D']);
    expect(kasino.legalMoves(ace, 0)).toContainEqual(cap('3C', ['AH', '2D', '3H']));

    const specials = setup({}, 2, [['9C', 'TH'], ['4C']], ['2S', '7D', 'TD']);
    const moves = kasino.legalMoves(specials, 0);
    expect(moves).toContainEqual(cap('9C', ['2S', '7D']));
    expect(moves).toContainEqual(cap('TH', ['TD']));
  });
  it('käsi 10 + pöytä 6 ja 4 tarjoaa summaoton 6+4 ja pöytäyksen', () => {
    const s = setup({}, 2, [['TS', '3C'], ['2H']], ['6S', '4H']);
    const moves = kasino.legalMoves(s, 0);
    expect(moves).toContainEqual({ type: 'capture', cards: ['TS'], take: ['4H', '6S'] });
    expect(moves).toContainEqual({ type: 'trail', cards: ['TS'] });
  });
});
