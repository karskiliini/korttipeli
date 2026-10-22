// Seiskanvaihto (Seiska, "lappu"): kortit pois ensimmäisenä voittaa. Lyödään samaa maata tai
// samaa numeroa (samoja numeroita useita kerralla); seiska käy minkä tahansa päälle (ei seiskan)
// ja pelaaja nimeää uuden maan. Ässä pakottaa nostamaan, ja yhden kortin jäädessä on sanottava
// "Lappu". Ei sopivaa korttia: nostetaan (enintään maxDraws kertaa), sitten "ohi".
//
// Tulkinnat:
// - Aloituskortti: pakan päältä pöytään. Jos se on seiska, voimassa oleva maa on sen oma maa
//   (eikä sen päälle voi lyödä seiskaa); ässän aloituskortilla ei ole vaikutusta.
// - Monen kortin lyönti: kaikki samaa numeroa, ensimmäisen kortin pitää sopia maaltaan tai
//   numeroltaan, viimeinen kortti jää päällimmäiseksi ja määrää seuraavan maan. Siirron
//   cards-lista on lyöntijärjestyksessä (ensin sopiva kortti, viimeisenä päällimmäinen);
//   väli-kortit ovat sortCards-järjestyksessä, koska niiden järjestyksellä ei ole väliä.
//   Seiskoja lyödään yksi kerrallaan (siirto "seven"), ja seiskan jälkeen vuoro vaihtuu.
// - Seiskalla ei saa lopettaa (canEndWithSeven=false): jos seiska olisi pelaajan viimeinen
//   kortti, sitä ei voi lyödä.
// - Nostaminen on sallittu vain, jos kädessä ei ole yhtään lyötävää korttia. "Ohi" sallitaan
//   vasta maxDraws noston jälkeen (taktinen ohi, vaikka lyötävää olisi) tai kun nostettavaa ei
//   ole enää. Jos kädessä on lyötävä seiska, ohi ei ole sallittu ("seiskaa ei saa pantata").
//   maxDraws=untilPlayable: nostetaan kunnes sopiva löytyy, ohi vain jos nostettavaa ei ole.
// - Ässä: aceEffect vaikuttaa jokaisesta lyödystä ässästä. allDraw1: kaikki muut nostavat 1;
//   nextDraws1/nextDraws3: seuraava pelaaja nostaa 1/3 ja jää vuorostaan väliin.
//   Jos ässä veisi viimeisen kortin, peli päättyy heti eikä nostoja tehdä.
// - Rouva (queenReverses): jokainen lyöty rouva kääntää kiertosuunnan (kahdella pelaajalla ei
//   käytännön vaikutusta).
// - Lappu: play/seven-siirrossa on kenttä `lappu`, kun käteen jää tasan yksi kortti. lappu:true
//   = pelaaja sanoo "Lappu"; lappu:false = unohtui, ja hän nostaa heti lappuPenalty korttia.
// - mustEndWithSingle: viimeinen kortti on lyötävä yksin, eli koko käden ei voi lyödä kerralla
//   usean kortin siirrolla.
// - Nostopakan loputtua poistopino (paitsi päällimmäinen kortti) sekoitetaan state.rng:llä
//   uudeksi nostopakaksi. Jos nostettavaa ei ole, "ohi" on sallittu.
// - Turvasääntö: jos kaikki pelaajat passaavat peräkkäin ilman että kukaan lyö tai nostaa
//   (pakka ja poistopino tyhjät), peli päättyy ja voittaja on pelaaja, jolla on vähiten
//   kortteja (tasatilanteessa kaikki vähimmäismäärän omaavat ovat voittajia).
// - Kaksi pakkaa (twoDecks): sallii 7–10 pelaajaa; ilman sitä pelaajia on 2–6.

import type { Card, Suit } from '../core/cards.ts';
import { groupByRank, rankOf, removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import type { Msg } from '../core/msg.ts';
import { finishedStatus, labelOf, renderMsg, msg, statusOf, summaryOf } from '../core/msg.ts';
import { canonicalJson, requireLegal } from '../core/moves.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type { RngState, Seed } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  RuleCode,
  PlayerIndex,
  Viewer,
} from '../core/types.ts';
import { ConfigError } from '../core/types.ts';

export interface SeiskanvaihtoConfig {
  maxDraws: '3' | '5' | 'untilPlayable';
  aceEffect: 'none' | 'allDraw1' | 'nextDraws1' | 'nextDraws3';
  lappuPenalty: number;
  mustEndWithSingle: boolean;
  canEndWithSeven: boolean;
  queenReverses: boolean;
  twoDecks: boolean;
}

export interface SeiskanvaihtoState extends BaseState<SeiskanvaihtoConfig> {
  hands: Card[][];
  /** Nostopakka; nostetaan lopusta. */
  stock: Card[];
  /** Poistopino; viimeinen = päällimmäinen. */
  discard: Card[];
  /** Voimassa oleva maa (seiskan jälkeen nimetty maa). */
  suit: Suit;
  current: PlayerIndex;
  direction: 1 | -1;
  /** Nostot kuluvalla vuorolla. */
  draws: number;
  /** Peräkkäiset ohi-siirrot ilman lyöntiä tai nostoa. */
  idlePasses: number;
}

export type SeiskanvaihtoMove =
  | { type: 'play'; cards: Card[]; lappu?: boolean }
  | { type: 'seven'; cards: Card[]; suit: Suit; lappu?: boolean }
  | { type: 'draw' }
  | { type: 'pass' };

export interface SeiskanvaihtoView extends BaseView {
  currentSuit: Suit;
  direction: 1 | -1;
  drawsThisTurn: number;
}

const HAND_SIZE = 7;
const SUIT_LIST: Suit[] = ['C', 'D', 'H', 'S'];

const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    maxDraws: {
      type: 'string',
      title: 'Nostoja vuorolla',
      titleEn: 'Draws per turn',
      description: 'Montako korttia saa nostaa vuorolla ennen ohi-siirtoa.',
      descriptionEn: 'How many cards may be drawn per turn before passing.',
      default: '3',
      enum: ['3', '5', 'untilPlayable'],
      enumTitles: ['Enintään 3', 'Enintään 5', 'Kunnes sopiva löytyy'],
      enumTitlesEn: ['Up to 3', 'Up to 5', 'Until a playable card is found'],
    },
    aceEffect: {
      type: 'string',
      title: 'Ässän vaikutus',
      titleEn: 'Ace effect',
      default: 'allDraw1',
      enum: ['none', 'allDraw1', 'nextDraws1', 'nextDraws3'],
      enumTitles: ['Ei vaikutusta', 'Muut nostavat 1', 'Seuraava nostaa 1', 'Seuraava nostaa 3'],
      enumTitlesEn: ['No effect', 'Others draw 1', 'Next player draws 1', 'Next player draws 3'],
    },
    lappuPenalty: {
      type: 'integer',
      title: 'Lapun unohtamisen sakko',
      titleEn: 'Penalty for forgetting the slip',
      description: 'Montako korttia nostetaan, jos yhden kortin jäädessä ei sano "Lappu".',
      descriptionEn: 'How many cards are drawn if you do not say "Slip" when left with one card.',
      default: 5,
      enum: [3, 5],
    },
    mustEndWithSingle: {
      type: 'boolean',
      title: 'Viimeinen kortti yksin',
      titleEn: 'Last card alone',
      description: 'Viimeinen kortti on lyötävä yksittäin, ei usean kortin lyönnillä.',
      descriptionEn: 'The last card must be played on its own, not as part of a multi-card play.',
      default: false,
    },
    canEndWithSeven: {
      type: 'boolean',
      title: 'Seiskalla saa lopettaa',
      titleEn: 'May finish on a seven',
      default: false,
    },
    queenReverses: {
      type: 'boolean',
      title: 'Rouva kääntää suunnan',
      titleEn: 'Queen reverses direction',
      default: false,
    },
    twoDecks: {
      type: 'boolean',
      title: 'Kaksi pakkaa',
      titleEn: 'Two decks',
      description: 'Kaksi korttipakkaa; pakollinen 7–10 pelaajalla.',
      descriptionEn: 'Two decks; required with 7–10 players.',
      default: false,
    },
  },
};

const presets: ConfigPreset<SeiskanvaihtoConfig>[] = [
  { id: 'perinteinen', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
  {
    id: 'ankara',
    name: 'Ankara',
    nameEn: 'Strict',
    config: { aceEffect: 'nextDraws3', maxDraws: '5', mustEndWithSingle: true, queenReverses: true },
  },
  { id: 'rento', name: 'Rento', nameEn: 'Relaxed', config: { maxDraws: 'untilPlayable', aceEffect: 'none', lappuPenalty: 3 } },
];

function maxDrawsOf(config: SeiskanvaihtoConfig): number {
  return config.maxDraws === 'untilPlayable' ? Infinity : Number(config.maxDraws);
}

function clone(state: SeiskanvaihtoState): SeiskanvaihtoState {
  return JSON.parse(JSON.stringify(state)) as SeiskanvaihtoState;
}

function top(state: SeiskanvaihtoState): Card {
  return state.discard[state.discard.length - 1];
}

function sourceAvailable(state: SeiskanvaihtoState): boolean {
  return state.stock.length + state.discard.length - 1 > 0;
}

function advance(state: SeiskanvaihtoState, from: PlayerIndex, steps: number): PlayerIndex {
  const n = state.numPlayers;
  return (((from + state.direction * steps) % n) + n) % n;
}

/** Voiko kortin lyödä (ensimmäisenä korttina) nykytilanteessa. */
function startsPlay(state: SeiskanvaihtoState, hand: readonly Card[], c: Card): boolean {
  const rank = rankOf(c);
  const topRank = rankOf(top(state));
  if (rank === 7) {
    if (topRank === 7) return false;
    if (hand.length === 1 && !state.config.canEndWithSeven) return false;
    return true;
  }
  return suitOf(c) === state.suit || rank === topRank;
}

function playableCards(state: SeiskanvaihtoState, hand: readonly Card[]): Card[] {
  return hand.filter((c) => startsPlay(state, hand, c));
}

function withLappuVariants<M extends { lappu?: boolean }>(move: M, remaining: number): M[] {
  if (remaining !== 1) return [move];
  return [
    { ...move, lappu: true },
    { ...move, lappu: false },
  ];
}

function legalMoves(state: SeiskanvaihtoState, player: PlayerIndex): SeiskanvaihtoMove[] {
  if (state.phase !== 'playing' || player !== state.current) return [];
  const hand = state.hands[player];
  const out: SeiskanvaihtoMove[] = [];
  const seen = new Set<string>();
  const add = (m: SeiskanvaihtoMove): void => {
    const key = canonicalJson(m);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(m);
    }
  };
  const maxDraws = maxDrawsOf(state.config);
  const playable = playableCards(state, hand);

  for (const [rank, group] of groupByRank(hand)) {
    if (rank === 7) {
      if (!startsPlay(state, hand, group[0])) continue;
      for (const c of group) {
        for (const suit of SUIT_LIST) {
          for (const m of withLappuVariants<{ type: 'seven'; cards: Card[]; suit: Suit; lappu?: boolean }>(
            { type: 'seven', cards: [c], suit },
            hand.length - 1,
          )) {
            add(m);
          }
        }
      }
      continue;
    }
    const n = group.length;
    for (let mask = 1; mask < 1 << n; mask++) {
      const idx: number[] = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) idx.push(i);
      const m = idx.length;
      if (m === hand.length && m > 1 && state.config.mustEndWithSingle) continue;
      const lappu = (cards: Card[]): void => {
        for (const mv of withLappuVariants<{ type: 'play'; cards: Card[]; lappu?: boolean }>(
          { type: 'play', cards },
          hand.length - m,
        )) {
          add(mv);
        }
      };
      if (m === 1) {
        if (startsPlay(state, hand, group[idx[0]])) lappu([group[idx[0]]]);
        continue;
      }
      for (const a of idx) {
        if (!startsPlay(state, hand, group[a])) continue;
        for (const b of idx) {
          if (b === a) continue;
          const middle = sortCards(idx.filter((i) => i !== a && i !== b).map((i) => group[i]));
          lappu([group[a], ...middle, group[b]]);
        }
      }
    }
  }

  if (playable.length === 0) {
    if (state.draws < maxDraws && sourceAvailable(state)) add({ type: 'draw' });
    if (state.draws >= maxDraws || !sourceAvailable(state)) add({ type: 'pass' });
  } else if (state.draws >= maxDraws && !playable.some((c) => rankOf(c) === 7)) {
    add({ type: 'pass' });
  }
  return out;
}

/** Nostaa n korttia pelaajalle (sekoittaa poistopinon tarvittaessa). Muuttaa tilaa. */
function drawFor(state: SeiskanvaihtoState, player: PlayerIndex, n: number, events: GameEvent[]): void {
  const drawn: Card[] = [];
  for (let i = 0; i < n; i++) {
    if (state.stock.length === 0 && state.discard.length > 1) {
      const topCard = state.discard.pop() as Card;
      const sh = shuffle(state.discard, state.rng);
      state.rng = sh.state;
      state.stock = sh.items;
      state.discard = [topCard];
      events.push({ type: 'reshuffle', count: state.stock.length });
    }
    const c = state.stock.pop();
    if (c === undefined) break;
    drawn.push(c);
  }
  if (drawn.length === 0) return;
  state.hands[player] = sortCards([...state.hands[player], ...drawn]);
  events.push({ type: 'draw', player, count: drawn.length });
  events.push({ type: 'drawn', player, cards: drawn, visibleTo: [player] });
}

function finish(state: SeiskanvaihtoState, winners: PlayerIndex[], summary: { summary: string; summaryMsg: Msg }): void {
  state.phase = 'finished';
  state.result = { winners, losers: [], ...summary };
}

function apply(
  state: SeiskanvaihtoState,
  player: PlayerIndex,
  move: SeiskanvaihtoMove,
): ApplyResult<SeiskanvaihtoState> {
  const m = requireLegal(module_, state, player, move);
  const s = clone(state);
  const events: GameEvent[] = [];

  if (m.type === 'draw') {
    drawFor(s, player, 1, events);
    s.draws += 1;
    s.idlePasses = 0;
    return { state: s, events };
  }

  if (m.type === 'pass') {
    events.push({ type: 'pass', player });
    s.idlePasses += 1;
    s.draws = 0;
    if (s.idlePasses >= s.numPlayers) {
      const fewest = Math.min(...s.hands.map((h) => h.length));
      const winners = s.hands.flatMap((h, i) => (h.length === fewest ? [i] : []));
      finish(
        s,
        winners,
        summaryOf('eng.seiskanvaihto.result.stalled', { winnerSeats: winners.map((w) => w + 1).join(','), fewest }),
      );
      events.push({ type: 'finish', winners });
      return { state: s, events };
    }
    s.current = advance(s, player, 1);
    return { state: s, events };
  }

  // play / seven
  s.hands[player] = removeCards(s.hands[player], m.cards);
  s.discard.push(...m.cards);
  const lastCard = m.cards[m.cards.length - 1];
  s.suit = m.type === 'seven' ? m.suit : suitOf(lastCard);
  s.draws = 0;
  s.idlePasses = 0;
  events.push({ type: m.type, player, cards: m.cards, suit: s.suit });

  if (s.hands[player].length === 0) {
    finish(s, [player], summaryOf('eng.seiskanvaihto.result.win', { seat: player + 1 }));
    events.push({ type: 'finish', winners: [player] });
    return { state: s, events };
  }

  if (s.hands[player].length === 1) {
    if (m.lappu) {
      events.push({ type: 'lappu', player });
    } else {
      events.push({ type: 'lappuPenalty', player, count: s.config.lappuPenalty });
      drawFor(s, player, s.config.lappuPenalty, events);
    }
  }

  const aces = m.cards.filter((c) => rankOf(c) === 1).length;
  const queens = m.cards.filter((c) => rankOf(c) === 12).length;
  if (s.config.queenReverses && queens % 2 === 1) {
    s.direction = s.direction === 1 ? -1 : 1;
    events.push({ type: 'reverse', player });
  }

  let skip = 0;
  if (aces > 0 && s.config.aceEffect === 'allDraw1') {
    for (let k = 1; k < s.numPlayers; k++) drawFor(s, advance(s, player, k), aces, events);
  } else if (aces > 0 && (s.config.aceEffect === 'nextDraws1' || s.config.aceEffect === 'nextDraws3')) {
    const per = s.config.aceEffect === 'nextDraws1' ? 1 : 3;
    const victim = advance(s, player, 1);
    drawFor(s, victim, per * aces, events);
    skip = 1;
  }
  s.current = advance(s, player, 1 + skip);
  return { state: s, events };
}

function init(config: SeiskanvaihtoConfig, numPlayers: number, seed: Seed, dealer?: PlayerIndex): SeiskanvaihtoState {
  checkPlayerCount(module_, numPlayers);
  const cfg = resolveConfig<SeiskanvaihtoConfig>(configSchema, config);
  if (numPlayers > 6 && !cfg.twoDecks) {
    throw new ConfigError('Seiskanvaihto: yli 6 pelaajalla tarvitaan kaksi pakkaa (twoDecks)');
  }
  let rng: RngState = seedRng(seed);
  const sh = shuffle(fullDeck(cfg), rng);
  rng = sh.state;
  const stock = sh.items;
  const hands: Card[][] = [];
  for (let p = 0; p < numPlayers; p++) hands.push(sortCards(stock.splice(stock.length - HAND_SIZE, HAND_SIZE)));
  const start = stock.pop() as Card;
  return {
    game: 'seiskanvaihto',
    config: cfg,
    numPlayers,
    rng,
    phase: 'playing',
    result: null,
    hands,
    stock,
    discard: [start],
    suit: suitOf(start),
    current: ((dealer ?? numPlayers - 1) + 1) % numPlayers,
    direction: 1,
    draws: 0,
    idlePasses: 0,
  };
}

function fullDeck(config: SeiskanvaihtoConfig): Card[] {
  return config.twoDecks ? [...standardDeck(), ...standardDeck()] : standardDeck();
}

function view(state: SeiskanvaihtoState, viewer: Viewer): SeiskanvaihtoView {
  return {
    game: state.game,
    viewer,
    numPlayers: state.numPlayers,
    phase: state.phase,
    result: state.result,
    activePlayers: activePlayers(state),
    players: state.hands.map((h, i) => ({
      handCount: h.length,
      ...(viewer === i ? { hand: [...h] } : {}),
    })),
    piles: [
      { id: 'stock', ...labelOf('eng.seiskanvaihto.pile.stock'), cards: [], count: state.stock.length },
      // Koko lyöntipakka alimmasta päällimmäiseen (julkinen tieto): asiakas näyttää päällimmäiset heitettyinä ja selauksessa koko pakan.
      { id: 'discard', ...labelOf('eng.common.pile.table'), cards: [...state.discard], count: state.discard.length },
    ],
    ...(state.phase === 'finished'
      ? state.result
        ? finishedStatus(state.result)
        : {}
      : statusOf('eng.seiskanvaihto.status', { seat: state.current + 1, currentSuit: state.suit })),
    currentSuit: state.suit,
    direction: state.direction,
    drawsThisTurn: state.draws,
  };
}

function activePlayers(state: SeiskanvaihtoState): PlayerIndex[] {
  return state.phase === 'playing' ? [state.current] : [];
}

// ---------- Laittoman siirron selitys (sääntökoodit eng.rule.seiskanvaihto.*) ----------

function explainIllegal(state: SeiskanvaihtoState, player: PlayerIndex, move: SeiskanvaihtoMove): RuleCode | null {
  const hand = state.hands[player];
  const maxDraws = maxDrawsOf(state.config);
  const playable = playableCards(state, hand);
  if (move.type === 'draw') {
    if (playable.length > 0) return { code: 'seiskanvaihto.drawOnlyIfNoPlay' };
    if (state.draws >= maxDraws) return { code: 'seiskanvaihto.maxDraws', params: { max: maxDraws } };
    return { code: 'seiskanvaihto.nothingToDraw' };
  }
  if (move.type === 'pass') {
    if (playable.some((c) => rankOf(c) === 7) && state.draws >= maxDraws) return { code: 'seiskanvaihto.noPassWithSeven' };
    if (playable.length > 0) return { code: 'seiskanvaihto.passNeedsDraws', params: { max: maxDraws === Infinity ? 0 : maxDraws } };
    return { code: 'seiskanvaihto.drawFirst' };
  }
  const cards = move.cards;
  if (!Array.isArray(cards) || cards.length === 0 || !cards.every((c) => hand.includes(c))) return null;
  const topCard = top(state);
  if (cards.some((c) => rankOf(c) === 7)) {
    if (cards.length > 1) return { code: 'seiskanvaihto.sevenAlone' };
    if (rankOf(topCard) === 7) return { code: 'seiskanvaihto.noSevenOnSeven' };
    if (hand.length === 1 && !state.config.canEndWithSeven) return { code: 'seiskanvaihto.noEndWithSeven' };
    return null;
  }
  if (new Set(cards.map(rankOf)).size > 1) return { code: 'seiskanvaihto.sameRankOnly' };
  if (!cards.some((c) => startsPlay(state, hand, c))) {
    return { code: 'seiskanvaihto.suitOrRank', params: { currentSuit: state.suit, topRank: 'A23456789TJQK'[rankOf(topCard) - 1] } };
  }
  if (cards.length === hand.length && cards.length > 1 && state.config.mustEndWithSingle) return { code: 'seiskanvaihto.endWithSingle' };
  return null;
}

function moveMsg(move: SeiskanvaihtoMove): Msg {
  switch (move.type) {
    case 'draw':
      return msg('eng.seiskanvaihto.move.draw');
    case 'pass':
      return msg('eng.seiskanvaihto.move.pass');
    case 'seven': {
      const suffix = move.lappu === undefined ? '' : move.lappu ? '.lappu' : '.forgot';
      return msg(`eng.seiskanvaihto.move.seven${suffix}`, { moveCard: move.cards[0], newSuit: move.suit });
    }
    default: {
      const suffix = move.lappu === undefined ? '' : move.lappu ? '.lappu' : '.forgot';
      return msg(`eng.seiskanvaihto.move.play${suffix}`, { playCardsSum: move.cards.join(',') });
    }
  }
}

const moveLabel = (move: SeiskanvaihtoMove): string => renderMsg(moveMsg(move));

const module_: GameModule<SeiskanvaihtoConfig, SeiskanvaihtoState, SeiskanvaihtoMove, SeiskanvaihtoView> = {
  id: 'seiskanvaihto',
  name: 'Seiskanvaihto',
  nameEn: 'Seiskanvaihto',
  minPlayers: 2,
  maxPlayers: 10,
  configSchema,
  presets,
  fullDeck: (config) => fullDeck(config),
  init,
  activePlayers,
  legalMoves,
  explainIllegal,
  apply,
  view,
  allCards: (state) => [...state.hands.flat(), ...state.stock, ...state.discard],
  moveLabel,
  moveMsg,
};

export const seiskanvaihto = module_;
