// Liukuvalinta (pointerdown -> liu'utus -> pointerup): usean samanarvoisen käsikortin valinta yhdellä vedolla.
// Puhdas logiikka; DOM-tapahtumat hoitaa TableScreen.

import type { LabeledMove } from '@korttipeli/engine';
import { cardsOf, quickPlayMove, sameCards } from './moves.ts';

/** Kortin arvo (kortin tunnuksen ensimmäinen merkki: "7H" -> "7", "TS" -> "T"). */
const rankOf = (card: string): string => card[0] ?? '';

/** Onko `sub` (multijoukko) kokonaan `all`:n sisällä. */
function isSubMultiset(sub: readonly string[], all: readonly string[]): boolean {
  const left = [...all];
  for (const c of sub) {
    const i = left.indexOf(c);
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

/** Onko liukuvalinta käytössä: oma vuoro, ei yhden kortin peli (kasino/laisto) ja jokin laillinen siirto sisältää ≥ 2 korttia. */
export function swipeEnabled(myTurn: boolean, singleSelect: boolean, moves: readonly LabeledMove[]): boolean {
  return myTurn && !singleSelect && moves.some((m) => cardsOf(m).length >= 2);
}

/**
 * Lisää liukuman osoittama kortti `i` liukuman valintaan `cur` (indeksit, vasemmalta oikealle lajiteltuna).
 * Ohitetaan (palautetaan `cur` sellaisenaan), jos kortti on jo mukana, sen arvo eroaa aloituskortin arvosta,
 * tai mikään laillinen siirto ei sisällä koko valintaa + uutta korttia (pelin omat rajat: esim. kaatokortit ja
 * mustat kakkoset vain yksitellen). Ensimmäinen kortti (cur tyhjä) hyväksytään aina.
 */
export function swipeAdd(cur: readonly number[], i: number, hand: readonly string[], moves: readonly LabeledMove[]): number[] {
  if (i < 0 || i >= hand.length) return [...cur];
  if (cur.includes(i)) return [...cur];
  if (cur.length === 0) return [i];
  if (rankOf(hand[i]) !== rankOf(hand[cur[0]])) return [...cur];
  const next = [...cur, i].sort((a, b) => a - b);
  const cards = next.map((x) => hand[x]);
  if (!moves.some((m) => isSubMultiset(cards, cardsOf(m)))) return [...cur];
  return next;
}

/**
 * Liukuman päätös pointerupissa. `single`: liukuma pysyi yhdellä kortilla -> tavallinen klikkaus hoitaa (ei tehdä mitään).
 * `play`: täsmälleen valituilla korteilla on laillinen siirto -> lyö. `keep`: ei laillista siirtoa -> kortit jäävät
 * valituiksi ja kutsuja pyytää liu'utettuja kortteja vastaavan sääntöselityksen. Yhden kortin `single` ei pyydä selitystä.
 */
export type SwipeResult = { kind: 'single' } | { kind: 'play'; move: LabeledMove } | { kind: 'keep'; indices: number[] };

export function swipeFinish(path: readonly number[], hand: readonly string[], moves: readonly LabeledMove[]): SwipeResult {
  if (path.length < 2) return { kind: 'single' };
  const cards = path.map((i) => hand[i]);
  const move = quickPlayMove(cards, moves);
  if (move && sameCards(cardsOf(move), cards)) return { kind: 'play', move };
  return { kind: 'keep', indices: [...path] };
}
