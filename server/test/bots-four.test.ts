import { describe, expect, it } from 'vitest';
import { defaultConfig, GAMES } from './botsupport.ts';
import { createBotPicker, createBotRandom } from '../src/bots.ts';

describe('botti: neljä samaa (burnFour/keepFour)', () => {
  it('kaataa aina, ja kaikki pelit päättyvät oletus-, neloset- ja legacy-asetuksilla', () => {
    const game = GAMES.find((g) => g.id === 'paskahousu')!;
    let burns = 0;
    for (const cfg of [{}, { fourOfKindBurns: true, multiCardMaxRank: 15 }, { strictBurners: false, fourOfKindChoice: false, fourOfKindBurns: false }]) {
      for (const n of [2, 3, 5]) {
        for (const seed of [1, 2, 3, 4]) {
          const pick = createBotPicker(createBotRandom(seed));
          let state = game.init({ ...defaultConfig(game.configSchema), ...cfg }, n, seed);
          let moves = 0;
          while (state.phase === 'playing' && moves < 20000) {
            const move = pick(game, state, state.current)!;
            expect(move.type).not.toBe('keepFour');
            if (move.type === 'burnFour') burns++;
            state = game.apply(state, state.current, move).state;
            moves++;
          }
          expect(state.phase, `${n} pelaajaa, siemen ${seed}`).toBe('finished');
        }
      }
    }
    expect(burns).toBeGreaterThan(0);
  });
});
