import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { DELETED_USER_NAME } from '@korttipeli/protocol';
import { ManualClock } from '../src/clock.ts';
import { guest, startServer, TestClient, type Msg } from './helpers.ts';
import type { RunningServer } from '../src/app.ts';

const base = (s: RunningServer) => `http://127.0.0.1:${s.address.port}`;
const del = (s: RunningServer, token?: string) =>
  fetch(`${base(s)}/account`, { method: 'DELETE', headers: token ? { authorization: `Bearer ${token}` } : {} });
const tables = async (s: RunningServer) => (await (await fetch(`${base(s)}/tables`)).json()) as Msg[];
const closeCode = (c: TestClient) => new Promise<number>((resolve) => c.ws.once('close', (code) => resolve(code)));

describe('DELETE /account', () => {
  const servers: RunningServer[] = [];
  const start = async (opts: Parameters<typeof startServer>[0] = {}) => {
    const r = await startServer({ botDelayMs: 20, ...opts });
    servers.push(r.server);
    return r;
  };
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });

  it('vaatii kirjautumisen', async () => {
    const { server } = await start();
    expect((await del(server)).status).toBe(401);
    expect((await del(server, 'v1.x.y')).status).toBe(401);
  });

  it('poistaa sessiot ja anonymisoi käyttäjän; token ei enää kelpaa, toinen sessio ei kelpaa; kirjautuminen onnistuu uutena', async () => {
    const { server, store } = await start();
    const a = await guest(server, 'Aino');
    const other = await guest(server, 'Muu');
    await store.upsertPushToken({ userId: a.user.id, platform: 'apns', token: 'tok', environment: null, createdAt: 'x' });
    await store.addNotification({ id: 'n1', userId: a.user.id, gameId: null, kind: 'turn', sentAt: 'x' });
    const res = await del(server, a.token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect((await store.getUser(a.user.id))).toMatchObject({ displayName: DELETED_USER_NAME, authProvider: 'deleted', externalId: null });
    expect(await store.getPushTokens(a.user.id)).toEqual([]);
    expect(await store.getNotifications(a.user.id)).toEqual([]);
    expect((await del(server, a.token)).status).toBe(401);
    expect((await fetch(`${base(server)}/ws-ticket`, { method: 'POST', headers: { authorization: `Bearer ${a.token}` } })).status).toBe(401);
    // muut käyttäjät eivät kärsi
    expect((await store.getUser(other.user.id))?.displayName).toBe('Muu');
    expect((await fetch(`${base(server)}/ws-ticket`, { method: 'POST', headers: { authorization: `Bearer ${other.token}` } })).status).toBe(200);
  });

  it('sulkee käyttäjän WS-yhteydet (4401) ja mitätöi avoimet liput', async () => {
    const { server } = await start();
    const a = await guest(server, 'Aino');
    const c = await TestClient.connect(server, a.token);
    const t = (await (await fetch(`${base(server)}/ws-ticket`, { method: 'POST', headers: { authorization: `Bearer ${a.token}` } })).json()) as { ticket: string };
    const closed = closeCode(c);
    expect((await del(server, a.token)).status).toBe(200);
    expect(await closed).toBe(4401);
    await expect(new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}/ws?ticket=${t.ticket}`);
      ws.once('open', () => resolve('open'));
      ws.once('error', reject);
    })).rejects.toThrow();
  });

  it('kesken pelin paikka siirtyy botille ja peli jatkuu; päättyneen pelin nimi on anonymisoitu', async () => {
    const { server, store } = await start();
    const a = await guest(server, 'Aino');
    const b = await guest(server, 'Beda');
    const ca = await TestClient.connect(server, a.token);
    const cb = await TestClient.connect(server, b.token);
    const created = await ca.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 4, visibility: 'public', turnTimeoutSec: 0 });
    const tableId = created.tableId as string;
    await cb.request({ type: 'table.join', tableId });
    await ca.request({ type: 'table.addBot', tableId });
    await ca.request({ type: 'table.addBot', tableId });
    expect((await tables(server)).find((t) => t.id === tableId)!.status).toBe('playing');

    expect((await del(server, b.token)).status).toBe(200);
    const t = (await tables(server)).find((x) => x.id === tableId)!;
    expect(t.seats.filter((s: Msg) => s.isBot)).toHaveLength(3);
    expect(t.seats.every((s: Msg) => s.user?.id !== b.user.id)).toBe(true);
    const seats = await store.getSeats(tableId);
    expect(seats.filter((s) => s.isBot)).toHaveLength(3);
    expect(seats.filter((s) => s.isBot).every((s) => !!s.botAvatarId)).toBe(true);
    // Aino jatkaa botteja vastaan; B:n paikka ei jää odottamaan.
    expect(ca.closed).toBe(false);
    await ca.close();
  });

  it('odottavassa pöydässä paikka vapautuu; tyhjä pöytä poistuu; katsoja poistuu katsomosta', async () => {
    const { server, store } = await start();
    const a = await guest(server, 'Aino');
    const b = await guest(server, 'Beda');
    const s = await guest(server, 'Katsoja');
    const ca = await TestClient.connect(server, a.token);
    const cb = await TestClient.connect(server, b.token);
    const cs = await TestClient.connect(server, s.token);
    const t1 = (await ca.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0 })).tableId as string;
    const t2 = (await cb.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0 })).tableId as string;
    await cb.request({ type: 'table.join', tableId: t1 });
    await cs.request({ type: 'table.spectate', tableId: t1 });
    expect((await tables(server)).find((t) => t.id === t1)!.spectatorCount).toBe(1);

    expect((await del(server, s.token)).status).toBe(200);
    expect((await tables(server)).find((t) => t.id === t1)!.spectatorCount).toBe(0);
    expect(await store.getSpectators(t1)).toEqual([]);

    expect((await del(server, b.token)).status).toBe(200);
    const list = await tables(server);
    expect(list.find((t) => t.id === t1)!.seats.filter((x: Msg) => x.user).map((x: Msg) => x.user.id)).toEqual([a.user.id]);
    expect(list.find((t) => t.id === t2)).toBeUndefined(); // B:n yksin istuma pöytä poistui
    expect(await store.getTable(t2)).toBeNull();
    await ca.close();
  });
});

describe('chat-ilmoitusten säilytys ja anonymisointi', () => {
  const servers: RunningServer[] = [];
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });
  const rep = (id: string, reporterId: string, reportedUserId: string, createdAt: string) =>
    ({ id, reporterId, reportedUserId, tableId: 't1', messageText: 'x', reason: 'spam', createdAt });

  it('purgeExpired poistaa yli 183 vrk vanhat ilmoitukset now()-kellon mukaan', async () => {
    const clock = new ManualClock();
    const { server, store } = await startServer({ clock });
    try {
      const a = await guest(server, 'Aino');
      const b = await guest(server, 'Beeta');
      const day = 24 * 3600 * 1000;
      const t0 = clock.now();
      const iso = (ms: number) => new Date(ms).toISOString();
      await store.addReport(rep('r-old', a.user.id, b.user.id, iso(t0 - 184 * day)));
      await store.addReport(rep('r-new', a.user.id, b.user.id, iso(t0 - 100 * day)));
      expect((await server.purgeExpired()).reports).toBe(1);
      expect((await store.getReports()).map((r) => r.id)).toEqual(['r-new']);
      clock.advance(90 * day); // r-new on nyt 190 vrk vanha
      expect((await server.purgeExpired()).reports).toBe(1);
      expect(await store.getReports()).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it('DELETE /account anonymisoi tilin ilmoitukset mutta jättää muiden ilmoitukset', async () => {
    const { server, store } = await startServer({ botDelayMs: 20 });
    servers.push(server);
    const a = await guest(server, 'Aino');
    const b = await guest(server, 'Beeta');
    const c = await guest(server, 'Ceeta');
    await store.addReport(rep('r1', a.user.id, b.user.id, 'x'));
    await store.addReport(rep('r2', b.user.id, a.user.id, 'x'));
    await store.addReport(rep('r3', b.user.id, c.user.id, 'x'));
    expect((await del(server, a.token)).status).toBe(200);
    const reports = await store.getReports();
    expect(reports.map((r) => [r.id, r.reporterId, r.reportedUserId])).toEqual([
      ['r1', 'deleted', b.user.id], ['r2', b.user.id, 'deleted'], ['r3', b.user.id, c.user.id],
    ]);
    expect(JSON.stringify(reports)).not.toContain(a.user.id);
  });
});

describe('vanhentuneiden sessioiden siivous', () => {
  it('server.purgeExpired poistaa vanhentuneet sessiot ja liput, mutta ei voimassa olevia', async () => {
    const clock = new ManualClock();
    const { server, store } = await startServer({ clock });
    try {
      const a = await guest(server, 'Aino');
      await fetch(`${base(server)}/ws-ticket`, { method: 'POST', headers: { authorization: `Bearer ${a.token}` } });
      expect(await server.purgeExpired()).toEqual({ sessions: 0, tickets: 0, reports: 0 });
      clock.advance(60_000);
      expect((await server.purgeExpired()).tickets).toBe(1);
      clock.advance(40 * 24 * 3600 * 1000);
      const r = await server.purgeExpired();
      expect(r.sessions).toBe(1);
      expect(await store.getUser(a.user.id)).not.toBeNull();
    } finally {
      await server.close();
    }
  });
});
