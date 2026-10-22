import { describe, it, expect } from 'vitest';
import { ristikontra } from '../../src/games/ristikontra.ts';
import type { RistikontraConfig, RistikontraMove, RistikontraState, WonTrick } from '../../src/games/ristikontra.ts';
import { defaultConfig, resolveConfig } from '../../src/core/config.ts';
import { canonicalJson } from '../../src/core/moves.ts';
import { runStandardPlayouts, checkInvariants } from '../../src/core/testing.ts';
import { ConfigError, IllegalMoveError } from '../../src/core/types.ts';
import type { Card } from '../../src/core/cards.ts';

const G = ristikontra;
const cfgOf = (o: Partial<RistikontraConfig> = {}): RistikontraConfig => resolveConfig(G.configSchema, o);
const start = (o: Partial<RistikontraConfig> = {}, seed = 1): RistikontraState => G.init(cfgOf(o), 4, seed);

/** Käsin rakennettu tila: kädet, pakka ja tikki korvataan. */
function build(o: {
  hands?: Card[][];
  deck?: Card[];
  trick?: { player: number; card: Card }[];
  turn?: number;
  tricks?: WonTrick[];
  streak?: { rank: number; count: number };
  config?: Partial<RistikontraConfig>;
}): RistikontraState {
  const s = start(o.config);
  return {
    ...s,
    hands: o.hands ?? [[], [], [], []],
    deck: o.deck ?? [],
    trick: (o.trick ?? []).map((p) => ({ ...p, fromDeck: false })),
    turn: o.turn ?? 0,
    tricks: o.tricks ?? [],
    streak: o.streak ?? { rank: 0, count: 0 },
  };
}

const play = (s: RistikontraState, player: number, card: Card): RistikontraState =>
  G.apply(s, player, { type: 'play', cards: [card] }).state;
const handMoves = (s: RistikontraState, p: number): Card[] =>
  G.legalMoves(s, p).flatMap((m) => (m.type === 'play' ? m.cards : []));

/**
 * Viimeinen tikki: paikat 0–2 ovat pelanneet c0–c2, paikka 3 pelaa c3 ja peli päättyy.
 * `history` on aiemmat tikit. Aloittaja on 0.
 */
function finalState(history: WonTrick[], last: [Card, Card, Card, Card], config: Partial<RistikontraConfig> = {}) {
  const s = build({
    hands: [[], [], [], [last[3]]],
    trick: [0, 1, 2].map((p) => ({ player: p, card: last[p] })),
    turn: 3,
    tricks: history,
    config,
  });
  return G.apply(s, 3, { type: 'play', cards: [last[3]] }).state;
}

// Pisteettömät täytekortit.
const FILL_LAST: [Card, Card, Card, Card] = ['2C', '3C', '4C', '5C']; // aloittaja 0 voittaa (yksin 2)

describe('ristikontra: playouts', () => {
  const variants: Partial<RistikontraConfig>[] = [
    {},
    { tieBreak: 'draw' },
    { forbidFourthKingBeforeDeckEmpty: false },
    { maxSameRankLeads: 1 },
    { maxSameRankLeads: 13, cleanseTricks: 13 },
    { lappiThreshold: 60, lappiValueInKusi: 10 },
  ];
  for (const v of variants) {
    it(`satunnaispelit ${JSON.stringify(v)}`, () => {
      runStandardPlayouts(G, cfgOf(v), [4], 15);
    });
  }
  it('kaikki esiasetukset ovat kelvollisia', () => {
    for (const p of G.presets) runStandardPlayouts(G, cfgOf(p.config), [4], 3);
  });
});

describe('ristikontra: config ja pelaajamäärä', () => {
  it('oletukset', () => {
    expect(defaultConfig(G.configSchema)).toEqual({
      tieBreak: 'cards',
      maxSameRankLeads: 3,
      forbidFourthKingBeforeDeckEmpty: true,
      lappiThreshold: 11,
      lappiValueInKusi: 52,
      cleanseTricks: 2,
    });
  });
  it('vain tasan 4 pelaajaa', () => {
    expect(() => G.init(cfgOf(), 3, 1)).toThrow(ConfigError);
    expect(() => G.init(cfgOf(), 5, 1)).toThrow(ConfigError);
    expect(() => G.init(cfgOf(), 4, 1)).not.toThrow();
  });
  it('tuntematon asetus hylätään', () => {
    expect(() => cfgOf({ foo: 1 } as never)).toThrow(ConfigError);
  });
});

describe('ristikontra: jako ja tikki', () => {
  it('jako: 6 korttia kullekin, pakassa 28, paikka 0 ajaa ensin', () => {
    const s = start();
    expect(s.hands.map((h) => h.length)).toEqual([6, 6, 6, 6]);
    expect(s.deck.length).toBe(28);
    expect(G.activePlayers(s)).toEqual([0]);
    checkInvariants(G, s);
  });

  it('tikin voittaa viimeksi aloituskortin numeron pelannut (maa ei merkitse)', () => {
    let s = build({ hands: [['5C', '9D'], ['5D', '2C'], ['7S', '3C'], ['5H', '4C']] });
    s = play(s, 0, '5C');
    s = play(s, 1, '5D');
    s = play(s, 2, '7S');
    expect(s.trick.length).toBe(3);
    s = play(s, 3, '5H');
    expect(s.tricks).toHaveLength(1);
    expect(s.tricks[0].winner).toBe(3);
    expect(s.turn).toBe(3);
  });

  it('aloittaja voittaa, jos kukaan ei vastaa numeroon; arvokkaampi kortti ei voita', () => {
    let s = build({ hands: [['5C', '9D'], ['AD', '2C'], ['KS', '3C'], ['QH', '4C']] });
    s = play(s, 0, '5C');
    s = play(s, 1, 'AD');
    s = play(s, 2, 'KS');
    s = play(s, 3, 'QH');
    expect(s.tricks[0].winner).toBe(0);
    expect(s.turn).toBe(0);
  });

  it('tikki on yksi kierros: jokainen pelaa yhden kortin eikä vuoro vaihdu kesken', () => {
    let s = build({ hands: [['5C', '9D'], ['5D', '2C'], ['5S', '3C'], ['6H', '4C']] });
    s = play(s, 0, '5C');
    expect(G.activePlayers(s)).toEqual([1]);
    s = play(s, 1, '5D');
    expect(G.activePlayers(s)).toEqual([2]);
    s = play(s, 2, '5S');
    expect(G.activePlayers(s)).toEqual([3]);
    s = play(s, 3, '6H');
    expect(s.trick).toHaveLength(0);
    expect(s.tricks[0].winner).toBe(2);
  });

  it('laiton: väärä pelaaja, kortti ei kädessä, väärä muoto', () => {
    const s = build({ hands: [['5C'], ['5D'], ['7S'], ['5H']] });
    expect(() => play(s, 1, '5D')).toThrow(IllegalMoveError);
    expect(() => play(s, 0, '6C')).toThrow(IllegalMoveError);
    expect(() => G.apply(s, 0, { type: 'play', cards: ['5C', '5D'] })).toThrow(IllegalMoveError);
    expect(() => G.apply(s, 0, { type: 'playFromDeck' })).toThrow(IllegalMoveError); // pakka tyhjä
    expect(() => G.apply(s, 0, { type: 'foo' } as unknown as RistikontraMove)).toThrow(IllegalMoveError);
  });

  it('seuraajan ei tarvitse tunnustaa maata tai numeroa', () => {
    const s = build({ hands: [['5C'], ['KD', 'AS'], ['7S'], ['5H']], trick: [{ player: 0, card: '5C' }], turn: 1 });
    expect(handMoves(s, 1)).toEqual(['AS', 'KD']);
    expect(play(s, 1, 'KD').trick).toHaveLength(2);
    expect(handMoves(s, 1)).toHaveLength(2);
  });
});

describe('ristikontra: täydennys ja pakasta pelaaminen', () => {
  it('käsi täydennetään 6:een tikin jälkeen', () => {
    let s = start();
    for (let p = 0; p < 4; p++) s = G.apply(s, p, G.legalMoves(s, p).find((m) => m.type === 'play')!).state;
    expect(s.tricks).toHaveLength(1);
    expect(s.hands.map((h) => h.length)).toEqual([6, 6, 6, 6]);
    expect(s.deck.length).toBe(24);
    checkInvariants(G, s);
  });

  it('lyönti -> saman pelaajan nosto heti ennen seuraavaa lyöntiä; käden koko palautuu', () => {
    let s = start();
    for (let p = 0; p < 4; p++) {
      const top = s.deck[s.deck.length - 1];
      const r = G.apply(s, p, G.legalMoves(s, p).find((m) => m.type === 'play')!);
      s = r.state;
      const types = r.events.map((e) => e.type);
      expect(types.slice(0, 3)).toEqual(['play', 'draw', 'drawCount']);
      expect(r.events[1]).toMatchObject({ type: 'draw', player: p, cards: [top], visibleTo: [p] });
      expect(r.events[2]).toMatchObject({ type: 'drawCount', player: p, count: 1 });
      expect(s.hands[p].length).toBe(6);
      expect(s.hands[p]).toContain(top);
      expect(s.deck.length).toBe(27 - p);
      if (p < 3) expect(s.turn).toBe(p + 1);
      checkInvariants(G, s);
    }
    expect(s.tricks).toHaveLength(1);
  });

  it('nosto tapahtuu ennen trickWon-tapahtumaa viimeisellä lyönnillä', () => {
    let s = start();
    let events: ReturnType<typeof G.apply>['events'] = [];
    for (let p = 0; p < 4; p++) {
      const r = G.apply(s, p, G.legalMoves(s, p).find((m) => m.type === 'play')!);
      s = r.state;
      events = r.events;
    }
    expect(events.map((e) => e.type).slice(0, 4)).toEqual(['play', 'draw', 'drawCount', 'trickWon']);
  });

  it('pakan loppuessa nostaa se joka lyö ensin, loput jäävät ilman', () => {
    let s = build({
      hands: [['5C'], ['5D'], ['7S'], ['6H']].map((h, i) => [...h, ...(['2C', '3C', '4C', '8C', '9C'] as Card[]).map((c) => c).slice(0, 4).map((c, j) => (['2', '3', '4', '8'][j] + 'HDS'[i % 3]) as Card)]),
      deck: ['TC', 'JC'],
    });
    s = play(s, 0, '5C');
    expect(s.hands[0]).toContain('JC');
    expect(s.hands[0].length).toBe(5);
    expect(s.deck).toEqual(['TC']);
    s = play(s, 1, '5D');
    expect(s.hands[1]).toContain('TC');
    expect(s.deck).toEqual([]);
    s = play(s, 2, '7S');
    s = play(s, 3, '6H');
    expect(s.tricks[0].winner).toBe(1);
    expect(s.hands[2].length).toBe(4);
    expect(s.hands[3].length).toBe(4);
    expect(s.hands[0].length).toBe(5);
    expect(s.hands[1].length).toBe(5);
  });

  it('tyhjällä pakalla lyönti ei tuota nostotapahtumaa', () => {
    const s = build({ hands: [['5C', '6C'], ['5D'], [], []] });
    const r = G.apply(s, 0, { type: 'play', cards: ['5C'] });
    expect(r.events.some((e) => e.type === 'draw' || e.type === 'drawCount')).toBe(false);
  });

  it('pakan viimeinen kortti nostetaan heti, jolloin seuraavalta ei voi enää pelata pakasta', () => {
    let s = build({ hands: [['5C', '6C'], ['5D'], [], []], deck: ['KS'] });
    s = play(s, 0, '5C');
    expect(s.hands[0]).toContain('KS');
    expect(s.deck).toEqual([]);
    expect(G.legalMoves(s, 1).some((m) => m.type === 'playFromDeck')).toBe(false);
  });

  it('replay on deterministinen (sama siemen ja siirrot -> sama tila ja tapahtumat)', () => {
    const run = () => {
      let s = start({}, 7);
      const evs: unknown[] = [];
      while (s.phase !== 'finished') {
        const p = s.turn as number;
        const moves = G.legalMoves(s, p);
        const m = moves[(s.deck.length + p) % moves.length];
        const r = G.apply(s, p, m);
        s = r.state;
        evs.push(r.events);
      }
      return canonicalJson({ s, evs });
    };
    expect(run()).toBe(run());
  });

  it('playFromDeck pelaa pakan päällimmäisen sokkona eikä käsi täydenny', () => {
    const s = start();
    const top = s.deck[s.deck.length - 1];
    const r = G.apply(s, 0, { type: 'playFromDeck' });
    expect(r.state.trick).toEqual([{ player: 0, card: top, fromDeck: true }]);
    expect(r.state.hands[0]).toEqual(s.hands[0]);
    expect(r.state.deck.length).toBe(27);
    expect(r.events[0]).toMatchObject({ type: 'play', card: top, fromDeck: true });
    // sama tikin lopussa: pakasta pelanneen käsi pysyy 6:ssa
    let t = r.state;
    for (const p of [1, 2, 3]) t = G.apply(t, p, G.legalMoves(t, p).find((m) => m.type === 'play')!).state;
    expect(t.hands.map((h) => h.length)).toEqual([6, 6, 6, 6]);
    expect(t.deck.length).toBe(27 - 3);
    expect(t.hands[0]).toEqual(s.hands[0]);
  });

  it('playFromDeck on laiton kun pakka on tyhjä, ja siirtolistassa vain kun pakkaa on', () => {
    const s = start();
    expect(G.legalMoves(s, 0).some((m) => m.type === 'playFromDeck')).toBe(true);
    const e = build({ hands: [['5C'], [], [], []] });
    expect(G.legalMoves(e, 0).some((m) => m.type === 'playFromDeck')).toBe(false);
  });

  it('pelaaja ilman kortteja ohitetaan (pakan loputtua käsien koot voivat erota)', () => {
    let s = build({ hands: [['2C'], ['3C'], [], ['4C']] });
    s = play(s, 0, '2C');
    s = play(s, 1, '3C');
    expect(s.turn).toBe(3);
    s = play(s, 3, '4C');
    expect(s.tricks[0].cards).toEqual(['2C', '3C', '4C']);
    expect(s.phase).toBe('finished');
  });
});

describe('ristikontra: rajoitteet', () => {
  const hand0: Card[] = ['5C', '5D', '6C', '9H'];

  it('samaa numeroa ei saa ajaa uuteen tikkiin yli 3 kertaa peräkkäin', () => {
    const s = build({ hands: [hand0, [], [], []], deck: ['2S'], streak: { rank: 5, count: 3 } });
    expect(handMoves(s, 0)).toEqual(['6C', '9H']);
    expect(() => play(s, 0, '5C')).toThrow(IllegalMoveError);
    expect(() => play(s, 0, '5D')).toThrow(IllegalMoveError);
    const t = play(s, 0, '6C');
    expect(t.streak).toEqual({ rank: 6, count: 1 });
  });

  it('playFromDeck aloittaa tikin: laskuri päivittyy, mutta aloitusta ei estetä', () => {
    // sama numero kuin streak: laskuri kasvaa rajan yli (sokkona tuleva kortti sallitaan)
    const s = build({ hands: [hand0, [], [], []], deck: ['2S', '5H'], streak: { rank: 5, count: 3 } });
    expect(G.legalMoves(s, 0).some((m) => m.type === 'playFromDeck')).toBe(true);
    const r = G.apply(s, 0, { type: 'playFromDeck' }).state;
    expect(r.trick).toEqual([{ player: 0, card: '5H', fromDeck: true }]);
    expect(r.streak).toEqual({ rank: 5, count: 4 });
    // eri numero nollaa laskurin
    const s2 = build({ hands: [hand0, [], [], []], deck: ['2S', '6S'], streak: { rank: 5, count: 2 } });
    expect(G.apply(s2, 0, { type: 'playFromDeck' }).state.streak).toEqual({ rank: 6, count: 1 });
    // kesken tikin pakasta pelaaminen ei muuta laskuria
    const s3 = build({
      hands: [hand0, ['7C'], [], []],
      deck: ['2S', '5H'],
      trick: [{ player: 0, card: '9D' }],
      turn: 1,
      streak: { rank: 9, count: 1 },
    });
    expect(G.apply(s3, 1, { type: 'playFromDeck' }).state.streak).toEqual({ rank: 9, count: 1 });
  });

  it('kolmas peräkkäinen aloitus on sallittu ja laskuri kasvaa', () => {
    const s = build({ hands: [hand0, [], [], []], deck: ['2S'], streak: { rank: 5, count: 2 } });
    expect(handMoves(s, 0)).toContain('5C');
    expect(play(s, 0, '5C').streak).toEqual({ rank: 5, count: 3 });
  });

  it('rajoitus koskee vain tikin aloitusta, ei seuraajia', () => {
    const s = build({
      hands: [[], ['5C', '6C'], [], []], trick: [{ player: 0, card: '9H' }], turn: 1,
      streak: { rank: 5, count: 3 },
    });
    expect(handMoves(s, 1)).toEqual(['5C', '6C']);
  });

  it('maxSameRankLeads on säädettävissä', () => {
    const s = build({ hands: [hand0, [], [], []], deck: ['2S'], streak: { rank: 5, count: 1 }, config: { maxSameRankLeads: 1 } });
    expect(handMoves(s, 0)).toEqual(['6C', '9H']);
  });

  it('jos kaikki käsikortit ovat kiellettyjä eikä pakkaa ole, salli silti jokin', () => {
    const s = build({ hands: [['5C', '5D'], [], [], []], streak: { rank: 5, count: 3 } });
    expect(handMoves(s, 0)).toEqual(['5C', '5D']);
  });

  it('jos kaikki käsikortit kiellettyjä mutta pakka on, pakasta pelaaminen on aina sallittu', () => {
    const s = build({ hands: [['5C', '5D'], [], [], []], deck: ['2S'], streak: { rank: 5, count: 3 } });
    expect(G.legalMoves(s, 0)).toEqual([{ type: 'playFromDeck' }]);
  });

  const threeKings: WonTrick[] = [{ winner: 0, cards: ['KC', 'KD', 'KH', '2C'].slice(0, 3) as Card[] }];

  it('neljättä kuningasta ei saa pelata ennen pakan loppumista', () => {
    const s = build({ hands: [['KS', '2D'], [], [], []], deck: ['3S'], tricks: threeKings });
    expect(handMoves(s, 0)).toEqual(['2D']);
    expect(() => play(s, 0, 'KS')).toThrow(IllegalMoveError);
  });

  it('neljäs kuningas sallitaan pakan tyhjennyttyä', () => {
    const s = build({ hands: [['KS', '2D'], [], [], []], deck: [], tricks: threeKings });
    expect(handMoves(s, 0)).toEqual(['2D', 'KS']);
    expect(play(s, 0, 'KS').tricks[1].cards).toEqual(['KS']);
  });

  it('kolmas kuningas sallitaan; pöydällä oleva kuningas lasketaan mukaan', () => {
    const two: WonTrick[] = [{ winner: 0, cards: ['KC', 'KD'] }];
    const s = build({ hands: [['KS'], [], [], []], deck: ['3S'], tricks: two });
    expect(handMoves(s, 0)).toEqual(['KS']);
    const onTable = build({
      hands: [[], ['KS', '2D'], [], []], deck: ['3S'], tricks: two,
      trick: [{ player: 0, card: 'KH' }], turn: 1,
    });
    expect(handMoves(onTable, 1)).toEqual(['2D']);
  });

  it('kuningaskielto ei päde kun asetus on pois päältä', () => {
    const s = build({ hands: [['KS', '2D'], [], [], []], deck: ['3S'], tricks: threeKings, config: { forbidFourthKingBeforeDeckEmpty: false } });
    expect(handMoves(s, 0)).toEqual(['2D', 'KS']);
  });

  it('jos kädessä on vain neljäs kuningas ja pakkaa on, jää pakasta pelaaminen', () => {
    const s = build({ hands: [['KS'], [], [], []], deck: ['3S'], tricks: threeKings });
    expect(G.legalMoves(s, 0)).toEqual([{ type: 'playFromDeck' }]);
  });
});

describe('ristikontra: pisteet ja tappiotyypit', () => {
  const trick = (winner: number, ...cards: Card[]): WonTrick => ({ winner, cards });
  // Joukkue 0 (paikat 0, 2): ässät ja kympit = 84 pistettä.
  const t0Big = [trick(0, 'AC', 'AD', 'AH', 'AS'), trick(2, 'TC', 'TD', 'TH', 'TS')];

  it('korttien pisteet: A 11, 10 10, K 4, Q 3, J 2 (yht. 120)', () => {
    const all: WonTrick[] = [trick(0, ...G.fullDeck(cfgOf(), 4))];
    const r = finalState(all, FILL_LAST);
    expect((r.result!.details as { teamPoints: number[] }).teamPoints).toEqual([120, 0]);
    expect(r.result!.scores).toEqual([120, 0, 120, 0]);
  });

  it('kusi: likainen joukkue ei saa punaista kurkoa kahdella viimeisellä tikillä', () => {
    const r = finalState([...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC')], FILL_LAST);
    expect(r.phase).toBe('finished');
    expect(r.result!.winners).toEqual([0, 2]);
    expect(r.result!.losers).toEqual([1, 3]);
    expect(r.result!.details).toMatchObject({
      loserTeam: 1, kind: 'kusi', kusiValue: 1, teamPoints: [84, 13], kusilappi: false,
    });
    expect(r.result!.summary).toContain('kusi (1 kusi)');
  });

  it('puhdistuminen: punainen kuningas (hertta) viimeisessä kahdessa tikissä', () => {
    const r = finalState([...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC'), trick(3, 'KH', '2D', '3D', '4D')], FILL_LAST);
    expect(r.result!.details).toMatchObject({ loserTeam: 1, kind: null, kusiValue: 0, cleansedTeams: [1] });
  });

  it('puhdistuminen: ruutukuningas ja akan tikki itse puhdistaa, jos se on viimeisten joukossa', () => {
    const r = finalState([...t0Big, trick(1, 'QS', 'KD', 'KS', 'JC')], FILL_LAST);
    expect(r.result!.details).toMatchObject({ kind: null, cleansedTeams: [1] });
  });

  it('puhdistaminen liian aikaisin ei riitä', () => {
    const r = finalState(
      [...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC'), trick(3, 'KH', '2D', '3D', '4D'), trick(0, '5D', '6D', '7D', '8D')],
      FILL_LAST,
    );
    expect(r.result!.details).toMatchObject({ kind: 'kusi', cleansedTeams: [] });
  });

  it('vastustajan punainen kurkko ei puhdista', () => {
    const r = finalState([...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC'), trick(0, 'KH', '2D', '3D', '4D')], FILL_LAST);
    expect(r.result!.details).toMatchObject({ kind: 'kusi', cleansedTeams: [] });
  });

  it('cleanseTricks-asetus laajentaa puhdistusikkunaa', () => {
    const hist = [...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC'), trick(3, 'KH', '2D', '3D', '4D'), trick(0, '5D', '6D', '7D', '8D')];
    const r = finalState(hist, FILL_LAST, { cleanseTricks: 3 });
    expect(r.result!.details).toMatchObject({ kind: null, cleansedTeams: [1] });
  });

  it('lappi: häviäjä alle 11 pistettä, ei likainen', () => {
    const r = finalState([...t0Big, trick(0, 'QS', 'JC', 'JD', '2C'), trick(1, 'KC', '3D', '4D', '5D')], FILL_LAST);
    // joukkue 1: 4 pistettä
    expect(r.result!.details).toMatchObject({
      loserTeam: 1, kind: 'lappi', kusiValue: 52, teamPoints: [84 + 3 + 2 + 2, 4], kusilappi: false,
    });
    expect(r.result!.summary).toContain('lappi (52 kusta)');
    expect(r.result!.summary).not.toContain('kusilappi');
  });

  it('lappi: raja on tarkka (10 pistettä lappi, 11 ei)', () => {
    const ten = finalState([...t0Big, trick(0, 'QS', 'JC', 'JD', '2C'), trick(1, 'TC', '3D', '4D', '5D')], FILL_LAST);
    expect(ten.result!.details).toMatchObject({ kind: 'lappi', teamPoints: [91, 10] });
    const eleven = finalState([...t0Big, trick(0, 'QS', 'JC', 'JD', '2C'), trick(1, 'AC', '3D', '4D', '5D')], FILL_LAST);
    expect(eleven.result!.details).toMatchObject({ kind: null, kusiValue: 0 });
  });

  it('kusilappi: alle 11 pistettä ja akka ilman puhdistusta, arvo 52', () => {
    const r = finalState([...t0Big, trick(1, 'QS', '3C', '4D', '5D')], FILL_LAST);
    expect(r.result!.details).toMatchObject({
      loserTeam: 1, kind: 'kusilappi', kusiValue: 52, teamPoints: [84, 3], kusilappi: true,
    });
    expect(r.result!.summary).toContain('kusilappi');
  });

  it('kusilappi ei synny jos likainen puhdistui: pelkkä lappi', () => {
    const r = finalState([...t0Big, trick(1, 'QS', '3C', '4D', '5D'), trick(1, 'KH', '2D', '3D', '4D')], FILL_LAST);
    expect(r.result!.details).toMatchObject({ kind: 'lappi', kusilappi: false, cleansedTeams: [1] });
  });

  it('lappiThreshold ja lappiValueInKusi ovat säädettävissä', () => {
    const r = finalState(
      [...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC')], FILL_LAST,
      { lappiThreshold: 20, lappiValueInKusi: 10 },
    );
    expect(r.result!.details).toMatchObject({ kind: 'kusilappi', kusiValue: 10 });
  });

  it('pisteissä voittanut likainen joukkue ei häviä: häviäjälle ei kusta', () => {
    const r = finalState([trick(0, 'QS', 'AC', 'AD', 'AH'), trick(1, 'KC', 'KS', 'TD', '3D')], FILL_LAST);
    expect(r.result!.winners).toEqual([0, 2]);
    expect(r.result!.details).toMatchObject({ loserTeam: 1, kind: null, dirtyTeams: [0], cleansedTeams: [] });
  });

  it.each(['QS', 'QH', 'QD', 'QC'] as Card[])('akka = mikä tahansa kuningatar: %s tekee voittajajoukkueesta likaisen ja kusen', (q) => {
    const r = finalState([...t0Big, trick(1, q, 'KC', 'KS', 'JC')], FILL_LAST);
    expect(r.result!.details).toMatchObject({
      loserTeam: 1, kind: 'kusi', kusiValue: 1, dirtyTeams: [1], queens: [0, 1], cleansedTeams: [],
    });
    expect(r.result!.summary).toContain('kusi (1 kusi)');
  });

  it('kuningatar ei-pata: kusilappi ja puhdistus toimivat kuten pataneidillä', () => {
    const r = finalState([...t0Big, trick(1, 'QH', '3C', '4D', '5D')], FILL_LAST);
    expect(r.result!.details).toMatchObject({ kind: 'kusilappi', kusiValue: 52 });
    const c = finalState([...t0Big, trick(1, 'QC', '3C', '4D', '5D'), trick(1, 'KD', '2D', '3D', '4D')], FILL_LAST);
    expect(c.result!.details).toMatchObject({ kind: 'lappi', cleansedTeams: [1] });
  });

  it('useampi akka samassa tikissä: silti 1 kusi', () => {
    const r = finalState([...t0Big, trick(1, 'QS', 'QH', 'KS', 'JC')], FILL_LAST);
    expect(r.result!.details).toMatchObject({ loserTeam: 1, kind: 'kusi', kusiValue: 1, queens: [0, 2] });
    expect(r.result!.summary).toContain('kusi (1 kusi)');
  });

  it('akat eri tikeissä summautuvat, yksi punainen kurkko puhdistaa kaikki', () => {
    const h = [...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC'), trick(3, 'QD', '2D', '3D', '4D'), trick(1, 'QC', '5D', '6D', '7D')];
    const r = finalState(h, FILL_LAST);
    expect(r.result!.details).toMatchObject({ kind: 'kusi', kusiValue: 1, queens: [0, 3] });
    const c = finalState([...h, trick(3, 'KH', '2H', '3H', '4H')], FILL_LAST);
    expect(c.result!.details).toMatchObject({ kind: null, kusiValue: 0, cleansedTeams: [1] });
  });

  it('molemmat joukkueet voivat olla likaisia; puhdistus on joukkuekohtainen', () => {
    const r = finalState([...t0Big, trick(0, 'QS', '2D', '3D', '4D'), trick(1, 'QH', 'KC', 'KS', 'JC')], FILL_LAST);
    expect(r.result!.details).toMatchObject({
      loserTeam: 1, kind: 'kusi', kusiValue: 1, dirtyTeams: [0, 1], queens: [1, 1],
    });
    const o = finalState(
      [...t0Big, trick(1, 'QS', 'KC', 'KS', 'JC'), trick(0, 'QD', '2D', '3D', '4D'), trick(0, 'KH', '2H', '3H', '4H')],
      FILL_LAST,
    );
    expect(o.result!.details).toMatchObject({ kind: 'kusi', kusiValue: 1, dirtyTeams: [0, 1], cleansedTeams: [0] });
  });

  it('näkymä: likaiset joukkueet ja akat kaikista kuningattarista', () => {
    const s = build({
      hands: [['2C'], [], [], []],
      tricks: [{ winner: 1, cards: ['QH', '2D', '3D', '4D'] }, { winner: 2, cards: ['QC', 'QD', '2H', '3H'] }],
    });
    const v = G.view(s, 0);
    expect(v.dirtyTeams).toEqual([0, 1]);
    expect(v.queens).toEqual([2, 1]);
  });

  it('tavallinen tappio ilman akkaa ja yli 10 pisteellä', () => {
    const r = finalState([trick(0, 'AC', 'AD', 'AH', 'AS'), trick(1, 'TC', 'TD', 'TH', 'TS')], FILL_LAST);
    expect(r.result!.details).toMatchObject({ loserTeam: 1, kind: null, kusiValue: 0, dirtyTeams: [] });
  });

  it('tasatilanne tieBreak=cards: enemmän kortteja voittanut voittaa', () => {
    const hist = [trick(0, 'AC', '2C', '3C', '4C'), trick(1, 'AD', '2D', '3D', '4D')];
    const r = finalState(hist, FILL_LAST); // 11–11, viimeinen tikki joukkueelle 0 -> kortit 8–4
    expect(r.result!.winners).toEqual([0, 2]);
  });

  it('tasatilanne tieBreak=cards: yhtä monta korttia = tasapeli', () => {
    const hist = [trick(0, 'AC', '2C', '3C', '4C'), trick(1, 'AD', '2D', '3D', '4D'), trick(1, '5D', '6D', '7D', '8D')];
    const r = finalState(hist, FILL_LAST);
    expect(r.result!.winners).toEqual([]);
    expect(r.result!.losers).toEqual([]);
    expect(r.result!.details).toMatchObject({ loserTeam: null, kind: null, kusiValue: 0, teamPoints: [11, 11] });
  });

  it('tasatilanne tieBreak=draw: tasapeli vaikka kortteja on eri määrä', () => {
    const hist = [trick(0, 'AC', '2C', '3C', '4C'), trick(1, 'AD', '2D', '3D', '4D')];
    const r = finalState(hist, FILL_LAST, { tieBreak: 'draw' });
    expect(r.result!.winners).toEqual([]);
    expect(r.result!.summary).toContain('Tasapeli');
  });

  it('peli päättyy vasta kun viimeinenkin kortti on pelattu', () => {
    const s = build({ hands: [['2C'], ['3C'], ['4C'], ['5C']] });
    const a = play(play(play(s, 0, '2C'), 1, '3C'), 2, '4C');
    expect(a.phase).toBe('playing');
    expect(play(a, 3, '5C').phase).toBe('finished');
    expect(G.activePlayers(play(a, 3, '5C'))).toEqual([]);
  });
});

describe('ristikontra: näkymä', () => {
  it('muiden kädet eivät näy, katsojalla ei omia kortteja, pakka piilossa', () => {
    const s = start();
    const v = G.view(s, 1);
    expect(v.players[1].hand!.slice().sort()).toEqual(s.hands[1].slice().sort());
    for (const i of [0, 2, 3]) {
      expect(v.players[i].hand).toBeUndefined();
      expect(v.players[i].handCount).toBe(6);
    }
    const deckPile = v.piles.find((p) => p.id === 'deck')!;
    expect(deckPile.cards).toEqual([]);
    expect(deckPile.count).toBe(28);
    const sp = G.view(s, 'spectator');
    expect(sp.players.every((p) => p.hand === undefined)).toBe(true);
    const json = JSON.stringify(sp);
    for (const c of [...s.hands.flat(), ...s.deck]) expect(json).not.toContain(`"${c}"`);
  });

  it('pakan järjestys ei vaikuta näkymään', () => {
    const s = start();
    const t = { ...s, deck: [...s.deck].reverse() };
    for (const viewer of [0, 1, 2, 3, 'spectator'] as const) {
      expect(canonicalJson(G.view(s, viewer))).toBe(canonicalJson(G.view(t, viewer)));
    }
  });

  it('tikin kortit näkyvät kaikille, myös sokkona pakasta pelattu', () => {
    const s = G.apply(start(), 0, { type: 'playFromDeck' }).state;
    const v = G.view(s, 'spectator');
    expect(v.piles.find((p) => p.id === 'trick')!.cards).toEqual([s.trick[0].card]);
    expect(v.activePlayers).toEqual([1]);
  });

  it('täydennystapahtuma näkyy vain nostajalle, määrä kaikille', () => {
    let s = start();
    let events: ReturnType<typeof G.apply>['events'] = [];
    for (let p = 0; p < 4; p++) {
      const r = G.apply(s, p, G.legalMoves(s, p).find((m) => m.type === 'play')!);
      s = r.state;
      events = r.events;
    }
    const draws = events.filter((e) => e.type === 'draw');
    expect(draws).toHaveLength(1);
    for (const d of draws) expect(d.visibleTo).toEqual([d.player]);
    for (const e of events.filter((e) => e.type === 'drawCount')) expect(e.visibleTo).toBeUndefined();
  });

  it('moveLabel on suomeksi', () => {
    expect(G.moveLabel({ type: 'playFromDeck' })).toBe('Pelaa pakan päällimmäinen');
    expect(G.moveLabel({ type: 'play', cards: ['KH'] })).toBe('Pelaa hertta-kuningas');
  });
});
