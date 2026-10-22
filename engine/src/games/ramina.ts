// Ramina: valttipeli 2–8 pelaajalle. Jokaisessa jaossa kukin päättää pelaako vai huilaako,
// pelaavat vaihtavat kortteja ja pelataan viisi tikkiä (8 pelaajalla neljä). Tikistä saa pisteen,
// ensimmäinen 10 pisteeseen voittaa heti ja saa potin. Pelimerkit ovat vain pisteitä, ei rahaa.
//
// Tulkinnat:
// - Pistetilanne säilyy jaosta toiseen; peli päättyy heti kun joku saa 10 pistettä (kesken jaon).
//   Voittaja saa potin. Ilman tikkiä jäänyt pelannut "palaa": pisteet nollaan ja 1 merkki pottiin
//   (käsitellään jaon lopussa). Pelimerkit saavat mennä negatiivisiksi (kirjanpito, ei konkurssia).
// - Pelaava maksaa 1 merkin pottiin heti päätöksen yhteydessä (chipsMode "pot"; "none" = ei merkkejä).
// - Jakaja vaihtuu vasemmalle jokaisen jaon (myös tyhjän jaon) jälkeen; ensimmäinen jakaja on paikka 0.
//   Etukäsi on jakajan vasemmalla puolella (paikka dealer+1), pelijärjestys kasvava paikkanumero.
// - Huilaaja heittää korttinsa pois (kortit hylkypinoon). Huilata ei saa 9 pisteessä (noRestAt9) eikä
//   sen jälkeen kun on jo huilannut maxConsecutiveRests jaoa peräkkäin. Pelaaminen on aina sallittua.
// - Jos kaikki huilaavat, jako mitätöidään ja jakaja vaihtuu (huilauslaskurit kasvavat, joten
//   ketjun on pakko päättyä). Jos vain yksi pelaa, hän saa 1 pisteen ilman tikkejä ja maksaa osallistumisensa;
//   vastustajia ei ole, joten palamista ei tule.
// - Valttikortti on pakan alimpana (näkyvissä). dealerKeepsTrumpCard: jos jakaja pelaa ja valttikortti on
//   yhä pakassa, hän ottaa sen käteensä vaihtovuorollaan ja hylkää vähintään yhden kortin (6 kortista
//   takaisin 5:een: hylkää k, nostaa k-1). Jos valttikortti on jo nostettu, vaihto on tavallinen.
//   Ilman asetusta valttikortti on pakan viimeinen kortti ja nostetaan tavallisesti.
// - Vaihto: jokainen pelaaja vuorollaan hylkää 0..maxExchange korttia ja nostaa saman verran. Pakan koko
//   rajaa vaihdettavien määrän (ei vaihtoa yli pakan jäljellä olevien korttien).
// - Tikit: maantunnustus, jos ei voi seurata niin valttipakko, muuten mikä tahansa. Ässä on korkein.
//   mustOvertake: jos voi (sallituista korteista) ylittää tikin tilanteen, on ylitettävä.
// - Tikin voittaa korkein valtti tai muuten korkein lähtömaan kortti; voittaja ajaa seuraavan.
// - Turvaraja: jos peli ei ole päättynyt 100 jaon jälkeen (ei käytännössä tapahdu), se päättyy ja
//   korkeimman pistemäärän pelaajat (tasatilanteessa kaikki) voittavat; pot jaetaan tasan.

import type { Card, Suit } from '../core/cards.ts';
import { removeCards, rankOf, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import type { Msg } from '../core/msg.ts';
import { finishedStatus, labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
import { requireLegal } from '../core/moves.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type { Seed } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseMove,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  RuleCode,
  PlayerIndex,
  PlayerView,
  Viewer,
} from '../core/types.ts';

export interface RaminaConfig {
  maxExchange: number;
  noRestAt9: boolean;
  maxConsecutiveRests: number;
  mustOvertake: boolean;
  dealerKeepsTrumpCard: boolean;
  chipsMode: string;
  startChips: number;
}

export type RaminaStage = 'participation' | 'exchange' | 'tricks';
export type Decision = 'play' | 'rest';

export interface RaminaState extends BaseState<RaminaConfig> {
  stage: RaminaStage;
  /** Jakokierros (1 = ensimmäinen). */
  deal: number;
  dealer: PlayerIndex;
  turn: PlayerIndex;
  hands: Card[][];
  /** Nostopakka; valttikortti on alimpana (viimeisenä), jos trumpInStock. */
  stock: Card[];
  discards: Card[];
  /** Voitetut tikit. */
  won: Card[];
  trumpCard: Card;
  trumpInStock: boolean;
  decisions: (Decision | null)[];
  /** Käynnissä oleva tikki pelijärjestyksessä. */
  trick: { player: PlayerIndex; card: Card }[];
  tricksWon: number[];
  scores: number[];
  chips: number[];
  pot: number;
  restStreak: number[];
}

export type RaminaMove =
  | { type: 'play' }
  | { type: 'rest' }
  | { type: 'exchange'; cards: Card[] }
  | { type: 'card'; cards: Card[] };

export interface RaminaView extends BaseView {
  stage: RaminaStage;
  deal: number;
  dealer: PlayerIndex;
  trumpSuit: Suit;
  trumpCard: Card;
  pot: number;
  chips: number[];
  trick: { player: PlayerIndex; card: Card }[];
}

const WIN_SCORE = 10;
const MAX_DEALS = 100;

const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    maxExchange: {
      type: 'integer',
      title: 'Suurin vaihto',
      titleEn: 'Maximum exchange',
      description: 'Montako korttia enintään saa vaihtaa.',
      descriptionEn: 'The maximum number of cards that can be exchanged.',
      default: 4,
      enum: [4, 5],
      enumTitles: ['4 korttia', '5 korttia'],
      enumTitlesEn: ['4 cards', '5 cards'],
    },
    noRestAt9: {
      type: 'boolean',
      title: 'Ei huilausta 9 pisteessä',
      titleEn: 'No resting at 9 points',
      description: '9 pistettä saanut on pakko pelata.',
      descriptionEn: 'A player on 9 points must play.',
      default: true,
    },
    maxConsecutiveRests: {
      type: 'integer',
      title: 'Huilauksia peräkkäin enintään',
      titleEn: 'Maximum consecutive rests',
      description: 'Näin monen huilatun jaon jälkeen on pakko pelata.',
      descriptionEn: 'After this many rested deals in a row you must play.',
      default: 2,
      minimum: 1,
      maximum: 8,
    },
    mustOvertake: {
      type: 'boolean',
      title: 'Ylimenopakko',
      titleEn: 'Forced overtake',
      description: 'Jos voit ylittää tikin korkeimman kortin, sinun on ylitettävä.',
      descriptionEn: 'If you can beat the highest card of the trick, you must.',
      default: false,
    },
    dealerKeepsTrumpCard: {
      type: 'boolean',
      title: 'Jakaja saa pitää valttikortin',
      titleEn: 'Dealer may keep the trump card',
      description: 'Pelaava jakaja ottaa valttikortin käteensä ja hylkää tilalle vähintään yhden kortin.',
      descriptionEn: 'A playing dealer takes the trump card into their hand and discards at least one card in its place.',
      default: true,
    },
    chipsMode: {
      type: 'string',
      title: 'Pelimerkit',
      titleEn: 'Chips',
      description: 'Vain pistelaskua varten, ei oikeaa rahaa.',
      descriptionEn: 'For score keeping only, no real money.',
      default: 'pot',
      enum: ['pot', 'none'],
      enumTitles: ['Osallistuminen pottiin', 'Ei pelimerkkejä'],
      enumTitlesEn: ['Ante into the pot', 'No chips'],
    },
    startChips: {
      type: 'integer',
      title: 'Alkumerkit',
      titleEn: 'Starting chips',
      description: 'Pelimerkkien alkusaldo kullekin pelaajalle.',
      descriptionEn: 'Starting chip balance for each player.',
      default: 20,
      minimum: 0,
      maximum: 1000,
    },
  },
};

const presets: ConfigPreset<RaminaConfig>[] = [
  { id: 'traditional', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
  { id: 'overtake', name: 'Ylimenopakolla', nameEn: 'Forced overtake', config: { mustOvertake: true } },
  { id: 'big-exchange', name: 'Vaihto 5, ei jakajan etua', nameEn: 'Exchange 5, no dealer advantage', config: { maxExchange: 5, dealerKeepsTrumpCard: false } },
];

// ---------- Apufunktiot ----------

function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

function value(c: Card): number {
  const r = rankOf(c);
  return r === 1 ? 14 : r;
}

function handSizeFor(n: number): number {
  return n >= 8 ? 4 : 5;
}

/** Pelijärjestys etukädestä jakajaan. */
function seatOrder(s: Pick<RaminaState, 'dealer' | 'numPlayers'>): PlayerIndex[] {
  const out: PlayerIndex[] = [];
  for (let i = 1; i <= s.numPlayers; i++) out.push((s.dealer + i) % s.numPlayers);
  return out;
}

function participants(s: RaminaState): PlayerIndex[] {
  return seatOrder(s).filter((p) => s.decisions[p] === 'play');
}

function nextIn(list: PlayerIndex[], p: PlayerIndex): PlayerIndex | null {
  const i = list.indexOf(p);
  return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
}

/** Ylittääkö kortti c tikin tämänhetkisen voittajakortin. */
function beats(c: Card, best: Card, trump: Suit): boolean {
  if (suitOf(c) === suitOf(best)) return value(c) > value(best);
  return suitOf(c) === trump;
}

function currentBest(trick: { card: Card }[], trump: Suit): Card {
  let best = trick[0].card;
  for (const t of trick.slice(1)) if (beats(t.card, best, trump)) best = t.card;
  return best;
}

function legalCards(hand: Card[], trick: { card: Card }[], trump: Suit, mustOvertake: boolean): Card[] {
  if (trick.length === 0) return sortCards(hand);
  const led = suitOf(trick[0].card);
  const follow = hand.filter((c) => suitOf(c) === led);
  const trumps = hand.filter((c) => suitOf(c) === trump);
  let cand = follow.length > 0 ? follow : trumps.length > 0 ? trumps : hand;
  if (mustOvertake) {
    const best = currentBest(trick, trump);
    const over = cand.filter((c) => beats(c, best, trump));
    if (over.length > 0) cand = over;
  }
  return sortCards(cand);
}

function combinations(pool: Card[], lo: number, hi: number): Card[][] {
  const out: Card[][] = [];
  const rec = (start: number, cur: Card[]): void => {
    if (cur.length >= lo) out.push([...cur]);
    if (cur.length >= hi) return;
    for (let i = start; i < pool.length; i++) {
      cur.push(pool[i]);
      rec(i + 1, cur);
      cur.pop();
    }
  };
  rec(0, []);
  return out;
}

function dealerTakesTrump(s: RaminaState, p: PlayerIndex): boolean {
  return s.config.dealerKeepsTrumpCard && s.trumpInStock && p === s.dealer && s.stage === 'exchange';
}

function canRest(s: RaminaState, p: PlayerIndex): boolean {
  if (s.config.noRestAt9 && s.scores[p] >= WIN_SCORE - 1) return false;
  return s.restStreak[p] < s.config.maxConsecutiveRests;
}

function trumpSuit(s: RaminaState): Suit {
  return suitOf(s.trumpCard);
}

// ---------- Jaon kulku (muuttavat kloonattua tilaa) ----------

function startDeal(s: RaminaState, events: GameEvent[]): void {
  if (s.deal >= MAX_DEALS) {
    finishByCap(s, events);
    return;
  }
  s.deal += 1;
  const n = s.numPlayers;
  const size = handSizeFor(n);
  const sh = shuffle(standardDeck(), s.rng);
  s.rng = sh.state;
  const deck = sh.items;
  s.hands = [];
  for (let p = 0; p < n; p++) s.hands.push(sortCards(deck.slice(p * size, (p + 1) * size)));
  const rest = deck.slice(n * size);
  s.trumpCard = rest[0];
  s.stock = [...rest.slice(1), rest[0]];
  s.trumpInStock = true;
  s.discards = [];
  s.won = [];
  s.trick = [];
  s.decisions = Array.from({ length: n }, () => null);
  s.tricksWon = Array.from({ length: n }, () => 0);
  s.stage = 'participation';
  s.turn = seatOrder(s)[0];
  events.push({ type: 'deal', dealer: s.dealer, deal: s.deal });
  events.push({ type: 'trump', card: s.trumpCard, suit: trumpSuit(s) });
}

function nextDeal(s: RaminaState, events: GameEvent[]): void {
  // Kaikki kortit pakkaan: startDeal sekoittaa tuoreen pakan.
  s.dealer = (s.dealer + 1) % s.numPlayers;
  startDeal(s, events);
}

function payPot(s: RaminaState, p: PlayerIndex, events: GameEvent[], why: 'burn' | 'ante'): void {
  if (s.config.chipsMode !== 'pot') return;
  s.chips[p] -= 1;
  s.pot += 1;
  const reasonMsg = msg(`eng.ramina.reason.${why}`);
  events.push({ type: 'chip', player: p, amount: -1, reason: renderMsg(reasonMsg), reasonMsg, pot: s.pot });
}

function finish(s: RaminaState, winners: PlayerIndex[], summary: { summary: string; summaryMsg: Msg }): void {
  if (s.config.chipsMode === 'pot' && s.pot > 0 && winners.length > 0) {
    const share = Math.floor(s.pot / winners.length);
    for (const w of winners) s.chips[w] += share;
    s.pot -= share * winners.length;
  }
  s.phase = 'finished';
  s.result = {
    winners,
    losers: [],
    scores: [...s.scores],
    ...summary,
    details: { chips: [...s.chips], pot: s.pot, deals: s.deal },
  };
}

function winByScore(s: RaminaState, p: PlayerIndex, events: GameEvent[]): void {
  const pot = s.pot;
  finish(
    s,
    [p],
    s.config.chipsMode === 'pot'
      ? summaryOf('eng.ramina.result.winPot', { seat: p + 1, score: WIN_SCORE, pot })
      : summaryOf('eng.ramina.result.win', { seat: p + 1, score: WIN_SCORE }),
  );
  events.push({ type: 'win', player: p, pot });
}

function finishByCap(s: RaminaState, events: GameEvent[]): void {
  const best = Math.max(...s.scores);
  const winners = s.scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  finish(s, winners, summaryOf('eng.ramina.result.capped', { deals: MAX_DEALS, best }));
  events.push({ type: 'win', player: winners[0], capped: true });
}

function resolveParticipation(s: RaminaState, events: GameEvent[]): void {
  const players = participants(s);
  // Huilaajat heittävät korttinsa pois.
  for (let p = 0; p < s.numPlayers; p++) {
    if (s.decisions[p] === 'rest') {
      s.discards.push(...s.hands[p]);
      s.hands[p] = [];
    }
  }
  if (players.length === 0) {
    events.push({ type: 'voidDeal' });
    nextDeal(s, events);
    return;
  }
  if (players.length === 1) {
    const p = players[0];
    s.discards.push(...s.hands[p]);
    s.hands[p] = [];
    s.scores[p] += 1;
    events.push({ type: 'lonePlayer', player: p, score: s.scores[p] });
    if (s.scores[p] >= WIN_SCORE) winByScore(s, p, events);
    else nextDeal(s, events);
    return;
  }
  s.stage = 'exchange';
  s.turn = players[0];
}

function startTricks(s: RaminaState): void {
  s.stage = 'tricks';
  s.trick = [];
  s.turn = participants(s)[0];
}

function endDeal(s: RaminaState, events: GameEvent[]): void {
  for (const p of participants(s)) {
    if (s.tricksWon[p] === 0) {
      events.push({ type: 'burn', player: p, lostScore: s.scores[p] });
      s.scores[p] = 0;
      payPot(s, p, events, 'burn');
    }
  }
  nextDeal(s, events);
}

// ---------- Moduuli ----------

function legalMoves(s: RaminaState, player: PlayerIndex): RaminaMove[] {
  if (s.phase !== 'playing' || s.turn !== player) return [];
  if (s.stage === 'participation') {
    const out: RaminaMove[] = [{ type: 'play' }];
    if (canRest(s, player)) out.push({ type: 'rest' });
    return out;
  }
  if (s.stage === 'exchange') {
    const takes = dealerTakesTrump(s, player);
    const pool = sortCards(takes ? [...s.hands[player], s.trumpCard] : s.hands[player]);
    const hi = Math.min(s.config.maxExchange, pool.length, s.stock.length);
    const lo = takes ? 1 : 0;
    return combinations(pool, lo, hi).map((cards) => ({ type: 'exchange', cards }));
  }
  return legalCards(s.hands[player], s.trick, trumpSuit(s), s.config.mustOvertake).map((c) => ({
    type: 'card',
    cards: [c],
  }));
}

// ---------- Laittoman siirron selitys (sääntökoodit eng.rule.ramina.*) ----------

function explainIllegal(s: RaminaState, player: PlayerIndex, move: RaminaMove): RuleCode | null {
  if (s.stage === 'participation') {
    if (move.type === 'rest') {
      if (s.config.noRestAt9 && s.scores[player] >= WIN_SCORE - 1) return { code: 'ramina.noRestAt9' };
      return { code: 'ramina.maxRests', params: { count: s.config.maxConsecutiveRests } };
    }
    return { code: 'ramina.decideFirst' };
  }
  if (s.stage === 'exchange') {
    if (move.type !== 'exchange') return { code: 'ramina.exchangeFirst' };
    const cards = move.cards;
    if (!Array.isArray(cards)) return null;
    const takes = dealerTakesTrump(s, player);
    if (takes && cards.length === 0) return { code: 'ramina.dealerMustDiscard' };
    const hi = Math.min(s.config.maxExchange, s.stock.length);
    if (cards.length > hi) return { code: 'ramina.maxExchange', params: { count: hi } };
    return null;
  }
  if (move.type !== 'card') return { code: 'ramina.tricksPhase' };
  const cards = move.cards;
  if (!Array.isArray(cards) || cards.length === 0) return null;
  if (cards.length > 1) return { code: 'ramina.oneCardOnly' };
  const c = cards[0];
  const hand = s.hands[player];
  if (!hand.includes(c) || s.trick.length === 0) return null;
  const trump = trumpSuit(s);
  const led = suitOf(s.trick[0].card);
  const follow = hand.filter((x) => suitOf(x) === led);
  if (follow.length > 0 && suitOf(c) !== led) return { code: 'ramina.followSuit', params: { cardSuit: led } };
  if (follow.length === 0 && hand.some((x) => suitOf(x) === trump) && suitOf(c) !== trump) return { code: 'ramina.mustTrump', params: { cardSuit: trump } };
  if (s.config.mustOvertake) return { code: 'ramina.mustOvertake' };
  return null;
}

function applyMove(state: RaminaState, player: PlayerIndex, move: RaminaMove): ApplyResult<RaminaState> {
  const s = clone(state);
  const events: GameEvent[] = [];

  if (s.stage === 'participation') {
    if (move.type === 'play') {
      s.decisions[player] = 'play';
      s.restStreak[player] = 0;
      payPot(s, player, events, 'ante');
    } else {
      s.decisions[player] = 'rest';
      s.restStreak[player] += 1;
    }
    events.push({ type: 'decision', player, decision: s.decisions[player] });
    const nxt = seatOrder(s).find((p) => s.decisions[p] === null);
    if (nxt === undefined) resolveParticipation(s, events);
    else s.turn = nxt;
  } else if (s.stage === 'exchange') {
    const cards = (move as { cards: Card[] }).cards;
    const takes = dealerTakesTrump(s, player);
    let hand = [...s.hands[player]];
    if (takes) {
      hand.push(s.trumpCard);
      s.stock.pop();
      s.trumpInStock = false;
      events.push({ type: 'takeTrump', player, card: s.trumpCard });
    }
    hand = removeCards(hand, cards);
    s.discards.push(...cards);
    const drawn = s.stock.splice(0, cards.length - (takes ? 1 : 0));
    if (s.stock.length === 0) s.trumpInStock = false;
    s.hands[player] = sortCards([...hand, ...drawn]);
    events.push({ type: 'exchange', player, count: cards.length });
    if (drawn.length > 0) {
      events.push({ type: 'draw', player, cards: drawn, visibleTo: [player] });
      // Julkinen määrätapahtuma (ei kortteja), jotta muut näkevät korvaavan noston.
      events.push({ type: 'drawCount', player, count: drawn.length });
    }
    const nxt = nextIn(participants(s), player);
    if (nxt === null) startTricks(s);
    else s.turn = nxt;
  } else {
    const card = (move as { cards: Card[] }).cards[0];
    s.hands[player] = removeCards(s.hands[player], [card]);
    s.trick.push({ player, card });
    events.push({ type: 'play', player, card });
    const players = participants(s);
    if (s.trick.length < players.length) {
      s.turn = players[(players.indexOf(player) + 1) % players.length];
    } else {
      const trump = trumpSuit(s);
      const best = currentBest(s.trick, trump);
      const winner = s.trick.find((t) => t.card === best)!.player;
      const trickCards = s.trick.map((t) => t.card);
      s.won.push(...trickCards);
      s.trick = [];
      s.tricksWon[winner] += 1;
      s.scores[winner] += 1;
      events.push({ type: 'trickWon', player: winner, card: best, cards: trickCards, score: s.scores[winner] });
      if (s.scores[winner] >= WIN_SCORE) winByScore(s, winner, events);
      else if (s.hands[winner].length === 0) endDeal(s, events);
      else s.turn = winner;
    }
  }
  return { state: s, events };
}

function stageText(s: RaminaState): { status: string; statusMsg?: Msg } {
  if (s.phase === 'finished') return finishedStatus(s.result);
  return statusOf(`eng.ramina.status.${s.stage === 'participation' ? 'participation' : s.stage === 'exchange' ? 'exchange' : 'trick'}`, {
    trumpSuit: trumpSuit(s),
    seat: s.turn + 1,
  });
}

function allCards(s: RaminaState): Card[] {
  return [
    ...s.hands.flat(),
    ...s.stock,
    ...s.discards,
    ...s.won,
    ...s.trick.map((t) => t.card),
  ];
}

function moveMsg(move: RaminaMove): Msg {
  switch (move.type) {
    case 'play':
      return msg('eng.ramina.move.play');
    case 'rest':
      return msg('eng.ramina.move.rest');
    case 'exchange':
      return move.cards.length === 0
        ? msg('eng.ramina.move.noExchange')
        : msg('eng.ramina.move.exchange', { count: move.cards.length, exchangeCards: move.cards.join(',') });
    default:
      return msg('eng.ramina.move.playCard', { moveCard: move.cards[0] });
  }
}

export const ramina: GameModule<RaminaConfig, RaminaState, RaminaMove, RaminaView> = {
  id: 'ramina',
  name: 'Ramina',
  nameEn: 'Ramina',
  minPlayers: 2,
  maxPlayers: 8,
  configSchema,
  presets,

  fullDeck() {
    return standardDeck();
  },

  initialDealer: () => 0,

  init(partialConfig, numPlayers, seed: Seed, dealer?: PlayerIndex) {
    checkPlayerCount(ramina, numPlayers);
    const config = resolveConfig<RaminaConfig>(configSchema, partialConfig);
    const n = numPlayers;
    const startChips = config.chipsMode === 'pot' ? config.startChips : 0;
    const s: RaminaState = {
      game: 'ramina',
      config,
      numPlayers: n,
      rng: seedRng(seed),
      phase: 'playing',
      result: null,
      stage: 'participation',
      deal: 0,
      dealer: dealer ?? 0,
      turn: 0,
      hands: [],
      stock: [],
      discards: [],
      won: [],
      trumpCard: 'AS',
      trumpInStock: true,
      decisions: [],
      trick: [],
      tricksWon: [],
      scores: Array.from({ length: n }, () => 0),
      chips: Array.from({ length: n }, () => startChips),
      pot: 0,
      restStreak: Array.from({ length: n }, () => 0),
    };
    startDeal(s, []);
    return s;
  },

  activePlayers(s) {
    return s.phase === 'playing' ? [s.turn] : [];
  },

  legalMoves,

  explainIllegal,
  apply(s, player, move) {
    requireLegal(ramina, s, player, move);
    return applyMove(s, player, move);
  },

  view(s, viewer: Viewer): RaminaView {
    const players = s.hands.map((hand, p) => {
      const d = s.decisions[p];
      const info: Record<string, string | number | boolean> = {
        Tikit: s.tricksWon[p],
        Tila: d === 'play' ? 'pelaa' : d === 'rest' ? 'huilaa' : 'ei päättänyt',
      };
      const infoMsg: Record<string, Msg> = { Tikit: msg('eng.ramina.info.tricks'), Tila: msg('eng.ramina.info.state') };
      const stateKey = d === 'play' ? 'play' : d === 'rest' ? 'rest' : 'undecided';
      const infoValueMsg: Record<string, Msg> = { Tila: msg(`eng.ramina.info.state.${stateKey}`) };
      if (s.config.chipsMode === 'pot') {
        info.Merkit = s.chips[p];
        infoMsg.Merkit = msg('eng.ramina.info.chips');
      }
      const pv: PlayerView = { handCount: hand.length, score: s.scores[p], info, infoMsg, infoValueMsg };
      if (viewer === p) pv.hand = [...hand];
      return pv;
    });
    return {
      game: 'ramina',
      viewer,
      numPlayers: s.numPlayers,
      phase: s.phase,
      result: s.result,
      activePlayers: s.phase === 'playing' ? [s.turn] : [],
      players,
      piles: [
        { id: 'stock', ...labelOf('eng.common.pile.deck'), cards: s.trumpInStock ? [s.trumpCard] : [], count: s.stock.length },
        { id: 'trick', ...labelOf('eng.common.pile.trick'), cards: s.trick.map((t) => t.card), count: s.trick.length },
        { id: 'won', ...labelOf('eng.ramina.pile.won'), cards: [], count: s.won.length },
        { id: 'discards', ...labelOf('eng.ramina.pile.discards'), cards: [], count: s.discards.length },
      ],
      ...stageText(s),
      stage: s.stage,
      deal: s.deal,
      dealer: s.dealer,
      trumpSuit: trumpSuit(s),
      trumpCard: s.trumpCard,
      pot: s.pot,
      chips: [...s.chips],
      trick: s.trick.map((t) => ({ ...t })),
    };
  },

  allCards,

  moveLabel: (move) => renderMsg(moveMsg(move)),
  moveMsg,
};

export type { BaseMove };
