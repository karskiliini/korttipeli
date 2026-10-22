// Laistokasino (suomalainen), 2–4 pelaajaa. Rakentuu kasinon (kasino.ts) yhteiselle logiikalle:
// otto-optiot, mökit, jako ja kasinon pisteytyksen osat. Erot: ottopakko, pisteitä vältetään,
// tasatilanteiden säännöt, kierros- tai pisteisiin asti -lopetus ja 8 kortin poisto.
//
// Tulkinnat:
// - Ottaminen on pakollista: jos pelatulla kortilla voi ottaa, juuri sitä korttia ei saa laittaa pöytään.
// - Kääntöpakka: kuten kasinossa (ks. kasino.ts): otetut kortit ovat omassa pakassa kuvapuoli alas, view()
//   ei paljasta niitä eikä johdettuja tietoja (padat, korttimäärävertailu, pistetilanne) kenellekään ennen
//   kierroksen/pelin päättymistä; pakan koko ja mökit (julkinen tapahtuma) näkyvät. Pisteet (`scores`)
//   ovat päättyneiden kierrosten pisteitä. Pelin päätyttyä pakat paljastetaan.
// - Oletuspaikkamäärä on 2 (defaultPlayers). Esiasetus "Pareittain" vaatii 4 pelaajaa (parit 0+2, 1+3),
//   joten sen `players` on 4: muuten oletuspöytä ei kävisi esiasetukseen.
// - Ottopakko koskee pelattua korttia, ei koko kättä: toisen kortin saa pöydätä, jos juuri sillä ei voi ottaa.
//   Otto on aina maksimaalinen; vaihtoehtoja jää vain, jos niissä lähtee eri patakortit.
// - Pisteet: kasinon pisteytys (ruutu-10 2, pata-2 1, ässät 1/kpl, eniten kortteja 1, eniten patoja 2,
//   mökit 1/kpl), mutta eniten pisteitä saanut häviää ja muut voittavat.
// - Kortit tasan (useammalla eniten kortteja): korttipistettä ei anneta kenellekään eikä se siirry
//   seuraavaan jakoon. Padat tasan: kumpikin tasapelaaja saa 1 p. scoreRound antaa tasapelin patopisteen
//   nollana ja kantaa sen, joten patopisteet korjataan endRoundissa.
// - Yksi kierros (singleRound) = koko pakka. Kierroksen jälkeen eniten pisteitä saanut häviää; jos
//   useampi on tasan kärjessä, kaikki kärkipelaajat häviävät; jos kaikilla on sama pistemäärä, tasapeli
//   (kenenkään ei häviä).
// - toScore: kierroksia kunnes yksikäsitteisellä kärjellä on >= loseAtScore pistettä; hän häviää.
//   Jos kärki on tasan, pelataan uusi kierros (kuten kasinon tasapisteissä).
// - removeEightCards: jokaisen kierroksen alussa poistetaan 8 korttia pakan lopusta (kuvapuoli alas). Ne ovat
//   tilan kentässä `removed`; näkymässä pino `removed` näkyy vain korttimääränä ja kortit paljastetaan
//   kaikille vasta pelin päätyttyä (toScore: viimeisen kierroksen pino). allCards sisältää ne. Koska 8 poisto voi jättää
//   jaon epätasaiseksi (esim. 3 pelaajaa), viimeinen vajaa jako annetaan kortti kerrallaan kiertäen
//   jakajan jälkeisestä paikasta (erot enintään 1 kortti); ilman kortteja jäävä paikka ohitetaan.
// - Mökit: kasinon muunnelmat mokkiMode (normal | none | onlyOne) ja mokkiInLastDeal toimivat kuten
//   kasinossa (mokkiAfterSweep). Mökki on laistossa +1 p eli haitta, joten `none` ja `onlyOne` ovat
//   nimenomaan pelaajaa suojaavia. Oletukset ovat kasinon: normal, viimeisessä jaossa ei mökkejä eli
//   pakan loputtua ei tule mökkiä. noMokkiAfter10 on tarkoituksella jätetty laistosta pois (käyttäjän
//   päätös: sääntö "mökkiä ei tule kun pakka loppunut" riittää). Vanha tallennettu noMokkiAfter10-avain
//   pudotetaan init-vaiheessa ennen validointia, joten vanhat pöydät latautuvat. Jäännöksen ottaja ei saa lisäpistettä
//   (lastCaptureScores ei ole käytössä: bonuspiste olisi laistossa rangaistus ja rikkoisi säännön).
// - partnership (vain 4 pelaajaa): parit 0+2 ja 1+3 kuten kasinossa (numUnits/unitOf). Otetut kortit,
//   mökit ja pisteet lasketaan pareittain (state.captured/mokit/scores indeksoidaan yksiköllä, ei paikalla).
//   Kortti- ja patatasapelit ratkaistaan pareittain samoilla laistosäännöillä. Hävinnyt on pari: kärkipari
//   (singleRound: eniten pisteitä; toScore: yksikäsitteinen kärkipari jolla >= loseAtScore) häviää, ja
//   tulos `losers` sisältää molemmat paikat, `winners` toisen parin paikat. Tasapisteissä (singleRound)
//   tasapeli kuten ilman paria. result.scores on paikoittain (kunkin paikan parin pisteet).
// - Ei tuotu kasinosta: exactTarget (tavoite pitää osua tasan) -- laistossa pyritään välttämään rajaa,
//   joten "osu tasan tai putoa" -logiikka kääntyisi merkityksettömäksi ja loseAtScore määrittelee jo
//   häviön; buildingCasino -- rakennukset kytkeytyisivät ottopakkoon (omistajan pakko, rakennuksen
//   kaappaus) ja pisteytykseen (3/1 p) ristiriitaisesti, ja rakentaminen on pisteiden hamuamista.
//   Myöskään targetScore, stopImmediately, refillImmediately, splitTies ja lastCaptureScores eivät
//   sovi: ne korvataan laistokasinon omilla säännöillä tai muuttaisivat ottopakkoa/tasasääntöjä.
// - Kuvakortit ovat summaotoissa numeerisia (J=11, Q=12, K=13), joten esimerkiksi K ottaa Q+A:n.
// - Jos kierroksella ei otettu kertaakaan, pöydän kortit jäävät "dead"-pinoon eivätkä anna pisteitä.
// - Rajoitus perittynä kasinosta: otto-optioissa huomioidaan pöydän 30 ensimmäistä korttia. Jos pöydällä
//   on enemmän, ottopakko ei näe yli 30. kortin ottoja.

import type { Card } from '../core/cards.ts';
import { removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import type { Msg } from '../core/msg.ts';
import { finishedStatus, labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
import { requireLegal } from '../core/moves.ts';
import type { Seed } from '../core/rng.ts';
import { seedRng } from '../core/rng.ts';
import { ConfigError } from '../core/types.ts';
import type {
  ApplyResult,
  BaseMove,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  PileView,
  PlayerIndex,
  PlayerView,
  Viewer,
} from '../core/types.ts';
import type { CasinoResultDetails, DealSummary, MokkiMode } from './kasino.ts';
import {
  buildDealSummary,
  captureGroups,
  captureOptions,
  dealNewDeal,
  explainCasinoMove,
  HAND_SIZE,
  handValue,
  mokkiAfterSweep,
  mokkiChange,
  numUnits,
  removedPileView,
  scoreRound,
  TABLE_START,
  takenPileView,
  unitOf,
} from './kasino.ts';

// ---------- Tyypit ----------

export type EndCondition = 'singleRound' | 'toScore';

export interface LaistokasinoConfig {
  removeEightCards: boolean;
  endCondition: EndCondition;
  loseAtScore: number;
  mustCapture: boolean;
  mokkiMode: MokkiMode;
  mokkiInLastDeal: boolean;
  partnership: boolean;
  spadesTie: 'split1each';
  cardsTie: 'noPoint';
}

export interface LaistokasinoMove extends BaseMove {
  type: 'capture' | 'trail';
  /** Pelattu käsikortti (yksi kortti). */
  cards: Card[];
  /** Otettavat pöytäkortit (vain capture). */
  take?: Card[];
}

export interface LaistokasinoState extends BaseState<LaistokasinoConfig> {
  hands: Card[][];
  table: Card[];
  deck: Card[];
  /** Kierroksen alussa poistetut kortit (removeEightCards); eivät näy, mutta kuuluvat pakkaan. */
  removed: Card[];
  /** Otetut kortit yksiköittäin (yksikkö = paikka, parikasinossa pari). */
  captured: Card[][];
  /** Tämän kierroksen mökit yksiköittäin. */
  mokit: number[];
  /** Kertyneet pisteet yksiköittäin. */
  scores: number[];
  dealer: PlayerIndex;
  current: PlayerIndex;
  lastCapturer: PlayerIndex | null;
  roundNo: number;
  /** Kortit joita kukaan ei saanut (jos kukaan ei ottanut koko kierroksella). */
  dead: Card[];
  /** Päättyneiden kierrosten pisteyhteenvedot (koko kääntöpakat); paljastetaan kierroksen päätyttyä. */
  roundSummaries?: DealSummary[];
}

export interface LaistokasinoView extends BaseView {
  roundNo: number;
  /** Pisteet yksiköittäin (parikasinossa 2 kpl). */
  unitScores: number[];
}

// ---------- Vakiot ja apufunktiot ----------

const CAPTURE_OPTS = { faceCardsNumeric: true } as const;
const REMOVED_PER_ROUND = 8;

function seats(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

function clone(state: LaistokasinoState): LaistokasinoState {
  return JSON.parse(JSON.stringify(state)) as LaistokasinoState;
}

/** Seuraava paikka `from`:n jälkeen, jolla on käsikortteja (kasinon nextSeat, kopioitu). */
function nextSeat(state: LaistokasinoState, from: PlayerIndex): PlayerIndex {
  const n = state.numPlayers;
  for (let i = 1; i <= n; i++) {
    const p = (from + i) % n;
    if (state.hands[p].length > 0) return p;
  }
  return from;
}

/** Paikat, joilla on suurin arvo (tyhjä, jos suurin on 0 tai pienempi). */
function leadersOf(counts: readonly number[]): number[] {
  const max = Math.max(...counts);
  return max <= 0 ? [] : seats(counts.length).filter((i) => counts[i] === max);
}

/** Yksikäsitteinen kärki tai null (tasan). */
function uniqueLeader(scores: readonly number[]): PlayerIndex | null {
  const max = Math.max(...scores);
  const top = seats(scores.length).filter((i) => scores[i] === max);
  return top.length === 1 ? top[0] : null;
}

/** Kierroksen häviäjät singleRound-tilassa: kärki, tai tyhjä jos kaikilla sama pistemäärä. */
function singleRoundLosers(scores: readonly number[]): PlayerIndex[] {
  const max = Math.max(...scores);
  const top = seats(scores.length).filter((i) => scores[i] === max);
  return top.length === scores.length ? [] : top;
}

// ---------- Konfiguraatio ----------

const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    removeEightCards: {
      type: 'boolean',
      title: 'Poista 8 korttia',
      titleEn: 'Remove 8 cards',
      description: 'Kierroksen alussa 8 korttia pannaan syrjään kuvapuoli alas; ne paljastetaan pelin päätyttyä.',
      descriptionEn: 'At the start of the round 8 cards are set aside face down; they are revealed when the game ends.',
      default: false,
    },
    endCondition: {
      type: 'string',
      title: 'Lopetus',
      titleEn: 'Game end',
      description: 'Yksi kierros (koko pakka) tai pelataan pisteisiin asti.',
      descriptionEn: 'A single round (the whole deck) or play until a score is reached.',
      default: 'singleRound',
      enum: ['singleRound', 'toScore'],
      enumTitles: ['Yksi kierros', 'Pisteisiin asti'],
      enumTitlesEn: ['Single round', 'Until score reached'],
    },
    loseAtScore: {
      type: 'integer',
      title: 'Häviörajapisteet',
      titleEn: 'Losing score',
      description: 'Pisteisiin asti -tilassa tämän pistemäärän saavuttanut kärkipelaaja häviää.',
      descriptionEn: 'In play-to-score mode the leading player who reaches this score loses.',
      default: 16,
      minimum: 1,
      maximum: 99,
    },
    mustCapture: {
      type: 'boolean',
      title: 'Ottopakko',
      titleEn: 'Forced capture',
      description: 'Jos pelatulla kortilla voi ottaa, sillä on otettava eikä sitä saa panna pöytään.',
      descriptionEn: 'If the played card can capture, it must capture and cannot be trailed.',
      default: true,
      readOnly: true,
    },
    mokkiMode: {
      type: 'string',
      title: 'Mökit',
      titleEn: 'Sweeps',
      description: 'Pöydän tyhjennys antaa mökin, joka on laistossa +1 piste (haitta).',
      descriptionEn: 'Clearing the table gives a sweep, which is +1 point (a penalty) in laisto.',
      default: 'normal',
      enum: ['normal', 'none', 'onlyOne'],
      enumTitles: ['Normaali', 'Ei mökkejä', 'Enintään yksi kierroksessa'],
      enumTitlesEn: ['Normal', 'No sweeps', 'At most one per round'],
    },
    mokkiInLastDeal: {
      type: 'boolean',
      title: 'Mökit viimeisessä jaossa',
      titleEn: 'Sweeps in the last deal',
      description: 'Pöydän tyhjennys lasketaan mökiksi (pisteeksi) myös viimeisessä kortinjaossa.',
      descriptionEn: 'Clearing the table counts as a sweep (a point) in the last deal of cards too.',
      default: false,
    },
    partnership: {
      type: 'boolean',
      title: 'Pareittain',
      titleEn: 'Partnership',
      description: 'Vain 4 pelaajalla: paikat 1+3 ja 2+4 ovat pareja. Pisteet lasketaan pareittain ja häviäjä on pari.',
      descriptionEn: '4 players only: seats 1+3 and 2+4 are partners. Points are counted per pair and the loser is a pair.',
      default: false,
    },
    spadesTie: {
      type: 'string',
      title: 'Patatasapeli',
      titleEn: 'Spades tie',
      description: 'Padat tasan: kumpikin tasapelaaja saa 1 pisteen.',
      descriptionEn: 'Spades tied: each tied player gets 1 point.',
      default: 'split1each',
      enum: ['split1each'],
      enumTitles: ['Jaetaan, 1 p kullekin'],
      enumTitlesEn: ['Split, 1 pt each'],
      readOnly: true,
    },
    cardsTie: {
      type: 'string',
      title: 'Korttitasapeli',
      titleEn: 'Cards tie',
      description: 'Kortit tasan: korttipistettä ei anneta kenellekään.',
      descriptionEn: 'Cards tied: nobody gets the card point.',
      default: 'noPoint',
      enum: ['noPoint'],
      enumTitles: ['Ei pistettä'],
      enumTitlesEn: ['No point'],
      readOnly: true,
    },
  },
};

const presets: ConfigPreset<LaistokasinoConfig>[] = [
  { id: 'traditional', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
  { id: 'toScore16', name: 'Pisteisiin 16', nameEn: 'To 16 points', config: { endCondition: 'toScore' } },
  { id: 'eight', name: 'Kahdeksan pois', nameEn: 'Eight removed', config: { removeEightCards: true } },
  { id: 'noMokki', name: 'Ei mökkejä', nameEn: 'No sweeps', config: { mokkiMode: 'none' } },
  { id: 'partnership', name: 'Pareittain (4 pelaajaa)', nameEn: 'Partnership (4 players)', config: { partnership: true }, players: 4 },
];

// ---------- Kierros ja tilanmuutokset ----------

/** Uusi kierros: täysi pakka, sekoitus, poistetut kortit, aloitusjako. */
function startRound(state: LaistokasinoState, events: GameEvent[]): void {
  const n = state.numPlayers;
  const d = dealNewDeal(state.rng, n, HAND_SIZE, TABLE_START);
  state.rng = d.rng;
  state.hands = d.hands;
  state.table = d.table;
  state.deck = d.deck;
  state.removed = state.config.removeEightCards
    ? state.deck.splice(state.deck.length - REMOVED_PER_ROUND, REMOVED_PER_ROUND)
    : [];
  const u = numUnits(state.config, n);
  state.captured = seats(u).map(() => []);
  state.mokit = seats(u).map(() => 0);
  state.lastCapturer = null;
  state.dead = [];
  state.current = nextSeat(state, state.dealer);
  events.push({ type: 'newRound', roundNo: state.roundNo, table: [...state.table], deckCount: state.deck.length });
  state.hands.forEach((h, p) => events.push({ type: 'dealHand', player: p, cards: [...h], visibleTo: [p] }));
}

/** Kun kaikki kädet ovat tyhjiä ja pakkaa on jäljellä: jaetaan 4 kutakin paikkaa järjestyksessä. */
function dealHands(state: LaistokasinoState, events: GameEvent[]): void {
  const n = state.numPlayers;
  if (state.deck.length >= n * HAND_SIZE) {
    for (let p = 0; p < n; p++) {
      const dealt = state.deck.splice(state.deck.length - HAND_SIZE, HAND_SIZE);
      state.hands[p] = dealt;
      events.push({ type: 'dealHand', player: p, cards: [...dealt], visibleTo: [p] });
    }
    return;
  }
  // Vajaa viimeinen jako: kortti kerrallaan kiertäen jakajan jälkeisestä paikasta, jolloin kenellekään
  // ei tule enempää kuin yksi kortti yli muiden. Ilman kortteja jääneet ohitetaan vuorossa (nextSeat).
  const dealtTo: Card[][] = seats(n).map(() => []);
  for (let i = 0; state.deck.length > 0; i++) {
    dealtTo[(state.dealer + 1 + i) % n].push(state.deck.pop() as Card);
  }
  for (let p = 0; p < n; p++) {
    state.hands[p] = dealtTo[p];
    events.push({ type: 'dealHand', player: p, cards: [...dealtTo[p]], visibleTo: [p] });
  }
}

/** Yksikön paikat (yksilöpelissä vain se paikka, parikasinossa parin molemmat). */
function unitSeats(config: LaistokasinoConfig, numPlayers: number, unit: number): PlayerIndex[] {
  return seats(numPlayers).filter((p) => unitOf(config, p) === unit);
}

/** Päättää pelin; `loserUnits` ovat häviävät yksiköt (tyhjä = tasapeli). */
function finish(state: LaistokasinoState, loserUnits: number[], events: GameEvent[]): void {
  const n = state.numPlayers;
  const cfg = state.config;
  const losers = loserUnits.flatMap((u) => unitSeats(cfg, n, u)).sort((a, b) => a - b);
  const winners = seats(n).filter((p) => !losers.includes(p));
  const perSeat = seats(n).map((p) => state.scores[unitOf(cfg, p)]);
  let sum: { summary: string; summaryMsg: Msg };
  if (losers.length === 0) {
    sum = summaryOf('eng.laistokasino.result.tie');
  } else {
    const seatsText = cfg.partnership ? losers.map((p) => p + 1).join('+') : losers.map((p) => p + 1).join(', ');
    const pts = perSeat[losers[0]];
    sum = summaryOf(
      `eng.laistokasino.result.${cfg.endCondition === 'toScore' ? 'reached' : 'most'}.${cfg.partnership ? 'team' : 'seat'}`,
      { seats: seatsText, points: pts },
    );
  }
  state.phase = 'finished';
  const details: CasinoResultDetails = { lowerIsBetter: true, deals: [...(state.roundSummaries ?? [])] };
  state.result = { winners, losers, scores: perSeat, ...sum, details: details as unknown as Record<string, unknown> };
  events.push({ type: 'gameEnd', winners, losers, scores: perSeat });
}

function endRound(state: LaistokasinoState, events: GameEvent[]): void {
  const cfg = state.config;
  if (state.table.length > 0) {
    if (state.lastCapturer !== null) {
      state.captured[unitOf(cfg, state.lastCapturer)].push(...state.table);
      events.push({ type: 'sweepRest', player: state.lastCapturer, cards: [...state.table] });
    } else {
      state.dead.push(...state.table);
    }
    state.table = [];
  }
  // cardsTie noPoint: scoreRound ei anna tasapelin korttipistettä eikä sitä tässä kanneta (carry hylätään).
  // spadesTie split1each: scoreRound antaa tasapelin patopisteen nollana, korjataan 1 p kullekin.
  const rs = scoreRound({ piles: state.captured, mokit: state.mokit, carryCards: 0, carrySpades: 0, splitTies: false });
  const spadeLeaders = leadersOf(state.captured.map((p) => p.filter((c) => suitOf(c) === 'S').length));
  if (spadeLeaders.length > 1) for (const p of spadeLeaders) rs.parts[p].spades = 1;
  const points = rs.parts.map(
    (p) => p.tenOfDiamonds + p.twoOfSpades + p.aces + p.cards + p.spades + p.mokit + p.bonus,
  );
  state.scores = state.scores.map((v, i) => v + points[i]);
  const summary = buildDealSummary({
    dealNo: state.roundNo,
    piles: state.captured,
    parts: rs.parts,
    points,
    cumulative: state.scores,
    removed: state.removed,
    dead: state.dead,
    config: cfg,
    numPlayers: state.numPlayers,
  });
  state.roundSummaries = [...(state.roundSummaries ?? []), summary];
  events.push({ type: 'roundScore', points, parts: rs.parts, scores: [...state.scores], summary });

  if (cfg.endCondition === 'singleRound') {
    finish(state, singleRoundLosers(state.scores), events);
    return;
  }
  const top = uniqueLeader(state.scores);
  if (top !== null && state.scores[top] >= cfg.loseAtScore) {
    finish(state, [top], events);
    return;
  }
  state.roundNo += 1;
  state.dealer = (state.dealer + 1) % state.numPlayers;
  startRound(state, events);
}

// ---------- Moduuli ----------

function init(partialConfig: LaistokasinoConfig, numPlayers: number, seed: Seed, dealer?: PlayerIndex): LaistokasinoState {
  checkPlayerCount(laistokasino, numPlayers);
  // Poistettu asetus (noMokkiAfter10) pudotetaan, jotta vanhat tallennetut configit hyväksytään.
  const current: Record<string, unknown> = { ...partialConfig };
  delete current.noMokkiAfter10;
  // Ennen sääntömuutosta tallennetuissa pöydissä arvo voi olla false; uusi kiinteä sääntö voittaa sen.
  current.mustCapture = true;
  const config = { ...resolveConfig<LaistokasinoConfig>(configSchema, current), mustCapture: true };
  if (config.partnership && numPlayers !== 4) {
    throw new ConfigError('Laistokasino: pareittain voi pelata vain neljällä pelaajalla');
  }
  const state: LaistokasinoState = {
    game: 'laistokasino',
    config,
    numPlayers,
    rng: seedRng(seed),
    phase: 'playing',
    result: null,
    hands: [],
    table: [],
    deck: [],
    removed: [],
    captured: [],
    mokit: [],
    scores: seats(numUnits(config, numPlayers)).map(() => 0),
    dealer: dealer ?? numPlayers - 1,
    current: 0,
    lastCapturer: null,
    roundNo: 1,
    dead: [],
  };
  startRound(state, []);
  return state;
}

function activePlayers(state: LaistokasinoState): PlayerIndex[] {
  return state.phase === 'playing' ? [state.current] : [];
}

function legal(state: LaistokasinoState, player: PlayerIndex): LaistokasinoMove[] {
  if (state.phase !== 'playing' || player !== state.current) return [];
  const moves: LaistokasinoMove[] = [];
  for (const c of sortCards(state.hands[player])) {
    const options = captureOptions(state.table, c, CAPTURE_OPTS);
    for (const take of options) moves.push({ type: 'capture', cards: [c], take });
    if (options.length === 0) moves.push({ type: 'trail', cards: [c] });
  }
  return moves;
}

function apply(
  state: LaistokasinoState,
  player: PlayerIndex,
  move: LaistokasinoMove,
): ApplyResult<LaistokasinoState> {
  const m = requireLegal<LaistokasinoConfig, LaistokasinoState, LaistokasinoMove>(laistokasino, state, player, move);
  const s = clone(state);
  const events: GameEvent[] = [];
  const card = m.cards[0];
  s.hands[player] = removeCards(s.hands[player], [card]);
  if (m.type === 'trail') {
    s.table.push(card);
    events.push({ type: 'trail', player, card });
  } else {
    const take = m.take ?? [];
    s.table = removeCards(s.table, take);
    const unit = unitOf(s.config, player);
    s.captured[unit].push(card, ...take);
    s.lastCapturer = player;
    events.push({
      type: 'capture',
      player,
      card,
      take: [...take],
      captureGroups: captureGroups(take, card, CAPTURE_OPTS),
      captureValue: handValue(card),
    });
    if (s.table.length === 0) {
      const before = s.mokit;
      const cfg = s.config;
      const blocked = s.deck.length === 0 && !cfg.mokkiInLastDeal;
      s.mokit = mokkiAfterSweep(before, unit, { mode: cfg.mokkiMode, blocked });
      if (s.mokit.some((v, i) => v !== before[i])) events.push({ type: 'mokki', player, mokit: [...s.mokit], ...mokkiChange(before, s.mokit, unit) });
    }
  }
  if (s.hands.every((h) => h.length === 0)) {
    if (s.deck.length > 0) {
      dealHands(s, events);
      events.push({ type: 'dealMore', deckCount: s.deck.length });
      s.current = nextSeat(s, s.dealer);
    } else {
      endRound(s, events);
    }
  } else {
    s.current = nextSeat(s, player);
  }
  return { state: s, events };
}

function view(state: LaistokasinoState, viewer: Viewer): LaistokasinoView {
  const cfg = state.config;
  const players: PlayerView[] = state.hands.map((h, p) => {
    const u = unitOf(cfg, p);
    const pv: PlayerView = {
      handCount: h.length,
      score: state.scores[u],
      info: {
        'Mökit': state.mokit[u],
      },
      infoMsg: { 'Mökit': msg('eng.casino.info.sweeps') },
    };
    if (viewer === p) pv.hand = sortCards(h);
    return pv;
  });
  const piles: PileView[] = [
    { id: 'table', ...labelOf('eng.common.pile.table'), cards: [...state.table], count: state.table.length },
    { id: 'deck', ...labelOf('eng.common.pile.deck'), cards: [], count: state.deck.length },
  ];
  state.captured.forEach((cs, p) => {
    piles.push(takenPileView(p, cs, cfg.partnership, state.phase === 'finished'));
  });
  const removedPile = removedPileView(state.removed, state.phase === 'finished');
  if (removedPile) piles.push(removedPile);
  if (state.dead.length > 0) {
    piles.push({ id: 'dead', ...labelOf('eng.casino.pile.dead'), cards: [...state.dead], count: state.dead.length });
  }
  const status =
    state.phase === 'finished'
      ? finishedStatus(state.result)
      : statusOf(cfg.endCondition === 'toScore' ? 'eng.laistokasino.statusLimit' : 'eng.laistokasino.status', {
          round: state.roundNo,
          seat: state.current + 1,
          scores: state.scores.join(' – '),
          ...(cfg.endCondition === 'toScore' ? { limit: cfg.loseAtScore } : {}),
        });
  return {
    game: state.game,
    viewer,
    numPlayers: state.numPlayers,
    phase: state.phase,
    result: state.result,
    activePlayers: activePlayers(state),
    players,
    piles,
    ...status,
    roundNo: state.roundNo,
    unitScores: [...state.scores],
  };
}

function moveMsg(move: LaistokasinoMove): Msg {
  return move.type === 'trail'
    ? msg('eng.casino.move.trail', { moveCard: move.cards[0] })
    : msg('eng.casino.move.capture', { moveCard: move.cards[0], takeCards: (move.take ?? []).join(',') });
}

function moveDetails(state: LaistokasinoState, player: PlayerIndex, move: LaistokasinoMove): Record<string, unknown> | undefined {
  if (move.type !== 'capture') return undefined;
  const take = move.take ?? [];
  const unit = unitOf(state.config, player);
  const blocked = state.deck.length === 0 && !state.config.mokkiInLastDeal;
  const after = take.length === state.table.length
    ? mokkiAfterSweep(state.mokit, unit, { mode: state.config.mokkiMode, blocked })
    : state.mokit;
  return {
    captureGroups: captureGroups(take, move.cards[0], CAPTURE_OPTS),
    captureValue: handValue(move.cards[0]),
    mokki: after[unit] > state.mokit[unit],
    mokkiCancelled: mokkiChange(state.mokit, after, unit).cancelled,
  };
}

export const laistokasino: GameModule<LaistokasinoConfig, LaistokasinoState, LaistokasinoMove, LaistokasinoView> = {
  id: 'laistokasino',
  name: 'Laistokasino',
  nameEn: 'Laistocasino',
  minPlayers: 2,
  maxPlayers: 4,
  defaultPlayers: 2,
  configSchema,
  presets,
  fullDeck: () => standardDeck(),
  init,
  activePlayers,
  legalMoves: legal,
  explainIllegal: (state, player, move) => {
    const card = Array.isArray(move.cards) && move.cards.length === 1 ? move.cards[0] : null;
    const hasCapture = card !== null && captureOptions(state.table, card, CAPTURE_OPTS).length > 0;
    return explainCasinoMove(move, state.hands[player], state.table, [], CAPTURE_OPTS, { mustCapture: true, hasCapture });
  },
  apply,
  view,
  allCards: (state) => [
    ...state.hands.flat(),
    ...state.table,
    ...state.deck,
    ...state.removed,
    ...state.captured.flat(),
    ...state.dead,
  ],
  moveLabel: (move) => renderMsg(moveMsg(move)),
  moveMsg,
  moveDetails,
};
