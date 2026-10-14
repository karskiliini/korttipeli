// Ristikontra (ristilappi): 4 pelaajaa pareittain (paikat 0+2 ja 1+3), 52 kortin pakka.
// Etumies ajaa tikkiin, tikin voittaa viimeksi aloituskortin numeron pelannut. Pisteet:
// A 11, 10 10, K 4, Q 3, J 2 (yht. 120). Enemmän pisteitä saanut joukkue voittaa; häviäjä voi
// saada kuden (akka ilman punaista kurkoa), lapin (alle 11 pistettä) tai kusilapin (molemmat).
//
// Tulkinnat:
// - Vuoro kiertää myötäpäivään (paikasta p paikkaan p+1). Ensimmäinen etumies on paikka 0.
// - Tikki = yksi kierros: jokainen kortteja omaava pelaa täsmälleen yhden kortin. Pelaaja, jolla
//   ei ole enää käsi- eikä pakkakortteja (pakan loputtua käsien koot voivat erota), ohitetaan;
//   tällöin tikissä on alle 4 korttia. Peli päättyy, kun kenelläkään ei ole kortteja.
// - Käsi täydennetään 6:een tikin päätyttyä (ei jokaisen kortin jälkeen): tikin voittajasta
//   alkaen yksi kortti kerrallaan kierroksittain, kunnes kaikilla on 6 tai pakka loppuu.
//   Pakasta pelaaja ("playFromDeck") ei saa täydennystä siitä siirrosta eli hänen kätensä
//   pysyy 6:ssa. Pakan päällimmäinen on taulukon viimeinen kortti; pelattu kortti tulee pöytään
//   avoimena, mutta pakan järjestys ei näy näkymässä.
// - Tikin voittaja: viimeksi pelannut, jonka kortin numero on sama kuin aloituskortin (aloittaja
//   voittaa, jos kukaan ei vastaa). Voittaja ajaa seuraavan tikin (jos ei kortteja, seuraava
//   kortillinen paikka hänestä alkaen).
// - maxSameRankLeads: sama numero ei saa aloittaa uutta tikkiä yli N kertaa peräkkäin (laskuri
//   koskee kaikkien aloituksia). Sokkona pakasta aloitettu tikki lasketaan mukaan, mutta sitä
//   ei estetä (muuten laillisten siirtojen lista paljastaisi pakan päällimmäisen). Jos käden
//   kaikki kortit ovat kiellettyjä eikä pakkaa ole, aloitusrajoitus raukeaa (kaikki kortit sallitaan).
// - forbidFourthKingBeforeDeckEmpty: kun kolme kuningasta on jo pelattu (tikeissä tai pöydällä),
//   viimeistä kuningasta ei saa pelata kädestä ennen kuin pakka on tyhjä. Pakasta sokkona tuleva
//   neljäs kuningas sallitaan (ei voi kieltää paljastamatta pakkaa). Pakan ollessa ei-tyhjä
//   "pelaa pakasta" on aina laillinen, joten vuorossa olevalla on aina siirto.
// - Akka = MIKÄ TAHANSA kuningatar (Q, kaikki neljä maata); käyttäjän päätös 14.10.2026
//   (aiempi tulkinta oli vain pataneiti ♠Q). Likainen on joukkue, joka voittaa vähintään yhden
//   akan sisältävän tikin; akkoja voi olla yhdessä tikissä useita ja molemmat joukkueet voivat
//   olla likaisia. Joukkueen likainen tila puhdistuu kokonaan (kaikki sen akat), jos se voittaa
//   tikin, jossa on punainen kuningas (♥K tai ♦K), jossakin cleanseTricks viimeisestä tikistä.
//   Kusi lasketaan akoittain: häviäjän puhdistumattomat akat = sama määrä kusia (1–4).
//   Kusilapin ja lapin arvo on edelleen lappiValueInKusi (ei kerry akoista).
// - Tulos: enemmän pisteitä voittaa. Tasatilanne: tieBreak "cards" = enemmän kortteja
//   voittaneet voittaa (sama määrä = tasapeli), "draw" = tasapeli. Tappiotyyppi määräytyy vain
//   pisteissä hävinneelle joukkueelle: lappi (pisteet < lappiThreshold), kusi (likainen ja
//   puhdistumaton) tai kusilappi (molemmat). Arvot kuteina: kusi 1, lappi ja kusilappi
//   lappiValueInKusi, tavallinen tappio 0. Pisteissä voittanut likainen joukkue ei häviä kuseen.
// - Kaikki rules-dokumentin muunnelma-avaimet ovat skeemassa; mitään ei ole jätetty pois.

import type { Card } from '../core/cards.ts';
import { cardName, rankOf, removeCards, sortCards, standardDeck } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import { requireLegal } from '../core/moves.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type { Seed } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseState,
  BaseView,
  ConfigSchema,
  GameEvent,
  GameModule,
  GameResult,
  PlayerIndex,
  Viewer,
} from '../core/types.ts';

export interface RistikontraConfig {
  tieBreak: 'cards' | 'draw';
  maxSameRankLeads: number;
  forbidFourthKingBeforeDeckEmpty: boolean;
  lappiThreshold: number;
  lappiValueInKusi: number;
  cleanseTricks: number;
}

export interface TrickPlay {
  player: PlayerIndex;
  card: Card;
  fromDeck: boolean;
}

export interface WonTrick {
  winner: PlayerIndex;
  cards: Card[];
}

export interface RistikontraState extends BaseState<RistikontraConfig> {
  hands: Card[][];
  /** Pakka; päällimmäinen kortti on viimeinen. */
  deck: Card[];
  /** Käynnissä oleva tikki. */
  trick: TrickPlay[];
  /** Vuorossa oleva paikka (null kun peli on päättynyt). */
  turn: PlayerIndex | null;
  /** Viimeksi aloitetun tikin aloituskortin numero ja kuinka monta kertaa peräkkäin se on ajettu. */
  streak: { rank: number; count: number };
  /** Päättyneet tikit järjestyksessä (julkista tietoa). */
  tricks: WonTrick[];
}

export type RistikontraMove =
  | { type: 'play'; cards: Card[] }
  | { type: 'playFromDeck' };

export interface RistikontraView extends BaseView {
  /** Joukkueiden pisteet [paikat 0+2, paikat 1+3]. */
  teamPoints: [number, number];
  /** Akkoja (kuningattaria) voittaneet joukkueet eli likaiset (0 ja/tai 1); puhdistus ratkeaa vasta pelin lopussa. */
  dirtyTeams: number[];
  /** Kunkin joukkueen voittamien akkojen (Q, mikä tahansa maa) määrä. */
  queens: [number, number];
}

const NUM_PLAYERS = 4;
const HAND_SIZE = 6;
const RED_KINGS: readonly Card[] = ['KH', 'KD'];

const CONFIG_SCHEMA: ConfigSchema = {
  type: 'object',
  properties: {
    tieBreak: {
      type: 'string',
      title: 'Pistetasapelin ratkaisu',
      description: 'Mitä tehdään, kun joukkueilla on yhtä monta pistettä.',
      default: 'cards',
      enum: ['cards', 'draw'],
      enumTitles: ['Enemmän kortteja voittaa', 'Tasapeli'],
    },
    maxSameRankLeads: {
      type: 'integer',
      title: 'Saman numeron aloituksia peräkkäin',
      description: 'Montako kertaa peräkkäin sama numero saa aloittaa uuden tikin.',
      default: 3,
      minimum: 1,
      maximum: 13,
    },
    forbidFourthKingBeforeDeckEmpty: {
      type: 'boolean',
      title: 'Neljättä kuningasta ei ennen pakan loppua',
      description: 'Viimeistä kuningasta ei saa pelata kädestä ennen kuin pakka on tyhjä.',
      default: true,
    },
    lappiThreshold: {
      type: 'integer',
      title: 'Lapin pisterajan alapuolella',
      description: 'Joukkue, jolla on vähemmän pisteitä kuin tämä, saa lapin.',
      default: 11,
      minimum: 1,
      maximum: 120,
    },
    lappiValueInKusi: {
      type: 'integer',
      title: 'Lapin arvo kuteina',
      description: 'Lappi ja kusilappi vastaavat tätä määrää kusia.',
      default: 52,
      minimum: 1,
      maximum: 1000,
    },
    cleanseTricks: {
      type: 'integer',
      title: 'Puhdistavat viimeiset tikit',
      description: 'Likainen joukkue puhdistuu voittamalla punaisen kuninkaan näistä viimeisistä tikeistä.',
      default: 2,
      minimum: 1,
      maximum: 13,
    },
  },
};

// ---------- Apufunktiot ----------

function teamOf(player: PlayerIndex): number {
  return player % 2;
}

function cardPoints(c: Card): number {
  switch (rankOf(c)) {
    case 1:
      return 11;
    case 10:
      return 10;
    case 13:
      return 4;
    case 12:
      return 3;
    case 11:
      return 2;
    default:
      return 0;
  }
}

function sumPoints(cards: readonly Card[]): number {
  return cards.reduce((s, c) => s + cardPoints(c), 0);
}

function clone(state: RistikontraState): RistikontraState {
  return JSON.parse(JSON.stringify(state)) as RistikontraState;
}

function teamTotals(tricks: readonly WonTrick[]): { points: [number, number]; cards: [number, number] } {
  const points: [number, number] = [0, 0];
  const cards: [number, number] = [0, 0];
  for (const t of tricks) {
    points[teamOf(t.winner)] += sumPoints(t.cards);
    cards[teamOf(t.winner)] += t.cards.length;
  }
  return { points, cards };
}

function kingsPlayed(state: RistikontraState): number {
  let n = 0;
  for (const t of state.tricks) for (const c of t.cards) if (rankOf(c) === 13) n++;
  for (const p of state.trick) if (rankOf(p.card) === 13) n++;
  return n;
}

function canPlay(state: RistikontraState, player: PlayerIndex): boolean {
  return state.hands[player].length > 0 || state.deck.length > 0;
}

/** Seuraava paikka `from`:sta alkaen (mukaan lukien), joka voi pelata ja jota ei ole `exclude`ssa. */
function nextPlayer(state: RistikontraState, from: PlayerIndex, exclude: readonly PlayerIndex[]): PlayerIndex | null {
  for (let i = 0; i < NUM_PLAYERS; i++) {
    const p = (from + i) % NUM_PLAYERS;
    if (!exclude.includes(p) && canPlay(state, p)) return p;
  }
  return null;
}

function isForbiddenKing(state: RistikontraState, c: Card): boolean {
  return (
    state.config.forbidFourthKingBeforeDeckEmpty &&
    state.deck.length > 0 &&
    rankOf(c) === 13 &&
    kingsPlayed(state) >= 3
  );
}

function isStreakBlocked(state: RistikontraState, c: Card): boolean {
  return state.streak.count >= state.config.maxSameRankLeads && state.streak.rank === rankOf(c);
}

function handPlayable(state: RistikontraState, player: PlayerIndex): Card[] {
  const hand = state.hands[player];
  const leading = state.trick.length === 0;
  let ok = hand.filter((c) => !isForbiddenKing(state, c) && !(leading && isStreakBlocked(state, c)));
  // Jos kaikki kiellettyjä eikä pakkaa: aloitusrajoitus raukeaa (kuninkaakielto ei päde pakan ollessa tyhjä).
  if (ok.length === 0 && state.deck.length === 0) ok = [...hand];
  return sortCards(ok);
}

function trickWinner(plays: readonly TrickPlay[]): PlayerIndex {
  const leadRank = rankOf(plays[0].card);
  let winner = plays[0].player;
  for (const p of plays) if (rankOf(p.card) === leadRank) winner = p.player;
  return winner;
}

function seatsText(team: number): string {
  return team === 0 ? 'paikat 1 ja 3' : 'paikat 2 ja 4';
}

function teamName(team: number): string {
  return `Joukkue ${team + 1} (${seatsText(team)})`;
}

function isQueen(c: Card): boolean {
  return rankOf(c) === 12;
}

/** Joukkueittain voitetut akat (mikä tahansa kuningatar). */
function queensWon(tricks: readonly WonTrick[]): [number, number] {
  const q: [number, number] = [0, 0];
  for (const t of tricks) q[teamOf(t.winner)] += t.cards.filter(isQueen).length;
  return q;
}

/** Likaiset joukkueet ja ne niistä, jotka ovat puhdistuneet; kutsutaan pelin lopussa. */
function dirtiness(state: RistikontraState): { queens: [number, number]; dirty: number[]; cleansed: number[] } {
  const queens = queensWon(state.tricks);
  const dirty = [0, 1].filter((t) => queens[t] > 0);
  const from = Math.max(0, state.tricks.length - state.config.cleanseTricks);
  const last = state.tricks.slice(from);
  const cleansed = dirty.filter((t) =>
    last.some((tr) => teamOf(tr.winner) === t && tr.cards.some((c) => RED_KINGS.includes(c))),
  );
  return { queens, dirty, cleansed };
}

function computeResult(state: RistikontraState): GameResult {
  const { points, cards } = teamTotals(state.tricks);
  const cfg = state.config;
  const { queens, dirty, cleansed } = dirtiness(state);
  let winnerTeam: number | null = null;
  if (points[0] !== points[1]) winnerTeam = points[0] > points[1] ? 0 : 1;
  else if (cfg.tieBreak === 'cards' && cards[0] !== cards[1]) winnerTeam = cards[0] > cards[1] ? 0 : 1;

  const teamPoints = [...points];
  const details: Record<string, unknown> = {
    loserTeam: null,
    kind: null,
    kusiValue: 0,
    teamPoints,
    dirtyTeams: dirty,
    cleansedTeams: cleansed,
    queens,
    kusilappi: false,
  };
  if (winnerTeam === null) {
    return {
      winners: [],
      losers: [],
      scores: [points[0], points[1], points[0], points[1]],
      summary: `Tasapeli ${points[0]}–${points[1]}.`,
      details,
    };
  }
  const loserTeam = 1 - winnerTeam;
  const lappi = points[loserTeam] < cfg.lappiThreshold;
  const loserQueens = dirty.includes(loserTeam) && !cleansed.includes(loserTeam) ? queens[loserTeam] : 0;
  const kusi = loserQueens > 0;
  let kind: 'kusi' | 'lappi' | 'kusilappi' | null = null;
  let kusiValue = 0;
  if (lappi && kusi) {
    kind = 'kusilappi';
    kusiValue = cfg.lappiValueInKusi;
  } else if (lappi) {
    kind = 'lappi';
    kusiValue = cfg.lappiValueInKusi;
  } else if (kusi) {
    kind = 'kusi';
    kusiValue = loserQueens;
  }
  details.loserTeam = loserTeam;
  details.kind = kind;
  details.kusiValue = kusiValue;
  details.kusilappi = kind === 'kusilappi';

  let summary = `${teamName(winnerTeam)} voitti ${points[winnerTeam]}–${points[loserTeam]}.`;
  if (kind === 'kusilappi') summary += ` ${teamName(loserTeam)}: kusilappi (${kusiValue} kusta).`;
  else if (kind === 'lappi') summary += ` ${teamName(loserTeam)}: lappi (${kusiValue} kusta).`;
  else if (kind === 'kusi') summary += ` ${teamName(loserTeam)}: kusi (${loserQueens} ${loserQueens === 1 ? 'kusi' : 'kusta'}).`;
  else summary += ` ${teamName(loserTeam)} hävisi.`;

  const seats = (t: number): PlayerIndex[] => [t, t + 2];
  return {
    winners: seats(winnerTeam),
    losers: seats(loserTeam),
    scores: [points[0], points[1], points[0], points[1]],
    summary,
    details,
  };
}

// ---------- Moduuli ----------

function init(config: RistikontraConfig, numPlayers: number, seed: Seed): RistikontraState {
  checkPlayerCount(ristikontra, numPlayers);
  const cfg = resolveConfig<RistikontraConfig>(CONFIG_SCHEMA, config);
  const sh = shuffle(standardDeck(), seedRng(seed));
  const deck = sh.items;
  const hands: Card[][] = [];
  for (let p = 0; p < NUM_PLAYERS; p++) hands.push(sortCards(deck.splice(deck.length - HAND_SIZE, HAND_SIZE)));
  return {
    game: 'ristikontra',
    config: cfg,
    numPlayers,
    rng: sh.state,
    phase: 'playing',
    result: null,
    hands,
    deck,
    trick: [],
    turn: 0,
    streak: { rank: 0, count: 0 },
    tricks: [],
  };
}

function legalMoves(state: RistikontraState, player: PlayerIndex): RistikontraMove[] {
  if (state.phase !== 'playing' || state.turn !== player) return [];
  const moves: RistikontraMove[] = handPlayable(state, player).map((c) => ({ type: 'play', cards: [c] }));
  if (state.deck.length > 0) moves.push({ type: 'playFromDeck' });
  return moves;
}

function apply(
  state: RistikontraState,
  player: PlayerIndex,
  move: RistikontraMove,
): ApplyResult<RistikontraState> {
  requireLegal(ristikontra, state, player, move);
  const s = clone(state);
  const events: GameEvent[] = [];

  let card: Card;
  const fromDeck = move.type === 'playFromDeck';
  if (move.type === 'playFromDeck') {
    card = s.deck.pop() as Card;
  } else {
    card = move.cards[0];
    s.hands[player] = removeCards(s.hands[player], [card]);
  }
  if (s.trick.length === 0) {
    const r = rankOf(card);
    s.streak = s.streak.rank === r ? { rank: r, count: s.streak.count + 1 } : { rank: r, count: 1 };
  }
  s.trick.push({ player, card, fromDeck });
  events.push({ type: 'play', player, card, fromDeck });

  const next = nextPlayer(s, (player + 1) % NUM_PLAYERS, s.trick.map((p) => p.player));
  if (next !== null) {
    s.turn = next;
    return { state: s, events };
  }

  // Tikki päättyy.
  const winner = trickWinner(s.trick);
  const cards = s.trick.map((p) => p.card);
  s.tricks.push({ winner, cards });
  events.push({ type: 'trickWon', player: winner, team: teamOf(winner), cards, points: sumPoints(cards) });
  s.trick = [];

  // Täydennys 6:een, voittajasta alkaen kortti kerrallaan.
  const drawn: Card[][] = [[], [], [], []];
  let progress = true;
  while (s.deck.length > 0 && progress) {
    progress = false;
    for (let i = 0; i < NUM_PLAYERS && s.deck.length > 0; i++) {
      const p = (winner + i) % NUM_PLAYERS;
      if (s.hands[p].length + drawn[p].length < HAND_SIZE) {
        drawn[p].push(s.deck.pop() as Card);
        progress = true;
      }
    }
  }
  for (let p = 0; p < NUM_PLAYERS; p++) {
    if (drawn[p].length === 0) continue;
    s.hands[p] = sortCards([...s.hands[p], ...drawn[p]]);
    events.push({ type: 'draw', player: p, cards: drawn[p], visibleTo: [p] });
    events.push({ type: 'drawCount', player: p, count: drawn[p].length });
  }

  const lead = nextPlayer(s, winner, []);
  if (lead === null) {
    s.phase = 'finished';
    s.turn = null;
    s.result = computeResult(s);
    events.push({ type: 'gameOver', summary: s.result.summary });
  } else {
    s.turn = lead;
  }
  return { state: s, events };
}

function view(state: RistikontraState, viewer: Viewer): RistikontraView {
  const { points } = teamTotals(state.tricks);
  const queens = queensWon(state.tricks);
  const dirtyTeams = [0, 1].filter((t) => queens[t] > 0);
  const players = state.hands.map((hand, i) => ({
    handCount: hand.length,
    ...(viewer === i ? { hand: sortCards(hand) } : {}),
    score: points[teamOf(i)],
    info: { joukkue: teamOf(i) + 1 },
  }));
  const active = state.turn === null ? [] : [state.turn];
  let status: string;
  if (state.phase === 'finished') status = state.result?.summary ?? 'Peli päättyi.';
  else {
    status = `Vuorossa paikka ${(state.turn as number) + 1}. Pakassa ${state.deck.length} korttia.`;
    for (const t of dirtyTeams) status += ` ${teamName(t)} on likainen (${queens[t]} akkaa).`;
  }
  return {
    game: state.game,
    viewer,
    numPlayers: state.numPlayers,
    phase: state.phase,
    result: state.result,
    activePlayers: active,
    players,
    piles: [
      { id: 'deck', label: 'Pakka', cards: [], count: state.deck.length },
      { id: 'trick', label: 'Tikki', cards: state.trick.map((p) => p.card), count: state.trick.length },
      {
        id: 'won0',
        label: 'Joukkueen 1 tikit',
        cards: [],
        count: state.tricks.filter((t) => teamOf(t.winner) === 0).reduce((n, t) => n + t.cards.length, 0),
      },
      {
        id: 'won1',
        label: 'Joukkueen 2 tikit',
        cards: [],
        count: state.tricks.filter((t) => teamOf(t.winner) === 1).reduce((n, t) => n + t.cards.length, 0),
      },
    ],
    status,
    teamPoints: points,
    dirtyTeams,
    queens,
  };
}

function allCards(state: RistikontraState): Card[] {
  return [
    ...state.hands.flat(),
    ...state.deck,
    ...state.trick.map((p) => p.card),
    ...state.tricks.flatMap((t) => t.cards),
  ];
}

function moveLabel(move: RistikontraMove): string {
  if (move.type === 'playFromDeck') return 'Pelaa pakan päällimmäinen';
  return `Pelaa ${cardName(move.cards[0])}`;
}

export const ristikontra: GameModule<RistikontraConfig, RistikontraState, RistikontraMove, RistikontraView> = {
  id: 'ristikontra',
  name: 'Ristikontra',
  minPlayers: NUM_PLAYERS,
  maxPlayers: NUM_PLAYERS,
  configSchema: CONFIG_SCHEMA,
  presets: [
    { id: 'perinteinen', name: 'Perinteinen', config: {} },
    { id: 'tasapeli', name: 'Tasapeli sallittu', config: { tieBreak: 'draw' } },
    {
      id: 'vapaa',
      name: 'Vapaa (ei kuningaskieltoa, 4 aloitusta)',
      config: { forbidFourthKingBeforeDeckEmpty: false, maxSameRankLeads: 4 },
    },
  ],
  fullDeck: () => standardDeck(),
  init,
  activePlayers: (state) => (state.turn === null ? [] : [state.turn]),
  legalMoves,
  apply,
  view,
  allCards,
  moveLabel,
};
