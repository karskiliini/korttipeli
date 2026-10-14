// Kasino (suomalainen), 2–4 pelaajaa, 4 pelaajalla myös pareittain (paikat 0+2 ja 1+3).
// Moduulin yhteinen logiikka (arvot, otto-optiot, mökit, pisteytys, jako) on viety erikseen,
// jotta Laistokasino voi rakentua tämän päälle vaihtamalla ottopakon ja pisteytyksen suunnan.
//
// Tulkinnat:
// - Arvot: kädessä A=14, pata-2=15, ruutu-10=16, muut numerokortit omalla arvollaan, J/Q/K 11/12/13.
//   Pöydässä A=1, pata-2=2, ruutu-10=10. Ottoryhmän (yksi tai useampi pöytäkortti) summan pitää
//   olla täsmälleen pelatun käsikortin arvo. Käsiässä (14) ottaa siis pöydästä esim. 5+9.
// - faceCardsNumeric=false (oletus): pöydän kuvakortit (11–13) eivät kuulu summiin, ne otetaan vain
//   yksittäin samanarvoisella kuvalla. true: kuvat toimivat summissa arvoillaan 11–13 (J+A = Q).
// - Siirto "capture": cards=[käsikortti], take=otettavien pöytäkorttien joukko (sortCards-järjestys).
//   Siirron identiteetti on otettujen korttien joukko, ei ryhmittely. Sallittuja ovat kaikki joukot,
//   jotka voi osittaa erillisiin ryhmiin joiden summa = käsikortin arvo (osittaiset otot sallittu,
//   ottaminen ei ole pakollista; "trail" on aina sallittu).
// - Siirtolistan koko rajataan (MAX_CAPTURE_OPTIONS = 300 otettavaa joukkoa per käsikortti, ja
//   pöydältä huomioidaan enintään 30 ensimmäistä korttia). Raja ei käytännössä toteudu normaalipelissä.
// - Mökki: pöydän tyhjennys oton seurauksena. Jos kaikilla muilla (parikasinossa vastustajilla) on
//   vähintään yksi mökki, jokaiselta heistä poistuu yksi mökki (oton tekijä saa silti omansa).
//   Mökit lasketaan jaon lopussa 1 p/kpl. Viimeisessä kortinjaossa (pakka tyhjä) ei mökkejä, ellei
//   mokkiInLastDeal. mokkiMode: normal | none (ei mökkejä) | onlyOne (enintään yksi mökki per
//   pelaaja/joukkue jakoa kohti). noMokkiAfter10: yksikkö jolla on jakoa aloittaessa jo >= 10 p
//   ei saa mökkejä. Kun jaon viimeinen ottaja saa pöydän jäännöksen, se ei ole mökki; lastCaptureScores
//   antaa siitä +1 p (jos jäännöstä oli).
// - Jako: 4 korttia jokaiselle + 4 pöytään; kun kädet tyhjenevät, 4 lisää vain pelaajille.
//   2 p: 6 kierrosta, 3 p: 4, 4 p: 3. "Viimeinen kortinjako" = jako, jonka jälkeen pakka on tyhjä.
//   refillImmediately (pakkakasino): pelaajat nostavat kortin heti pelaamansa tilalle, "viimeinen
//   jako" alkaa kun pakka on tyhjä.
// - Pisteet: ruutu-10 2, pata-2 1, ässät 1/kpl, eniten kortteja 1, eniten patoja 2, mökit 1/kpl.
//   Tasapelissä kortti- tai patapiste siirtyy (kertyy) seuraavan jaon voittajalle; splitTies=true:
//   piste jaetaan, jokainen tasapelaaja saa täyden pisteen. Pareittain kortit ja mökit lasketaan
//   joukkueittain.
// - Peli päättyy jaon lopussa, kun joku yksikkö on saavuttanut targetScore. Suurin pistemäärä voittaa;
//   jos suurin on tasan useammalla, pelataan uusi jako. stopImmediately: peli päättyy heti kun
//   yksikön alustava pistemäärä (pisteet + ässät/ruutu-10/pata-2 + mökit otettuina) saavuttaa
//   tavoitteen (kortti- ja patapisteitä ei lasketa kesken jaon).
// - exactTarget: tavoite pitää osua tasan; jos jaon lopussa pistemäärä ylittää tavoitteen, se
//   pudotetaan arvoon tavoite − overshootPenalty (vähintään 0).
// - buildingCasino (rakennuskasino) jätetty pois.

import type { Card } from '../core/cards.ts';
import { cardName, rankOf, removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import { canonicalJson, requireLegal } from '../core/moves.ts';
import type { RngState, Seed } from '../core/rng.ts';
import { seedRng, shuffle } from '../core/rng.ts';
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
import { ConfigError } from '../core/types.ts';

// ---------- Tyypit ----------

export type MokkiMode = 'normal' | 'none' | 'onlyOne';

export interface KasinoConfig {
  targetScore: number;
  stopImmediately: boolean;
  exactTarget: boolean;
  overshootPenalty: number;
  faceCardsNumeric: boolean;
  refillImmediately: boolean;
  lastCaptureScores: boolean;
  splitTies: boolean;
  mokkiMode: MokkiMode;
  mokkiInLastDeal: boolean;
  noMokkiAfter10: boolean;
  partnership: boolean;
}

export interface KasinoMove extends BaseMove {
  type: 'capture' | 'trail';
  /** Pelattu käsikortti (yksi kortti). */
  cards: Card[];
  /** Otettavat pöytäkortit (vain capture). */
  take?: Card[];
}

export interface KasinoState extends BaseState<KasinoConfig> {
  hands: Card[][];
  table: Card[];
  deck: Card[];
  /** Otetut kortit yksiköittäin (yksikkö = paikka tai parikasinossa joukkue seat % 2). */
  captured: Card[][];
  /** Tämän jaon mökit yksiköittäin. */
  mokit: number[];
  /** Jaon lopussa annettava lisäpiste (lastCaptureScores) yksiköittäin. */
  bonus: number[];
  /** Kertyneet pisteet yksiköittäin. */
  scores: number[];
  carryCards: number;
  carrySpades: number;
  dealer: PlayerIndex;
  current: PlayerIndex;
  lastCapturer: PlayerIndex | null;
  dealNo: number;
  /** Kortit joita kukaan ei saanut (jos kukaan ei ottanut koko jaon aikana). */
  dead: Card[];
  /** Yksiköiden pisteet jaon alussa (noMokkiAfter10). */
  scoresAtDealStart: number[];
}

export interface KasinoView extends BaseView {
  dealNo: number;
  /** Pisteet yksiköittäin (pareittain 2 kpl). */
  unitScores: number[];
}

// ---------- Yhteinen logiikka (uudelleenkäytettävä) ----------

export const MAX_CAPTURE_OPTIONS = 300;
const MAX_TABLE_CONSIDERED = 30;
export const HAND_SIZE = 4;
export const TABLE_START = 4;

export function isFace(c: Card): boolean {
  return rankOf(c) >= 11;
}

/** Kortin arvo kädessä: A=14, pata-2=15, ruutu-10=16, muut 2–13. */
export function handValue(c: Card): number {
  if (c === '2S') return 15;
  if (c === 'TD') return 16;
  const r = rankOf(c);
  return r === 1 ? 14 : r;
}

/** Kortin arvo pöydässä: A=1, pata-2=2, ruutu-10=10, muut 2–13. */
export function tableValue(c: Card): number {
  if (c === '2S') return 2;
  return rankOf(c);
}

export interface CaptureOptionsConfig {
  faceCardsNumeric: boolean;
  maxOptions?: number;
}

/**
 * Kaikki pöytäkorttien joukot, jotka käsikortti voi ottaa: joukon voi osittaa erillisiin ryhmiin,
 * joiden kunkin arvosumma = käsikortin arvo. Joukot sortCards-järjestyksessä, lista deterministinen
 * ja kaksoiskappaleeton; tyhjää joukkoa ei palauteta.
 */
export function captureOptions(
  table: readonly Card[],
  handCard: Card,
  config: CaptureOptionsConfig,
): Card[][] {
  const maxOptions = config.maxOptions ?? MAX_CAPTURE_OPTIONS;
  const v = handValue(handCard);
  const cards = table.slice(0, MAX_TABLE_CONSIDERED);
  const n = cards.length;
  const vals = cards.map(tableValue);
  const groups: number[] = []; // bittimaskeja
  // Kuvakortit ilman faceCardsNumeric: vain yksittäin samanarvoisella.
  const usable: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!config.faceCardsNumeric && isFace(cards[i])) {
      if (vals[i] === v) groups.push(1 << i);
    } else {
      usable.push(i);
    }
  }
  const cap = maxOptions;
  const dfs = (pos: number, remaining: number, mask: number): void => {
    if (groups.length >= cap) return;
    if (remaining === 0) {
      groups.push(mask);
      return;
    }
    for (let k = pos; k < usable.length; k++) {
      const i = usable[k];
      if (vals[i] <= remaining) dfs(k + 1, remaining - vals[i], mask | (1 << i));
      if (groups.length >= cap) return;
    }
  };
  dfs(0, v, 0);

  const seen = new Set<number>();
  const ordered: number[] = [];
  const add = (m: number): void => {
    if (!seen.has(m)) {
      seen.add(m);
      ordered.push(m);
    }
  };
  for (const g of groups) {
    if (ordered.length >= cap) break;
    const snapshot = [...ordered];
    add(g);
    for (const m of snapshot) {
      if (ordered.length >= cap) break;
      if ((m & g) === 0) add(m | g);
    }
  }
  const out = ordered.map((m) => {
    const picked: Card[] = [];
    for (let i = 0; i < n; i++) if (m & (1 << i)) picked.push(cards[i]);
    return sortCards(picked);
  });
  out.sort((a, b) => {
    const ka = canonicalJson(a);
    const kb = canonicalJson(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  return out;
}

export interface MokkiOptions {
  mode: MokkiMode;
  /** true = mökkiä ei saa tässä tilanteessa (viimeinen jako, 10 pisteen raja). */
  blocked: boolean;
}

/**
 * Palauttaa uuden mökkitaulukon, kun yksikkö `unit` tyhjensi pöydän. Jos kaikilla muilla yksiköillä
 * on mökki, jokaiselta heistä poistuu yksi.
 */
export function mokkiAfterSweep(mokit: readonly number[], unit: number, opts: MokkiOptions): number[] {
  const m = [...mokit];
  if (opts.mode === 'none' || opts.blocked) return m;
  if (opts.mode === 'onlyOne' && m[unit] >= 1) return m;
  m[unit] += 1;
  const others = m.map((_, i) => i).filter((i) => i !== unit);
  if (others.length > 0 && others.every((i) => m[i] > 0)) {
    for (const i of others) m[i] -= 1;
  }
  return m;
}

export interface RoundScoreInput {
  /** Otetut kortit yksiköittäin. */
  piles: readonly (readonly Card[])[];
  /** Mökit yksiköittäin (ei-negatiivinen). */
  mokit: readonly number[];
  /** Muut lisäpisteet yksiköittäin (esim. lastCaptureScores). */
  bonus?: readonly number[];
  carryCards: number;
  carrySpades: number;
  splitTies: boolean;
}

export interface RoundScoreParts {
  tenOfDiamonds: number;
  twoOfSpades: number;
  aces: number;
  cards: number;
  spades: number;
  mokit: number;
  bonus: number;
}

export interface RoundScore {
  /** Pisteet yksiköittäin (summa osista). */
  points: number[];
  parts: RoundScoreParts[];
  carryCards: number;
  carrySpades: number;
}

/** Alustavat (heti varmat) pisteet: ruutu-10, pata-2, ässät, mökit ja lisäpisteet. */
export function partialPoints(pile: readonly Card[], mokit: number, bonus = 0): number {
  let p = mokit + bonus;
  for (const c of pile) {
    if (c === 'TD') p += 2;
    else if (c === '2S') p += 1;
    else if (rankOf(c) === 1) p += 1;
  }
  return p;
}

function leaders(counts: readonly number[]): number[] {
  const max = Math.max(...counts);
  return max <= 0 ? [] : counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
}

/**
 * Jaon pisteytys. Palauttaa osapisteet erikseen, jotta toinen moduuli (Laistokasino) voi tulkita ne
 * omalla suunnallaan. Tasapelissä kortti-/patapiste kertyy carry-arvoon (tai jaetaan, jos splitTies).
 */
export function scoreRound(input: RoundScoreInput): RoundScore {
  const units = input.piles.length;
  const parts: RoundScoreParts[] = [];
  for (let u = 0; u < units; u++) {
    const pile = input.piles[u];
    parts.push({
      tenOfDiamonds: pile.includes('TD') ? 2 : 0,
      twoOfSpades: pile.includes('2S') ? 1 : 0,
      aces: pile.filter((c) => rankOf(c) === 1).length,
      cards: 0,
      spades: 0,
      mokit: input.mokit[u] ?? 0,
      bonus: input.bonus?.[u] ?? 0,
    });
  }
  let carryCards = input.carryCards;
  let carrySpades = input.carrySpades;
  const cardLeaders = leaders(input.piles.map((p) => p.length));
  if (cardLeaders.length === 1) {
    parts[cardLeaders[0]].cards = 1 + carryCards;
    carryCards = 0;
  } else if (cardLeaders.length > 1) {
    if (input.splitTies) for (const u of cardLeaders) parts[u].cards = 1 + carryCards;
    if (input.splitTies) carryCards = 0;
    else carryCards += 1;
  }
  const spadeLeaders = leaders(input.piles.map((p) => p.filter((c) => suitOf(c) === 'S').length));
  if (spadeLeaders.length === 1) {
    parts[spadeLeaders[0]].spades = 2 + carrySpades;
    carrySpades = 0;
  } else if (spadeLeaders.length > 1) {
    if (input.splitTies) for (const u of spadeLeaders) parts[u].spades = 2 + carrySpades;
    if (input.splitTies) carrySpades = 0;
    else carrySpades += 2;
  }
  const points = parts.map(
    (p) => p.tenOfDiamonds + p.twoOfSpades + p.aces + p.cards + p.spades + p.mokit + p.bonus,
  );
  return { points, parts, carryCards, carrySpades };
}

export interface DealResult {
  hands: Card[][];
  table: Card[];
  deck: Card[];
  rng: RngState;
}

/** Uusi sekoitus ja aloitusjako: handSize korttia jokaiselle + tableCards pöytään. */
export function dealNewDeal(
  rng: RngState,
  numPlayers: number,
  handSize = HAND_SIZE,
  tableCards = TABLE_START,
): DealResult {
  const sh = shuffle(standardDeck(), rng);
  const deck = sh.items;
  const hands: Card[][] = [];
  for (let p = 0; p < numPlayers; p++) hands.push(deck.splice(deck.length - handSize, handSize));
  const table = deck.splice(deck.length - tableCards, tableCards);
  return { hands, table, deck, rng: sh.state };
}

export function numUnits(config: Pick<KasinoConfig, 'partnership'>, numPlayers: number): number {
  return config.partnership ? 2 : numPlayers;
}

export function unitOf(config: Pick<KasinoConfig, 'partnership'>, seat: PlayerIndex): number {
  return config.partnership ? seat % 2 : seat;
}

// ---------- Konfiguraatio ----------

const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    targetScore: {
      type: 'integer',
      title: 'Tavoitepisteet',
      description: 'Peli päättyy, kun joku saavuttaa tämän pistemäärän.',
      default: 16,
      enum: [16, 21],
      enumTitles: ['16 pistettä', '21 pistettä'],
    },
    stopImmediately: {
      type: 'boolean',
      title: 'Lopetus heti',
      description: 'Peli päättyy heti kun tavoite täyttyy, ei vasta jaon lopussa.',
      default: false,
    },
    exactTarget: {
      type: 'boolean',
      title: 'Tasan tavoitteeseen',
      description: 'Tavoite pitää osua tasan; ylitys pudottaa pisteet takaisin.',
      default: false,
    },
    overshootPenalty: {
      type: 'integer',
      title: 'Ylityksen rangaistus',
      description: 'Ylityksessä pisteet pudotetaan arvoon tavoite miinus tämä (vain tasan tavoitteeseen -tilassa).',
      default: 5,
      minimum: 0,
      maximum: 15,
    },
    faceCardsNumeric: {
      type: 'boolean',
      title: 'Kuvat summissa',
      description: 'Pöydän kuvakortit (J=11, Q=12, K=13) voi ottaa myös summana.',
      default: false,
    },
    refillImmediately: {
      type: 'boolean',
      title: 'Pakkakasino',
      description: 'Pelaaja nostaa uuden kortin heti pelaamansa tilalle.',
      default: false,
    },
    lastCaptureScores: {
      type: 'boolean',
      title: 'Viimeinen otto pisteytetään',
      description: 'Pöydän jäännöksen ottaja saa siitä lisäpisteen.',
      default: false,
    },
    splitTies: {
      type: 'boolean',
      title: 'Tasapelit jaetaan',
      description: 'Kortti- ja patapiste jaetaan tasapelissä sen sijaan, että se siirtyy seuraavaan jakoon.',
      default: false,
    },
    mokkiMode: {
      type: 'string',
      title: 'Mökit',
      default: 'normal',
      enum: ['normal', 'none', 'onlyOne'],
      enumTitles: ['Normaali', 'Ei mökkejä', 'Enintään yksi jaossa'],
    },
    mokkiInLastDeal: {
      type: 'boolean',
      title: 'Mökit viimeisessä jaossa',
      description: 'Pöydän tyhjennys lasketaan mökiksi myös viimeisessä kortinjaossa.',
      default: false,
    },
    noMokkiAfter10: {
      type: 'boolean',
      title: 'Ei mökkejä 10 pisteen jälkeen',
      description: 'Pelaaja, jolla on jo 10 pistettä, ei saa mökkejä.',
      default: false,
    },
    partnership: {
      type: 'boolean',
      title: 'Pareittain',
      description: 'Vain 4 pelaajalla: paikat 1+3 ja 2+4 ovat pareja.',
      default: false,
    },
  },
};

const presets: ConfigPreset<KasinoConfig>[] = [
  { id: 'traditional', name: 'Perinteinen', config: {} },
  { id: 'deck', name: 'Pakkakasino', config: { refillImmediately: true } },
  { id: 'to21', name: '21 pisteeseen', config: { targetScore: 21 } },
];

// ---------- Moduuli ----------

function clone(state: KasinoState): KasinoState {
  return JSON.parse(JSON.stringify(state)) as KasinoState;
}

function nextSeat(state: KasinoState, from: PlayerIndex): PlayerIndex {
  const n = state.numPlayers;
  for (let i = 1; i <= n; i++) {
    const p = (from + i) % n;
    if (state.hands[p].length > 0) return p;
  }
  return from;
}

function startDeal(state: KasinoState): void {
  const n = state.numPlayers;
  const d = dealNewDeal(state.rng, n);
  state.rng = d.rng;
  state.hands = d.hands;
  state.table = d.table;
  state.deck = d.deck;
  const u = numUnits(state.config, n);
  state.captured = Array.from({ length: u }, () => []);
  state.mokit = Array.from({ length: u }, () => 0);
  state.bonus = Array.from({ length: u }, () => 0);
  state.scoresAtDealStart = [...state.scores];
  state.lastCapturer = null;
  state.dead = [];
  state.current = (state.dealer + 1) % n;
}

function unitSeats(config: KasinoConfig, numPlayers: number, unit: number): PlayerIndex[] {
  const out: PlayerIndex[] = [];
  for (let p = 0; p < numPlayers; p++) if (unitOf(config, p) === unit) out.push(p);
  return out;
}

function finish(state: KasinoState, winnerUnits: number[], scores: number[], events: GameEvent[]): void {
  const n = state.numPlayers;
  state.scores = [...scores];
  const winners: PlayerIndex[] = [];
  for (const u of winnerUnits) winners.push(...unitSeats(state.config, n, u));
  winners.sort((a, b) => a - b);
  const losers = Array.from({ length: n }, (_, i) => i).filter((p) => !winners.includes(p));
  const perSeat = Array.from({ length: n }, (_, p) => scores[unitOf(state.config, p)]);
  const who = state.config.partnership
    ? `Joukkue ${winners.map((p) => p + 1).join('+')}`
    : `Paikka ${winners[0] + 1}`;
  state.phase = 'finished';
  state.result = {
    winners,
    losers,
    scores: perSeat,
    summary: `${who} voitti ${perSeat[winners[0]]} pisteellä`,
  };
  events.push({ type: 'gameEnd', winners, scores: perSeat });
}

function winnerUnits(scores: readonly number[], config: KasinoConfig): number[] | null {
  const target = config.targetScore;
  const reached = scores
    .map((s, u) => ({ s, u }))
    .filter(({ s }) => (config.exactTarget ? s === target : s >= target));
  if (reached.length === 0) return null;
  const max = Math.max(...reached.map((r) => r.s));
  const top = reached.filter((r) => r.s === max);
  return top.length === 1 ? [top[0].u] : null;
}

function endDeal(state: KasinoState, events: GameEvent[]): void {
  const cfg = state.config;
  if (state.table.length > 0) {
    if (state.lastCapturer !== null) {
      const u = unitOf(cfg, state.lastCapturer);
      state.captured[u].push(...state.table);
      if (cfg.lastCaptureScores) state.bonus[u] += 1;
      events.push({ type: 'sweepRest', player: state.lastCapturer, cards: [...state.table] });
    } else {
      state.dead.push(...state.table);
    }
    state.table = [];
  }
  const rs = scoreRound({
    piles: state.captured,
    mokit: state.mokit,
    bonus: state.bonus,
    carryCards: state.carryCards,
    carrySpades: state.carrySpades,
    splitTies: cfg.splitTies,
  });
  state.carryCards = rs.carryCards;
  state.carrySpades = rs.carrySpades;
  const scores = state.scores.map((s, u) => {
    let v = s + rs.points[u];
    if (cfg.exactTarget && v > cfg.targetScore) v = Math.max(0, cfg.targetScore - cfg.overshootPenalty);
    return v;
  });
  events.push({ type: 'dealScore', points: rs.points, parts: rs.parts, scores });
  const win = winnerUnits(scores, cfg);
  if (win) {
    finish(state, win, scores, events);
    return;
  }
  state.scores = scores;
  state.dealNo += 1;
  state.dealer = (state.dealer + 1) % state.numPlayers;
  startDeal(state);
  events.push(...dealEvents(state));
}

function dealEvents(state: KasinoState): GameEvent[] {
  const ev: GameEvent[] = [{ type: 'newDeal', dealNo: state.dealNo, table: [...state.table], deckCount: state.deck.length }];
  state.hands.forEach((h, p) => ev.push({ type: 'dealHand', player: p, cards: [...h], visibleTo: [p] }));
  return ev;
}

function legal(state: KasinoState, player: PlayerIndex): KasinoMove[] {
  if (state.phase !== 'playing' || player !== state.current) return [];
  const out: KasinoMove[] = [];
  for (const c of sortCards(state.hands[player])) {
    for (const take of captureOptions(state.table, c, state.config)) {
      out.push({ type: 'capture', cards: [c], take });
    }
    out.push({ type: 'trail', cards: [c] });
  }
  return out;
}

function init(partialConfig: KasinoConfig, numPlayers: number, seed: Seed): KasinoState {
  checkPlayerCount(kasino, numPlayers);
  const config = resolveConfig<KasinoConfig>(configSchema, partialConfig);
  if (config.partnership && numPlayers !== 4) {
    throw new ConfigError('Kasino: pareittain voi pelata vain neljällä pelaajalla');
  }
  const units = numUnits(config, numPlayers);
  const state: KasinoState = {
    game: 'kasino',
    config,
    numPlayers,
    rng: seedRng(seed),
    phase: 'playing',
    result: null,
    hands: [],
    table: [],
    deck: [],
    captured: [],
    mokit: [],
    bonus: [],
    scores: Array.from({ length: units }, () => 0),
    carryCards: 0,
    carrySpades: 0,
    dealer: numPlayers - 1,
    current: 0,
    lastCapturer: null,
    dealNo: 1,
    dead: [],
    scoresAtDealStart: [],
  };
  startDeal(state);
  return state;
}

function apply(state: KasinoState, player: PlayerIndex, move: KasinoMove): ApplyResult<KasinoState> {
  const m = requireLegal<KasinoConfig, KasinoState, KasinoMove>(kasino, state, player, move);
  const s = clone(state);
  const cfg = s.config;
  const events: GameEvent[] = [];
  const card = m.cards[0];
  s.hands[player] = removeCards(s.hands[player], [card]);
  const unit = unitOf(cfg, player);
  if (m.type === 'trail') {
    s.table.push(card);
    events.push({ type: 'trail', player, card });
  } else {
    const take = m.take as Card[];
    s.table = removeCards(s.table, take);
    s.captured[unit].push(card, ...take);
    s.lastCapturer = player;
    events.push({ type: 'capture', player, card, take: [...take] });
    if (s.table.length === 0) {
      const lastDeal = s.deck.length === 0;
      const blocked =
        (lastDeal && !cfg.mokkiInLastDeal) || (cfg.noMokkiAfter10 && s.scoresAtDealStart[unit] >= 10);
      const before = s.mokit;
      s.mokit = mokkiAfterSweep(s.mokit, unit, { mode: cfg.mokkiMode, blocked });
      if (s.mokit[unit] > before[unit] || s.mokit.some((v, i) => v !== before[i])) {
        events.push({ type: 'mokki', player, mokit: [...s.mokit] });
      }
    }
    if (cfg.stopImmediately) {
      const prov = partialPoints(s.captured[unit], s.mokit[unit], s.bonus[unit]) + s.scores[unit];
      const hit = cfg.exactTarget ? prov === cfg.targetScore : prov >= cfg.targetScore;
      if (hit) {
        const scores = [...s.scores];
        scores[unit] = prov;
        finish(s, [unit], scores, events);
        return { state: s, events };
      }
    }
  }
  if (cfg.refillImmediately && s.deck.length > 0) {
    const drawn = s.deck.pop() as Card;
    s.hands[player].push(drawn);
    events.push({ type: 'draw', player, card: drawn, visibleTo: [player] });
  }
  if (s.hands.every((h) => h.length === 0)) {
    if (s.deck.length > 0) {
      for (let p = 0; p < s.numPlayers; p++) {
        const dealt = s.deck.splice(s.deck.length - HAND_SIZE, HAND_SIZE);
        s.hands[p] = dealt;
        events.push({ type: 'dealHand', player: p, cards: [...dealt], visibleTo: [p] });
      }
      events.push({ type: 'dealMore', deckCount: s.deck.length });
      s.current = (s.dealer + 1) % s.numPlayers;
    } else {
      endDeal(s, events);
    }
  } else {
    s.current = nextSeat(s, player);
  }
  return { state: s, events };
}

function view(state: KasinoState, viewer: Viewer): KasinoView {
  const cfg = state.config;
  const players: PlayerView[] = state.hands.map((h, p) => {
    const u = unitOf(cfg, p);
    const spades = state.captured[u].filter((c) => suitOf(c) === 'S').length;
    const pv: PlayerView = {
      handCount: h.length,
      score: state.scores[u],
      info: {
        'Mökit': state.mokit[u],
        'Otetut kortit': state.captured[u].length,
        'Padat': spades,
      },
    };
    if (viewer === p) pv.hand = sortCards(h);
    return pv;
  });
  const piles: PileView[] = [
    { id: 'table', label: 'Pöytä', cards: [...state.table], count: state.table.length },
    { id: 'deck', label: 'Pakka', cards: [], count: state.deck.length },
  ];
  state.captured.forEach((cs, u) => {
    piles.push({
      id: `taken-${u}`,
      label: cfg.partnership ? `Otetut (joukkue ${u + 1})` : `Otetut (paikka ${u + 1})`,
      cards: [...cs],
      count: cs.length,
    });
  });
  if (state.dead.length > 0) {
    piles.push({ id: 'dead', label: 'Ottamatta jääneet', cards: [...state.dead], count: state.dead.length });
  }
  const status =
    state.phase === 'finished'
      ? (state.result?.summary ?? 'Peli päättyi')
      : `Jako ${state.dealNo}, vuorossa paikka ${state.current + 1}. Pisteet: ${state.scores.join(' – ')} (tavoite ${cfg.targetScore})`;
  return {
    game: state.game,
    viewer,
    numPlayers: state.numPlayers,
    phase: state.phase,
    result: state.result,
    activePlayers: activePlayers(state),
    players,
    piles,
    status,
    dealNo: state.dealNo,
    unitScores: [...state.scores],
  };
}

function activePlayers(state: KasinoState): PlayerIndex[] {
  return state.phase === 'playing' ? [state.current] : [];
}

export const kasino: GameModule<KasinoConfig, KasinoState, KasinoMove, KasinoView> = {
  id: 'kasino',
  name: 'Kasino',
  minPlayers: 2,
  maxPlayers: 4,
  configSchema,
  presets,
  fullDeck: () => standardDeck(),
  init,
  activePlayers,
  legalMoves: legal,
  apply,
  view,
  allCards: (state) => [
    ...state.hands.flat(),
    ...state.table,
    ...state.deck,
    ...state.captured.flat(),
    ...state.dead,
  ],
  moveLabel: (move) =>
    move.type === 'trail'
      ? `Pöytää ${cardName(move.cards[0])}`
      : `${cardName(move.cards[0])} ottaa: ${(move.take ?? []).map(cardName).join(', ')}`,
};
