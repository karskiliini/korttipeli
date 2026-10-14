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

describe('botti: paskahousun livelock-regressio', () => {
  // Ennen kakkosketjun korjausta ~1/4 siemenistä (3 pelaajaa, ruotsalainen) ei päättynyt 400 000 siirrossakaan.
  for (const [name, cfg] of [['ruotsalainen', { faceDownTableCards: true }], ['oletus', {}]] as const) {
    it(`paskahousu (${name}) päättyy kohtuullisessa siirtomäärässä kiinteillä siemenillä`, () => {
      const game = GAMES.find((g) => g.id === 'paskahousu')!;
      for (const seed of [4, 70, 82, 10, 47]) {
        const pick = createBotPicker(createBotRandom(seed));
        let state = game.init({ ...defaultConfig(game.configSchema), ...cfg }, 3, seed);
        let moves = 0;
        while (state.phase === 'playing' && moves < 5000) {
          state = game.apply(state, state.current, pick(game, state, state.current)).state;
          moves++;
        }
        expect(state.phase, `siemen ${seed}`).toBe('finished');
      }
    });
  }
});
