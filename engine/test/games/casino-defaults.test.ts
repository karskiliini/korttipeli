import { describe, it, expect } from 'vitest';
import { kasino } from '../../src/games/kasino.ts';
import { laistokasino } from '../../src/games/laistokasino.ts';

describe('kasino ja laistokasino: oletuspaikkamäärä', () => {
  it('oletus on 2 ja min 2', () => {
    for (const g of [kasino, laistokasino]) {
      expect(g.defaultPlayers).toBe(2);
      expect(g.minPlayers).toBe(2);
      expect(g.maxPlayers).toBe(4);
    }
  });
  it('vain pareittain-esiasetus vaatii 4 pelaajaa', () => {
    for (const g of [kasino, laistokasino]) {
      for (const p of g.presets) {
        const n = p.players ?? g.defaultPlayers ?? 4;
        expect(() => g.init(p.config as never, n, 1)).not.toThrow();
        if (p.id !== 'partnership') expect(n).toBe(2);
      }
    }
    expect(laistokasino.presets.find((p) => p.id === 'partnership')?.players).toBe(4);
  });
});
