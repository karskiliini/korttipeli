// Pakkosiirrot automaattisesti (SPEC §10, käyttäjä 22.10. klo 14:41).
// Kun ihmispelaajan AINOA laillinen siirto on pakkosiirto (pinon nosto / pakasta nosto), palvelin pelaa sen
// FORCED_MOVE_DELAY_MS (1,5 s) kuluttua edellisen tapahtuman animaation arvioidusta päättymisestä.
// Palvelin ei tiedä asiakkaan todellista animaation kestoa eikä sille ole olemassa mekanismia
// (botin viive on vakio), joten kesto ARVIOIDAAN siirron tapahtumista (estimateAnimationMs).

import type { BaseMove, BaseState, GameEvent, GameModule } from '@korttipeli/engine';
import { turnSeats } from '@korttipeli/engine';

/** Viive animaation arvioidusta päättymisestä pakkosiirtoon. */
export const FORCED_MOVE_DELAY_MS = 1500;
/** Animaatioarvion yläraja (ms), ettei pitkä tapahtumaketju viivytä siirtoa kohtuuttomasti. */
export const MAX_ANIMATION_MS = 6000;

/** Pakkosiirtojen tyypit: nosta pino (paskahousu) ja nosta pakasta (seiskanvaihto). Tavallisia korttisiirtoja ei automatisoida. */
export const FORCED_MOVE_TYPES: ReadonlySet<string> = new Set(['pickUp', 'draw']);

/**
 * Arvioitu animaation kesto per tapahtumatyyppi (ms); mitoitettu web-asiakkaan vakioista
 * (CARD_FLIGHT_MS 520, EVENT_SETTLE 80, TRICK_PAUSE 650, REVEAL_SHOW 900). Tuntematon tyyppi = 600.
 */
const EVENT_MS: Record<string, number> = {
  play: 600,
  swap: 600,
  starter: 1000,
  reveal: 1400,
  burn: 1170,
  deadPile: 700,
  pickUp: 600,
  draw: 600,
  drawn: 0,
  challenge: 600,
  accept: 300,
  pass: 300,
  reverse: 400,
  reshuffle: 800,
  ready: 0,
  out: 400,
  finish: 0,
  lappu: 300,
  lappuPenalty: 600,
};
const DEFAULT_EVENT_MS = 600;
/** Lisäaika per kortti yli ensimmäisen samassa tapahtumassa (lentojen porrastus). */
const PER_EXTRA_CARD_MS = 60;

export function estimateAnimationMs(events: readonly GameEvent[]): number {
  let total = 0;
  for (const e of events) {
    total += EVENT_MS[e.type] ?? DEFAULT_EVENT_MS;
    const cards = (e as { cards?: unknown }).cards;
    if (Array.isArray(cards) && cards.length > 1 && (EVENT_MS[e.type] ?? DEFAULT_EVENT_MS) > 0) total += (cards.length - 1) * PER_EXTRA_CARD_MS;
  }
  return Math.min(total, MAX_ANIMATION_MS);
}

/** Pakkosiirto, jos tilassa on täsmälleen yksi aktiivinen paikka, jolla on täsmälleen yksi laillinen siirto ja se on pakkotyyppiä. */
export function forcedMoveOf(module: GameModule, state: BaseState<any>): { seat: number; move: BaseMove } | null {
  if (state.phase === 'finished') return null;
  const active = module.activePlayers(state);
  const turn = turnSeats(module, state);
  if (active.length !== 1 || turn.length !== 1 || active[0] !== turn[0]) return null;
  const seat = turn[0];
  const moves = module.legalMoves(state, seat);
  if (moves.length !== 1 || !FORCED_MOVE_TYPES.has(moves[0].type)) return null;
  return { seat, move: moves[0] };
}
