import { describe, expect, it } from 'vitest';
import { ManualClock } from '../src/clock.ts';
import { Serial } from '../src/errors.ts';
import { SESSION_TTL_MS } from '../src/auth.ts';
import { guest, startServer, TestClient, until, type Msg } from './helpers.ts';
import type { RunningServer } from '../src/app.ts';

const WAIT = { type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0 };
const BOTS = { ...WAIT, fillWithBots: true };

async function user(server: RunningServer, name: string) {
  const a = await guest(server, name);
  return { ...a, c: await TestClient.connect(server, a.token) };
}

describe('pöytärajat', () => {
  it('fillWithBots-pöydät (playing) lasketaan käyttäjän rajaan', async () => {
    const { server } = await startServer({ limits: { maxTablesPerUser: 2 } });
    try {
      const a = await user(server, 'Aino');
      expect((await a.c.request(BOTS)).type).toBe('ok');
      expect((await a.c.request(WAIT)).type).toBe('ok');
      const r = await a.c.request(BOTS);
      expect(r).toMatchObject({ type: 'error', code: 'conflict' });
    } finally {
      await server.close();
    }
  });

  it('rinnakkaiset luonnit usealla yhteydellä eivät ohita rajaa (TOCTOU)', async () => {
    const { server } = await startServer({ limits: { maxTablesPerUser: 2 } });
    try {
      const a = await guest(server, 'Aino');
      const conns = await Promise.all([1, 2, 3, 4, 5].map(() => TestClient.connect(server, a.token)));
      const res = await Promise.all(conns.map((c) => c.request(WAIT)));
      expect(res.filter((r) => r.type === 'ok')).toHaveLength(2);
      expect(res.filter((r) => r.type === 'error' && r.code === 'conflict')).toHaveLength(3);
    } finally {
      await server.close();
    }
  });

  it('globaali pöytäkatto', async () => {
    const { server } = await startServer({ limits: { maxTables: 2 } });
    try {
      const a = await user(server, 'Aino');
      const b = await user(server, 'Beda');
      expect((await a.c.request(WAIT)).type).toBe('ok');
      expect((await b.c.request(WAIT)).type).toBe('ok');
      expect(await a.c.request(WAIT)).toMatchObject({ type: 'error', code: 'conflict' });
    } finally {
      await server.close();
    }
  });
});

const seatConnected = async (server: RunningServer): Promise<boolean | undefined> => {
  const res = await fetch(`http://127.0.0.1:${server.address.port}/tables`);
  return ((await res.json()) as Msg[])[0]?.seats[0].connected;
};

describe('odottavan pöydän TTL', () => {
  it('poistaa pöydän kun kukaan ei ole yhteydessä TTL:n ajan; yhteys peruuttaa', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, limits: { waitingTableTtlMs: 30 * 60_000 } });
    try {
      const a = await user(server, 'Aino');
      const w = await user(server, 'Watcher');
      await w.c.request({ type: 'lobby.subscribe' });
      const id = (await a.c.request(WAIT)).tableId as string;
      await w.c.waitFor((m) => m.type === 'lobby.table' && m.table.id === id);
      await a.c.close();
      while ((await seatConnected(server)) !== false) await new Promise((r) => setTimeout(r, 5));
      clock.advance(29 * 60_000);
      // palaa ennen TTL:ää -> ajastin peruuntuu
      const a2 = await TestClient.connect(server, a.token);
      while ((await seatConnected(server)) !== true) await new Promise((r) => setTimeout(r, 5));
      clock.advance(5 * 60_000);
      expect(w.c.messages.some((m) => m.type === 'lobby.tableRemoved')).toBe(false);
      await a2.close();
      while ((await seatConnected(server)) !== false) await new Promise((r) => setTimeout(r, 5));
      clock.advance(31 * 60_000);
      await w.c.waitFor((m) => m.type === 'lobby.tableRemoved' && m.tableId === id, 3000);
      const res = await fetch(`http://127.0.0.1:${server.address.port}/tables`);
      expect(await res.json()).toEqual([]);
    } finally {
      await server.close();
    }
  });
});

describe('katsojarajat', () => {
  it('katsojia per pöytä ja katsottavia pöytiä per käyttäjä', async () => {
    const { server } = await startServer({ limits: { maxSpectatorsPerTable: 1, maxSpectatedTablesPerUser: 1 } });
    try {
      const host = await user(server, 'Isanta');
      const t1 = (await host.c.request(WAIT)).tableId as string;
      const t2 = (await host.c.request(WAIT)).tableId as string;
      const s1 = await user(server, 'S1');
      const s2 = await user(server, 'S2');
      expect((await s1.c.request({ type: 'table.spectate', tableId: t1 })).type).toBe('ok');
      expect(await s2.c.request({ type: 'table.spectate', tableId: t1 })).toMatchObject({ type: 'error', code: 'table_full' });
      expect(await s1.c.request({ type: 'table.spectate', tableId: t2 })).toMatchObject({ type: 'error', code: 'conflict' });
      // uudelleenkatsominen samaa pöytää on idempotenttia
      expect((await s1.c.request({ type: 'table.spectate', tableId: t1 })).type).toBe('ok');
    } finally {
      await server.close();
    }
  });
});

describe('yhteysrajat', () => {
  it('liian monta yhteyttä: vanhin suljetaan', async () => {
    const { server } = await startServer({ limits: { maxConnectionsPerUser: 2 } });
    try {
      const a = await guest(server, 'Aino');
      const c1 = await TestClient.connect(server, a.token);
      const c2 = await TestClient.connect(server, a.token);
      const c3 = await TestClient.connect(server, a.token);
      await until(() => c1.closed, 3000, 'vanhin suljettu');
      expect(c2.closed).toBe(false);
      expect(c3.closed).toBe(false);
    } finally {
      await server.close();
    }
  });

  it('Serial laskee jonon pituuden', async () => {
    const s = new Serial();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const p1 = s.run(() => gate);
    const p2 = s.run(() => undefined);
    expect(s.pending).toBe(2);
    release();
    await Promise.all([p1, p2]);
    await Promise.resolve();
    expect(s.pending).toBe(0);
  });

  it('viestijono täynnä: rate_limited ja yhteys suljetaan', async () => {
    const { server } = await startServer({ limits: { maxQueuedMessages: 2 }, rateBurst: 1000, rateLimitPerSec: 1000 });
    try {
      const a = await user(server, 'Aino');
      for (let i = 0; i < 50; i++) a.c.send({ ...WAIT, visibility: 'private' });
      await until(() => a.c.closed, 5000, 'suljettu');
      expect(a.c.messages.some((m) => m.type === 'error' && m.code === 'rate_limited')).toBe(true);
    } finally {
      await server.close();
    }
  });
});

describe('vieraskirjautumisen rajoitus', () => {
  const post = (server: RunningServer, headers: Record<string, string> = {}) =>
    fetch(`http://127.0.0.1:${server.address.port}/auth/guest`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ displayName: 'X' }),
    });

  it('X-Forwarded-For huomioidaan vain trustProxy-tilassa', async () => {
    const trusted = await startServer({ limits: { trustProxy: true, guestLoginsPerIpPerMin: 2 } });
    const plain = await startServer({ limits: { guestLoginsPerIpPerMin: 2 } });
    try {
      expect((await post(trusted.server, { 'x-forwarded-for': '9.9.9.9, 1.1.1.1' })).status).toBe(200);
      expect((await post(trusted.server, { 'x-forwarded-for': '1.1.1.1' })).status).toBe(200);
      // asiakkaan väärentämä etuliite ei kierrä rajaa (proxyn lisäämä viimeinen arvo ratkaisee)
      expect((await post(trusted.server, { 'x-forwarded-for': '8.8.8.8, 1.1.1.1' })).status).toBe(429);
      expect((await post(trusted.server, { 'x-forwarded-for': '2.2.2.2' })).status).toBe(200);
      // ilman luottoa otsake ei kierrä rajaa
      expect((await post(plain.server, { 'x-forwarded-for': 'a' })).status).toBe(200);
      expect((await post(plain.server, { 'x-forwarded-for': 'b' })).status).toBe(200);
      expect((await post(plain.server, { 'x-forwarded-for': 'c' })).status).toBe(429);
    } finally {
      await trusted.server.close();
      await plain.server.close();
    }
  });

  it('globaali minuuttikatto, ikkuna vapautuu ajan kuluessa', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, limits: { trustProxy: true, guestLoginsGlobalPerMin: 3 } });
    try {
      for (const ip of ['1', '2', '3']) expect((await post(server, { 'x-forwarded-for': ip })).status).toBe(200);
      expect((await post(server, { 'x-forwarded-for': '4' })).status).toBe(429);
      clock.advance(61_000);
      expect((await post(server, { 'x-forwarded-for': '4' })).status).toBe(200);
    } finally {
      await server.close();
    }
  });
});

describe('push-token', () => {
  it('sama token siirtyy uudelle käyttäjälle', async () => {
    const { server, store } = await startServer();
    try {
      const a = await guest(server, 'Aino');
      const b = await guest(server, 'Beda');
      const token = 'ab'.repeat(40);
      const reg = (t: string) => fetch(`http://127.0.0.1:${server.address.port}/push/register`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` },
        body: JSON.stringify({ platform: 'apns', token }),
      });
      expect((await reg(a.token)).status).toBe(200);
      expect((await reg(b.token)).status).toBe(200);
      expect(await store.getPushTokens(a.user.id)).toHaveLength(0);
      expect((await store.getPushTokens(b.user.id)).map((x) => x.token)).toEqual([token]);
    } finally {
      await server.close();
    }
  });
});

describe('WS-session voimassaolo', () => {
  it('vanhentunut sessio sulkee yhteyden seuraavasta viestistä', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, limits: { sessionCheckIntervalMs: 1000 } });
    try {
      const a = await user(server, 'Aino');
      expect((await a.c.request({ type: 'ping' })).type).toBe('ok');
      clock.advance(SESSION_TTL_MS + 5000);
      a.c.send({ type: 'ping' });
      await until(() => a.c.closed, 3000, 'suljettu');
    } finally {
      await server.close();
    }
  });

  it('mitätöity sessio sulkee yhteyden', async () => {
    const clock = new ManualClock();
    const { server, store } = await startServer({ clock, limits: { sessionCheckIntervalMs: 1000 } });
    try {
      const a = await user(server, 'Aino');
      const sid = JSON.parse(Buffer.from(a.token.split('.')[1], 'base64url').toString()).sid as string;
      await store.deleteSession(sid);
      clock.advance(1500);
      a.c.send({ type: 'ping' });
      await until(() => a.c.closed, 3000, 'suljettu');
    } finally {
      await server.close();
    }
  });

  it('voimassa oleva sessio pysyy auki', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, limits: { sessionCheckIntervalMs: 1000 } });
    try {
      const a = await user(server, 'Aino');
      clock.advance(5000);
      const r: Msg = await a.c.request({ type: 'ping' });
      expect(r.type).toBe('ok');
      expect(a.c.closed).toBe(false);
    } finally {
      await server.close();
    }
  });
});
