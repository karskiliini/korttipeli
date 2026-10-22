import { describe, it, expect } from 'vitest';
import { laistokasino } from '../../src/games/laistokasino.ts';
import type { LaistokasinoConfig, LaistokasinoState, LaistokasinoMove } from '../../src/games/laistokasino.ts';
import { defaultConfig, resolveConfig } from '../../src/core/config.ts';
import { runStandardPlayouts } from '../../src/core/testing.ts';
import { IllegalMoveError, ConfigError } from '../../src/core/types.ts';
import type { Card } from '../../src/core/cards.ts';
import { standardDeck } from '../../src/core/cards.ts';
import { clientView } from '../../src/core/moves.ts';

const def = (over: Partial<LaistokasinoConfig> = {}): LaistokasinoConfig =>
  resolveConfig<LaistokasinoConfig>(laistokasino.configSchema, over);

/** Rakentaa tilan käsin: pelaajan 0 vuoro, annetut kädet ja pöytä (korttien säilyvyyttä ei tarkisteta). */
function setup(
  over: Partial<LaistokasinoConfig>,
  n: number,
  hands: string[][],
  table: string[],
  extra: Partial<LaistokasinoState> = {},
): LaistokasinoState {
  const base = laistokasino.init(def(over), n, 1);
  return {
    ...base,
    hands: hands.map((h) => [...h]),
    table: [...table],
    deck: [],
    removed: [],
    captured: base.captured.map(() => []),
    mokit: base.mokit.map(() => 0),
    scores: base.scores.map(() => 0),
    current: 0,
    lastCapturer: null,
    dead: [],
    roundNo: 1,
    ...extra,
  };
}

const cap = (card: string, take: string[]): LaistokasinoMove => ({ type: 'capture', cards: [card], take });
const trail = (card: string): LaistokasinoMove => ({ type: 'trail', cards: [card] });

/** Pelaaja 0 ottaa 9D:llä pöydän 9C:n: kierros päättyy (pakka ja kädet tyhjiä). Palauttaa kierrospisteet. */
function scoreFixed(captured: Card[][], over: Partial<LaistokasinoConfig> = {}, mokit: number[] = [0, 0]) {
  const s = setup(over, 2, [['9C'], []], ['9D'], { deck: [], captured, mokit });
  const r = laistokasino.apply(s, 0, cap('9C', ['9D']));
  const ev = r.events.find((e) => e.type === 'roundScore') as unknown as {
    points: number[];
    parts: Record<string, number>[];
  };
  return { ev, state: r.state };
}

/** Pelaaja 0 pelaa 9C:n pöytään (ei ota): kierros päättyy, pöydän kortit jäävät ottamatta tai menevät viimeiselle ottajalle. */
function endByTrail(over: Partial<LaistokasinoConfig>, scores: number[], captured: Card[][], n = 2) {
  const hands = Array.from({ length: n }, (_, i) => (i === 0 ? ['9C'] : []));
  const s = setup(over, n, hands, ['KH'], { deck: [], lastCapturer: null, scores, captured });
  return laistokasino.apply(s, 0, trail('9C'));
}

describe('laistokasino: konfiguraatio', () => {
  it('oletukset: singleRound, 16 pistettä, pakollinen otto, ei 8 kortin poistoa', () => {
    const c = defaultConfig<LaistokasinoConfig>(laistokasino.configSchema);
    expect(c.removeEightCards).toBe(false);
    expect(c.endCondition).toBe('singleRound');
    expect(c.loseAtScore).toBe(16);
    expect(c.mustCapture).toBe(true);
    expect(laistokasino.configSchema.properties.mustCapture.readOnly).toBe(true);
    expect(c.spadesTie).toBe('split1each');
    expect(c.cardsTie).toBe('noPoint');
  });
  it('speksin §6 esimerkki hyväksytään', () => {
    expect(() =>
      resolveConfig(laistokasino.configSchema, {
        game: 'laistocasino',
        removeEightCards: false,
        endCondition: 'singleRound',
        loseAtScore: 16,
        mustCapture: true,
        spadesTie: 'split1each',
        cardsTie: 'noPoint',
      }),
    ).not.toThrow();
  });
  it('ottopakkoa ei voi poistaa vanhallakaan config-arvolla; tasatilannesäännöt ovat kiinteitä', () => {
    expect(() => def({ mustCapture: false })).toThrow(ConfigError);
    expect(laistokasino.init({ ...def(), mustCapture: false }, 2, 1).config.mustCapture).toBe(true);
    expect(() => resolveConfig(laistokasino.configSchema, { spadesTie: 'split' })).toThrow(ConfigError);
    expect(() => resolveConfig(laistokasino.configSchema, { cardsTie: 'split' })).toThrow(ConfigError);
  });
  it('loseAtScore ja endCondition validoidaan', () => {
    expect(() => def({ loseAtScore: 0 })).toThrow(ConfigError);
    expect(() => resolveConfig(laistokasino.configSchema, { endCondition: 'x' })).toThrow(ConfigError);
  });
  it('hylkää väärän pelaajamäärän', () => {
    expect(() => laistokasino.init(def(), 1, 1)).toThrow(ConfigError);
    expect(() => laistokasino.init(def(), 5, 1)).toThrow(ConfigError);
  });
  it('presetit ovat kelvollisia', () => {
    expect(laistokasino.presets.length).toBeGreaterThanOrEqual(1);
    for (const p of laistokasino.presets) resolveConfig(laistokasino.configSchema, p.config);
  });
});

describe('laistokasino: ottovalinnan esitys', () => {
  it('asiakasnäkymä kertoo pakollisen maksimioton ryhmät ja mökin', () => {
    const s = setup({}, 2, [['JC'], ['3C']], ['6H', '5D', 'JS', '7C', '4D'], { deck: ['2C'] });
    const move = clientView(laistokasino, s, 0).legalMoves.find((m) => m.move.type === 'capture');
    expect((move as unknown as { details?: unknown })?.details).toEqual({
      captureGroups: [['4D', '7C'], ['5D', '6H'], ['JS']],
      captureValue: 11,
      mokki: true,
      mokkiCancelled: [],
    });
  });

  it('asiakasnäkymä ei lupaa mökkiä, kun mökit on poistettu käytöstä', () => {
    const s = setup({ mokkiMode: 'none' }, 2, [['JC'], ['3C']], ['6H', '5D', 'JS'], { deck: ['2C'] });
    const move = clientView(laistokasino, s, 0).legalMoves.find((m) => m.move.type === 'capture');
    expect(move?.details?.mokki).toBe(false);
  });
});

describe('laistokasino: jako ja 8 kortin poisto', () => {
  it.each([[2], [3], [4]])('%i pelaajaa: 4 kortin jako ja pakka ilman poistoa', (n) => {
    const s = laistokasino.init(def(), n, 7);
    expect(s.hands.every((h) => h.length === 4)).toBe(true);
    expect(s.table).toHaveLength(4);
    expect(s.deck).toHaveLength(52 - 4 * n - 4);
    expect(s.removed).toHaveLength(0);
    expect([...laistokasino.allCards(s)].sort()).toEqual([...standardDeck()].sort());
  });
  it.each([[2], [3], [4]])('removeEightCards, %i pelaajaa: 8 korttia pois, mutta allCards sisältää ne', (n) => {
    const s = laistokasino.init(def({ removeEightCards: true }), n, 9);
    expect(s.removed).toHaveLength(8);
    expect(s.hands.flat().length + s.table.length + s.deck.length).toBe(44);
    expect([...laistokasino.allCards(s)].sort()).toEqual([...standardDeck()].sort());
  });
  it('removeEightCards: poistetut kortit eivät näy missään näkymässä', () => {
    const s = laistokasino.init(def({ removeEightCards: true }), 3, 4);
    for (const viewer of [0, 1, 2, 'spectator'] as const) {
      const json = JSON.stringify(laistokasino.view(s, viewer));
      for (const c of s.removed) expect(json).not.toContain(`"${c}"`);
    }
  });
  it('kun kädet tyhjenevät, jaetaan 4 lisää vain pelaajille', () => {
    const s = setup({}, 2, [['9C'], ['8C']], ['KH'], { deck: ['2C', '3C', '4C', '5C', '6C', '7C', '8D', '9D'] });
    const r1 = laistokasino.apply(s, 0, trail('9C'));
    const r2 = laistokasino.apply(r1.state, 1, trail('8C'));
    expect(r2.state.hands[0]).toHaveLength(4);
    expect(r2.state.hands[1]).toHaveLength(4);
    expect(r2.state.deck).toHaveLength(0);
  });
});

describe('laistokasino: vajaa viimeinen jako', () => {
  it('3 pelaajaa, 4 korttia jäljellä: jaetaan kortti kerrallaan kiertäen jakajan jälkeisestä', () => {
    // dealer 2 -> jako alkaa paikasta 0
    const s = setup({}, 3, [['9C'], ['8C'], ['7C']], ['KH'], { deck: ['2C', '3C', '4C', '5C'], dealer: 2 });
    let st = laistokasino.apply(s, 0, trail('9C')).state;
    st = laistokasino.apply(st, 1, trail('8C')).state;
    st = laistokasino.apply(st, 2, trail('7C')).state;
    expect(st.deck).toHaveLength(0);
    expect(st.hands.map((h) => h.length)).toEqual([2, 1, 1]);
    expect(st.current).toBe(0);
  });
  it('ilman kortteja jäänyt pelaaja ohitetaan ja kierros päättyy oikein', () => {
    // 2 korttia, 3 pelaajaa: paikka 2 jää ilman
    const s = setup({}, 3, [['9C'], ['8C'], ['7C']], ['KH'], { deck: ['2C', '3C'], dealer: 2 });
    let st = laistokasino.apply(s, 0, trail('9C')).state;
    st = laistokasino.apply(st, 1, trail('8C')).state;
    st = laistokasino.apply(st, 2, trail('7C')).state;
    expect(st.hands.map((h) => h.length)).toEqual([1, 1, 0]);
    expect(st.current).toBe(0);
    expect(laistokasino.legalMoves(st, 2)).toEqual([]);
    st = laistokasino.apply(st, 0, laistokasino.legalMoves(st, 0)[0]).state;
    expect(st.current).toBe(1);
    expect(st.phase).toBe('playing');
    st = laistokasino.apply(st, 1, laistokasino.legalMoves(st, 1)[0]).state;
    // kierros päättyi (kaikki kädet tyhjät, pakka tyhjä): joko uusi kierros tai peli päättyi
    expect(st.roundNo === 2 || st.phase === 'finished').toBe(true);
  });
  it('removeEightCards, 3 pelaajaa: viimeisessä jaossa erot enintään yksi kortti', () => {
    const s = laistokasino.init(def({ removeEightCards: true }), 3, 4);
    expect(s.deck.length % 12).toBe(4); // 28 -> 16 -> 4
    let st: LaistokasinoState = s;
    for (let i = 0; i < 500 && st.deck.length > 0; i++) {
      st = laistokasino.apply(st, st.current, laistokasino.legalMoves(st, st.current)[0]).state;
    }
    expect(st.deck).toHaveLength(0);
    expect(st.hands.flat().length).toBe(4);
    const sizes = st.hands.map((h) => h.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
});

describe('laistokasino: ottaminen on pakollista', () => {
  it('korttia ei saa pöydätä, jos juuri sillä kortilla voi ottaa', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C']], ['7H', 'KD'], { deck: ['2C'] });
    const moves = laistokasino.legalMoves(s, 0);
    expect(moves).toContainEqual(cap('7C', ['7H']));
    expect(moves).not.toContainEqual(trail('7C'));
    expect(moves).toContainEqual(trail('9C'));
    expect(() => laistokasino.apply(s, 0, trail('7C'))).toThrow(IllegalMoveError);
    expect(laistokasino.explainIllegal!(s, 0, trail('7C'))).toEqual({ code: 'casino.mustCapture' });
    expect(laistokasino.explainIllegal!(s, 0, trail('9C'))).toBeNull();
  });
  it('käsiässä ottaa pöydän 8+6 eikä sitä saa pöydätä', () => {
    const s = setup({}, 2, [['AH', '9C'], ['3C']], ['8H', '6D'], { deck: ['2C'] });
    expect(laistokasino.legalMoves(s, 0)).toContainEqual(cap('AH', ['6D', '8H']));
    expect(laistokasino.legalMoves(s, 0)).not.toContainEqual(trail('AH'));
    expect(() => laistokasino.apply(s, 0, trail('AH'))).toThrow(IllegalMoveError);
  });
});

describe('laistokasino: ottopakon rajat', () => {
  it('otollista korttia ei saa pöydätä, mutta toinen kortti on yhä pelattavissa', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C']], ['7H', 'KD'], { deck: ['2C'] });
    const moves = laistokasino.legalMoves(s, 0);
    expect(moves).toContainEqual(cap('7C', ['7H']));
    expect(moves).toContainEqual(trail('9C'));
    expect(() => laistokasino.apply(s, 0, trail('9C'))).not.toThrow();
    expect(() => laistokasino.apply(s, 0, trail('7C'))).toThrow(IllegalMoveError);
  });
  it('jos ei voi ottaa, pöytääminen on laillinen', () => {
    const s = setup({ mustCapture: true }, 2, [['7C', '9C'], ['3C']], ['KD'], { deck: ['2C'] });
    const moves = laistokasino.legalMoves(s, 0);
    expect(moves).toContainEqual(trail('7C'));
    expect(moves).toContainEqual(trail('9C'));
    expect(moves.some((m) => m.type === 'capture')).toBe(false);
    const r = laistokasino.apply(s, 0, trail('9C'));
    expect(r.state.table).toEqual(['KD', '9C']);
    expect(r.state.current).toBe(1);
  });
  it('pakko arvioidaan jokaiselle käsikortille erikseen', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C']], ['7H'], { deck: ['2C'] });
    expect(() => laistokasino.apply(s, 0, trail('9C'))).not.toThrow();
    expect(laistokasino.legalMoves(s, 0)).toContainEqual(cap('7C', ['7H']));
  });
  it('erilliset ottoryhmät otetaan samalla kertaa', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['7H', '3D', '4H'], { deck: ['2C'] });
    const moves = laistokasino.legalMoves(s, 0);
    expect(moves).toContainEqual(cap('7C', ['3D', '4H', '7H']));
    expect(moves).not.toContainEqual(cap('7C', ['7H']));
    expect(moves).not.toContainEqual(cap('7C', ['3D', '4H']));
    const result = laistokasino.apply(s, 0, cap('7C', ['3D', '4H', '7H']));
    expect(result.state.table).toEqual([]);
    expect(result.events[0]).toMatchObject({
      type: 'capture',
      captureValue: 7,
      captureGroups: [['3D', '4H'], ['7H']],
    });
  });
  it('maksimiotto koskee pelattua korttia, ei käden muiden korttien vaihtoehtoja', () => {
    const s = setup({}, 2, [['7C', '4D'], ['3C']], ['7H', '3D', '4H'], { deck: ['2C'] });
    expect(laistokasino.legalMoves(s, 0)).toContainEqual(cap('4D', ['4H']));
    expect(laistokasino.legalMoves(s, 0)).toContainEqual(cap('7C', ['3D', '4H', '7H']));
    expect(() => laistokasino.apply(s, 0, cap('4D', ['4H']))).not.toThrow();
  });
  it('laiton otto: väärä summa tai kortti ei pöydässä', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '4D'], { deck: ['2C'] });
    expect(() => laistokasino.apply(s, 0, cap('7C', ['4D', '4H']))).toThrow(IllegalMoveError);
    expect(() => laistokasino.apply(s, 0, cap('7C', ['7D']))).toThrow(IllegalMoveError);
  });
});

describe('laistokasino: kasinosta periytyvät ottosäännöt', () => {
  it('käsikortti ottaa samanarvoisen pöytäkortin', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C']], ['7H', '5D', 'KD'], { deck: ['2C'] });
    expect(laistokasino.legalMoves(s, 0)).toContainEqual(cap('7C', ['7H']));
  });
  it('ottaa useita ryhmiä kerralla (4+3 ja 7)', () => {
    const s = setup({}, 2, [['7C'], ['3C']], ['4H', '3D', '7D', 'KD'], { deck: ['2C'] });
    const r = laistokasino.apply(s, 0, cap('7C', ['3D', '4H', '7D']));
    expect(r.state.table).toEqual(['KD']);
  });
  it('kuvakortti ottaa saman kuvan ja numeeriset summat', () => {
    const s = setup({}, 2, [['QC'], ['3C']], ['JH', 'AD', 'QH'], { deck: ['2C'] });
    const moves = laistokasino.legalMoves(s, 0);
    expect(moves).toContainEqual(cap('QC', ['AD', 'JH', 'QH']));
    expect(moves).not.toContainEqual(trail('QC'));
  });
  it('K ottaa Q+A=13 eikä K:ta saa pöydätä (käyttäjän regressio 16.10.)', () => {
    const s = setup({}, 2, [['KD'], ['3C']], ['QH', 'AD', '9C', 'TD', 'AC'], { deck: ['2C'] });
    const moves = laistokasino.legalMoves(s, 0);
    const capture = moves.find((m) => m.type === 'capture');
    expect(capture).toMatchObject({ type: 'capture', cards: ['KD'] });
    expect(capture?.take).toHaveLength(2);
    expect(capture?.take).toContain('QH');
    expect(capture?.take?.some((card) => card === 'AD' || card === 'AC')).toBe(true);
    expect(moves).not.toContainEqual(trail('KD'));
    expect(() => laistokasino.apply(s, 0, trail('KD'))).toThrow(IllegalMoveError);
  });
  it('käsiässä (14) ottaa summan 14', () => {
    const s = setup({}, 2, [['AH'], ['3C']], ['5H', '9D'], { deck: ['2C'] });
    expect(laistokasino.legalMoves(s, 0)).toContainEqual(cap('AH', ['5H', '9D']));
  });
  it('mökki: pöydän tyhjennys antaa mökin, viimeisessä jaossa ei', () => {
    const mid = setup({}, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: ['2C'] });
    const r = laistokasino.apply(mid, 0, cap('7C', ['7H']));
    expect(r.state.mokit).toEqual([1, 0]);
    expect(r.events.some((e) => e.type === 'mokki')).toBe(true);
    const last = setup({}, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: [] });
    expect(laistokasino.apply(last, 0, cap('7C', ['7H'])).state.mokit).toEqual([0, 0]);
  });
  it('mökki kumoutuu, kun kaikilla muilla on mökki', () => {
    const s = setup({}, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: ['2C'], mokit: [0, 1] });
    expect(laistokasino.apply(s, 0, cap('7C', ['7H'])).state.mokit).toEqual([0, 0]);
  });
});

describe('laistokasino: pisteytys (kasinon pisteet, pisteet vältetään)', () => {
  it('ruutu-10 2 p, pata-2 1 p, ässät 1 p/kpl, eniten kortteja 1 p, eniten patoja 2 p', () => {
    const { ev } = scoreFixed([['TD', '2S', 'AH'], ['3C', '4C']]);
    expect(ev.points).toEqual([7, 0]);
    expect(ev.parts[0]).toMatchObject({ tenOfDiamonds: 2, twoOfSpades: 1, aces: 1, cards: 1, spades: 2 });
  });
  it('ässät yhteen pinoon 1 p/kpl', () => {
    const { ev } = scoreFixed([['AH', 'AC'], ['AD']]);
    expect(ev.points).toEqual([3, 1]);
  });
  it('mökit 1 p/kpl lisätään pisteisiin', () => {
    const { ev } = scoreFixed([['3C', '4C'], ['5H', '6S']], {}, [2, 0]);
    expect(ev.parts[0].mokit).toBe(2);
    expect(ev.points).toEqual([3, 2]);
  });
  it('padat tasan: kumpikin tasapelaaja saa 1 pisteen', () => {
    const { ev } = scoreFixed([['3S', '4C'], ['5S', '6C', '7C']]);
    expect(ev.parts[0]).toMatchObject({ cards: 1, spades: 1 });
    expect(ev.parts[1]).toMatchObject({ cards: 0, spades: 1 });
    expect(ev.points).toEqual([2, 1]);
  });
  it('kortit tasan: korttipistettä ei anneta kenellekään', () => {
    const { ev } = scoreFixed([['3S', '4C'], ['5D', '6C', '7C', '8C']]);
    expect(ev.parts[0].cards).toBe(0);
    expect(ev.parts[1].cards).toBe(0);
    // Padat eivät ole tasan: seat 0 saa patopisteet (2), seat 1 ei mitään.
    expect(ev.points).toEqual([2, 0]);
  });
});

describe('laistokasino: kierroksen loppu, singleRound', () => {
  it('peli päättyy pakan lopussa, vaikka pisteet ovat pieniä', () => {
    const r = endByTrail({}, [0, 0], [['AH'], []]);
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.losers).toEqual([0]);
    expect(r.state.result?.winners).toEqual([1]);
  });
  it('eniten pisteitä saanut häviää ja muut voittavat', () => {
    const r = endByTrail({}, [0, 0], [[], ['AH', '2S', 'TD']]);
    expect(r.state.result?.losers).toEqual([1]);
  });
  it('kaikilla sama pistemäärä: tasapeli, kenenkään ei häviä', () => {
    const r = endByTrail({}, [0, 0], [[], []]);
    expect(r.state.result?.losers).toEqual([]);
    expect(r.state.result?.winners).toEqual([0, 1]);
  });
  it('kärkitasapeli: kaikki kärkipelaajat häviävät', () => {
    const r = endByTrail({}, [0, 0, 0], [['AH'], ['AD'], []], 3);
    expect(r.state.result?.losers).toEqual([0, 1]);
    expect(r.state.result?.winners).toEqual([2]);
  });
  it('pöydän jäännös menee viimeiselle ottajalle, eikä lisäpistettä tule', () => {
    const s = setup({}, 2, [['9C'], []], ['KH', '5D'], { deck: [], lastCapturer: 1 });
    const r = laistokasino.apply(s, 0, trail('9C'));
    const sweep = r.events.find((e) => e.type === 'sweepRest') as unknown as { player: number; cards: Card[] };
    expect(sweep.player).toBe(1);
    expect([...sweep.cards].sort()).toEqual(['5D', '9C', 'KH']);
    const sc = r.events.find((e) => e.type === 'roundScore') as unknown as { parts: { bonus: number }[] };
    expect(sc.parts.map((p) => p.bonus)).toEqual([0, 0]);
  });
  it('jos kukaan ei ottanut, pöydän kortit jäävät ottamatta eivätkä anna pisteitä', () => {
    const s = setup({}, 2, [['9C'], []], ['KH'], { deck: [], lastCapturer: null });
    const r = laistokasino.apply(s, 0, trail('9C'));
    expect(r.state.dead).toEqual(['KH', '9C']);
    expect(r.state.scores).toEqual([0, 0]);
  });
});

describe('laistokasino: kierroksen loppu, pisteisiin asti', () => {
  it('kierrosta ei lopeteta, kun kukaan ei ole saavuttanut rajaa', () => {
    const r = endByTrail({ endCondition: 'toScore' }, [13, 0], [['AH'], []]);
    expect(r.state.phase).toBe('playing');
    expect(r.state.roundNo).toBe(2);
    expect(r.state.scores).toEqual([15, 0]);
    expect(r.state.dealer).toBe(0);
    expect(r.state.hands.every((h) => h.length === 4)).toBe(true);
  });
  it('raja saavutettu (16): kärkipelaaja häviää', () => {
    const r = endByTrail({ endCondition: 'toScore' }, [14, 0], [['AH'], []]);
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.losers).toEqual([0]);
    expect(r.state.result?.winners).toEqual([1]);
  });
  it('loseAtScore 10 pysäyttää aiemmin', () => {
    const r = endByTrail({ endCondition: 'toScore', loseAtScore: 10 }, [8, 0], [['AH'], []]);
    expect(r.state.result?.losers).toEqual([0]);
  });
  it('kärkitasapelissä yli rajan pelataan uusi kierros', () => {
    const r = endByTrail({ endCondition: 'toScore' }, [15, 15], [['AH'], ['AD']]);
    expect(r.state.phase).toBe('playing');
    expect(r.state.scores).toEqual([16, 16]);
    expect(r.state.roundNo).toBe(2);
  });
  it('removeEightCards toistuu jokaisen uuden kierroksen alussa', () => {
    const r = endByTrail({ endCondition: 'toScore', removeEightCards: true }, [5, 0], [['AH'], []]);
    expect(r.state.phase).toBe('playing');
    expect(r.state.removed).toHaveLength(8);
    expect([...laistokasino.allCards(r.state)].sort()).toEqual([...standardDeck()].sort());
  });
});

describe('laistokasino: näkymä', () => {
  it('muiden käsikortit ja pakka eivät näy, katsojalla ei omia kortteja', () => {
    const s = laistokasino.init(def(), 3, 5);
    const v0 = laistokasino.view(s, 0);
    expect(v0.players[0].hand).toHaveLength(4);
    expect(v0.players[1].hand).toBeUndefined();
    expect(v0.players[2].hand).toBeUndefined();
    expect(v0.players[1].handCount).toBe(4);
    const deckPile = v0.piles.find((p) => p.id === 'deck')!;
    expect(deckPile.cards).toEqual([]);
    expect(deckPile.count).toBe(s.deck.length);
    const json = JSON.stringify(v0);
    for (const c of s.deck) expect(json).not.toContain(`"${c}"`);
    for (const c of [...s.hands[1], ...s.hands[2]]) expect(json).not.toContain(`"${c}"`);
    const jsonSpec = JSON.stringify(laistokasino.view(s, 'spectator'));
    expect(laistokasino.view(s, 'spectator').players.every((p) => p.hand === undefined)).toBe(true);
    for (const c of s.hands[0]) expect(jsonSpec).not.toContain(`"${c}"`);
  });
  it('tapahtumissa jaetut kädet ovat visibleTo-rajattuja', () => {
    const s = setup({}, 2, [['9C'], ['8C']], ['KH'], { deck: ['2C', '3C', '4C', '5C', '6C', '7C', '8D', '9D'] });
    const r = laistokasino.apply(laistokasino.apply(s, 0, trail('9C')).state, 1, trail('8C'));
    const deals = r.events.filter((e) => e.type === 'dealHand');
    expect(deals.map((e) => e.visibleTo)).toEqual([[0], [1]]);
  });
  it('moveLabel on suomea', () => {
    expect(laistokasino.moveLabel(trail('7C'))).toContain('Pöytää');
    expect(laistokasino.moveLabel(cap('7C', ['7H']))).toContain('ottaa');
  });
});

describe('laistokasino: satunnaispelit', () => {
  it.each([[2], [3], [4]])('oletuskonfiguraatio, %i pelaajaa', (n) => {
    runStandardPlayouts(laistokasino, def(), [n], 6);
  });
  it('removeEightCards (3 pelaajaa jakaa osittaisen erän)', () => {
    runStandardPlayouts(laistokasino, def({ removeEightCards: true }), [2, 3, 4], 5);
  });
  it('toScore', () => runStandardPlayouts(laistokasino, def({ endCondition: 'toScore' }), [2, 3, 4], 3));
  it('toScore + removeEightCards + loseAtScore 10', () =>
    runStandardPlayouts(
      laistokasino,
      def({ endCondition: 'toScore', removeEightCards: true, loseAtScore: 10 }),
      [2, 3, 4],
      3,
    ));
});

describe('laistokasino: mökkimuunnelmat (kasinosta)', () => {
  const sweep = (over: Partial<LaistokasinoConfig>, extra: Partial<LaistokasinoState> = {}) =>
    laistokasino.apply(setup(over, 2, [['7C', '9C'], ['3C', '4C']], ['7H'], { deck: ['2C'], ...extra }), 0, cap('7C', ['7H']));

  it('oletukset: normal, ei viimeisessä jaossa, ei paria', () => {
    const c = defaultConfig<LaistokasinoConfig>(laistokasino.configSchema);
    expect([c.mokkiMode, c.mokkiInLastDeal, c.partnership]).toEqual(['normal', false, false]);
    expect(Object.keys(laistokasino.configSchema.properties)).not.toContain('noMokkiAfter10');
  });
  it('mokkiMode none: tyhjennys ei anna mökkiä eikä mökki-tapahtumaa', () => {
    const r = sweep({ mokkiMode: 'none' });
    expect(r.state.mokit).toEqual([0, 0]);
    expect(r.events.some((e) => e.type === 'mokki')).toBe(false);
  });
  it('mokkiMode onlyOne: toinen tyhjennys samalla kierroksella ei lisää mökkiä', () => {
    expect(sweep({ mokkiMode: 'onlyOne' }).state.mokit).toEqual([1, 0]);
    expect(sweep({ mokkiMode: 'onlyOne' }, { mokit: [1, 0] }).state.mokit).toEqual([1, 0]);
    expect(sweep({}, { mokit: [1, 0] }).state.mokit).toEqual([2, 0]);
  });
  it('mokkiInLastDeal: viimeisessä jaossa tyhjennys antaa mökin vain asetuksella', () => {
    expect(sweep({}, { deck: [] }).state.mokit).toEqual([0, 0]);
    const r = sweep({ mokkiInLastDeal: true }, { deck: [] });
    expect(r.state.mokit).toEqual([1, 0]);
    expect(r.events.some((e) => e.type === 'mokki')).toBe(true);
  });
  it('mokkiInLastDeal: mökki lasketaan kierrospisteisiin (+1 p)', () => {
    const { ev } = scoreFixed([[], []], { mokkiInLastDeal: true });
    expect(ev.parts[0].mokit).toBe(1);
  });
  it('vanha noMokkiAfter10-avain (tallennettu config) pudotetaan eikä estä latausta', () => {
    const legacy = { ...def({ mokkiInLastDeal: true }), noMokkiAfter10: true } as unknown as LaistokasinoConfig;
    const s = laistokasino.init(legacy, 2, 1);
    expect(s.config).not.toHaveProperty('noMokkiAfter10');
    expect(s.config.mokkiInLastDeal).toBe(true);
    expect(laistokasino.allCards(s).length).toBe(52);
  });
});

describe('laistokasino: pareittain', () => {
  const four = (over: Partial<LaistokasinoConfig>, hands: string[][], table: string[], extra: Partial<LaistokasinoState> = {}) =>
    setup({ partnership: true, ...over }, 4, hands, table, extra);

  it('vain 4 pelaajaa', () => {
    expect(() => laistokasino.init(def({ partnership: true }), 2, 1)).toThrow(ConfigError);
    expect(() => laistokasino.init(def({ partnership: true }), 3, 1)).toThrow(ConfigError);
    const s = laistokasino.init(def({ partnership: true }), 4, 1);
    expect(s.scores).toEqual([0, 0]);
    expect(s.captured).toHaveLength(2);
    expect(s.mokit).toHaveLength(2);
  });
  it('otetut kortit ja mökit kertyvät parille (paikka 2 -> pari 0)', () => {
    const s = four({}, [['3C'], ['4C'], ['7C', '9C'], ['5C']], ['7H'], { deck: ['2C'], current: 2 });
    const r = laistokasino.apply(s, 2, cap('7C', ['7H']));
    expect(r.state.captured[0]).toEqual(['7C', '7H']);
    expect(r.state.captured[1]).toEqual([]);
    expect(r.state.mokit).toEqual([1, 0]);
  });
  it('mökki kumoutuu, kun vastustajaparilla on mökki', () => {
    const s = four({}, [['3C'], ['4C'], ['7C', '9C'], ['5C']], ['7H'], { deck: ['2C'], current: 2, mokit: [0, 1] });
    expect(laistokasino.apply(s, 2, cap('7C', ['7H'])).state.mokit).toEqual([0, 0]);
  });
  it('mokkiMode onlyOne toimii pareittain', () => {
    const base = [['3C'], ['4C'], ['7C', '9C'], ['5C']];
    const a = four({ mokkiMode: 'onlyOne' }, base, ['7H'], { deck: ['2C'], current: 2, mokit: [1, 0] });
    expect(laistokasino.apply(a, 2, cap('7C', ['7H'])).state.mokit).toEqual([1, 0]);
  });
  it('singleRound: eniten pisteitä saanut pari häviää, tulos paikoittain', () => {
    const s = four({}, [[], [], [], ['9C']], ['KH'], { deck: [], current: 3, captured: [[], ['AH', 'TD']] });
    const r = laistokasino.apply(s, 3, trail('9C'));
    expect(r.state.phase).toBe('finished');
    const res = r.state.result!;
    const sc = res.scores!;
    expect(res.losers).toEqual([1, 3]);
    expect(res.winners).toEqual([0, 2]);
    expect(sc).toHaveLength(4);
    expect(sc[1]).toBe(sc[3]);
    expect(sc[0]).toBe(sc[2]);
    expect(sc[1]).toBeGreaterThan(sc[0]);
    expect(res.summary).toContain('joukkue 2+4');
    const end = r.events.find((e) => e.type === 'gameEnd') as unknown as { losers: number[]; winners: number[] };
    expect(end.losers).toEqual([1, 3]);
    expect(end.winners).toEqual([0, 2]);
  });
  it('singleRound: parien pisteet tasan -> tasapeli, ei häviäjiä', () => {
    const s = four({}, [[], [], [], ['9C']], ['KH'], { deck: [], current: 3, captured: [[], []] });
    const r = laistokasino.apply(s, 3, trail('9C'));
    expect(r.state.result?.losers).toEqual([]);
    expect(r.state.result?.winners).toEqual([0, 1, 2, 3]);
  });
  it('korttitasapeli pareittain: korttipistettä ei anneta, patatasapeli 1 p kummallekin parille', () => {
    const s = four({}, [[], [], [], ['9C']], ['KH'], {
      deck: [],
      current: 3,
      captured: [['2H', '3H', '4S'], ['5H', '6H', '7S']],
    });
    const r = laistokasino.apply(s, 3, trail('9C'));
    const ev = r.events.find((e) => e.type === 'roundScore') as unknown as { parts: Record<string, number>[] };
    expect(ev.parts.map((p) => p.cards)).toEqual([0, 0]);
    expect(ev.parts.map((p) => p.spades)).toEqual([1, 1]);
  });
  it('toScore: kärkipari häviää rajalla, muuten peli jatkuu', () => {
    const mk = (scores: number[]) =>
      laistokasino.apply(
        four({ endCondition: 'toScore', loseAtScore: 10 }, [[], [], [], ['9C']], ['KH'], {
          deck: [],
          current: 3,
          scores,
          captured: [[], []],
        }),
        3,
        trail('9C'),
      );
    const over = mk([3, 10]);
    expect(over.state.result?.losers).toEqual([1, 3]);
    expect(over.state.result?.winners).toEqual([0, 2]);
    expect(over.state.result?.summary).toContain('Joukkue 2+4');
    const cont = mk([3, 9]);
    expect(cont.state.phase).toBe('playing');
    expect(cont.state.roundNo).toBe(2);
    expect(cont.state.scores).toEqual([3, 9]);
    expect(cont.state.captured).toHaveLength(2);
    expect(mk([10, 10]).state.phase).toBe('playing'); // kärkitasapeli: uusi kierros
  });
  it('näkymä: parin molemmilla paikoilla sama pistemäärä, unitScores ja pinot yksiköittäin', () => {
    const s = four({}, [['3C'], ['4C'], ['5C'], ['6C']], ['KH'], { scores: [4, 7], captured: [['AH'], ['AD', 'TD']] });
    const v = laistokasino.view(s, 0);
    expect(v.players.map((p) => p.score)).toEqual([4, 7, 4, 7]);
    expect(v.unitScores).toEqual([4, 7]);
    expect(v.piles.filter((p) => p.id.startsWith('taken-'))).toHaveLength(2);
    // kääntöpakka: koko näkyy, kortit ja johdetut tiedot eivät
    expect(v.piles.find((p) => p.id === 'taken-0')).toMatchObject({ cards: [], count: 1 });
    expect(v.piles.find((p) => p.id === 'taken-1')).toMatchObject({ cards: [], count: 2 });
    expect(v.players[2].info).toEqual({ 'Mökit': 0 });
  });
  it('allCards säilyttää kortit ja ottopakko pätee pareittain', () => {
    const s = laistokasino.init(def({ partnership: true }), 4, 3);
    expect(laistokasino.allCards(s).length).toBe(52);
    const t = four({}, [['7C', '9C'], [], [], []], ['7H'], {});
    expect(laistokasino.legalMoves(t, 0)).toContainEqual(cap('7C', ['7H']));
    expect(laistokasino.legalMoves(t, 0)).toContainEqual(trail('9C'));
  });
  it('pareittain: otollista korttia ei saa pöydätä', () => {
    const t = four({}, [['7C', '9C'], [], [], []], ['7H'], {});
    expect(laistokasino.legalMoves(t, 0)).not.toContainEqual(trail('7C'));
  });
});

describe('laistokasino: muunnelmien satunnaispelit ja invariantit', () => {
  it('mokkiMode none / onlyOne', () => {
    runStandardPlayouts(laistokasino, def({ mokkiMode: 'none' }), [2, 3, 4], 3);
    runStandardPlayouts(laistokasino, def({ mokkiMode: 'onlyOne', mokkiInLastDeal: true }), [2, 3, 4], 3);
  });
  it('toScore + mokkiInLastDeal', () =>
    runStandardPlayouts(
      laistokasino,
      def({ endCondition: 'toScore', loseAtScore: 10, mokkiInLastDeal: true }),
      [2, 3, 4],
      3,
    ));
  it('partnership singleRound ja toScore', () => {
    runStandardPlayouts(laistokasino, def({ partnership: true }), [4], 6);
    runStandardPlayouts(laistokasino, def({ partnership: true, endCondition: 'toScore', loseAtScore: 10 }), [4], 4);
  });
  it('partnership + kaikki muunnelmat + removeEightCards', () =>
    runStandardPlayouts(
      laistokasino,
      def({
        partnership: true,
        endCondition: 'toScore',
        loseAtScore: 12,
        removeEightCards: true,
        mokkiMode: 'onlyOne',
        mokkiInLastDeal: true,
      }),
      [4],
      4,
    ));
  it('partnership: häviäjät ovat aina parin molemmat paikat tai ei kumpaakaan', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = laistokasino.init(def({ partnership: true }), 4, seed);
      while (s.phase === 'playing') {
        const p = laistokasino.activePlayers(s)[0];
        const moves = laistokasino.legalMoves(s, p);
        s = laistokasino.apply(s, p, moves[(seed * 7 + s.deck.length) % moves.length]).state;
      }
      expect([[], [0, 2], [1, 3]]).toContainEqual(s.result!.losers);
    }
  });
});

describe('laistokasino: summaotto (regressio 15.10.)', () => {
  it('pöydän A=1, 2♠=2 ja 10♦=10 maksimaalisessa summaotossa', () => {
    const ace = setup({}, 2, [['3C'], ['4C']], ['3H', 'AH', '2D']);
    expect(laistokasino.legalMoves(ace, 0)).toContainEqual(cap('3C', ['AH', '2D', '3H']));

    const specials = setup({}, 2, [['9C', 'TH'], ['4C']], ['2S', '7D', 'TD']);
    const moves = laistokasino.legalMoves(specials, 0);
    expect(moves).toContainEqual(cap('9C', ['2S', '7D']));
    expect(moves).toContainEqual(cap('TH', ['TD']));
  });
  it('käsi 10 + pöytä 6 ja 4 tarjoaa summaoton 6+4 mutta ei pöytäystä', () => {
    const s = setup({}, 2, [['TS', '3C'], ['2H']], ['6S', '4H']);
    const moves = laistokasino.legalMoves(s, 0);
    expect(moves).toContainEqual({ type: 'capture', cards: ['TS'], take: ['4H', '6S'] });
    expect(moves).not.toContainEqual({ type: 'trail', cards: ['TS'] });
  });
  it('usean samanarvoisen kortin vaihtoehdoista näytetään vain eri padat tai arvot ottavat', () => {
    const table = ['AC', 'AD', 'AH', 'AS', '2C', '2D', '2H', '3C', '3D', '3H', '3S', '4C', '4D', '4H', '4S', '6S'];
    const s = setup({}, 2, [['TH', '9C'], ['8C']], table);
    const opts = laistokasino
      .legalMoves(s, 0)
      .filter((m) => m.type === 'capture' && m.cards[0] === 'TH')
      .map((m) => m.take);
    expect(opts.some((take) => take?.includes('4S') && take.includes('6S'))).toBe(true);
    // Vaihtokelpoiset (samat padat + samat arvot muissa) kootaan yhdeksi; eri arvojoukot ovat eri otto (22.10.).
    const keys = opts.map(
      (take) =>
        take?.filter((c) => c.endsWith('S')).sort().join(',') +
        '|' +
        take?.filter((c) => !c.endsWith('S')).map((c) => c[0]).sort().join(''),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });
});
