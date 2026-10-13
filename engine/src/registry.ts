// Kaikki pelimoduulit yhdessä paikassa. Uusi peli lisätään tähän listaan.

import type { GameModule } from './core/types.ts';

export const GAMES: GameModule[] = [];

export function getGame(id: string): GameModule {
  const game = GAMES.find((g) => g.id === id);
  if (!game) throw new Error(`Tuntematon peli: ${id}`);
  return game;
}
