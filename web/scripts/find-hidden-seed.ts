// Etsii deterministisen kehityssiemenen, jolla kahden pelaajan Ruotsalaisessa
// paikka 1 pääsee nopeasti pelaamaan ensimmäisen piilokorttinsa.
// Ajo: node web/scripts/find-hidden-seed.ts

import type { BaseMove } from '@korttipeli/engine';
import { paskahousu } from '../../engine/src/games/paskahousu.ts';

function seedOf(n: number): string {
  return n.toString(16).padStart(8, '0') + '0'.repeat(56);
}

function pick(moves: readonly BaseMove[]): BaseMove {
  const ready = moves.find((move) => move.type === 'ready');
  if (ready) return ready;
  const burn = moves.find((move) => move.type === 'burnFour');
  if (burn) return burn;
  const active = moves.filter((move) => !['pickUp', 'draw', 'pass', 'tryDeck'].includes(move.type));
  return active[0] ?? moves[0];
}

for (let n = 0; n < 10_000; n++) {
  const seed = seedOf(n);
  let state = paskahousu.init({ faceDownTableCards: true }, 2, seed);
  for (let seq = 0; seq < 500 && state.phase !== 'finished'; seq++) {
    const player = state.current;
    const moves = paskahousu.legalMoves(state, player);
    if (player === 0 && moves.some((move) => move.type === 'playHidden')) {
      process.stdout.write(`${JSON.stringify({ seed, seq, move: moves.find((move) => move.type === 'playHidden') })}\n`);
      process.exit(0);
    }
    state = paskahousu.apply(state, player, pick(moves)).state;
  }
}

throw new Error('Piilokorttisiementä ei löytynyt');
