import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AVATAR_IDS } from '@korttipeli/protocol';
import { SqliteStore } from '../src/store.ts';
import { guest, startServer, TestClient, type Msg } from './helpers.ts';

async function guestWith(server: Awaited<ReturnType<typeof startServer>>['server'], displayName: string, avatarId: string) {
  const res = await fetch(`http://127.0.0.1:${server.address.port}/auth/guest`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName, avatarId }),
  });
  return (await res.json()) as Awaited<ReturnType<typeof guest>>;
}

const tableOf = async (server: Awaited<ReturnType<typeof startServer>>['server'], id: string) =>
  ((await (await fetch(`http://127.0.0.1:${server.address.port}/tables`)).json()) as Msg[]).find((t) => t.id === id)!;

describe('bottipaikkojen avatarId', () => {
  it('botit saavat erilliset hahmot, jotka eivät törmää ihmisiin, ja hahmo pysyy kun ihminen poistuu', async () => {
    const { server } = await startServer({ botDelayMs: 20 });
    try {
      const human = await guestWith(server, 'Aino', 'napoleon');
      const other = await guestWith(server, 'Beda', 'kleopatra');
      const ca = await TestClient.connect(server, human.token);
      const cb = await TestClient.connect(server, other.token);
      const created = await ca.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 4, visibility: 'public', turnTimeoutSec: 0 });
      const tableId = created.tableId as string;
      await cb.request({ type: 'table.join', tableId });
      await ca.request({ type: 'table.addBot', tableId });
      let t = await tableOf(server, tableId);
      const bots = t.seats.filter((s: Msg) => s.isBot);
      expect(bots).toHaveLength(1);
      expect(AVATAR_IDS).toContain(bots[0].botAvatarId);
      expect(t.seats.filter((s: Msg) => !s.isBot).every((s: Msg) => s.botAvatarId === undefined)).toBe(true);
      await ca.request({ type: 'table.addBot', tableId }); // täyttää pöydän -> peli alkaa
      t = await tableOf(server, tableId);
      const ids = t.seats.filter((s: Msg) => s.isBot).map((s: Msg) => s.botAvatarId);
      expect(ids).toHaveLength(2);
      expect(new Set(ids).size).toBe(2);
      expect(ids).not.toContain('napoleon');
      expect(ids).not.toContain('kleopatra');
      expect(ids[0]).toBe(bots[0].botAvatarId);

      // ihminen poistuu kesken pelin: hänen paikkansa botiksi, vanhat botit säilyttävät hahmonsa
      expect((await cb.request({ type: 'table.leave', tableId })).type).toBe('ok');
      t = await tableOf(server, tableId);
      const after = t.seats.filter((s: Msg) => s.isBot);
      expect(after).toHaveLength(3);
      const afterIds = after.map((s: Msg) => s.botAvatarId);
      expect(new Set(afterIds).size).toBe(3);
      for (const id of ids) expect(afterIds).toContain(id);
      expect(afterIds).not.toContain('napoleon');
      await Promise.all([ca.close(), cb.close()]);
    } finally {
      await server.close();
    }
  });

  it('hahmot pysyvät samoina palvelimen uudelleenkäynnistyksessä (myös kun ihminen poistui kesken pelin)', async () => {
    const store = new SqliteStore(':memory:');
    let { server } = await startServer({ store, botDelayMs: 20 });
    try {
      const human = await guestWith(server, 'Aino', 'napoleon');
      const other = await guestWith(server, 'Beda', 'kleopatra');
      const ca = await TestClient.connect(server, human.token);
      const cb = await TestClient.connect(server, other.token);
      const tableId = (await ca.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 4, visibility: 'public', turnTimeoutSec: 0 })).tableId as string;
      await cb.request({ type: 'table.join', tableId });
      await ca.request({ type: 'table.addBot', tableId });
      await ca.request({ type: 'table.addBot', tableId });
      await cb.request({ type: 'table.leave', tableId });
      const before = (await tableOf(server, tableId)).seats.map((s: Msg) => s.botAvatarId);
      expect(before.filter(Boolean)).toHaveLength(3);
      await Promise.all([ca.close(), cb.close()]);
      await server.close();

      ({ server } = await startServer({ store, botDelayMs: 20 }));
      const after = (await tableOf(server, tableId)).seats.map((s: Msg) => s.botAvatarId);
      expect(after).toEqual(before);
    } finally {
      await server.close();
    }
  });

  it('vanha tietokanta ilman bot_avatar-saraketta migroituu ja bottien hahmot valitaan ja tallennetaan', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-'));
    const path = join(dir, 'old.sqlite');
    try {
      // Vanha skeema: seats ilman bot_avatar-saraketta.
      const db = new DatabaseSync(path);
      db.exec(readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8').replace(/ {2}bot_avatar TEXT,.*\n/, ''));
      db.exec('ALTER TABLE tables DROP COLUMN spectator_delay_moves');
      db.close();
      const store = new SqliteStore(path);
      await store.createUser({ id: 'u1', displayName: 'A', avatarId: 'napoleon', authProvider: 'guest', externalId: null, createdAt: 'x' });
      expect((await store.getSeats('nope'))).toEqual([]);
      await store.close();
      const again = new SqliteStore(path); // toinen avaus: migraatio idempotentti
      await again.insertTable(
        { id: 't1', gameType: 'ristiseiska', variantConfig: {}, seats: 2, visibility: 'public', status: 'waiting', createdBy: 'u1', turnTimeoutSec: 0, createdAt: 'x' },
        [{ tableId: 't1', index: 0, userId: 'u1', isBot: false }, { tableId: 't1', index: 1, userId: null, isBot: true }],
      );
      await again.close();
      const { server, store: s } = await startServer({ store: new SqliteStore(path) });
      try {
        const t = await tableOf(server, 't1');
        const id = t.seats[1].botAvatarId as string;
        expect(AVATAR_IDS).toContain(id);
        expect((await s.getSeats('t1'))[1].botAvatarId).toBe(id);
      } finally {
        await server.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
