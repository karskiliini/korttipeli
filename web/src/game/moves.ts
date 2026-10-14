// Valittujen korttien ja laillisten siirtojen yhdistäminen (puhdas logiikka, peilaa iOS:n MoveSelection).

import type { LabeledMove } from '@korttipeli/engine';

export function cardsOf(move: LabeledMove): string[] {
  const c = (move.move as { cards?: unknown }).cards;
  return Array.isArray(c) ? c.filter((x): x is string => typeof x === 'string') : [];
}

/** Sama korttimultijoukko järjestyksestä riippumatta. */
export function sameCards(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((v, i) => v === y[i]);
}

/** Ei valintaa: siirrot ilman kortteja; muuten siirrot, joiden kortit == valinta. */
export function matchingMoves(moves: readonly LabeledMove[], selected: readonly string[]): LabeledMove[] {
  if (selected.length === 0) return moves.filter((m) => cardsOf(m).length === 0);
  return moves.filter((m) => sameCards(cardsOf(m), selected));
}

export function hasCardMoves(moves: readonly LabeledMove[]): boolean {
  return moves.some((m) => cardsOf(m).length > 0);
}

/** Kortit, jotka esiintyvät jossain laillisessa siirrossa. */
export function playableCards(moves: readonly LabeledMove[]): Set<string> {
  return new Set(moves.flatMap(cardsOf));
}

/** Himmennetäänkö kortti: vain omalla vuorolla ja kun laillisia siirtoja on. */
export function isDimmed(card: string, moves: readonly LabeledMove[], myTurn: boolean): boolean {
  if (!myTurn || moves.length === 0) return false;
  return !playableCards(moves).has(card);
}

/** Siirto, jonka voi pelata kortin kaksoisnapsautuksella: täsmälleen yksi siirto, jonka kortit == [kortti]. */
export function quickMove(card: string, moves: readonly LabeledMove[]): LabeledMove | null {
  const m = moves.filter((x) => sameCards(cardsOf(x), [card]));
  return m.length === 1 ? m[0] : null;
}

/**
 * Siirtopainikkeet nykyiselle valinnalle. Jos valinta ei vastaa mitään siirtoa mutta
 * siirtoja on, palautetaan tyhjä lista (UI näyttää vihjeen).
 */
export function moveButtons(moves: readonly LabeledMove[], selected: readonly string[]): LabeledMove[] {
  return matchingMoves(moves, selected);
}

/** Tunniste, joka erottaa toistuvat kortit: "7H#0", "7H#1". */
export function uniqueIds(cards: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return cards.map((c) => {
    const n = seen.get(c) ?? 0;
    seen.set(c, n + 1);
    return `${c}#${n}`;
  });
}
