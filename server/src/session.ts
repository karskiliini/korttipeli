// GameSession: yksi käynnissä oleva peli pöytää kohti. tila = init(seed) + siirrot.
// Jokainen siirto tallennetaan event logiin ENNEN kuin se lähetetään kenellekään.

import { randomBytes } from 'node:crypto';
import {
  clientView,
  IllegalMoveError,
  type BaseMove,
  type BaseState,
  type GameEvent,
  type GameModule,
  type GameResult,
  type Viewer,
} from '@korttipeli/engine';
import type { ServerMessage, TurnInfo } from '@korttipeli/protocol';
import type { GameRow, Store } from './store.ts';
import { Serial, ServerError, type Logger } from './errors.ts';
import type { BotPicker } from './bots.ts';

/** Kasvata kun sääntömoottorin käyttäytyminen muuttuu replay-yhteensopimattomasti. */
export const ENGINE_VERSION = '1';

export function newSeed(): string {
  return randomBytes(32).toString('hex');
}

export interface SessionHooks {
  /** Lähetä viesti paikalle tai katsojille. */
  send(target: number | 'spectator', msg: ServerMessage): void;
  /**
   * Koukku vuoroajalle ja pushille (SPEC 2.5) sekä boteille: kutsutaan pelin alussa, restoren
   * jälkeen ja jokaisen siirron jälkeen, kun peli jatkuu. TurnInfo.deadline = null toistaiseksi.
   */
  onTurnChanged(activeSeats: number[]): void;
  /** Kutsutaan kun peli on päättynyt ja Game.result on tallennettu. */
  onOver(result: GameResult): void;
}

export interface SessionInit {
  store: Store;
  module: GameModule;
  config: object;
  game: GameRow;
  state: BaseState<any>;
  seq: number;
  hooks: SessionHooks;
  pickBot: BotPicker;
  now: () => number;
  logger: Logger;
}

export class GameSession {
  readonly module: GameModule;
  readonly game: GameRow;
  state: BaseState<any>;
  seq: number;
  private store: Store;
  private hooks: SessionHooks;
  private pickBot: BotPicker;
  private now: () => number;
  private logger: Logger;
  private queue = new Serial();

  constructor(init: SessionInit) {
    this.module = init.module;
    this.game = init.game;
    this.state = init.state;
    this.seq = init.seq;
    this.store = init.store;
    this.hooks = init.hooks;
    this.pickBot = init.pickBot;
    this.now = init.now;
    this.logger = init.logger;
  }

  static start(init: Omit<SessionInit, 'state' | 'seq'> & { numPlayers: number }): GameSession {
    const state = init.module.init(init.config, init.numPlayers, init.game.seed);
    return new GameSession({ ...init, state, seq: 0 });
  }

  /** Palauttaa pelin tietokannasta: init(seed) + kaikki siirrot järjestyksessä. */
  static async restore(init: Omit<SessionInit, 'state' | 'seq'> & { numPlayers: number }): Promise<GameSession> {
    const { module, store, game } = init;
    if (game.engineVersion !== ENGINE_VERSION) {
      throw new Error(`Pelin ${game.id} engineVersion ${game.engineVersion} != ${ENGINE_VERSION}`);
    }
    let state = module.init(init.config, init.numPlayers, game.seed);
    const moves = await store.getMoves(game.id);
    moves.forEach((m, i) => {
      if (m.seq !== i) throw new Error(`Pelin ${game.id} siirtologissa aukko kohdassa ${i}`);
      state = module.apply(state, m.seatIndex, m.payload as BaseMove).state;
    });
    return new GameSession({ ...init, state, seq: moves.length });
  }

  get finished(): boolean {
    return this.state.phase === 'finished';
  }

  turnInfo(): TurnInfo {
    return { activeSeats: this.module.activePlayers(this.state), deadline: null };
  }

  viewMessage(tableId: string, viewer: Viewer): ServerMessage {
    return {
      type: 'game.view',
      tableId,
      seq: this.seq,
      view: clientView(this.module, this.state, viewer),
      turn: this.turnInfo(),
    };
  }

  /** Asiakkaan siirto. Sarjallistettu: samalla pöydällä vain yksi siirto kerrallaan. */
  applyMove(seat: number, move: BaseMove, seq: number): Promise<void> {
    return this.queue.run(() => this.commit(seat, move, seq));
  }

  /** Botin siirto: valinta tehdään jonon sisällä tuoreesta tilasta. */
  botMove(seat: number): Promise<void> {
    return this.queue.run(async () => {
      if (this.finished || !this.module.activePlayers(this.state).includes(seat)) return;
      await this.commit(seat, this.pickBot(this.module, this.state, seat), this.seq);
    });
  }

  /** Odottaa, että jonossa olevat siirrot on käsitelty (sammutus, testit). */
  idle(): Promise<void> {
    return this.queue.run(() => undefined);
  }

  /** Lähettää nykyisen näkymän (game.view) paikalle tai katsojille. */
  sendView(tableId: string, target: number | 'spectator'): void {
    this.hooks.send(target, this.viewMessage(tableId, target === 'spectator' ? 'spectator' : target));
  }

  private async commit(seat: number, move: BaseMove, seq: number): Promise<void> {
    if (this.finished) throw new ServerError('illegal_move', 'Peli on jo päättynyt');
    if (seq !== this.seq) throw new ServerError('stale_move', `Vanhentunut siirto: seq ${seq}, nyt ${this.seq}`);
    let next: { state: BaseState<any>; events: GameEvent[] };
    try {
      next = this.module.apply(this.state, seat, move); // kutsuu requireLegalia
    } catch (e) {
      if (e instanceof IllegalMoveError) throw new ServerError('illegal_move', e.message);
      throw e;
    }
    // Event log ensin: jos tallennus epäonnistuu, muistissa oleva tila ei muutu.
    await this.store.appendMove({
      gameId: this.game.id,
      seq: this.seq,
      seatIndex: seat,
      payload: move,
      createdAt: new Date(this.now()).toISOString(),
    });
    this.state = next.state;
    this.seq += 1;
    this.deliver(next.events);

    if (this.finished) {
      const result = this.state.result as GameResult;
      try {
        await this.store.finishGame(this.game.id, new Date(this.now()).toISOString(), result);
      } catch (e) {
        this.logger.error('finishGame epäonnistui', e);
      }
      for (const t of this.targets()) this.hooks.send(t, { type: 'game.over', tableId: this.game.tableId, result });
      this.hooks.onOver(result);
    } else {
      this.hooks.onTurnChanged(this.module.activePlayers(this.state));
    }
  }

  private targets(): (number | 'spectator')[] {
    const t: (number | 'spectator')[] = [];
    for (let i = 0; i < this.state.numPlayers; i++) t.push(i);
    t.push('spectator');
    return t;
  }

  private deliver(events: GameEvent[]): void {
    const tableId = this.game.tableId;
    for (const target of this.targets()) {
      // Suodatus visibleTo:n mukaan; katsoja näkee vain julkiset tapahtumat.
      const visible = events.filter((e) =>
        e.visibleTo === undefined ? true : target !== 'spectator' && e.visibleTo.includes(target),
      );
      if (visible.length > 0) {
        this.hooks.send(target, { type: 'game.event', tableId, seq: this.seq, events: visible });
      }
      this.hooks.send(target, this.viewMessage(tableId, target === 'spectator' ? 'spectator' : target));
    }
  }
}
