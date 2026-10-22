// Ristiseiska (seiska, kiusa, pihistys, fan-tan). 2–8 pelaajaa, 52 korttia, kaikki jaetaan
// (jako voi olla epätasainen). ♣7:n haltija aloittaa, ja ensimmäinen siirto on pakko olla ♣7.
// Jokaiselle maalle on oma rivi: seiska avaa maan, minkä jälkeen riviä jatketaan alas 6→2(A)
// ja ylös 8→K(A). Ensimmäisenä kortit pois saanut voittaa.
//
// Tulkinnat:
// - Pelaaja on aina pakotettu pelaamaan, jos hänellä on pelattava kortti (kaikilla muunnelmilla).
//   Muut seiskat voi pelata milloin tahansa (ne avaavat oman maansa rivin).
// - sixBeforeEight: seiskan jälkeen saman maan 8 voi pelata vasta, kun saman maan 6 on pelattu.
// - Viitosen ehto (aina): maan 5 on laillinen vasta, kun saman maan 6 ja 8 on molemmat pelattu.
// - Sarjan sulkeutuminen: kun maan alapää päättyy (A=1: ässä; A=14: kakkonen) alapuolen kortit
//   6…päätykortti käännetään nurin, ja kun yläpää päättyy (A=1: kuningas; A=14: ässä) yläpuolen kortit
//   8…päätykortti käännetään nurin. Siitä kertoo tapahtuma `close`. Suljetulle puolelle ei voi enää pelata
//   (päätykortti on viimeinen kortti, joten sääntö toteutuu rivin päiden kautta).
// - Ässän arvo = pöytäasetus aceEnd: low = A on 1 (OLETUS), high = A on 14, chooseFirst = ensimmäinen
//   2:n tai K:n pelaaja valitsee siirron kentällä ace (low = 1, high = 14); ennen valintaa ässää ei voi pelata.
// - Ässän pää: "low" = ässä menee kakkosen alle, "high" = kuninkaan päälle. "chooseFirst":
//   kun ensimmäinen kuningas (ylärivin pää) tai kakkonen (alarivin pää) pelataan, pelaaja
//   valitsee siirron mukana (kenttä ace), kummalle puolelle ässä tulee; valinta lukitaan koko
//   pöydälle kaikkien maiden osalta. Ässä on pelattavissa vasta, kun sen puoli on edennyt
//   kakkoseen (low) tai kuninkaaseen (high).
// - cannotPlay "pledge25": pantti kirjataan pelaajalle (25 p kerrallaan); pantit lasketaan
//   mukaan myös voittajan pisteisiin. Pantit näkyvät aina tuloksen details-kentässä, mutta
//   result.scores täytetään vain kun scoring = true.
// - cannotPlay "takeFromPrev": pelaaja ottaa satunnaisen kortin edeltäjältään (state.rng) ja
//   vuoro siirtyy; "prevGives": edeltäjä valitsee ja antaa kortin (edeltäjä on silloin
//   aktiivinen pelaaja), vuoro siirtyy sen jälkeen. Edeltäjä = istumajärjestyksessä edellinen
//   paikka. Jos edeltäjällä on vain yksi kortti, korttia ei oteta (se päättäisi hänen pelinsä
//   ilman pelaamista) ja pelaaja ohittaa vuoronsa.
// - kingOrAceFlipsAndContinue: rivin toisen pään täyttävän kortin (kuningas tai ässä/kakkonen
//   siitä päästä, joka päättää rivin puolen) pelannut jatkaa vuoroa. Jatko on vapaaehtoista
//   bonusta: jos hänellä ei ole pelattavaa, vuoro siirtyy ilman seurauksia (ei panttia, ei ottoa).
// - Pisteet (scoring): käsikorttien arvot A=1, 2–10 nimellisarvo, J=11, Q=12, K=13, plus pantit.
//   Pienempi on parempi. Voittaja on ensimmäisenä kortit pelannut riippumatta pisteistä.

import type { Card, Suit } from '../core/cards.ts';
import { rankOf, removeCards, sortCards, standardDeck, suitOf, SUITS } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import type { Msg, MsgParams } from '../core/msg.ts';
import { labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
import { requireLegal } from '../core/moves.ts';
import { randomInt, seedRng, shuffle } from '../core/rng.ts';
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
  PileView,
  PlayerIndex,
  PlayerView,
  Viewer,
} from '../core/types.ts';

export type AceEnd = 'low' | 'high';

export interface RistiseiskaConfig {
  sixBeforeEight: boolean;
  aceEnd: 'chooseFirst' | 'low' | 'high';
  cannotPlay: 'pass' | 'pledge25' | 'takeFromPrev' | 'prevGives';
  scoring: boolean;
  kingOrAceFlipsAndContinue: boolean;
}

export interface Row {
  /** Pelatut kortit pelijärjestyksessä. */
  cards: Card[];
  /** Alimman pelatun kortin arvo (7 = vain seiska, 1 = ässä alapäässä, 0 = rivi ei ole auki). */
  lo: number;
  /** Ylimmän pelatun kortin arvo (7 = vain seiska, 14 = ässä yläpäässä, 0 = ei auki). */
  hi: number;
}

export interface RistiseiskaState extends BaseState<RistiseiskaConfig> {
  hands: Card[][];
  rows: Record<Suit, Row>;
  /** Lukittu ässän pää; null = ei vielä valittu (vain chooseFirst). */
  aceEnd: AceEnd | null;
  turn: PlayerIndex;
  /** Onko ♣7 jo pelattu. */
  started: boolean;
  /** prevGives: pelaaja, joka odottaa kortin saamista (edeltäjä on aktiivinen). */
  pendingFor: PlayerIndex | null;
  /** Pantit (kerrallaan 25 p) paikoittain. */
  pledges: number[];
}

export interface RistiseiskaMove extends BaseMove {
  type: 'play' | 'pass' | 'pledge' | 'take' | 'ask' | 'give';
  cards?: Card[];
  /** Vain chooseFirst: ässän pää, jonka tämä siirto lukitsee (low = A on 1, high = A on 14). */
  ace?: AceEnd;
}

export interface RistiseiskaRowView {
  /** Onko maan seiska pöydällä. */
  open: boolean;
  seven: Card | null;
  /** Seiskan alapuolen pino pelijärjestyksessä (6, 5, … ; ässä A=1:llä); viimeinen on päällimmäinen. */
  lowCards: Card[];
  /** Seiskan yläpuolen pino pelijärjestyksessä (8, 9, … ; ässä A=14:llä); viimeinen on päällimmäinen. */
  highCards: Card[];
  /** Puoli on suljettu: sen kortit ovat nurin eikä sille voi enää pelata. */
  lowClosed: boolean;
  highClosed: boolean;
}

export interface RistiseiskaView extends BaseView {
  /** Ässän pää: low = A on 1, high = A on 14, null = ei vielä valittu. */
  aceEnd: AceEnd | null;
  /** Ässän arvo (1 | 14) tai null, jos sitä ei ole vielä valittu. */
  aceValue: 1 | 14 | null;
  /** Ässän arvo valitaan pelin aikana (aceEnd=chooseFirst) ja valinta on vielä tekemättä. */
  aceChoicePending: boolean;
  /** Maittain seiskan ala- ja yläpuolen pinot. */
  rows: Record<Suit, RistiseiskaRowView>;
  /** Antopeli: paikka, joka odottaa korttia (edeltäjä on aktiivinen). */
  pendingFor: PlayerIndex | null;
  pledges: number[];
}

export const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    sixBeforeEight: {
      type: 'boolean',
      title: 'Kutonen ennen kasia',
      titleEn: 'Six before eight',
      description: 'Seiskan jälkeen saman maan 6 pelataan ennen 8:aa.',
      descriptionEn: 'After a seven, the six of the same suit is played before the eight.',
      default: true,
    },
    aceEnd: {
      type: 'string',
      title: 'Ässän arvo',
      titleEn: 'Ace value',
      description: 'A = 1: ässä on alapään viimeinen (sulkee A–6, K sulkee 8–K). A = 14: ässä on yläpään viimeinen (sulkee 8–A, 2 sulkee 2–6). Tai ensimmäinen 2:n/K:n pelaaja valitsee.',
      descriptionEn: 'A = 1: the ace ends the low side (closes A-6, K closes 8-K). A = 14: the ace ends the high side (closes 8-A, 2 closes 2-6). Or the first player of a 2/K chooses.',
      default: 'low',
      enum: ['low', 'high', 'chooseFirst'],
      enumTitles: ['A = 1', 'A = 14', 'Valitaan pelin aikana'],
      enumTitlesEn: ['A = 1', 'A = 14', 'Chosen during the game'],
    },
    cannotPlay: {
      type: 'string',
      title: 'Kun ei voi pelata',
      titleEn: 'When unable to play',
      default: 'prevGives',
      enum: ['prevGives', 'takeFromPrev', 'pass', 'pledge25'],
      enumTitles: ['Antopeli: edeltäjä antaa kortin', 'Ottopeli: otetaan edeltäjän kädestä summittainen kortti', 'Ohitus', 'Pantti (25 p)'],
      enumTitlesEn: ['Give game: previous player gives a card', 'Take game: take a random card from the previous player', 'Pass', 'Pledge (25 pts)'],
    },
    scoring: {
      type: 'boolean',
      title: 'Pisteet',
      titleEn: 'Scoring',
      description: 'Muilta lasketaan käsikorttien arvot ja pantit.',
      descriptionEn: 'The others are scored by the values of their hand cards and pledges.',
      default: false,
    },
    kingOrAceFlipsAndContinue: {
      type: 'boolean',
      title: 'Rivin päättäjä jatkaa',
      titleEn: 'Finisher of a row continues',
      description: 'Rivin puolen päättävän kortin pelannut jatkaa vuoroa.',
      descriptionEn: 'The player who plays the card that completes a half of a row continues.',
      default: false,
    },
  },
};

export const presets: ConfigPreset<RistiseiskaConfig>[] = [
  { id: 'perinteinen', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
  { id: 'kiusa', name: 'Kiusa', nameEn: 'Kiusa', config: { cannotPlay: 'takeFromPrev' } },
  { id: 'pihistys', name: 'Pantti ja pisteet', nameEn: 'Pledge and scoring', config: { cannotPlay: 'pledge25', scoring: true } },
];

const PLEDGE = 25;

function emptyRows(): Record<Suit, Row> {
  return {
    C: { cards: [], lo: 0, hi: 0 },
    D: { cards: [], lo: 0, hi: 0 },
    H: { cards: [], lo: 0, hi: 0 },
    S: { cards: [], lo: 0, hi: 0 },
  };
}

function prevOf(state: RistiseiskaState, p: PlayerIndex): PlayerIndex {
  return (p + state.numPlayers - 1) % state.numPlayers;
}

/** Seuraava alaspäin pelattava arvo (1 = ässä) tai null. Viitonen vaatii saman maan 6:n ja 8:n. */
function nextLo(row: Row, aceEnd: AceEnd | null): number | null {
  if (row.lo === 0 || row.lo === 1) return null;
  if (row.lo === 6 && row.hi < 8) return null;
  if (row.lo > 2) return row.lo - 1;
  return aceEnd === 'low' ? 1 : null;
}

/** Suljetut puolet: alapää päättyy ässään (A=1) tai kakkoseen (A=14); yläpää kuninkaaseen (A=1) tai ässään (A=14). */
export function closedSides(row: Row, aceEnd: AceEnd | null): { low: boolean; high: boolean } {
  return {
    low: row.lo === 1 || (aceEnd === 'high' && row.lo === 2),
    high: row.hi === 14 || (aceEnd === 'low' && row.hi === 13),
  };
}

/** Rivin seiskan ala- ja yläpuolen kortit pelijärjestyksessä (viimeisin lopussa). Ässä kuuluu A=1:llä alapäähän, A=14:llä yläpäähän. */
export function sideCards(row: Row, aceEnd: AceEnd | null): { low: Card[]; high: Card[] } {
  const low: Card[] = [];
  const high: Card[] = [];
  for (const c of row.cards) {
    const r = rankOf(c);
    if (r === 7) continue;
    if (r < 7 && !(r === 1 && aceEnd !== 'low')) low.push(c);
    else high.push(c);
  }
  return { low, high };
}

/** Seuraava ylöspäin pelattava arvo (14 = ässä) tai null. */
function nextHi(row: Row, aceEnd: AceEnd | null): number | null {
  if (row.hi === 0 || row.hi === 14) return null;
  if (row.hi < 13) return row.hi + 1;
  return aceEnd === 'high' ? 14 : null;
}

function isPlayable(state: RistiseiskaState, c: Card): boolean {
  const r = rankOf(c);
  const row = state.rows[suitOf(c)];
  if (r === 7) return row.lo === 0;
  if (row.lo === 0) return false;
  const lo = nextLo(row, state.aceEnd);
  const hi = nextHi(row, state.aceEnd);
  if (r === 1) return lo === 1 || hi === 14;
  if (r < 7) return lo === r;
  if (hi !== r) return false;
  if (state.config.sixBeforeEight && r === 8 && row.lo === 7) return false;
  return true;
}

function playableCards(state: RistiseiskaState, p: PlayerIndex): Card[] {
  let cards = state.hands[p].filter((c) => isPlayable(state, c));
  if (!state.started) cards = cards.filter((c) => c === '7C');
  return cards;
}

/** Valitseeko tämä kortti ässän pään (chooseFirst, ensimmäinen K tai 2 rivin päässä)? */
function offersAceChoice(state: RistiseiskaState, c: Card): boolean {
  if (state.config.aceEnd !== 'chooseFirst' || state.aceEnd !== null) return false;
  const row = state.rows[suitOf(c)];
  const r = rankOf(c);
  return (r === 13 && row.hi === 12) || (r === 2 && row.lo === 3);
}

function handValue(c: Card): number {
  return rankOf(c);
}

function describeCannotPlayMoves(state: RistiseiskaState, p: PlayerIndex): RistiseiskaMove[] {
  switch (state.config.cannotPlay) {
    case 'pass':
      return [{ type: 'pass' }];
    case 'pledge25':
      return [{ type: 'pledge' }];
    case 'takeFromPrev':
      return state.hands[prevOf(state, p)].length >= 2 ? [{ type: 'take' }] : [{ type: 'pass' }];
    case 'prevGives':
      return state.hands[prevOf(state, p)].length >= 2 ? [{ type: 'ask' }] : [{ type: 'pass' }];
  }
}

function nextTurn(state: RistiseiskaState): PlayerIndex {
  return (state.turn + 1) % state.numPlayers;
}

function finishGame(state: RistiseiskaState, winner: PlayerIndex): RistiseiskaState {
  const totals = state.hands.map(
    (h, i) => h.reduce((s, c) => s + handValue(c), 0) + state.pledges[i] * PLEDGE,
  );
  const details: Record<string, unknown> = {
    pledges: [...state.pledges],
    handValues: state.hands.map((h) => h.reduce((s, c) => s + handValue(c), 0)),
  };
  const result: RistiseiskaState['result'] = {
    winners: [winner],
    losers: [],
    ...summaryOf('eng.ristiseiska.result.win', { seat: winner + 1 }),
    details,
  };
  if (state.config.scoring) {
    result.scores = totals;
    Object.assign(result, summaryOf('eng.ristiseiska.result.winScored', { seat: winner + 1, totals: totals.join(', ') }));
  }
  return { ...state, phase: 'finished', result };
}

function dealHands(numPlayers: number, deck: Card[]): Card[][] {
  const hands: Card[][] = Array.from({ length: numPlayers }, () => []);
  deck.forEach((c, i) => hands[i % numPlayers].push(c));
  return hands.map((h) => sortCards(h));
}

function legalMovesFor(state: RistiseiskaState, player: PlayerIndex): RistiseiskaMove[] {
  if (state.phase !== 'playing') return [];
  if (state.pendingFor !== null) {
    if (player !== prevOf(state, state.pendingFor)) return [];
    return sortCards(state.hands[player]).map((c) => ({ type: 'give', cards: [c] }));
  }
  if (player !== state.turn) return [];
  const playable = playableCards(state, player);
  if (playable.length === 0) return describeCannotPlayMoves(state, player);
  const moves: RistiseiskaMove[] = [];
  for (const c of sortCards(playable)) {
    if (offersAceChoice(state, c)) {
      moves.push({ type: 'play', cards: [c], ace: 'low' }, { type: 'play', cards: [c], ace: 'high' });
    } else {
      moves.push({ type: 'play', cards: [c] });
    }
  }
  return moves;
}

function applyPlay(state: RistiseiskaState, player: PlayerIndex, move: RistiseiskaMove): ApplyResult<RistiseiskaState> {
  const c = (move.cards as Card[])[0];
  const r = rankOf(c);
  const suit = suitOf(c);
  const events: GameEvent[] = [];
  let aceEnd = state.aceEnd;
  if (move.ace) {
    aceEnd = move.ace;
    events.push({ type: 'aceEnd', player, end: move.ace, value: move.ace === 'low' ? 1 : 14 });
  }
  const old = state.rows[suit];
  const row: Row = { cards: [...old.cards, c], lo: old.lo, hi: old.hi };
  if (r === 7) {
    row.lo = 7;
    row.hi = 7;
  } else if (r === 1) {
    if (nextLo(old, aceEnd) === 1) row.lo = 1;
    else row.hi = 14;
  } else if (r < 7) {
    row.lo = r;
  } else {
    row.hi = r;
  }
  const hands = state.hands.map((h, i) => (i === player ? removeCards(h, [c]) : h));
  let next: RistiseiskaState = {
    ...state,
    hands,
    rows: { ...state.rows, [suit]: row },
    aceEnd,
    started: true,
  };
  events.push({ type: 'play', player, card: c });
  const before = closedSides(old, state.aceEnd);
  const after = closedSides(row, aceEnd);
  const sides = sideCards(row, aceEnd);
  if (after.low && !before.low) events.push({ type: 'close', player, suit, side: 'low', cards: sides.low });
  if (after.high && !before.high) events.push({ type: 'close', player, suit, side: 'high', cards: sides.high });
  if (hands[player].length === 0) {
    events.push({ type: 'win', player });
    return { state: finishGame(next, player), events };
  }
  const completesSide = r === 1 || (r === 13 && aceEnd !== 'high') || (r === 2 && aceEnd !== 'low');
  if (state.config.kingOrAceFlipsAndContinue && completesSide) {
    if (playableCards(next, player).length > 0) {
      events.push({ type: 'continue', player });
      return { state: next, events };
    }
  }
  next = { ...next, turn: nextTurn(next) };
  return { state: next, events };
}

function applyMove(state: RistiseiskaState, player: PlayerIndex, move: RistiseiskaMove): ApplyResult<RistiseiskaState> {
  switch (move.type) {
    case 'play':
      return applyPlay(state, player, move);
    case 'pass':
      return { state: { ...state, turn: nextTurn(state) }, events: [{ type: 'pass', player }] };
    case 'pledge': {
      const pledges = state.pledges.map((n, i) => (i === player ? n + 1 : n));
      return {
        state: { ...state, pledges, turn: nextTurn(state) },
        events: [{ type: 'pledge', player, points: PLEDGE }],
      };
    }
    case 'take': {
      const prev = prevOf(state, player);
      const r = randomInt(state.rng, state.hands[prev].length);
      const taken = state.hands[prev][r.value];
      const hands = state.hands.map((h, i) => {
        if (i === prev) return removeCards(h, [taken]);
        if (i === player) return sortCards([...h, taken]);
        return h;
      });
      return {
        state: { ...state, hands, rng: r.state, turn: nextTurn(state) },
        events: [
          { type: 'take', player, from: prev },
          { type: 'takeCard', player, from: prev, card: taken, visibleTo: [player, prev] },
        ],
      };
    }
    case 'ask':
      return {
        state: { ...state, pendingFor: player },
        events: [{ type: 'ask', player, from: prevOf(state, player) }],
      };
    case 'give': {
      const receiver = state.pendingFor as PlayerIndex;
      const given = (move.cards as Card[])[0];
      const hands = state.hands.map((h, i) => {
        if (i === player) return removeCards(h, [given]);
        if (i === receiver) return sortCards([...h, given]);
        return h;
      });
      return {
        state: { ...state, hands, pendingFor: null, turn: nextTurn({ ...state, turn: receiver }) },
        events: [
          { type: 'give', player, to: receiver },
          { type: 'giveCard', player, to: receiver, card: given, visibleTo: [player, receiver] },
        ],
      };
    }
  }
}

// ---------- Laittoman siirron selitys (sääntökoodit eng.rule.ristiseiska.*) ----------

function explainIllegal(state: RistiseiskaState, player: PlayerIndex, move: RistiseiskaMove): RuleCode | null {
  if (state.pendingFor !== null) return move.type === 'give' ? null : { code: 'ristiseiska.mustGive' };
  if (move.type === 'give') return null;
  if (move.type === 'play') {
    const cards = move.cards;
    if (!Array.isArray(cards) || cards.length === 0) return null;
    if (cards.length > 1) return { code: 'ristiseiska.oneCardOnly' };
    const c = cards[0];
    if (!state.hands[player].includes(c)) return null;
    const r = rankOf(c);
    const rowSuit = suitOf(c);
    const row = state.rows[rowSuit];
    if (!state.started && c !== '7C') return { code: 'ristiseiska.firstSevenOfClubs' };
    if (r === 7) return row.lo !== 0 ? { code: 'ristiseiska.sevenAlreadyOpen', params: { rowSuit } } : null;
    if (row.lo === 0) return { code: 'ristiseiska.openWithSeven', params: { rowSuit } };
    if (state.config.sixBeforeEight && r === 8 && row.lo === 7) return { code: 'ristiseiska.sixBeforeEight', params: { rowSuit } };
    if (r === 5 && row.lo === 6 && row.hi < 8) return { code: 'ristiseiska.fiveNeedsSixAndEight', params: { rowSuit } };
    const lo = nextLo(row, state.aceEnd);
    const hi = nextHi(row, state.aceEnd);
    const ch = (v: number): string => (v === 14 || v === 1 ? 'A' : 'A23456789TJQK'[v - 1]);
    if (r === 1) return { code: state.aceEnd === null ? 'ristiseiska.aceNotChosen' : 'ristiseiska.aceNotReady' };
    if (lo !== null && hi !== null) return { code: 'ristiseiska.nextBoth', params: { rowSuit, lowRank: ch(lo), highRank: ch(hi) } };
    if (lo !== null) return { code: 'ristiseiska.nextLow', params: { rowSuit, lowRank: ch(lo) } };
    if (hi !== null) return { code: 'ristiseiska.nextHigh', params: { rowSuit, highRank: ch(hi) } };
    return { code: 'ristiseiska.rowFull', params: { rowSuit } };
  }
  // pass / pledge / take / ask: sallittu vain kun mikään kortti ei ole pelattavissa.
  if (playableCards(state, player).length > 0) return { code: 'ristiseiska.mustPlay' };
  return null;
}

function moveMsg(move: RistiseiskaMove): Msg {
  const first = (move.cards as Card[] | undefined)?.[0] ?? '';
  switch (move.type) {
    case 'play':
      if (move.ace) return msg(`eng.ristiseiska.move.play.ace${move.ace === 'low' ? 'Low' : 'High'}`, { moveCard: first });
      return msg('eng.ristiseiska.move.play', { moveCard: first });
    case 'pass':
      return msg('eng.ristiseiska.move.pass');
    case 'pledge':
      return msg('eng.ristiseiska.move.pledge', { pledge: PLEDGE });
    case 'take':
      return msg('eng.ristiseiska.move.take');
    case 'ask':
      return msg('eng.ristiseiska.move.ask');
    default:
      return msg('eng.ristiseiska.move.give', { moveCard: first });
  }
}

export const ristiseiska: GameModule<RistiseiskaConfig, RistiseiskaState, RistiseiskaMove, RistiseiskaView> = {
  id: 'ristiseiska',
  name: 'Ristiseiska',
  nameEn: 'Ristiseiska',
  minPlayers: 2,
  maxPlayers: 8,
  configSchema,
  presets,

  fullDeck(): Card[] {
    return standardDeck();
  },

  // Jakajalla ei ole merkitystä (♣7:n haltija aloittaa); `dealer` hyväksytään yhteisen rajapinnan vuoksi.
  init(config, numPlayers, seed: Seed, _dealer?: PlayerIndex): RistiseiskaState {
    checkPlayerCount(ristiseiska, numPlayers);
    const cfg = resolveConfig<RistiseiskaConfig>(configSchema, config);
    const shuffled = shuffle(standardDeck(), seedRng(seed));
    const hands = dealHands(numPlayers, shuffled.items);
    const starter = hands.findIndex((h) => h.includes('7C'));
    return {
      game: 'ristiseiska',
      config: cfg,
      numPlayers,
      rng: shuffled.state,
      phase: 'playing',
      result: null,
      hands,
      rows: emptyRows(),
      aceEnd: cfg.aceEnd === 'chooseFirst' ? null : cfg.aceEnd,
      turn: starter,
      started: false,
      pendingFor: null,
      pledges: Array.from({ length: numPlayers }, () => 0),
    };
  },

  activePlayers(state): PlayerIndex[] {
    if (state.phase === 'finished') return [];
    if (state.pendingFor !== null) return [prevOf(state, state.pendingFor)];
    return [state.turn];
  },

  legalMoves: legalMovesFor,
  explainIllegal,

  apply(state, player, move): ApplyResult<RistiseiskaState> {
    const legal = requireLegal(ristiseiska, state, player, move);
    return applyMove(state, player, legal);
  },

  view(state, viewer: Viewer): RistiseiskaView {
    const players: PlayerView[] = state.hands.map((h, i) => {
      const info: Record<string, string | number | boolean> = {};
      if (state.pledges[i] > 0) info['pantit'] = state.pledges[i] * PLEDGE;
      const infoMsg: Record<string, Msg> = {};
      if (state.pledges[i] > 0) infoMsg['pantit'] = msg('eng.ristiseiska.info.pledges');
      const pv: PlayerView = { handCount: h.length, info, infoMsg };
      if (viewer === i) pv.hand = [...h];
      if (state.result?.scores) pv.score = state.result.scores[i];
      return pv;
    });
    const pos = (c: Card): number => {
      const r = rankOf(c);
      if (r === 1) return state.aceEnd === 'low' ? 1 : 14;
      return r;
    };
    const piles: PileView[] = SUITS.map((s) => {
      const cards = [...state.rows[s].cards].sort((a, b) => pos(a) - pos(b));
      return { id: `row-${s}`, ...labelOf(`eng.ristiseiska.pile.row.${s}`), cards, count: cards.length };
    });
    const rows = {} as Record<Suit, RistiseiskaRowView>;
    for (const su of SUITS) {
      const row = state.rows[su];
      const sides = sideCards(row, state.aceEnd);
      const closed = closedSides(row, state.aceEnd);
      rows[su] = {
        open: row.lo !== 0,
        seven: row.lo !== 0 ? (`7${su}` as Card) : null,
        lowCards: sides.low,
        highCards: sides.high,
        lowClosed: closed.low,
        highClosed: closed.high,
      };
    }
    // Ässän paikka lisätään tilariviin lopuksi (avaimen .ace-muoto + aceKey-parametri).
    const ace: MsgParams = state.aceEnd ? { aceKey: `eng.ristiseiska.ace.${state.aceEnd}` } : {};
    const suffix = state.aceEnd ? '.ace' : '';
    let status: { status: string; statusMsg?: Msg };
    if (state.phase === 'finished' && state.result) {
      const m = state.result.summaryMsg;
      status = m ? statusOf(m.key + suffix, { ...m.params, ...ace }) : { status: state.result.summary };
    } else if (state.phase === 'finished') {
      status = statusOf('eng.common.gameEnded');
    } else if (state.pendingFor !== null) {
      status = statusOf(`eng.ristiseiska.status.pending${suffix}`, { from: prevOf(state, state.pendingFor) + 1, to: state.pendingFor + 1, ...ace });
    } else if (!state.started) {
      status = statusOf(`eng.ristiseiska.status.start${suffix}`, { seat: state.turn + 1, ...ace });
    } else {
      status = statusOf(`eng.ristiseiska.status.turn${suffix}`, { seat: state.turn + 1, ...ace });
    }
    return {
      game: state.game,
      viewer,
      numPlayers: state.numPlayers,
      phase: state.phase,
      result: state.result,
      activePlayers: ristiseiska.activePlayers(state),
      players,
      piles,
      ...status,
      aceEnd: state.aceEnd,
      aceValue: state.aceEnd === null ? null : state.aceEnd === 'low' ? 1 : 14,
      aceChoicePending: state.config.aceEnd === 'chooseFirst' && state.aceEnd === null,
      rows,
      pendingFor: state.pendingFor,
      pledges: state.pledges.map((n) => n * PLEDGE),
    };
  },

  allCards(state): Card[] {
    const out: Card[] = [];
    for (const h of state.hands) out.push(...h);
    for (const s of SUITS) out.push(...state.rows[s].cards);
    return out;
  },

  moveLabel: (move) => renderMsg(moveMsg(move)),
  moveMsg,
};
