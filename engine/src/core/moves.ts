// Siirtojen vertailu ja yleinen "onko laillinen" -tarkistus.

import type { BaseMove, BaseState, BaseView, GameModule, PlayerIndex, Viewer } from './types.ts';
import { IllegalMoveError } from './types.ts';

/** Vakaa JSON-esitys: avaimet aakkosjärjestyksessä, undefined-kentät pois. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function sameMove(a: BaseMove, b: BaseMove): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

/**
 * Palauttaa legalMoves-listasta siirron, joka vastaa annettua (asiakkaalta tullutta)
 * siirtoa, tai heittää IllegalMoveError. Pelimoduulien apply() kutsuu tätä ensimmäiseksi.
 */
export function requireLegal<C extends object, S extends BaseState<C>, M extends BaseMove>(
  module: Pick<GameModule<C, S, M>, 'legalMoves' | 'activePlayers'>,
  state: S,
  player: PlayerIndex,
  move: M,
): M {
  if (state.phase === 'finished') throw new IllegalMoveError('Peli on jo päättynyt');
  if (!module.activePlayers(state).includes(player)) throw new IllegalMoveError('Ei ole sinun vuorosi');
  const wanted = canonicalJson(move);
  const found = module.legalMoves(state, player).find((m) => canonicalJson(m) === wanted);
  if (!found) throw new IllegalMoveError(`Laiton siirto: ${wanted}`);
  return found;
}

export interface LabeledMove<M extends BaseMove = BaseMove> {
  move: M;
  label: string;
}

export type ClientView<V extends BaseView = BaseView, M extends BaseMove = BaseMove> = V & {
  /** Katsojan lailliset siirrot painiketeksteineen ([] katsojalle ja muille kuin vuorossa oleville). */
  legalMoves: LabeledMove<M>[];
};

/** Asiakkaalle lähetettävä näkymä: pelin view + katsojan lailliset siirrot. */
export function clientView<C extends object, S extends BaseState<C>, M extends BaseMove, V extends BaseView>(
  module: GameModule<C, S, M, V>,
  state: S,
  viewer: Viewer,
): ClientView<V, M> {
  const moves =
    viewer !== 'spectator' && state.phase === 'playing' && module.activePlayers(state).includes(viewer)
      ? module.legalMoves(state, viewer)
      : [];
  return {
    ...module.view(state, viewer),
    legalMoves: moves.map((move) => ({ move, label: module.moveLabel(move) })),
  };
}
