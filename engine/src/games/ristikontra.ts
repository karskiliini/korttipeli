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
//   Kusi ei kerry akoista: likainen ja puhdistumaton häviäjä saa aina 1 kuden (vahvistettu
//   13.10.2026), vaikka akkoja olisi useita. Akkojen määrä näkyy vain tiedoksi (queens).
//   Kusilapin ja lapin arvo on lappiValueInKusi.
// - Tulos: enemmän pisteitä voittaa. Tasatilanne: tieBreak "cards" = enemmän kortteja
//   voittaneet voittaa (sama määrä = tasapeli), "draw" = tasapeli. Tappiotyyppi määräytyy vain
//   pisteissä hävinneelle joukkueelle: lappi (pisteet < lappiThreshold), kusi (likainen ja
//   puhdistumaton) tai kusilappi (molemmat). Arvot kuteina: kusi 1, lappi ja kusilappi
//   lappiValueInKusi, tavallinen tappio 0. Pisteissä voittanut likainen joukkue ei häviä kuseen.
// - Punainen kurko (♥K/♦K) ja piilotus (käyttäjän vaatimus 14.10.2026): ensimmäinen pelattu
//   punainen kurko päätyy tikin voittajan ottopakkaan, eikä ottopakkaa näytetä. Toista punaista
//   kurkoa EI saa pelata kädestä ennen cleanseTricks:n (oletus 2) viimeistä tikkiä. Jäljellä olevat
//   tikit (käynnissä oleva mukaan lukien) lasketaan: pakan ollessa ei-tyhjä niitä on aina yli rajan;
//   pakan tyhjennyttyä se on kenenkään suurin käsikoko (+1 niille, jotka ovat jo pelanneet käynnissä
//   olevaan tikkiin). Kielletylle kortille ei ole `play`-siirtoa. Maatunnustusvelvoitetta ei ole
//   (maa ei merkitse), joten "ainoa kortti" -poikkeus on vain varmistus: jos kaikki käden kortit
//   olisivat kiellettyjä eikä pakkaa ole, rajoitukset raukeavat kuten kuningas- ja aloitussäännöissä.
//   Sokkona pakasta tuleva toinen punainen kurko sallitaan (ei voi kieltää paljastamatta pakkaa).
//   Yritys: kielletylle punaiselle kurkolle on laillinen siirto `tryRedKing` ({type, cards:[kortti]}),
//   joka ei muuta pelitilaa (kortti pysyy kädessä, vuoro pysyy) paitsi lippua `redKingTried`, ja
//   tuottaa julkisen tapahtuman `redKingRejected` (paljastaa ottopakassa olevan punaisen kurkon ja
//   sen ottajan). Jos ensimmäinen punainen kurko on vielä käynnissä olevassa tikissä, ottaja ei ole
//   vielä selvillä (revealed.seat/team = null). Spämmiesto: yritys sallitaan kerran per vuoro; lippu
//   nollautuu jokaisessa pelatussa kortissa (play/playFromDeck). Botit eivät koskaan valitse yritystä.
// - Kaikki rules-dokumentin muunnelma-avaimet ovat skeemassa; mitään ei ole jätetty pois.

import type { Card } from '../core/cards.ts';
import { rankOf, removeCards, sortCards, standardDeck } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import type { Msg, MsgParams } from '../core/msg.ts';
import { finishedStatus, labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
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
  RuleCode,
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
  /** Vuorossa oleva on jo yrittänyt kiellettyä punaista kurkoa tällä vuorolla (nollautuu kortin pelatessa). */
  redKingTried: boolean;
}

export type RistikontraMove =
  | { type: 'play'; cards: Card[] }
  | { type: 'playFromDeck' }
  | { type: 'tryRedKing'; cards: [Card] };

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
      titleEn: 'Tie-break on equal points',
      description: 'Mitä tehdään, kun joukkueilla on yhtä monta pistettä.',
      descriptionEn: 'What happens when the teams have the same number of points.',
      default: 'cards',
      enum: ['cards', 'draw'],
      enumTitles: ['Enemmän kortteja voittaa', 'Tasapeli'],
      enumTitlesEn: ['More cards wins', 'Draw'],
    },
    maxSameRankLeads: {
      type: 'integer',
      title: 'Saman numeron aloituksia peräkkäin',
      titleEn: 'Consecutive leads of the same rank',
      description: 'Montako kertaa peräkkäin sama numero saa aloittaa uuden tikin.',
      descriptionEn: 'How many times in a row the same rank may lead a new trick.',
      default: 3,
      minimum: 1,
      maximum: 13,
    },
    forbidFourthKingBeforeDeckEmpty: {
      type: 'boolean',
      title: 'Neljättä kuningasta ei ennen pakan loppua',
      titleEn: 'No fourth king before the deck runs out',
      description: 'Viimeistä kuningasta ei saa pelata kädestä ennen kuin pakka on tyhjä.',
      descriptionEn: 'The last king may not be played from the hand until the deck is empty.',
      default: true,
    },
    lappiThreshold: {
      type: 'integer',
      title: 'Lapin pisterajan alapuolella',
      titleEn: 'Lappi below point limit',
      description: 'Joukkue, jolla on vähemmän pisteitä kuin tämä, saa lapin.',
      descriptionEn: 'A team with fewer points than this gets a lappi.',
      default: 11,
      minimum: 1,
      maximum: 120,
    },
    lappiValueInKusi: {
      type: 'integer',
      title: 'Lapin arvo kuteina',
      titleEn: 'Lappi value in kus',
      description: 'Lappi ja kusilappi vastaavat tätä määrää kusia.',
      descriptionEn: 'Lappi and kusilappi are worth this many kus.',
      default: 52,
      minimum: 1,
      maximum: 1000,
    },
    cleanseTricks: {
      type: 'integer',
      title: 'Puhdistavat viimeiset tikit',
      titleEn: 'Cleansing last tricks',
      description: 'Likainen joukkue puhdistuu voittamalla punaisen kuninkaan näistä viimeisistä tikeistä.',
      descriptionEn: 'A dirty team gets clean by winning a red king in one of these last tricks.',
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

function redKingsPlayed(state: RistikontraState): number {
  let n = 0;
  for (const t of state.tricks) for (const c of t.cards) if (RED_KINGS.includes(c)) n++;
  for (const p of state.trick) if (RED_KINGS.includes(p.card)) n++;
  return n;
}

/** Jäljellä olevat tikit käynnissä oleva mukaan lukien (Infinity kun pakkaa on vielä). */
function tricksRemaining(state: RistikontraState): number {
  if (state.deck.length > 0) return Infinity;
  let max = 0;
  for (let p = 0; p < NUM_PLAYERS; p++) {
    const n = state.hands[p].length + (state.trick.some((t) => t.player === p) ? 1 : 0);
    if (n > max) max = n;
  }
  return max;
}

/** Punainen kurko on kielletty: toinen punainen kurko ennen viimeisiä cleanseTricks tikkiä. */
function isBannedRedKing(state: RistikontraState, c: Card): boolean {
  return RED_KINGS.includes(c) && redKingsPlayed(state) >= 1 && tricksRemaining(state) > state.config.cleanseTricks;
}

/** Käden kortit, joille tarjotaan `tryRedKing` (kielletty, eikä silti pelattavissa). */
function tryableRedKings(state: RistikontraState, player: PlayerIndex): Card[] {
  if (state.redKingTried) return [];
  const playable = handPlayable(state, player);
  return sortCards(state.hands[player].filter((c) => isBannedRedKing(state, c) && !playable.includes(c)));
}

function handPlayable(state: RistikontraState, player: PlayerIndex): Card[] {
  const hand = state.hands[player];
  const leading = state.trick.length === 0;
  let ok = hand.filter((c) => !isForbiddenKing(state, c) && !isBannedRedKing(state, c) && !(leading && isStreakBlocked(state, c)));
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

/** Joukkueen tunnistusparametrit viestiin: {prefix} = joukkueen numero, {prefix}1 ja {prefix}2 = sen paikat. */
function teamParams(prefix: string, team: number): MsgParams {
  return { [prefix]: team + 1, [`${prefix}1`]: team + 1, [`${prefix}2`]: team + 3 };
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
      ...summaryOf('eng.ristikontra.result.draw', { p0: points[0], p1: points[1] }),
      details,
    };
  }
  const loserTeam = 1 - winnerTeam;
  const lappi = points[loserTeam] < cfg.lappiThreshold;
  const kusi = dirty.includes(loserTeam) && !cleansed.includes(loserTeam);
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
    kusiValue = 1;
  }
  details.loserTeam = loserTeam;
  details.kind = kind;
  details.kusiValue = kusiValue;
  details.kusilappi = kind === 'kusilappi';

  const summary = summaryOf(`eng.ristikontra.result.${kind ?? 'lost'}`, {
    ...teamParams('w', winnerTeam),
    ...teamParams('l', loserTeam),
    wp: points[winnerTeam],
    lp: points[loserTeam],
    kusi: kusiValue,
  });

  const seats = (t: number): PlayerIndex[] => [t, t + 2];
  return {
    winners: seats(winnerTeam),
    losers: seats(loserTeam),
    scores: [points[0], points[1], points[0], points[1]],
    ...summary,
    details,
  };
}

// ---------- Moduuli ----------

function init(config: RistikontraConfig, numPlayers: number, seed: Seed, dealer?: PlayerIndex): RistikontraState {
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
    turn: ((dealer ?? numPlayers - 1) + 1) % numPlayers,
    streak: { rank: 0, count: 0 },
    tricks: [],
    redKingTried: false,
  };
}

// ---------- Laittoman siirron selitys (sääntökoodit eng.rule.ristikontra.*) ----------

function explainIllegal(state: RistikontraState, player: PlayerIndex, move: RistikontraMove): RuleCode | null {
  if (move.type === 'playFromDeck') return state.deck.length === 0 ? { code: 'ristikontra.deckEmpty' } : null;
  const cards = move.cards;
  if (!Array.isArray(cards) || cards.length === 0) return null;
  if (cards.length > 1) return { code: 'ristikontra.oneCardOnly' };
  const c = cards[0];
  if (!state.hands[player].includes(c)) return null;
  if (isBannedRedKing(state, c)) return { code: 'ristikontra.redKing', params: { count: state.config.cleanseTricks } };
  if (move.type === 'tryRedKing') return null;
  if (isForbiddenKing(state, c)) return { code: 'ristikontra.fourthKing' };
  if (state.trick.length === 0 && isStreakBlocked(state, c)) {
    return { code: 'ristikontra.sameRankLead', params: { cardRank: 'A23456789TJQK'[rankOf(c) - 1], max: state.config.maxSameRankLeads } };
  }
  return null;
}

function legalMoves(state: RistikontraState, player: PlayerIndex): RistikontraMove[] {
  if (state.phase !== 'playing' || state.turn !== player) return [];
  const moves: RistikontraMove[] = handPlayable(state, player).map((c) => ({ type: 'play', cards: [c] }));
  if (state.deck.length > 0) moves.push({ type: 'playFromDeck' });
  for (const c of tryableRedKings(state, player)) moves.push({ type: 'tryRedKing', cards: [c] });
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

  if (move.type === 'tryRedKing') {
    // Ei muuta pelitilaa (vain spämmiestolippu); paljastaa ottopakassa olevan punaisen kurkon.
    s.redKingTried = true;
    let revealed: { card: Card; seat: PlayerIndex | null; team: number | null } | null = null;
    for (const t of s.tricks) {
      const rk = t.cards.find((c) => RED_KINGS.includes(c));
      if (rk !== undefined) {
        revealed = { card: rk, seat: t.winner, team: teamOf(t.winner) };
        break;
      }
    }
    if (revealed === null) {
      const rk = s.trick.find((p) => RED_KINGS.includes(p.card));
      revealed = { card: (rk as TrickPlay).card, seat: null, team: null };
    }
    events.push({ type: 'redKingRejected', player, card: move.cards[0], revealed });
    return { state: s, events };
  }
  s.redKingTried = false;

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
    events.push({ type: 'gameOver', summary: s.result.summary, summaryMsg: s.result.summaryMsg });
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
    infoMsg: { joukkue: msg('eng.ristikontra.info.team') },
  }));
  const active = state.turn === null ? [] : [state.turn];
  let status: { status: string; statusMsg?: Msg };
  if (state.phase === 'finished') status = finishedStatus(state.result, 'eng.ristikontra.gameEnded');
  else {
    const params: MsgParams = { seat: (state.turn as number) + 1, deck: state.deck.length };
    dirtyTeams.forEach((t, i) => Object.assign(params, teamParams(`d${i + 1}`, t), { [`q${i + 1}`]: queens[t] }));
    status = statusOf(`eng.ristikontra.status.dirty${dirtyTeams.length}`, params);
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
      { id: 'deck', ...labelOf('eng.common.pile.deck'), cards: [], count: state.deck.length },
      { id: 'trick', ...labelOf('eng.common.pile.trick'), cards: state.trick.map((p) => p.card), count: state.trick.length },
      {
        id: 'won0',
        ...labelOf('eng.ristikontra.pile.won', { team: 1 }),
        cards: [],
        count: state.tricks.filter((t) => teamOf(t.winner) === 0).reduce((n, t) => n + t.cards.length, 0),
      },
      {
        id: 'won1',
        ...labelOf('eng.ristikontra.pile.won', { team: 2 }),
        cards: [],
        count: state.tricks.filter((t) => teamOf(t.winner) === 1).reduce((n, t) => n + t.cards.length, 0),
      },
    ],
    ...status,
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

function moveMsg(move: RistikontraMove): Msg {
  if (move.type === 'playFromDeck') return msg('eng.ristikontra.move.playFromDeck');
  if (move.type === 'tryRedKing') return msg('eng.ristikontra.move.tryRedKing', { moveCard: move.cards[0] });
  return msg('eng.ristikontra.move.play', { moveCard: move.cards[0] });
}

const moveLabel = (move: RistikontraMove): string => renderMsg(moveMsg(move));

export const ristikontra: GameModule<RistikontraConfig, RistikontraState, RistikontraMove, RistikontraView> = {
  id: 'ristikontra',
  name: 'Ristikontra',
  nameEn: 'Ristikontra',
  minPlayers: NUM_PLAYERS,
  maxPlayers: NUM_PLAYERS,
  configSchema: CONFIG_SCHEMA,
  presets: [
    { id: 'perinteinen', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
    { id: 'tasapeli', name: 'Tasapeli sallittu', nameEn: 'Draw allowed', config: { tieBreak: 'draw' } },
    {
      id: 'vapaa',
      name: 'Vapaa (ei kuningaskieltoa, 4 aloitusta)',
      nameEn: 'Free (no king restriction, 4 leads)',
      config: { forbidFourthKingBeforeDeckEmpty: false, maxSameRankLeads: 4 },
    },
  ],
  fullDeck: () => standardDeck(),
  init,
  activePlayers: (state) => (state.turn === null ? [] : [state.turn]),
  legalMoves,
  explainIllegal,
  apply,
  view,
  allCards,
  moveLabel,
  moveMsg,
};
