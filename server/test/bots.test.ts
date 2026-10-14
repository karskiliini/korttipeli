import { describe, expect, it } from 'vitest';
import { defaultConfig, GAMES, newSeedForTest } from './botsupport.ts';
import { createBotPicker, createBotRandom } from '../src/bots.ts';

describe('botti', () => {
  for (const game of GAMES) {
    it(`pelaa ${game.id}n loppuun laillisilla siirroilla`, () => {
      const pick = createBotPicker(createBotRandom(42));
      const n = Math.min(Math.max(game.minPlayers, 3), game.maxPlayers);
      let state = game.init(defaultConfig(game.configSchema), n, newSeedForTest());
      let moves = 0;
      while (state.phase === 'playing' && moves < 20000) {
        const seat = game.activePlayers(state)[0];
        state = game.apply(state, seat, pick(game, state, seat)).state;
        moves++;
      }
      expect(state.phase).toBe('finished');
    });
  }
});
