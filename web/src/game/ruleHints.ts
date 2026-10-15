// Sääntö-popupit: pelaajakohtainen kytkin (localStorage) ja laittoman yrityksen siirron muodostus (puhdas logiikka).

import type { BaseMove, LabeledMove } from '@korttipeli/engine';
import { cardsOf, sameCards } from './moves.ts';

/** Avain on "pois päältä" -lippu, jotta oletus (ei arvoa) = popupit päällä. */
export const RULE_POPUPS_OFF_KEY = 'korttipeli.rulePopupsOff';

/** Popupin automaattinen sulkeutumisaika (ms). */
export const RULE_POPUP_MS = 5200;

const PREFERRED_TYPES = ['play', 'trail', 'card'];

/**
 * Siirto, jolla valitut kortit yritetään pelata: pelin korttisiirron tyyppi (play > trail > card > ensimmäinen kortillinen)
 * laillisista siirroista. null jos kortteja ei ole, kortillisia siirtoja ei ole tai siirto on jo laillinen.
 */
export function attemptMove(moves: readonly LabeledMove[], cards: readonly string[]): BaseMove | null {
  if (cards.length === 0) return null;
  const withCards = moves.filter((m) => Array.isArray((m.move as { cards?: unknown }).cards));
  if (withCards.length === 0) return null;
  const types = withCards.map((m) => m.move.type);
  const type = PREFERRED_TYPES.find((p) => types.includes(p)) ?? types[0];
  if (withCards.some((m) => m.move.type === type && sameCards(cardsOf(m), cards))) return null;
  return { type, cards: [...cards] };
}
