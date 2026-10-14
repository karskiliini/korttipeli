import { describe, it, expect } from 'vitest';
import { GAMES, getGame } from '../../src/registry.ts';
import { resolveConfig, summarizeConfig } from '../../src/core/config.ts';
import type { GameModule } from '../../src/core/types.ts';

const mods = GAMES as GameModule<any, any, any, any>[];

describe('registry', () => {
  it('id:t ovat uniikkeja ja getGame löytää ne', () => {
    const ids = mods.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of mods) expect(getGame(g.id)).toBe(g);
    expect(() => getGame('olematon')).toThrow();
  });

  describe.each(mods.map((g) => [g.id, g] as const))('%s', (_id, g) => {
    it('init({}) toimii ja config täydentyy oletuksilla', () => {
      const s = g.init({}, g.minPlayers, 1);
      expect(s.config).toEqual(resolveConfig(g.configSchema, {}));
      expect(Object.keys(s.config).sort()).toEqual(Object.keys(g.configSchema.properties).sort());
    });

    it('jokainen preset kelpaa resolveConfigille ja initille', () => {
      expect(g.presets.length).toBeGreaterThan(0);
      for (const p of g.presets) {
        const cfg = resolveConfig(g.configSchema, p.config);
        const players = Math.max(g.minPlayers, Math.min(g.maxPlayers, 4));
        expect(() => g.init(p.config, players, 1), p.name).not.toThrow();
        expect(() => g.init(cfg, players, 1), p.name).not.toThrow();
      }
    });

    it('configSchema: title, default, enumTitles ja default enumissa', () => {
      for (const [key, prop] of Object.entries(g.configSchema.properties)) {
        expect(prop.title, key).toBeTruthy();
        expect(prop.default, key).not.toBeUndefined();
        if (prop.enum) {
          expect(prop.enum, key).toContain(prop.default);
          if (prop.enumTitles) expect(prop.enumTitles, key).toHaveLength(prop.enum.length);
        }
      }
    });

    it('summarizeConfig palauttaa rivin per property', () => {
      const lines = summarizeConfig(g.configSchema, resolveConfig(g.configSchema, {}));
      const visible = Object.values(g.configSchema.properties).filter((p) => !p.hidden).length;
      expect(lines).toHaveLength(visible);
      for (const l of lines) expect(l.length).toBeGreaterThan(0);
    });

    it('moveLabel palauttaa ei-tyhjän merkkijonon aloitustilan laillisille siirroille', () => {
      const s = g.init({}, g.minPlayers, 1);
      const players = g.activePlayers(s);
      expect(players.length).toBeGreaterThan(0);
      for (const p of players) {
        const moves = g.legalMoves(s, p);
        expect(moves.length).toBeGreaterThan(0);
        for (const m of moves) {
          const label = g.moveLabel(m);
          expect(typeof label).toBe('string');
          expect(label.trim().length).toBeGreaterThan(0);
        }
      }
    });
  });
});
