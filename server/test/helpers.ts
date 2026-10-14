import WebSocket from 'ws';
import type { AuthResponse } from '@korttipeli/protocol';
import { createServer, type RunningServer, type ServerOptions } from '../src/app.ts';
import { consoleLogger, silentLogger } from '../src/errors.ts';
import { choosePaskahousuMove } from '../src/bots.ts';
import { SqliteStore, type Store } from '../src/store.ts';
import { PgStore, type PgStoreOptions } from '../src/pgstore.ts';
import { randomUUID } from 'node:crypto';

/** Tuore PgStore omaan skeemaansa (pudotetaan close():ssa). Vaatii TEST_DATABASE_URL. */
export function openTestPg(opts: PgStoreOptions = {}): Promise<PgStore> {
  return PgStore.open(process.env.TEST_DATABASE_URL!, { schema: `t_${randomUUID().replace(/-/g, '')}`, dropSchemaOnClose: true, max: 4, ...opts });
}

/** Palvelintestien oletuskanta: SQLite, tai Postgres kun TEST_STORE=pg ja TEST_DATABASE_URL on asetettu. */
async function defaultStore(): Promise<Store> {
  return process.env.TEST_STORE === 'pg' && process.env.TEST_DATABASE_URL ? openTestPg() : new SqliteStore(':memory:');
}

export const SECRET = 'test-secret-test-secret-1234';

export async function startServer(opts: Partial<ServerOptions> & { store?: Store } = {}): Promise<{ server: RunningServer; store: Store }> {
  const store = opts.store ?? (await defaultStore());
  const server = await createServer({
    store, port: 0, authSecret: SECRET, logger: process.env.DEBUG_TEST ? consoleLogger : silentLogger,
    botDelayMs: 0, finishedLingerMs: 200, ...opts,
  });
  return { server, store };
}

export async function guest(server: RunningServer, displayName: string): Promise<AuthResponse> {
  const res = await fetch(`http://127.0.0.1:${server.address.port}/auth/guest`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  if (!res.ok) throw new Error(`guest ${res.status}`);
  return (await res.json()) as AuthResponse;
}

export type Msg = Record<string, any>;

const PASSIVE = new Set(['pass', 'draw', 'pickUp']);

export class TestClient {
  ws: WebSocket;
  messages: Msg[] = [];
  mySeat = new Map<string, number>();
  /** Pelaa automaattisesti, kun true; pysähtyy kun view.seq >= maxSeq. */
  autoplay = false;
  maxSeq = Infinity;
  private waiters: { pred: (m: Msg) => boolean; resolve: (m: Msg) => void }[] = [];
  private sentSeq = new Map<string, number>();
  private reqCounter = 0;
  closed = false;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data) => {
      const m = JSON.parse(data.toString()) as Msg;
      this.messages.push(m);
      if (m.type === 'table.state') {
        if (m.mySeat !== null) this.mySeat.set(m.table.id, m.mySeat);
      }
      if (m.type === 'game.view') this.maybePlay(m);
      for (const w of [...this.waiters]) {
        if (w.pred(m)) {
          this.waiters.splice(this.waiters.indexOf(w), 1);
          w.resolve(m);
        }
      }
    });
    ws.on('close', () => (this.closed = true));
  }

  static connect(server: RunningServer, token: string): Promise<TestClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}/ws`, { headers: { authorization: `Bearer ${token}` } });
      const c = new TestClient(ws);
      ws.once('open', () => resolve(c));
      ws.once('error', reject);
      ws.once('unexpected-response', (_req, res) => reject(new Error(`HTTP ${res.statusCode}`)));
    });
  }

  send(msg: Msg): void {
    this.ws.send(JSON.stringify(msg));
  }

  /** Lähettää pyynnön ja odottaa ok/error-vastauksen samalla reqId:llä. */
  async request(msg: Msg): Promise<Msg> {
    const reqId = `r${++this.reqCounter}`;
    const p = this.waitFor((m) => (m.type === 'ok' || m.type === 'error') && m.reqId === reqId);
    this.send({ ...msg, reqId });
    return p;
  }

  waitFor(pred: (m: Msg) => boolean, timeoutMs = 8000): Promise<Msg> {
    const existing = this.messages.find(pred);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('waitFor timeout')), timeoutMs);
      this.waiters.push({ pred, resolve: (m) => (clearTimeout(t), resolve(m)) });
    });
  }

  /** Odottaa viestiä, joka saapuu vasta nyt (ohittaa jo vastaanotetut). */
  waitNext(pred: (m: Msg) => boolean, timeoutMs = 8000): Promise<Msg> {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('waitNext timeout')), timeoutMs);
      this.waiters.push({ pred, resolve: (m) => (clearTimeout(t), resolve(m)) });
    });
  }

  lastView(tableId: string): Msg | undefined {
    return this.messages.filter((m) => m.type === 'game.view' && m.tableId === tableId).at(-1);
  }

  /** Pelaa nykyisestä näkymästä, jos on vuoro (käynnistää autoplayn). */
  kick(tableId: string): void {
    const v = this.lastView(tableId);
    if (v) this.maybePlay(v);
  }

  private maybePlay(m: Msg): void {
    if (!this.autoplay || m.seq >= this.maxSeq) return;
    const seat = this.mySeat.get(m.tableId);
    if (seat === undefined || !(m.turn.turnSeats ?? m.turn.activeSeats).includes(seat)) return;
    if (this.sentSeq.get(m.tableId) === m.seq) return;
    const moves = m.view.legalMoves as { move: Msg }[];
    if (moves.length === 0) return;
    const active = moves.filter((x) => !PASSIVE.has(x.move.type) && x.move.type !== 'tryRedKing');
    const pool = active.length > 0 ? active : moves;
    this.sentSeq.set(m.tableId, m.seq);
    let move = pool[Math.floor(Math.random() * pool.length)].move;
    if (m.view.game === 'paskahousu') {
      // Sama valintalogiikka kuin palvelinbotilla (satunnainen peli voi jäädä kakkosketjun livelockiin).
      const pile = (m.view.piles as { id: string; count: number }[]).find((p) => p.id === 'pile');
      move = choosePaskahousuMove(moves.map((x) => x.move as never), pile?.count ?? 0, Math.random);
    }
    this.send({ type: 'game.move', tableId: m.tableId, move, seq: m.seq });
  }

  close(): Promise<void> {
    if (this.closed) return Promise.resolve();
    return new Promise((resolve) => {
      this.ws.once('close', () => resolve());
      this.ws.close();
    });
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Pollaa ehtoa kunnes se on tosi (oikea aika, lyhyt). */
export async function until(cond: () => boolean, timeoutMs = 8000, what = 'ehto'): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error(`until timeout: ${what}`);
    await sleep(3);
  }
}
