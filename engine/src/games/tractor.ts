// Tractor (拖拉机, Sheng Ji): 4 pelaajaa, joukkueet 0+2 ja 1+3, kaksi pakkaa ja neljä jokeria (108 korttia).
// Säännöt: rules/tractor.md.
//
// Tulkinnat (dokumentti jättää auki):
// - Myöhemmissä jaoissa valtin ilmoittaminen alkaa jaon aloittajasta (ensimmäisessä jakajasta seuraavasta).
// - Yhdistelmän "voitettavissa" tarkoittaa voittamista samassa maassa; valtilla lyöminen ei estä heittoa. Yhdistelmän
//   osat ovat yksittäisiä ja pareja, eli yhdistelmään kuuluva traktori puretaan pareiksi.
// - Pakolliset tasot: nousu pysähtyy ensimmäiseen ylitettävään pakolliseen tasoon. Siitä saa jatkaa seuraavalla
//   voitolla, oli joukkue siinä jaossa pelinviejä tai puolustaja.
// - Puolustajien pisteet voivat olla jaon aikana alle nollan (heiton rangaistus); tuloksessa alaraja on 0.
//
// legalMoves on edustava otos, koska hautauksia ja monen kortin lyöntejä voi olla miljoonia; matchMove tarkistaa
// minkä tahansa siirron suoraan säännöistä (ks. core/types.ts).

import type { Card, Suit } from '../core/cards.ts';
import { JOKER_BLACK, JOKER_RED, SUITS, hasCards, isCard, isJoker, rankOf, removeCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import { requireLegal } from '../core/moves.ts';
import type { Msg, MsgParams } from '../core/msg.ts';
import { finishedStatus, labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
import type { RngState, Seed } from '../core/rng.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseState,
  BaseView,
  ConfigSchema,
  GameEvent,
  GameModule,
  GameResult,
  PlayerIndex,
  RuleCode,
  Viewer,
} from '../core/types.ts';
import { ConfigError } from '../core/types.ts';

export type Trump = Suit | 'NT';
export type TractorStage = 'declare' | 'bury' | 'play' | 'handOver';
/** Maa seuraamisen kannalta: painettu maa tai 'T' = valtit (jokerit, tasoarvot, valttimaa). */
export type EffectiveSuit = Suit | 'T';

export interface TractorConfig {
  matchMode: 'levels' | 'single';
  startLevel: number;
  endLevel: number;
  mandatoryLevels: 'none' | 'tenKingAce';
  mustFollowTractor: boolean;
}

export interface TractorPlay {
  player: PlayerIndex;
  cards: Card[];
}

export interface Declaration {
  player: PlayerIndex;
  cards: Card[];
  trump: Trump;
}

export interface HandResult {
  /** Puolustajien lopulliset pisteet (pohja ja rangaistukset mukana, vähintään 0). */
  attackerPoints: number;
  /** Haudattujen korttien pisteet ennen kerrointa. */
  kittyPoints: number;
  /** Pohjan kerroin; 0, kun pelinviejät voittivat viimeisen tikin. */
  multiplier: number;
  kitty: Card[];
  /** Jaon voittanut joukkue = seuraavan jaon pelinviejät. */
  winnerTeam: number;
  levelsGained: number;
  /** Joukkueiden tasot jaon jälkeen. */
  levels: [number, number];
}

export interface TractorState extends BaseState<TractorConfig> {
  stage: TractorStage;
  /** Jaon numero 1:stä. */
  hand: number;
  levels: [number, number];
  /** Tämän jaon tasoarvo 2–14 (14 = ässä). */
  level: number;
  trump: Trump | null;
  /** Ilmoituskierroksen ensimmäinen paikka (uusintajako alkaa samasta). */
  firstDeclarer: PlayerIndex;
  /** Jaon aloittaja; ensimmäisessä jaossa null, kunnes valtti on ilmoitettu. */
  starter: PlayerIndex | null;
  declarerTeam: number | null;
  declaration: Declaration | null;
  /** Peräkkäiset passit viimeisen ilmoituksen (tai jaon) jälkeen. */
  passes: number;
  turn: PlayerIndex | null;
  hands: Card[][];
  kitty: Card[];
  trick: TractorPlay[];
  /** Epäonnistuneen heiton jälkeen paikka, jonka on voitettava lyöty osa. */
  mustBeat: PlayerIndex | null;
  /** Joukkueiden voittamat kortit. */
  won: [Card[], Card[]];
  attackerPoints: number;
  lastHand: HandResult | null;
}

export type TractorMove =
  | { type: 'declare'; cards: Card[] }
  | { type: 'pass' }
  | { type: 'bury'; cards: Card[] }
  | { type: 'play'; cards: Card[] }
  | { type: 'nextHand' };

export interface TractorView extends BaseView {
  stage: TractorStage;
  hand: number;
  level: number;
  trump: Trump | null;
  levels: [number, number];
  declarerTeam: number | null;
  starter: PlayerIndex | null;
  attackerPoints: number;
  declaration: Declaration | null;
  trickPlays: TractorPlay[];
  lastHand: HandResult | null;
}

const NUM_PLAYERS = 4;
const HAND_SIZE = 25;
const KITTY_SIZE = 8;
/** Näin monta siirtoa luetellaan enintään kokonaan; sitä suuremmasta joukosta tehdään otos. */
const MAX_LISTED = 200;
const WIN_POINTS = 80;
const ACE = 14;
const MANDATORY = [10, 13, ACE];

const LEVELS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const LEVEL_TITLES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const CONFIG_SCHEMA: ConfigSchema = {
  type: 'object',
  properties: {
    matchMode: {
      type: 'string',
      title: 'Ottelun pituus',
      titleEn: 'Match length',
      description: 'Tasot: pelataan, kunnes joukkue nousee lopputason yli. Yksi jako: puolustajat voittavat 80 pisteellä.',
      descriptionEn: 'Levels: play until a team rises past the final level. Single deal: the attackers win with 80 points.',
      default: 'levels',
      enum: ['levels', 'single'],
      enumTitles: ['Tasot loppuun', 'Yksi jako'],
      enumTitlesEn: ['Full levels', 'Single deal'],
    },
    startLevel: {
      type: 'integer',
      title: 'Aloitustaso',
      titleEn: 'Starting level',
      description: 'Taso, josta kumpikin joukkue aloittaa.',
      descriptionEn: 'The level at which both teams start.',
      default: 2,
      enum: LEVELS,
      enumTitles: LEVEL_TITLES,
      enumTitlesEn: LEVEL_TITLES,
    },
    endLevel: {
      type: 'integer',
      title: 'Lopputaso',
      titleEn: 'Final level',
      description: 'Ottelun voittaa joukkue, jonka taso nousee tämän yli. Vähintään aloitustaso.',
      descriptionEn: 'The team whose level rises past this wins the match. At least the starting level.',
      default: ACE,
      enum: LEVELS,
      enumTitles: LEVEL_TITLES,
      enumTitlesEn: LEVEL_TITLES,
    },
    mandatoryLevels: {
      type: 'string',
      title: 'Pakolliset tasot',
      titleEn: 'Mandatory levels',
      description: 'Tason nousu pysähtyy pakollisiin tasoihin, joten niitä ei voi hypätä yli.',
      descriptionEn: 'A rise stops at the mandatory levels, so they cannot be skipped.',
      default: 'none',
      enum: ['none', 'tenKingAce'],
      enumTitles: ['Ei ole', '10, K ja A'],
      enumTitlesEn: ['None', '10, K and A'],
    },
    mustFollowTractor: {
      type: 'boolean',
      title: 'Traktoriin vastattava traktorilla',
      titleEn: 'Tractor must be followed by a tractor',
      description: 'Traktoriin on vastattava yhtä pitkällä tai pisimmällä mahdollisella traktorilla ennen muita pareja.',
      descriptionEn: 'A tractor must be followed by an equally long or the longest possible tractor before other pairs.',
      default: false,
    },
  },
};

// ---------- Korttien järjestys ----------

function teamOf(player: PlayerIndex): 0 | 1 {
  return (player % 2) as 0 | 1;
}

export function cardPoints(c: Card): number {
  const r = rankOf(c);
  return r === 5 ? 5 : r === 10 || r === 13 ? 10 : 0;
}

function sumPoints(cards: readonly Card[]): number {
  return cards.reduce((s, c) => s + cardPoints(c), 0);
}

/** Arvo tasojen asteikolla 2–14 (ässä 14). */
function highRank(c: Card): number {
  const r = rankOf(c);
  return r === 1 ? ACE : r;
}

function isLevelCard(c: Card, level: number): boolean {
  return !isJoker(c) && highRank(c) === level;
}

/** Maa seuraamisen kannalta. trump null (valttia ei vielä ole) lajittelee kuten NT. */
export function effectiveSuit(c: Card, level: number, trump: Trump | null): EffectiveSuit {
  if (isJoker(c) || highRank(c) === level) return 'T';
  const suit = suitOf(c);
  return suit === trump ? 'T' : suit;
}

/**
 * Kortin voima oman maansa (effectiveSuit) sisällä; ainoa paikka, jossa järjestys lasketaan. Voimat, joiden ero on 1,
 * ovat peräkkäisiä: tavalliset arvot 0–11 ilman tasoarvoa, muun maan tasoarvo 12, valttimaan tasoarvo 13 (NT:ssä kaikki
 * tasoarvot 13), musta jokeri 14, punainen jokeri 15.
 */
export function cardPower(c: Card, level: number, trump: Trump | null): number {
  if (c === JOKER_RED) return 15;
  if (c === JOKER_BLACK) return 14;
  const r = highRank(c);
  if (r === level) return trump === null || trump === 'NT' || suitOf(c) === trump ? 13 : 12;
  return r - 2 - (r > level ? 1 : 0);
}

const GROUP_ORDER: readonly EffectiveSuit[] = ['C', 'D', 'S', 'H', 'T'];

/** Näyttö- ja kanoninen järjestys: sivumaat ryhminä, sitten valtit, pienestä suureen. */
export function sortTractor(cards: readonly Card[], level: number, trump: Trump | null): Card[] {
  const key = (c: Card): number =>
    GROUP_ORDER.indexOf(effectiveSuit(c, level, trump)) * 1000 + cardPower(c, level, trump) * 10 + (isJoker(c) ? 0 : SUITS.indexOf(suitOf(c)));
  return cards
    .map((c) => ({ c, k: key(c) }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.c);
}

// ---------- Lyönnin muoto ----------

/** Järjestyssäännöt yhdelle jaolle. */
type Order = Pick<TractorState, 'level' | 'trump'>;

/** Sama kortti ja sen kappalemäärä (1–2). */
interface Kind {
  card: Card;
  count: number;
  power: number;
}

/** Kortit lajeittain kanonisessa järjestyksessä. */
function kindsOf(cards: readonly Card[], o: Order): Kind[] {
  const out: Kind[] = [];
  for (const c of sortTractor(cards, o.level, o.trump)) {
    const last = out[out.length - 1];
    if (last?.card === c) last.count++;
    else out.push({ card: c, count: 1, power: cardPower(c, o.level, o.trump) });
  }
  return out;
}

const pairsIn = (kinds: readonly Kind[]): Kind[] => kinds.filter((k) => k.count === 2);
const inSuit = (cards: readonly Card[], suit: EffectiveSuit, o: Order): Card[] => cards.filter((c) => effectiveSuit(c, o.level, o.trump) === suit);

export interface LeadShape {
  kind: 'single' | 'pair' | 'tractor' | 'throw';
  suit: EffectiveSuit;
  /** Korttien määrä. */
  size: number;
  /** Parien määrä. */
  pairs: number;
}

/** Aloituslyönnin muoto; null, jos kortit eivät ole samaa maata (tai niitä ei ole). */
export function leadShape(cards: readonly Card[], o: Order): LeadShape | null {
  if (cards.length === 0) return null;
  const suit = effectiveSuit(cards[0], o.level, o.trump);
  if (inSuit(cards, suit, o).length !== cards.length) return null;
  const kinds = kindsOf(cards, o);
  const pairs = pairsIn(kinds).length;
  let kind: LeadShape['kind'] = 'throw';
  if (cards.length === 1) kind = 'single';
  else if (pairs === 1 && cards.length === 2) kind = 'pair';
  else if (pairs === kinds.length && kinds.every((k, i) => i === 0 || k.power === kinds[i - 1].power + 1)) kind = 'tractor';
  return { kind, suit, size: cards.length, pairs };
}

/** Kaikki vähintään kahden parin traktorit yhden maan lajeista. */
function tractorsIn(kinds: readonly Kind[]): Card[][] {
  const pairs = pairsIn(kinds);
  const out: Card[][] = [];
  const extend = (cards: Card[], power: number): void => {
    if (cards.length >= 4) out.push(cards);
    for (const k of pairs) if (k.power === power + 1) extend([...cards, k.card, k.card], k.power);
  };
  for (const k of pairs) extend([k.card, k.card], k.power);
  return out;
}

/** Lyönnin arvo tikissä, jonka aloitus on `lead`; null = ei voi voittaa. Suurempi voittaa. */
function playValue(cards: readonly Card[], lead: LeadShape, o: Order): number | null {
  const shape = leadShape(cards, o);
  if (!shape || (shape.suit !== lead.suit && shape.suit !== 'T')) return null;
  const kinds = kindsOf(cards, o);
  const ruff = shape.suit !== lead.suit ? 100 : 0;
  if (lead.kind === 'throw') {
    // Onnistunutta heittoa ei voi voittaa samassa maassa, vain valteilla joissa on tarpeeksi pareja.
    if (ruff === 0 || shape.pairs < lead.pairs) return null;
    const parts = lead.pairs > 0 ? pairsIn(kinds) : kinds;
    return ruff + parts[parts.length - 1].power;
  }
  if (shape.kind !== lead.kind) return null;
  return ruff + kinds[kinds.length - 1].power;
}

/** Tikin voittaja; yhtä suurista ensin lyöty. */
export function trickWinner(plays: readonly TractorPlay[], o: Order): PlayerIndex {
  const lead = leadShape(plays[0].cards, o) as LeadShape;
  let winner = plays[0].player;
  let best = lead.kind === 'throw' ? 0 : (playValue(plays[0].cards, lead, o) as number);
  for (const p of plays.slice(1)) {
    const v = playValue(p.cards, lead, o);
    if (v !== null && v > best) {
      best = v;
      winner = p.player;
    }
  }
  return winner;
}

/** Voiko kädellä voittaa osan (yksittäinen tai pari) samassa maassa. */
function beatingKinds(hand: readonly Card[], part: Kind, suit: EffectiveSuit, o: Order): Kind[] {
  return kindsOf(inSuit(hand, suit, o), o).filter((k) => k.count >= part.count && k.power > part.power);
}

/** Heiton pienin voitettavissa oleva osa ja ensimmäinen sen voittamaan pystyvä paikka; null = heitto onnistuu. */
function failedPart(state: TractorState, player: PlayerIndex, cards: readonly Card[], suit: EffectiveSuit): { forced: Card[]; beater: PlayerIndex } | null {
  const kinds = kindsOf(cards, state);
  const parts = [...kinds.filter((k) => k.count === 1), ...pairsIn(kinds)];
  for (const part of parts) {
    for (let i = 1; i < NUM_PLAYERS; i++) {
      const p = (player + i) % NUM_PLAYERS;
      if (beatingKinds(state.hands[p], part, suit, state).length > 0) return { forced: Array<Card>(part.count).fill(part.card), beater: p };
    }
  }
  return null;
}

// ---------- Tasot ----------

/** Jaon tulos puolustajien pisteistä: voittivatko puolustajat ja montako tasoa voittaja nousee. */
export function handOutcome(points: number): { attackersWin: boolean; gain: number } {
  if (points >= WIN_POINTS) return { attackersWin: true, gain: Math.floor((points - WIN_POINTS) / 40) };
  return { attackersWin: false, gain: points <= 0 ? 3 : points < 40 ? 2 : 1 };
}

/** Uusi taso; pakolliset tasot pysäyttävät nousun. Tulos voi olla yli 14 (ottelu voitettu). */
export function raiseLevel(level: number, gain: number, mandatory: TractorConfig['mandatoryLevels']): number {
  const target = level + gain;
  if (mandatory === 'none') return target;
  return MANDATORY.find((m) => m > level && m < target) ?? target;
}

// ---------- Siirtojen luettelointi ----------

/**
 * Korttivalinnat poolista: täsmälleen `need` korttia, joissa vähintään `minPairs` paria. Palauttaa enintään `limit`
 * valintaa, pienimmistä korteista alkaen. Haara karsitaan heti, kun siitä ei voi syntyä kelpaavaa valintaa.
 */
function choose(pool: readonly Kind[], need: number, minPairs: number, limit: number): Card[][] {
  const out: Card[][] = [];
  const cardsLeft: number[] = Array<number>(pool.length + 1).fill(0);
  const pairsLeft: number[] = Array<number>(pool.length + 1).fill(0);
  for (let i = pool.length - 1; i >= 0; i--) {
    cardsLeft[i] = cardsLeft[i + 1] + pool[i].count;
    pairsLeft[i] = pairsLeft[i + 1] + (pool[i].count === 2 ? 1 : 0);
  }
  const visit = (i: number, need2: number, pairs2: number, acc: Card[]): void => {
    const p = Math.max(0, pairs2);
    if (out.length >= limit || need2 < 2 * p || cardsLeft[i] < need2 || pairsLeft[i] < p) return;
    if (need2 === 0) {
      out.push(acc);
      return;
    }
    const { card, count } = pool[i];
    for (let n = Math.min(count, need2); n >= 0; n--) {
      visit(i + 1, need2 - n, n === 2 ? pairs2 - 1 : pairs2, n === 0 ? acc : [...acc, ...Array<Card>(n).fill(card)]);
    }
  };
  visit(0, need, minPairs, []);
  return out;
}

/** Poolista `used`-korttien poiston jälkeen jäävät lajit. */
function without(pool: readonly Kind[], used: readonly Card[]): Kind[] {
  return pool.map((k) => ({ ...k, count: k.count - used.filter((c) => c === k.card).length })).filter((k) => k.count > 0);
}

/** Valintatehtävä: jokin pohjista `bases` + korttivalinta poolista. */
interface Choice {
  bases: Card[][];
  pool: Kind[];
  size: number;
  minPairs: number;
}

const pairCount = (cards: readonly Card[]): number => cards.filter((c, i) => cards.indexOf(c) !== i).length;

function completions(choice: Choice, fixed: readonly Card[], limit: number): Card[][] {
  const rest = choose(without(choice.pool, fixed), choice.size - fixed.length, choice.minPairs - pairCount(fixed), limit);
  return rest.map((r) => [...fixed, ...r]);
}

/** Kaikki valinnat, jos niitä on enintään MAX_LISTED; muuten otos, jossa on jokainen valittavissa oleva kortti. */
function sampleChoices(choice: Choice, o: Order): Card[][] {
  const seen = new Map<string, Card[]>();
  const add = (list: Card[][]): void => {
    for (const cards of list) {
      const sorted = sortTractor(cards, o.level, o.trump);
      const key = sorted.join();
      if (!seen.has(key)) seen.set(key, sorted);
    }
  };
  let complete = true;
  for (const base of choice.bases) {
    const list = completions(choice, base, MAX_LISTED + 1);
    if (list.length > MAX_LISTED) {
      complete = false;
      break;
    }
    add(list);
    if (seen.size > MAX_LISTED) {
      complete = false;
      break;
    }
  }
  if (complete) return [...seen.values()];
  seen.clear();
  for (const base of choice.bases.slice(0, 40)) add(completions(choice, base, 1));
  for (const k of choice.pool) {
    for (let n = 1; n <= k.count; n++) {
      for (const base of choice.bases) {
        // Pohjassa voi jo olla sama kortti (traktoripakko): lisätään vain puuttuvat kappaleet.
        const extra = Math.max(0, n - base.filter((c) => c === k.card).length);
        const list = completions(choice, [...base, ...Array<Card>(extra).fill(k.card)], 1);
        if (list.length > 0) {
          add(list);
          break;
        }
      }
    }
  }
  if (seen.size < 50) add(completions(choice, choice.bases[0], 50));
  return [...seen.values()];
}

/** Mitä seuraajan on lyötävä: valintatehtävä, jonka ratkaisut ovat täsmälleen lailliset lyönnit. */
function followChoice(state: TractorState, player: PlayerIndex): Choice {
  const lead = leadShape(state.trick[0].cards, state) as LeadShape;
  const hand = state.hands[player];
  const own = inSuit(hand, lead.suit, state);
  if (own.length < lead.size) {
    return { bases: [own], pool: kindsOf(removeCards(hand, own), state), size: lead.size, minPairs: 0 };
  }
  const pool = kindsOf(own, state);
  if (state.mustBeat === player) {
    // Heiton pakotettu osa on aina yksittäinen tai pari.
    const part = kindsOf(state.trick[0].cards, state)[0];
    return { bases: beatingKinds(hand, part, lead.suit, state).map((k) => Array<Card>(part.count).fill(k.card)), pool, size: lead.size, minPairs: 0 };
  }
  const minPairs = Math.min(lead.pairs, pairsIn(pool).length);
  return { bases: followTractors(state, lead, pool) ?? [[]], pool, size: lead.size, minPairs };
}

/** mustFollowTractor: traktorit, joista jokin on lyötävä (yhtä pitkä kuin aloitus tai pisin mahdollinen); null = ei pakkoa. */
function followTractors(state: TractorState, lead: LeadShape, pool: readonly Kind[]): Card[][] | null {
  if (!state.config.mustFollowTractor || lead.kind !== 'tractor') return null;
  const all = tractorsIn(pool).filter((t) => t.length <= lead.size);
  if (all.length === 0) return null;
  const longest = Math.max(...all.map((t) => t.length));
  return all.filter((t) => t.length === longest);
}

function leadMoves(state: TractorState, player: PlayerIndex): Card[][] {
  const groups = GROUP_ORDER.map((g) => kindsOf(inSuit(state.hands[player], g, state), state)).filter((g) => g.length > 0);
  // Saman maan epätyhjien valintojen määrä = kertymä (kpl + 1) - 1.
  const total = groups.reduce((sum, g) => sum + g.reduce((n, k) => n * (k.count + 1), 1) - 1, 0);
  const out: Card[][] = [];
  if (total <= MAX_LISTED) {
    for (const g of groups) {
      const size = g.reduce((n, k) => n + k.count, 0);
      for (let n = 1; n <= size; n++) out.push(...choose(g, n, 0, MAX_LISTED));
    }
    return out;
  }
  for (const g of groups) {
    out.push(...g.map((k) => [k.card]), ...pairsIn(g).map((k) => [k.card, k.card]), ...tractorsIn(g));
    // Yksi esimerkki yhdistelmästä: maan kaksi suurinta lajia, ellei se ole traktori.
    const top = g.slice(-2).flatMap((k) => Array<Card>(k.count).fill(k.card));
    if (g.length > 1 && leadShape(top, state)?.kind === 'throw') out.push(top);
  }
  return out;
}

/** Hautausehdotukset: ensin pienimmät sivumaiden pisteettömät kortit, sitten liukuva ikkuna koko käden yli. */
function buryMoves(state: TractorState, player: PlayerIndex): Card[][] {
  const hand = sortTractor(state.hands[player], state.level, state.trump);
  const cost = (c: Card): number => (effectiveSuit(c, state.level, state.trump) === 'T' ? 100 : 0) + (cardPoints(c) > 0 ? 50 : 0) + cardPower(c, state.level, state.trump);
  const cheap = [...hand].sort((a, b) => cost(a) - cost(b)).slice(0, KITTY_SIZE);
  const lists = [sortTractor(cheap, state.level, state.trump)];
  for (let i = 0; i + KITTY_SIZE <= hand.length; i++) lists.push(hand.slice(i, i + KITTY_SIZE));
  const seen = new Set<string>();
  return lists.filter((l) => !seen.has(l.join()) && seen.add(l.join()));
}

function trumpOf(cards: readonly Card[]): Trump {
  return isJoker(cards[0]) ? 'NT' : suitOf(cards[0]);
}

/** Ilmoituksen vahvuus: 1 yksittäinen, 2 pari, 3 jokeripari; 0 = ei kelpaa ilmoitukseksi. */
function declarationStrength(cards: readonly Card[], level: number): number {
  if (cards.length < 1 || cards.length > 2 || cards.some((c) => c !== cards[0])) return 0;
  if (isJoker(cards[0])) return cards.length === 2 ? 3 : 0;
  return isLevelCard(cards[0], level) ? cards.length : 0;
}

function declareMoves(state: TractorState, player: PlayerIndex): Card[][] {
  const current = state.declaration ? declarationStrength(state.declaration.cards, state.level) : 0;
  const out: Card[][] = [];
  for (const k of kindsOf(state.hands[player], state)) {
    for (let n = 1; n <= k.count; n++) {
      const cards = Array<Card>(n).fill(k.card);
      if (declarationStrength(cards, state.level) > current) out.push(cards);
    }
  }
  return out;
}

function legalMoves(state: TractorState, player: PlayerIndex): TractorMove[] {
  if (state.phase !== 'playing' || state.turn !== player) return [];
  switch (state.stage) {
    case 'declare':
      return [{ type: 'pass' }, ...declareMoves(state, player).map((cards) => ({ type: 'declare' as const, cards }))];
    case 'bury':
      return buryMoves(state, player).map((cards) => ({ type: 'bury' as const, cards }));
    case 'handOver':
      return [{ type: 'nextHand' }];
    case 'play': {
      const lists = state.trick.length === 0 ? leadMoves(state, player) : sampleChoices(followChoice(state, player), state);
      return lists.map((cards) => ({ type: 'play' as const, cards }));
    }
  }
}

// ---------- Siirron tarkistus ----------

const STAGE_RULE: Readonly<Record<TractorStage, RuleCode>> = {
  declare: { code: 'tractor.declareFirst' },
  bury: { code: 'tractor.buryFirst' },
  play: { code: 'tractor.playPhase' },
  handOver: { code: 'tractor.handOver' },
};

const STAGE_MOVES: Readonly<Record<TractorStage, readonly string[]>> = {
  declare: ['declare', 'pass'],
  bury: ['bury'],
  play: ['play'],
  handOver: ['nextHand'],
};

const levelRank = (level: number): string => '23456789TJQKA'[level - 2];

/**
 * Säännöt siirrolle: null = laillinen, muuten rikottu sääntö (`generic.illegal`, kun kortit eivät ole pelaajan).
 * Käyttää vain pelaajan omia kortteja ja julkista tilaa, joten heiton onnistumista ei kerrota etukäteen.
 */
function violation(state: TractorState, player: PlayerIndex, move: TractorMove): RuleCode | null {
  const unknown: RuleCode = { code: 'generic.illegal' };
  if (!STAGE_MOVES[state.stage].includes(move.type)) {
    return Object.values(STAGE_MOVES).flat().includes(move.type) ? STAGE_RULE[state.stage] : unknown;
  }
  const fields = move.type === 'pass' || move.type === 'nextHand' ? 1 : 2;
  if (Object.keys(move).length !== fields) return unknown;
  if (move.type === 'pass' || move.type === 'nextHand') return null;
  const cards: unknown = move.cards;
  if (!Array.isArray(cards) || cards.length === 0 || !cards.every(isCard) || !hasCards(state.hands[player], cards)) return unknown;
  switch (move.type) {
    case 'declare': {
      const strength = declarationStrength(cards, state.level);
      if (strength === 0) return { code: 'tractor.declareCards', params: { levelRank: levelRank(state.level) } };
      const current = state.declaration ? declarationStrength(state.declaration.cards, state.level) : 0;
      if (strength > current) return null;
      if (current === 3) return { code: 'tractor.jokersFinal' };
      return current === 2 ? { code: 'tractor.needJokers' } : { code: 'tractor.needPair' };
    }
    case 'bury':
      return cards.length === KITTY_SIZE ? null : { code: 'tractor.buryCount', params: { n: KITTY_SIZE } };
    case 'play':
      return state.trick.length === 0
        ? leadShape(cards, state)
          ? null
          : { code: 'tractor.leadOneSuit' }
        : followViolation(state, player, cards);
  }
}

function followViolation(state: TractorState, player: PlayerIndex, cards: Card[]): RuleCode | null {
  const lead = leadShape(state.trick[0].cards, state) as LeadShape;
  if (cards.length !== lead.size) return { code: 'tractor.cardCount', params: { n: lead.size } };
  const own = kindsOf(inSuit(state.hands[player], lead.suit, state), state);
  const ownCount = own.reduce((n, k) => n + k.count, 0);
  const followed = inSuit(cards, lead.suit, state);
  if (followed.length < Math.min(lead.size, ownCount)) {
    return lead.suit === 'T' ? { code: 'tractor.followTrump' } : { code: 'tractor.followSuit', params: { cardSuit: lead.suit } };
  }
  if (ownCount < lead.size) return null;
  const minPairs = Math.min(lead.pairs, pairsIn(own).length);
  if (pairCount(cards) < minPairs) return { code: 'tractor.followPairs', params: { n: minPairs } };
  const tractors = followTractors(state, lead, own);
  if (tractors && !tractors.some((t) => hasCards(cards, t))) return { code: 'tractor.followTractor', params: { n: tractors[0].length / 2 } };
  if (state.mustBeat === player && (playValue(cards, lead, state) ?? -1) <= (playValue(state.trick[0].cards, lead, state) as number)) {
    return { code: 'tractor.mustBeat' };
  }
  return null;
}

function matchMove(state: TractorState, player: PlayerIndex, move: TractorMove): TractorMove | null {
  if (state.phase !== 'playing' || state.turn !== player || violation(state, player, move)) return null;
  if (move.type === 'pass' || move.type === 'nextHand') return { type: move.type };
  return { type: move.type, cards: sortTractor(move.cards, state.level, state.trump) };
}

function explainIllegal(state: TractorState, player: PlayerIndex, move: TractorMove): RuleCode | null {
  return violation(state, player, move);
}

// ---------- Pelin kulku ----------

function tractorDeck(): Card[] {
  return [...standardDeck(), ...standardDeck(), JOKER_RED, JOKER_RED, JOKER_BLACK, JOKER_BLACK];
}

function dealCards(rng: RngState): { hands: Card[][]; kitty: Card[]; rng: RngState } {
  const { items, state } = shuffle(tractorDeck(), rng);
  const hands = Array.from({ length: NUM_PLAYERS }, (_, p) => items.slice(p * HAND_SIZE, (p + 1) * HAND_SIZE));
  return { hands, kitty: items.slice(NUM_PLAYERS * HAND_SIZE), rng: state };
}

function init(config: TractorConfig, numPlayers: number, seed: Seed, dealer?: PlayerIndex): TractorState {
  checkPlayerCount(tractor, numPlayers);
  const cfg = resolveConfig<TractorConfig>(CONFIG_SCHEMA, config);
  if (cfg.endLevel < cfg.startLevel) throw new ConfigError('Tractor: lopputason pitää olla vähintään aloitustaso');
  const first = ((dealer ?? numPlayers - 1) + 1) % numPlayers;
  return {
    game: 'tractor',
    config: cfg,
    numPlayers,
    phase: 'playing',
    result: null,
    ...dealCards(seedRng(seed)),
    stage: 'declare',
    hand: 1,
    levels: [cfg.startLevel, cfg.startLevel],
    level: cfg.startLevel,
    trump: null,
    firstDeclarer: first,
    starter: null,
    declarerTeam: null,
    declaration: null,
    passes: 0,
    turn: first,
    trick: [],
    mustBeat: null,
    won: [[], []],
    attackerPoints: 0,
    lastHand: null,
  };
}

/** Kukaan ei ilmoittanut myöhemmässä jaossa: valtti pohjasta käännetyistä korteista. */
export function revealKitty(kitty: readonly Card[], level: number): { cards: Card[]; trump: Trump } {
  const at = kitty.findIndex((c) => isLevelCard(c, level));
  if (at >= 0) return { cards: kitty.slice(0, at + 1), trump: suitOf(kitty[at]) };
  let best: Card | null = null;
  for (const c of kitty) if (!isJoker(c) && (best === null || highRank(c) > highRank(best))) best = c;
  return { cards: [...kitty], trump: best === null ? 'NT' : suitOf(best) };
}

/** Valtti on selvillä: aloittaja ottaa pohjan. */
function takeKitty(s: TractorState, events: GameEvent[]): void {
  const starter = s.starter as PlayerIndex;
  s.stage = 'bury';
  s.turn = starter;
  events.push({ type: 'kittyTaken', player: starter, count: s.kitty.length });
  events.push({ type: 'kittyCards', player: starter, cards: sortTractor(s.kitty, s.level, s.trump), visibleTo: [starter] });
  s.hands[starter] = [...s.hands[starter], ...s.kitty];
  s.kitty = [];
}

function applyPass(s: TractorState, player: PlayerIndex, events: GameEvent[]): void {
  events.push({ type: 'pass', player });
  s.passes++;
  s.turn = (player + 1) % NUM_PLAYERS;
  if (s.declaration) {
    if (s.passes < NUM_PLAYERS - 1) return;
    s.trump = s.declaration.trump;
    if (s.starter === null) {
      s.starter = s.declaration.player;
      s.declarerTeam = teamOf(s.starter);
    }
    takeKitty(s, events);
    return;
  }
  if (s.passes < NUM_PLAYERS) return;
  if (s.starter === null) {
    Object.assign(s, dealCards(s.rng), { passes: 0, turn: s.firstDeclarer });
    events.push({ type: 'redeal' });
    return;
  }
  const { cards, trump } = revealKitty(s.kitty, s.level);
  s.trump = trump;
  events.push({ type: 'kittyReveal', cards, trump });
  takeKitty(s, events);
}

function applyPlay(s: TractorState, player: PlayerIndex, wanted: Card[], events: GameEvent[]): void {
  let cards = wanted;
  if (s.trick.length === 0) {
    const shape = leadShape(cards, s) as LeadShape;
    const failed = shape.kind === 'throw' ? failedPart(s, player, cards, shape.suit) : null;
    if (failed) {
      const penalty = 10 * (cards.length - failed.forced.length);
      s.attackerPoints += teamOf(player) === s.declarerTeam ? penalty : -penalty;
      s.mustBeat = failed.beater;
      events.push({ type: 'throwFailed', player, attempted: cards, forced: failed.forced, penalty });
      cards = failed.forced;
    }
  }
  s.hands[player] = removeCards(s.hands[player], cards);
  s.trick.push({ player, cards });
  events.push({ type: 'play', player, cards });
  if (s.trick.length < NUM_PLAYERS) {
    s.turn = (player + 1) % NUM_PLAYERS;
    return;
  }

  const winner = trickWinner(s.trick, s);
  const team = teamOf(winner);
  const taken = s.trick.flatMap((p) => p.cards);
  const points = sumPoints(taken);
  const leadSize = s.trick[0].cards.length;
  s.won[team].push(...taken);
  if (team !== s.declarerTeam) s.attackerPoints += points;
  events.push({ type: 'trickWon', player: winner, team, cards: taken, points });
  s.trick = [];
  s.mustBeat = null;
  s.turn = winner;
  if (s.hands[winner].length === 0) finishHand(s, team !== s.declarerTeam ? 2 * leadSize : 0, events);
}

function finishHand(s: TractorState, multiplier: number, events: GameEvent[]): void {
  const declarers = s.declarerTeam as number;
  const kittyPoints = sumPoints(s.kitty);
  s.attackerPoints = Math.max(0, s.attackerPoints + kittyPoints * multiplier);
  const { attackersWin, gain } = handOutcome(s.attackerPoints);
  const winnerTeam = attackersWin ? 1 - declarers : declarers;
  const single = s.config.matchMode === 'single';
  let levelsGained = 0;
  let matchWon = false;
  if (!single) {
    const next = raiseLevel(s.levels[winnerTeam], gain, s.config.mandatoryLevels);
    levelsGained = next - s.levels[winnerTeam];
    matchWon = next > s.config.endLevel;
    // Voitetun ottelun taso näytetään lopputasona.
    s.levels[winnerTeam] = Math.min(next, s.config.endLevel);
  }
  s.stage = 'handOver';
  s.kitty = sortTractor(s.kitty, s.level, s.trump);
  s.lastHand = { attackerPoints: s.attackerPoints, kittyPoints, multiplier, kitty: s.kitty, winnerTeam, levelsGained, levels: [...s.levels] };
  events.push({ type: 'handResult', ...s.lastHand });
  if (single || matchWon) {
    s.phase = 'finished';
    s.turn = null;
    s.result = matchResult(s, winnerTeam, attackersWin);
    events.push({ type: 'gameOver', summary: s.result.summary, summaryMsg: s.result.summaryMsg });
    return;
  }
  s.turn = ((s.starter as PlayerIndex) + (attackersWin ? 1 : 2)) % NUM_PLAYERS;
}

function matchResult(s: TractorState, team: number, attackersWin: boolean): GameResult {
  const single = s.config.matchMode === 'single';
  const seats: MsgParams = { w: team + 1, w1: team + 1, w2: team + 3 };
  const text = single
    ? summaryOf(`eng.tractor.result.${attackersWin ? 'attackers' : 'declarers'}`, { ...seats, points: s.attackerPoints })
    : summaryOf('eng.tractor.result.match', { ...seats, loserRank: levelRank(s.levels[1 - team]) });
  return {
    winners: [team, team + 2],
    losers: [1 - team, 3 - team],
    ...(single ? {} : { scores: [0, 1, 2, 3].map((p) => s.levels[teamOf(p)]) }),
    ...text,
    details: { winnerTeam: team, levels: [...s.levels], attackerPoints: s.attackerPoints, hands: s.hand },
  };
}

/** Uusi jako: `s.turn` on seuraava aloittaja. */
function startNextHand(s: TractorState, starter: PlayerIndex, events: GameEvent[]): void {
  s.hand++;
  s.starter = starter;
  s.declarerTeam = teamOf(starter);
  s.level = s.levels[s.declarerTeam];
  Object.assign(s, dealCards(s.rng));
  s.stage = 'declare';
  s.trump = null;
  s.declaration = null;
  s.passes = 0;
  s.firstDeclarer = starter;
  s.turn = starter;
  s.won = [[], []];
  s.attackerPoints = 0;
  events.push({ type: 'newHand', hand: s.hand, level: s.level, starter });
}

function apply(state: TractorState, player: PlayerIndex, requested: TractorMove): ApplyResult<TractorState> {
  const move = requireLegal(tractor, state, player, requested);
  const s = JSON.parse(JSON.stringify(state)) as TractorState;
  const events: GameEvent[] = [];
  switch (move.type) {
    case 'declare': {
      const trump = trumpOf(move.cards);
      s.declaration = { player, cards: [...move.cards], trump };
      s.passes = 0;
      s.turn = (player + 1) % NUM_PLAYERS;
      events.push({ type: 'declare', player, cards: [...move.cards], trump });
      break;
    }
    case 'pass':
      applyPass(s, player, events);
      break;
    case 'bury':
      s.hands[player] = removeCards(s.hands[player], move.cards);
      s.kitty = [...move.cards];
      s.stage = 'play';
      events.push({ type: 'bury', player, count: move.cards.length });
      break;
    case 'play':
      applyPlay(s, player, [...move.cards], events);
      break;
    case 'nextHand':
      startNextHand(s, player, events);
      break;
  }
  return { state: s, events };
}

// ---------- Näkymä ----------

function statusFor(state: TractorState): { status: string; statusMsg?: Msg } {
  if (state.phase === 'finished') return finishedStatus(state.result);
  const turn = (state.turn as PlayerIndex) + 1;
  const rank = levelRank(state.level);
  if (state.stage === 'declare') return statusOf('eng.tractor.status.declare', { turn, hand: state.hand, levelRank: rank });
  if (state.stage === 'handOver') return statusOf('eng.tractor.status.handOver', { turn, hand: state.hand, points: state.attackerPoints });
  const params: MsgParams = { turn, levelRank: rank };
  if (state.stage === 'play') params.points = state.attackerPoints;
  const key = `eng.tractor.status.${state.stage}`;
  return state.trump === 'NT' ? statusOf(`${key}.nt`, params) : statusOf(key, { ...params, trumpSuit: state.trump as Suit });
}

function view(state: TractorState, viewer: Viewer): TractorView {
  const kittyVisible = state.stage === 'handOver' || (state.stage === 'play' && viewer === state.starter);
  const players = state.hands.map((hand, i) => {
    const team = teamOf(i);
    const level = msg('eng.tractor.info.levelValue', { levelRank: levelRank(state.levels[team]) });
    const role = state.declarerTeam === null ? null : msg(`eng.tractor.info.role.${team === state.declarerTeam ? 'declarer' : 'attacker'}`);
    return {
      handCount: hand.length,
      ...(viewer === i ? { hand: sortTractor(hand, state.level, state.trump) } : {}),
      info: { joukkue: team + 1, taso: renderMsg(level), ...(role ? { rooli: renderMsg(role) } : {}) },
      infoMsg: {
        joukkue: msg('eng.tractor.info.team'),
        taso: msg('eng.tractor.info.level'),
        ...(role ? { rooli: msg('eng.tractor.info.role') } : {}),
      },
      infoValueMsg: { taso: level, ...(role ? { rooli: role } : {}) },
    };
  });
  const trickCards = state.trick.flatMap((p) => p.cards);
  return {
    game: state.game,
    viewer,
    numPlayers: state.numPlayers,
    phase: state.phase,
    result: state.result,
    activePlayers: state.turn === null ? [] : [state.turn],
    players,
    piles: [
      { id: 'trick', ...labelOf('eng.common.pile.trick'), cards: trickCards, count: trickCards.length },
      ...state.won.map((cards, t) => ({ id: `won${t}`, ...labelOf('eng.tractor.pile.won', { team: t + 1 }), cards: [], count: cards.length })),
      { id: 'kitty', ...labelOf('eng.tractor.pile.kitty'), cards: kittyVisible ? [...state.kitty] : [], count: state.kitty.length },
    ],
    ...statusFor(state),
    stage: state.stage,
    hand: state.hand,
    level: state.level,
    trump: state.trump,
    levels: [...state.levels],
    declarerTeam: state.declarerTeam,
    starter: state.starter,
    attackerPoints: state.attackerPoints,
    declaration: state.declaration,
    trickPlays: state.trick,
    lastHand: state.lastHand,
  };
}

function moveMsg(move: TractorMove): Msg {
  switch (move.type) {
    case 'declare': {
      const trump = trumpOf(move.cards);
      if (trump === 'NT') return msg('eng.tractor.move.declareNt', { moveCards: move.cards.join() });
      return msg(move.cards.length === 2 ? 'eng.tractor.move.declarePair' : 'eng.tractor.move.declare', { trumpSuit: trump });
    }
    case 'pass':
      return msg('eng.tractor.move.pass');
    case 'nextHand':
      return msg('eng.tractor.move.nextHand');
    default:
      return msg(`eng.tractor.move.${move.type}`, { moveCards: move.cards.join() });
  }
}

export const tractor: GameModule<TractorConfig, TractorState, TractorMove, TractorView> = {
  id: 'tractor',
  name: 'Tractor',
  nameEn: 'Tractor',
  minPlayers: NUM_PLAYERS,
  maxPlayers: NUM_PLAYERS,
  configSchema: CONFIG_SCHEMA,
  presets: [
    { id: 'perinteinen', name: 'Perinteinen (2–A)', nameEn: 'Traditional (2–A)', config: {} },
    { id: 'lyhyt', name: 'Lyhyt (7–A)', nameEn: 'Short (7–A)', config: { startLevel: 7 } },
    { id: 'yksijako', name: 'Yksi jako', nameEn: 'Single deal', config: { matchMode: 'single' } },
  ],
  fullDeck: tractorDeck,
  init,
  activePlayers: (state) => (state.turn === null ? [] : [state.turn]),
  legalMoves,
  matchMove,
  explainIllegal,
  apply,
  view,
  allCards: (state) => [...state.hands.flat(), ...state.kitty, ...state.trick.flatMap((p) => p.cards), ...state.won.flat()],
  moveLabel: (move) => renderMsg(moveMsg(move)),
  moveMsg,
};
