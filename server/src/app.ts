// createServer: kokoaa HTTP + WS -palvelimen ilman globaalia tilaa (testattava).

import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { GAMES } from '@korttipeli/engine';
import type { AuthResponse, RegisterPushRequest } from '@korttipeli/protocol';
import { AuthError, AppleIdentityVerifier, CompositeVerifier, SupabaseJwtVerifier, TokenAuth, toSummary, type AuthVerifier } from './auth.ts';
import { consoleLogger, ServerError, type Logger } from './errors.ts';
import { Hub } from './hub.ts';
import { gameInfos, Lobby } from './lobby.ts';
import type { Store } from './store.ts';
import { TableManager } from './tables.ts';
import { attachWebSocket } from './ws.ts';
import { resolveClock, type Clock } from './clock.ts';
import { NoopSender, type PushSender } from './push.ts';
import { createBotPicker, type BotPicker } from './bots.ts';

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
  /** Botin ajatteluviive (ms). Oletus 800; testeissä 0. */
  botDelayMs?: number;
  botPicker?: BotPicker;
  finishedLingerMs?: number;
  pingIntervalMs?: number;
  /** WS-viestien rate limit: viestiä/s ja purskekoko. */
  rateLimitPerSec?: number;
  rateBurst?: number;
  /** Lisäverifierit (Supabase/Apple) tokenin tarkistukseen. */
  extraVerifiers?: AuthVerifier[];
}

export interface RunningServer {
  http: Server;
  address: { host: string; port: number };
  close(): Promise<void>;
}

const MAX_BODY = 4096;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(data),
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  });
  res.end(data);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new ServerError('bad_request', 'Pyyntö on liian suuri');
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ServerError('bad_request', 'Virheellinen JSON');
  }
}

export async function createServer(options: ServerOptions): Promise<RunningServer> {
  const logger = options.logger ?? consoleLogger;
  const clock = resolveClock(options.clock);
  const now = () => clock.now();
  const { store } = options;
  const tokenAuth = new TokenAuth(store, options.authSecret, now);
  const auth = new CompositeVerifier([tokenAuth, new SupabaseJwtVerifier(), new AppleIdentityVerifier(), ...(options.extraVerifiers ?? [])]);
  const hub = new Hub();
  const lobby = new Lobby();
  const tables = new TableManager({
    store, hub, lobby, logger, now, clock,
    push: options.pushSender ?? new NoopSender(),
    botDelayMs: options.botDelayMs ?? 800,
    finishedLingerMs: options.finishedLingerMs ?? 30_000,
    botPicker: options.botPicker ?? createBotPicker(),
  });
  await tables.restore();

  // Kevyt IP-kohtainen rajoitus vieraskirjautumiselle: 20 / min.
  const guestHits = new Map<string, number[]>();
  const guestAllowed = (ip: string): boolean => {
    const t = now();
    const hits = (guestHits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (hits.length >= 20) {
      guestHits.set(ip, hits);
      return false;
    }
    hits.push(t);
    guestHits.set(ip, hits);
    return true;
  };

  const http = createHttpServer((req, res) => {
    void route(req, res).catch((e) => {
      if (e instanceof ServerError) {
        const status = e.code === 'unauthorized' ? 401 : e.code === 'rate_limited' ? 429 : e.code === 'not_found' ? 404 : 400;
        return sendJson(res, status, { error: { code: e.code, message: e.message } });
      }
      if (e instanceof AuthError) return sendJson(res, 400, { error: { code: 'bad_request', message: e.message } });
      logger.error('HTTP-käsittelyvirhe', e);
      sendJson(res, 500, { error: { code: 'internal', message: 'Palvelinvirhe' } });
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
      if (!guestAllowed(req.socket.remoteAddress ?? 'unknown')) throw new ServerError('rate_limited', 'Liian monta kirjautumista');
      const body = await readJson(req);
      if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new ServerError('bad_request', 'Pyyntörunko puuttuu');
      const b = body as Record<string, unknown>;
      const { token, user } = await tokenAuth.createGuest(b.displayName, b.avatarId);
      const out: AuthResponse = { token, user: toSummary(user) };
      return sendJson(res, 200, out);
    }
    if (method === 'POST' && url.pathname === '/push/register') {
      const header = req.headers.authorization ?? '';
      const user = header.startsWith('Bearer ') ? await auth.verify(header.slice(7)) : null;
      if (!user) throw new ServerError('unauthorized', 'Kirjautuminen vaaditaan');
      const b = (await readJson(req)) as Partial<RegisterPushRequest>;
      if ((b.platform !== 'apns' && b.platform !== 'webpush') || typeof b.token !== 'string' || b.token.length === 0 || b.token.length > 512) {
        throw new ServerError('bad_request', 'Virheellinen push-token');
      }
      // APNs-token päätyy HTTP/2-polkuun: vain heksaa, ympäristö vain tunnetuista arvoista.
      if (b.platform === 'apns' && !/^[0-9a-fA-F]{64,200}$/.test(b.token)) {
        throw new ServerError('bad_request', 'Virheellinen push-token');
      }
      if (b.environment !== undefined && b.environment !== 'sandbox' && b.environment !== 'production') {
        throw new ServerError('bad_request', 'Virheellinen push-ympäristö');
      }
      await store.upsertPushToken({
        userId: user.id, platform: b.platform, token: b.token,
        environment: b.environment ?? null,
        createdAt: new Date(now()).toISOString(),
      });
      return sendJson(res, 200, { ok: true });
    }
    throw new ServerError('not_found', 'Ei löydy');
  }

  const ws = attachWebSocket({
    http, auth, hub, lobby, tables, logger, now,
    pingIntervalMs: options.pingIntervalMs ?? 30_000,
    rateLimitPerSec: options.rateLimitPerSec ?? 20,
    rateBurst: options.rateBurst ?? 40,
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
    async close() {
      await tables.close();
      await ws.close();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}
