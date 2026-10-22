// createServer: kokoaa HTTP + WS -palvelimen ilman globaalia tilaa (testattava).

import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { GAMES } from '@korttipeli/engine';
import { DELETED_USER_NAME, isMsgLang, srv, REPORT_REASONS, type AuthResponse, type BlocksResponse, type DeleteAccountResponse, type ReportReason, type ReportResponse, type RegisterPushRequest, type VapidPublicKeyResponse, type WsTicketResponse } from '@korttipeli/protocol';
import type { AppleSignInClient } from './apple-signin.ts';
import { AuthError, CompositeVerifier, deleteSupabaseUser, TokenAuth, toSummary, type AuthVerifier, type ExternalProvider, type VerifyInfo, type SupabaseAdminOptions } from './auth.ts';
import { consoleLogger, ServerError, srvFields, type Logger } from './errors.ts';
import { Hub } from './hub.ts';
import { gameInfos, Lobby } from './lobby.ts';
import type { Store } from './store.ts';

import { TableManager } from './tables.ts';
import { attachWebSocket } from './ws.ts';
import { resolveClock, type Clock } from './clock.ts';
import { NoopSender, type PushSender } from './push.ts';
import { canonicalWebPushToken, CompositeSender, MAX_WEBPUSH_TOKEN_LENGTH, parseWebPushToken } from './webpush.ts';
import { createBotPicker, type BotPicker } from './bots.ts';
import { TicketStore } from './tickets.ts';
import { resolveLimits, type Limits } from './limits.ts';
import { BlockList } from './blocks.ts';
import { randomUUID } from 'node:crypto';

/** Chat-ilmoitusten (`reports`) säilytysaika: 6 kk (183 vrk), jonka jälkeen ne poistetaan `purgeExpired`issa. */
const REPORT_RETENTION_MS = 183 * 24 * 3600 * 1000;

export interface ServerOptions {
  store: Store;
  /** 0 = satunnainen vapaa portti. */
  port: number;
  host?: string;
  authSecret: string;
  /** Kello + ajastin vuoroajoille (testeissä ManualClock). Pelkkä `{ now }` kelpaa, ajastimet ovat silloin oikeita. */
  clock?: { now(): number } & Partial<Clock>;
  /** Push-lähettäjä (oletus NoopSender; main.ts antaa env-pohjaisen). */
  pushSender?: PushSender;
  logger?: Logger;
  /** Botin ajatteluviive (ms). Oletus 1000 + satunnainen 0–1000 (eli 1–2 s); testeissä 0. */
  botDelayMs?: number;
  /** Satunnainen lisäviive botille (ms, tasajakauma 0…arvo). Oletus 1000 jos botDelayMs puuttuu, muuten 0. */
  botDelayJitterMs?: number;
  /** Bottien tahti: 'animated' (oletus kun botDelayMs puuttuu) tai 'fixed' (oletus kun botDelayMs annettu). Ks. tables.ts. */
  botPacing?: 'animated' | 'fixed';
  /** Deterministinen miettimistauko animoidussa tahdissa (testit); oletus 600–1400 ms. */
  botThinkMs?: (k: { tableId: string; seq: number; seat: number }) => number;
  /** VAIN KEHITYS: sallii `dev.check`-viestin (main.ts: env KP_DEV_CHECKS=1, ei tuotannossa). */
  devChecks?: boolean;
  /** Ohittaa pelimoduulin autoMove-viiveen (valepaskan kaadon automaattinen accept, oletus 4000 ms); testeissä pienempi. */
  autoMoveDelayMs?: number;
  botPicker?: BotPicker;
  finishedLingerMs?: number;
  pingIntervalMs?: number;
  /** WS-viestien rate limit: viestiä/s ja purskekoko. */
  rateLimitPerSec?: number;
  rateBurst?: number;
  /** Lisäverifierit (Supabase/Apple) tokenin tarkistukseen. */
  extraVerifiers?: AuthVerifier[];
  /** Ulkoiset tunnistajat `POST /auth/exchange`:lle (main.ts rakentaa ympäristöstä). Puuttuva = ei käytössä (400). */
  exchangeVerifiers?: Partial<Record<ExternalProvider, AuthVerifier>>;
  /** Supabase-käyttäjän poisto tilin poiston yhteydessä (main.ts: env SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY). Puuttuva = ohitetaan. */
  supabaseAdmin?: SupabaseAdminOptions | null;
  /** Sign in with Apple -tunnuksen mitätöinti tilin poistossa (main.ts: env APPLE_TEAM_ID/APPLE_KEY_ID/APPLE_SIGNIN_PRIVATE_KEY). Puuttuva = pois päältä. */
  appleSignIn?: AppleSignInClient | null;
  /** VAIN KEHITYS/DEMO: kiinteät siemenet pelityypeittäin (ks. TableManagerOptions.devSeeds). Oletus: pois. */
  devSeeds?: Record<string, string>;
  /** VAIN KEHITYS/DEMO: sallii pöydän luontiasetuksen `devScenario` (main.ts: env KP_DEV_SCENARIOS=1, ei tuotannossa). Oletus: pois. */
  devScenarios?: boolean;
  /** Käyttö- ja suojarajat (oletukset: ks. limits.ts / README). */
  limits?: Partial<Limits>;
}

export interface RunningServer {
  http: Server;
  address: { host: string; port: number };
  close(): Promise<void>;
  /** Siivoaa vanhentuneet sessiot ja WS-liput (main.ts kutsuu ajastetusti). */
  purgeExpired(): Promise<{ sessions: number; tickets: number; reports: number }>;
}

const MAX_BODY = 4096;
const MAX_REPORT_TEXT = 300;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(data),
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  });
  res.end(data);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new ServerError('bad_request', srv('req.tooLarge'));
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ServerError('bad_request', srv('req.badJson'));
  }
}

export async function createServer(options: ServerOptions): Promise<RunningServer> {
  const logger = options.logger ?? consoleLogger;
  const clock = resolveClock(options.clock);
  const now = () => clock.now();
  const { store } = options;
  const tokenAuth = new TokenAuth(store, options.authSecret, now);
  const auth = new CompositeVerifier([tokenAuth, ...(options.extraVerifiers ?? [])]);
  const limits = resolveLimits(options.limits);
  const exchangeVerifiers = options.exchangeVerifiers ?? {};
  const appleSignIn = options.appleSignIn ?? null;
  const tickets = new TicketStore(now, limits);
  const hub = new Hub();
  const lobby = new Lobby();
  const pushSender = options.pushSender ?? new NoopSender();
  const vapidPublicKey = pushSender instanceof CompositeSender ? pushSender.vapidPublicKey : null;
  const blocks = new BlockList(store, now);
  const tables = new TableManager({
    store, hub, lobby, logger, now, clock, blocks,
    push: pushSender,
    botDelayMs: options.botDelayMs ?? 1000,
    botDelayJitterMs: options.botDelayJitterMs ?? (options.botDelayMs === undefined ? 1000 : 0),
    botPacing: options.botPacing ?? (options.botDelayMs === undefined ? 'animated' : 'fixed'),
    botThinkMs: options.botThinkMs,
    devChecks: options.devChecks,
    autoMoveDelayMs: options.autoMoveDelayMs,
    finishedLingerMs: options.finishedLingerMs ?? 30_000,
    botPicker: options.botPicker ?? createBotPicker(),
    limits,
    devSeeds: options.devSeeds,
    devScenarios: options.devScenarios,
  });
  await tables.restore();

  // Kirjautumisrajoitus: per IP ja globaalisti / min. Siivous kerran minuutissa.
  const makeRateLimiter = (perIp: () => number, global: () => number) => {
    const hitsByIp = new Map<string, number[]>();
    let globalHits: number[] = [];
    let lastSweep = now();
    return (ip: string): boolean => {
      const t = now();
      if (t - lastSweep >= 60_000) {
        lastSweep = t;
        for (const [k, v] of hitsByIp) {
          const fresh = v.filter((x) => t - x < 60_000);
          if (fresh.length === 0) hitsByIp.delete(k);
          else hitsByIp.set(k, fresh);
        }
      }
      globalHits = globalHits.filter((x) => t - x < 60_000);
      if (globalHits.length >= global()) return false;
      const hits = (hitsByIp.get(ip) ?? []).filter((x) => t - x < 60_000);
      if (hits.length >= perIp()) {
        hitsByIp.set(ip, hits);
        return false;
      }
      hits.push(t);
      hitsByIp.set(ip, hits);
      globalHits.push(t);
      return true;
    };
  };
  // Chat-ilmoitusten rajoitus: liukuva tunti-ikkuna per käyttäjä.
  const reportHits = new Map<string, number[]>();
  const reportAllowed = (userId: string): boolean => {
    const t = now();
    const hits = (reportHits.get(userId) ?? []).filter((x) => t - x < 3_600_000);
    if (hits.length >= limits.reportsPerUserPerHour) {
      reportHits.set(userId, hits);
      return false;
    }
    hits.push(t);
    reportHits.set(userId, hits);
    if (reportHits.size > 10_000) for (const [k, v] of reportHits) if (v.every((x) => t - x >= 3_600_000)) reportHits.delete(k);
    return true;
  };
  const requireUser = async (req: IncomingMessage) => {
    const header = req.headers.authorization ?? '';
    const user = header.startsWith('Bearer ') ? await auth.verify(header.slice(7)) : null;
    if (!user) throw new ServerError('unauthorized', srv('auth.required'));
    return user;
  };
  const guestAllowed = makeRateLimiter(() => limits.guestLoginsPerIpPerMin, () => limits.guestLoginsGlobalPerMin);
  const exchangeAllowed = makeRateLimiter(() => limits.exchangesPerIpPerMin, () => limits.exchangesGlobalPerMin);
  const clientIp = (req: IncomingMessage): string => {
    if (limits.trustProxy) {
      const xff = req.headers['x-forwarded-for'];
      // Viimeinen arvo = luotetun proxyn (yksi hyppy) lisäämä vertaisosoite; aiemmat arvot ovat asiakkaan väärennettävissä.
      const raw = Array.isArray(xff) ? xff[xff.length - 1] : xff;
      const last = raw?.split(',').pop()?.trim();
      if (last && last.length <= 64) return last;
    }
    return req.socket.remoteAddress ?? 'unknown';
  };

  const http = createHttpServer((req, res) => {
    void route(req, res).catch((e) => {
      if (e instanceof ServerError) {
        const status = e.code === 'unauthorized' ? 401 : e.code === 'rate_limited' ? 429 : e.code === 'not_found' ? 404 : 400;
        return sendJson(res, status, { error: { code: e.code, message: e.message, ...(e.msg ? { msg: e.msg } : {}) } });
      }
      if (e instanceof AuthError) return sendJson(res, 400, { error: { code: 'bad_request', message: e.message, ...(e.msg ? { msg: e.msg } : {}) } });
      logger.error('HTTP-käsittelyvirhe', e);
      sendJson(res, 500, { error: { code: 'internal', ...srvFields('common.internal') } });
    });
  });

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = req.method ?? 'GET';
    if (method === 'OPTIONS') return sendJson(res, 204, {});
    if (method === 'GET' && url.pathname === '/health') return sendJson(res, 200, { ok: true });
    if (method === 'GET' && url.pathname === '/games') return sendJson(res, 200, gameInfos());
    if (method === 'GET' && url.pathname === '/tables') {
      const gameType = url.searchParams.get('gameType');
      if (gameType !== null && !GAMES.some((g) => g.id === gameType)) return sendJson(res, 200, []);
      return sendJson(res, 200, tables.publicTables(gameType));
    }
    if (method === 'POST' && url.pathname === '/auth/guest') {
      if (!guestAllowed(clientIp(req))) throw new ServerError('rate_limited', srv('auth.tooMany'));
      const body = await readJson(req);
      if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new ServerError('bad_request', srv('req.bodyMissing'));
      const b = body as Record<string, unknown>;
      const { token, user } = await tokenAuth.createGuest(b.displayName, b.avatarId);
      const out: AuthResponse = { token, user: toSummary(user) };
      return sendJson(res, 200, out);
    }
    if (method === 'POST' && url.pathname === '/auth/exchange') {
      if (!exchangeAllowed(clientIp(req))) throw new ServerError('rate_limited', srv('auth.tooMany'));
      const body = await readJson(req);
      if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new ServerError('bad_request', srv('req.bodyMissing'));
      const b = body as Record<string, unknown>;
      if (b.provider !== 'supabase' && b.provider !== 'apple') throw new ServerError('bad_request', srv('auth.badProvider'));
      if (typeof b.token !== 'string' || b.token.length === 0) throw new ServerError('bad_request', srv('auth.tokenMissing'));
      const verifier = exchangeVerifiers[b.provider];
      if (!verifier) throw new ServerError('bad_request', srv('auth.methodDisabled'));
      if (b.nonce !== undefined && (typeof b.nonce !== 'string' || b.nonce.length > 256)) throw new ServerError('bad_request', srv('auth.badNonce'));
      if (b.provider === 'apple' && (typeof b.nonce !== 'string' || b.nonce.length === 0)) throw new ServerError('bad_request', srv('auth.nonceMissing'));
      if (b.authorizationCode !== undefined && (typeof b.authorizationCode !== 'string' || b.authorizationCode.length > 2048)) throw new ServerError('bad_request', srv('auth.badAuthCode'));
      const info: VerifyInfo = {};
      const user = await verifier.verify(b.token, { nonce: b.nonce as string | undefined, info });
      if (!user) throw new ServerError('unauthorized', srv('auth.badToken'));
      // Apple: koodin vaihto refresh tokeniksi tilin poiston mitätöintiä varten. Epäonnistuminen ei estä kirjautumista.
      if (b.provider === 'apple' && appleSignIn && typeof b.authorizationCode === 'string' && b.authorizationCode.length > 0 && info.aud && info.sub) {
        try {
          const refresh = await appleSignIn.exchangeCode(b.authorizationCode, info.aud, info.sub);
          if (refresh) await store.saveAppleToken(user.id, info.aud, refresh, new Date(now()).toISOString());
        } catch (e) {
          logger.warn('Apple-refresh tokenin tallennus epäonnistui', e);
        }
      }
      const out: AuthResponse = { token: await tokenAuth.issue(user.id), user: toSummary(user) };
      return sendJson(res, 200, out);
    }
    if (method === 'POST' && url.pathname === '/ws-ticket') {
      const header = req.headers.authorization ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const user = token ? await auth.verify(token) : null;
      if (!user) throw new ServerError('unauthorized', srv('auth.required'));
      const ticket = tickets.issue(user.id, token);
      if (!ticket) throw new ServerError('rate_limited', srv('auth.tooManyTickets'));
      const out: WsTicketResponse = { ticket, expiresInSec: Math.floor(limits.wsTicketTtlMs / 1000) };
      res.setHeader('cache-control', 'no-store');
      return sendJson(res, 200, out);
    }
    if (method === 'DELETE' && url.pathname === '/account') {
      // App Store 5.1.1(v): tilin poisto sovelluksesta. Sama Bearer-token kuin muissa kutsuissa.
      const header = req.headers.authorization ?? '';
      const user = header.startsWith('Bearer ') ? await auth.verify(header.slice(7)) : null;
      if (!user) throw new ServerError('unauthorized', srv('auth.required'));
      // 0) Supabase-tunnus pois ennen kuin external_id nollataan (virhe vain kirjataan).
      // 1) sessiot pois ensin + tili merkitään poistetuksi (token ei enää kelpaa, uusia sessioita/WS-yhteyksiä ei myönnetä,
      //    uudelleenyhdistys ei onnistu), 2) yhteydet kiinni, 3) pöydistä pois. Pöydistä poisto on tarkoituksella viimeisenä:
      //    vasta poistotilan jälkeen käyttäjä ei voi liittyä uudelleen pöytiin kesken poiston.
      if (options.supabaseAdmin && user.authProvider === 'supabase' && user.externalId) {
        await deleteSupabaseUser(options.supabaseAdmin, user.externalId, logger);
      }
      if (appleSignIn && user.authProvider === 'apple') {
        try {
          const t = await store.getAppleToken(user.id);
          if (t) await appleSignIn.revoke(t.refreshToken, t.clientId);
        } catch (e) {
          logger.warn('Apple-tunnuksen mitätöinti epäonnistui', e);
        }
      }
      await store.deleteAccount(user.id, DELETED_USER_NAME);
      tickets.revokeUser(user.id);
      blocks.forget(user.id);
      for (const c of hub.connectionsOf(user.id)) c.close?.(4401, 'Tili poistettu');
      await tables.removeUser(user);
      logger.info('Tili poistettu');
      const out: DeleteAccountResponse = { ok: true };
      return sendJson(res, 200, out);
    }
    if (method === 'POST' && url.pathname === '/reports') {
      // App Store 1.2: käyttäjä ilmoittaa loukkaavan chat-viestin. Tallennetaan kantaan ja kirjataan lokiin operaattorille.
      const user = await requireUser(req);
      const b = await readJson(req);
      if (typeof b !== 'object' || b === null || Array.isArray(b)) throw new ServerError('bad_request', srv('req.bodyMissing'));
      const r = b as Record<string, unknown>;
      if (typeof r.reportedUserId !== 'string' || r.reportedUserId.length === 0 || r.reportedUserId.length > 64) throw new ServerError('bad_request', srv('user.invalid'));
      if (typeof r.tableId !== 'string' || r.tableId.length === 0 || r.tableId.length > 64) throw new ServerError('bad_request', srv('report.badTable'));
      if (typeof r.text !== 'string' || r.text.trim().length === 0) throw new ServerError('bad_request', srv('report.textMissing'));
      if (typeof r.reason !== 'string' || !(REPORT_REASONS as readonly string[]).includes(r.reason)) throw new ServerError('bad_request', srv('report.badReason'));
      if (r.reportedUserId === user.id) throw new ServerError('bad_request', srv('report.self'));
      const reported = await store.getUser(r.reportedUserId);
      if (!reported) throw new ServerError('not_found', srv('user.notFound'));
      if (!reportAllowed(user.id)) throw new ServerError('rate_limited', srv('report.tooMany'));
      // Ilmoitus hyväksytään vain, jos palvelin on oikeasti välittänyt tämän viestin ilmoittajalle (ei keksittyjä ilmiantoja).
      const found = tables.findRecentChat(r.tableId, reported.id, r.text, user.id);
      if (!found) throw new ServerError('not_found', srv('report.msgNotFound'));
      const row = {
        id: randomUUID(), reporterId: user.id, reportedUserId: reported.id, tableId: r.tableId,
        messageText: [...found.original].slice(0, MAX_REPORT_TEXT).join(''), reason: r.reason as ReportReason,
        createdAt: new Date(now()).toISOString(),
      };
      await store.addReport(row);
      logger.info(`CHAT-ILMOITUS ${JSON.stringify(row)}`);
      const out: ReportResponse = { ok: true };
      return sendJson(res, 200, out);
    }
    if (url.pathname === '/blocks' && (method === 'GET' || method === 'POST')) {
      const user = await requireUser(req);
      if (method === 'GET') {
        const ids = await blocks.list(user.id);
        const byId = new Map((await store.getUsers(ids)).map((u) => [u.id, toSummary(u)]));
        const out: BlocksResponse = { blocked: ids.flatMap((id) => byId.get(id) ?? []) };
        return sendJson(res, 200, out);
      }
      const b = await readJson(req);
      const id = typeof b === 'object' && b !== null ? (b as Record<string, unknown>).userId : undefined;
      if (typeof id !== 'string' || id.length === 0 || id.length > 64) throw new ServerError('bad_request', srv('user.invalid'));
      if (id === user.id) throw new ServerError('bad_request', srv('block.self'));
      if (!(await store.getUser(id))) throw new ServerError('not_found', srv('user.notFound'));
      if (!(await blocks.isBlocked(user.id, id)) && (await blocks.count(user.id)) >= limits.maxBlocksPerUser) {
        throw new ServerError('conflict', srv('block.tooMany'));
      }
      await blocks.add(user.id, id);
      return sendJson(res, 200, { ok: true });
    }
    if (method === 'DELETE' && url.pathname.startsWith('/blocks/')) {
      const user = await requireUser(req);
      let target: string;
      try {
        target = decodeURIComponent(url.pathname.slice('/blocks/'.length));
      } catch {
        throw new ServerError('bad_request', srv('user.invalid'));
      }
      if (target.length === 0 || target.length > 64) throw new ServerError('bad_request', srv('user.invalid'));
      await blocks.remove(user.id, target);
      return sendJson(res, 200, { ok: true });
    }
    if (method === 'GET' && url.pathname === '/push/vapid-public-key') {
      const out: VapidPublicKeyResponse = { publicKey: vapidPublicKey };
      return sendJson(res, 200, out);
    }
    if (method === 'POST' && url.pathname === '/push/register') {
      const header = req.headers.authorization ?? '';
      const user = header.startsWith('Bearer ') ? await auth.verify(header.slice(7)) : null;
      if (!user) throw new ServerError('unauthorized', srv('auth.required'));
      const b = (await readJson(req)) as Partial<RegisterPushRequest>;
      const maxLen = b.platform === 'webpush' ? MAX_WEBPUSH_TOKEN_LENGTH : 512;
      if ((b.platform !== 'apns' && b.platform !== 'webpush') || typeof b.token !== 'string' || b.token.length === 0 || b.token.length > maxLen) {
        throw new ServerError('bad_request', srv('push.badToken'));
      }
      // Web Push: token = PushSubscription-JSON; tiukka validointi + vain tunnetut push-palvelut (SSRF).
      let token = b.token;
      if (b.platform === 'webpush') {
        if (vapidPublicKey === null) throw new ServerError('bad_request', srv('push.webDisabled'));
        const sub = parseWebPushToken(b.token);
        if (!sub) throw new ServerError('bad_request', srv('push.badWebSub'));
        token = canonicalWebPushToken(sub);
      }
      // APNs-token päätyy HTTP/2-polkuun: vain heksaa, ympäristö vain tunnetuista arvoista.
      if (b.platform === 'apns' && !/^[0-9a-fA-F]{64,200}$/.test(b.token)) {
        throw new ServerError('bad_request', srv('push.badToken'));
      }
      if (b.environment !== undefined && b.environment !== 'sandbox' && b.environment !== 'production') {
        throw new ServerError('bad_request', srv('push.badEnv'));
      }
      if (b.lang !== undefined && !isMsgLang(b.lang)) throw new ServerError('bad_request', srv('push.badLang'));
      // Yksi laite = viimeisin käyttäjä: poista sama token muilta.
      await store.deletePushTokenFromOthers(token, user.id);
      await store.upsertPushToken({
        userId: user.id, platform: b.platform, token,
        environment: b.platform === 'webpush' ? null : (b.environment ?? null),
        lang: b.lang ?? null,
        createdAt: new Date(now()).toISOString(),
      });
      return sendJson(res, 200, { ok: true });
    }
    throw new ServerError('not_found', srv('common.notFound'));
  }

  const ws = attachWebSocket({
    http, auth, tickets, hub, lobby, tables, logger, now,
    pingIntervalMs: options.pingIntervalMs ?? 30_000,
    rateLimitPerSec: options.rateLimitPerSec ?? 20,
    rateBurst: options.rateBurst ?? 40,
    limits,
  });

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port, options.host ?? '127.0.0.1', () => {
      http.off('error', reject);
      resolve();
    });
  });
  const addr = http.address() as AddressInfo;

  return {
    http,
    address: { host: addr.address, port: addr.port },
    async purgeExpired() {
      const cutoff = new Date(now() - REPORT_RETENTION_MS).toISOString();
      return { sessions: await store.purgeExpiredSessions(now()), tickets: tickets.purgeExpired(), reports: await store.purgeOldReports(cutoff) };
    },
    async close() {
      await tables.close();
      await ws.close();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}
