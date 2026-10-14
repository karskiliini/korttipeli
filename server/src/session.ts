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
   * Koukku vuoroajalle, pushille ja boteille: kutsutaan jokaisen siirron jälkeen kun peli jatkuu
   * (ENNEN kuin uusi näkymä lähetetään, jotta TurnInfo.deadline on ajan tasalla). `lastMover` =
   * juuri siirtänyt paikka (null pelin alussa/restoren jälkeen).
   */
  onTurnChanged(activeSeats: number[], lastMover: number | null): void;
  /** Pelaajien näkymissä näytettävä määräaika (ISO) nykyiselle vuorolle; null = ei rajaa. */
  currentDeadline(): string | null;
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
  /** Katsojaviive siirtoina (0 = ei viivettä). */
  spectatorDelay?: number;
}

/** Historiamerkintä: tila `seq` siirron jälkeen ja viimeisimmän siirron tapahtumat. */
interface HistEntry {
  seq: number;
  state: BaseState<any>;
  events: GameEvent[];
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
  private delay: number;
  /** Viimeiset delay+1 tilaa (vain jos delay > 0); hist[0] = katsojan näkemä tila. */
  private hist: HistEntry[] = [];

  constructor(init: SessionInit, hist?: HistEntry[]) {
    this.delay = Math.max(0, init.spectatorDelay ?? 0);
    this.module = init.module;
    this.game = init.game;
    this.state = init.state;
    this.seq = init.seq;
    this.store = init.store;
    this.hooks = init.hooks;
    this.pickBot = init.pickBot;
    this.now = init.now;
    this.logger = init.logger;
    this.hist = hist ?? [{ seq: init.seq, state: init.state, events: [] }];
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
    const delay = Math.max(0, init.spectatorDelay ?? 0);
    const hist: HistEntry[] = [{ seq: 0, state, events: [] }];
    const moves = await store.getMoves(game.id);
    moves.forEach((m, i) => {
      if (m.seq !== i) throw new Error(`Pelin ${game.id} siirtologissa aukko kohdassa ${i}`);
      const r = module.apply(state, m.seatIndex, m.payload as BaseMove);
      state = r.state;
      hist.push({ seq: i + 1, state, events: r.events });
      if (hist.length > delay + 1) hist.shift();
    });
    return new GameSession({ ...init, state, seq: moves.length }, hist);
  }

  get finished(): boolean {
    return this.state.phase === 'finished';
  }

  turnInfo(): TurnInfo {
    return { activeSeats: this.module.activePlayers(this.state), deadline: this.hooks.currentDeadline() };
  }

  /** Katsojan (viivästetty) tila; ilman viivettä sama kuin todellinen tila. */
  private spectatorEntry(): HistEntry {
    return this.hist[0];
  }

  viewMessage(tableId: string, viewer: Viewer): ServerMessage {
    if (viewer === 'spectator') {
      const e = this.spectatorEntry();
      return {
        type: 'game.view',
        tableId,
        seq: e.seq,
        view: clientView(this.module, e.state, 'spectator'),
        turn: { activeSeats: this.module.activePlayers(e.state), deadline: null },
      };
    }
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
  botMove(seat: number, onlyAtSeq?: number): Promise<void> {
    return this.queue.run(async () => {
      if (this.finished || !this.module.activePlayers(this.state).includes(seat)) return;
      if (onlyAtSeq !== undefined && onlyAtSeq !== this.seq) return;
      await this.commit(seat, this.pickBot(this.module, this.state, seat), this.seq);
    });
  }

  /** Odottaa, että jonossa olevat siirrot on käsitelty (sammutus, testit). */
  idle(): Promise<void> {
    return this.queue.run(() => undefined);
  }

  /** Lähettää nykyisen näkymän (game.view) paikalle tai katsojille. */
  sendView(tableId: string, target: number | 'spectator'): void {
    this.hooks.send(target, this.viewMessage(tableId, target));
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
    this.hist.push({ seq: this.seq, state: next.state, events: next.events });
    if (this.hist.length > this.delay + 1) this.hist.shift();
    // Vuoroaika/botit ensin, jotta game.view'n TurnInfo.deadline on tuore.
    if (!this.finished) this.hooks.onTurnChanged(this.module.activePlayers(this.state), seat);
    this.deliver(next.events);

    if (this.finished) {
      const result = this.state.result as GameResult;
      try {
        await this.store.finishGame(this.game.id, new Date(this.now()).toISOString(), result);
      } catch (e) {
        this.logger.error('finishGame epäonnistui', e);
      }
      this.flushSpectators();
      for (const t of this.targets()) this.hooks.send(t, { type: 'game.over', tableId: this.game.tableId, result });
      this.hooks.onOver(result);
    }
  }

  /** Pelin päättyessä katsojille toimitetaan viiveellä olevat loput tapahtumat ja lopputila. */
  private flushSpectators(): void {
    if (this.delay === 0) return;
    const tableId = this.game.tableId;
    const pending = this.hist.slice(1); // hist[0] on jo toimitettu
    const events = pending.flatMap((h) => h.events).filter((e) => e.visibleTo === undefined);
    if (events.length > 0) this.hooks.send('spectator', { type: 'game.event', tableId, seq: this.seq, events });
    this.hist = [this.hist[this.hist.length - 1]];
    this.hooks.send('spectator', this.viewMessage(tableId, 'spectator'));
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
      if (target === 'spectator') {
        // Katsoja: viivästetty tila ja sen siirron julkiset tapahtumat. Viiveen aikana alussa (seq <= delay)
        // ei ole mitään uutta näytettävää.
        if (this.delay > 0 && this.seq <= this.delay) continue;
        const e = this.spectatorEntry();
        const pub = e.events.filter((ev) => ev.visibleTo === undefined);
        if (pub.length > 0) this.hooks.send('spectator', { type: 'game.event', tableId, seq: e.seq, events: pub });
        this.hooks.send('spectator', this.viewMessage(tableId, 'spectator'));
        continue;
      }
      // Suodatus visibleTo:n mukaan.
      const visible = events.filter((e) => e.visibleTo === undefined || e.visibleTo.includes(target));
      if (visible.length > 0) {
        this.hooks.send(target, { type: 'game.event', tableId, seq: this.seq, events: visible });
      }
      this.hooks.send(target, this.viewMessage(tableId, target));
    }
  }
}
