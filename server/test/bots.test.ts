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
  for (const [name, cfg] of [['ruotsalainen', { faceDownTableCards: true }], ['oletus', {}], ['valepaska', { bluffMode: 'valepaska' }]] as const) {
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

describe('botti: valepaska', () => {
  it('epäilee ja bluffaa pelin aikana ja pelaa loppuun usealla siemenellä ja pelaajamäärällä', () => {
    const game = GAMES.find((g) => g.id === 'paskahousu')!;
    let challenges = 0;
    let lies = 0;
    let truths = 0;
    for (const n of [2, 3, 5]) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const pick = createBotPicker(createBotRandom(seed));
        let state = game.init({ ...defaultConfig(game.configSchema), bluffMode: 'valepaska' }, n, seed);
        let moves = 0;
        while (state.phase === 'playing' && moves < 20000) {
          const seat = state.current;
          const move = pick(game, state, seat);
          const r = game.apply(state, seat, move);
          if (move.type === 'challenge') challenges++;
          for (const e of r.events) if (e.type === 'reveal') (e.lie ? lies++ : truths++);
          state = r.state;
          moves++;
        }
        expect(state.phase, `${n} pelaajaa, siemen ${seed}`).toBe('finished');
      }
    }
    expect(challenges).toBeGreaterThan(0);
    expect(lies).toBeGreaterThan(0);
    expect(truths).toBeGreaterThan(0);
  });
});
