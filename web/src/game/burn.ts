// Paskahousun pinon nosto: pino pidetään näkyvissä kunnes nostolennot alkavat. Kaatosarja on burnSequence.ts:ssä
// (suunnitelma) ja timeline.ts:ssä (aikajana); aiemmat kaadon pidätykset (BURN_HOLD_MS, poistopinon määrä) on poistettu.

import type { GameEvent } from '@korttipeli/engine';
import { isCard } from './cards.ts';

/**
 * Pinon nosto (pickUp) ilman paljastusta: tuoreiden tapahtumien viimeisestä noston jälkeen pino pidetään näkyvissä
 * (pino ennen tapahtumia + saman erän aiemmat lyönnit) siihen asti, kun nostolennot alkavat. Muuten uusi näkymä
 * tyhjentäisi pinon heti, vaikka edellisen lyönnin lento on vielä kesken. Tuntematon sisältö (valepaska): vain määrä.
 */
export function pickUpHoldFrom(fresh: readonly GameEvent[], prePile: readonly string[], n: number): { n: number; cards: string[]; count: number } | null {
  let at = -1;
  fresh.forEach((e, i) => {
    if (e.type === 'pickUp') at = i;
  });
  if (at < 0) return null;
  const count = typeof fresh[at].count === 'number' ? (fresh[at].count as number) : 0;
  let start = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (fresh[i].type === 'burn' || fresh[i].type === 'pickUp') {
      start = i + 1;
      break;
    }
  }
  const played = fresh
    .slice(start, at)
    .filter((e) => e.type === 'play')
    .flatMap((e) => (Array.isArray(e.cards) ? e.cards.filter((c): c is string => typeof c === 'string' && isCard(c)) : []));
  const cards = [...(start === 0 ? prePile : []), ...played];
  return { n, cards: cards.length === count && count > 0 ? cards : [], count };
}
