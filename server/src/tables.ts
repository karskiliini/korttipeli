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
  type GameEvent,
  type GameModule,
} from '@korttipeli/engine';
import { estimateStepMs, pickBotAvatar, pileInspectDefault, srv } from '@korttipeli/protocol';
import type { ServerMessage, SeatInfo, TableSummary, UserSummary, Visibility } from '@korttipeli/protocol';
import type { Client, Hub } from './hub.ts';
import type { Clock, TimerHandle } from './clock.ts';
import { deepLinkFor, pushText, type PushMessage, type PushSender } from './push.ts';
import type { Lobby } from './lobby.ts';
import type { GameRow, SeatRow, Store, TableRow, UserRow } from './store.ts';
import { Serial, ServerError, srvFields, type Logger } from './errors.ts';
import { ENGINE_VERSION, GameSession, newSeed, type SessionHooks } from './session.ts';
import { defaultThinkMs, forcedDelayMs } from './forcedmove.ts';
import { createBotPicker, type BotPicker } from './bots.ts';
import { buildScenario, checkScenario, scenarioGameType } from './devscenarios.ts';
import { toSummary } from './auth.ts';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';
import { filterChat } from './chatfilter.ts';
import type { BlockList } from './blocks.ts';

export interface TableManagerOptions {
  store: Store;
  hub: Hub;
  lobby: Lobby;
  logger: Logger;
  now: () => number;
  /** Ajastimet vuoroajalle (testeissä ManualClock). */
  clock: Clock;
  push: PushSender;
  /** Botin ajatteluviive ms (testeissä 0). */
  botDelayMs: number;
  /** Satunnainen lisäviive 0…arvo ms, jotta botin siirto ei tule mekaanisen tasaisesti. */
  botDelayJitterMs?: number;
  /**
   * Bottien tahti. 'animated' (tuotanto): botti siirtää, kun edellisen siirron animaatio on valmis (rec.animBusyUntil) + miettimistauko.
   * 'fixed': botDelayMs + jitter setTimeoutilla (vanha käytös, kaikki testit joissa botDelayMs on annettu).
   */
  botPacing?: 'animated' | 'fixed';
  /** Deterministinen miettimistauko (ms) animoidussa tahdissa; oletus 600–1400 ms hashista. */
  botThinkMs?: (k: { tableId: string; seq: number; seat: number }) => number;
  /** VAIN KEHITYS: sallii `dev.check`-viestin (env KP_DEV_CHECKS=1, ei tuotannossa). */
  devChecks?: boolean;
  /** Ohittaa moduulin autoMove-vihjeen viiveen (ms); testeissä lyhyt/ManualClock. */
  autoMoveDelayMs?: number;
  /** Kuinka kauan valmis pöytä pysyy lobbyssa/muistissa. */
  finishedLingerMs: number;
  botPicker?: BotPicker;
  limits?: Limits;
  /** Käyttäjien estot: estetyn lähettäjän chat-viestejä ei jaeta estäjälle. */
  blocks?: BlockList;
  /**
   * VAIN KEHITYS/DEMO: kiinteä siemen pelityypeittäin (pelityyppi -> siemen), jotta demotilanteet (esim. ristikontran
   * hylättävä punainen kurko) toistuvat. Puuttuva = satunnainen siemen (tuotannon oletus). main.ts lukee ympäristöstä
   * `KP_DEV_SEEDS` ja ohittaa sen, kun NODE_ENV=production.
   */
  devSeeds?: Record<string, string>;
  /**
   * VAIN KEHITYS/DEMO: sallii `devScenario`-pöydät (ks. devscenarios.ts). main.ts asettaa tämän env `KP_DEV_SCENARIOS=1`:stä;
   * NODE_ENV=production estää aina (tarkistetaan myös tässä).
   */
  devScenarios?: boolean;
}

interface Slot {
  user: UserSummary | null;
  isBot: boolean;
}

interface TableRec {
  row: TableRow;
  module: GameModule;
  slots: Slot[];
  /** Istuvat ihmiset istumisjärjestyksessä (vanhin ensin); isännän vaihto valitsee ensimmäisen jäljellä olevan. Restoressa paikkajärjestys. */
  seatOrder: string[];
  spectators: Set<string>;
  /** Katsojien tiedot (nimi/hahmo) katsojalistaa varten; avaimet = spectators. */
  spectatorUsers: Map<string, UserSummary>;
  /** Hiljennykset (vain muistissa, pöytäkohtaiset): hiljentäjä -> hiljennetyt katsojat. Poistuvat pöydän mukana. */
  mutes: Map<string, Set<string>>;
  /** Pöydästä bannatut käyttäjät (tallennettu kantaan, ladataan restoressa). */
  bans: Set<string>;
  session: GameSession | null;
  lock: Serial;
  botTimers: Set<() => void>;
  /** Odottavat bottiajastimet: paikka -> tila (seq), jolle ajastin on asetettu, ja peruutus. */
  botPending: Map<number, { seq: number; cancel: () => void }>;
  /** Palvelimen malli asiakkaan animaatiojonon loppuhetkestä (ms, this.o.clock). */
  animBusyUntil: number;
  /** Pöydän järjestysnumero ("pöytä 3"). */
  number: number;
  /** Bottipaikkojen hahmot (vakaat kunnes paikka vapautuu); johdetaan deterministisesti pöydän id:stä + paikasta. */
  botAvatars: Map<number, string>;
  /** Aktiiviset ihmispaikat: vuoroaikaraja, muistutus ja ilmoitustila. */
  turns: Map<number, TurnRec>;
  /** Peräkkäiset aikakatkaisut paikoittain. */
  timeouts: Map<number, number>;
  /** Paikat, joita botti pelaa väliaikaisesti (3 peräkkäistä aikakatkaisua). */
  autopilot: Set<number>;
  removeTimer: ReturnType<typeof setTimeout> | null;
  /** Odottavan pöydän TTL-ajastin (käynnissä kun yksikään istuva ihminen ei ole yhteydessä). */
  idleTimer: TimerHandle | null;
  /** Moduulin autoMove-vihjeen ajastin (esim. valepaskan kaadon automaattinen accept) ja tila, jolle se on asetettu. */
  autoTimer: TimerHandle | null;
  autoSeq: number;
  /** Pakkosiirron (nosto) ajastin, tila (seq) jolle se on asetettu ja suoritushetki (ms). */
  forcedTimer: TimerHandle | null;
  forcedSeq: number;
  forcedAt: number | null;
  removed: boolean;
  /** Paikat, joilta ihminen poistui kesken pelin (botti jatkaa); vapautuvat uudelle pelaajalle uudessa pelissä (`table.rematch`). */
  vacated: Set<number>;
  /** Päättynyt pöytä on poistettu lobbystä (linger kului), mutta pysyy muistissa niin kauan kuin joku istuja on paikalla (uusi peli). */
  hidden: boolean;
  /** Käynnissä olevan / viimeisen pelin ensimmäinen jakaja (puuttuu = pelin oletus). */
  currentDealer?: number;
  /** Seuraavan pelin jakaja (asetetaan uudessa pelissä; puuttuu = pelin oletus). */
  nextDealer?: number;
  /** VAIN KEHITYS: pöydän ensimmäinen peli aloitetaan tästä skenaariosta (ei tallenneta kantaan; replay käyttää event logia). */
  devScenario?: string;
}

interface TurnRec {
  seq: number;
  /** ms-aikaleima tai null (ei aikarajaa). */
  deadline: number | null;
  remind: TimerHandle | null;
  expire: TimerHandle | null;
  /** Mitkä push-lajit tälle vuorolle on jo lähetetty (max 1 / laji / vuoro). */
  pushed: Set<string>;
}

/** Peräkkäisten aikakatkaisujen määrä, jonka jälkeen paikka siirtyy autopilotille. */
export const AUTOPILOT_AFTER_TIMEOUTS = 3;
const MAX_SPECTATOR_DELAY = 100;

export interface CreateTableRequest {
  gameType: string;
  variantConfig: Record<string, unknown>;
  seats: number;
  visibility: Visibility;
  turnTimeoutSec: number;
  fillWithBots: boolean;
  spectatorDelayMoves?: number;
  /** Lyöntipakan tutkiminen viuhkana; puuttuessa pelin oletus. */
  pileInspect?: boolean;
  /** VAIN KEHITYS: skenaario (vaatii KP_DEV_SCENARIOS=1, ei tuotannossa). */
  devScenario?: string;
}

const MAX_TURN_TIMEOUT_SEC = 7 * 24 * 3600;
const MAX_CHAT_LENGTH = 300;
/** Ilmiantojen varmistusta varten muistissa pidettävät viimeisimmät chat-viestit per pöytä. */
const CHAT_KEEP_COUNT = 100;
const CHAT_KEEP_MS = 3_600_000;

interface RecentChat {
  fromId: string;
  original: string;
  shown: string;
  at: number;
  /** Käyttäjät, joille viesti jaettiin (lähettäjä mukaan lukien). */
  recipients: Set<string>;
}

export class TableManager {
  private tables = new Map<string, TableRec>();
  private o: TableManagerOptions;
  private pickBot: BotPicker;
  private closed = false;
  private nextNumber = 1;
  private limits: Limits;
  /** Synkronisesti varatut pöytäpaikat (luonti kesken): käyttäjä -> määrä, sekä yhteensä. */
  private reservedByUser = new Map<string, number>();
  private reservedTotal = 0;
  /** Pöytä -> viimeisimmät välitetyt chat-viestit (vain muistissa, ei kantaan). */
  private recentChats = new Map<string, RecentChat[]>();

  constructor(options: TableManagerOptions) {
    this.o = options;
    this.limits = options.limits ?? DEFAULT_LIMITS;
    this.pickBot = options.botPicker ?? createBotPicker();
  }

  // ---------- Kyselyt ----------

  /** Bottipaikan hahmo; valitaan kerran ja pidetään (ei törmää pöydän ihmisiin eikä muihin botteihin). */
  private botAvatarOf(rec: TableRec, index: number): string {
    const have = rec.botAvatars.get(index);
    if (have) return have;
    const id = this.pickAvatar(rec, index);
    rec.botAvatars.set(index, id);
    return id;
  }

  /** Valitsee hahmon paikalle `index` (ei törmää pöydän muihin ihmisiin eikä botteihin). Tulos tallennetaan seats-tauluun,
   *  jotta hahmo pysyy samana uudelleenkäynnistyksen yli (valinta riippuu muuten siitä, ketkä ihmiset ovat vielä paikalla). */
  private pickAvatar(rec: TableRec, index: number): string {
    const taken = new Set<string>();
    for (const [k, v] of rec.botAvatars) if (k !== index) taken.add(v);
    rec.slots.forEach((s, i) => { if (s.user && i !== index) taken.add(s.user.avatarId); });
    return pickBotAvatar(rec.row.id, index, taken);
  }

  summary(rec: TableRec): TableSummary {
    for (const k of [...rec.botAvatars.keys()]) if (!rec.slots[k]?.isBot) rec.botAvatars.delete(k);
    const seats: SeatInfo[] = rec.slots.map((s, index) => ({
      index,
      user: s.user,
      isBot: s.isBot,
      ...(s.isBot ? { botAvatarId: this.botAvatarOf(rec, index) } : {}),
      connected: s.isBot || (s.user !== null && this.o.hub.isConnected(s.user.id)),
      ...(rec.autopilot.has(index) ? { autopilot: true } : {}),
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
      spectatorDelayMoves: rec.row.spectatorDelayMoves ?? 0,
      pileInspect: rec.row.pileInspect ?? pileInspectDefault(rec.row.gameType),
      number: rec.number,
      createdBy: rec.row.createdBy,
      createdAt: rec.row.createdAt,
    };
  }

  /** Julkiset pöydät (lobby ja GET /tables). */
  publicTables(gameType: string | null = null): TableSummary[] {
    return [...this.tables.values()]
            .filter((r) => !r.hidden && r.row.visibility === 'public' && (gameType === null || r.row.gameType === gameType))
      .map((r) => this.summary(r));
  }

  private get(tableId: string): TableRec {
    const rec = this.tables.get(tableId);
    if (!rec || rec.removed) throw new ServerError('not_found', srv('table.notFound'));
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
    if (seat < 0 || seat !== this.hostSeat(rec)) throw new ServerError('forbidden', srv('table.hostOnly'));
  }

  private stateMsg(rec: TableRec, userId: string): ServerMessage {
    const seat = this.seatOf(rec, userId);
    return {
      type: 'table.state',
      table: this.summary(rec),
      mySeat: seat >= 0 ? seat : null,
      spectating: rec.spectators.has(userId),
      spectators: [...rec.spectators].flatMap((id) => {
        const user = rec.spectatorUsers.get(id);
        return user ? [{ user, muted: rec.mutes.get(userId)?.has(id) === true }] : [];
      }),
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
    if (!module) throw new ServerError('config_error', srv('table.unknownGame', { game: req.gameType }));
    if (req.visibility !== 'public' && req.visibility !== 'private') throw new ServerError('bad_request', srv('table.badVisibility'));
    if (!Number.isInteger(req.turnTimeoutSec) || req.turnTimeoutSec < 0 || req.turnTimeoutSec > MAX_TURN_TIMEOUT_SEC) {
      throw new ServerError('bad_request', srv('table.badTimeout'));
    }
    const delay = req.spectatorDelayMoves ?? 0;
    if (!Number.isInteger(delay) || delay < 0 || delay > MAX_SPECTATOR_DELAY) {
      throw new ServerError('bad_request', srv('table.badDelay'));
    }
    if (req.pileInspect !== undefined && typeof req.pileInspect !== 'boolean') {
      throw new ServerError('bad_request', srv('table.badPileInspect'));
    }
    if (req.devScenario !== undefined && !(this.o.devScenarios === true && process.env.NODE_ENV !== 'production')) {
      throw new ServerError('bad_request', 'devScenario ei ole käytössä tällä palvelimella');
    }
    if (req.devScenario !== undefined && scenarioGameType(req.devScenario) !== undefined && scenarioGameType(req.devScenario) !== module.id) {
      throw new ServerError('config_error', `devScenario ${req.devScenario} ei sovi peliin ${module.id}`);
    }
    let config: object;
    try {
      checkPlayerCount(module, req.seats);
      config = resolveConfig(module.configSchema, req.variantConfig);
      module.init(config, req.seats, '0'.repeat(64)); // yhdistelmävirheet esiin heti
      if (req.devScenario !== undefined) {
        const problem = checkScenario(req.devScenario, config as Record<string, unknown>, req.seats);
        if (problem) throw new ServerError('config_error', problem);
        buildScenario(req.devScenario, module, config, req.seats); // epäonnistuu heti, ei pelin alussa
      }
    } catch (e) {
      if (e instanceof ConfigError) throw new ServerError('config_error', e.message);
      throw e;
    }
    // Rajapaikka varataan synkronisesti ennen ensimmäistä awaitia (usea yhteys ei ohita rajaa).
    const uid = client.user.id;
    const mine = [...this.tables.values()].filter(
      (r) => r.row.createdBy === uid && (r.row.status === 'waiting' || r.row.status === 'playing'),
    ).length + (this.reservedByUser.get(uid) ?? 0);
    if (mine >= this.limits.maxTablesPerUser) throw new ServerError('conflict', srv('table.tooManyOwn'));
    if (this.tables.size + this.reservedTotal >= this.limits.maxTables) {
      throw new ServerError('conflict', srv('table.serverFull'));
    }
    this.reservedByUser.set(uid, (this.reservedByUser.get(uid) ?? 0) + 1);
    this.reservedTotal++;
    const release = (): void => {
      const n = (this.reservedByUser.get(uid) ?? 1) - 1;
      if (n <= 0) this.reservedByUser.delete(uid);
      else this.reservedByUser.set(uid, n);
      this.reservedTotal--;
    };

    const row: TableRow = {
      id: randomUUID(),
      gameType: module.id,
      variantConfig: config as Record<string, unknown>,
      seats: req.seats,
      visibility: req.visibility,
      status: 'waiting',
      createdBy: client.user.id,
      turnTimeoutSec: req.turnTimeoutSec,
      spectatorDelayMoves: delay,
      pileInspect: req.pileInspect ?? pileInspectDefault(module.id),
      createdAt: new Date(this.o.now()).toISOString(),
    };
    const slots: Slot[] = Array.from({ length: req.seats }, () => ({ user: null, isBot: false }));
    slots[0] = { user: toSummary(client.user), isBot: false };
    const seatRows: SeatRow[] = slots.map((s, index) => ({
      tableId: row.id, index, userId: s.user?.id ?? null, isBot: false,
    }));
    let rec: TableRec;
    try {
      await this.o.store.insertTable(row, seatRows);
      rec = this.makeRec(row, module, slots);
      rec.devScenario = req.devScenario;
      this.tables.set(row.id, rec);
    } finally {
      release();
    }
    await rec.lock.run(async () => {
      if (req.fillWithBots) await this.fillBots(rec);
      if (this.isFull(rec)) await this.startGame(rec);
      else {
        this.changed(rec);
        this.updateIdle(rec);
      }
    });
    return row.id;
  }

  private makeRec(row: TableRow, module: GameModule, slots: Slot[]): TableRec {
    return {
      row, module, slots, seatOrder: slots.flatMap((s) => (s.user ? [s.user.id] : [])), spectators: new Set(), spectatorUsers: new Map(), mutes: new Map(), bans: new Set(), session: null, lock: new Serial(),
      botTimers: new Set(), botPending: new Map(), animBusyUntil: this.o.clock.now(), number: this.nextNumber++, botAvatars: new Map(),
      turns: new Map(), timeouts: new Map(), autopilot: new Set(), removeTimer: null, idleTimer: null, autoTimer: null, autoSeq: -1, forcedTimer: null, forcedSeq: -1, forcedAt: null, removed: false, vacated: new Set(), hidden: false,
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
    const botAvatarId = this.pickAvatar(rec, index);
    await this.o.store.setSeat({ tableId: rec.row.id, index, userId: null, isBot: true, botAvatarId });
    rec.slots[index] = { user: null, isBot: true };
    rec.botAvatars.set(index, botAvatarId);
  }

  private emptySeat(rec: TableRec, wanted?: number): number {
    if (wanted !== undefined) {
      if (!Number.isInteger(wanted) || wanted < 0 || wanted >= rec.slots.length) throw new ServerError('bad_request', srv('table.badSeat'));
      const s = rec.slots[wanted];
      if (s.user !== null || s.isBot) throw new ServerError('table_full', srv('table.seatTaken'));
      return wanted;
    }
    const i = rec.slots.findIndex((s) => s.user === null && !s.isBot);
    if (i < 0) throw new ServerError('table_full', srv('table.full'));
    return i;
  }

  private requireWaiting(rec: TableRec): void {
    if (rec.row.status !== 'waiting') throw new ServerError('conflict', srv('table.alreadyStarted'));
  }

  join(client: Client, tableId: string, seat?: number): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
      this.requireNotBanned(rec, client.user.id);
      this.requireWaiting(rec);
      if (this.seatOf(rec, client.user.id) >= 0) throw new ServerError('conflict', srv('table.alreadyJoined'));
      const index = this.emptySeat(rec, seat);
      if (rec.spectators.delete(client.user.id)) {
        rec.spectatorUsers.delete(client.user.id);
        await this.o.store.removeSpectator(rec.row.id, client.user.id);
      }
      await this.o.store.setSeat({ tableId: rec.row.id, index, userId: client.user.id, isBot: false });
      rec.slots[index] = { user: toSummary(client.user), isBot: false };
      rec.seatOrder.push(client.user.id);
      if (this.isFull(rec)) await this.startGame(rec);
      else {
        this.changed(rec);
        this.updateIdle(rec);
      }
    });
  }

  leave(client: Client, tableId: string): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
      const uid = client.user.id;
      if (rec.spectators.has(uid)) {
        await this.dropSpectator(rec, uid);
        this.changed(rec);
        client.send({ type: 'table.state', table: this.summary(rec), mySeat: null, spectating: false });
        return;
      }
      const index = this.seatOf(rec, uid);
      if (index < 0) throw new ServerError('not_seated', srv('table.notSeated'));
      if (rec.row.status === 'playing') {
        // Kesken pelin: paikka siirtyy botille, peli jatkuu.
        const botAvatarId = this.pickAvatar(rec, index);
        await this.o.store.setSeat({ tableId: rec.row.id, index, userId: null, isBot: true, botAvatarId, vacated: true });
        rec.slots[index] = { user: null, isBot: true };
        rec.botAvatars.set(index, botAvatarId);
        rec.vacated.add(index);
        this.clearTurn(rec, index);
        rec.timeouts.delete(index);
        rec.autopilot.delete(index);
        this.o.hub.sendToUser(uid, {
          type: 'table.notice', tableId: rec.row.id, kind: 'replaced_by_bot', seat: index,
          ...srvFields('notice.replacedByBot'),
        });
        this.o.hub.sendToUser(uid, { type: 'table.state', table: this.summary(rec), mySeat: null, spectating: false });
        this.changed(rec);
        if (rec.session && !rec.session.finished) this.scheduleBots(rec);
        return;
      }
      // Odottavassa ja päättyneessä pöydässä paikka vapautuu; päättyneessä pöydässä event log säilyy.
      const finished = rec.row.status === 'finished';
      if (!finished) this.requireWaiting(rec);
      await this.o.store.setSeat({ tableId: rec.row.id, index, userId: null, isBot: false });
      rec.slots[index] = { user: null, isBot: false };
      rec.vacated.delete(index);
      rec.seatOrder = rec.seatOrder.filter((id) => id !== uid);
      client.send({ type: 'table.state', table: this.summary(rec), mySeat: null, spectating: false });
      if (rec.slots.every((s) => s.user === null)) {
        if (finished) this.removeFinished(rec);
        else await this.deleteWaiting(rec);
      } else {
        // Isäntä lähti: isännyys siirtyy aiemmin istuneelle jäljellä olevalle ihmiselle (createdBy päivittyy lobbyyn ja pöytätilaan).
        if (rec.row.createdBy === uid) {
          const next = rec.seatOrder.find((id) => this.seatOf(rec, id) >= 0) ?? rec.slots.find((s) => s.user)?.user?.id;
          if (next) {
            await this.o.store.setTableCreator(rec.row.id, next);
            rec.row.createdBy = next;
          }
        }
        this.changed(rec);
        this.updateIdle(rec);
      }
    });
  }

  /**
   * Tilin poisto: käyttäjä poistuu kaikista pöydistä kuin `table.leave`-viestillä (kesken pelin paikka → botti,
   * odottavassa pöydässä paikka vapautuu, katsojat pois). Kutsutaan sen jälkeen kun käyttäjän yhteydet on suljettu.
   */
  async removeUser(user: UserRow): Promise<void> {
    const ghost: Client = { id: `deleted:${user.id}`, user, send: () => undefined };
    for (const rec of [...this.tables.values()]) {
      if (rec.removed) continue;
      if (!rec.spectators.has(user.id) && this.seatOf(rec, user.id) < 0) continue;
      try {
        await this.leave(ghost, rec.row.id);
      } catch (e) {
        // not_found (pöytä ehti poistua) ja not_seated (paikka ehti vapautua) ovat odotettuja kilpailutilanteita; muut kirjataan.
        const expected = e instanceof ServerError && (e.code === 'not_found' || e.code === 'not_seated');
        if (!expected) this.o.logger.error('Tilin poisto: pöydästä poistuminen epäonnistui', e);
      }
    }
  }

  spectate(client: Client, tableId: string): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
      const uid = client.user.id;
      this.requireNotBanned(rec, uid);
      if (this.seatOf(rec, uid) >= 0) throw new ServerError('conflict', srv('table.alreadySeated'));
      if (!rec.spectators.has(uid)) {
        if (rec.spectators.size >= this.limits.maxSpectatorsPerTable) throw new ServerError('table_full', srv('table.tooManySpectators'));
        let watching = 0;
        for (const r of this.tables.values()) if (r.spectators.has(uid)) watching++;
        if (watching >= this.limits.maxSpectatedTablesPerUser) throw new ServerError('conflict', srv('table.tooManyWatched'));
        // Lisäys synkronisesti ennen awaitia, jotta rinnakkaiset pyynnöt eivät ohita rajoja.
        rec.spectators.add(uid);
        rec.spectatorUsers.set(uid, toSummary(client.user));
        try {
          await this.o.store.addSpectator(rec.row.id, uid, new Date(this.o.now()).toISOString());
        } catch (e) {
          rec.spectators.delete(uid);
          rec.spectatorUsers.delete(uid);
          throw e;
        }
      }
      this.changed(rec);
      if (rec.session) client.send(rec.session.viewMessage(rec.row.id, 'spectator'));
    });
  }

  addBot(client: Client, tableId: string, seat?: number): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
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
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
      this.requireHost(rec, client.user.id);
      this.requireWaiting(rec);
      await this.fillBots(rec);
      await this.startGame(rec);
    });
  }

  /**
   * Uusi peli (`table.rematch`): päättyneessä pöydässä kuka tahansa istuva ihminen aloittaa saman pelin samoilla
   * säännöillä ja paikoilla. Kesken pelin lähteneiden ihmisten bottikorvikkeet vapautuvat uusille pelaajille; jos kaikki
   * paikat ovat täynnä peli alkaa heti, muuten pöytä palaa odotustilaan (liittyminen, isännän `table.start`).
   * Jakaja siirtyy seuraavalle paikalle, siemen on uusi ja peli on uusi `games`-rivi samassa pöydässä.
   */
  rematch(client: Client, tableId: string): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
      if (this.seatOf(rec, client.user.id) < 0) throw new ServerError('forbidden', srv('table.rematchSeatedOnly'));
      if (rec.row.status !== 'finished') throw new ServerError('conflict', srv('table.rematchNotFinished'));
      const n = rec.slots.length;
      for (const index of [...rec.vacated]) {
        if (!rec.slots[index]?.isBot) continue;
        await this.o.store.setSeat({ tableId: rec.row.id, index, userId: null, isBot: false });
        rec.slots[index] = { user: null, isBot: false };
        rec.botAvatars.delete(index);
      }
      rec.vacated.clear();
      await this.o.store.updateTableStatus(rec.row.id, 'waiting');
      if (rec.removeTimer) clearTimeout(rec.removeTimer);
      rec.removeTimer = null;
      rec.hidden = false;
      rec.row.status = 'waiting';
      for (const seat of [...rec.turns.keys()]) this.clearTurn(rec, seat);
      rec.timeouts.clear();
      rec.autopilot.clear();
      const last = rec.currentDealer ?? rec.module.initialDealer?.(n) ?? n - 1;
      rec.nextDealer = (last + 1) % n;
      if (this.isFull(rec)) await this.startGame(rec);
      else {
        this.changed(rec);
        this.updateIdle(rec);
      }
    });
  }

  /** Päättyneen pöydän poisto muistista ja lobbystä (DB:ssä pöytä, paikat ja event logit säilyvät). */
  private removeFinished(rec: TableRec): void {
    if (rec.removed) return;
    rec.removed = true;
    if (rec.removeTimer) clearTimeout(rec.removeTimer);
    rec.removeTimer = null;
    this.tables.delete(rec.row.id);
    this.recentChats.delete(rec.row.id);
    this.o.lobby.publishRemoved(rec.row.id);
    for (const uid of rec.spectators) {
      this.o.hub.sendToUser(uid, { type: 'error', code: 'not_found', ...srvFields('table.removed') });
      void this.o.store.removeSpectator(rec.row.id, uid).catch(() => undefined);
    }
  }

  private async dropSpectator(rec: TableRec, userId: string): Promise<void> {
    rec.spectators.delete(userId);
    rec.spectatorUsers.delete(userId);
    await this.o.store.removeSpectator(rec.row.id, userId);
  }

  private requireNotBanned(rec: TableRec, userId: string): void {
    if (rec.bans.has(userId)) throw new ServerError('forbidden', srv('table.banned'));
  }

  /** Hiljennys/hiljennyksen poisto: vaikuttaa vain pyytäjän omaan näkymään (palvelin ei jaa hiljennetyn katsojan viestejä pyytäjälle). */
  mute(client: Client, tableId: string, targetId: string, muted: boolean): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
      const uid = client.user.id;
      if (this.seatOf(rec, uid) < 0 && !rec.spectators.has(uid)) throw new ServerError('not_seated', srv('table.notAtTable'));
      if (targetId === uid) throw new ServerError('bad_request', srv('table.muteSelf'));
      const set = rec.mutes.get(uid) ?? new Set<string>();
      if (muted) {
        if (!rec.spectators.has(targetId)) throw new ServerError('not_found', srv('table.spectatorNotFound'));
        set.add(targetId);
        rec.mutes.set(uid, set);
      } else {
        set.delete(targetId);
        if (set.size === 0) rec.mutes.delete(uid);
      }
      this.o.hub.sendToUser(uid, this.stateMsg(rec, uid));
    });
  }

  /** Katsojan bannaus: vain pöydässä istuva ihmispelaaja; kohde on katsoja (pelaajaa ei voi bannata). Ban tallennetaan kantaan. */
  ban(client: Client, tableId: string, targetId: string): Promise<void> {
    const rec = this.get(tableId);
    return rec.lock.run(async () => {
      if (rec.removed) throw new ServerError('not_found', srv('table.notFound'));
      const uid = client.user.id;
      if (this.seatOf(rec, uid) < 0) throw new ServerError('forbidden', srv('table.banOnlySeated'));
      if (targetId === uid || this.seatOf(rec, targetId) >= 0) throw new ServerError('forbidden', srv('table.cannotBan'));
      if (!rec.spectators.has(targetId)) throw new ServerError('not_found', srv('table.spectatorNotFound'));
      await this.o.store.addTableBan(rec.row.id, targetId, uid, new Date(this.o.now()).toISOString());
      rec.bans.add(targetId);
      await this.dropSpectator(rec, targetId);
      for (const set of rec.mutes.values()) set.delete(targetId);
      rec.mutes.delete(targetId);
      this.o.hub.sendToUser(targetId, { type: 'table.banned', tableId: rec.row.id, ...srvFields('table.bannedNotice') });
      this.o.hub.sendToUser(targetId, { type: 'table.state', table: this.summary(rec), mySeat: null, spectating: false });
      this.changed(rec);
    });
  }

  private async deleteWaiting(rec: TableRec): Promise<void> {
    rec.removed = true;
    this.clearIdle(rec);
    this.tables.delete(rec.row.id);
    this.recentChats.delete(rec.row.id);
    await this.o.store.deleteTable(rec.row.id);
    this.o.lobby.publishRemoved(rec.row.id);
    for (const uid of rec.spectators) {
      this.o.hub.sendToUser(uid, { type: 'error', code: 'not_found', ...srvFields('table.removed') });
    }
  }

  /**
   * VAIN KEHITYS (animaatiojono.md 3.11): vertaa asiakkaan näyttämää kättä palvelimen tilaan. Hylätään, ellei `devChecks`
   * ole päällä tai NODE_ENV=production. Vanhentunut `seq` (tila ehti edetä) vastataan `stale`-merkinnällä.
   */
  devCheck(client: Client, tableId: string, seq: number, hand: string[], reqId?: string): void {
    if (this.o.devChecks !== true || process.env.NODE_ENV === 'production') {
      throw new ServerError('bad_request', 'dev.check ei ole käytössä tällä palvelimella');
    }
    const rec = this.tables.get(tableId);
    if (!rec) throw new ServerError('not_found', 'Pöytää ei löydy');
    const seat = this.seatOf(rec, client.user.id);
    if (seat < 0) throw new ServerError('not_seated', 'Et istu tässä pöydässä');
    const session = rec.session;
    if (!session) throw new ServerError('bad_request', 'Peli ei ole käynnissä');
    const base = { type: 'dev.checkResult' as const, ...(reqId === undefined ? {} : { reqId }), tableId, seq };
    if (seq !== session.seq) return client.send({ ...base, match: true, stale: true });
    const server = session.devHand(seat);
    if (server === null) return client.send({ ...base, match: true });
    const a = [...hand].sort().join(',');
    const b = [...server].sort().join(',');
    if (a === b) return client.send({ ...base, match: true });
    this.o.logger.warn('[KP-DEV] hand mismatch', { tableId, seat, seq, client: hand, server });
    client.send({ ...base, match: false, server });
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
      onTurnChanged: (_turn, lastMover, events) => {
        this.bumpBusy(rec, events ?? []);
        this.onTurn(rec, lastMover, true, events);
      },
      currentDeadline: () => this.currentDeadline(rec),
      currentAutoMoveAt: () => (rec.forcedAt === null ? null : new Date(rec.forcedAt).toISOString()),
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
      spectatorDelay: rec.row.spectatorDelayMoves ?? 0,
      hooks: this.hooksFor(rec),
      pickBot: this.pickBot,
      now: this.o.now,
      logger: this.o.logger,
    };
  }

  private async startGame(rec: TableRec): Promise<void> {
    // Uusinnassa (nextDealer asetettu) jakaja kiertää ja siemen on aina uusi; ensimmäisessä pelissä pelin oletusjakaja.
    const dealer = rec.nextDealer;
    // devScenario: vain pöydän ensimmäinen peli; siemen ja siirtosarja tulevat skenaariosta (siirrot kirjataan event logiin).
    const plan = dealer === undefined && rec.devScenario !== undefined
      ? buildScenario(rec.devScenario, rec.module, rec.row.variantConfig, rec.row.seats)
      : undefined;
    const game: GameRow = {
      id: randomUUID(), tableId: rec.row.id,
      seed: plan?.seed ?? (dealer === undefined ? this.o.devSeeds?.[rec.row.gameType] : undefined) ?? newSeed(), engineVersion: ENGINE_VERSION,
      startedAt: new Date(this.o.now()).toISOString(), endedAt: null, result: null,
      ...(dealer === undefined ? {} : { dealer }),
    };
    const session = GameSession.start(this.makeSession(rec, game));
    await this.o.store.updateTableStatus(rec.row.id, 'playing');
    await this.o.store.createGame(game);
    if (plan) await session.preplay(plan.moves);
    rec.row.status = 'playing';
    rec.currentDealer = dealer;
    rec.nextDealer = undefined;
    this.clearIdle(rec);
    rec.session = session;
    rec.animBusyUntil = this.o.clock.now();
    this.changed(rec);
    this.onTurn(rec, null, true);
    this.sendAllViews(rec);
  }

  private sendAllViews(rec: TableRec): void {
    if (!rec.session) return;
    for (let i = 0; i < rec.slots.length; i++) if (rec.slots[i].user) rec.session.sendView(rec.row.id, i);
    if (rec.spectators.size > 0) rec.session.sendView(rec.row.id, 'spectator');
  }

  private async finishTable(rec: TableRec): Promise<void> {
    rec.row.status = 'finished';
    for (const seat of [...rec.turns.keys()]) this.clearTurn(rec, seat);
    this.clearForced(rec);
    await this.o.store.updateTableStatus(rec.row.id, 'finished');
    this.changed(rec);
    this.scheduleRemoval(rec);
  }

  private clearIdle(rec: TableRec): void {
    if (rec.idleTimer !== null) this.o.clock.clearTimeout(rec.idleTimer);
    rec.idleTimer = null;
  }

  private hasConnectedHuman(rec: TableRec): boolean {
    return rec.slots.some((s) => s.user !== null && this.o.hub.isConnected(s.user.id));
  }

  /** Odottavan pöydän TTL: käynnistyy kun kukaan istuva ihminen ei ole yhteydessä, peruuntuu kun joku on. */
  private updateIdle(rec: TableRec): void {
    if (this.closed || rec.removed || rec.row.status !== 'waiting') return this.clearIdle(rec);
    if (this.hasConnectedHuman(rec)) return this.clearIdle(rec);
    if (rec.idleTimer !== null) return;
    rec.idleTimer = this.o.clock.setTimeout(() => {
      rec.idleTimer = null;
      if (this.closed || rec.removed || rec.row.status !== 'waiting' || this.hasConnectedHuman(rec)) return;
      void rec.lock
        .run(async () => {
          if (rec.removed || rec.row.status !== 'waiting' || this.hasConnectedHuman(rec)) return;
          await this.deleteWaiting(rec);
        })
        .catch((e) => this.o.logger.error('Odottavan pöydän poisto epäonnistui', e));
    }, this.limits.waitingTableTtlMs);
  }

  private scheduleRemoval(rec: TableRec): void {
    if (this.closed || rec.removeTimer) return;
    rec.removeTimer = setTimeout(() => {
      rec.removeTimer = null;
      void rec.lock
        .run(async () => {
          if (this.closed || rec.removed || rec.row.status !== 'finished') return;
          if (this.hasConnectedHuman(rec)) {
            // Istuja on vielä paikalla: pöytä poistuu lobbystä mutta pysyy muistissa uutta peliä varten.
            rec.hidden = true;
            this.o.lobby.publishRemoved(rec.row.id);
          } else this.removeFinished(rec);
        })
        .catch((e) => this.o.logger.error('Päättyneen pöydän poisto epäonnistui', e));
    }, this.o.finishedLingerMs);
    rec.removeTimer.unref?.();
  }

  /**
   * Ajoittaa bottien siirrot. Vuoropaikat pelaavat normaalisti; vuoron ulkopuolinen (epäilyoikeutettu)
   * botti ei koskaan pelaa pakotetusti vaan päättää todennäköisyysheuristiikalla epäileekö (botChallenge).
   * Epäilijät ajastetaan ennen vuorossa olevaa, jotta epäily ehtii ennen kuin ikkuna sulkeutuu.
   */
  private scheduleBots(rec: TableRec): void {
    if (this.closed || !rec.session) return;
    const animated = this.animated();
    const session = rec.session;
    const turn = session.turnSeats();
    const seats = session.activeSeats();
    for (const seat of [...seats.filter((x) => !turn.includes(x)), ...seats.filter((x) => turn.includes(x))]) {
      if (!this.botPlays(rec, seat)) continue;
      const pending = rec.botPending.get(seat);
      if (pending) {
        // Animoitu tahti: ajastin on laskettu tietylle tilalle; uusi tila (seq) laskee sen uudelleen.
        if (!animated || pending.seq === session.seq) continue;
        pending.cancel();
      }
      const onTurn = turn.includes(seat);
      if (!onTurn && !session.canBotChallenge(seat)) continue;
      const seq = session.seq;
      const fire = (): void => {
        rec.botPending.delete(seat);
        if (this.closed || rec.session !== session || !this.botPlays(rec, seat)) return;
        if (animated && session.seq !== seq) return;
        // Päätös lähetyshetkellä: vuoro on voinut siirtyä ajastuksen jälkeen. Animoidussa tahdissa siirto pudotetaan,
        // jos jonossa edellä oleva siirto (samalla hetkellä laukeava toinen botti) ehti muuttaa tilaa: uusi ajastus tulee onTurnista.
        const only = animated ? seq : undefined;
        const run = session.turnSeats().includes(seat) ? session.botMove(seat, only) : session.botChallenge(seat, only);
        run.catch((e) => {
          if (!this.closed) this.o.logger.error('Botin siirto epäonnistui', e);
        });
      };
      let cancel: () => void;
      if (animated) {
        const delay = Math.max(0, rec.animBusyUntil + this.thinkMs(rec, seq, seat) - this.o.clock.now());
        const handle = this.o.clock.setTimeout(fire, delay);
        cancel = () => {
          this.o.clock.clearTimeout(handle);
          rec.botPending.delete(seat);
          rec.botTimers.delete(cancel);
        };
      } else {
        const timer = setTimeout(fire, this.o.botDelayMs + Math.floor(Math.random() * (this.o.botDelayJitterMs ?? 0)));
        timer.unref?.();
        cancel = () => {
          clearTimeout(timer);
          rec.botPending.delete(seat);
          rec.botTimers.delete(cancel);
        };
      }
      rec.botPending.set(seat, { seq, cancel });
      rec.botTimers.add(cancel);
    }
  }

  private animated(): boolean {
    return (this.o.botPacing ?? 'fixed') === 'animated';
  }

  private thinkMs(rec: TableRec, seq: number, seat: number): number {
    const k = { tableId: rec.row.id, seq, seat };
    return this.o.botThinkMs ? this.o.botThinkMs(k) : defaultThinkMs(k);
  }

  /** Kasvattaa animaatiomallin loppuhetkeä siirron tapahtumilla (animaatiojono.md 4.1). */
  private bumpBusy(rec: TableRec, events: readonly GameEvent[]): void {
    const ms = estimateStepMs(events, { game: rec.row.gameType, numPlayers: rec.row.seats });
    rec.animBusyUntil = Math.max(rec.animBusyUntil, this.o.clock.now()) + ms;
  }

  /** Pelaako botti paikkaa (oikea botti tai autopilot). */
  private botPlays(rec: TableRec, seat: number): boolean {
    return (rec.slots[seat]?.isBot ?? false) || rec.autopilot.has(seat);
  }

  // ---------- Vuoroaika, muistutus ja push (2.5) ----------

  private currentDeadline(rec: TableRec): string | null {
    let min: number | null = null;
    for (const t of rec.turns.values()) if (t.deadline !== null && (min === null || t.deadline < min)) min = t.deadline;
    return min === null ? null : new Date(min).toISOString();
  }

  private clearTurn(rec: TableRec, seat: number): void {
    const t = rec.turns.get(seat);
    if (!t) return;
    if (t.remind !== null) this.o.clock.clearTimeout(t.remind);
    if (t.expire !== null) this.o.clock.clearTimeout(t.expire);
    rec.turns.delete(seat);
  }

  /**
   * Vuoro vaihtui (siirron jälkeen, pelin alussa tai restoren jälkeen): päivittää vuoroajat,
   * lähettää vuoroilmoituksen ja ajoittaa botit. `notify` = false restoressa (ei pushia uudelleenkäynnistyksessä).
   */
  private onTurn(rec: TableRec, lastMover: number | null, notify: boolean, events: GameEvent[] = []): void {
    if (this.closed || !rec.session) return;
    // Vuoroajat, muistutukset, push ja aikakatkaisu koskevat vain vuoropaikkoja (turnSeats); vuoron
    // ulkopuolinen epäilijä (valepaska) ei saa ajastinta eikä häntä pakoteta siirtoon.
    const active = rec.session.turnSeats();
    const seq = rec.session.seq;
    for (const seat of [...rec.turns.keys()]) {
      if (!active.includes(seat) || seat === lastMover) this.clearTurn(rec, seat);
    }
    for (const seat of active) {
      const slot = rec.slots[seat];
      if (!slot?.user || this.botPlays(rec, seat)) continue;
      const existing = rec.turns.get(seat);
      if (existing) {
        // Vuoro säilyi (esim. vuoron ulkopuolinen väärä epäily): määräaika jatkuu, mutta pakotettu siirto kohdistuu tuoreeseen tilaan.
        existing.seq = seq;
        continue;
      }
      this.startTurn(rec, seat, seq, notify);
    }
    this.scheduleBots(rec);
    this.scheduleAutoMove(rec);
    this.scheduleForcedMove(rec, events);
  }

  /**
   * Moduulin autoMove-vihje (valepaska: ilmoitettu kaato hyväksytään itsestään, ellei kukaan epäile):
   * ajastin käynnistyy kun vihje ilmestyy ja nollautuu kun tila (seq) muuttuu. Siirto kulkee session jonon
   * ja event login kautta; vanhentunut ajastin ei tee mitään (seq-tarkistus).
   */
  private scheduleAutoMove(rec: TableRec): void {
    const session = rec.session;
    if (!session) return;
    const hint = session.autoMoveHint();
    if (rec.autoTimer !== null && (!hint || rec.autoSeq !== session.seq)) {
      this.o.clock.clearTimeout(rec.autoTimer);
      rec.autoTimer = null;
    }
    if (!hint || rec.autoTimer !== null) return;
    const seq = session.seq;
    rec.autoSeq = seq;
    rec.autoTimer = this.o.clock.setTimeout(() => {
      rec.autoTimer = null;
      if (this.closed || rec.session !== session) return;
      session.autoMove(seq).catch((e) => {
        if (!this.closed) this.o.logger.error('Automaattinen siirto epäonnistui', e);
      });
    }, this.animated() ? Math.max(0, rec.animBusyUntil + (this.o.autoMoveDelayMs ?? hint.delayMs) - this.o.clock.now()) : this.o.autoMoveDelayMs ?? hint.delayMs);
  }

  private clearForced(rec: TableRec): void {
    if (rec.forcedTimer !== null) this.o.clock.clearTimeout(rec.forcedTimer);
    rec.forcedTimer = null;
    rec.forcedAt = null;
    rec.forcedSeq = -1;
  }

  /**
   * Pakkosiirto (SPEC §10): jos vuorossa olevan IHMISpaikan ainoa laillinen siirto on nosto, palvelin pelaa sen
   * animBusyUntil + forcedDelayMs kuluttua (estimateStepMs tapahtumista). Uusi tila (seq)
   * peruuttaa ajastimen; saman tilan uudelleenarviointi (uudelleenyhdistys) säilyttää sen. Botit/autopilot
   * pelaavat omalla ajastimellaan eikä niille ajasteta tätä (ei tuplasiirtoa).
   */
  private scheduleForcedMove(rec: TableRec, _events: GameEvent[]): void {
    const session = rec.session;
    if (!session || this.closed) return this.clearForced(rec);
    const forced = session.forcedMoveHint();
    const human = forced !== null && !!rec.slots[forced.seat]?.user && !this.botPlays(rec, forced.seat);
    if (!forced || !human) return this.clearForced(rec);
    if (rec.forcedTimer !== null && rec.forcedSeq === session.seq) return;
    this.clearForced(rec);
    const seq = session.seq;
    const ms = Math.max(0, rec.animBusyUntil + forcedDelayMs(forced.move.type) - this.o.clock.now());
    rec.forcedSeq = seq;
    rec.forcedAt = this.o.clock.now() + ms;
    rec.forcedTimer = this.o.clock.setTimeout(() => {
      rec.forcedTimer = null;
      rec.forcedAt = null;
      if (this.closed || rec.session !== session || session.seq !== seq) return;
      session.forcedMove(seq).catch((e) => {
        if (!this.closed) this.o.logger.error('Pakkosiirto epäonnistui', e);
      });
    }, ms);
  }

  private startTurn(rec: TableRec, seat: number, seq: number, notify: boolean): void {
    const t: TurnRec = { seq, deadline: null, remind: null, expire: null, pushed: new Set() };
    rec.turns.set(seat, t);
    const sec = rec.row.turnTimeoutSec;
    if (sec > 0) {
      const ms = sec * 1000;
      // Animoitu tahti: määräaika alkaa vasta animaation päätyttyä, ettei animaatio syö pelaajan aikaa.
      const lead = this.animated() ? Math.max(0, rec.animBusyUntil - this.o.clock.now()) : 0;
      t.deadline = this.o.clock.now() + lead + ms;
      t.remind = this.o.clock.setTimeout(() => this.onRemind(rec, seat, t), lead + Math.floor(ms / 2));
      t.expire = this.o.clock.setTimeout(() => this.onExpire(rec, seat, t), lead + ms);
    }
    if (notify) this.pushTurn(rec, seat, t, 'turn');
  }

  private onRemind(rec: TableRec, seat: number, t: TurnRec): void {
    if (this.closed || rec.turns.get(seat) !== t) return;
    t.remind = null;
    const uid = rec.slots[seat]?.user?.id;
    if (uid) {
      this.o.hub.sendToUser(uid, {
        type: 'table.notice', tableId: rec.row.id, kind: 'turn_reminder', seat,
        ...srvFields('notice.turnReminder'),
      });
    }
    this.pushTurn(rec, seat, t, 'turn_reminder');
  }

  /** Aikarajan umpeutuessa palvelin pelaa siirron bottilogiikalla; 3 peräkkäisen jälkeen autopilot. */
  private onExpire(rec: TableRec, seat: number, t: TurnRec): void {
    if (this.closed || rec.turns.get(seat) !== t || !rec.session) return;
    this.clearTurn(rec, seat);
    const uid = rec.slots[seat]?.user?.id;
    const count = (rec.timeouts.get(seat) ?? 0) + 1;
    rec.timeouts.set(seat, count);
    if (uid) {
      this.o.hub.sendToUser(uid, {
        type: 'table.notice', tableId: rec.row.id, kind: 'turn_timeout', seat,
        ...srvFields('notice.turnTimeout'),
      });
    }
    if (count >= AUTOPILOT_AFTER_TIMEOUTS && !rec.autopilot.has(seat)) {
      rec.autopilot.add(seat);
      if (uid) {
        this.o.hub.sendToUser(uid, {
          type: 'table.notice', tableId: rec.row.id, kind: 'autopilot_on', seat,
          ...srvFields('notice.autopilotOn'),
        });
      }
      this.changed(rec);
    }
    rec.session.botMove(seat, t.seq).catch((e) => {
      if (!this.closed) this.o.logger.error('Aikakatkaisusiirto epäonnistui', e);
    });
  }

  /** Lähettää vuoro-/muistutuspushin, jos käyttäjä ei ole WS-yhteydessä; max 1 / laji / vuoro. */
  private pushTurn(rec: TableRec, seat: number, t: TurnRec, kind: 'turn' | 'turn_reminder'): void {
    const user = rec.slots[seat]?.user;
    const game = rec.session?.game;
    if (!user || !game || t.pushed.has(kind) || this.o.hub.isConnected(user.id)) return;
    t.pushed.add(kind);
    const base = { deepLink: deepLinkFor(rec.row.id), tableId: rec.row.id, kind };
    // Teksti tokenin kielellä (rekisteröinnissä annettu; oletus fi), pelin nimi samalla kielellä.
    const messageFor = (lang: 'fi' | 'en'): PushMessage => ({
      body: pushText(kind, lang === 'en' ? rec.module.nameEn : rec.module.name, rec.number, lang),
      ...base,
    });
    void (async () => {
      const tokens = await this.o.store.getPushTokens(user.id);
      if (tokens.length === 0) return;
      await this.o.store.addNotification({
        id: randomUUID(), userId: user.id, gameId: game.id, kind, sentAt: new Date(this.o.now()).toISOString(),
      });
      for (const token of tokens) {
        const r = await this.o.push.send(token, messageFor(token.lang === 'en' ? 'en' : 'fi'));
        if (r === 'invalid') await this.o.store.deletePushToken(user.id, token.token);
      }
    })().catch((e) => this.o.logger.error('Push-lähetys epäonnistui', e));
  }

  async move(client: Client, tableId: string, move: BaseMove, seq: number): Promise<void> {
    const rec = this.get(tableId);
    const seat = this.seatOf(rec, client.user.id);
    if (seat < 0) throw new ServerError('not_seated', srv('table.notSeatedHere'));
    if (!rec.session) throw new ServerError('conflict', srv('table.notStarted'));
    // Oma siirto nollaa aikakatkaisulaskurin ja palauttaa paikan autopilotilta.
    const wasAuto = rec.autopilot.delete(seat);
    const prevTimeouts = rec.timeouts.get(seat);
    rec.timeouts.delete(seat);
    try {
      await rec.session.applyMove(seat, move, seq);
    } catch (e) {
      if (wasAuto) rec.autopilot.add(seat);
      if (prevTimeouts !== undefined && !rec.timeouts.has(seat)) rec.timeouts.set(seat, prevTimeouts);
      throw e;
    }
    if (wasAuto) this.autopilotOff(rec, seat, client.user.id);
  }

  private autopilotOff(rec: TableRec, seat: number, uid: string): void {
    this.o.hub.sendToUser(uid, {
      type: 'table.notice', tableId: rec.row.id, kind: 'autopilot_off', seat, ...srvFields('notice.autopilotOff'),
    });
    this.changed(rec);
  }

  resync(client: Client, tableId: string): void {
    const rec = this.get(tableId);
    const uid = client.user.id;
    const seat = this.seatOf(rec, uid);
    if (seat < 0 && !rec.spectators.has(uid)) throw new ServerError('not_seated', srv('table.notAtNorWatching'));
    client.send(this.stateMsg(rec, uid));
    if (rec.session) client.send(rec.session.viewMessage(rec.row.id, seat >= 0 ? seat : 'spectator'));
  }

  /** Chat: sanasuodatus palvelimella; viestiä ei jaeta vastaanottajille, jotka ovat estäneet lähettäjän. (Chatia ei tallenneta, joten historiaa ei lähetetä liittyessä.) */
  async chat(client: Client, tableId: string, text: string): Promise<void> {
    const rec = this.get(tableId);
    const uid = client.user.id;
    if (this.seatOf(rec, uid) < 0 && !rec.spectators.has(uid)) throw new ServerError('not_seated', srv('table.notAtTable'));
    const clean = text.trim();
    if (clean.length < 1 || clean.length > MAX_CHAT_LENGTH || /[\p{Cc}]/u.test(clean)) {
      throw new ServerError('bad_request', srv('chat.invalid'));
    }
    const shown = filterChat(clean);
    const msg: ServerMessage = {
      type: 'chat.message', tableId, from: toSummary(client.user), text: shown, at: new Date(this.o.now()).toISOString(),
    };
    const recipients = new Set<string>();
    for (const p of this.participants(rec)) {
      if (p !== uid && rec.mutes.get(p)?.has(uid)) continue;
      if (p !== uid && this.o.blocks && (await this.o.blocks.isBlocked(p, uid))) continue;
      recipients.add(p);
      this.o.hub.sendToUser(p, msg);
    }
    recipients.add(uid);
    const t = this.o.now();
    const list = (this.recentChats.get(tableId) ?? []).filter((e) => t - e.at < CHAT_KEEP_MS);
    list.push({ fromId: uid, original: clean, shown, at: t, recipients });
    if (list.length > CHAT_KEEP_COUNT) list.splice(0, list.length - CHAT_KEEP_COUNT);
    if (!rec.removed) this.recentChats.set(tableId, list);
  }

  /** Ilmiantojen varmistus: löytää tunnin sisällä välitetyn viestin lähettäjän ja näytetyn (suodatetun) tekstin perusteella,
   *  uusin ensin. Vain jos `reporterId` oli viestin vastaanottaja (tai lähettäjä). Palauttaa alkuperäisen, suodattamattoman tekstin. */
  findRecentChat(tableId: string, fromUserId: string, shownText: string, reporterId: string): { original: string; at: number } | undefined {
    const list = this.recentChats.get(tableId);
    if (!list) return undefined;
    const want = shownText.trim();
    const t = this.o.now();
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i]!;
      if (t - e.at >= CHAT_KEEP_MS) break;
      if (e.fromId === fromUserId && e.shown === want && e.recipients.has(reporterId)) return { original: e.original, at: e.at };
    }
    return undefined;
  }

  // ---------- Yhteydet ----------

  /** Uudelleenyhdistys: table.state + game.view jokaisesta pöydästä, jossa käyttäjä istuu. */
  onConnect(client: Client, first: boolean): void {
    for (const rec of this.tables.values()) {
      const seat = this.seatOf(rec, client.user.id);
      if (seat < 0) continue;
      if (rec.autopilot.delete(seat)) {
        // Uudelleenyhdistys palauttaa paikan pelaajalle.
        rec.timeouts.delete(seat);
        this.autopilotOff(rec, seat, client.user.id);
        if (rec.session && !rec.session.finished) this.onTurn(rec, null, false);
      }
      this.updateIdle(rec);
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
        this.updateIdle(rec);
        if (rec.hidden && rec.row.status === 'finished' && !this.hasConnectedHuman(rec)) {
          void rec.lock
            .run(async () => {
              if (rec.hidden && rec.row.status === 'finished' && !this.hasConnectedHuman(rec)) this.removeFinished(rec);
            })
            .catch((e) => this.o.logger.error('Päättyneen pöydän poisto epäonnistui', e));
          continue;
        }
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
      // Myöhemmin lisätyt asetukset: vanhat tallennetut configit saavat entisen käytöksen (replay-turva).
      if (module.legacyConfigDefaults) {
        for (const [k, v] of Object.entries(module.legacyConfigDefaults)) {
          if (!Object.hasOwn(row.variantConfig, k)) row.variantConfig = { ...row.variantConfig, [k]: v };
        }
      }
      const seatRows = seatsByTable.get(row.id) ?? [];
      const slots: Slot[] = Array.from({ length: row.seats }, (_, i) => {
        const s = seatRows.find((r) => r.index === i);
        return { user: s?.userId ? (users.get(s.userId) ?? null) : null, isBot: s?.isBot ?? false };
      });
      const rec = this.makeRec(row, module, slots);
      for (const id of await store.getTableBans(row.id)) rec.bans.add(id);
      // Bottien hahmot tallennetusta; vanhoille riveille (ei hahmoa) valitaan ja tallennetaan nyt.
      for (const sr of seatRows) if (sr.isBot && sr.vacated && sr.index < slots.length) rec.vacated.add(sr.index);
      for (const sr of seatRows) if (sr.isBot && sr.botAvatarId && sr.index < slots.length) rec.botAvatars.set(sr.index, sr.botAvatarId);
      for (const sr of seatRows) {
        if (!sr.isBot || sr.botAvatarId || sr.index >= slots.length) continue;
        const botAvatarId = this.pickAvatar(rec, sr.index);
        rec.botAvatars.set(sr.index, botAvatarId);
        await store.setSeat({ ...sr, botAvatarId });
      }
      if (row.status === 'playing') {
        try {
          const games = await store.getGamesByTable(row.id);
          const game = games.filter((g) => g.endedAt === null).at(-1);
          if (!game) throw new Error('keskeneräistä peliä ei löydy');
          rec.currentDealer = game.dealer;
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
      this.updateIdle(rec);
      rec.animBusyUntil = this.o.clock.now();
      if (rec.session && !rec.session.finished) this.onTurn(rec, null, false);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const rec of this.tables.values()) {
      for (const cancel of [...rec.botTimers]) cancel();
      for (const seat of [...rec.turns.keys()]) this.clearTurn(rec, seat);
      if (rec.removeTimer) clearTimeout(rec.removeTimer);
      if (rec.autoTimer !== null) this.o.clock.clearTimeout(rec.autoTimer);
      rec.autoTimer = null;
      this.clearForced(rec);
      this.clearIdle(rec);
      rec.botTimers.clear();
    }
    for (const rec of this.tables.values()) {
      await rec.session?.idle().catch(() => undefined);
      await rec.lock.run(() => undefined).catch(() => undefined);
    }
  }
}
