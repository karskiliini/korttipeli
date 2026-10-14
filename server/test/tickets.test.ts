import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { WsTicketResponse } from '@korttipeli/protocol';
import { ManualClock } from '../src/clock.ts';
import { SESSION_TTL_MS } from '../src/auth.ts';
import { guest, startServer, until } from './helpers.ts';
import type { RunningServer } from '../src/app.ts';

const base = (s: RunningServer) => `http://127.0.0.1:${s.address.port}`;

function getTicket(s: RunningServer, token?: string): Promise<Response> {
  return fetch(`${base(s)}/ws-ticket`, { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {} });
}

async function ticketFor(s: RunningServer, token: string): Promise<string> {
  const r = await getTicket(s, token);
  expect(r.status).toBe(200);
  return ((await r.json()) as WsTicketResponse).ticket;
}

/** Avaa WS annetulla kyselyosalla; palauttaa 'open' tai HTTP-tilakoodin. */
function open(s: RunningServer, query: string): Promise<{ result: number | 'open'; ws?: WebSocket }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${s.address.port}/ws${query}`);
    ws.once('open', () => resolve({ result: 'open', ws }));
    ws.once('unexpected-response', (_q, res) => resolve({ result: res.statusCode ?? 0 }));
    ws.once('error', () => undefined);
  });
}

describe('WS-lippu', () => {
  it('POST /ws-ticket vaatii Bearer-tokenin ja palauttaa 32-tavuisen base64url-lipun', async () => {
    const { server } = await startServer();
    try {
      expect((await getTicket(server)).status).toBe(401);
      expect((await getTicket(server, 'roska')).status).toBe(401);
      const a = await guest(server, 'Aino');
      const r = await getTicket(server, a.token);
      expect(r.headers.get('cache-control')).toBe('no-store');
      const body = (await r.json()) as WsTicketResponse;
      expect(body.expiresInSec).toBe(30);
      expect(body.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(Buffer.from(body.ticket, 'base64url')).toHaveLength(32);
      expect(await ticketFor(server, a.token)).not.toBe(body.ticket);
    } finally {
      await server.close();
    }
  });

  it('lippu toimii kerran', async () => {
    const { server } = await startServer();
    try {
      const a = await guest(server, 'Aino');
      const t = await ticketFor(server, a.token);
      const first = await open(server, `?ticket=${t}`);
      expect(first.result).toBe('open');
      first.ws?.close();
      expect((await open(server, `?ticket=${t}`)).result).toBe(401);
    } finally {
      await server.close();
    }
  });

  it('lippu vanhenee 30 s kuluttua', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock });
    try {
      const a = await guest(server, 'Aino');
      const old = await ticketFor(server, a.token);
      const fresh = await ticketFor(server, a.token);
      clock.advance(29_000);
      const ok = await open(server, `?ticket=${fresh}`);
      expect(ok.result).toBe('open');
      ok.ws?.close();
      clock.advance(1_000);
      expect((await open(server, `?ticket=${old}`)).result).toBe(401);
    } finally {
      await server.close();
    }
  });

  it('väärä, puuttuva ja tyhjä lippu hylätään; ?token= ei enää kelpaa', async () => {
    const { server } = await startServer();
    try {
      const a = await guest(server, 'Aino');
      expect((await open(server, '')).result).toBe(401);
      expect((await open(server, '?ticket=')).result).toBe(401);
      expect((await open(server, '?ticket=vaara')).result).toBe(401);
      expect((await open(server, `?ticket=${'x'.repeat(5000)}`)).result).toBe(401);
      expect((await open(server, `?token=${encodeURIComponent(a.token)}`)).result).toBe(401);
      // sessiotoken lippuna ei kelpaa
      expect((await open(server, `?ticket=${encodeURIComponent(a.token)}`)).result).toBe(401);
    } finally {
      await server.close();
    }
  });

  it('Authorization-otsake toimii edelleen (iOS)', async () => {
    const { server } = await startServer();
    try {
      const a = await guest(server, 'Aino');
      const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}/ws`, { headers: { authorization: `Bearer ${a.token}` } });
      await new Promise((res, rej) => (ws.once('open', res), ws.once('error', rej)));
      ws.close();
    } finally {
      await server.close();
    }
  });

  it('lipulla avattu yhteys sulkeutuu 4401:llä, kun sessio mitätöidään', async () => {
    const clock = new ManualClock();
    const { server, store } = await startServer({ clock, limits: { sessionCheckIntervalMs: 1000 } });
    try {
      const a = await guest(server, 'Aino');
      const { ws } = await open(server, `?ticket=${await ticketFor(server, a.token)}`);
      let code = 0;
      ws!.on('close', (c) => (code = c));
      const sid = JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url').toString()).sid as string;
      await store.deleteSession(sid);
      clock.advance(1500);
      ws!.send(JSON.stringify({ type: 'ping' }));
      await until(() => code !== 0, 3000, 'suljettu');
      expect(code).toBe(4401);
    } finally {
      await server.close();
    }
  });

  it('lipulla avattu yhteys sulkeutuu, kun sessio vanhenee', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, limits: { sessionCheckIntervalMs: 1000 } });
    try {
      const a = await guest(server, 'Aino');
      const { ws } = await open(server, `?ticket=${await ticketFor(server, a.token)}`);
      let code = 0;
      ws!.on('close', (c) => (code = c));
      clock.advance(SESSION_TTL_MS + 5000);
      ws!.send(JSON.stringify({ type: 'ping' }));
      await until(() => code !== 0, 3000, 'suljettu');
      expect(code).toBe(4401);
    } finally {
      await server.close();
    }
  });

  it('mitätöidyn session lippu ei kelpaa', async () => {
    const { server, store } = await startServer();
    try {
      const a = await guest(server, 'Aino');
      const t = await ticketFor(server, a.token);
      const sid = JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url').toString()).sid as string;
      await store.deleteSession(sid);
      expect((await open(server, `?ticket=${t}`)).result).toBe(401);
    } finally {
      await server.close();
    }
  });

  it('käyttäjäkohtainen raja poistaa vanhimman lipun', async () => {
    const { server } = await startServer({ limits: { maxWsTicketsPerUser: 2 } });
    try {
      const a = await guest(server, 'Aino');
      const b = await guest(server, 'Beda');
      const t1 = await ticketFor(server, a.token);
      const t2 = await ticketFor(server, a.token);
      const tb = await ticketFor(server, b.token);
      const t3 = await ticketFor(server, a.token);
      expect((await open(server, `?ticket=${t1}`)).result).toBe(401);
      for (const t of [t2, t3, tb]) {
        const r = await open(server, `?ticket=${t}`);
        expect(r.result).toBe('open');
        r.ws?.close();
      }
    } finally {
      await server.close();
    }
  });

  it('kokonaisraja poistaa vanhimman lipun eikä estä myöntämistä', async () => {
    const { server } = await startServer({ limits: { maxWsTickets: 2 } });
    try {
      const a = await guest(server, 'Aino');
      const b = await guest(server, 'Beda');
      const c = await guest(server, 'Cecil');
      const ta = await ticketFor(server, a.token);
      const tb = await ticketFor(server, b.token);
      const tc = await ticketFor(server, c.token);
      expect((await open(server, `?ticket=${ta}`)).result).toBe(401);
      for (const t of [tb, tc]) {
        const r = await open(server, `?ticket=${t}`);
        expect(r.result).toBe('open');
        r.ws?.close();
      }
    } finally {
      await server.close();
    }
  });

  it('käyttäjäkohtainen myöntötahti palauttaa 429 ja vapautuu minuutissa', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, limits: { wsTicketIssuesPerUserPerMin: 2 } });
    try {
      const a = await guest(server, 'Aino');
      const b = await guest(server, 'Beda');
      await ticketFor(server, a.token);
      await ticketFor(server, a.token);
      expect((await getTicket(server, a.token)).status).toBe(429);
      expect((await getTicket(server, b.token)).status).toBe(200);
      clock.advance(61_000);
      expect((await getTicket(server, a.token)).status).toBe(200);
    } finally {
      await server.close();
    }
  });
});
