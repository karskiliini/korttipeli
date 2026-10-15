// Ensimmäisen jaon jakaja (init:n valinnainen 4. parametri): oletus ei muutu (vanhat replayt), annettu jakaja siirtää aloittajaa.
import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/registry.ts';
import { playRandomGame } from '../../src/core/testing.ts';
import type { GameModule } from '../../src/core/types.ts';
import { findStarter } from '../../src/games/paskahousu.ts';

const SEED = 7;
const seatsFor = (g: GameModule): number => Math.min(Math.max(g.minPlayers, 3), g.maxPlayers);

describe('jakaja init-parametrina', () => {
  for (const g of GAMES) {
    it(`${g.id}: oletusjakaja antaa saman tilan kuin ilman jakajaa; jokainen jakaja antaa pelattavan alun`, () => {
      const n = seatsFor(g);
      const def = g.initialDealer?.(n) ?? n - 1;
      expect(g.init({}, n, SEED, def)).toEqual(g.init({}, n, SEED));
      for (let d = 0; d < n; d++) {
        const s = g.init({}, n, SEED, d);
        const active = g.activePlayers(s);
        expect(active.length).toBeGreaterThan(0);
        expect(g.legalMoves(s, active[0]).length).toBeGreaterThan(0);
      }
    });

    it(`${g.id}: jakajalla alkanut peli päättyy ja on deterministinen`, () => {
      const n = seatsFor(g);
      const a = playRandomGame(g, {}, n, SEED, { dealer: 1 });
      const b = playRandomGame(g, {}, n, SEED, { dealer: 1 });
      expect(a.state).toEqual(b.state);
      expect(a.state.phase).toBe('finished');
    });
  }

  it('seiskanvaihto, kasino, laistokasino ja ramina: aloittaja on jakajan vasemmalla', () => {
    for (const id of ['seiskanvaihto', 'kasino', 'laistokasino', 'ramina']) {
      const g = GAMES.find((x) => x.id === id)!;
      const n = seatsFor(g);
      for (let d = 0; d < n; d++) expect(g.activePlayers(g.init({}, n, SEED, d)), `${id} jakaja ${d}`).toEqual([(d + 1) % n]);
    }
  });

  it('ristikontra: aloittaja on jakajan vasemmalla', () => {
    const rk = GAMES.find((x) => x.id === 'ristikontra')!;
    for (let d = 0; d < 4; d++) expect(rk.activePlayers(rk.init({}, 4, SEED, d))).toEqual([(d + 1) % 4]);
  });

  it('paskahousu: tasatilanteessa aloittaja on ensimmäinen jakajasta myötäpäivään', () => {
    // Kummallakin on punainen kakkonen: voittaa jakajan jälkeinen paikka.
    const hands = [['2H', '5C'], ['2D', '7C']];
    expect(findStarter(hands, 1).player).toBe(0);
    expect(findStarter(hands, 0).player).toBe(1);
    expect(findStarter(hands).player).toBe(0); // oletus: viimeinen paikka jakajana (vanha käytös)
  });
});
