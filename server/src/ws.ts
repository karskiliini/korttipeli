// WebSocket-kerros: yhteys /ws (Authorization: Bearer <token> tai selaimille kertakäyttöinen ?ticket=…), viestien validointi, rate limit, ping/pong,
// reitytys TableManagerille ja Lobbylle. Asiakkaaseen ei luoteta: kaikki kentät tarkistetaan.

import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type { BaseMove } from '@korttipeli/engine';
import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '@korttipeli/protocol';
import type { AuthVerifier } from './auth.ts';
import { toSummary } from './auth.ts';
import { Serial, ServerError, srvFields, type Logger } from './errors.ts';
import type { Client, Hub } from './hub.ts';
import { gameInfos, type Lobby } from './lobby.ts';
import type { TableManager } from './tables.ts';
import type { Limits } from './limits.ts';
import type { TicketStore } from './tickets.ts';

export const MAX_MESSAGE_BYTES = 16 * 1024;
const MAX_BUFFERED_BYTES = 2 * 1024 * 1024;

export interface WsOptions {
  http: Server;
  auth: AuthVerifier;
  tickets: TicketStore;
  hub: Hub;
  lobby: Lobby;
  tables: TableManager;
  logger: Logger;
  now: () => number;
  pingIntervalMs: number;
  /** Viestejä sekunnissa (täyttönopeus) ja purskekoko. */
  rateLimitPerSec: number;
  rateBurst: number;
  limits: Limits;
}

// ---------- Viestien validointi ----------

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function bad(msg: string): never {
  throw new ServerError('bad_request', msg);
}
function str(o: Record<string, unknown>, k: string, max = 200): string {
  const v = o[k];
  if (typeof v !== 'string' || v.length === 0 || v.length > max) bad(`Kenttä "${k}" puuttuu tai on virheellinen`);
  return v as string;
}
function int(o: Record<string, unknown>, k: string): number {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) bad(`Kenttä "${k}" pitää olla kokonaisluku`);
  return v as number;
}
function optInt(o: Record<string, unknown>, k: string): number | undefined {
  return o[k] === undefined ? undefined : int(o, k);
}

export function parseClientMessage(text: string): ClientMessage {
  if (text.length > MAX_MESSAGE_BYTES) bad('Viesti on liian suuri');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    bad('Virheellinen JSON');
  }
  if (!isObj(raw)) bad('Viestin pitää olla JSON-olio');
  const o = raw as Record<string, unknown>;
  const type = o.type;
  if (typeof type !== 'string') bad('Kenttä "type" puuttuu');
  let reqId: string | undefined;
  if (o.reqId !== undefined) {
    if (typeof o.reqId !== 'string' || o.reqId.length === 0 || o.reqId.length > 64) bad('Virheellinen reqId');
    reqId = o.reqId as string;
  }
  const base = { reqId };
  switch (type) {
    case 'hello':
      return { type, ...base, protocolVersion: int(o, 'protocolVersion') };
    case 'lobby.subscribe':
      return { type, ...base, gameType: o.gameType === undefined ? undefined : str(o, 'gameType', 64) };
    case 'lobby.unsubscribe':
    case 'ping':
      return { type, ...base };
    case 'table.create': {
      if (!isObj(o.variantConfig)) bad('variantConfig pitää olla olio');
      if (o.visibility !== 'public' && o.visibility !== 'private') bad('visibility pitää olla public tai private');
      if (o.fillWithBots !== undefined && typeof o.fillWithBots !== 'boolean') bad('fillWithBots pitää olla boolean');
      if (o.pileInspect !== undefined && typeof o.pileInspect !== 'boolean') bad('pileInspect pitää olla boolean');
      return {
        type, ...base,
        gameType: str(o, 'gameType', 64),
        variantConfig: o.variantConfig as Record<string, unknown>,
        seats: int(o, 'seats'),
        visibility: o.visibility,
        turnTimeoutSec: int(o, 'turnTimeoutSec'),
        fillWithBots: o.fillWithBots as boolean | undefined,
        spectatorDelayMoves: optInt(o, 'spectatorDelayMoves'),
        pileInspect: o.pileInspect as boolean | undefined,
        devScenario: o.devScenario === undefined ? undefined : str(o, 'devScenario', 64),
      };
    }
    case 'table.join':
    case 'table.addBot':
      return { type, ...base, tableId: str(o, 'tableId', 64), seat: optInt(o, 'seat') };
    case 'table.leave':
    case 'table.spectate':
    case 'table.start':
    case 'table.rematch':
    case 'game.resync':
      return { type, ...base, tableId: str(o, 'tableId', 64) };
    case 'game.move': {
      if (!isObj(o.move) || typeof o.move.type !== 'string') bad('move pitää olla olio, jolla on type');
      const seq = int(o, 'seq');
      if (seq < 0) bad('seq ei voi olla negatiivinen');
      return { type, ...base, tableId: str(o, 'tableId', 64), move: o.move as unknown as BaseMove, seq };
    }
    case 'dev.check': {
      if (!Array.isArray(o.hand) || o.hand.length > 60 || !o.hand.every((c) => typeof c === 'string' && c.length <= 8)) bad('hand pitää olla korttitaulukko');
      const seq = int(o, 'seq');
      if (seq < 0) bad('seq ei voi olla negatiivinen');
      return { type, ...base, tableId: str(o, 'tableId', 64), seq, hand: o.hand as string[] };
    }
    case 'chat.send':
      return { type, ...base, tableId: str(o, 'tableId', 64), text: str(o, 'text', 1000) };
    case 'table.mute':
    case 'table.unmute':
    case 'table.ban':
      return { type, ...base, tableId: str(o, 'tableId', 64), userId: str(o, 'userId', 64) };
    default:
      return bad(`Tuntematon viestityyppi "${String(type).slice(0, 40)}"`);
  }
}

// ---------- Palvelin ----------

export interface WsHandle {
  close(): Promise<void>;
}

export function attachWebSocket(opts: WsOptions): WsHandle {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const alive = new WeakMap<WebSocket, boolean>();
  const wsTokens = new WeakMap<WebSocket, string>();

  opts.http.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const reject = (status: string) => {
      socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      socket.destroy();
    };
    socket.on('error', () => undefined);
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://localhost');
    } catch {
      return reject('400 Bad Request');
    }
    if (url.pathname !== '/ws') return reject('404 Not Found');
    // Authorization-otsake (natiiviasiakkaat) TAI kertakäyttöinen ?ticket= (selaimet; POST /ws-ticket).
    // Pitkäikäistä tokenia ei hyväksytä URL:ssa. URL:ia ei lokiteta.
    const header = req.headers.authorization ?? '';
    let token: string | null = null;
    if (header.startsWith('Bearer ')) token = header.slice(7);
    else {
      const ticket = url.searchParams.get('ticket');
      if (ticket) token = opts.tickets.redeem(ticket)?.token ?? null;
    }
    if (!token) return reject('401 Unauthorized');
    const sessionToken = token;
    opts.auth
      .verify(sessionToken)
      .then((user) => {
        if (!user) return reject('401 Unauthorized');
        if (socket.destroyed) return;
        wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, user, sessionToken));
      })
      .catch(() => reject('500 Internal Server Error'));
  });

  function onConnection(ws: WebSocket, user: import('./store.ts').UserRow, token: string): void {
    const client: Client = {
      id: randomUUID(),
      user,
      send(msg: ServerMessage) {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount > MAX_BUFFERED_BYTES) return void ws.terminate();
        ws.send(JSON.stringify(msg));
      },
      close(code, reason) {
        ws.close(code, reason);
      },
    };
    wsTokens.set(ws, token);
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));
    const queue = new Serial();
    let tokens = opts.rateBurst;
    let last = opts.now();
    let lastCheck = last;

    client.send({ type: 'welcome', protocolVersion: PROTOCOL_VERSION, user: toSummary(user), games: gameInfos() });
    // Yhteysraja: vanhin yhteys suljetaan (uudelleenyhdistyvä asiakas pääsee aina läpi).
    const existing = opts.hub.connectionsOf(user.id);
    for (const old of existing.slice(0, Math.max(0, existing.length - opts.limits.maxConnectionsPerUser + 1))) {
      old.close?.(4000, 'Liian monta yhteyttä');
    }
    const first = opts.hub.add(client);
    opts.tables.onConnect(client, first);

    ws.on('message', (data, isBinary) => {
      const t = opts.now();
      tokens = Math.min(opts.rateBurst, tokens + ((t - last) / 1000) * opts.rateLimitPerSec);
      last = t;
      if (isBinary) return client.send({ type: 'error', code: 'bad_request', ...srvFields('ws.textOnly') });
      if (tokens < 1) return client.send({ type: 'error', code: 'rate_limited', ...srvFields('ws.rateLimited') });
      tokens -= 1;
      if (queue.pending >= opts.limits.maxQueuedMessages) {
        client.send({ type: 'error', code: 'rate_limited', ...srvFields('ws.queueFull') });
        return ws.close(1008, 'Jono täynnä');
      }
      const text = data.toString('utf8');
      void queue.run(async () => {
        // Sessio tarkistetaan harvakseltaan: vanhentunut/mitätöity sessio sulkee yhteyden.
        if (t - lastCheck >= opts.limits.sessionCheckIntervalMs) {
          lastCheck = t;
          if (!(await opts.auth.verify(token))) return ws.close(4401, 'Sessio ei ole voimassa');
        }
        await handle(client, text);
      });
    });
    ws.on('error', () => undefined);
    ws.on('close', () => {
      opts.lobby.unsubscribe(client.id);
      const lastConn = opts.hub.remove(client);
      opts.tables.onDisconnect(client, lastConn);
    });
  }

  async function handle(client: Client, text: string): Promise<void> {
    let reqId: string | undefined;
    try {
      // reqId talteen jo ennen validointia, jotta myös validointivirhe voidaan yhdistää pyyntöön
      try {
        const peek = JSON.parse(text) as unknown;
        if (isObj(peek) && typeof peek.reqId === 'string' && peek.reqId.length > 0 && peek.reqId.length <= 64) reqId = peek.reqId;
      } catch {
        // virhe raportoidaan parseClientMessagessa
      }
      const msg = parseClientMessage(text);
      const tableId = await dispatch(client, msg);
      if (reqId !== undefined) client.send({ type: 'ok', reqId, ...(tableId ? { tableId } : {}) });
    } catch (e) {
      if (e instanceof ServerError) {
        client.send({ type: 'error', reqId, code: e.code, message: e.message, ...(e.msg ? { msg: e.msg } : {}) });
      } else {
        opts.logger.error('WS-käsittelyvirhe', e);
        client.send({ type: 'error', reqId, code: 'internal', ...srvFields('common.internal') });
      }
    }
  }

  /** Palauttaa tableId:n, jos se liitetään ok-vastaukseen. */
  async function dispatch(client: Client, msg: ClientMessage): Promise<string | undefined> {
    switch (msg.type) {
      case 'hello':
        if (msg.protocolVersion !== PROTOCOL_VERSION) bad(`Protokollaversio ${PROTOCOL_VERSION} vaaditaan`);
        return;
      case 'ping':
        client.send({ type: 'pong' });
        return;
      case 'lobby.subscribe':
        opts.lobby.subscribe(client, msg.gameType ?? null, opts.tables.publicTables(msg.gameType ?? null));
        return;
      case 'lobby.unsubscribe':
        opts.lobby.unsubscribe(client.id);
        return;
      case 'table.create':
        return opts.tables.create(client, { ...msg, fillWithBots: msg.fillWithBots === true, spectatorDelayMoves: msg.spectatorDelayMoves, pileInspect: msg.pileInspect, devScenario: msg.devScenario });
      case 'table.join':
        await opts.tables.join(client, msg.tableId, msg.seat);
        return msg.tableId;
      case 'table.leave':
        await opts.tables.leave(client, msg.tableId);
        return msg.tableId;
      case 'table.spectate':
        await opts.tables.spectate(client, msg.tableId);
        return msg.tableId;
      case 'table.addBot':
        await opts.tables.addBot(client, msg.tableId, msg.seat);
        return msg.tableId;
      case 'table.start':
        await opts.tables.start(client, msg.tableId);
        return msg.tableId;
      case 'table.rematch':
        await opts.tables.rematch(client, msg.tableId);
        return msg.tableId;
      case 'game.move':
        await opts.tables.move(client, msg.tableId, msg.move, msg.seq);
        return msg.tableId;
      case 'game.resync':
        opts.tables.resync(client, msg.tableId);
        return msg.tableId;
      case 'dev.check':
        opts.tables.devCheck(client, msg.tableId, msg.seq, msg.hand, msg.reqId);
        return;
      case 'chat.send':
        await opts.tables.chat(client, msg.tableId, msg.text);
        return msg.tableId;
      case 'table.mute':
        await opts.tables.mute(client, msg.tableId, msg.userId, true);
        return msg.tableId;
      case 'table.unmute':
        await opts.tables.mute(client, msg.tableId, msg.userId, false);
        return msg.tableId;
      case 'table.ban':
        await opts.tables.ban(client, msg.tableId, msg.userId);
        return msg.tableId;
    }
  }

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
      const tk = wsTokens.get(ws);
      if (tk !== undefined) {
        void opts.auth.verify(tk).then((u) => {
          if (!u && ws.readyState === WebSocket.OPEN) ws.close(4401, 'Sessio ei ole voimassa');
        }).catch(() => undefined);
      }
    }
  }, opts.pingIntervalMs);
  heartbeat.unref();

  return {
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      return new Promise((resolve) => wss.close(() => resolve()));
    },
  };
}
