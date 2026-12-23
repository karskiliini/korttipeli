// Kaikki pelimoduulit yhdessä paikassa. Uusi peli lisätään tähän listaan.

import type { GameModule } from './core/types.ts';
import { paskahousu } from './games/paskahousu.ts';
import { kasino } from './games/kasino.ts';
import { laistokasino } from './games/laistokasino.ts';
import { ramina } from './games/ramina.ts';
import { marjapussi } from './games/marjapussi.ts';
import { ristikontra } from './games/ristikontra.ts';
import { seiskanvaihto } from './games/seiskanvaihto.ts';
import { ristiseiska } from './games/ristiseiska.ts';
import { tractor } from './games/tractor.ts';

export const GAMES: GameModule[] = [paskahousu, kasino, laistokasino, ristiseiska, seiskanvaihto, ristikontra, marjapussi, ramina, tractor];

export function getGame(id: string): GameModule {
  const game = GAMES.find((g) => g.id === id);
  if (!game) throw new Error(`Tuntematon peli: ${id}`);
  return game;
}
