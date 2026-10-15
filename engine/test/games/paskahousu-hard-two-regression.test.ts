import { describe, expect, it } from 'vitest';
import { standardDeck } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { checkInvariants } from '../../src/core/testing.ts';
import { configSchema, paskahousu } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuState } from '../../src/games/paskahousu.ts';

describe('paskahousu: musta kakkonen mustan kakkosen päälle', () => {
  it('sallii viimeisen mustan kakkosen lyömisen ja vie pelaajan ulos', () => {
    const config = resolveConfig<PaskahousuConfig>(configSchema, {});
    const base = paskahousu.init(config, 3, 1);
    const used = ['2C', '2S', '3C', '4C'];
    const state: PaskahousuState = {
      ...base,
      hands: [['2C'], ['3C'], ['4C']],
      deck: [],
      pile: ['2S'],
      removed: standardDeck().filter((card) => !used.includes(card)),
      current: 0,
      out: [false, false, false],
      finishOrder: [],
      tableUp: [[], [], []],
      hidden: [[], [], []],
      starter: null,
      starterAnnounced: true,
    };

    checkInvariants(paskahousu, state);
    expect(paskahousu.legalMoves(state, 0)).toContainEqual({ type: 'play', cards: ['2C'] });

    const result = paskahousu.apply(state, 0, { type: 'play', cards: ['2C'] });
    expect(result.state.out[0]).toBe(true);
    expect(result.state.finishOrder).toEqual([0]);
    checkInvariants(paskahousu, result.state);
  });
});
