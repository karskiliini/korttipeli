// Yleinen testivaljastus pelimoduuleille: satunnaispelit, joissa tarkistetaan
// moottorin invariantit joka siirrolla. Ei riipu testikehyksestä (heittää Error).

import type { Card } from './cards.ts';
import { sameMultiset } from './cards.ts';
import { canonicalJson, turnSeats } from './moves.ts';
import type { Msg } from './msg.ts';
import { renderMsg } from './msg.ts';
import { randomInt, seedRng } from './rng.ts';
import type { BaseMove, BaseState, BaseView, GameEvent, GameModule, PlayerIndex } from './types.ts';

export interface PlayoutOptions {
  /** Katkaisuraja; ylitys = virhe (peli ei pääty). */
  maxMoves?: number;
  /** Siirron valinta; oletus tasajakauma laillisista siirroista. */
  choose?: (moves: BaseMove[], pick: (n: number) => number) => BaseMove;
  /** Ensimmäisen jaon jakaja (init:n 4. parametri); oletus = pelin oletusjakaja. */
  dealer?: PlayerIndex;
}

export interface PlayoutResult<S> {
  state: S;
  moves: { player: PlayerIndex; move: BaseMove }[];
  events: GameEvent[];
}

function fail(message: string): never {
  throw new Error(`Invarianttirikko: ${message}`);
}

function viewCards(view: BaseView): { own: Card[]; visible: Card[] } {
  const own: Card[] = [];
  const visible: Card[] = [];
  view.players.forEach((p, i) => {
    if (!p.hand) return;
    if (i === view.viewer) own.push(...p.hand);
    else visible.push(...p.hand);
  });
  for (const pile of view.piles) visible.push(...pile.cards);
  return { own, visible };
}

/** Kaikki Msg-avaimet, jotka näkymissä/tapahtumissa on nähty testien aikana (katalogitestejä varten). */
export const seenMsgKeys = new Set<string>();

/** Msg: fi-renderöinti == vanha suomenkielinen teksti; en-malli olemassa eikä jätä paikkamerkkejä. */
function checkMsg(what: string, text: string, m: Msg | undefined): void {
  if (!m) fail(`${what}: Msg puuttuu (teksti "${text}")`);
  const fi = renderMsg(m, 'fi');
  if (fi !== text) fail(`${what}: fi-renderöinti "${fi}" != teksti "${text}"`);
  seenMsgKeys.add(m.key);
  const en = renderMsg(m, 'en');
  if (en === fi && /[äö]/i.test(fi)) fail(`${what}: englanninkielinen malli puuttuu ("${m.key}")`);
  if (/[{}]|eng\./.test(en)) fail(`${what}: englanninkielisessä tekstissä on käyttämätön paikkamerkki tai avain: "${en}"`);
  if (/[äö]/i.test(en)) fail(`${what}: englanninkielisessä tekstissä on suomea: "${en}"`);
}

/** Tarkistaa tilan invariantit; heittää virheen ensimmäisestä rikkeestä. */
export function checkInvariants<C extends object, S extends BaseState<C>>(module: GameModule<C, S>, state: S): void {
  const deck = module.fullDeck(state.config, state.numPlayers);
  const cards = module.allCards(state);
  if (!sameMultiset(deck, cards)) {
    fail(`korttien säilyvyys: pakassa ${deck.length}, tilassa ${cards.length} korttia (tai eri kortit)`);
  }
  // Tilan pitää selvitä JSON-kierroksesta muuttumatta (event sourcing / tallennus).
  if (canonicalJson(JSON.parse(JSON.stringify(state))) !== canonicalJson(state)) {
    fail('tila ei ole JSON-serialisoitava');
  }
  const active = module.activePlayers(state);
  if (state.phase === 'finished') {
    if (active.length !== 0) fail('päättyneessä pelissä on aktiivisia pelaajia');
    if (!state.result) fail('päättyneellä pelillä ei ole tulosta');
  } else {
    if (state.result) fail('keskeneräisellä pelillä on tulos');
    if (active.length === 0) fail('kukaan ei ole vuorossa');
    for (const p of turnSeats(module, state)) {
      if (!active.includes(p)) fail(`vuoropaikka ${p} ei ole aktiivinen`);
    }
    for (const p of active) {
      const moves = module.legalMoves(state, p);
      if (moves.length === 0) fail(`vuorossa olevalla paikalla ${p} ei ole laillisia siirtoja`);
      if (!module.moveMsg) fail('moveMsg puuttuu');
      for (const m of moves.slice(0, 40)) checkMsg(`siirto ${canonicalJson(m)}`, module.moveLabel(m), module.moveMsg(m));
      const keys = new Set(moves.map(canonicalJson));
      if (keys.size !== moves.length) fail(`paikan ${p} laillisissa siirroissa on kaksoiskappaleita`);
    }
  }
  for (let p = 0; p < state.numPlayers; p++) {
    if (!active.includes(p) && module.legalMoves(state, p).length !== 0) {
      fail(`paikalla ${p} on siirtoja vaikka se ei ole vuorossa`);
    }
  }
  // Näkymät: muoto kunnossa eikä näkymässä ole enempää kortteja kuin pakassa.
  for (const viewer of [...Array(state.numPlayers).keys(), 'spectator' as const]) {
    const view = module.view(state, viewer) as BaseView;
    if (view.viewer !== viewer) fail('view.viewer on väärin');
    if (view.players.length !== state.numPlayers) fail('view.players on väärän pituinen');
    if (canonicalJson(view.activePlayers) !== canonicalJson(active)) fail('view.activePlayers poikkeaa');
    const { own, visible } = viewCards(view);
    const all = [...own, ...visible];
    const remaining = [...deck];
    for (const c of all) {
      const i = remaining.indexOf(c);
      if (i < 0) fail(`näkymässä on kortti ${c} useammin kuin pakassa`);
      remaining.splice(i, 1);
    }
    if (viewer === 'spectator' && own.length !== 0) fail('katsojalla on omia kortteja');
    for (const pile of view.piles) {
      if (pile.cards.length > pile.count) fail(`pinossa ${pile.id} näkyy enemmän kortteja kuin count`);
      checkMsg(`pino ${pile.id} label`, pile.label, pile.labelMsg);
    }
    if (view.status !== undefined) checkMsg('status', view.status, view.statusMsg);
    else if (view.statusMsg) fail('statusMsg ilman statusta');
    view.players.forEach((pv, i) => {
      for (const [k, v] of Object.entries(pv.info ?? {})) {
        checkMsg(`pelaaja ${i} info "${k}"`, k, pv.infoMsg?.[k]);
        const vm = pv.infoValueMsg?.[k];
        if (vm) checkMsg(`pelaaja ${i} info "${k}" arvo`, String(v), vm);
        else if (typeof v === 'string' && !/^[0-9+]*$/.test(v)) fail(`pelaaja ${i} info "${k}": merkkijonoarvo "${v}" ilman infoValueMsg:tä`);
      }
    });
    if (view.result) checkMsg('result.summary', view.result.summary, view.result.summaryMsg);
  }
}

/**
 * Pelaa yhden satunnaispelin loppuun ja tarkistaa invariantit joka siirron jälkeen.
 * Siirtojen arvonta käyttää omaa RNG:tä (siemen `seed`), ei pelin tilan RNG:tä.
 */
export function playRandomGame<C extends object, S extends BaseState<C>>(
  module: GameModule<C, S>,
  config: C,
  numPlayers: number,
  seed: number,
  options: PlayoutOptions = {},
): PlayoutResult<S> {
  const maxMoves = options.maxMoves ?? 20000;
  let rng = seedRng(seed ^ 0x9e3779b9);
  const pick = (n: number): number => {
    const r = randomInt(rng, n);
    rng = r.state;
    return r.value;
  };
  let state = module.init(config, numPlayers, seed, options.dealer);
  checkInvariants(module, state);
  const moves: PlayoutResult<S>['moves'] = [];
  const events: GameEvent[] = [];
  while (state.phase !== 'finished') {
    if (moves.length >= maxMoves) fail(`peli ei päättynyt ${maxMoves} siirrossa`);
    const active = module.activePlayers(state);
    // Vuoron ulkopuoliset (esim. valepaskan epäilijät) toimivat harvoin: epäily on valinnaista.
    const turn = turnSeats(module, state);
    const offTurn = active.filter((p) => !turn.includes(p));
    const player = offTurn.length > 0 && pick(20) === 0 ? offTurn[pick(offTurn.length)] : turn[pick(turn.length)];
    const legal = module.legalMoves(state, player);
    const move = options.choose ? options.choose(legal, pick) : legal[pick(legal.length)];
    const before = canonicalJson(state);
    const result = module.apply(state, player, move);
    if (canonicalJson(state) !== before) fail('apply muutti syötetilaa');
    state = result.state;
    moves.push({ player, move });
    events.push(...result.events);
    for (const ev of result.events) {
      if (ev.reasonMsg) checkMsg('tapahtuma reason', String(ev.reason), ev.reasonMsg as Msg);
      if (ev.summaryMsg) checkMsg('tapahtuma summary', String(ev.summary), ev.summaryMsg as Msg);
    }
    checkInvariants(module, state);
  }
  return { state, moves, events };
}

/** Toistaa siirtolokin alusta; käytetään determinismin (replay) testaamiseen. */
export function replay<C extends object, S extends BaseState<C>>(
  module: GameModule<C, S>,
  config: C,
  numPlayers: number,
  seed: number,
  moves: { player: PlayerIndex; move: BaseMove }[],
): S {
  let state = module.init(config, numPlayers, seed);
  for (const { player, move } of moves) state = module.apply(state, player, move).state;
  return state;
}

/**
 * Vakiopropertytestit: `games` satunnaispeliä per pelaajamäärä; jokainen päättyy,
 * invariantit pitävät ja sama siemen + siirrot tuottaa saman lopputilan.
 */
export function runStandardPlayouts<C extends object, S extends BaseState<C>>(
  module: GameModule<C, S>,
  config: C,
  playerCounts: number[],
  games = 25,
  options: PlayoutOptions = {},
): void {
  for (const n of playerCounts) {
    for (let seed = 1; seed <= games; seed++) {
      let result: PlayoutResult<S>;
      try {
        result = playRandomGame(module, config, n, seed, options);
      } catch (e) {
        throw new Error(`${module.id}, ${n} pelaajaa, siemen ${seed}: ${(e as Error).message}`, { cause: e });
      }
      const again = replay(module, config, n, seed, result.moves);
      if (canonicalJson(again) !== canonicalJson(result.state)) {
        fail(`${module.id}, ${n} pelaajaa, siemen ${seed}: replay tuotti eri lopputilan`);
      }
    }
  }
}
