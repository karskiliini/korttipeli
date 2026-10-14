import { describe, it, expect } from 'vitest';
import { kasino } from '../../src/games/kasino.ts';
import { laistokasino } from '../../src/games/laistokasino.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { seedRng, randomInt } from '../../src/core/rng.ts';

// Käyttäjän bugiraportti 2026-10-14: ottaminen ei ole koskaan pakollista – jokaisella käsikortilla on aina trail-siirto
// (paitsi laiston valinnainen mustCapture=true).
function check(mod: typeof kasino | typeof laistokasino, numPlayers: number, seeds: number): void {
  let trailsWithCapture = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const config = resolveConfig(mod.configSchema as never, {} as never) as never;
    let state = mod.init(config, numPlayers, seed) as never as { phase: string; hands: string[][]; current: number };
    let rng = seedRng(seed * 7919);
    const pick = (n: number): number => {
      const r = randomInt(rng, n);
      rng = r.state;
      return r.value;
    };
    let guard = 0;
    while (state.phase !== 'finished' && guard++ < 5000) {
      const player = state.current;
      const legal = mod.legalMoves(state as never, player) as { type: string; cards: string[] }[];
      for (const card of state.hands[player]) {
        const trail = legal.find((m) => m.type === 'trail' && m.cards[0] === card);
        expect(trail, `seed ${seed}: ${card} puuttuu trail`).toBeDefined();
        if (legal.some((m) => m.type === 'capture' && m.cards[0] === card)) trailsWithCapture++;
        // trail on myös applyttavissa
        expect(() => mod.apply(state as never, player, trail as never)).not.toThrow();
      }
      state = mod.apply(state as never, player, legal[pick(legal.length)] as never).state as never;
    }
  }
  expect(trailsWithCapture).toBeGreaterThan(0);
}

describe('kasino/laistokasino: trail aina laillinen (oletusconfig)', () => {
  for (const n of [2, 3, 4]) {
    it(`kasino ${n} pelaajaa`, () => check(kasino, n, 40));
    it(`laistokasino ${n} pelaajaa`, () => check(laistokasino, n, 40));
  }
});
