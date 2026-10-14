import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { guest, startServer, TestClient, sleep } from './helpers.ts';
import { SqliteStore } from '../src/store.ts';
import type { RunningServer } from '../src/app.ts';

const CREATE = { type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0 };
const chats = (c: TestClient) => c.messages.filter((m) => m.type === 'chat.message');

describe('katsojan hiljennys ja bannaus', () => {
  const servers: RunningServer[] = [];
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });

  /** Pöytä: Aino (isäntä) ja Beda istuvat, Kati katsoo; kolmas paikka vapaa. */
  async function setup(opts: Parameters<typeof startServer>[0] = {}) {
    const { server, store } = await startServer(opts);
    servers.push(server);
    const a = await guest(server, 'Aino');
    const b = await guest(server, 'Beda');
    const k = await guest(server, 'Kati');
    const ca = await TestClient.connect(server, a.token);
    const cb = await TestClient.connect(server, b.token);
    const ck = await TestClient.connect(server, k.token);
    const tableId = (await ca.request(CREATE)).tableId as string;
    await cb.request({ type: 'table.join', tableId });
    await ck.request({ type: 'table.spectate', tableId });
    return { server, store, a, b, k, ca, cb, ck, tableId };
  }
  const lastState = (c: TestClient) => c.messages.filter((m) => m.type === 'table.state').at(-1)!;

  it('table.state sisältää katsojalistan hiljennystilalla', async () => {
    const { k, ca, tableId } = await setup();
    await ca.request({ type: 'game.resync', tableId });
    expect(lastState(ca).spectators).toEqual([{ user: k.user, muted: false }]);
  });

  describe('hiljennys', () => {
    it('hiljentäjä ei saa katsojan viestejä, muut saavat; poisto palauttaa viestit; vain hiljentäjän näkymä', async () => {
      const { k, ca, cb, ck, tableId } = await setup();
      expect((await ca.request({ type: 'table.mute', tableId, userId: k.user.id })).type).toBe('ok');
      expect(lastState(ca).spectators).toEqual([{ user: k.user, muted: true }]);
      await ck.request({ type: 'chat.send', tableId, text: 'huhuu' });
      await cb.waitFor((m) => m.type === 'chat.message' && m.text === 'huhuu');
      await ck.waitFor((m) => m.type === 'chat.message' && m.text === 'huhuu');
      await sleep(30);
      expect(chats(ca)).toEqual([]);
      // Bedan näkymä ei muutu
      await cb.request({ type: 'game.resync', tableId });
      expect(lastState(cb).spectators).toEqual([{ user: k.user, muted: false }]);

      expect((await ca.request({ type: 'table.unmute', tableId, userId: k.user.id })).type).toBe('ok');
      await ck.request({ type: 'chat.send', tableId, text: 'taas' });
      await ca.waitFor((m) => m.type === 'chat.message' && m.text === 'taas');
    });

    it('validoi: ei omaa itseä, kohteen pitää olla katsoja, ulkopuolinen ei voi hiljentää', async () => {
      const { server, a, b, ca, tableId } = await setup();
      expect(await ca.request({ type: 'table.mute', tableId, userId: a.user.id })).toMatchObject({ type: 'error', code: 'bad_request' });
      expect(await ca.request({ type: 'table.mute', tableId, userId: b.user.id })).toMatchObject({ type: 'error', code: 'not_found' });
      expect(await ca.request({ type: 'table.mute', tableId, userId: 'ei-ole' })).toMatchObject({ type: 'error', code: 'not_found' });
      expect(await ca.request({ type: 'table.mute', tableId: 'ei-ole', userId: b.user.id })).toMatchObject({ type: 'error', code: 'not_found' });
      expect(await ca.request({ type: 'table.mute', tableId })).toMatchObject({ type: 'error', code: 'bad_request' });
      const outsider = await TestClient.connect(server, (await guest(server, 'Ulko')).token);
      expect(await outsider.request({ type: 'table.mute', tableId, userId: b.user.id })).toMatchObject({ type: 'error', code: 'not_seated' });
    });

    it('katsoja voi hiljentää toisen katsojan', async () => {
      const { server, k, ck, ca, tableId } = await setup();
      const ck2 = await TestClient.connect(server, (await guest(server, 'Kalle')).token);
      await ck2.request({ type: 'table.spectate', tableId });
      await ck2.request({ type: 'table.mute', tableId, userId: k.user.id });
      await ck.request({ type: 'chat.send', tableId, text: 'hei' });
      await ca.waitFor((m) => m.type === 'chat.message' && m.text === 'hei');
      await sleep(30);
      expect(chats(ck2)).toEqual([]);
    });
  });

  describe('bannaus', () => {
    it('poistaa katsojan, ilmoittaa hänelle eikä salli uudelleenliittymistä katsojaksi tai pelaajaksi', async () => {
      const { k, ca, ck, tableId } = await setup();
      expect((await ca.request({ type: 'table.ban', tableId, userId: k.user.id })).type).toBe('ok');
      const banned = await ck.waitFor((m) => m.type === 'table.banned');
      expect(banned.tableId).toBe(tableId);
      expect(lastState(ck)).toMatchObject({ mySeat: null, spectating: false });
      expect(lastState(ca).spectators).toEqual([]);
      expect(lastState(ca).table.spectatorCount).toBe(0);
      expect(await ck.request({ type: 'table.spectate', tableId })).toMatchObject({ type: 'error', code: 'forbidden' });
      expect(await ck.request({ type: 'table.join', tableId })).toMatchObject({ type: 'error', code: 'forbidden' });
      // bannattu ei saa enää pöydän chat-viestejä
      await ca.request({ type: 'chat.send', tableId, text: 'pois' });
      await sleep(30);
      expect(chats(ck)).toEqual([]);
      // muu pöytä on sallittu
      const other = (await ca.request(CREATE)).tableId as string;
      expect((await ck.request({ type: 'table.spectate', tableId: other })).type).toBe('ok');
    });

    it('oikeustarkistukset: katsoja ei voi bannata, pelaajaa ei voi bannata, itseä ei, tuntematon kohde', async () => {
      const { server, a, b, k, ca, cb, ck, tableId } = await setup();
      const k2 = await guest(server, 'Kalle');
      const ck2 = await TestClient.connect(server, k2.token);
      await ck2.request({ type: 'table.spectate', tableId });
      expect(await ck.request({ type: 'table.ban', tableId, userId: k2.user.id })).toMatchObject({ type: 'error', code: 'forbidden' });
      expect(await ca.request({ type: 'table.ban', tableId, userId: b.user.id })).toMatchObject({ type: 'error', code: 'forbidden' });
      expect(await cb.request({ type: 'table.ban', tableId, userId: a.user.id })).toMatchObject({ type: 'error', code: 'forbidden' });
      expect(await ca.request({ type: 'table.ban', tableId, userId: a.user.id })).toMatchObject({ type: 'error', code: 'forbidden' });
      expect(await ca.request({ type: 'table.ban', tableId, userId: 'ei-ole' })).toMatchObject({ type: 'error', code: 'not_found' });
      const outsider = await TestClient.connect(server, (await guest(server, 'Ulko')).token);
      expect(await outsider.request({ type: 'table.ban', tableId, userId: k.user.id })).toMatchObject({ type: 'error', code: 'forbidden' });
      // kukaan ei ole bannattu
      expect((await ck.request({ type: 'chat.send', tableId, text: 'vielä täällä' })).type).toBe('ok');
      // ei-isäntäkin istuva pelaaja saa bannata
      expect((await cb.request({ type: 'table.ban', tableId, userId: k2.user.id })).type).toBe('ok');
    });

    it('ban säilyy palvelimen uudelleenkäynnistyksessä', async () => {
      const store = new SqliteStore(':memory:');
      let { server } = await startServer({ store });
      servers.push(server);
      const a = await guest(server, 'Aino');
      const k = await guest(server, 'Kati');
      const ca = await TestClient.connect(server, a.token);
      const ck = await TestClient.connect(server, k.token);
      const tableId = (await ca.request(CREATE)).tableId as string;
      await ck.request({ type: 'table.spectate', tableId });
      await ca.request({ type: 'table.ban', tableId, userId: k.user.id });
      expect(await store.getTableBans(tableId)).toEqual([k.user.id]);
      await Promise.all([ca.close(), ck.close()]);
      await server.close();

      ({ server } = await startServer({ store }));
      servers.push(server);
      const ck2 = await TestClient.connect(server, k.token);
      expect(await ck2.request({ type: 'table.spectate', tableId })).toMatchObject({ type: 'error', code: 'forbidden' });
      expect(await ck2.request({ type: 'table.join', tableId })).toMatchObject({ type: 'error', code: 'forbidden' });
    });
  });

  it('vanha sqlite-kanta ilman table_bans-taulua migroituu', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-'));
    const path = join(dir, 'old.sqlite');
    try {
      const db = new DatabaseSync(path);
      db.exec(readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8'));
      db.exec('DROP TABLE table_bans');
      db.close();
      const store = new SqliteStore(path);
      await store.createUser({ id: 'u1', displayName: 'A', avatarId: 'napoleon', authProvider: 'guest', externalId: null, createdAt: 'x' });
      await store.insertTable(
        { id: 't1', gameType: 'ristiseiska', variantConfig: {}, seats: 2, visibility: 'public', status: 'waiting', createdBy: 'u1', turnTimeoutSec: 0, createdAt: 'x' },
        [{ tableId: 't1', index: 0, userId: 'u1', isBot: false }],
      );
      await store.addTableBan('t1', 'u1', 'u1', 'x');
      expect(await store.getTableBans('t1')).toEqual(['u1']);
      await store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
