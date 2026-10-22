// GameSession: yksi käynnissä oleva peli pöytää kohti. tila = init(seed) + siirrot.
// Jokainen siirto tallennetaan event logiin ENNEN kuin se lähetetään kenellekään.

import { randomBytes } from 'node:crypto';
import {
  clientView,
  explainMove,
  ruleMsg,
  turnSeats,
  IllegalMoveError,
  type BaseMove,
  type BaseState,
  type GameEvent,
  type GameModule,
  type GameResult,
  type Viewer,
} from '@korttipeli/engine';
import { srv, type Msg, type ServerMessage, type TurnInfo } from '@korttipeli/protocol';
import type { GameRow, Store } from './store.ts';
import { Serial, ServerError, type Logger } from './errors.ts';
import type { BotPicker } from './bots.ts';
import { forcedMoveOf } from './forcedmove.ts';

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
  onTurnChanged(turnSeats: number[], lastMover: number | null, events?: GameEvent[]): void;
  /** Pelaajien näkymissä näytettävä määräaika (ISO) nykyiselle vuorolle; null = ei rajaa. */
  currentDeadline(): string | null;
  /** Pakkosiirron automaattinen suoritusaika (ISO) nykytilassa; null = ei ajastinta. */
  currentAutoMoveAt?(): string | null;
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

/** Moottorin IllegalMoveError-teksti -> rakenteinen viesti (tuntematon teksti sellaisenaan suomeksi). */
function illegalMoveMsg(text: string): Msg | string {
  if (text === 'Peli on jo päättynyt') return srv('game.finished');
  if (text === 'Ei ole sinun vuorosi') return srv('move.notYourTurn');
  if (text === 'Virheellinen siirto') return srv('move.invalid');
  if (text.startsWith('Laiton siirto: ')) return srv('move.illegal', { move: text.slice('Laiton siirto: '.length) });
  return text;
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
    const state = init.module.init(init.config, init.numPlayers, init.game.seed, init.game.dealer);
    return new GameSession({ ...init, state, seq: 0 });
  }

  /** Palauttaa pelin tietokannasta: init(seed) + kaikki siirrot järjestyksessä. */
  static async restore(init: Omit<SessionInit, 'state' | 'seq'> & { numPlayers: number }): Promise<GameSession> {
    const { module, store, game } = init;
    if (game.engineVersion !== ENGINE_VERSION) {
      throw new Error(`Pelin ${game.id} engineVersion ${game.engineVersion} != ${ENGINE_VERSION}`);
    }
    let state = module.init(init.config, init.numPlayers, game.seed, game.dealer);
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

  turnInfo(viewer?: number): TurnInfo {
    const activeSeats = this.activeSeats();
    return { activeSeats, turnSeats: this.turnSeats(), deadline: this.hooks.currentDeadline(), ...this.autoMoveAtField(viewer, activeSeats) };
  }

  /** autoMoveAt vain pakkosiirron tekijälle: vastustajille se paljastaisi, ettei kädessä ole lyötävää. */
  private autoMoveAtField(viewer: number | undefined, activeSeats: number[]): { autoMoveAt?: string } {
    if (viewer === undefined || !activeSeats.includes(viewer)) return {};
    const at = this.hooks.currentAutoMoveAt?.() ?? null;
    return at ? { autoMoveAt: at } : {};
  }

  /** Paikat, jotka voivat tehdä siirron nyt (siirtojen valtuutus; valepaskassa myös epäilijät). */
  activeSeats(): number[] {
    return this.module.activePlayers(this.state);
  }

  /** Paikat, joiden vuoroa peli odottaa (vuoroaika, push, pakotettu aikakatkaisusiirto, botit). */
  turnSeats(): number[] {
    return turnSeats(this.module, this.state);
  }

  /** Voiko vuoron ulkopuolinen (epäilyoikeutettu) botti nyt harkita epäilyä; päätös tehdään botChallengessa. */
  /** VAIN KEHITYS (dev.check): paikan käsi palvelimen tilassa tai null, jos peli ei pidä kättä. */
  devHand(seat: number): string[] | null {
    const hands = (this.state as { hands?: unknown }).hands;
    const h = Array.isArray(hands) ? hands[seat] : undefined;
    return Array.isArray(h) ? (h as string[]) : null;
  }

  canBotChallenge(seat: number): boolean {
    return !this.finished && !this.turnSeats().includes(seat) && this.activeSeats().includes(seat);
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
        turn: { activeSeats: this.module.activePlayers(e.state), turnSeats: turnSeats(this.module, e.state), deadline: null },
      };
    }
    return {
      type: 'game.view',
      tableId,
      seq: this.seq,
      view: clientView(this.module, this.state, viewer),
      turn: this.turnInfo(viewer),
    };
  }

  /** Asiakkaan siirto. Sarjallistettu: samalla pöydällä vain yksi siirto kerrallaan. */
  applyMove(seat: number, move: BaseMove, seq: number): Promise<void> {
    return this.queue.run(() => this.commit(seat, move, seq));
  }

  /** Botin siirto: valinta tehdään jonon sisällä tuoreesta tilasta. */
  botMove(seat: number, onlyAtSeq?: number): Promise<void> {
    return this.queue.run(async () => {
      // Pakotettu/botin siirto vain vuoropaikalle: vuoron ulkopuolista ei koskaan pakoteta siirtoon.
      if (this.finished || !this.turnSeats().includes(seat)) return;
      if (onlyAtSeq !== undefined && onlyAtSeq !== this.seq) return;
      const move = this.pickBot(this.module, this.state, seat);
      if (move) await this.commit(seat, move, this.seq);
    });
  }

  /** Vuoron ulkopuolisen botin epäily: botti päättää tuoreesta tilasta (todennäköisyysheuristiikka), voi jättää epäilemättä. */
  botChallenge(seat: number, onlyAtSeq?: number): Promise<void> {
    return this.queue.run(async () => {
      if (!this.canBotChallenge(seat)) return;
      if (onlyAtSeq !== undefined && onlyAtSeq !== this.seq) return;
      const move = this.pickBot(this.module, this.state, seat);
      if (move) await this.commit(seat, move, this.seq);
    });
  }

  /** Moduulin aikariippumaton vihje automaattisesta siirrosta (GameModule.autoMove) nykytilassa. */
  autoMoveHint(): { move: BaseMove; seat: number; delayMs: number } | null {
    if (this.finished || !this.module.autoMove) return null;
    return this.module.autoMove(this.state);
  }

  /** Pakkosiirto (ainoa laillinen siirto on nosto) nykytilassa, ks. forcedmove.ts. */
  forcedMoveHint(): { seat: number; move: BaseMove } | null {
    return this.finished ? null : forcedMoveOf(this.module, this.state);
  }

  /** Pelaa pakkosiirron jonon kautta (event log, sama validointi), vain jos tila on yhä `atSeq` ja siirto yhä pakko. */
  forcedMove(atSeq: number): Promise<void> {
    return this.queue.run(async () => {
      if (this.seq !== atSeq) return;
      const hint = this.forcedMoveHint();
      if (hint) await this.commit(hint.seat, hint.move, this.seq);
    });
  }

  /**
   * Pelaa moduulin automaattisen siirron palvelimen jonon kautta (event logiin kuten muutkin siirrot),
   * mutta vain jos tila on yhä sama (`atSeq`): aiempi siirto mitätöi vihjeen.
   */
  autoMove(atSeq: number): Promise<void> {
    return this.queue.run(async () => {
      if (this.seq !== atSeq) return;
      const hint = this.autoMoveHint();
      if (hint) await this.commit(hint.seat, hint.move, this.seq);
    });
  }

  /**
   * VAIN KEHITYS (devScenario): soveltaa valmiiksi lasketun siirtosarjan hiljaa pelin alussa. Jokainen siirto kulkee moottorin
   * `apply`-validoinnin (requireLegal) läpi ja kirjataan event logiin kuten tavallinen siirto, mutta niitä ei lähetetä kenellekään
   * (asiakkaat saavat vasta lopputilan game.view'n). Kutsutaan ennen kuin peli on julkaistu pelaajille.
   */
  async preplay(moves: { seat: number; move: BaseMove }[]): Promise<void> {
    await this.queue.run(async () => {
      for (const { seat, move } of moves) {
        const next = this.module.apply(this.state, seat, move);
        await this.store.appendMove({
          gameId: this.game.id, seq: this.seq, seatIndex: seat, payload: move, createdAt: new Date(this.now()).toISOString(),
        });
        this.state = next.state;
        this.seq += 1;
      }
      this.hist = [{ seq: this.seq, state: this.state, events: [] }];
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
    if (this.finished) throw new ServerError('illegal_move', srv('game.finished'));
    if (seq !== this.seq) throw new ServerError('stale_move', srv('game.stale', { seq, current: this.seq }));
    let next: { state: BaseState<any>; events: GameEvent[] };
    try {
      next = this.module.apply(this.state, seat, move); // kutsuu requireLegalia
    } catch (e) {
      if (e instanceof IllegalMoveError) {
        // Sääntökoodi lokalisoitavana viestinä (eng.rule.*): asiakas näyttää juuri sen säännön, joka siirron estää.
        let rule = null;
        try {
          rule = explainMove(this.module, this.state, seat, move);
        } catch {
          /* selitys on lisätieto: virhe ei saa peittää hylkäystä */
        }
        throw new ServerError('illegal_move', rule ? ruleMsg(rule) : illegalMoveMsg(e.message));
      }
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
    if (!this.finished) this.hooks.onTurnChanged(this.turnSeats(), seat, next.events);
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
