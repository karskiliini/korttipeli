// Laittoman siirron selitys (GameModule.explainIllegal + explainMove): jokainen sääntökoodi laukeaa oikeassa tilanteessa,
// kaikilla koodeilla on fi/en-teksti, eikä selitys vuoda piilotietoa.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { standardDeck, sortCards } from '../../src/core/cards.ts';
import type { Card, Suit } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { explainMove, ruleMsg, canonicalJson } from '../../src/core/moves.ts';
import { renderMsg } from '../../src/core/msg.ts';
import { seedRng, randomInt } from '../../src/core/rng.ts';
import type { BaseMove, GameModule } from '../../src/core/types.ts';
import { GAMES } from '../../src/registry.ts';
import { paskahousu } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';
import { kasino } from '../../src/games/kasino.ts';
import { laistokasino } from '../../src/games/laistokasino.ts';
import { ristiseiska } from '../../src/games/ristiseiska.ts';
import type { RistiseiskaState, Row } from '../../src/games/ristiseiska.ts';
import { seiskanvaihto } from '../../src/games/seiskanvaihto.ts';
import type { SeiskanvaihtoState } from '../../src/games/seiskanvaihto.ts';
import { ristikontra } from '../../src/games/ristikontra.ts';
import type { RistikontraState } from '../../src/games/ristikontra.ts';
import { marjapussi, marjapussiConfigSchema } from '../../src/games/marjapussi.ts';
import type { MarjapussiState } from '../../src/games/marjapussi.ts';
import { ramina } from '../../src/games/ramina.ts';
import type { RaminaState } from '../../src/games/ramina.ts';
import { ENG_EN, ENG_FI } from '../../src/index.ts';

// ---------- Paskahousu ----------

const pcfg = (o: Partial<PaskahousuConfig> = {}): PaskahousuConfig => resolveConfig<PaskahousuConfig>(paskahousu.configSchema, o);

function ps(o: { config?: Partial<PaskahousuConfig>; hands: Card[][]; pile?: Card[]; emptyDeck?: boolean; dead?: boolean; tableUp?: (Card | null)[][]; hidden?: (Card | null)[][]; swapping?: boolean; claims?: number[]; current?: number }): PaskahousuState {
  const base = paskahousu.init(pcfg(o.config), o.hands.length, 1);
  return {
    ...base,
    starter: null,
    starterAnnounced: true,
    hands: o.hands.map((h) => sortCards(h)),
    pile: o.pile ?? [],
    claims: o.claims ?? [],
    deck: o.emptyDeck ? [] : base.deck.length > 0 ? base.deck : ['3C'],
    removed: [],
    current: o.current ?? 0,
    dead: o.dead ?? false,
    out: o.hands.map(() => false),
    tableUp: o.tableUp ?? o.hands.map(() => []),
    hidden: o.hidden ?? o.hands.map(() => []),
    swapping: o.swapping ?? false,
    swapReady: o.hands.map(() => false),
  };
}
const pplay = (...cards: Card[]): PaskahousuMove => ({ type: 'play', cards: sortCards(cards) });
const pex = (s: PaskahousuState, m: PaskahousuMove, p = 0) => explainMove(paskahousu, s, p, m);
const filler: Card[] = ['3D', '4D'];

describe('selitys: paskahousu', () => {
  it('laillinen siirto -> null', () => {
    expect(pex(ps({ pile: ['5H'], hands: [['9C', ...filler], filler] }), pplay('9C'))).toBeNull();
  });
  it('lowerRank', () => {
    const s = ps({ pile: ['9H'], hands: [['5C', ...filler], filler] });
    expect(pex(s, pplay('5C'))).toEqual({ code: 'paskahousu.lowerRank', params: { topRank: '9', cardRank: '5' } });
  });
  it('redTwoOrdinary: punainen kakkonen kuvakortin päälle', () => {
    const s = ps({ pile: ['KS'], hands: [['2H', ...filler], filler] });
    expect(pex(s, pplay('2H'))?.code).toBe('paskahousu.redTwoOrdinary');
  });
  it('redTwoOrdinary: punainen kakkonen mustan kakkosen päälle', () => {
    const s = ps({ pile: ['2C'], hands: [['2H', ...filler], filler] });
    expect(pex(s, pplay('2H'))?.code).toBe('paskahousu.redTwoOrdinary');
  });
  it('kova kakkonen: vain kakkonen kakkosen päälle ja ei kaatajan päälle', () => {
    expect(pex(ps({ pile: ['2C'], hands: [['5C', ...filler], filler] }), pplay('5C'))?.code).toBe('paskahousu.onTwoOnlyTwo');
    expect(pex(ps({ pile: ['TC'], hands: [['2S', ...filler], filler] }), pplay('2S'))).toEqual({ code: 'paskahousu.twoNotOnBurner', params: { topRank: 'T' } });
  });
  it('minRankForFaceCards', () => {
    const s = ps({ config: { minRankForFaceCards: 7 }, pile: ['5C'], hands: [['KS', ...filler], filler] });
    expect(pex(s, pplay('KS'))).toEqual({ code: 'paskahousu.minRankForFaceCards', params: { minRank: '7', topRank: '5' } });
  });
  it('noFaceOnEmptyWhileDeck, ei kun kädessä on vain kuvakortteja', () => {
    expect(pex(ps({ hands: [['KS', '5C'], filler] }), pplay('KS'))?.code).toBe('paskahousu.noFaceOnEmptyWhileDeck');
    expect(pex(ps({ hands: [['KS', 'QD'], filler] }), pplay('KS'))).toBeNull();
    expect(pex(ps({ emptyDeck: true, hands: [['KS', '5C'], filler] }), pplay('KS'))).toBeNull();
  });
  it('multiCardMaxRank, twoSingle, burnerSingle, sameRankOnly', () => {
    expect(pex(ps({ config: { multiCardMaxRank: 10 }, pile: ['9C'], hands: [['KS', 'KD', ...filler], filler] }), pplay('KS', 'KD'))).toEqual({ code: 'paskahousu.multiCardMaxRank', params: { maxRank: 'T' } });
    expect(pex(ps({ pile: ['3C'], hands: [['2S', '2C', ...filler], filler] }), pplay('2S', '2C'))?.code).toBe('paskahousu.twoSingle');
    expect(pex(ps({ pile: ['5C'], hands: [['TC', 'TD', ...filler], filler] }), pplay('TC', 'TD'))?.code).toBe('paskahousu.burnerSingle');
    expect(pex(ps({ pile: ['3C'], hands: [['5C', '6D', ...filler], filler] }), pplay('5C', '6D'))?.code).toBe('paskahousu.sameRankOnly');
  });
  it('ei vuoro, kuollut pino, vaihtovaihe', () => {
    const s = ps({ pile: ['3C'], hands: [['5C', ...filler], ['6C', ...filler]] });
    expect(pex(s, pplay('6C'), 1)).toEqual({ code: 'generic.notYourTurn' });
    expect(pex(ps({ dead: true, pile: ['TC'], hands: [['5C', ...filler], filler] }), pplay('5C'))?.code).toBe('paskahousu.deadPile');
    expect(pex(ps({ config: { faceDownTableCards: true }, swapping: true, hands: [['5C', ...filler], filler], tableUp: [['3C'], ['4C']], hidden: [['5D'], ['6D']] }), pplay('5C'))?.code).toBe('paskahousu.swapPhase');
  });
  it('pöytä- ja piilokortit: järjestys', () => {
    const cfg = { faceDownTableCards: true, tableCardSwap: false };
    const withHand = ps({ config: cfg, pile: ['3C'], hands: [['5C'], ['6C']], tableUp: [['9C', '9D', '9H'], []], hidden: [['4H', '4S', '5S'], []] });
    expect(pex(withHand, { type: 'playTable', card: '9C' })?.code).toBe('paskahousu.tableAfterHand');
    expect(pex(withHand, { type: 'playHidden', slot: 0 })?.code).toBe('paskahousu.hiddenNotYet');
    const tablePhase = ps({ config: cfg, pile: ['3C'], emptyDeck: true, hands: [[], ['6C']], tableUp: [['9C', '9D', '9H'], []], hidden: [['4H', '4S', '5S'], []] });
    expect(pex(tablePhase, { type: 'playHidden', slot: 0 })?.code).toBe('paskahousu.hiddenAfterTable');
    expect(pex(tablePhase, { type: 'playTable', tableCards: ['9C', '9D'] })).toBeNull(); // 9 on moniarvoinen: laillinen
    const lowTable = ps({ config: cfg, pile: ['KC'], emptyDeck: true, hands: [[], ['6C']], tableUp: [['9C', '9D', '3H'], []], hidden: [['4H', '4S', '5S'], []] });
    expect(pex(lowTable, { type: 'playTable', card: '3H' })?.code).toBe('paskahousu.lowerRank');
    expect(pex(ps({ pile: ['3C'], hands: [['5C'], ['6C']] }), { type: 'playTable', card: '5C' })?.code).toBe('paskahousu.noTableCards');
  });
  it('tryDeck ja pickUp', () => {
    const s = ps({ pile: ['3C'], hands: [['5C'], ['6C']] });
    expect(pex(s, { type: 'tryDeck' })).toBeNull();
    const lg = ps({ config: { tryDeckAlways: false }, pile: ['3C'], hands: [['5C'], ['6C']] });
    expect(pex(lg, { type: 'tryDeck' })?.code).toBe('paskahousu.tryDeckHasPlay');
    expect(pex(ps({ config: { tryDeckAlways: false }, hands: [['5C'], ['6C']] }), { type: 'tryDeck' })?.code).toBe('paskahousu.tryDeckEmptyPile');
    expect(pex(ps({ dead: true, pile: ['TC'], hands: [['5C'], ['6C']] }), { type: 'tryDeck' })?.code).toBe('paskahousu.deadPile');
    expect(pex(ps({ pile: ['3C'], emptyDeck: true, hands: [['5C'], ['6C']] }), { type: 'tryDeck' })?.code).toBe('paskahousu.tryDeckNoDeck');
    expect(pex(ps({ hands: [['5C'], ['6C']] }), { type: 'pickUp' })?.code).toBe('paskahousu.pickUpEmpty');
    expect(pex(s, { type: 'challenge' })?.code).toBe('paskahousu.noChallenge');
  });
  it('valepaska: ilmoitus lasketaan julkisesta ilmoituksesta, ei oikeasta kortista', () => {
    const s = ps({ config: { bluffMode: 'valepaska' }, pile: ['9H'], claims: [9], hands: [['5C', 'KS', ...filler], filler] });
    expect(pex(s, { type: 'play', cards: ['KS'], claim: '5' })).toEqual({ code: 'paskahousu.lowerRank', params: { topRank: '9', cardRank: '5' } });
    expect(pex(s, { type: 'play', cards: ['5C'], claim: 'T' })).toBeNull();
  });
});

// ---------- Kasino ja laisto ----------

describe('selitys: kasino ja laistokasino', () => {
  const k = (hand: Card[], table: Card[], o: object = {}) => ({ ...kasino.init({} as never, 2, 1), hands: [hand, ['3C']], table, current: 0, builds: [], ...o });
  it('yksi kortti kerrallaan', () => {
    expect(explainMove(kasino, k(['9C', '5D'], ['4H']), 0, { type: 'trail', cards: ['9C', '5D'] })).toEqual({ code: 'casino.oneCardAtATime' });
  });
  it('summa ei täsmää', () => {
    expect(explainMove(kasino, k(['9C'], ['4H', '3S']), 0, { type: 'capture', cards: ['9C'], take: ['4H'] })).toEqual({ code: 'casino.captureSum', params: { value: 9 } });
  });
  it('laillinen otto ja lyönti -> null', () => {
    const s = k(['9C'], ['4H', '5S']);
    expect(explainMove(kasino, s, 0, { type: 'capture', cards: ['9C'], take: sortCards(['4H', '5S']) })).toBeNull();
    expect(explainMove(kasino, s, 0, { type: 'trail', cards: ['9C'] })).toBeNull();
  });
  it('laisto: ottopakko koskee yritettyä korttia', () => {
    const l = { ...laistokasino.init({ mustCapture: false } as never, 2, 1), hands: [['9C', '5D'], ['3C']], table: ['9D'], current: 0 };
    expect(explainMove(laistokasino, l, 0, { type: 'trail', cards: ['9C'] })).toEqual({ code: 'casino.mustCapture' });
    expect(explainMove(laistokasino, l, 0, { type: 'trail', cards: ['5D'] })).toBeNull();
  });
  it('ei vuoro', () => {
    expect(explainMove(kasino, k(['9C'], ['4H']), 1, { type: 'trail', cards: ['3C'] })).toEqual({ code: 'generic.notYourTurn' });
  });
});

// ---------- Ristiseiska ----------

describe('selitys: ristiseiska', () => {
  const emptyRow = (): Row => ({ cards: [], lo: 0, hi: 0 });
  const row = (suit: Suit, lo: number, hi: number): Row => {
    const c = (r: number): Card => ('A23456789TJQK'[(r === 14 ? 1 : r) - 1] + suit) as Card;
    const cards: Card[] = [c(7)];
    for (let r = 6; r >= lo; r--) cards.push(c(r));
    for (let r = 8; r <= hi; r++) cards.push(c(r));
    return { cards, lo, hi };
  };
  const st = (hands: Card[][], rows: Partial<Record<Suit, Row>>, over: Partial<RistiseiskaState> = {}): RistiseiskaState => ({
    ...ristiseiska.init({} as never, hands.length, 5),
    hands,
    rows: { C: emptyRow(), D: emptyRow(), H: emptyRow(), S: emptyRow(), ...rows },
    turn: 0,
    started: true,
    pendingFor: null,
    ...over,
  });
  const ex = (s: RistiseiskaState, m: BaseMove & Record<string, unknown>) => explainMove(ristiseiska, s, 0, m as never);
  it('koodit', () => {
    const s = st([['8H', '7D', '3C', '2D'], ['9C']], { C: row('C', 6, 8) });
    expect(ex(s, { type: 'play', cards: ['8H'] })).toEqual({ code: 'ristiseiska.openWithSeven', params: { rowSuit: 'H' } });
    expect(ex(s, { type: 'play', cards: ['3C'] })).toEqual({ code: 'ristiseiska.nextBoth', params: { rowSuit: 'C', lowRank: '5', highRank: '9' } });
    expect(ex(s, { type: 'play', cards: ['3C', '2D'] })?.code).toBe('ristiseiska.oneCardOnly');
    expect(ex(s, { type: 'pass' })?.code).toBe('ristiseiska.mustPlay');
    expect(ex(st([['8H', '7C'], ['9C']], {}, { started: false }), { type: 'play', cards: ['8H'] })?.code).toBe('ristiseiska.firstSevenOfClubs');
    expect(ex(st([['7H', '9D'], ['9C']], { H: row('H', 6, 8) }), { type: 'play', cards: ['7H'] })?.code).toBe('ristiseiska.sevenAlreadyOpen');
    expect(ex(st([['8H', '2D'], ['9C']], { H: { cards: ['7H'], lo: 7, hi: 7 } }), { type: 'play', cards: ['8H'] })?.code).toBe('ristiseiska.sixBeforeEight');
    expect(ex(st([['AH', '2D'], ['9C']], { H: row('H', 6, 8) }), { type: 'play', cards: ['AH'] })?.code).toBe('ristiseiska.aceNotReady');
  });
});

// ---------- Seiskanvaihto ----------

describe('selitys: seiskanvaihto', () => {
  const st = (hand: Card[], top: Card, over: Partial<SeiskanvaihtoState> = {}): SeiskanvaihtoState => ({
    ...seiskanvaihto.init({} as never, 2, 1),
    hands: [hand, ['3C', '4C']],
    stock: ['2C', '3C', '4C', '5C', '6C', '8C', '9C', 'TC'],
    discard: [top],
    suit: top[1] as Suit,
    current: 0,
    draws: 0,
    idlePasses: 0,
    direction: 1,
    ...over,
  });
  const ex = (s: SeiskanvaihtoState, m: BaseMove & Record<string, unknown>) => explainMove(seiskanvaihto, s, 0, m as never);
  it('koodit', () => {
    expect(ex(st(['9C', 'KD'], '5H'), { type: 'play', cards: ['9C'] })).toEqual({ code: 'seiskanvaihto.suitOrRank', params: { currentSuit: 'H', topRank: '5' } });
    expect(ex(st(['7C', '9H'], '7H'), { type: 'seven', cards: ['7C'], suit: 'D' })?.code).toBe('seiskanvaihto.noSevenOnSeven');
    expect(ex(st(['7C', '7D', '9H'], '5H'), { type: 'seven', cards: ['7C', '7D'], suit: 'D' })?.code).toBe('seiskanvaihto.sevenAlone');
    expect(ex(st(['7C'], '5C'), { type: 'seven', cards: ['7C'], suit: 'D' })?.code).toBe('seiskanvaihto.noEndWithSeven');
    expect(ex(st(['5H', '6H', '9D'], '5C'), { type: 'play', cards: ['5H', '6H'] })?.code).toBe('seiskanvaihto.sameRankOnly');
    expect(ex(st(['9H', 'KD'], '5H'), { type: 'draw' })?.code).toBe('seiskanvaihto.drawOnlyIfNoPlay');
    expect(ex(st(['9C', 'KD'], '5H'), { type: 'pass' })?.code).toBe('seiskanvaihto.drawFirst');
    expect(ex(st(['9C', 'KD'], '5H', { draws: 3 }), { type: 'draw' })).toEqual({ code: 'seiskanvaihto.maxDraws', params: { max: 3 } });
    expect(ex(st(['9H', 'KD'], '5H'), { type: 'pass' })?.code).toBe('seiskanvaihto.passNeedsDraws');
  });
});

// ---------- Ristikontra ----------

describe('selitys: ristikontra', () => {
  const st = (hands: Card[][], over: Partial<RistikontraState> = {}): RistikontraState => ({
    ...ristikontra.init({} as never, 4, 1),
    hands,
    trick: [],
    turn: 0,
    ...over,
  });
  const hs = (h0: Card[]): Card[][] => [h0, ['3C', '4C'], ['3D', '4D'], ['3H', '4H']];
  const ex = (s: RistikontraState, m: BaseMove & Record<string, unknown>) => explainMove(ristikontra, s, 0, m as never);
  it('toinen punainen kurko', () => {
    const s = st(hs(['KD', '5C']), { tricks: [{ winner: 1, cards: ['KH', '2C', '3C', '4C'] }] });
    expect(ex(s, { type: 'play', cards: ['KD'] })).toEqual({ code: 'ristikontra.redKing', params: { count: 2 } });
    expect(ex(s, { type: 'tryRedKing', cards: ['KD'] })).toBeNull(); // yritys on laillinen kerran
    expect(ex({ ...s, redKingTried: true }, { type: 'tryRedKing', cards: ['KD'] })?.code).toBe('ristikontra.redKing');
  });
  it('neljäs kuningas ja saman numeron aloitus', () => {
    const s = st(hs(['KS', '5C']), { tricks: [{ winner: 1, cards: ['KH', 'KD', 'KC', '4C'] }] });
    expect(ex(s, { type: 'play', cards: ['KS'] })?.code).toBe('ristikontra.fourthKing');
    const r = st(hs(['5C', '9D']), { streak: { rank: 5, count: 3 } });
    expect(ex(r, { type: 'play', cards: ['5C'] })).toEqual({ code: 'ristikontra.sameRankLead', params: { cardRank: '5', max: 3 } });
    expect(ex(r, { type: 'play', cards: ['9D'] })).toBeNull();
  });
  it('pakka tyhjä ja useita kortteja', () => {
    expect(ex(st(hs(['5C', '9D']), { deck: [] }), { type: 'playFromDeck' })?.code).toBe('ristikontra.deckEmpty');
    expect(ex(st(hs(['5C', '9D'])), { type: 'play', cards: ['5C', '9D'] })?.code).toBe('ristikontra.oneCardOnly');
  });
});

// ---------- Marjapussi ----------

describe('selitys: marjapussi', () => {
  const st = (hands: Card[][], over: Partial<MarjapussiState> = {}): MarjapussiState => {
    const base = marjapussi.init(resolveConfig(marjapussiConfigSchema, {}), 4, 1);
    return { ...base, hands, leader: 0, turn: 0, stage: 'lead', acted: true, plays: [], trump: null, mustLead: null, declared: [], ...over };
  };
  const h = (a: Card[]): Card[][] => [a, ['3C'], ['3D'], ['3H']];
  const ex = (s: MarjapussiState, m: BaseMove & Record<string, unknown>) => explainMove(marjapussi, s, s.turn, m as never);
  it('aloituspakot', () => {
    expect(ex(st(h(['AC', '9D'])), { type: 'play', cards: ['9D'] })?.code).toBe('marjapussi.aceLead');
    expect(ex(st(h(['9S', '9D'])), { type: 'play', cards: ['9D'] })?.code).toBe('marjapussi.spadeLead');
    expect(ex(st(h(['9S', '9D']), { mustLead: 'D', trump: 'H' }), { type: 'play', cards: ['9S'] })).toEqual({ code: 'marjapussi.mustLeadSuit', params: { cardSuit: 'D' } });
  });
  it('tikin pelaaminen: maa, ylitys, valtti', () => {
    const base = { stage: 'play' as const, turn: 1, leader: 0, plays: [{ player: 0, card: 'QH' as Card }] };
    const hands = (a: Card[]): Card[][] => [['3C'], a, ['3D'], ['3H']];
    expect(ex(st(hands(['5H', 'AS']), base), { type: 'play', cards: ['AS'] })).toEqual({ code: 'marjapussi.followSuit', params: { cardSuit: 'H' } });
    expect(ex(st(hands(['5H', 'KH']), base), { type: 'play', cards: ['5H'] })?.code).toBe('marjapussi.mustOvertake');
    expect(ex(st(hands(['AS', '5C']), { ...base, trump: 'S' }), { type: 'play', cards: ['5C'] })).toEqual({ code: 'marjapussi.mustTrump', params: { cardSuit: 'S' } });
  });
  it('ilmoitukset ja vastaus', () => {
    expect(ex(st(h(['KH', 'QH', '9D']), { acted: true }), { type: 'declare', suit: 'H' })?.code).toBe('marjapussi.oneActionPerTrick');
    expect(ex(st(h(['9H', '9D']), { acted: false }), { type: 'declare', suit: 'H' })?.code).toBe('marjapussi.noMarriage');
    expect(ex(st(h(['9H', '9D']), { acted: false, stage: 'play', turn: 1, plays: [{ player: 0, card: '9C' }] }), { type: 'declare', suit: 'H' })?.code).toBe('marjapussi.leaderOnly');
    expect(ex(st(h(['9H', '9D']), { stage: 'answer', ask: { kind: 'whole' } }), { type: 'play', cards: ['9H'] })?.code).toBe('marjapussi.mustAnswer');
  });
});

// ---------- Ramina ----------

describe('selitys: ramina', () => {
  const rm = (o: Partial<RaminaState>, cfg: object = {}): RaminaState => ({ ...ramina.init(resolveConfig(ramina.configSchema, cfg), 3, 7), ...o });
  const tricks = (hand: Card[], trick: { player: number; card: Card }[], trumpCard: Card, cfg: object = {}): RaminaState => {
    const s = rm({ stage: 'tricks', stock: [], trumpInStock: false, trumpCard, trick, turn: 1, decisions: ['play', 'play', 'play'], tricksWon: [0, 0, 0] }, cfg);
    s.hands = [['3C'], hand, ['3D']];
    return s;
  };
  const ex = (s: RaminaState, m: BaseMove & Record<string, unknown>) => explainMove(ramina, s, s.turn, m as never);
  it('tikkivaihe', () => {
    const t = [{ player: 0, card: '5H' as Card }];
    expect(ex(tricks(['AS', '2H'], t, '6D'), { type: 'card', cards: ['AS'] })).toEqual({ code: 'ramina.followSuit', params: { cardSuit: 'H' } });
    expect(ex(tricks(['AS', '2D'], t, '6D'), { type: 'card', cards: ['AS'] })).toEqual({ code: 'ramina.mustTrump', params: { cardSuit: 'D' } });
    expect(ex(tricks(['3H', '9H'], t, '6D', { mustOvertake: true }), { type: 'card', cards: ['3H'] })?.code).toBe('ramina.mustOvertake');
    expect(ex(tricks(['3H', '9H'], t, '6D'), { type: 'play' })?.code).toBe('ramina.tricksPhase');
  });
  it('osallistumis- ja vaihtovaihe', () => {
    const p = rm({});
    expect(p.stage).toBe('participation');
    expect(ex(p, { type: 'card', cards: ['3C'] })?.code).toBe('ramina.decideFirst');
    expect(ex({ ...p, scores: p.scores.map(() => 9) }, { type: 'rest' })?.code).toBe('ramina.noRestAt9');
    const e = { ...p, stage: 'exchange' as const };
    expect(ex(e, { type: 'rest' })?.code).toBe('ramina.exchangeFirst');
    expect(ex(e, { type: 'exchange', cards: e.hands[e.turn].slice(0, 5) })?.code).toBe('ramina.maxExchange');
  });
});

// ---------- Yleiset ----------

describe('selitys: yleiset koodit ja katalogi', () => {
  it('peli päättynyt, virheellinen siirto, fallback', () => {
    const s = ps({ hands: [['5C'], ['6C']] });
    expect(explainMove(paskahousu, { ...s, phase: 'finished' }, 0, pplay('5C'))).toEqual({ code: 'generic.finished' });
    expect(explainMove(paskahousu, s, 0, 5 as never)).toEqual({ code: 'generic.invalid' });
    expect(explainMove(paskahousu, s, 0, { type: 'play', cards: ['KS'] })?.code).toBeTruthy(); // kortti, jota ei ole kädessä
    expect(explainMove(paskahousu, s, 0, { type: 'play', cards: ['KS'] })).toEqual({ code: 'generic.illegal' });
    expect(explainMove(paskahousu, s, 0, { type: 'play' } as never)).toEqual({ code: 'generic.illegal' });
  });

  it('jokaisella lähdekoodista löytyvällä koodilla on fi- ja en-teksti', () => {
    const dir = new URL('../../src/games/', import.meta.url);
    const codes = new Set<string>();
    for (const f of readdirSync(dir)) {
      const src = readFileSync(new URL(f, dir), 'utf8');
      for (const m of src.matchAll(/code: '([a-zA-Z]+\.[a-zA-Z]+)'/g)) codes.add(m[1]);
    }
    for (const c of ['generic.illegal', 'generic.notYourTurn', 'generic.finished', 'generic.invalid']) codes.add(c);
    expect(codes.size).toBeGreaterThan(70);
    for (const code of codes) {
      for (const dict of [ENG_FI as Record<string, string>, ENG_EN]) {
        const key = `eng.rule.${code}`;
        expect(key in dict || `${key}.other` in dict, `${key} puuttuu`).toBe(true);
      }
    }
  });

  it('opas löytyy kaikille peleille ja kielille', () => {
    for (const g of GAMES) {
      for (const dict of [ENG_FI as Record<string, string>, ENG_EN]) {
        const t = dict[`eng.guide.${g.id}`];
        expect(t, g.id).toBeTruthy();
        expect(t.split('\n').length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('ruleMsg tuottaa avaimen ja renderöi molemmilla kielillä ilman jäännöspaikkamerkkejä', () => {
    const r = { code: 'paskahousu.lowerRank', params: { topRank: 'K', cardRank: '5' } };
    expect(ruleMsg(r)).toEqual({ key: 'eng.rule.paskahousu.lowerRank', params: { topRank: 'K', cardRank: '5' } });
    expect(renderMsg(ruleMsg(r), 'fi')).toContain('kuningas');
    expect(renderMsg(ruleMsg(r), 'en')).toContain('king');
    expect(renderMsg(ruleMsg({ code: 'ristikontra.redKing', params: { count: 2 } }), 'en')).toContain('at most 2');
  });
});

// ---------- Satunnaispelit: kaikki laittomat yritykset selitetään, eikä selitys riipu muiden käsistä ----------

function attempts(game: GameModule, state: { hands?: Card[][] }, player: number): BaseMove[] {
  const hand = state.hands?.[player] ?? [];
  const types = new Set<string>(game.legalMoves(state, player).map((m) => m.type));
  for (const t of ['play', 'card', 'trail', 'capture', 'seven', 'playTable', 'pickUp', 'draw', 'pass', 'tryDeck']) types.add(t);
  const out: BaseMove[] = [];
  for (const t of types) {
    out.push({ type: t });
    for (const c of hand) {
      out.push({ type: t, cards: [c] });
      out.push({ type: t, cards: [c], take: [] } as BaseMove);
      out.push({ type: t, cards: [c], suit: 'H' } as BaseMove);
    }
    if (hand.length >= 2) out.push({ type: t, cards: [hand[0], hand[1]] });
  }
  return out;
}

describe('selitys: satunnaispelit', () => {
  const configs: Record<string, object[]> = {
    paskahousu: [{}, { faceDownTableCards: true }, { bluffMode: 'valepaska' }],
    kasino: [{}, { buildingCasino: true }],
    laistokasino: [{}, { mustCapture: true }],
  };
  for (const game of GAMES) {
    it(`${game.id}: jokainen laiton yritys saa sääntökoodin, joka ei riipu muiden korteista`, () => {
      for (const config of configs[game.id] ?? [{}]) {
        const n = game.id === 'ristikontra' ? 4 : Math.max(game.minPlayers, 3);
        for (let seed = 1; seed <= 3; seed++) {
          let state = game.init(resolveConfig(game.configSchema, config), Math.min(n, game.maxPlayers), seed);
          let r = seedRng(seed + 100);
          for (let step = 0; step < 120 && state.phase === 'playing'; step++) {
            const active = game.activePlayers(state)[0];
            const hands = (state as unknown as { hands?: Card[][] }).hands;
            for (const m of attempts(game, state as never, active)) {
              const listed = game.legalMoves(state, active).some((x) => canonicalJson(x) === canonicalJson(m));
              // Otoksen luetteleva peli (Tractor): laillinen on myös matchMoven hyväksymä siirto. Muilla peleillä vain lista.
              const legal = listed || (game.matchMove?.(state, active, m) ?? null) !== null;
              const code = explainMove(game, state, active, m);
              expect(code === null, `${game.id}: ${canonicalJson(m)}`).toBe(legal);
              if (!code) continue;
              for (const lang of ['fi', 'en'] as const) expect(renderMsg(ruleMsg(code), lang), canonicalJson(code)).not.toMatch(/\{\w+\}|eng\.rule/);
              // Piilotieto: vaihda muiden pelaajien kädet keskenään -> sama selitys (vain kun kätten koot, jotka ovat julkisia, säilyvät).
              if (hands && hands.length > 2 && hands.every((h) => h.length === hands[0].length)) {
                const others = hands.map((_, i) => i).filter((i) => i !== active);
                const rotated = hands.map((h, i) => (i === active ? h : hands[others[(others.indexOf(i) + 1) % others.length]]));
                const swapped = { ...(state as object), hands: rotated };
                expect(explainMove(game, swapped as never, active, m), `${game.id} vuoto: ${canonicalJson(m)}`).toEqual(code);
              }
            }
            const moves = game.legalMoves(state, active);
            const pick = randomInt(r, moves.length);
            r = pick.state;
            state = game.apply(state, active, moves[pick.value]).state;
          }
        }
      }
    }, 60000);
  }
});

void standardDeck;
