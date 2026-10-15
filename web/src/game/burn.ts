// Paskahousun kaadon esitys: kaatokortti jää näkyviin pinon päälle BURN_HOLD_MS ennen kuin kortit siirtyvät poistoon.
// Puhdas logiikka; ajastus on useFlights.ts:ssä ja piirto TableScreen/BurnBanner.

import type { GameEvent } from '@korttipeli/engine';
import { isCard } from './cards.ts';

export const BURN_HOLD_MS = 2000;
/** Kaatolento (selkäpuolet pinosta poistoon) alkaa vasta pidätyksen jälkeen, ettei selkäpuoli ole kuvapuolisen kaatokortin päällä. */
export const BURN_FLIGHT_DELAY_MS = BURN_HOLD_MS + 150;

export interface BurnHold {
  /** Järjestysnumero: muuttuu jokaisesta uudesta kaadosta (animaation uudelleenkäynnistys). */
  n: number;
  /** Kaadettavan pinon kortit kuvapuoli ylöspäin (tyhjä = ei tiedossa, esim. valepaska → selkäpuolet). */
  cards: string[];
  /** Kaadettavien korttien määrä. */
  count: number;
}

/**
 * Tuoreiden tapahtumien viimeisestä kaadosta (burn) johdettu pidätys. `prePile` = pino ennen näitä tapahtumia
 * (kaatokortit lisätään sen päälle tapahtumien `play`-riveiltä). Jos kortit eivät täsmää kaadon määrään
 * (piilokortit), palautetaan vain määrä.
 */
export function burnHoldFrom(fresh: readonly GameEvent[], prePile: readonly string[], n: number): BurnHold | null {
  let burnAt = -1;
  fresh.forEach((e, i) => {
    if (e.type === 'burn') burnAt = i;
  });
  if (burnAt < 0) return null;
  const count = typeof fresh[burnAt].count === 'number' ? (fresh[burnAt].count as number) : 0;
  // Edellisen kaadon/noston jälkeiset lyönnit
  let start = 0;
  for (let i = burnAt - 1; i >= 0; i--) {
    if (fresh[i].type === 'burn' || fresh[i].type === 'pickUp') {
      start = i + 1;
      break;
    }
  }
  const played = fresh
    .slice(start, burnAt)
    .filter((e) => e.type === 'play')
    .flatMap((e) => (Array.isArray(e.cards) ? e.cards.filter((c): c is string => typeof c === 'string' && isCard(c)) : []));
  const pre = start === 0 ? [...prePile] : [];
  const cards = [...pre, ...played];
  return { n, cards: cards.length === count && count > 0 ? cards : [], count };
}
