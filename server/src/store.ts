// Tallennuskerros. `Store` on asynkroninen rajapinta, jotta Postgres/Supabase-toteutus
// voidaan lisätä myöhemmin ilman kutsujien muutoksia. SqliteStore on kehitys- ja testitoteutus.

import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import type { GameResult } from '@korttipeli/engine';
import { openToken, sealToken, TokenCipher } from './token-crypto.ts';

export interface UserRow {
  id: string;
  displayName: string;
  avatarId: string;
  authProvider: string;
  externalId: string | null;
  createdAt: string;
}

export interface SessionRow {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface TableRow {
  id: string;
  gameType: string;
  variantConfig: Record<string, unknown>;
  seats: number;
  visibility: 'public' | 'private';
  status: 'waiting' | 'playing' | 'finished';
  createdBy: string;
  turnTimeoutSec: number;
  /** Katsojaviive siirtoina (puuttuu = 0). */
  spectatorDelayMoves?: number;
  /** Lyöntipakan tutkiminen viuhkana (puuttuu/null = pelin oletus). */
  pileInspect?: boolean;
  createdAt: string;
}

export interface SeatRow {
  tableId: string;
  index: number;
  userId: string | null;
  isBot: boolean;
  /** Bottipaikan hahmo (pysyvä; puuttuu/null = ei valittu vielä tai ihmispaikka). */
  botAvatarId?: string | null;
  /** Ihminen jätti paikan kesken pelin ja bottikorvike vapautuu uusinnassa (puuttuu = false). */
  vacated?: boolean;
}

export interface GameRow {
  id: string;
  tableId: string;
  seed: string;
  engineVersion: string;
  startedAt: string;
  endedAt: string | null;
  result: GameResult | null;
  /** Ensimmäisen jaon jakaja (paikka), kun peli on uusinta samassa pöydässä; puuttuu = pelin oletusjakaja. Osa replayta. */
  dealer?: number;
}

export interface MoveRow {
  gameId: string;
  seq: number;
  seatIndex: number;
  payload: unknown;
  createdAt: string;
}

export interface PushTokenRow {
  userId: string;
  platform: 'apns' | 'webpush';
  token: string;
  environment: string | null;
  /** Push-ilmoitusten kieli (rekisteröinnissä); puuttuu/null = fi. */
  lang?: 'fi' | 'en' | null;
  createdAt: string;
}

export interface NotificationRow {
  id: string;
  userId: string;
  gameId: string | null;
  kind: string;
  sentAt: string;
}

/** Kiinteä käyttäjärivi (schema), jolle poistettujen tilien chat-ilmoitusten tunnisteet anonymisoidaan. */
export const DELETED_USER_ID = 'deleted';

export interface ReportRow {
  id: string;
  reporterId: string;
  reportedUserId: string;
  tableId: string;
  /** Ilmoitetun viestin teksti ilmoitushetkellä. */
  messageText: string;
  reason: string;
  createdAt: string;
}

export interface Store {
  // users & sessions
  createUser(user: UserRow): Promise<void>;
  getUser(id: string): Promise<UserRow | null>;
  /** Palauttaa käyttäjän (auth_provider, external_id):llä tai luo `candidate`n (atomisesti; kilpailutilanteessa voittajan rivi). */
  findOrCreateExternalUser(candidate: UserRow): Promise<UserRow>;
  getUsers(ids: string[]): Promise<UserRow[]>;
  createSession(session: SessionRow): Promise<void>;
  getSession(id: string): Promise<SessionRow | null>;
  deleteSession(id: string): Promise<void>;
  /** Poistaa vanhentuneet sessiot (`expires_at` <= nyt); palauttaa poistettujen määrän. */
  purgeExpiredSessions(nowMs: number): Promise<number>;
  /**
   * Tilin poisto: poistaa sessiot, push-tokenit, push-ilmoitusloki (notifications), estot ja katsojarivit sekä
   * anonymisoi käyttäjärivin (näyttönimi `anonymizedName`, ulkoinen tunniste pois, `auth_provider` = 'deleted').
   * Rivi jää, jotta päättyneiden pelien paikat/event logit ja uusinnat säilyvät. Chat-ilmoitukset (reports)
   * säilyvät, mutta käyttäjän tunniste niissä (ilmoittaja/ilmoitettu) vaihdetaan `DELETED_USER_ID`:ksi.
   * Ei kosketa pöytäpaikkoihin (TableManager hoitaa).
   */
  deleteAccount(userId: string, anonymizedName: string): Promise<void>;
  /** Poistaa chat-ilmoitukset, joiden `created_at` < `cutoffIso`; palauttaa poistettujen määrän. */
  purgeOldReports(cutoffIso: string): Promise<number>;
  /** Sign in with Apple -refresh token (tunnuksen mitätöintiä varten tilin poistossa). Yksi per käyttäjä; uusi korvaa vanhan. */
  saveAppleToken(userId: string, clientId: string, refreshToken: string, createdAt: string): Promise<void>;
  /** Heittää, jos tallennettua tokenia ei voi purkaa (väärä avain / muokattu data); kutsuja kirjaa ja jatkaa. */
  getAppleToken(userId: string): Promise<{ clientId: string; refreshToken: string } | null>;
  // tables & seats
  insertTable(table: TableRow, seats: SeatRow[]): Promise<void>;
  updateTableStatus(tableId: string, status: TableRow['status']): Promise<void>;
  deleteTable(tableId: string): Promise<void>;
  /** Taulut annetuilla tiloilla. */
  listTables(statuses: TableRow['status'][]): Promise<TableRow[]>;
  getTable(tableId: string): Promise<TableRow | null>;
  getSeats(tableId: string): Promise<SeatRow[]>;
  setSeat(seat: SeatRow): Promise<void>;
  // games & moves
  createGame(game: GameRow): Promise<void>;
  finishGame(gameId: string, endedAt: string, result: GameResult): Promise<void>;
  getGamesByTable(tableId: string): Promise<GameRow[]>;
  /** Heittää, jos (gameId, seq) on jo olemassa. */
  appendMove(move: MoveRow): Promise<void>;
  getMoves(gameId: string): Promise<MoveRow[]>;
  // spectators
  addSpectator(tableId: string, userId: string, joinedAt: string): Promise<void>;
  removeSpectator(tableId: string, userId: string): Promise<void>;
  getSpectators(tableId: string): Promise<string[]>;
  clearSpectators(): Promise<void>;
  // push & notifications (2.5)
  upsertPushToken(token: PushTokenRow): Promise<void>;
  getPushTokens(userId: string): Promise<PushTokenRow[]>;
  deletePushToken(userId: string, token: string): Promise<void>;
  /** Poistaa saman tokenin kaikilta muilta käyttäjiltä (yksi laite = viimeisin käyttäjä). */
  deletePushTokenFromOthers(token: string, exceptUserId: string): Promise<void>;
  addNotification(n: NotificationRow): Promise<void>;
  getNotifications(userId: string): Promise<NotificationRow[]>;
  // chat-moderointi (App Store 1.2)
  /** Idempotentti: toinen esto samalle parille ei muuta mitään. */
  addBlock(blockerId: string, blockedId: string, createdAt: string): Promise<void>;
  removeBlock(blockerId: string, blockedId: string): Promise<void>;
  /** Käyttäjän estämät käyttäjät (vanhin esto ensin). */
  getBlockedIds(blockerId: string): Promise<string[]>;
  addReport(report: ReportRow): Promise<void>;
  /** Ilmoitukset vanhimmasta (operaattorin tarkistukseen ja testeihin). */
  getReports(): Promise<ReportRow[]>;
  // pöytäkohtaiset bannit (katsojan poisto pöydästä); säilyvät uudelleenkäynnistyksessä, poistuvat pöydän mukana
  /** Idempotentti. */
  addTableBan(tableId: string, userId: string, bannedBy: string, createdAt: string): Promise<void>;
  /** Pöydästä bannatut käyttäjät (vanhin ensin). */
  getTableBans(tableId: string): Promise<string[]>;
  /** Isännän vaihto odottavassa pöydässä (`tables.created_by`). */
  setTableCreator(tableId: string, userId: string): Promise<void>;
  close(): Promise<void>;
}

type Params = (string | number | null)[];

export class SqliteStore implements Store {
  private db: DatabaseSync;
  private cipher?: TokenCipher;

  /** `tokenCipher`: Applen refresh tokenit salataan levossa; ilman sitä ne tallennetaan selväkielisinä (vain testit/kehitys). */
  constructor(path: string = ':memory:', opts: { tokenCipher?: TokenCipher } = {}) {
    this.cipher = opts.tokenCipher;
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys = ON');
    if (path !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
    // Kevyt migraatio: sarake lisätty vaiheessa 2.4 (vanhoissa tietokannoissa puuttuu).
    const cols = this.db.prepare('PRAGMA table_info(tables)').all() as { name: string }[];
    if (!cols.some((c) => c.name === 'spectator_delay_moves')) {
      this.db.exec('ALTER TABLE tables ADD COLUMN spectator_delay_moves INTEGER NOT NULL DEFAULT 0');
    }
    // Lyöntipakan viuhka (pöytäasetus): NULL = pelin oletus (vanhat pöydät).
    if (!cols.some((c) => c.name === 'pile_inspect')) {
      this.db.exec('ALTER TABLE tables ADD COLUMN pile_inspect INTEGER');
    }
    // Bottipaikan pysyvä hahmo (lisätty tiliposton yhteydessä).
    const seatCols = this.db.prepare('PRAGMA table_info(seats)').all() as { name: string }[];
    if (!seatCols.some((c) => c.name === 'bot_avatar')) {
      this.db.exec('ALTER TABLE seats ADD COLUMN bot_avatar TEXT');
    }
    // Kesken pelin jätetty paikka säilyy uudelleenkäynnistyksen yli (uusinta vapauttaa sen).
    if (!seatCols.some((c) => c.name === 'vacated')) {
      this.db.exec('ALTER TABLE seats ADD COLUMN vacated INTEGER NOT NULL DEFAULT 0');
    }
    // Uusinnan jakaja (lisätty Uusi peli -toiminnon yhteydessä).
    const gameCols = this.db.prepare('PRAGMA table_info(games)').all() as { name: string }[];
    if (!gameCols.some((c) => c.name === 'dealer')) {
      this.db.exec('ALTER TABLE games ADD COLUMN dealer INTEGER');
    }
    // Push-ilmoitusten kieli (lisätty englannin tuen yhteydessä).
    const pushCols = this.db.prepare('PRAGMA table_info(push_tokens)').all() as { name: string }[];
    if (!pushCols.some((c) => c.name === 'lang')) {
      this.db.exec('ALTER TABLE push_tokens ADD COLUMN lang TEXT');
    }
    // Vanhat selväkieliset Apple-tokenit salataan heti avattaessa (lukeminen toimii ilman tätäkin).
    if (this.cipher) {
      for (const r of this.all('SELECT user_id, refresh_token FROM apple_tokens') as { user_id: string; refresh_token: string }[]) {
        if (!TokenCipher.isEncrypted(r.refresh_token)) {
          this.run('UPDATE apple_tokens SET refresh_token = ? WHERE user_id = ? AND refresh_token = ?', sealToken(this.cipher, r.refresh_token, r.user_id), r.user_id, r.refresh_token);
        }
      }
    }
  }

  private run(sql: string, ...params: Params): void {
    this.db.prepare(sql).run(...params);
  }
  private all(sql: string, ...params: Params): Record<string, any>[] {
    return this.db.prepare(sql).all(...params) as Record<string, any>[];
  }
  private one(sql: string, ...params: Params): Record<string, any> | null {
    return (this.db.prepare(sql).get(...params) as Record<string, any> | undefined) ?? null;
  }

  async createUser(u: UserRow): Promise<void> {
    this.run(
      'INSERT INTO users (id, display_name, avatar_id, auth_provider, external_id, created_at) VALUES (?,?,?,?,?,?)',
      u.id, u.displayName, u.avatarId, u.authProvider, u.externalId, u.createdAt,
    );
  }
  private userRow(r: Record<string, any>): UserRow {
    return {
      id: r.id, displayName: r.display_name, avatarId: r.avatar_id,
      authProvider: r.auth_provider, externalId: r.external_id, createdAt: r.created_at,
    };
  }
  async findOrCreateExternalUser(c: UserRow): Promise<UserRow> {
    this.run(
      'INSERT INTO users (id, display_name, avatar_id, auth_provider, external_id, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING',
      c.id, c.displayName, c.avatarId, c.authProvider, c.externalId, c.createdAt,
    );
    const r = this.one('SELECT * FROM users WHERE auth_provider = ? AND external_id = ?', c.authProvider, c.externalId);
    return this.userRow(r!);
  }
  async getUser(id: string): Promise<UserRow | null> {
    const r = this.one('SELECT * FROM users WHERE id = ?', id);
    return r ? this.userRow(r) : null;
  }
  async getUsers(ids: string[]): Promise<UserRow[]> {
    if (ids.length === 0) return [];
    const marks = ids.map(() => '?').join(',');
    return this.all(`SELECT * FROM users WHERE id IN (${marks})`, ...ids).map((r) => this.userRow(r));
  }

  async createSession(s: SessionRow): Promise<void> {
    this.run('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?,?,?,?)', s.id, s.userId, s.createdAt, s.expiresAt);
  }
  async getSession(id: string): Promise<SessionRow | null> {
    const r = this.one('SELECT * FROM sessions WHERE id = ?', id);
    return r ? { id: r.id, userId: r.user_id, createdAt: r.created_at, expiresAt: r.expires_at } : null;
  }
  async deleteSession(id: string): Promise<void> {
    this.run('DELETE FROM sessions WHERE id = ?', id);
  }

  async purgeExpiredSessions(nowMs: number): Promise<number> {
    const r = this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date(nowMs).toISOString());
    return Number(r.changes);
  }
  async deleteAccount(userId: string, anonymizedName: string): Promise<void> {
    this.transaction(() => {
      this.run('DELETE FROM sessions WHERE user_id = ?', userId);
      this.run('DELETE FROM apple_tokens WHERE user_id = ?', userId);
      this.run('DELETE FROM push_tokens WHERE user_id = ?', userId);
      this.run('DELETE FROM notifications WHERE user_id = ?', userId);
      this.run('DELETE FROM spectators WHERE user_id = ?', userId);
      this.run('DELETE FROM blocks WHERE blocker_id = ? OR blocked_id = ?', userId, userId);
      this.run('UPDATE reports SET reporter_id = ? WHERE reporter_id = ?', DELETED_USER_ID, userId);
      this.run('UPDATE reports SET reported_user_id = ? WHERE reported_user_id = ?', DELETED_USER_ID, userId);
      this.run("UPDATE users SET display_name = ?, auth_provider = 'deleted', external_id = NULL WHERE id = ?", anonymizedName, userId);
    });
  }
  async purgeOldReports(cutoffIso: string): Promise<number> {
    const r = this.db.prepare('DELETE FROM reports WHERE created_at < ?').run(cutoffIso);
    return Number(r.changes);
  }

  async saveAppleToken(userId: string, clientId: string, refreshToken: string, createdAt: string): Promise<void> {
    this.run('INSERT OR REPLACE INTO apple_tokens (user_id, client_id, refresh_token, created_at) VALUES (?,?,?,?)', userId, clientId, sealToken(this.cipher, refreshToken, userId), createdAt);
  }
  async getAppleToken(userId: string): Promise<{ clientId: string; refreshToken: string } | null> {
    const r = this.db.prepare('SELECT client_id, refresh_token FROM apple_tokens WHERE user_id = ?').get(userId) as { client_id: string; refresh_token: string } | undefined;
    return r ? { clientId: r.client_id, refreshToken: openToken(this.cipher, r.refresh_token, userId) } : null;
  }

  private tableRow(r: Record<string, any>): TableRow {
    return {
      id: r.id, gameType: r.game_type, variantConfig: JSON.parse(r.variant_config), seats: r.seats,
      visibility: r.visibility, status: r.status, createdBy: r.created_by,
      turnTimeoutSec: r.turn_timeout_sec, spectatorDelayMoves: r.spectator_delay_moves ?? 0,
      ...(r.pile_inspect === null || r.pile_inspect === undefined ? {} : { pileInspect: !!r.pile_inspect }), createdAt: r.created_at,
    };
  }
  private transaction(fn: () => void): void {
    this.db.exec('BEGIN');
    try {
      fn();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  async insertTable(t: TableRow, seats: SeatRow[]): Promise<void> {
    this.transaction(() => {
      this.run(
        'INSERT INTO tables (id, game_type, variant_config, seats, visibility, status, created_by, turn_timeout_sec, spectator_delay_moves, pile_inspect, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        t.id, t.gameType, JSON.stringify(t.variantConfig), t.seats, t.visibility, t.status, t.createdBy, t.turnTimeoutSec, t.spectatorDelayMoves ?? 0, t.pileInspect === undefined ? null : t.pileInspect ? 1 : 0, t.createdAt,
      );
      for (const s of seats) {
        this.run('INSERT INTO seats (table_id, idx, user_id, is_bot, bot_avatar) VALUES (?,?,?,?,?)', s.tableId, s.index, s.userId, s.isBot ? 1 : 0, s.botAvatarId ?? null);
      }
    });
  }
  async updateTableStatus(tableId: string, status: TableRow['status']): Promise<void> {
    this.run('UPDATE tables SET status = ? WHERE id = ?', status, tableId);
  }
  async deleteTable(tableId: string): Promise<void> {
    this.run('DELETE FROM tables WHERE id = ?', tableId);
  }
  async listTables(statuses: TableRow['status'][]): Promise<TableRow[]> {
    if (statuses.length === 0) return [];
    const marks = statuses.map(() => '?').join(',');
    return this.all(`SELECT * FROM tables WHERE status IN (${marks}) ORDER BY created_at, id`, ...statuses).map((r) => this.tableRow(r));
  }
  async getTable(tableId: string): Promise<TableRow | null> {
    const r = this.one('SELECT * FROM tables WHERE id = ?', tableId);
    return r ? this.tableRow(r) : null;
  }
  async getSeats(tableId: string): Promise<SeatRow[]> {
    return this.all('SELECT * FROM seats WHERE table_id = ? ORDER BY idx', tableId).map((r) => ({
      tableId: r.table_id, index: r.idx, userId: r.user_id, isBot: !!r.is_bot, botAvatarId: r.bot_avatar ?? null, vacated: !!r.vacated,
    }));
  }
  async setSeat(s: SeatRow): Promise<void> {
    this.run(
      'INSERT INTO seats (table_id, idx, user_id, is_bot, bot_avatar, vacated) VALUES (?,?,?,?,?,?) ON CONFLICT (table_id, idx) DO UPDATE SET user_id = excluded.user_id, is_bot = excluded.is_bot, bot_avatar = excluded.bot_avatar, vacated = excluded.vacated',
      s.tableId, s.index, s.userId, s.isBot ? 1 : 0, s.isBot ? (s.botAvatarId ?? null) : null, s.isBot && s.vacated ? 1 : 0,
    );
  }

  private gameRow(r: Record<string, any>): GameRow {
    return {
      id: r.id, tableId: r.table_id, seed: r.seed, engineVersion: r.engine_version,
      startedAt: r.started_at, endedAt: r.ended_at, result: r.result ? JSON.parse(r.result) : null,
      ...(r.dealer === null || r.dealer === undefined ? {} : { dealer: Number(r.dealer) }),
    };
  }
  async createGame(g: GameRow): Promise<void> {
    this.run(
      'INSERT INTO games (id, table_id, seed, engine_version, started_at, ended_at, result, dealer) VALUES (?,?,?,?,?,?,?,?)',
      g.id, g.tableId, g.seed, g.engineVersion, g.startedAt, g.endedAt, g.result ? JSON.stringify(g.result) : null, g.dealer ?? null,
    );
  }
  async finishGame(gameId: string, endedAt: string, result: GameResult): Promise<void> {
    this.run('UPDATE games SET ended_at = ?, result = ? WHERE id = ?', endedAt, JSON.stringify(result), gameId);
  }
  async getGamesByTable(tableId: string): Promise<GameRow[]> {
    return this.all('SELECT * FROM games WHERE table_id = ? ORDER BY started_at, id', tableId).map((r) => this.gameRow(r));
  }
  async appendMove(m: MoveRow): Promise<void> {
    this.run('INSERT INTO moves (game_id, seq, seat_index, payload, created_at) VALUES (?,?,?,?,?)', m.gameId, m.seq, m.seatIndex, JSON.stringify(m.payload), m.createdAt);
  }
  async getMoves(gameId: string): Promise<MoveRow[]> {
    return this.all('SELECT * FROM moves WHERE game_id = ? ORDER BY seq', gameId).map((r) => ({
      gameId: r.game_id, seq: r.seq, seatIndex: r.seat_index, payload: JSON.parse(r.payload), createdAt: r.created_at,
    }));
  }

  async addSpectator(tableId: string, userId: string, joinedAt: string): Promise<void> {
    this.run('INSERT OR IGNORE INTO spectators (table_id, user_id, joined_at) VALUES (?,?,?)', tableId, userId, joinedAt);
  }
  async removeSpectator(tableId: string, userId: string): Promise<void> {
    this.run('DELETE FROM spectators WHERE table_id = ? AND user_id = ?', tableId, userId);
  }
  async getSpectators(tableId: string): Promise<string[]> {
    return this.all('SELECT user_id FROM spectators WHERE table_id = ? ORDER BY joined_at', tableId).map((r) => r.user_id);
  }
  async clearSpectators(): Promise<void> {
    this.run('DELETE FROM spectators');
  }

  async upsertPushToken(t: PushTokenRow): Promise<void> {
    this.run(
      'INSERT INTO push_tokens (user_id, platform, token, environment, lang, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT (user_id, token) DO UPDATE SET platform = excluded.platform, environment = excluded.environment, lang = COALESCE(excluded.lang, lang)',
      t.userId, t.platform, t.token, t.environment, t.lang ?? null, t.createdAt,
    );
  }
  async deletePushToken(userId: string, token: string): Promise<void> {
    this.run('DELETE FROM push_tokens WHERE user_id = ? AND token = ?', userId, token);
  }
  async deletePushTokenFromOthers(token: string, exceptUserId: string): Promise<void> {
    this.run('DELETE FROM push_tokens WHERE token = ? AND user_id <> ?', token, exceptUserId);
  }
  async getPushTokens(userId: string): Promise<PushTokenRow[]> {
    return this.all('SELECT * FROM push_tokens WHERE user_id = ? ORDER BY created_at, token', userId).map((r) => ({
      userId: r.user_id, platform: r.platform, token: r.token, environment: r.environment, lang: r.lang === 'en' ? 'en' : r.lang === 'fi' ? 'fi' : null, createdAt: r.created_at,
    }));
  }
  async addNotification(n: NotificationRow): Promise<void> {
    this.run('INSERT INTO notifications (id, user_id, game_id, kind, sent_at) VALUES (?,?,?,?,?)', n.id, n.userId, n.gameId, n.kind, n.sentAt);
  }
  async getNotifications(userId: string): Promise<NotificationRow[]> {
    return this.all('SELECT * FROM notifications WHERE user_id = ? ORDER BY sent_at, id', userId).map((r) => ({
      id: r.id, userId: r.user_id, gameId: r.game_id, kind: r.kind, sentAt: r.sent_at,
    }));
  }

  async addBlock(blockerId: string, blockedId: string, createdAt: string): Promise<void> {
    this.run('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?,?,?)', blockerId, blockedId, createdAt);
  }
  async removeBlock(blockerId: string, blockedId: string): Promise<void> {
    this.run('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', blockerId, blockedId);
  }
  async getBlockedIds(blockerId: string): Promise<string[]> {
    return this.all('SELECT blocked_id FROM blocks WHERE blocker_id = ? ORDER BY created_at, blocked_id', blockerId).map((r) => r.blocked_id);
  }
  async addTableBan(tableId: string, userId: string, bannedBy: string, createdAt: string): Promise<void> {
    this.run('INSERT OR IGNORE INTO table_bans (table_id, user_id, banned_by, created_at) VALUES (?,?,?,?)', tableId, userId, bannedBy, createdAt);
  }
  async getTableBans(tableId: string): Promise<string[]> {
    return this.all('SELECT user_id FROM table_bans WHERE table_id = ? ORDER BY created_at, user_id', tableId).map((r) => r.user_id);
  }
  async addReport(r: ReportRow): Promise<void> {
    this.run(
      'INSERT INTO reports (id, reporter_id, reported_user_id, table_id, message_text, reason, created_at) VALUES (?,?,?,?,?,?,?)',
      r.id, r.reporterId, r.reportedUserId, r.tableId, r.messageText, r.reason, r.createdAt,
    );
  }
  async getReports(): Promise<ReportRow[]> {
    return this.all('SELECT * FROM reports ORDER BY created_at, id').map((r) => ({
      id: r.id, reporterId: r.reporter_id, reportedUserId: r.reported_user_id, tableId: r.table_id,
      messageText: r.message_text, reason: r.reason, createdAt: r.created_at,
    }));
  }
  async setTableCreator(tableId: string, userId: string): Promise<void> {
    this.run('UPDATE tables SET created_by = ? WHERE id = ?', userId, tableId);
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
