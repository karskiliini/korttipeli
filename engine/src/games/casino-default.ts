// Casinon ja Laistocasinon tuplaklikkauksen oletusotto (käyttäjä 22.10., rules/casino.md ja rules/laistocasino.md).
//
// Puhdas, deterministinen funktio: valitsee kädessä olevalle kortille oletussiirron laillisista siirroista.
// Pisteytys käyttää kasino.ts:n apuja (partialPoints, mokkiAfterSweep, captureOptions, handValue), ei kopioita.
//
// Vertailujärjestys (Casino; Laisto on käänteinen kussakin kohdassa paitsi tasapelin ratkaisussa):
//   1. pisteet: partialPoints(lyöty kortti + otetut kortit, tämän oton mökkilisä). Eli ruutu-10 2, pata-2 1,
//      ässät 1/kpl sekä +1 jos otto tyhjentää pöydän ja mökki on voimassa (mokkiAfterSweep, moodi/jako/10 p -rajat).
//      Kortti- ja patavoittopisteitä ei lasketa (ne ratkeavat vasta jaon lopussa). Casino: eniten, Laisto: vähiten.
//   2. padat: lyödyn ja otettujen korttien patojen määrä. Casino: eniten, Laisto: vähiten.
//   3. mökkimahdollisuus seuraavalle pelaajalle (vain julkista tietoa): otto jättää pöytään jäännöksen R.
//      "Mahdollisuus" = R ei ole tyhjä, mökki olisi seuraavalle yksikölle voimassa (mokkiMode, onlyOne: ei vielä mökkiä,
//      ei viimeistä jakoa ilman mokkiInLastDeal, noMokkiAfter10) JA jokin kortti, joka voi olla vastustajan kädessä
//      (kaikki 52 paitsi pöydän, oman käden ja juuri lyöty kortti), ottaa maksimiotossaan koko R:n. Muiden käsiä
//      ei katsota. Tyhjä pöytä (oma mökki) ei anna mahdollisuutta: tyhjälle pöydälle ei voi ottaa.
//      Casino: suositaan siirtoa ilman mahdollisuutta. Laisto (VAHVISTETTU): suositaan siirtoa, jossa mahdollisuus on.
//      Huom: rakennuskasinon rakennuksia (builds) ei huomioida; ne ovat piilotettu muunnelma.
//   4. kortit: lyödyn + otettujen korttien määrä. Casino: eniten, Laisto: vähiten.
//   5. tasapeli: pienin otettujen korttien kanoninen merkkijono (sortCards, pilkulla yhdistetty), deterministinen
//      eikä riipu legalMoves-järjestyksestä.
// Jos kortilla ei ole ottoa, palautetaan kortin pöytään laitto (jos se on laillinen) tai null.

import type { Card } from '../core/cards.ts';
import { sortCards, standardDeck, suitOf } from '../core/cards.ts';
import type { PlayerIndex } from '../core/types.ts';
import { captureOptions, handValue, mokkiAfterSweep, partialPoints, unitOf } from './kasino.ts';
import type { MokkiMode } from './kasino.ts';

export type CasinoDefaultGame = 'kasino' | 'laistokasino';

/** Siirto, jonka muodon sekä Kasinon että Laistokasinon siirrot täyttävät. */
export interface CasinoDefaultMove {
  type: string;
  cards: Card[];
  take?: Card[];
}

export interface CasinoDefaultInput<M extends CasinoDefaultMove = CasinoDefaultMove> {
  game: CasinoDefaultGame;
  /** Valittu käsikortti. */
  card: Card;
  /** Pelaajan oma käsi (julkinen hänelle itselleen). */
  hand: readonly Card[];
  /** Irtokortit pöydällä. */
  table: readonly Card[];
  /** Pelaajan laillisten siirtojen lista (kaikki kortit kelpaavat; suodatetaan kortilla). */
  moves: readonly M[];
  config: {
    mokkiMode: MokkiMode;
    mokkiInLastDeal: boolean;
    /** Vain Kasino. */
    noMokkiAfter10?: boolean;
    /** Kasino: asetus; Laisto: aina true. */
    faceCardsNumeric: boolean;
  };
  /** Jaon mökit yksiköittäin. */
  mokit: readonly number[];
  /** Pelaajan yksikkö ja seuraavan vuoron yksikkö (unitOf). */
  unit: number;
  nextUnit: number;
  /** Pakan korttimäärä (julkinen); 0 = viimeinen jako. */
  deckCount: number;
  /** Yksiköiden pisteet jaon alussa (vain noMokkiAfter10). */
  scoresAtDealStart?: readonly number[];
}

interface Key {
  points: number;
  spades: number;
  chance: boolean;
  cards: number;
  tie: string;
}

function mokkiBlocked(input: CasinoDefaultInput, unit: number): boolean {
  const c = input.config;
  const lastDeal = input.deckCount === 0 && !c.mokkiInLastDeal;
  const after10 = !!c.noMokkiAfter10 && (input.scoresAtDealStart?.[unit] ?? 0) >= 10;
  return lastDeal || after10;
}

/** Mökkilisä tällä otolla (0 tai 1), jos se tyhjentää pöydän. */
function sweepGain(input: CasinoDefaultInput, take: readonly Card[]): number {
  if (take.length !== input.table.length) return 0;
  const after = mokkiAfterSweep(input.mokit, input.unit, {
    mode: input.config.mokkiMode,
    blocked: mokkiBlocked(input, input.unit),
  });
  return after[input.unit] - (input.mokit[input.unit] ?? 0);
}

/** Voisiko jokin vastustajan mahdollinen kortti tyhjentää jäännöspöydän ja saada mökin? Vain julkista tietoa. */
function sweepChance(input: CasinoDefaultInput, take: readonly Card[], memo: Map<string, boolean>): boolean {
  const rest = input.table.filter((c) => !take.includes(c));
  if (rest.length === 0) return false;
  const mode = input.config.mokkiMode;
  if (mode === 'none') return false;
  if (mokkiBlocked(input, input.nextUnit)) return false;
  if (mode === 'onlyOne' && (input.mokit[input.nextUnit] ?? 0) >= 1) return false;
  const key = sortCards(rest).join(',');
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const known = new Set<Card>([...input.table, ...input.hand, input.card]);
  const seenValues = new Set<number>();
  let result = false;
  for (const c of standardDeck()) {
    if (known.has(c)) continue;
    const v = handValue(c);
    if (seenValues.has(v)) continue; // otto riippuu vain kortin käsiarvosta
    seenValues.add(v);
    const opts = captureOptions(rest, c, { faceCardsNumeric: input.config.faceCardsNumeric });
    if (opts.some((o) => o.length === rest.length)) {
      result = true;
      break;
    }
  }
  memo.set(key, result);
  return result;
}

function keyOf(input: CasinoDefaultInput, m: CasinoDefaultMove, memo: Map<string, boolean>): Key {
  const take = m.take ?? [];
  const got = [input.card, ...take];
  return {
    points: partialPoints(got, sweepGain(input, take)),
    spades: got.filter((c) => suitOf(c) === 'S').length,
    chance: sweepChance(input, take, memo),
    cards: got.length,
    tie: sortCards(take).join(','),
  };
}

/** Negatiivinen = a on parempi kuin b annetussa pelissä. */
function compare(game: CasinoDefaultGame, a: Key, b: Key): number {
  const dir = game === 'kasino' ? -1 : 1; // Casino: suurempi parempi; Laisto: pienempi parempi
  if (a.points !== b.points) return dir * (a.points - b.points);
  if (a.spades !== b.spades) return dir * (a.spades - b.spades);
  if (a.chance !== b.chance) {
    // Casino: ei mahdollisuutta paras. Laisto: mahdollisuus paras.
    const aBetter = game === 'kasino' ? !a.chance : a.chance;
    return aBetter ? -1 : 1;
  }
  if (a.cards !== b.cards) return dir * (a.cards - b.cards);
  return a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : 0;
}

/**
 * Valitsee kortille `input.card` oletusoton. Palauttaa jonkin `input.moves`-listan siirron tai null.
 * Ottoja on → paras otto; ei ottoja → kortin pöytään laitto, jos se on listalla; muuten null.
 */
export function casinoDefaultMove<M extends CasinoDefaultMove>(input: CasinoDefaultInput<M>): M | null {
  const mine = input.moves.filter((m) => m.cards.length === 1 && m.cards[0] === input.card);
  const captures = mine.filter((m) => m.type === 'capture');
  if (captures.length === 0) return mine.find((m) => m.type === 'trail') ?? null;
  const memo = new Map<string, boolean>();
  let best = captures[0];
  let bestKey = keyOf(input, best, memo);
  for (const m of captures.slice(1)) {
    const k = keyOf(input, m, memo);
    if (compare(input.game, k, bestKey) < 0) {
      best = m;
      bestKey = k;
    }
  }
  return best;
}

/** Minimitila, jonka sekä KasinoState että LaistokasinoState täyttävät. */
export interface CasinoDefaultStateLike {
  config: {
    mokkiMode: MokkiMode;
    mokkiInLastDeal: boolean;
    partnership: boolean;
    noMokkiAfter10?: boolean;
    faceCardsNumeric?: boolean;
  };
  numPlayers: number;
  hands: readonly (readonly Card[])[];
  table: readonly Card[];
  deck: readonly Card[];
  mokit: readonly number[];
  scoresAtDealStart?: readonly number[];
}

/** Apu: rakentaa syötteen tilasta (palvelin/testit). Web kokoaa syötteen näkymästä itse. */
export function casinoDefaultInputFromState<M extends CasinoDefaultMove>(
  game: CasinoDefaultGame,
  state: CasinoDefaultStateLike,
  player: PlayerIndex,
  card: Card,
  moves: readonly M[],
): CasinoDefaultInput<M> {
  const cfg = state.config;
  const next = ((player + 1) % state.numPlayers) as PlayerIndex;
  return {
    game,
    card,
    hand: state.hands[player],
    table: state.table,
    moves,
    config: {
      mokkiMode: cfg.mokkiMode,
      mokkiInLastDeal: cfg.mokkiInLastDeal,
      noMokkiAfter10: cfg.noMokkiAfter10,
      faceCardsNumeric: game === 'laistokasino' ? true : (cfg.faceCardsNumeric ?? true),
    },
    mokit: state.mokit,
    unit: unitOf(cfg, player),
    nextUnit: unitOf(cfg, next),
    deckCount: state.deck.length,
    scoresAtDealStart: state.scoresAtDealStart,
  };
}

