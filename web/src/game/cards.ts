// Korttien esitys: indeksitekstit, maasymbolit ja nimet. Kortti on merkkijono "7H" (ks. engine/src/core/cards.ts).

import { isCard, rankOf, suitOf } from '@korttipeli/engine';
import type { Suit } from '@korttipeli/engine';

export const SUIT_SYMBOL: Record<Suit, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };
export const SUIT_NAME: Record<Suit, string> = { C: 'risti', D: 'ruutu', H: 'hertta', S: 'pata' };
const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function isRed(suit: Suit): boolean {
  return suit === 'D' || suit === 'H';
}

/** Indeksiteksti: kansainvälinen (A, J, Q, K) tai suomalainen (1, 11, 12, 13). */
export function rankText(card: string, finnish: boolean): string {
  const rank = rankOf(card);
  return finnish ? String(rank) : RANK_LABELS[rank - 1];
}

/** Kortti-SVG:n hakemisto: standard | finnish, nelivärisenä lisäpääte "-4color". */
export function cardVariant(finnish: boolean, fourColor: boolean): string {
  return (finnish ? 'finnish' : 'standard') + (fourColor ? '-4color' : '');
}

/** Kuvakortin iso kirjain keskelle (J/Q/K), muuten null. */
export function faceLetter(card: string): string | null {
  const rank = rankOf(card);
  return rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : null;
}

/** "♥7", "♠10" (tapahtumalokiin). */
export function symbolLabel(card: string): string {
  return SUIT_SYMBOL[suitOf(card)] + RANK_LABELS[rankOf(card) - 1];
}

export function suitSymbol(value: string): string {
  return (SUIT_SYMBOL as Record<string, string>)[value] ?? value;
}

export function suitName(value: string): string {
  return (SUIT_NAME as Record<string, string>)[value] ?? value;
}

export { isCard, rankOf, suitOf };

/** Pip-asettelu (x, y prosentteina kortin keskialueella) numerokorteille 1–10. */
const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[50, 20], [50, 80]],
  3: [[50, 20], [50, 50], [50, 80]],
  4: [[30, 20], [70, 20], [30, 80], [70, 80]],
  5: [[30, 20], [70, 20], [50, 50], [30, 80], [70, 80]],
  6: [[30, 20], [70, 20], [30, 50], [70, 50], [30, 80], [70, 80]],
  7: [[30, 20], [70, 20], [50, 35], [30, 50], [70, 50], [30, 80], [70, 80]],
  8: [[30, 20], [70, 20], [50, 35], [30, 50], [70, 50], [50, 65], [30, 80], [70, 80]],
  9: [[30, 18], [70, 18], [30, 39], [70, 39], [50, 50], [30, 61], [70, 61], [30, 82], [70, 82]],
  10: [[30, 18], [70, 18], [50, 28], [30, 39], [70, 39], [30, 61], [70, 61], [50, 72], [30, 82], [70, 82]],
};

export function pipPositions(rank: number): [number, number][] {
  return PIPS[rank] ?? [];
}
