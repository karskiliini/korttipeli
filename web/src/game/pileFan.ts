// Lyöntipakan tutkiminen viuhkana (SPEC §10): pakan kortit levitetään siistiksi kaareksi lyöntijärjestyksessä.
// Puhdas asettelulogiikka; tilakone ja piirto ovat PileFan.tsx:ssä. Viuhka ei muuta pelitilaa.

import { PILE_INSPECT_DEFAULTS } from '@korttipeli/protocol';
import type { GameInfo, TableSummary } from '@korttipeli/protocol';
import { isThrowPile } from './throw.ts';

/** Pöydän asetus: table.pileInspect, puuttuessa pelin oletus (GameInfo.pileInspectDefault, PILE_INSPECT_DEFAULTS), muuten pois. */
export function pileInspectEnabled(table: Pick<TableSummary, 'pileInspect' | 'gameType'> | null | undefined, game: Pick<GameInfo, 'pileInspectDefault'> | undefined, gameId: string): boolean {
  if (typeof table?.pileInspect === 'boolean') return table.pileInspect;
  if (typeof game?.pileInspectDefault === 'boolean') return game.pileInspectDefault;
  return PILE_INSPECT_DEFAULTS[table?.gameType ?? gameId] ?? PILE_INSPECT_DEFAULTS[gameId] ?? false;
}

/** Tutkittava pino: lyöntipakka/pelipakka/tikki (heitettävien korttien pino), vähintään kaksi korttia. */
export function isInspectablePile(game: string, pileId: string, cardCount: number): boolean {
  return isThrowPile(game, pileId) && cardCount > 1;
}

/** Pitkän painalluksen kesto kosketuslaitteilla (ms). */
export const LONG_PRESS_MS = 420;
/** Viuhkan avautumis-/sulkeutumisanimaation kesto (ms). */
export const FAN_MS = 260;

export interface FanCard {
  /** Siirtymä pinon keskipisteestä (px). */
  x: number;
  y: number;
  /** Kierto asteina. */
  rot: number;
}

export interface FanLayout {
  cards: FanCard[];
  /** Viuhkan keskipiste ruudulla (fixed-koordinaatit), rajattuna näkymään. */
  cx: number;
  cy: number;
}

/**
 * Viuhkan asettelu: kortit vaakarivinä kevyellä kaarella, vanhin vasemmalla ja uusin oikealla. Leveys rajataan
 * näkymään (askel kutistuu, kun kortteja on paljon) ja keskipiste siirretään tarvittaessa kokonaan näkyviin.
 */
export function fanLayout(n: number, card: { w: number; h: number }, view: { w: number; h: number }, center: { x: number; y: number }): FanLayout {
  const margin = 8;
  const maxSpan = Math.max(0, Math.min(view.w - 2 * margin, 760) - card.w);
  const step = n > 1 ? Math.min(card.w * 0.62, maxSpan / (n - 1)) : 0;
  const span = step * (n - 1);
  const half = (n - 1) / 2;
  const rotMax = Math.min(14, n * 1.6);
  const lift = Math.min(card.h * 0.22, 22);
  const cards = Array.from({ length: n }, (_, i) => {
    const k = half === 0 ? 0 : (i - half) / half;
    return { x: (i - half) * step, y: k * k * lift, rot: k * rotMax };
  });
  const minX = margin + span / 2 + card.w / 2;
  const maxX = view.w - margin - span / 2 - card.w / 2;
  const minY = margin + card.h / 2;
  const maxY = view.h - margin - card.h / 2;
  return {
    cards,
    cx: Math.min(Math.max(center.x, minX), Math.max(minX, maxX)),
    cy: Math.min(Math.max(center.y, minY), Math.max(minY, maxY)),
  };
}
