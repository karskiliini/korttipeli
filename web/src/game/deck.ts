// Ottopakan esitys: paksuus kerroksina, ei tarkkaa korttimäärää (ei numeroa eikä ruudunlukijatekstissä).

/** Pilen id:t, jotka ovat nostopakkoja. */
export const DECK_PILE_IDS: readonly string[] = ['deck', 'stock'];

export function isDeckPile(id: string): boolean {
  return DECK_PILE_IDS.includes(id);
}

/** Kerrosten määrä: 1, 2, 3, 4–5, 6–10, 11+ -> 1…6 (0 = tyhjä). */
export function deckLayers(count: number): number {
  if (count <= 0) return 0;
  if (count <= 3) return count;
  if (count <= 5) return 4;
  if (count <= 10) return 5;
  return 6;
}
