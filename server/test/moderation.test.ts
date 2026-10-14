import { afterEach, describe, expect, it } from 'vitest';
import { guest, startServer, TestClient, sleep, type Msg } from './helpers.ts';
import type { RunningServer } from '../src/app.ts';

const base = (s: RunningServer) => `http://127.0.0.1:${s.address.port}`;
const call = (s: RunningServer, method: string, path: string, token?: string, body?: unknown) =>
  fetch(`${base(s)}${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

describe('chat-moderointi (App Store 1.2)', () => {
  const servers: RunningServer[] = [];
  const start = async (opts: Parameters<typeof startServer>[0] = {}) => {
    const r = await startServer({ botDelayMs: 20, ...opts });
    servers.push(r.server);
    return r;
  };
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });

  /** Kolme pelaajaa samassa odottavassa pöydässä. */
  async function setup(opts: Parameters<typeof startServer>[0] = {}) {
    const { server, store } = await start(opts);
    const a = await guest(server, 'Aino');
    const b = await guest(server, 'Beda');
    const c = await guest(server, 'Cecil');
    const ca = await TestClient.connect(server, a.token);
    const cb = await TestClient.connect(server, b.token);
    const cc = await TestClient.connect(server, c.token);
    const created = await ca.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 4, visibility: 'public', turnTimeoutSec: 0 });
    const tableId = created.tableId as string;
    await cb.request({ type: 'table.join', tableId });
    await cc.request({ type: 'table.join', tableId });
    return { server, store, a, b, c, ca, cb, cc, tableId };
  }
  const chats = (c: TestClient) => c.messages.filter((m) => m.type === 'chat.message');

  it('suodattaa loukkaavat sanat palvelimella ennen jakelua', async () => {
    const { ca, cb, tableId } = await setup();
    const got = cb.waitNext((m) => m.type === 'chat.message');
    await ca.request({ type: 'chat.send', tableId, text: 'Voi vittu tätä' });
    expect((await got).text).toBe('Voi ***** tätä');
    expect(chats(ca).at(-1)!.text).toBe('Voi ***** tätä');
  });

  describe('esto', () => {
    it('vaatii kirjautumisen, validoi syötteen ja on idempotentti', async () => {
      const { server, a, b } = await setup();
      expect((await call(server, 'GET', '/blocks')).status).toBe(401);
      expect((await call(server, 'POST', '/blocks', undefined, { userId: b.user.id })).status).toBe(401);
      expect((await call(server, 'DELETE', `/blocks/${b.user.id}`)).status).toBe(401);
      expect((await call(server, 'POST', '/blocks', a.token, {})).status).toBe(400);
      expect((await call(server, 'POST', '/blocks', a.token, { userId: a.user.id })).status).toBe(400);
      expect((await call(server, 'POST', '/blocks', a.token, { userId: 'ei-ole' })).status).toBe(404);
      expect((await call(server, 'POST', '/blocks', a.token, { userId: b.user.id })).status).toBe(200);
      expect((await call(server, 'POST', '/blocks', a.token, { userId: b.user.id })).status).toBe(200);
      const list = (await (await call(server, 'GET', '/blocks', a.token)).json()) as { blocked: Msg[] };
      expect(list.blocked).toEqual([b.user]);
      // toisen lista on erillinen
      expect(((await (await call(server, 'GET', '/blocks', b.token)).json()) as { blocked: Msg[] }).blocked).toEqual([]);
    });

    it('estäjä ei saa estetyn viestejä, muut saavat; esto purkautuu DELETE:llä; esto ei estä estäjän omia viestejä', async () => {
      const { server, a, b, ca, cb, cc, tableId } = await setup();
      expect((await call(server, 'POST', '/blocks', a.token, { userId: b.user.id })).status).toBe(200);
      await cb.request({ type: 'chat.send', tableId, text: 'moi kaikki' });
      await cc.waitFor((m) => m.type === 'chat.message' && m.text === 'moi kaikki');
      await cb.waitFor((m) => m.type === 'chat.message' && m.text === 'moi kaikki'); // lähettäjä näkee omansa
      await sleep(30);
      expect(chats(ca)).toEqual([]);
      // a:n viesti menee edelleen b:lle (esto on yksisuuntainen)
      await ca.request({ type: 'chat.send', tableId, text: 'terve' });
      await cb.waitFor((m) => m.type === 'chat.message' && m.text === 'terve');

      expect((await call(server, 'DELETE', `/blocks/${b.user.id}`, a.token)).status).toBe(200);
      expect(((await (await call(server, 'GET', '/blocks', a.token)).json()) as { blocked: Msg[] }).blocked).toEqual([]);
      await cb.request({ type: 'chat.send', tableId, text: 'taas täällä' });
      await ca.waitFor((m) => m.type === 'chat.message' && m.text === 'taas täällä');
    });

    it('esto säilyy palvelimen uudelleenkäynnistyksessä (kannasta) ja estää myös uudella yhteydellä', async () => {
      const { server, store, a, b, tableId } = await setup();
      await call(server, 'POST', '/blocks', a.token, { userId: b.user.id });
      await server.close();
      servers.length = 0;
      const { server: s2 } = await start({ store });
      const ca2 = await TestClient.connect(s2, a.token);
      const cb2 = await TestClient.connect(s2, b.token);
      await cb2.request({ type: 'chat.send', tableId, text: 'kuuluuko' });
      await cb2.waitFor((m) => m.type === 'chat.message');
      await sleep(30);
      expect(chats(ca2)).toEqual([]);
    });

    it('estojen määrä on rajattu', async () => {
      const { server, a, b, c } = await setup({ limits: { maxBlocksPerUser: 1 } });
      expect((await call(server, 'POST', '/blocks', a.token, { userId: b.user.id })).status).toBe(200);
      expect((await call(server, 'POST', '/blocks', a.token, { userId: c.user.id })).status).toBe(400);
      expect((await call(server, 'POST', '/blocks', a.token, { userId: b.user.id })).status).toBe(200); // uudelleenesto ok
    });

    it('tilin poisto siivoaa estot (estäjänä ja estettynä)', async () => {
      const { server, store, a, b, c } = await setup();
      await call(server, 'POST', '/blocks', a.token, { userId: b.user.id });
      await call(server, 'POST', '/blocks', c.token, { userId: b.user.id });
      expect((await call(server, 'DELETE', '/account', b.token)).status).toBe(200);
      expect(await store.getBlockedIds(a.user.id)).toEqual([]);
      expect(await store.getBlockedIds(c.user.id)).toEqual([]);
    });
  });

  describe('ilmoitus', () => {
    const report = (b: Msg, extra: Msg = {}) => ({ reportedUserId: b.user.id, tableId: 't1', text: 'loukkaava viesti', reason: 'offensive', ...extra });

    it('tallentaa ilmoituksen ja kirjaa sen lokiin', async () => {
      const lines: string[] = [];
      const logger = { info: (...a: unknown[]) => lines.push(a.join(' ')), warn() {}, error() {} };
      const { server, store, a, b } = await setup({ logger });
      const res = await call(server, 'POST', '/reports', a.token, report(b, { text: '  hei  ' }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      const rows = await store.getReports();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ reporterId: a.user.id, reportedUserId: b.user.id, tableId: 't1', messageText: 'hei', reason: 'offensive' });
      expect(Date.parse(rows[0].createdAt)).not.toBeNaN();
      expect(lines.some((l) => l.startsWith('CHAT-ILMOITUS') && l.includes(b.user.id) && l.includes('"hei"'))).toBe(true);
    });

    it('vaatii kirjautumisen ja validoi kentät', async () => {
      const { server, store, a, b } = await setup();
      expect((await call(server, 'POST', '/reports', undefined, report(b))).status).toBe(401);
      expect((await call(server, 'POST', '/reports', a.token, report(b, { reason: 'x' }))).status).toBe(400);
      expect((await call(server, 'POST', '/reports', a.token, report(b, { text: '   ' }))).status).toBe(400);
      expect((await call(server, 'POST', '/reports', a.token, report(b, { tableId: '' }))).status).toBe(400);
      expect((await call(server, 'POST', '/reports', a.token, report(a))).status).toBe(400);
      expect((await call(server, 'POST', '/reports', a.token, report(b, { reportedUserId: 'ei-ole' }))).status).toBe(404);
      expect(await store.getReports()).toEqual([]);
    });

    it('katkaisee liian pitkän tekstin 300 merkkiin', async () => {
      const { server, store, a, b } = await setup();
      expect((await call(server, 'POST', '/reports', a.token, report(b, { text: 'ä'.repeat(900) }))).status).toBe(200);
      expect((await store.getReports())[0].messageText).toHaveLength(300);
    });

    it('rajaa ilmoitukset käyttäjää kohti (tunnin ikkuna)', async () => {
      const { server, store, a, b } = await setup({ limits: { reportsPerUserPerHour: 2 } });
      expect((await call(server, 'POST', '/reports', a.token, report(b))).status).toBe(200);
      expect((await call(server, 'POST', '/reports', a.token, report(b))).status).toBe(200);
      expect((await call(server, 'POST', '/reports', a.token, report(b))).status).toBe(429);
      expect((await call(server, 'POST', '/reports', b.token, report(a))).status).toBe(200); // toinen käyttäjä ei kärsi
      expect(await store.getReports()).toHaveLength(3);
    });
  });
});

