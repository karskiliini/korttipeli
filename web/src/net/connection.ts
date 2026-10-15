// WebSocket-asiakas: reqId-vastaukset, ping ja automaattinen uudelleenyhdistys
// eksponentiaalisella viiveellä. Peilaa iOS-asiakkaan WebSocketClient-luokkaa.
// WebSocket, ajastimet ja viiveet ovat injektoitavissa testejä varten.

import type { ClientMessage, ServerMessage } from '@korttipeli/protocol';
import type { Msg } from '@korttipeli/engine';
import { t, tMsg } from '../i18n/index.ts';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';
/** Lopullinen sulkeutumissyy (ei uudelleenyhdistystä). */
export type CloseReason = 'unauthorized' | 'replaced';

export class ServerError extends Error {
  readonly code: string;
  /** Rakenteinen viesti (esim. sääntökoodi `eng.rule.*`), jos palvelin antoi; käännetään näyttöhetkellä. */
  readonly msg?: Msg;
  /** `message` käännetään nykyiselle kielelle, jos palvelin antoi rakenteisen viestin (`msg`); muuten palvelimen teksti. */
  constructor(code: string, message: string, msg?: Msg) {
    super(tMsg(msg, message));
    this.name = 'ServerError';
    this.code = code;
    this.msg = msg;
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

/** Kertakäyttölipun haku epäonnistui, koska sessio ei ole voimassa (401): käsitellään kuin 4401. */
export class UnauthorizedError extends Error {
  constructor(message = t('err.sessionInvalid')) {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export interface ConnectionOptions {
  /** WS-osoite, tai funktio joka hakee tuoreen osoitteen (kertakäyttölippu) ennen jokaista yhteyttä ja uudelleenyhdistystä. */
  url: string | (() => Promise<string>);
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
  private readonly opts: Required<ConnectionOptions>;
  private socket: SocketLike | null = null;
  private state: ConnectionState = 'disconnected';
  private attempt = 0;
  private nextId = 0;
  private stopped = true;
  private pending = new Map<string, Pending>();
  private pingTimer: unknown = null;
  private retryTimer: unknown = null;
  private openGen = 0;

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
    this.openGen++;
    this.clearRetry();
    this.teardown(new Error(t('err.connectionClosed')));
    this.setState('disconnected');
  }

  /** Lähettää viestin ilman vastausodotusta. */
  send(message: ClientMessage): void {
    if (this.state !== 'connected' || !this.socket) throw new Error(t('err.noConnection'));
    this.socket.send(JSON.stringify(message));
  }

  /** Lähettää viestin reqId:llä ja odottaa `ok`-vastausta (tai hylkää palvelimen virheellä). */
  request(message: ClientMessage): Promise<{ tableId?: string }> {
    if (this.state !== 'connected' || !this.socket) return Promise.reject(new Error(t('err.noConnection')));
    const id = `q${++this.nextId}`;
    const socket = this.socket;
    return new Promise((resolve, reject) => {
      const timer = this.opts.setTimer(() => {
        if (this.pending.delete(id)) reject(new Error(t('err.noResponse')));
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
    const { url } = this.opts;
    if (typeof url === 'string') return this.attach(url);
    const gen = ++this.openGen;
    url().then(
      (u) => {
        if (gen === this.openGen && !this.stopped) this.attach(u);
      },
      (e: unknown) => {
        if (gen !== this.openGen || this.stopped) return;
        if (e instanceof UnauthorizedError) {
          this.stopped = true;
          this.setState('disconnected');
          this.handlers.onClosed('unauthorized');
        } else this.scheduleRetry();
      },
    );
  }

  private attach(url: string): void {
    const socket = this.opts.socketFactory(url);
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
        if (p) p.reject(new ServerError(msg.code, msg.message, msg.msg));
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
    this.teardown(new Error(t('err.connectionLost')));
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
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    this.setState('disconnected');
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

/** WS-osoite selaimelle: sama origin, `/ws?ticket=` (kertakäyttölippu, ks. fetchWsTicket). Sessiotokenia ei laiteta URL:iin. */
export function wsUrl(ticket: string, loc: { protocol: string; host: string }): string {
  const scheme = loc.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${loc.host}/ws?ticket=${encodeURIComponent(ticket)}`;
}
