// Yksinkertainen botti: valitsee satunnaisen lailliset siirrot, mutta välttää vapaaehtoisia
// "nosta/ohita"-siirtoja jos muutakin on (muuten esim. paskahousu venyy loputtomiin).

import type { BaseMove, BaseState, GameModule } from '@korttipeli/engine';

const PASSIVE_TYPES = new Set(['pickUp', 'draw', 'pass']);

/** Pieni deterministinen PRNG (mulberry32); botin oma lähde, ei kosketa pelin rng:ään. */
export function createBotRandom(seed: number = (Math.random() * 2 ** 32) >>> 0): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type BotPicker = (module: GameModule, state: BaseState<any>, seat: number) => BaseMove;

export function createBotPicker(random: () => number = createBotRandom()): BotPicker {
  return (module, state, seat) => {
    const moves: BaseMove[] = module.legalMoves(state, seat);
    if (moves.length === 0) throw new Error('Botilla ei ole laillisia siirtoja');
    const active = moves.filter((m) => !PASSIVE_TYPES.has(m.type));
    const pool = active.length > 0 ? active : moves;
    return pool[Math.floor(random() * pool.length)];
  };
}
