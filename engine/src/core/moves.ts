// Siirtojen vertailu ja yleinen "onko laillinen" -tarkistus.

import type { Msg } from './msg.ts';
import { msg } from './msg.ts';
import type { BaseMove, BaseState, BaseView, GameModule, PlayerIndex, RuleCode, Viewer } from './types.ts';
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

/** matchMove asiakkaan syötteelle: epämuotoinen siirto (poikkeus) = ei laillinen. */
function matchUnlisted<C extends object, S extends BaseState<C>, M extends BaseMove>(
  module: Pick<GameModule<C, S, M>, 'matchMove'>,
  state: S,
  player: PlayerIndex,
  move: M,
): M | null {
  if (!module.matchMove || typeof move !== 'object' || move === null) return null;
  try {
    return module.matchMove(state, player, move);
  } catch {
    return null;
  }
}

/**
 * Palauttaa legalMoves-listasta (tai pelin matchMovesta) siirron, joka vastaa annettua (asiakkaalta tullutta)
 * siirtoa, tai heittää IllegalMoveError. Pelimoduulien apply() kutsuu tätä ensimmäiseksi.
 */
export function requireLegal<C extends object, S extends BaseState<C>, M extends BaseMove>(
  module: Pick<GameModule<C, S, M>, 'legalMoves' | 'activePlayers' | 'matchMove'>,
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
  const found = module.legalMoves(state, player).find((m) => canonicalJson(m) === wanted) ?? matchUnlisted(module, state, player, move);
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
  /** Valinnainen, julkinen esitysmetadata asiakkaalle; ei kuulu validoitavaan siirtoon. */
  details?: Record<string, unknown>;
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
    legalMoves: moves.map((move) => {
      const details = module.moveDetails?.(state, viewer as PlayerIndex, move);
      return {
        move,
        label: module.moveLabel(move),
        ...(module.moveMsg ? { labelMsg: module.moveMsg(move) } : {}),
        ...(details ? { details } : {}),
      };
    }),
  };
}

/** Sääntökoodin lokalisoitava viesti (`eng.rule.<code>`). */
export function ruleMsg(rule: RuleCode): Msg {
  return msg(`eng.rule.${rule.code}`, rule.params);
}

/**
 * Selittää, miksi siirto ei ole laillinen: null = siirto on laillinen. Muuten sääntökoodi: yleiset syyt
 * (`generic.finished`, `generic.notYourTurn`, `generic.invalid`), sitten pelin oma `explainIllegal` ja lopuksi
 * `generic.illegal`. Ei muuta tilaa; ei vuoda piilotietoa (ks. GameModule.explainIllegal).
 */
export function explainMove<C extends object, S extends BaseState<C>, M extends BaseMove>(
  module: Pick<GameModule<C, S, M>, 'legalMoves' | 'activePlayers' | 'explainIllegal' | 'matchMove'>,
  state: S,
  player: PlayerIndex,
  move: M,
): RuleCode | null {
  if (state.phase === 'finished') return { code: 'generic.finished' };
  if (!module.activePlayers(state).includes(player)) return { code: 'generic.notYourTurn' };
  let wanted: string;
  try {
    wanted = canonicalJson(move);
  } catch {
    return { code: 'generic.invalid' };
  }
  if (wanted.length > MAX_MOVE_JSON || typeof move !== 'object' || move === null || typeof (move as { type?: unknown }).type !== 'string') {
    return { code: 'generic.invalid' };
  }
  if (module.legalMoves(state, player).some((m) => canonicalJson(m) === wanted)) return null;
  if (matchUnlisted(module, state, player, move)) return null;
  let rule: RuleCode | null = null;
  try {
    rule = module.explainIllegal?.(state, player, move) ?? null;
  } catch {
    rule = null; // epämuotoinen siirto: yleinen syy
  }
  return rule ?? { code: 'generic.illegal' };
}
