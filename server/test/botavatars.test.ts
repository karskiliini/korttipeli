import { describe, expect, it } from 'vitest';
import { AVATAR_IDS } from '@korttipeli/protocol';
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
});
