// WebSocket-asiakas: reqId-vastaukset, ping ja automaattinen uudelleenyhdistys
// eksponentiaalisella viiveellä. Peilaa iOS-asiakkaan WebSocketClient-luokkaa.
// WebSocket, ajastimet ja viiveet ovat injektoitavissa testejä varten.

import type { ClientMessage, ServerMessage } from '@korttipeli/protocol';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';
/** Lopullinen sulkeutumissyy (ei uudelleenyhdistystä). */
export type CloseReason = 'unauthorized' | 'replaced';

export class ServerError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ServerError';
    this.code = code;
  }
}

/** WebSocketin osajoukko, jota tarvitaan (selaimen WebSocket sopii sellaisenaan). */
export interface SocketLike {
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  send(data: string): void;
  close(code?: number): void;
}

export interface ConnectionOptions {
  url: string;
  socketFactory?: (url: string) => SocketLike;
  /** Uudelleenyhdistysviive millisekunteina yritysnumerolle (0, 1, …). */
  backoff?: (attempt: number) => number;
  pingIntervalMs?: number;
  requestTimeoutMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export interface ConnectionHandlers {
  onState(state: ConnectionState): void;
  onMessage(message: ServerMessage): void;
  onClosed(reason: CloseReason): void;
}

export function defaultBackoff(attempt: number): number {
  return Math.min(15000, 500 * 2 ** attempt);
}

interface Pending {
  resolve(value: { tableId?: string }): void;
  reject(error: Error): void;
  timer: unknown;
}

export class GameConnection {
  private readonly opts: Required<Omit<ConnectionOptions, 'url'>> & { url: string };
  private socket: SocketLike | null = null;
  private state: ConnectionState = 'disconnected';
  private attempt = 0;
  private nextId = 0;
  private stopped = true;
  private pending = new Map<string, Pending>();
  private pingTimer: unknown = null;
  private retryTimer: unknown = null;

  private readonly handlers: ConnectionHandlers;

  constructor(options: ConnectionOptions, handlers: ConnectionHandlers) {
    this.handlers = handlers;
    this.opts = {
      socketFactory: (u) => new WebSocket(u) as unknown as SocketLike,
      backoff: defaultBackoff,
      pingIntervalMs: 25000,
      requestTimeoutMs: 10000,
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
      ...options,
    };
  }

  get connectionState(): ConnectionState {
    return this.state;
  }

  start(): void {
    this.stopped = false;
    this.open();
  }

  stop(): void {
    this.stopped = true;
    this.clearRetry();
    this.teardown(new Error('Yhteys suljettu'));
    this.setState('disconnected');
  }

  /** Lähettää viestin ilman vastausodotusta. */
  send(message: ClientMessage): void {
    if (this.state !== 'connected' || !this.socket) throw new Error('Ei yhteyttä palvelimeen');
    this.socket.send(JSON.stringify(message));
  }

  /** Lähettää viestin reqId:llä ja odottaa `ok`-vastausta (tai hylkää palvelimen virheellä). */
  request(message: ClientMessage): Promise<{ tableId?: string }> {
    if (this.state !== 'connected' || !this.socket) return Promise.reject(new Error('Ei yhteyttä palvelimeen'));
    const id = `q${++this.nextId}`;
    const socket = this.socket;
    return new Promise((resolve, reject) => {
      const timer = this.opts.setTimer(() => {
        if (this.pending.delete(id)) reject(new Error('Palvelin ei vastannut ajoissa'));
      }, this.opts.requestTimeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        socket.send(JSON.stringify({ ...message, reqId: id }));
      } catch (e) {
        this.settle(id)?.reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }

  // ---------- Sisäinen ----------

  private setState(s: ConnectionState): void {
    if (s === this.state) return;
    this.state = s;
    this.handlers.onState(s);
  }

  private settle(id: string): Pending | undefined {
    const p = this.pending.get(id);
    if (!p) return undefined;
    this.pending.delete(id);
    this.opts.clearTimer(p.timer);
    return p;
  }

  private open(): void {
    this.setState('connecting');
    const socket = this.opts.socketFactory(this.opts.url);
    this.socket = socket;
    socket.onmessage = (ev) => {
      if (socket !== this.socket) return;
      this.onData(ev.data);
    };
    socket.onclose = (ev) => {
      if (socket !== this.socket) return;
      this.onClose(ev.code);
    };
    socket.onerror = () => {
      /* onclose seuraa */
    };
  }

  private onData(data: unknown): void {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(String(data)) as ServerMessage;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
    switch (msg.type) {
      case 'welcome':
        this.attempt = 0;
        this.startPing();
        this.setState('connected');
        this.handlers.onMessage(msg);
        return;
      case 'ok': {
        const p = this.settle(msg.reqId);
        if (p) p.resolve(msg.tableId !== undefined ? { tableId: msg.tableId } : {});
        return;
      }
      case 'error': {
        const p = msg.reqId ? this.settle(msg.reqId) : undefined;
        if (p) p.reject(new ServerError(msg.code, msg.message));
        else this.handlers.onMessage(msg);
        return;
      }
      case 'pong':
        return;
      default:
        this.handlers.onMessage(msg);
    }
  }

  private onClose(code: number): void {
    this.teardown(new Error('Yhteys katkesi'));
    if (this.stopped) return;
    // 4401 = sessio mitätöity/vanhentunut; 4000 = palvelin sulki vanhimman yhteyden.
    // Kättelyvirhe (401) näkyy selaimessa koodina 1006 ilman syytä, joten sitä ei voi erottaa verkkovirheestä.
    const final: CloseReason | null = code === 4401 ? 'unauthorized' : code === 4000 ? 'replaced' : null;
    this.setState('disconnected');
    if (final) {
      this.stopped = true;
      this.handlers.onClosed(final);
      return;
    }
    const delay = this.opts.backoff(this.attempt++);
    this.retryTimer = this.opts.setTimer(() => {
      this.retryTimer = null;
      if (!this.stopped) this.open();
    }, delay);
  }

  private teardown(reason: Error): void {
    if (this.pingTimer !== null) this.opts.clearTimer(this.pingTimer);
    this.pingTimer = null;
    const s = this.socket;
    this.socket = null;
    if (s) {
      s.onmessage = s.onclose = s.onerror = s.onopen = null;
      try {
        s.close();
      } catch {
        /* ohitetaan */
      }
    }
    for (const id of [...this.pending.keys()]) this.settle(id)?.reject(reason);
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) this.opts.clearTimer(this.retryTimer);
    this.retryTimer = null;
  }

  private startPing(): void {
    if (this.pingTimer !== null) this.opts.clearTimer(this.pingTimer);
    const tick = (): void => {
      try {
        this.send({ type: 'ping' });
      } catch {
        /* yhteys katkeamassa */
      }
      this.pingTimer = this.opts.setTimer(tick, this.opts.pingIntervalMs);
    };
    this.pingTimer = this.opts.setTimer(tick, this.opts.pingIntervalMs);
  }
}

/** WS-osoite selaimelle: sama origin, `/ws?token=` (palvelin hyväksyy tokenin kyselyparametrina selaimille). */
export function wsUrl(token: string, loc: { protocol: string; host: string }): string {
  const scheme = loc.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${loc.host}/ws?token=${encodeURIComponent(token)}`;
}
