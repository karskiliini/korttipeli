// Siirtojen vertailu ja yleinen "onko laillinen" -tarkistus.

import type { Msg } from './msg.ts';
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

const MAX_MOVE_JSON = 4000;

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
  // Siirto tulee asiakkaalta: rajataan koko ennen vertailua eikä kaiuteta sitä kokonaan virheeseen.
  let wanted: string;
  try {
    wanted = canonicalJson(move);
  } catch {
    throw new IllegalMoveError('Virheellinen siirto');
  }
  if (typeof wanted !== 'string' || wanted.length > MAX_MOVE_JSON) throw new IllegalMoveError('Virheellinen siirto');
  const found = module.legalMoves(state, player).find((m) => canonicalJson(m) === wanted);
  if (!found) throw new IllegalMoveError(`Laiton siirto: ${wanted.slice(0, 200)}`);
  return found;
}

/** Paikat, joiden vuoroa peli odottaa: moduulin `turnPlayers` tai muuten `activePlayers`. */
export function turnSeats<C extends object, S extends BaseState<C>>(module: Pick<GameModule<C, S>, 'activePlayers' | 'turnPlayers'>, state: S): PlayerIndex[] {
  return module.turnPlayers ? module.turnPlayers(state) : module.activePlayers(state);
}

export interface LabeledMove<M extends BaseMove = BaseMove> {
  move: M;
  label: string;
  /** label rakenteisena viestinä (asiakas kääntää; label säilyy suomenkielisenä). */
  labelMsg?: Msg;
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
    legalMoves: moves.map((move) => ({
      move,
      label: module.moveLabel(move),
      ...(module.moveMsg ? { labelMsg: module.moveMsg(move) } : {}),
    })),
  };
}
