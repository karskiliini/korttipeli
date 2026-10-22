import { describe, expect, it } from 'vitest';
import { defaultConfig, GAMES } from './botsupport.ts';
import { createBotPicker, createBotRandom } from '../src/bots.ts';

const game = GAMES.find((g) => g.id === 'ristiseiska')!;

describe('botti: ristiseiska (antopeli, ottopeli, ässän valinta)', () => {
  it('botit pelaavat loppuun kaikilla asetusyhdistelmillä ja käyttävät give/ace-siirtoja', () => {
    let gives = 0;
    let aceChoices = 0;
    let closes = 0;
    for (const aceEnd of ['low', 'high', 'chooseFirst']) {
      for (const cannotPlay of ['prevGives', 'takeFromPrev', 'pass', 'pledge25']) {
        for (const n of [2, 4, 7]) {
          for (const seed of [1, 2, 3]) {
            const pick = createBotPicker(createBotRandom(seed));
            let state = game.init({ ...defaultConfig(game.configSchema), aceEnd, cannotPlay }, n, seed);
            let moves = 0;
            while (state.phase === 'playing' && moves < 20000) {
              const seat = game.activePlayers(state)[0];
              const move = pick(game, state, seat)!;
              expect(game.legalMoves(state, seat).some((m) => JSON.stringify(m) === JSON.stringify(move))).toBe(true);
              if (move.type === 'give') gives++;
              if ((move as { ace?: string }).ace) aceChoices++;
              const r = game.apply(state, seat, move);
              closes += r.events.filter((e) => e.type === 'close').length;
              state = r.state;
              moves++;
            }
            expect(state.phase, `${aceEnd}/${cannotPlay}/${n}p/siemen ${seed}`).toBe('finished');
          }
        }
      }
    }
    expect(gives).toBeGreaterThan(0);
    expect(aceChoices).toBeGreaterThan(0);
    expect(closes).toBeGreaterThan(0);
  });

  it('antopelissä botti antaa kortin, joka on kauimpana pelattavasta', () => {
    const pick = createBotPicker(createBotRandom(1));
    const base = game.init(defaultConfig(game.configSchema), 3, 5);
    const state = {
      ...base,
      hands: [['3D', '9D', 'KH'], ['2C'], ['4C']],
      rows: { ...base.rows, D: { cards: ['7D', '6D', '8D'], lo: 6, hi: 8 }, H: { cards: ['7H'], lo: 7, hi: 7 } },
      pendingFor: 1,
      started: true,
    };
    const move = pick(game, state, 0)!;
    expect(move).toEqual({ type: 'give', cards: ['KH'] });
  });
});
