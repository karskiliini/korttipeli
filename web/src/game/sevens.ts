// Risti-seiska: pöytäasettelu, käden järjestys ja maaryhmän vetosiirto (puhdas logiikka, SPEC 22.10. / rules/risti-seiska.md).

import type { BaseView, LabeledMove } from '@korttipeli/engine';
import { cardsOf } from './moves.ts';
import { isCard, rankOf, suitOf } from './cards.ts';

export type SevensSuit = 'C' | 'D' | 'H' | 'S';

/** Pöydän sarakkeiden järjestys (♣ ensin, koska ♣7 aloittaa). */
export const SEVENS_SUITS: readonly SevensSuit[] = ['C', 'D', 'H', 'S'];

/** Käden oletusmaajärjestys: värit vuorotellen (mustat ja punaiset eivät sekoitu). */
export const DEFAULT_SUIT_ORDER: readonly SevensSuit[] = ['S', 'H', 'C', 'D'];

export interface SevensRow {
  open: boolean;
  seven: string | null;
  lowCards: string[];
  highCards: string[];
  lowClosed: boolean;
  highClosed: boolean;
}

export interface SevensView extends BaseView {
  rows: Record<SevensSuit, SevensRow>;
  aceValue: 1 | 14 | null;
  aceChoicePending: boolean;
  pendingFor: number | null;
}

/** Ristiseiskan näkymä uusilla kentillä (rows); vanha palvelin/näkymä ilman niitä -> null (varalle: pinot). */
export function sevensViewOf(view: BaseView | null | undefined): SevensView | null {
  if (!view || view.game !== 'ristiseiska') return null;
  const rows = (view as { rows?: unknown }).rows;
  return rows && typeof rows === 'object' && SEVENS_SUITS.every((s) => (rows as Record<string, unknown>)[s] !== undefined) ? (view as SevensView) : null;
}

/** Kortin arvo järjestystä varten: ässä = 1 tai 14 (A=14 -asetus), muuten nimellisarvo. */
export function sevensRank(card: string, aceValue: 1 | 14 | null): number {
  const r = rankOf(card);
  return r === 1 && aceValue === 14 ? 14 : r;
}

/** Käsi maan mukaan (annetussa maajärjestyksessä) ja maan sisällä suuruusjärjestyksessä (pienin vasemmalla). */
export function sortHandBySuit(hand: readonly string[], order: readonly string[], aceValue: 1 | 14 | null): string[] {
  const idx = (c: string): number => {
    const i = order.indexOf(suitOf(c));
    return i < 0 ? order.length : i;
  };
  return [...hand].sort((a, b) => idx(a) - idx(b) || sevensRank(a, aceValue) - sevensRank(b, aceValue));
}

/** Maaryhmät käden järjestyksessä: maa + korttien indeksit. */
export function suitGroups(hand: readonly string[]): { suit: string; indices: number[] }[] {
  const out: { suit: string; indices: number[] }[] = [];
  hand.forEach((c, i) => {
    const s = suitOf(c);
    const last = out[out.length - 1];
    if (last && last.suit === s) last.indices.push(i);
    else out.push({ suit: s, indices: [i] });
  });
  return out;
}

/** Siirtää maan `suit` kohtaan `to` (0 = vasemmalle) maajärjestyksessä; muiden suhteellinen järjestys säilyy. */
export function moveSuit(order: readonly string[], suit: string, to: number): string[] {
  const rest = order.filter((s) => s !== suit);
  const at = Math.min(rest.length, Math.max(0, to));
  return [...rest.slice(0, at), suit, ...rest.slice(at)];
}

/**
 * Vedon kohde: montako muuta ryhmää jää vedettävän ryhmän vasemmalle puolelle, kun sen keskipiste on `center`.
 * `others` = muiden ryhmien keskipisteet (vasemmalta oikealle).
 */
export function dropIndex(others: readonly number[], center: number): number {
  return others.filter((c) => c < center).length;
}

/** Käden maajärjestys: ne käden maat, jotka ovat annetussa järjestyksessä (uudet maat loppuun oletusjärjestyksessä). */
export function normalizeOrder(order: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of [...order, ...DEFAULT_SUIT_ORDER]) if (!seen.has(s)) { seen.add(s); out.push(s); }
  return out;
}

export interface AceChoice {
  low: LabeledMove;
  high: LabeledMove;
}

/** Valitun kortin ässävalinta: täsmälleen kaksi siirtoa, joilla on `ace`-kenttä (low/high). */
export function aceChoiceOf(moves: readonly LabeledMove[], card: string): AceChoice | null {
  const withAce = moves.filter((m) => {
    const c = cardsOf(m);
    return c.length === 1 && c[0] === card && ((m.move as { ace?: unknown }).ace === 'low' || (m.move as { ace?: unknown }).ace === 'high');
  });
  const low = withAce.find((m) => (m.move as { ace?: unknown }).ace === 'low');
  const high = withAce.find((m) => (m.move as { ace?: unknown }).ace === 'high');
  return low && high ? { low, high } : null;
}

/** Onko kortti ässä. */
export const isAce = (card: string): boolean => isCard(card) && rankOf(card) === 1;
