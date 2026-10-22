// Paskahousun paljastuksen esitys: pakasta/piilosta paljastettu kortti, joka ei käy, laskeutuu pinon päälle näkyviin
// REVEAL_PAUSE_MS ajaksi ennen kuin koko pino (paljastettu kortti mukana) lentää pelaajan käteen.
// Puhdas logiikka; ajastus on useFlights.ts:ssä ja piirto TableScreen:ssä.

import type { GameEvent } from '@korttipeli/engine';
import { isCard } from './cards.ts';

/** Paljastetun kortin lennon kesto (vastaa useFlights.FLIGHT_MS). */
const REVEAL_LAND_MS = 520;
/** Tauko paljastetun kortin laskeutumisen ja pinon noston välillä. */
export const REVEAL_PAUSE_MS = 250;
/** Noston lentojen lykkäys tapahtuman hetkestä: laskeutuminen + tauko miinus nostotapahtuman oma porrastus (380 ms). */
export const REVEAL_PICKUP_DEFER_MS = REVEAL_LAND_MS + REVEAL_PAUSE_MS - 380;

export interface RevealHold {
  /** Järjestysnumero: muuttuu jokaisesta uudesta pidätyksestä. */
  n: number;
  /** Pino ennen paljastusta + paljastettu kortti päällimmäisenä. */
  cards: string[];
  /** Pidätyksen kesto millisekunteina tapahtuman hetkestä (nostolentojen alku). */
  releaseMs: number;
  /** Näytettävä korttimäärä, jos se poikkeaa korttilistan pituudesta (sisältö tuntematon, esim. valepaska). */
  count?: number;
}

/**
 * Tuoreiden tapahtumien viimeisin pakasta/piilosta paljastus, jota seuraa saman pelaajan pinon nosto.
 * `prePile` = pino ennen näitä tapahtumia; `pickupDelayMs` = nostolennon oma viive (porrastus) lykkäyksen päälle.
 */
export function revealHoldFrom(fresh: readonly GameEvent[], prePile: readonly string[], n: number, pickupDelayMs: number): RevealHold | null {
  let at = -1;
  fresh.forEach((e, i) => {
    if (e.type === 'reveal' && (e.fromDeck === true || e.hidden === true)) at = i;
  });
  if (at < 0) return null;
  const rev = fresh[at];
  const next = fresh[at + 1];
  const card = typeof rev.card === 'string' && isCard(rev.card) ? rev.card : Array.isArray(rev.cards) && typeof rev.cards[0] === 'string' && isCard(rev.cards[0]) ? rev.cards[0] : null;
  if (!card || !next || next.type !== 'pickUp' || next.player !== rev.player || prePile.includes(card)) return null;
  return { n, cards: [...prePile, card], releaseMs: REVEAL_PICKUP_DEFER_MS + pickupDelayMs };
}
