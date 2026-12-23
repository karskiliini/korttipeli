// Pakkosiirrot automaattisesti (SPEC §10, käyttäjä 22.10. klo 14:41).
// Kun ihmispelaajan AINOA laillinen siirto on pakkosiirto (pinon nosto / pakasta nosto), palvelin pelaa sen
// FORCED_MOVE_DELAY_MS (1,5 s) kuluttua edellisen tapahtuman animaation arvioidusta päättymisestä.
// Animaation kesto ARVIOIDAAN siirron tapahtumista (estimateStepMs, @korttipeli/protocol) ja kertyy pöydän
// animBusyUntil-arvoon (tables.ts).

import type { BaseMove, BaseState, GameModule } from '@korttipeli/engine';
import { turnSeats } from '@korttipeli/engine';

/** Viive animaation arvioidusta päättymisestä pakkosiirtoon. */
export const FORCED_MOVE_DELAY_MS = 1500;
/** Tractorin jakojen välissä tulosta saa lukea pidempään ennen kuin seuraava jako alkaa itsestään. */
export const NEXT_HAND_DELAY_MS = 8000;
/**
 * Pakkosiirtojen tyypit: nosta pino (paskahousu), nosta pakasta (seiskanvaihto) ja seuraava jako (tractor). Tavallisia
 * korttisiirtoja ei automatisoida. Tractorin ainoaa `pass`-siirtoa ei myöskään: laskuri kertoisi muille, ettei pelaajalla
 * ole ilmoitettavaa.
 */
export const FORCED_MOVE_TYPES: ReadonlySet<string> = new Set(['pickUp', 'draw', 'nextHand']);

/** Viive animaation arvioidusta päättymisestä tämän tyyppiseen pakkosiirtoon. */
export function forcedDelayMs(type: string): number {
  return type === 'nextHand' ? NEXT_HAND_DELAY_MS : FORCED_MOVE_DELAY_MS;
}

/** Botin oletusmiettimistauko (ms): deterministinen 600–1400 ms hashista (animaatiojono.md 4.1). */
export function defaultThinkMs(k: { tableId: string; seq: number; seat: number }): number {
  let h = 0x811c9dc5;
  for (const ch of `${k.tableId}:${k.seq}:${k.seat}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 600 + (h % 801);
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
