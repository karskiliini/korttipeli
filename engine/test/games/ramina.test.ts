import { describe, it, expect } from 'vitest';
import { ramina } from '../../src/games/ramina.ts';
import type { RaminaConfig, RaminaMove, RaminaState } from '../../src/games/ramina.ts';
import { defaultConfig, resolveConfig, summarizeConfig } from '../../src/core/config.ts';
import { checkInvariants, runStandardPlayouts } from '../../src/core/testing.ts';
import { ConfigError, IllegalMoveError } from '../../src/core/types.ts';
import { standardDeck } from '../../src/core/cards.ts';

const cfg = (over: Partial<RaminaConfig> = {}): RaminaConfig => resolveConfig<RaminaConfig>(ramina.configSchema, over);

const act = (s: RaminaState, p: number, m: RaminaMove): RaminaState => ramina.apply(s, p, m).state;

/** Alustaa jaon ja korvaa kentät. Jakaja 0, etukäsi 1. */
function make(n: number, over: Partial<RaminaState> = {}, config: Partial<RaminaConfig> = {}): RaminaState {
  return { ...ramina.init(cfg(config), n, 7), ...over };
}

/** Tikkivaiheen tila: kaikki pelaavat, kädet annettu. */
function tricks(hands: string[][], trumpCard: string, over: Partial<RaminaState> = {}, config: Partial<RaminaConfig> = {}): RaminaState {
  const n = hands.length;
  return make(
    n,
    {
      stage: 'tricks',
      hands,
      trumpCard,
      trumpInStock: false,
      stock: [],
      decisions: hands.map(() => 'play' as const),
      tricksWon: hands.map(() => 0),
      trick: [],
      turn: 1 % n,
      ...over,
    },
    config,
  );
}

const play = (c: string): RaminaMove => ({ type: 'card', cards: [c] });
const cardsOf = (s: RaminaState, p: number): string[] =>
  ramina.legalMoves(s, p).map((m) => (m as { cards: string[] }).cards[0]);

describe('asetukset ja alustus', () => {
  it('pelaajamäärä 2–8', () => {
    expect(() => ramina.init(cfg(), 1, 1)).toThrow(ConfigError);
    expect(() => ramina.init(cfg(), 9, 1)).toThrow(ConfigError);
    for (let n = 2; n <= 8; n++) expect(() => ramina.init(cfg(), n, 1)).not.toThrow();
  });

  it('jako 5 kortin käsiä, 8 pelaajalla 4; päällimmäinen kortti on valttina pakan alla', () => {
    for (let n = 2; n <= 8; n++) {
      const s = ramina.init(cfg(), n, 3);
      for (const h of s.hands) expect(h).toHaveLength(n === 8 ? 4 : 5);
      expect(s.stock[s.stock.length - 1]).toBe(s.trumpCard);
      expect(s.trumpInStock).toBe(true);
      expect(s.stock).toHaveLength(52 - n * (n === 8 ? 4 : 5));
      expect(s.chips.every((c) => c === 20)).toBe(true);
    }
  });

  it('skeema: oletukset, presetit ja yhteenveto', () => {
    const d = defaultConfig<RaminaConfig>(ramina.configSchema);
    expect(d).toMatchObject({ maxExchange: 4, noRestAt9: true, maxConsecutiveRests: 2, mustOvertake: false, startChips: 20 });
    expect(ramina.presets.length).toBeGreaterThanOrEqual(1);
    for (const p of ramina.presets) expect(() => resolveConfig(ramina.configSchema, p.config)).not.toThrow();
    expect(summarizeConfig(ramina.configSchema, d).length).toBe(Object.keys(ramina.configSchema.properties).length);
    expect(() => resolveConfig(ramina.configSchema, { maxExchange: 3 })).toThrow(ConfigError);
  });

  it('alkumerkit konfiguroitavissa; chipsMode none ei kirjaa merkkejä', () => {
    expect(ramina.init(cfg({ startChips: 7 }), 3, 1).chips).toEqual([7, 7, 7]);
    const s = make(3, {}, { chipsMode: 'none' });
    expect(s.chips).toEqual([0, 0, 0]);
    const t = act(s, 1, { type: 'play' });
    expect(t.pot).toBe(0);
  });
});

describe('osallistuminen', () => {
  it('päätös alkaa etukädestä (jakajan vasemmalta) ja etenee järjestyksessä', () => {
    const s = make(4);
    expect(ramina.activePlayers(s)).toEqual([1]);
    expect(() => act(s, 0, { type: 'play' })).toThrow(IllegalMoveError);
    const s2 = act(s, 1, { type: 'rest' });
    expect(ramina.activePlayers(s2)).toEqual([2]);
    const s3 = act(act(s2, 2, { type: 'play' }), 3, { type: 'play' });
    expect(ramina.activePlayers(s3)).toEqual([0]);
  });

  it('pelaava maksaa 1 merkin pottiin, huilaaja ei', () => {
    let s = make(3);
    s = act(s, 1, { type: 'play' });
    expect(s.chips[1]).toBe(19);
    expect(s.pot).toBe(1);
    s = act(s, 2, { type: 'rest' });
    expect(s.chips[2]).toBe(20);
    expect(s.pot).toBe(1);
  });

  it('huilaaja menettää kätensä, pelaajia on kaksi tai enemmän -> vaihtovaihe', () => {
    let s = make(3);
    s = act(act(act(s, 1, { type: 'play' }), 2, { type: 'rest' }), 0, { type: 'play' });
    expect(s.stage).toBe('exchange');
    expect(s.hands[2]).toEqual([]);
    expect(s.turn).toBe(1);
  });

  it('9 pisteessä ei saa huilata (noRestAt9), muuten saa', () => {
    const s = make(3, { scores: [0, 9, 0] });
    expect(ramina.legalMoves(s, 1)).toEqual([{ type: 'play' }]);
    expect(() => act(s, 1, { type: 'rest' })).toThrow(IllegalMoveError);
    const s2 = make(3, { scores: [0, 9, 0] }, { noRestAt9: false });
    expect(ramina.legalMoves(s2, 1)).toEqual([{ type: 'play' }, { type: 'rest' }]);
    const s3 = make(3, { scores: [0, 8, 0] });
    expect(ramina.legalMoves(s3, 1)).toHaveLength(2);
  });

  it('ei yli maxConsecutiveRests peräkkäistä huilausta; pelaaminen nollaa laskurin', () => {
    const s = make(3, { restStreak: [0, 2, 1] });
    expect(ramina.legalMoves(s, 1)).toEqual([{ type: 'play' }]);
    const s1 = act(s, 1, { type: 'play' });
    expect(s1.restStreak[1]).toBe(0);
    expect(ramina.legalMoves(s1, 2)).toHaveLength(2);
    const s2 = make(3, { restStreak: [0, 3, 0] }, { maxConsecutiveRests: 4 });
    expect(ramina.legalMoves(s2, 1)).toHaveLength(2);
    const s3 = act(s2, 1, { type: 'rest' });
    expect(s3.restStreak[1]).toBe(4);
  });

  it('jos kaikki huilaavat, jako mitätöidään ja jakaja vaihtuu', () => {
    let s = make(3, { restStreak: [0, 0, 0] });
    s = act(act(act(s, 1, { type: 'rest' }), 2, { type: 'rest' }), 0, { type: 'rest' });
    expect(s.dealer).toBe(1);
    expect(s.deal).toBe(2);
    expect(s.stage).toBe('participation');
    expect(s.turn).toBe(2);
    expect(s.pot).toBe(0);
    checkInvariants(ramina, s);
  });

  it('jos vain yksi pelaa, hän saa 1 pisteen ilman tikkejä ja jako vaihtuu', () => {
    let s = make(3);
    s = act(act(act(s, 1, { type: 'rest' }), 2, { type: 'play' }), 0, { type: 'rest' });
    expect(s.scores).toEqual([0, 0, 1]);
    expect(s.chips[2]).toBe(19);
    expect(s.deal).toBe(2);
    expect(s.dealer).toBe(1);
    checkInvariants(ramina, s);
  });

  it('yksinpelaaja voi voittaa 10. pisteellä ja saa potin', () => {
    let s = make(3, { scores: [0, 0, 9] });
    s = act(act(act(s, 1, { type: 'rest' }), 2, { type: 'play' }), 0, { type: 'rest' });
    expect(s.phase).toBe('finished');
    expect(s.result?.winners).toEqual([2]);
    expect(s.chips[2]).toBe(20);
  });
});

describe('vaihto', () => {
  // Kolme pelaajaa, kaikki pelaavat, jakaja 0 -> vaihtojärjestys 1, 2, 0.
  const exch = (config: Partial<RaminaConfig> = {}, over: Partial<RaminaState> = {}): RaminaState => {
    let s = make(3, over, config);
    for (const p of [1, 2, 0]) s = act(s, p, { type: 'play' });
    return s;
  };

  it('vaihto 0..maxExchange korttia; osajoukot kanonisessa järjestyksessä', () => {
    const s = exch({ dealerKeepsTrumpCard: false });
    const moves = ramina.legalMoves(s, 1) as { type: string; cards: string[] }[];
    expect(moves).toHaveLength(1 + 5 + 10 + 10 + 5); // enintään 4 viidestä
    expect(moves[0].cards).toEqual([]);
    for (const m of moves) expect(m.cards).toEqual([...m.cards].sort((a, b) => 'A23456789TJQK'.indexOf(a[0]) - 'A23456789TJQK'.indexOf(b[0]) || 'CDHS'.indexOf(a[1]) - 'CDHS'.indexOf(b[1])));
    expect(moves.some((m) => m.cards.length === 5)).toBe(false);
  });

  it('maxExchange 5 sallii kaikkien viiden vaihdon', () => {
    const s = exch({ maxExchange: 5, dealerKeepsTrumpCard: false });
    const moves = ramina.legalMoves(s, 1) as { cards: string[] }[];
    expect(moves).toHaveLength(32);
    expect(moves.some((m) => m.cards.length === 5)).toBe(true);
  });

  it('vaihto nostaa saman verran kortteja ja hylkää vaihdetut; muut eivät näe uusia kortteja', () => {
    const s = exch({ dealerKeepsTrumpCard: false });
    const out = s.hands[1].slice(0, 2);
    const res = ramina.apply(s, 1, { type: 'exchange', cards: [...out].sort() as string[] } as RaminaMove);
    // kanoninen järjestys voi poiketa; käytä lailliseksi tunnistettua siirtoa
    expect(res.state.hands[1]).toHaveLength(5);
    expect(res.state.discards.length).toBe(s.discards.length + 2);
    const draw = res.events.find((e) => e.type === 'draw');
    expect(draw?.visibleTo).toEqual([1]);
    const dc = res.events.find((e) => e.type === 'drawCount')!;
    expect(dc).toEqual({ type: 'drawCount', player: 1, count: 2 });
    expect(JSON.stringify(dc)).not.toContain('cards');
    expect(res.state.turn).toBe(2);
    expect(res.state.stock).toHaveLength(s.stock.length - 2);
    checkInvariants(ramina, res.state);
  });

  it('laiton vaihto: vieras kortti, liian monta korttia, väärä järjestys, väärä vuoro', () => {
    const s = exch({ dealerKeepsTrumpCard: false });
    const foreign = standardDeck().find((c) => !s.hands[1].includes(c))!;
    expect(() => act(s, 1, { type: 'exchange', cards: [foreign] })).toThrow(IllegalMoveError);
    expect(() => act(s, 1, { type: 'exchange', cards: [...s.hands[1]] })).toThrow(IllegalMoveError);
    expect(() => act(s, 2, { type: 'exchange', cards: [] })).toThrow(IllegalMoveError);
    expect(() => act(s, 1, { type: 'play' })).toThrow(IllegalMoveError);
    const two = ramina.legalMoves(s, 1).find((m) => (m as { cards: string[] }).cards.length === 2) as { cards: string[] };
    expect(() => act(s, 1, { type: 'exchange', cards: [...two.cards].reverse() })).toThrow(IllegalMoveError);
  });

  it('pakan koko rajaa vaihdon', () => {
    const s0 = exch({ dealerKeepsTrumpCard: false });
    const s = { ...s0, stock: s0.stock.slice(0, 2), trumpInStock: false };
    const moves = ramina.legalMoves(s, 1) as { cards: string[] }[];
    expect(Math.max(...moves.map((m) => m.cards.length))).toBe(2);
    const empty = { ...s0, stock: [], trumpInStock: false };
    expect(ramina.legalMoves(empty, 1)).toEqual([{ type: 'exchange', cards: [] }]);
  });

  it('ilman jakajan etua valttikortti nostetaan pakan viimeisenä', () => {
    const s0 = exch({ dealerKeepsTrumpCard: false });
    const s = { ...s0, stock: ['2C', s0.trumpCard] };
    const hand = s.hands[1];
    const take = (ramina.legalMoves(s, 1) as { cards: string[] }[]).find((m) => m.cards.length === 2)!;
    const r = act(s, 1, take as RaminaMove);
    expect(r.hands[1]).toContain(s0.trumpCard);
    expect(r.trumpInStock).toBe(false);
    expect(hand).toHaveLength(5);
  });

  it('dealerKeepsTrumpCard: pelaava jakaja ottaa valtin käteensä ja hylkää vähintään yhden', () => {
    const s = exch({ dealerKeepsTrumpCard: true });
    expect(ramina.legalMoves(s, 1).length).toBe(1 + 5 + 10 + 10 + 5); // muille tavallinen
    const s2 = act(act(s, 1, { type: 'exchange', cards: [] }), 2, { type: 'exchange', cards: [] });
    expect(s2.turn).toBe(0);
    const moves = ramina.legalMoves(s2, 0) as { cards: string[] }[];
    expect(moves.every((m) => m.cards.length >= 1 && m.cards.length <= 4)).toBe(true);
    expect(moves).toHaveLength(6 + 15 + 20 + 15);
    const keepIt = moves.find((m) => m.cards.length === 1 && !m.cards.includes(s2.trumpCard))!;
    const r = ramina.apply(s2, 0, keepIt as RaminaMove);
    expect(r.state.hands[0]).toHaveLength(5);
    expect(r.state.hands[0]).toContain(s2.trumpCard);
    expect(r.state.stock).toHaveLength(s2.stock.length - 1);
    expect(r.events.some((e) => e.type === 'takeTrump')).toBe(true);
    expect(r.state.stage).toBe('tricks');
    expect(() => act(s2, 0, { type: 'exchange', cards: [] })).toThrow(IllegalMoveError);
    checkInvariants(ramina, r.state);
  });

  it('jakaja ei saa valttia jos se on jo nostettu', () => {
    const s0 = exch({ dealerKeepsTrumpCard: true });
    const s = { ...s0, stage: 'exchange' as const, turn: 0, trumpInStock: false, stock: s0.stock.slice(0, -1) };
    const moves = ramina.legalMoves(s, 0) as { cards: string[] }[];
    expect(moves).toHaveLength(1 + 5 + 10 + 10 + 5);
    expect(moves.some((m) => m.cards.length === 0)).toBe(true);
  });

  it('vaihdon jälkeen alkaa tikkivaihe etukädestä', () => {
    let s = exch({ dealerKeepsTrumpCard: false });
    s = act(act(act(s, 1, { type: 'exchange', cards: [] }), 2, { type: 'exchange', cards: [] }), 0, { type: 'exchange', cards: [] });
    expect(s.stage).toBe('tricks');
    expect(s.turn).toBe(1);
  });
});

describe('tikit', () => {
  const H = [
    ['AH', '2C', 'KS'], // 0
    ['7H', '9C', 'QS'], // 1 (etukäsi)
    ['3H', '4D', '5D'], // 2
  ];

  it('maantunnustus: lähtömaata on seurattava', () => {
    let s = tricks(H.map((h) => [...h]), '8D');
    s = act(s, 1, play('7H'));
    expect(cardsOf(s, 2)).toEqual(['3H']);
    expect(() => act(s, 2, play('4D'))).toThrow(IllegalMoveError);
  });

  it('valttipakko: jos ei voi seurata, on pelattava valtti', () => {
    let s = tricks([['2C', '9S', 'KD'], ['7H', '9C', 'QS'], ['3D', '4D', '5C']], '8D');
    s = act(s, 1, play('7H'));
    expect(ramina.activePlayers(s)).toEqual([2]);
    expect(cardsOf(s, 2)).toEqual(['3D', '4D']);
    expect(() => act(s, 2, play('5C'))).toThrow(IllegalMoveError);
  });

  it('ilman seurattavaa maata ja valttia saa pelata minkä tahansa', () => {
    let s = tricks([['2C', '9S', 'KD'], ['7H', '9C', 'QS'], ['3C', '4C', '5C']], '8D');
    s = act(s, 1, play('7H'));
    expect(cardsOf(s, 2)).toEqual(['3C', '4C', '5C']);
  });

  it('ilman ylimenopakkoa saa pelata matalamman samaa maata', () => {
    let s = tricks([['2H', '9S', 'KD'], ['7H', '9C', 'QS'], ['AH', '4C', '5C']], '8D');
    s = act(s, 1, play('7H'));
    s = act(s, 2, play('AH'));
    expect(cardsOf(s, 0)).toEqual(['2H']);
  });

  it('mustOvertake: on ylitettävä jos voi', () => {
    let s = tricks([['2H', '9H', 'KD'], ['7H', '9C', 'QS'], ['8H', '4C', '5C']], '5S', {}, { mustOvertake: true });
    s = act(s, 1, play('7H'));
    s = act(s, 2, play('8H'));
    expect(cardsOf(s, 0)).toEqual(['9H']);
    expect(() => act(s, 0, play('2H'))).toThrow(IllegalMoveError);
    // ei voi ylittää -> mikä tahansa seuraava kortti samaa maata
    let t = tricks([['2H', '3H', 'KD'], ['7H', '9C', 'QS'], ['AH', '4C', '5C']], '5S', {}, { mustOvertake: true });
    t = act(act(t, 1, play('7H')), 2, play('AH'));
    expect(cardsOf(t, 0)).toEqual(['2H', '3H']);
  });

  it('mustOvertake koskee myös valttausta: ylivaltti pakollinen jos mahdollista', () => {
    let s = tricks([['2D', '9D', 'KC'], ['7H', '9C', 'QS'], ['3D', '4D', '5C']], '8C', {}, { mustOvertake: true });
    // vaihdetaan: valtti on risti
    s = tricks([['2C', '9C', 'KD'], ['7H', 'JC', 'QS'], ['3C', '4C', '5D']], 'AC', {}, { mustOvertake: true });
    s = act(s, 1, play('7H'));
    // paikka 2: ei hertaa, valtit 3C, 4C -> mikä tahansa (kumpikin ylittää tyhjän valttitilanteen)
    s = act(s, 2, play('3C'));
    // paikka 0: ei hertaa, valtit 2C, 9C; ylitettävä 3C -> 9C
    expect(cardsOf(s, 0)).toEqual(['9C']);
  });

  it('korkein lähtömaan kortti voittaa (ässä korkein) ja voittaja ajaa seuraavaksi', () => {
    let s = tricks([['2H', '9S', 'KD'], ['7H', '9C', 'QS'], ['AH', '4C', '5C']], '8D');
    s = act(act(act(s, 1, play('7H')), 2, play('AH')), 0, play('2H'));
    expect(s.tricksWon).toEqual([0, 0, 1]);
    expect(s.scores).toEqual([0, 0, 1]);
    expect(s.turn).toBe(2);
    expect(s.trick).toEqual([]);
  });

  it('muu kuin lähtömaa ei voita, korkein valtti voittaa', () => {
    let s = tricks([['2D', '9S', 'KC'], ['7H', '9C', 'QS'], ['AC', '4D', '5C']], '8D');
    s = act(s, 1, play('7H'));
    s = act(s, 2, play('4D')); // valtti, koska hertaa ei ole
    s = act(s, 0, play('2D')); // ei seuraa, valtti 2D
    expect(s.tricksWon).toEqual([0, 0, 1]); // 4D > 2D
    expect(s.turn).toBe(2);
    // ylivaltti voittaa
    let t = tricks([['9D', 'KS', 'KC'], ['7H', '9C', 'QS'], ['AC', '4D', '5C']], '8D');
    t = act(act(act(t, 1, play('7H')), 2, play('4D')), 0, play('9D'));
    expect(t.tricksWon).toEqual([1, 0, 0]);
  });

  it('vain kierroksen pelanneet pelaavat: huilaajat ohitetaan', () => {
    let s = tricks([['AH', '2C'], ['7H', '9C'], []], '8D', { decisions: ['play', 'play', 'rest'] });
    s = act(s, 1, play('7H'));
    expect(ramina.activePlayers(s)).toEqual([0]);
    s = act(s, 0, play('AH'));
    expect(s.tricksWon[0]).toBe(1);
    expect(s.turn).toBe(0);
  });

  it('väärän pelaajan siirto ja kortti jota ei ole kädessä ovat laittomia', () => {
    const s = tricks(H.map((h) => [...h]), '8D');
    expect(() => act(s, 0, play('AH'))).toThrow(IllegalMoveError);
    expect(() => act(s, 1, play('AH'))).toThrow(IllegalMoveError);
    expect(() => act(s, 1, { type: 'play' })).toThrow(IllegalMoveError);
  });
});

describe('pisteytys ja lopetus', () => {
  it('10 pistettä voittaa heti kesken jaon ja voittaja saa potin', () => {
    const s = tricks([['2H', '9S'], ['7H', '9C'], ['AH', '4C']], '8D', {
      scores: [0, 0, 9],
      pot: 5,
      chips: [10, 10, 10],
    });
    const r = act(act(act(s, 1, play('7H')), 2, play('AH')), 0, play('2H'));
    expect(r.phase).toBe('finished');
    expect(r.scores[2]).toBe(10);
    expect(r.result?.winners).toEqual([2]);
    expect(r.result?.scores).toEqual([0, 0, 10]);
    expect(r.chips).toEqual([10, 10, 15]);
    expect(r.pot).toBe(0);
    expect(ramina.activePlayers(r)).toEqual([]);
    expect(() => act(r, 2, play('9S'))).toThrow(IllegalMoveError);
  });

  it('jaon lopussa tikittä jäänyt pelannut palaa: pisteet nollaan ja 1 merkki pottiin', () => {
    // 3 pelaajaa, viimeinen tikki; paikka 0 ei ole voittanut yhtään, pisteitä 6 aiemmista jaoista.
    const s = tricks([['2H'], ['7H'], ['AH']], '8D', {
      tricksWon: [0, 1, 1],
      scores: [6, 3, 4],
      pot: 3,
      chips: [20, 18, 18],
    });
    const r = act(act(act(s, 1, play('7H')), 2, play('AH')), 0, play('2H'));
    expect(r.scores).toEqual([0, 3, 5]);
    expect(r.chips).toEqual([19, 18, 18]);
    expect(r.pot).toBe(4);
    expect(r.deal).toBe(2);
    expect(r.dealer).toBe(1);
    expect(r.phase).toBe('playing');
    expect(r.stage).toBe('participation');
    expect(r.hands.every((h) => h.length === 5)).toBe(true);
  });

  it('huilannut ei pala; pisteet säilyvät', () => {
    const s = tricks([['2H'], ['7H'], []], '8D', {
      decisions: ['play', 'play', 'rest'],
      scores: [4, 0, 7],
      tricksWon: [0, 0, 0],
    });
    const r = act(act(s, 1, play('7H')), 0, play('2H'));
    expect(r.scores).toEqual([0, 1, 7]);
  });

  it('chipsMode none: palaminen ei liikuta merkkejä', () => {
    const s = tricks([['2H'], ['7H'], ['AH']], '8D', { tricksWon: [0, 1, 1], scores: [6, 3, 4] }, { chipsMode: 'none' });
    const r = act(act(act(s, 1, play('7H')), 2, play('AH')), 0, play('2H'));
    expect(r.scores[0]).toBe(0);
    expect(r.pot).toBe(0);
    expect(r.chips).toEqual([0, 0, 0]);
  });

  it('pisteet kertyvät jaosta toiseen', () => {
    const s = tricks([['2H'], ['7H'], ['AH']], '8D', { tricksWon: [0, 1, 0], scores: [0, 1, 0] });
    const r = act(act(act(s, 1, play('7H')), 2, play('AH')), 0, play('2H'));
    expect(r.scores).toEqual([0, 1, 1]);
  });

  it('turvaraja päättää pelin korkeimmalla pistemäärällä', () => {
    const s = tricks([['2H'], ['7H'], ['AH']], '8D', { deal: 100, tricksWon: [0, 1, 1], scores: [0, 6, 5] });
    const r = act(act(act(s, 1, play('7H')), 2, play('AH')), 0, play('2H'));
    expect(r.phase).toBe('finished');
    expect(r.result?.winners).toEqual([1, 2]);
  });
});

describe('näkymä', () => {
  it('omat kortit näkyvät, muiden ei, katsojalla ei omia; pakan järjestys ei vuoda', () => {
    const s = make(4);
    for (let v = 0; v < 4; v++) {
      const view = ramina.view(s, v);
      view.players.forEach((p, i) => {
        if (i === v) expect(p.hand).toEqual(s.hands[v]);
        else expect(p.hand).toBeUndefined();
        expect(p.handCount).toBe(5);
      });
      const stock = view.piles.find((p) => p.id === 'stock')!;
      expect(stock.cards).toEqual([s.trumpCard]); // vain valttikortti
      expect(stock.count).toBe(s.stock.length);
      expect(JSON.stringify(view)).not.toContain(s.stock[0] === s.trumpCard ? 'x' : `"${s.stock[0]}"`);
    }
    const sp = ramina.view(s, 'spectator');
    expect(sp.players.every((p) => p.hand === undefined)).toBe(true);
    expect(sp.trumpSuit).toBe(s.trumpCard[1]);
  });

  it('hylätyt ja voitetut kortit eivät näy, vain määrä', () => {
    let s = make(3);
    s = act(act(act(s, 1, { type: 'rest' }), 2, { type: 'play' }), 0, { type: 'play' });
    const view = ramina.view(s, 1);
    const disc = view.piles.find((p) => p.id === 'discards')!;
    expect(disc.cards).toEqual([]);
    expect(disc.count).toBe(5);
    expect(view.players[1].hand).toEqual([]);
  });

  it('tikki näkyy kaikille', () => {
    let s = tricks([['2H', '3H'], ['7H', '9C'], ['AH', '4C']], '8D');
    s = act(s, 1, play('7H'));
    expect(ramina.view(s, 'spectator').piles.find((p) => p.id === 'trick')!.cards).toEqual(['7H']);
  });
});

describe('moveLabel', () => {
  it('suomenkieliset tekstit', () => {
    expect(ramina.moveLabel({ type: 'play' })).toBe('Pelaa');
    expect(ramina.moveLabel({ type: 'rest' })).toBe('Huilaa');
    expect(ramina.moveLabel({ type: 'exchange', cards: [] })).toBe('Ei vaihtoa');
    expect(ramina.moveLabel({ type: 'exchange', cards: ['AH', '2C'] })).toContain('Vaihda 2');
    expect(ramina.moveLabel({ type: 'card', cards: ['AH'] })).toContain('hertta');
  });
});

describe('satunnaispelit', () => {
  it('oletusconfig kaikilla pelaajamäärillä', () => {
    runStandardPlayouts(ramina, cfg(), [2, 3, 4, 5, 6, 7, 8], 6);
  });

  it('muunnelmat', () => {
    const variants: Partial<RaminaConfig>[] = [
      { mustOvertake: true },
      { maxExchange: 5 },
      { dealerKeepsTrumpCard: false },
      { noRestAt9: false },
      { maxConsecutiveRests: 1 },
      { maxConsecutiveRests: 8, noRestAt9: false },
      { chipsMode: 'none' },
      { mustOvertake: true, maxExchange: 5, dealerKeepsTrumpCard: false },
    ];
    for (const v of variants) runStandardPlayouts(ramina, cfg(v), [2, 4, 8], 4);
  });
});

describe('tikkijärjestys', () => {
  it('voittaja ajaa ja vuoro kiertää ympäri, myös kun ajaja ei ole etukäsi', () => {
    let s = tricks([['2H', '3C'], ['7H', '9C'], ['AH', '4C']], '8D');
    s = act(act(act(s, 1, play('7H')), 2, play('AH')), 0, play('2H'));
    expect(s.turn).toBe(2);
    s = act(s, 2, play('4C'));
    expect(ramina.activePlayers(s)).toEqual([0]);
    s = act(s, 0, play('3C'));
    expect(ramina.activePlayers(s)).toEqual([1]);
  });
});

describe('uudet julkiset tapahtumakentät', () => {
  it('trickWon sisältää kaikki tikin kortit ja säilyttää voittokortin', () => {
    let s = tricks([['AH', '5C'], ['KH', '6C'], ['QH', '7C']], '2S');
    let last: ReturnType<typeof ramina.apply> | undefined;
    for (const [p, c] of [[1, 'KH'], [2, 'QH'], [0, 'AH']] as const) {
      last = ramina.apply(s, p, play(c));
      s = last.state;
    }
    const ev = last!.events.find((e) => e.type === 'trickWon')!;
    expect(ev.player).toBe(0);
    expect(ev.card).toBe('AH');
    expect(ev.cards).toEqual(['KH', 'QH', 'AH']);
  });
});
