import { describe, it, expect } from 'vitest';
import {
  kasino,
  handValue,
  tableValue,
  captureOptions,
  scoreRound,
  mokkiAfterSweep,
  dealNewDeal,
} from '../../src/games/kasino.ts';
import type { KasinoConfig, KasinoState, KasinoMove } from '../../src/games/kasino.ts';
import { defaultConfig, resolveConfig } from '../../src/core/config.ts';
import { runStandardPlayouts } from '../../src/core/testing.ts';
import { IllegalMoveError, ConfigError } from '../../src/core/types.ts';
import { seedRng } from '../../src/core/rng.ts';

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
  it('käsikortti ottaa samanarvoisen pöytäkortin', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C']], ['7H', '5D', 'KD']);
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('7C', ['7H']));
    const r = kasino.apply(s, 0, cap('7C', ['7H']));
    expect(r.state.table).toEqual(['5D', 'KD']);
    expect([...r.state.captured[0]].sort()).toEqual(['7C', '7H']);
  });
  it('ottaa summan: 4+3 = 7', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', 'KD']);
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('7C', ['3D', '4H']));
  });
  it('ottaa useita ryhmiä kerralla (4+3 ja 7)', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', '7D', 'KD']);
    const take = ['3D', '4H', '7D'];
    expect(kasino.legalMoves(s, 0)).toContainEqual(cap('7C', take));
    expect(kasino.apply(s, 0, cap('7C', take)).state.table).toEqual(['KD']);
  });
  it('ottaminen ei ole pakollista ja osittainen otto on sallittu', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', '7D', 'KD']);
    const moves = kasino.legalMoves(s, 0);
    expect(moves).toContainEqual(trail('7C'));
    expect(moves).toContainEqual(cap('7C', ['7D']));
    expect(moves).toContainEqual(cap('7C', ['3D', '4H']));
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
    expect(m).toContainEqual(cap('2S', ['6C', '9H']));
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
  it('oletus: kuva otetaan vain samalla kuvalla, ei summana', () => {
    const s = setup({}, 2, [['QC', 'KC'], ['3C']], ['JH', 'AD', 'QH']);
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
    expect(mokkiAfterSweep([0, 1, 1], 0, o)).toEqual([1, 0, 0]);
    expect(mokkiAfterSweep([0, 1, 0], 0, o)).toEqual([1, 1, 0]);
    expect(mokkiAfterSweep([0, 2, 1], 0, o)).toEqual([1, 1, 0]);
  });
  it('kumoutuminen toimii pelissä (3 pelaajaa)', () => {
    const s = setup({}, 3, [['7C', '9C'], ['3C', '4C'], ['5C', '6C']], ['7H'], {
      mokit: [0, 1, 2],
      deck: [...DECK8, '9D', '9H', '9S', 'AC'],
    });
    expect(kasino.apply(s, 0, cap('7C', ['7H'])).state.mokit).toEqual([1, 0, 1]);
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
    const s = setup({ partnership: true }, 4, [['7C'], ['3C'], ['7D'], ['4C']], ['7H', '7S'], { deck: ['2C'] });
    expect(s.captured).toHaveLength(2);
    const r1 = kasino.apply(s, 0, cap('7C', ['7H']));
    const r2 = kasino.apply(r1.state, 1, trail('3C'));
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
    expect(mokkiAfterSweep([0, 1], 0, { mode: 'normal', blocked: false })).toEqual([1, 0]);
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
  it('palauttaa kanonisesti järjestetyt joukot', () => {
    const o = captureOptions(['4H', '3D', '7D'], '7C', cfg);
    expect(o).toContainEqual(['3D', '4H']);
    expect(o).toContainEqual(['7D']);
    expect(o).toContainEqual(['3D', '4H', '7D']);
    expect(o).toHaveLength(3);
  });
  it('rajaa listan koon suurella pöydällä', () => {
    const table = ['AC', 'AD', 'AH', 'AS', '2C', '2D', '2H', '3C', '3D', '3H', '3S', '4C', '4D', '4H', '4S', '5C'];
    const o = captureOptions(table, '9C', cfg);
    expect(o.length).toBeLessThanOrEqual(300);
    expect(o.length).toBeGreaterThan(10);
    expect(new Set(o.map((x) => x.join())).size).toBe(o.length);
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
