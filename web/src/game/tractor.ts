// Tractor: pöytänäkymän puhdas logiikka (näkymän lisäkentät, käden ryhmittely ja rivitys, tikin paikat, valinnan lähetys).
// Laillisuuden päättää aina palvelin: legalMoves on Tractorissa vain edustava otos (rules/tractor.md).

import type { BaseMove, BaseView, LabeledMove } from '@korttipeli/engine';
import { isJoker, rankOf, suitOf } from './cards.ts';
import { slotOf } from './layout.ts';
import { cardsOf, sameCards, uniqueIds } from './moves.ts';

export type TractorStage = 'declare' | 'bury' | 'play' | 'handOver';
export type TractorTrump = 'C' | 'D' | 'H' | 'S' | 'NT';

export interface TractorHandResult {
  attackerPoints: number;
  kittyPoints: number;
  multiplier: number;
  kitty: string[];
  winnerTeam: number;
  levelsGained: number;
  levels: [number, number];
}

export interface TractorView {
  stage: TractorStage;
  handNo: number;
  level: number;
  trump: TractorTrump | null;
  levels: [number, number];
  declarerTeam: number | null;
  starter: number | null;
  attackerPoints: number;
  declaration: { player: number; cards: string[]; trump: TractorTrump } | null;
  trickPlays: { player: number; cards: string[] }[];
  lastHand: TractorHandResult | null;
}

/** Haudattavien korttien määrä. */
export const BURY_COUNT = 8;

/** Tractorin lisäkentät näkymästä; null = muu peli. */
export function tractorViewOf(base: BaseView | null | undefined): TractorView | null {
  if (!base || base.game !== 'tractor') return null;
  const v = base as unknown as Partial<Omit<TractorView, 'handNo'>> & { hand?: unknown };
  if (typeof v.stage !== 'string' || typeof v.level !== 'number') return null;
  return {
    stage: v.stage,
    handNo: typeof v.hand === 'number' ? v.hand : 1,
    level: v.level,
    trump: v.trump ?? null,
    levels: v.levels ?? [v.level, v.level],
    declarerTeam: v.declarerTeam ?? null,
    starter: v.starter ?? null,
    attackerPoints: v.attackerPoints ?? 0,
    declaration: v.declaration ?? null,
    trickPlays: v.trickPlays ?? [],
    lastHand: v.lastHand ?? null,
  };
}

const LEVELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/** Tason näyttömuoto: 2…10, J, Q, K, A (14). */
export function levelText(level: number): string {
  return LEVELS[level - 1] ?? String(level);
}

/** Kortin ryhmä kädessä: valtit (jokerit, tasoarvo, valttimaa) tai painettu maa. */
export function handGroup(card: string, level: number, trump: TractorTrump | null): string {
  if (isJoker(card)) return 'T';
  const rank = rankOf(card) === 1 ? 14 : rankOf(card);
  return rank === level || suitOf(card) === trump ? 'T' : suitOf(card);
}

/** Kortit, joista alkaa uusi ryhmä (väli edelliseen korttiin); ensimmäinen kortti ei ole mukana. */
export function groupStarts(hand: readonly string[], level: number, trump: TractorTrump | null): boolean[] {
  return hand.map((c, i) => i > 0 && handGroup(c, level, trump) !== handGroup(hand[i - 1], level, trump));
}

/** Kortteja rivillä leveällä ja kapealla näytöllä; 25–33 kortin käsi jakautuu 2–3 tasaiselle riville. */
export function handColumns(count: number): { wide: number; narrow: number } {
  const rows = (wideRow: number): number => Math.max(1, Math.ceil(count / wideRow));
  return { wide: Math.max(1, Math.ceil(count / rows(17))), narrow: Math.max(1, Math.ceil(count / rows(11))) };
}

export type TrickSlot = 'bottom' | 'left' | 'top' | 'right';
const SLOTS: readonly TrickSlot[] = ['bottom', 'left', 'top', 'right'];

export interface TrickSlotCards {
  slot: TrickSlot;
  player: number;
  cards: { card: string; uid: string }[];
}

/** Tikin kortit pelaajittain; uid = `koodi#n` koko tikin lyöntijärjestyksessä (sama kuin pinossa `trick`). */
export function trickSlots(plays: TractorView['trickPlays'], numPlayers: number, mySeat: number | null): TrickSlotCards[] {
  const uids = uniqueIds(plays.flatMap((p) => p.cards));
  let at = 0;
  const cardsBy = new Map(plays.map((p) => [p.player, p.cards.map((card) => ({ card, uid: uids[at++] }))]));
  return Array.from({ length: numPlayers }, (_, player) => ({
    slot: SLOTS[slotOf(player, numPlayers, mySeat)] ?? 'bottom',
    player,
    cards: cardsBy.get(player) ?? [],
  }));
}

export function teamSeats(team: number, numPlayers = 4): number[] {
  return Array.from({ length: numPlayers }, (_, i) => i).filter((i) => i % 2 === team);
}

/** Vapaa korttivalinta: lyönti ja hautaaminen (ilmoituksessa kaikki vaihtoehdot ovat legalMoves-listassa). */
export function isFreeSelection(v: TractorView | null): boolean {
  return v !== null && (v.stage === 'play' || v.stage === 'bury');
}

/**
 * Valittujen korttien lähetys: listassa oleva siirto sellaisenaan, muuten yritys, jonka laillisuuden palvelin ratkaisee.
 * Null = kortteja ei ole valittu tai vaiheessa ei pelata kortteja.
 */
export function submitMove(v: TractorView, moves: readonly LabeledMove[], cards: readonly string[]): { known: LabeledMove } | { attempt: BaseMove } | null {
  if (cards.length === 0 || !isFreeSelection(v)) return null;
  const type = v.stage === 'bury' ? 'bury' : 'play';
  const known = moves.find((m) => m.move.type === type && sameCards(cardsOf(m), cards));
  return known ? { known } : { attempt: { type, cards: [...cards] } };
}

/** Aloituksen korttimäärä, jota on seurattava; null = oma aloitus. */
export function followCount(v: TractorView): number | null {
  return v.trickPlays[0]?.cards.length ?? null;
}
