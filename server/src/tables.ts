// TableManager: pöytien elinkaari (luonti, liittyminen, poistuminen, katsojat, botit, aloitus),
// pelisessioiden omistus, restore tietokannasta ja uudelleenyhdistyksen tilan lähetys.

import { randomUUID } from 'node:crypto';
import {
  checkPlayerCount,
  ConfigError,
  GAMES,
  resolveConfig,
  summarizeConfig,
  type BaseMove,
  type GameModule,
} from '@korttipeli/engine';
import type { ServerMessage, SeatInfo, TableSummary, UserSummary, Visibility } from '@korttipeli/protocol';
import type { Client, Hub } from './hub.ts';
import type { Lobby } from './lobby.ts';
import type { GameRow, SeatRow, Store, TableRow } from './store.ts';
import { Serial, ServerError, type Logger } from './errors.ts';
import { ENGINE_VERSION, GameSession, newSeed, type SessionHooks } from './session.ts';
import { createBotPicker, type BotPicker } from './bots.ts';
import { toSummary } from './auth.ts';

export interface TableManagerOptions {
  store: Store;
  hub: Hub;
  lobby: Lobby;
  logger: Logger;
  now: () => number;
  /** Botin ajatteluviive ms (testeissä 0). */
  botDelayMs: number;
  /** Kuinka kauan valmis pöytä pysyy lobbyssa/muistissa. */
  finishedLingerMs: number;
  botPicker?: BotPicker;
}

interface Slot {
  user: UserSummary | null;
  isBot: boolean;
}

interface TableRec {
  row: TableRow;
  module: GameModule;
  slots: Slot[];
  spectators: Set<string>;
  session: GameSession | null;
  lock: Serial;
  botTimers: Set<ReturnType<typeof setTimeout>>;
  botPending: Set<number>;
  removeTimer: ReturnType<typeof setTimeout> | null;
  removed: boolean;
}

export interface CreateTableRequest {
  gameType: string;
  variantConfig: Record<string, unknown>;
  seats: number;
  visibility: Visibility;
  turnTimeoutSec: number;
  fillWithBots: boolean;
}

const MAX_OPEN_TABLES_PER_USER = 5;
const MAX_TURN_TIMEOUT_SEC = 7 * 24 * 3600;
const MAX_CHAT_LENGTH = 300;

export class TableManager {
  private tables = new Map<string, TableRec>();
  private o: TableManagerOptions;
  private pickBot: BotPicker;
  private closed = false;

  constructor(options: TableManagerOptions) {
    this.o = options;
    this.pickBot = options.botPicker ?? createBotPicker();
  }

  // ---------- Kyselyt ----------

  summary(rec: TableRec): TableSummary {
    const seats: SeatInfo[] = rec.slots.map((s, index) => ({
      index,
      user: s.user,
      isBot: s.isBot,
      connected: s.isBot || (s.user !== null && this.o.hub.isConnected(s.user.id)),
    }));
    return {
      id: rec.row.id,
      gameType: rec.row.gameType,
      gameName: rec.module.name,
      variantConfig: rec.row.variantConfig,
      configSummary: summarizeConfig(rec.module.configSchema, rec.row.variantConfig),
      seats,
      visibility: rec.row.visibility,
      status: rec.row.status,
      spectatorCount: rec.spectators.size,
      turnTimeoutSec: rec.row.turnTimeoutSec,
      createdBy: rec.row.createdBy,
      createdAt: rec.row.createdAt,
    };
  }

  /** Julkiset pöydät (lobby ja GET /tables). */
  publicTables(gameType: string | null = null): TableSummary[] {
    return [...this.tables.values()]
      .filter((r) => r.row.visibility === 'public' && (gameType === null || r.row.gameType === gameType))
      .map((r) => this.summary(r));
  }

  private get(tableId: string): TableRec {
    const rec = this.tables.get(tableId);
    if (!rec || rec.removed) throw new ServerError('not_found', 'Pöytää ei löydy');
    return rec;
  }

  private seatOf(rec: TableRec, userId: string): number {
    return rec.slots.findIndex((s) => s.user?.id === userId);
  }

  private hostSeat(rec: TableRec): number {
    const creator = this.seatOf(rec, rec.row.createdBy);
    return creator >= 0 ? creator : rec.slots.findIndex((s) => s.user !== null);
  }

  private requireHost(rec: TableRec, userId: string): void {
    const seat = this.seatOf(rec, userId);
    if (seat < 0 || seat !== this.hostSeat(rec)) throw new ServerError('forbidden', 'Vain pöydän isäntä voi tehdä tämän');
  }

  private stateMsg(rec: TableRec, userId: string): ServerMessage {
    const seat = this.seatOf(rec, userId);
    return {
      type: 'table.state',
      table: this.summary(rec),
      mySeat: seat >= 0 ? seat : null,
      spectating: rec.spectators.has(userId),
    };
  }

  private participants(rec: TableRec): string[] {
    const ids = rec.slots.flatMap((s) => (s.user ? [s.user.id] : []));
    return [...ids, ...rec.spectators];
  }

  /** table.state osallistujille + lobby.table tilaajille. */
  private changed(rec: TableRec): void {
    for (const uid of this.participants(rec)) this.o.hub.sendToUser(uid, this.stateMsg(rec, uid));
    if (rec.row.visibility === 'public') this.o.lobby.publishTable(this.summary(rec));
  }

  // ---------- Pöydän luonti ja paikat ----------

  async create(client: Client, req: CreateTableRequest): Promise<string> {
    const module = GAMES.find((g) => g.id === req.gameType);
    if (!module) throw new ServerError('config_error', `Tuntematon peli: ${req.gameType}`);
    if (req.visibility !== 'public' && req.visibility !== 'private') throw new ServerError('bad_request', 'Virheellinen näkyvyys');
    if (!Number.isInteger(req.turnTimeoutSec) || req.turnTimeoutSec < 0 || req.turnTimeoutSec > MAX_TURN_TIMEOUT_SEC) {
      throw new ServerError('bad_request', 'Virheellinen vuoroaikaraja');
    }
    let config: object;
    try {
      checkPlayerCount(module, req.seats);
      config = resolveConfig(module.configSchema, req.variantConfig);
      module.init(config, req.seats, '0'.repeat(64)); // yhdistelmävirheet esiin heti
    } catch (e) {
      if (e instanceof ConfigError) throw new ServerError('config_error', e.message);
      throw e;
    }
    const open = [...this.tables.values()].filter(
      (r) => r.row.createdBy === client.user.id && r.row.status === 'waiting',
    ).length;
    if (open >= MAX_OPEN_TABLES_PER_USER) throw new ServerError('conflict', 'Liian monta avointa pöytää');

    const row: TableRow = {
      id: randomUUID(),
      gameType: module.id,
      variantConfig: config as Record<string, unknown>,
      seats: req.seats,
      visibility: req.visibility,
      status: 'waiting',
      createdBy: client.user.id,
      turnTimeoutSec: req.turnTimeoutSec,
      createdAt: new Date(this.o.now()).toISOString(),
    };
    const slots: Slot[] = Array.from({ length: req.seats }, () => ({ user: null, isBot: false }));
    slots[0] = { user: toSummary(client.user), isBot: false };
    const seatRows: SeatRow[] = slots.map((s, index) => ({
      tableId: row.id, index, userId: s.user?.id ?? null, isBot: false,
    }));
    await this.o.store.insertTable(row, seatRows);
    const rec = this.makeRec(row, module, slots);
    this.tables.set(row.id, rec);
    await rec.lock.run(async () => {
      if (req.fillWithBots) await this.fillBots(rec);
      if (this.isFull(rec)) await this.startGame(rec);
      else this.changed(rec);
    });
    return row.id;
  }

  private makeRec(row: TableRow, module: GameModule, slots: Slot[]): TableRec {
    return {
      row, module, slots, spectators: new Set(), session: null, lock: new Serial(),
      botTimers: new Set(), botPending: new Set(), removeTimer: null, removed: false,
    };
  }

  private isFull(rec: TableRec): boolean {
    return rec.slots.every((s) => s.user !== null || s.isBot);
  }

  private async fillBots(rec: TableRec): Promise<void> {
    for (let i = 0; i < rec.slots.length; i++) {
      if (rec.slots[i].user === null && !rec.slots[i].isBot) await this.putBot(rec, i);
    }
  }

  private async putBot(rec: TableRec, index: number): Promise<void> {
    await this.o.store.setSeat({ tableId: rec.row.id, index, userId: null, isBot: true });
    rec.slots[index] = { user: null, isBot: true };
  }

  private emptySeat(rec: TableRec, wanted?: number): number {
    if (wanted !== undefined) {
      if (!Number.isInteger(wanted) || wanted < 0 || wanted >= rec.slots.length) throw new ServerError('bad_request', 'Virheellinen paikka');
      const s = rec.slots[wanted];
      if (s.user !== null || s.isBot) throw new ServerError('table_full', 'Paikka on varattu');
      return wanted;
    }
    const i = rec.slots.findIndex((s) => s.user === null && !s.isBot);
    if (i < 0) throw new ServerError('table_full', 'Pöytä on täynnä');
    return i;
  }

  private requireWaiting(rec: TableRec): void {
    if (rec.row.status !== 'waiting') throw new ServerError('conflict', 'Peli on jo alkanut');
  }

  join(client: Client, tableId: string, seat?: number): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', 'Pöytää ei löydy');
      this.requireWaiting(rec);
      if (this.seatOf(rec, client.user.id) >= 0) throw new ServerError('conflict', 'Olet jo tässä pöydässä');
      const index = this.emptySeat(rec, seat);
      if (rec.spectators.delete(client.user.id)) await this.o.store.removeSpectator(rec.row.id, client.user.id);
      await this.o.store.setSeat({ tableId: rec.row.id, index, userId: client.user.id, isBot: false });
      rec.slots[index] = { user: toSummary(client.user), isBot: false };
      if (this.isFull(rec)) await this.startGame(rec);
      else this.changed(rec);
    });
  }

  leave(client: Client, tableId: string): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', 'Pöytää ei löydy');
      const uid = client.user.id;
      if (rec.spectators.has(uid)) {
        await this.dropSpectator(rec, uid);
        this.changed(rec);
        client.send({ type: 'table.state', table: this.summary(rec), mySeat: null, spectating: false });
        return;
      }
      const index = this.seatOf(rec, uid);
      if (index < 0) throw new ServerError('not_seated', 'Et ole tässä pöydässä');
      // TODO: kesken pelin poistuminen (luovutus / botin vaihto) vuoroaikarajan yhteydessä (2.5).
      this.requireWaiting(rec);
      await this.o.store.setSeat({ tableId: rec.row.id, index, userId: null, isBot: false });
      rec.slots[index] = { user: null, isBot: false };
      client.send({ type: 'table.state', table: this.summary(rec), mySeat: null, spectating: false });
      if (rec.slots.every((s) => s.user === null)) await this.deleteWaiting(rec);
      else this.changed(rec);
    });
  }

  spectate(client: Client, tableId: string): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', 'Pöytää ei löydy');
      const uid = client.user.id;
      if (this.seatOf(rec, uid) >= 0) throw new ServerError('conflict', 'Istut jo pöydässä');
      if (!rec.spectators.has(uid)) {
        await this.o.store.addSpectator(rec.row.id, uid, new Date(this.o.now()).toISOString());
        rec.spectators.add(uid);
      }
      this.changed(rec);
      if (rec.session) client.send(rec.session.viewMessage(rec.row.id, 'spectator'));
    });
  }

  addBot(client: Client, tableId: string, seat?: number): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', 'Pöytää ei löydy');
      this.requireHost(rec, client.user.id);
      this.requireWaiting(rec);
      await this.putBot(rec, this.emptySeat(rec, seat));
      if (this.isFull(rec)) await this.startGame(rec);
      else this.changed(rec);
    });
  }

  /** Isäntä täyttää loput paikat boteilla ja aloittaa. (Paikkamäärä on kiinteä.) */
  start(client: Client, tableId: string): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', 'Pöytää ei löydy');
      this.requireHost(rec, client.user.id);
      this.requireWaiting(rec);
      await this.fillBots(rec);
      await this.startGame(rec);
    });
  }

  private async dropSpectator(rec: TableRec, userId: string): Promise<void> {
    rec.spectators.delete(userId);
    await this.o.store.removeSpectator(rec.row.id, userId);
  }

  private async deleteWaiting(rec: TableRec): Promise<void> {
    rec.removed = true;
    this.tables.delete(rec.row.id);
    await this.o.store.deleteTable(rec.row.id);
    this.o.lobby.publishRemoved(rec.row.id);
    for (const uid of rec.spectators) {
      this.o.hub.sendToUser(uid, { type: 'error', code: 'not_found', message: 'Pöytä poistettiin' });
    }
  }

  // ---------- Peli ----------

  private hooksFor(rec: TableRec): SessionHooks {
    return {
      send: (target, msg) => {
        if (target === 'spectator') {
          for (const uid of rec.spectators) this.o.hub.sendToUser(uid, msg);
        } else {
          const uid = rec.slots[target]?.user?.id;
          if (uid) this.o.hub.sendToUser(uid, msg);
        }
      },
      onTurnChanged: (active) => this.scheduleBots(rec, active),
      onOver: () => {
        void this.finishTable(rec).catch((e) => this.o.logger.error('finishTable epäonnistui', e));
      },
    };
  }

  private makeSession(rec: TableRec, game: GameRow) {
    return {
      store: this.o.store,
      module: rec.module,
      config: rec.row.variantConfig,
      game,
      numPlayers: rec.row.seats,
      hooks: this.hooksFor(rec),
      pickBot: this.pickBot,
      now: this.o.now,
      logger: this.o.logger,
    };
  }

  private async startGame(rec: TableRec): Promise<void> {
    const game: GameRow = {
      id: randomUUID(), tableId: rec.row.id, seed: newSeed(), engineVersion: ENGINE_VERSION,
      startedAt: new Date(this.o.now()).toISOString(), endedAt: null, result: null,
    };
    const session = GameSession.start(this.makeSession(rec, game));
    await this.o.store.updateTableStatus(rec.row.id, 'playing');
    await this.o.store.createGame(game);
    rec.row.status = 'playing';
    rec.session = session;
    this.changed(rec);
    this.sendAllViews(rec);
    this.scheduleBots(rec, session.turnInfo().activeSeats);
  }

  private sendAllViews(rec: TableRec): void {
    if (!rec.session) return;
    for (let i = 0; i < rec.slots.length; i++) if (rec.slots[i].user) rec.session.sendView(rec.row.id, i);
    if (rec.spectators.size > 0) rec.session.sendView(rec.row.id, 'spectator');
  }

  private async finishTable(rec: TableRec): Promise<void> {
    rec.row.status = 'finished';
    await this.o.store.updateTableStatus(rec.row.id, 'finished');
    this.changed(rec);
    this.scheduleRemoval(rec);
  }

  private scheduleRemoval(rec: TableRec): void {
    if (this.closed || rec.removeTimer) return;
    rec.removeTimer = setTimeout(() => {
      rec.removed = true;
      this.tables.delete(rec.row.id);
      this.o.lobby.publishRemoved(rec.row.id);
      void this.o.store.clearSpectators().catch(() => undefined);
    }, this.o.finishedLingerMs);
    rec.removeTimer.unref?.();
  }

  private scheduleBots(rec: TableRec, active: number[]): void {
    if (this.closed) return;
    for (const seat of active) {
      if (!rec.slots[seat]?.isBot || rec.botPending.has(seat)) continue;
      rec.botPending.add(seat);
      const timer = setTimeout(() => {
        rec.botTimers.delete(timer);
        rec.botPending.delete(seat);
        if (this.closed || !rec.session) return;
        rec.session.botMove(seat).catch((e) => {
          if (!this.closed) this.o.logger.error('Botin siirto epäonnistui', e);
        });
      }, this.o.botDelayMs);
      timer.unref?.();
      rec.botTimers.add(timer);
    }
  }

  async move(client: Client, tableId: string, move: BaseMove, seq: number): Promise<void> {
    const rec = this.get(tableId);
    const seat = this.seatOf(rec, client.user.id);
    if (seat < 0) throw new ServerError('not_seated', 'Et istu tässä pöydässä');
    if (!rec.session) throw new ServerError('conflict', 'Peli ei ole alkanut');
    await rec.session.applyMove(seat, move, seq);
  }

  resync(client: Client, tableId: string): void {
    const rec = this.get(tableId);
    const uid = client.user.id;
    const seat = this.seatOf(rec, uid);
    if (seat < 0 && !rec.spectators.has(uid)) throw new ServerError('not_seated', 'Et ole pöydässä etkä katsomassa');
    client.send(this.stateMsg(rec, uid));
    if (rec.session) client.send(rec.session.viewMessage(rec.row.id, seat >= 0 ? seat : 'spectator'));
  }

  chat(client: Client, tableId: string, text: string): void {
    const rec = this.get(tableId);
    const uid = client.user.id;
    if (this.seatOf(rec, uid) < 0 && !rec.spectators.has(uid)) throw new ServerError('not_seated', 'Et ole pöydässä');
    const clean = text.trim();
    if (clean.length < 1 || clean.length > MAX_CHAT_LENGTH || /[\p{Cc}]/u.test(clean)) {
      throw new ServerError('bad_request', 'Virheellinen viesti');
    }
    const msg: ServerMessage = {
      type: 'chat.message', tableId, from: toSummary(client.user), text: clean, at: new Date(this.o.now()).toISOString(),
    };
    for (const p of this.participants(rec)) this.o.hub.sendToUser(p, msg);
  }

  // ---------- Yhteydet ----------

  /** Uudelleenyhdistys: table.state + game.view jokaisesta pöydästä, jossa käyttäjä istuu. */
  onConnect(client: Client, first: boolean): void {
    for (const rec of this.tables.values()) {
      const seat = this.seatOf(rec, client.user.id);
      if (seat < 0) continue;
      client.send(this.stateMsg(rec, client.user.id));
      if (rec.session) client.send(rec.session.viewMessage(rec.row.id, seat));
      if (first) this.broadcastExcept(rec, client.user.id);
    }
  }

  onDisconnect(client: Client, last: boolean): void {
    if (!last) return;
    for (const rec of this.tables.values()) {
      const uid = client.user.id;
      if (rec.spectators.has(uid)) {
        void rec.lock
          .run(async () => {
            if (rec.spectators.has(uid) && !this.o.hub.isConnected(uid)) {
              await this.dropSpectator(rec, uid);
              this.changed(rec);
            }
          })
          .catch((e) => this.o.logger.error('Katsojan poisto epäonnistui', e));
      } else if (this.seatOf(rec, uid) >= 0) {
        this.broadcastExcept(rec, uid);
      }
    }
  }

  private broadcastExcept(rec: TableRec, except: string): void {
    for (const uid of this.participants(rec)) if (uid !== except) this.o.hub.sendToUser(uid, this.stateMsg(rec, uid));
  }

  // ---------- Restore ja sammutus ----------

  /** Lataa odottavat ja käynnissä olevat pöydät; käynnissä olevat pelit replayataan. */
  async restore(): Promise<void> {
    const { store, logger } = this.o;
    await store.clearSpectators();
    const rows = await store.listTables(['waiting', 'playing']);
    const userIds = new Set<string>();
    const seatsByTable = new Map<string, SeatRow[]>();
    for (const row of rows) {
      const seats = await store.getSeats(row.id);
      seatsByTable.set(row.id, seats);
      for (const s of seats) if (s.userId) userIds.add(s.userId);
    }
    const users = new Map((await store.getUsers([...userIds])).map((u) => [u.id, toSummary(u)]));

    for (const row of rows) {
      const module = GAMES.find((g) => g.id === row.gameType);
      if (!module) {
        logger.error(`Pöytä ${row.id}: tuntematon peli ${row.gameType}`);
        continue;
      }
      const seatRows = seatsByTable.get(row.id) ?? [];
      const slots: Slot[] = Array.from({ length: row.seats }, (_, i) => {
        const s = seatRows.find((r) => r.index === i);
        return { user: s?.userId ? (users.get(s.userId) ?? null) : null, isBot: s?.isBot ?? false };
      });
      const rec = this.makeRec(row, module, slots);
      if (row.status === 'playing') {
        try {
          const games = await store.getGamesByTable(row.id);
          const game = games.filter((g) => g.endedAt === null).at(-1);
          if (!game) throw new Error('keskeneräistä peliä ei löydy');
          rec.session = await GameSession.restore(this.makeSession(rec, game));
          if (rec.session.finished) {
            await store.finishGame(game.id, new Date(this.o.now()).toISOString(), rec.session.state.result!);
            await this.finishTable(rec);
          }
        } catch (e) {
          logger.error(`Pöydän ${row.id} palautus epäonnistui, merkitään päättyneeksi`, e);
          await store.updateTableStatus(row.id, 'finished');
          continue;
        }
      }
      this.tables.set(row.id, rec);
    }
    for (const rec of this.tables.values()) {
      if (rec.session && !rec.session.finished) this.scheduleBots(rec, rec.session.turnInfo().activeSeats);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const rec of this.tables.values()) {
      for (const t of rec.botTimers) clearTimeout(t);
      if (rec.removeTimer) clearTimeout(rec.removeTimer);
      rec.botTimers.clear();
    }
    for (const rec of this.tables.values()) {
      await rec.session?.idle().catch(() => undefined);
      await rec.lock.run(() => undefined).catch(() => undefined);
    }
  }
}
