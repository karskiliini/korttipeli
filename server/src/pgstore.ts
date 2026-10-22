// PostgreSQL-toteutus Store-rajapinnalle (tuotanto, Supabase käy). Palauttaa samat arvot kuin SqliteStore.
// Aikaleimat ovat TEXT (ISO 8601) skeemassa; JSON-sarakkeet JSONB.

import { readFileSync } from 'node:fs';
import pg from 'pg';
import type { GameResult } from '@korttipeli/engine';
import { openToken, sealToken, TokenCipher } from './token-crypto.ts';
import { DELETED_USER_ID } from './store.ts';
import type {
  GameRow, MoveRow, NotificationRow, PushTokenRow, ReportRow, SeatRow, SessionRow, Store, TableRow, UserRow,
} from './store.ts';

export interface PgStoreOptions {
  /** `false`/'disable' = ei SSL; `true`/'require' = SSL + sertifikaatin tarkistus; 'no-verify' = SSL ilman tarkistusta
   *  (Supabase pooler yms.). Oletus: pg:n oma käyttäytyminen (connection stringin sslmode). */
  ssl?: boolean | 'disable' | 'require' | 'no-verify';
  /** Käytä (ja luo) tätä skeemaa; close() pudottaa sen jos `dropSchemaOnClose`. Testeille. */
  schema?: string;
  dropSchemaOnClose?: boolean;
  max?: number;
  /** Applen refresh tokenit salataan levossa tällä; ilman sitä selväkielisinä (vain testit/kehitys). */
  tokenCipher?: TokenCipher;
}

const MIGRATION_LOCK = 727401;
// Binäärinen vertailu -> sama järjestys kuin SQLitessä riippumatta kannan collationista.
const C = 'COLLATE "C"';

export class PgStore implements Store {
  private pool: pg.Pool;
  private schema?: string;
  private dropSchema: boolean;
  private cipher?: TokenCipher;

  private constructor(pool: pg.Pool, opts: PgStoreOptions) {
    this.pool = pool;
    this.schema = opts.schema;
    this.dropSchema = !!opts.dropSchemaOnClose;
    this.cipher = opts.tokenCipher;
  }

  static async open(connectionString: string, opts: PgStoreOptions = {}): Promise<PgStore> {
    let ssl: pg.PoolConfig['ssl'];
    if (opts.ssl === true || opts.ssl === 'require') ssl = true;
    else if (opts.ssl === 'no-verify') ssl = { rejectUnauthorized: false };
    else if (opts.ssl === false || opts.ssl === 'disable') ssl = false;
    if (opts.schema && !/^[a-z_][a-z0-9_]*$/.test(opts.schema)) throw new Error('virheellinen skeeman nimi');
    const config: pg.PoolConfig = { connectionString, max: opts.max ?? 10 };
    if (ssl !== undefined) config.ssl = ssl;
    if (opts.schema) config.options = `-c search_path=${opts.schema}`;
    const pool = new pg.Pool(config);
    // Joutilaan yhteyden virhe (esim. palvelin katkaisi) ei saa kaataa prosessia.
    pool.on('error', (e) => console.error('pg pool:', e.message));
    const store = new PgStore(pool, opts);
    try {
      await store.migrate();
      await store.encryptLegacyAppleTokens();
    } catch (e) {
      await pool.end().catch(() => {});
      throw e;
    }
    return store;
  }

  /** Salaa vanhat selväkieliset Apple-tokenit (idempotentti; ehdollinen UPDATE kestää rinnakkaiset käynnistykset). */
  private async encryptLegacyAppleTokens(): Promise<void> {
    if (!this.cipher) return;
    const r = await this.pool.query("SELECT user_id, refresh_token FROM apple_tokens WHERE refresh_token NOT LIKE 'v1:%'");
    for (const row of r.rows) {
      await this.pool.query('UPDATE apple_tokens SET refresh_token = $1 WHERE user_id = $2 AND refresh_token = $3', [sealToken(this.cipher, row.refresh_token, row.user_id), row.user_id, row.refresh_token]);
    }
  }

  /** Idempotentti migraatio; advisory-lukko estää rinnakkaiset käynnistykset törmäämästä. */
  private async migrate(): Promise<void> {
    const sql = readFileSync(new URL('./schema.pg.sql', import.meta.url), 'utf8');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
      if (this.schema) await client.query(`CREATE SCHEMA IF NOT EXISTS ${this.schema}`);
      await client.query(sql);
      // Migraatiot (vanhoille kannoille): ALTER TABLE ... ADD COLUMN IF NOT EXISTS.
      await client.query('ALTER TABLE tables ADD COLUMN IF NOT EXISTS pile_inspect BOOLEAN');
      await client.query('ALTER TABLE seats ADD COLUMN IF NOT EXISTS bot_avatar TEXT');
      await client.query('ALTER TABLE seats ADD COLUMN IF NOT EXISTS vacated BOOLEAN NOT NULL DEFAULT FALSE');
      await client.query('ALTER TABLE push_tokens ADD COLUMN IF NOT EXISTS lang TEXT');
      await client.query('ALTER TABLE games ADD COLUMN IF NOT EXISTS dealer INTEGER');
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  private async rows(sql: string, params: unknown[] = []): Promise<Record<string, any>[]> {
    return (await this.pool.query(sql, params)).rows;
  }
  private async one(sql: string, params: unknown[] = []): Promise<Record<string, any> | null> {
    return (await this.rows(sql, params))[0] ?? null;
  }
  private async exec(sql: string, params: unknown[] = []): Promise<void> {
    await this.pool.query(sql, params);
  }

  // users & sessions
  async createUser(u: UserRow): Promise<void> {
    await this.exec(
      'INSERT INTO users (id, display_name, avatar_id, auth_provider, external_id, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
      [u.id, u.displayName, u.avatarId, u.authProvider, u.externalId, u.createdAt],
    );
  }
  private userRow(r: Record<string, any>): UserRow {
    return {
      id: r.id, displayName: r.display_name, avatarId: r.avatar_id,
      authProvider: r.auth_provider, externalId: r.external_id, createdAt: r.created_at,
    };
  }
  async findOrCreateExternalUser(c: UserRow): Promise<UserRow> {
    await this.exec(
      'INSERT INTO users (id, display_name, avatar_id, auth_provider, external_id, created_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
      [c.id, c.displayName, c.avatarId, c.authProvider, c.externalId, c.createdAt],
    );
    const r = await this.one('SELECT * FROM users WHERE auth_provider = $1 AND external_id = $2', [c.authProvider, c.externalId]);
    return this.userRow(r!);
  }
  async getUser(id: string): Promise<UserRow | null> {
    const r = await this.one('SELECT * FROM users WHERE id = $1', [id]);
    return r ? this.userRow(r) : null;
  }
  async getUsers(ids: string[]): Promise<UserRow[]> {
    if (ids.length === 0) return [];
    return (await this.rows('SELECT * FROM users WHERE id = ANY($1::text[])', [ids])).map((r) => this.userRow(r));
  }
  async createSession(s: SessionRow): Promise<void> {
    await this.exec('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES ($1,$2,$3,$4)', [s.id, s.userId, s.createdAt, s.expiresAt]);
  }
  async getSession(id: string): Promise<SessionRow | null> {
    const r = await this.one('SELECT * FROM sessions WHERE id = $1', [id]);
    return r ? { id: r.id, userId: r.user_id, createdAt: r.created_at, expiresAt: r.expires_at } : null;
  }
  async deleteSession(id: string): Promise<void> {
    await this.exec('DELETE FROM sessions WHERE id = $1', [id]);
  }

  async purgeExpiredSessions(nowMs: number): Promise<number> {
    const r = await this.pool.query('DELETE FROM sessions WHERE expires_at <= $1', [new Date(nowMs).toISOString()]);
    return r.rowCount ?? 0;
  }
  async deleteAccount(userId: string, anonymizedName: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM apple_tokens WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM push_tokens WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM notifications WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM spectators WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM blocks WHERE blocker_id = $1 OR blocked_id = $1', [userId]);
      await client.query('UPDATE reports SET reporter_id = $1 WHERE reporter_id = $2', [DELETED_USER_ID, userId]);
      await client.query('UPDATE reports SET reported_user_id = $1 WHERE reported_user_id = $2', [DELETED_USER_ID, userId]);
      await client.query("UPDATE users SET display_name = $1, auth_provider = 'deleted', external_id = NULL WHERE id = $2", [anonymizedName, userId]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  async purgeOldReports(cutoffIso: string): Promise<number> {
    const r = await this.pool.query('DELETE FROM reports WHERE created_at < $1', [cutoffIso]);
    return r.rowCount ?? 0;
  }

  async saveAppleToken(userId: string, clientId: string, refreshToken: string, createdAt: string): Promise<void> {
    await this.pool.query(
      'INSERT INTO apple_tokens (user_id, client_id, refresh_token, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id) DO UPDATE SET client_id = EXCLUDED.client_id, refresh_token = EXCLUDED.refresh_token, created_at = EXCLUDED.created_at',
      [userId, clientId, sealToken(this.cipher, refreshToken, userId), createdAt],
    );
  }
  async getAppleToken(userId: string): Promise<{ clientId: string; refreshToken: string } | null> {
    const r = await this.pool.query('SELECT client_id, refresh_token FROM apple_tokens WHERE user_id = $1', [userId]);
    return r.rows[0] ? { clientId: r.rows[0].client_id, refreshToken: openToken(this.cipher, r.rows[0].refresh_token, userId) } : null;
  }

  // tables & seats
  private tableRow(r: Record<string, any>): TableRow {
    return {
      id: r.id, gameType: r.game_type, variantConfig: r.variant_config, seats: r.seats,
      visibility: r.visibility, status: r.status, createdBy: r.created_by,
      turnTimeoutSec: r.turn_timeout_sec, spectatorDelayMoves: r.spectator_delay_moves ?? 0,
      ...(r.pile_inspect === null || r.pile_inspect === undefined ? {} : { pileInspect: !!r.pile_inspect }), createdAt: r.created_at,
    };
  }
  async insertTable(t: TableRow, seats: SeatRow[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'INSERT INTO tables (id, game_type, variant_config, seats, visibility, status, created_by, turn_timeout_sec, spectator_delay_moves, pile_inspect, created_at) VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10,$11)',
        [t.id, t.gameType, JSON.stringify(t.variantConfig), t.seats, t.visibility, t.status, t.createdBy, t.turnTimeoutSec, t.spectatorDelayMoves ?? 0, t.pileInspect ?? null, t.createdAt],
      );
      for (const s of seats) {
        await client.query('INSERT INTO seats (table_id, idx, user_id, is_bot, bot_avatar) VALUES ($1,$2,$3,$4,$5)', [s.tableId, s.index, s.userId, s.isBot, s.botAvatarId ?? null]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  async updateTableStatus(tableId: string, status: TableRow['status']): Promise<void> {
    await this.exec('UPDATE tables SET status = $1 WHERE id = $2', [status, tableId]);
  }
  async deleteTable(tableId: string): Promise<void> {
    await this.exec('DELETE FROM tables WHERE id = $1', [tableId]);
  }
  async listTables(statuses: TableRow['status'][]): Promise<TableRow[]> {
    if (statuses.length === 0) return [];
    return (await this.rows(`SELECT * FROM tables WHERE status = ANY($1::text[]) ORDER BY created_at ${C}, id ${C}`, [statuses])).map((r) => this.tableRow(r));
  }
  async getTable(tableId: string): Promise<TableRow | null> {
    const r = await this.one('SELECT * FROM tables WHERE id = $1', [tableId]);
    return r ? this.tableRow(r) : null;
  }
  async getSeats(tableId: string): Promise<SeatRow[]> {
    return (await this.rows('SELECT * FROM seats WHERE table_id = $1 ORDER BY idx', [tableId])).map((r) => ({
      tableId: r.table_id, index: r.idx, userId: r.user_id, isBot: !!r.is_bot, botAvatarId: r.bot_avatar ?? null, vacated: !!r.vacated,
    }));
  }
  async setSeat(s: SeatRow): Promise<void> {
    await this.exec(
      'INSERT INTO seats (table_id, idx, user_id, is_bot, bot_avatar, vacated) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (table_id, idx) DO UPDATE SET user_id = EXCLUDED.user_id, is_bot = EXCLUDED.is_bot, bot_avatar = EXCLUDED.bot_avatar, vacated = EXCLUDED.vacated',
      [s.tableId, s.index, s.userId, s.isBot, s.isBot ? (s.botAvatarId ?? null) : null, s.isBot && !!s.vacated],
    );
  }

  // games & moves
  private gameRow(r: Record<string, any>): GameRow {
    return {
      id: r.id, tableId: r.table_id, seed: r.seed, engineVersion: r.engine_version,
      startedAt: r.started_at, endedAt: r.ended_at, result: (r.result ?? null) as GameResult | null,
      ...(r.dealer === null || r.dealer === undefined ? {} : { dealer: Number(r.dealer) }),
    };
  }
  async createGame(g: GameRow): Promise<void> {
    await this.exec(
      'INSERT INTO games (id, table_id, seed, engine_version, started_at, ended_at, result, dealer) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',
      [g.id, g.tableId, g.seed, g.engineVersion, g.startedAt, g.endedAt, g.result ? JSON.stringify(g.result) : null, g.dealer ?? null],
    );
  }
  async finishGame(gameId: string, endedAt: string, result: GameResult): Promise<void> {
    await this.exec('UPDATE games SET ended_at = $1, result = $2::jsonb WHERE id = $3', [endedAt, JSON.stringify(result), gameId]);
  }
  async getGamesByTable(tableId: string): Promise<GameRow[]> {
    return (await this.rows(`SELECT * FROM games WHERE table_id = $1 ORDER BY started_at ${C}, id ${C}`, [tableId])).map((r) => this.gameRow(r));
  }
  /** Yksittäinen INSERT on atominen; PK (game_id, seq) hylkää duplikaatin (virhe 23505). */
  async appendMove(m: MoveRow): Promise<void> {
    await this.exec(
      'INSERT INTO moves (game_id, seq, seat_index, payload, created_at) VALUES ($1,$2,$3,$4::jsonb,$5)',
      [m.gameId, m.seq, m.seatIndex, JSON.stringify(m.payload), m.createdAt],
    );
  }
  async getMoves(gameId: string): Promise<MoveRow[]> {
    return (await this.rows('SELECT * FROM moves WHERE game_id = $1 ORDER BY seq', [gameId])).map((r) => ({
      gameId: r.game_id, seq: r.seq, seatIndex: r.seat_index, payload: r.payload, createdAt: r.created_at,
    }));
  }

  // spectators
  async addSpectator(tableId: string, userId: string, joinedAt: string): Promise<void> {
    await this.exec('INSERT INTO spectators (table_id, user_id, joined_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [tableId, userId, joinedAt]);
  }
  async removeSpectator(tableId: string, userId: string): Promise<void> {
    await this.exec('DELETE FROM spectators WHERE table_id = $1 AND user_id = $2', [tableId, userId]);
  }
  async getSpectators(tableId: string): Promise<string[]> {
    return (await this.rows(`SELECT user_id FROM spectators WHERE table_id = $1 ORDER BY joined_at ${C}`, [tableId])).map((r) => r.user_id);
  }
  async clearSpectators(): Promise<void> {
    await this.exec('DELETE FROM spectators');
  }

  // push & notifications
  async upsertPushToken(t: PushTokenRow): Promise<void> {
    await this.exec(
      'INSERT INTO push_tokens (user_id, platform, token, environment, lang, created_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id, token) DO UPDATE SET platform = EXCLUDED.platform, environment = EXCLUDED.environment, lang = COALESCE(EXCLUDED.lang, push_tokens.lang)',
      [t.userId, t.platform, t.token, t.environment, t.lang ?? null, t.createdAt],
    );
  }
  async getPushTokens(userId: string): Promise<PushTokenRow[]> {
    return (await this.rows(`SELECT * FROM push_tokens WHERE user_id = $1 ORDER BY created_at ${C}, token ${C}`, [userId])).map((r) => ({
      userId: r.user_id, platform: r.platform, token: r.token, environment: r.environment, lang: r.lang === 'en' ? 'en' : r.lang === 'fi' ? 'fi' : null, createdAt: r.created_at,
    }));
  }
  async deletePushToken(userId: string, token: string): Promise<void> {
    await this.exec('DELETE FROM push_tokens WHERE user_id = $1 AND token = $2', [userId, token]);
  }
  async deletePushTokenFromOthers(token: string, exceptUserId: string): Promise<void> {
    await this.exec('DELETE FROM push_tokens WHERE token = $1 AND user_id <> $2', [token, exceptUserId]);
  }
  async addNotification(n: NotificationRow): Promise<void> {
    await this.exec('INSERT INTO notifications (id, user_id, game_id, kind, sent_at) VALUES ($1,$2,$3,$4,$5)', [n.id, n.userId, n.gameId, n.kind, n.sentAt]);
  }
  async getNotifications(userId: string): Promise<NotificationRow[]> {
    return (await this.rows(`SELECT * FROM notifications WHERE user_id = $1 ORDER BY sent_at ${C}, id ${C}`, [userId])).map((r) => ({
      id: r.id, userId: r.user_id, gameId: r.game_id, kind: r.kind, sentAt: r.sent_at,
    }));
  }

  // chat-moderointi
  async addBlock(blockerId: string, blockedId: string, createdAt: string): Promise<void> {
    await this.exec('INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [blockerId, blockedId, createdAt]);
  }
  async removeBlock(blockerId: string, blockedId: string): Promise<void> {
    await this.exec('DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2', [blockerId, blockedId]);
  }
  async getBlockedIds(blockerId: string): Promise<string[]> {
    return (await this.rows(`SELECT blocked_id FROM blocks WHERE blocker_id = $1 ORDER BY created_at ${C}, blocked_id ${C}`, [blockerId])).map((r) => r.blocked_id);
  }
  async addTableBan(tableId: string, userId: string, bannedBy: string, createdAt: string): Promise<void> {
    await this.exec('INSERT INTO table_bans (table_id, user_id, banned_by, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [tableId, userId, bannedBy, createdAt]);
  }
  async getTableBans(tableId: string): Promise<string[]> {
    return (await this.rows(`SELECT user_id FROM table_bans WHERE table_id = $1 ORDER BY created_at ${C}, user_id ${C}`, [tableId])).map((r) => r.user_id);
  }
  async addReport(r: ReportRow): Promise<void> {
    await this.exec(
      'INSERT INTO reports (id, reporter_id, reported_user_id, table_id, message_text, reason, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [r.id, r.reporterId, r.reportedUserId, r.tableId, r.messageText, r.reason, r.createdAt],
    );
  }
  async getReports(): Promise<ReportRow[]> {
    return (await this.rows(`SELECT * FROM reports ORDER BY created_at ${C}, id ${C}`)).map((r) => ({
      id: r.id, reporterId: r.reporter_id, reportedUserId: r.reported_user_id, tableId: r.table_id,
      messageText: r.message_text, reason: r.reason, createdAt: r.created_at,
    }));
  }
  async setTableCreator(tableId: string, userId: string): Promise<void> {
    await this.exec('UPDATE tables SET created_by = $1 WHERE id = $2', [userId, tableId]);
  }

  async close(): Promise<void> {
    if (this.dropSchema && this.schema) {
      await this.pool.query(`DROP SCHEMA IF EXISTS ${this.schema} CASCADE`).catch(() => {});
    }
    await this.pool.end();
  }
}
