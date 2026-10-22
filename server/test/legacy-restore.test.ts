import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { getGame } from '@korttipeli/engine';
import { SqliteStore } from '../src/store.ts';
import { guest, sleep, startServer, TestClient } from './helpers.ts';

// Autoplay-asiakkaat pelaavat viiveettä koko pelin: ilman isoa rajaa rate_limited pudottaa siirron ja peli jää odottamaan.
const BIG = { rateLimitPerSec: 100000, rateBurst: 100000 };

describe('legacyConfigDefaults restoressa', () => {
  it('vanha tallennettu paskahousu-config saa puuttuvat asetukset entisillä arvoilla ja replay täsmää', async () => {
    const legacy = getGame('paskahousu')!.legacyConfigDefaults as Record<string, unknown>;
    const legacyKeys = Object.keys(legacy);
    expect(legacyKeys.length).toBeGreaterThan(0);
    const dir = mkdtempSync(join(tmpdir(), 'korttipeli-'));
    const dbPath = join(dir, 'test.sqlite');
    try {
      let store = new SqliteStore(dbPath);
      let { server } = await startServer({ store, ...BIG });
      const a = await guest(server, 'Aino');
      const b = await guest(server, 'Beda');
      const ca = await TestClient.connect(server, a.token);
      const cb = await TestClient.connect(server, b.token);
      // Kaikki legacy-avaimet nimenomaisesti entisillä arvoillaan (oletukset ovat uusissa asetuksissa päällä).
      const created = await ca.request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { ...legacy }, seats: 3, visibility: 'public', turnTimeoutSec: 0,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      const tableId = created.tableId as string;
      expect((await cb.request({ type: 'table.join', tableId })).type).toBe('ok');
      expect((await ca.request({ type: 'table.addBot', tableId })).type).toBe('ok');
      ca.autoplay = cb.autoplay = true;
      ca.maxSeq = cb.maxSeq = 25;
      ca.kick(tableId);
      cb.kick(tableId);
      await ca.waitFor((m) => m.type === 'game.view' && m.seq >= 25);
      await sleep(300);
      const before = ca.lastView(tableId)!;
      expect(before.seq).toBeGreaterThanOrEqual(25);
      const stateBefore = await ca.waitFor((m) => m.type === 'table.state' && m.table.id === tableId);
      expect(stateBefore.table.variantConfig).toMatchObject(legacy);
      await Promise.all([ca.close(), cb.close()]);
      await server.close();
      await store.close();

      // Simuloi vanha tallennus: poista legacy-avaimet tallennetusta configista.
      const db = new DatabaseSync(dbPath);
      const row = db.prepare('SELECT variant_config FROM tables WHERE id = ?').get(tableId) as { variant_config: string };
      const cfg = JSON.parse(row.variant_config) as Record<string, unknown>;
      for (const k of legacyKeys) {
        expect(Object.hasOwn(cfg, k), k).toBe(true);
        delete cfg[k];
      }
      db.prepare('UPDATE tables SET variant_config = ? WHERE id = ?').run(JSON.stringify(cfg), tableId);
      db.close();

      store = new SqliteStore(dbPath);
      ({ server } = await startServer({ store, ...BIG }));
      const ca2 = await TestClient.connect(server, a.token);
      const state = await ca2.waitFor((m) => m.type === 'table.state' && m.table.id === tableId);
      expect(state.table.status).toBe('playing');
      expect(state.table.variantConfig).toMatchObject(legacy);
      const view = await ca2.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      expect(view.seq).toBe(before.seq);
      expect(view.view).toEqual(before.view);
      // Pakkosiirron ajastin käynnistyy uudelleen palautuksessa, joten autoMoveAt saa uuden ajan.
      const { autoMoveAt: _a, ...turnAfter } = view.turn ?? {};
      const { autoMoveAt: _b, ...turnBefore } = before.turn ?? {};
      expect(turnAfter).toEqual(turnBefore);
      expect(Boolean(view.turn?.autoMoveAt)).toBe(Boolean(before.turn?.autoMoveAt));

      // peli jatkuu loppuun
      const cb2 = await TestClient.connect(server, b.token);
      await cb2.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      ca2.autoplay = cb2.autoplay = true;
      ca2.kick(tableId);
      cb2.kick(tableId);
      await ca2.waitFor((m) => m.type === 'game.over', 20000);
      await Promise.all([ca2.close(), cb2.close()]);
      await server.close();
      await store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30000);
});
