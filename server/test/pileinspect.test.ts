// Pöytäasetus pileInspect (lyöntipakan tutkiminen viuhkana, SPEC §10): pelikohtainen oletus, ohitus,
// välitys kaikille, validointi, säilyminen rematchissa ja restoressa.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '@korttipeli/engine';
import { PILE_INSPECT_DEFAULTS } from '@korttipeli/protocol';
import { SqliteStore } from '../src/store.ts';
import { guest, startServer, TestClient } from './helpers.ts';

const BIG = { rateLimitPerSec: 100000, rateBurst: 100000 };
const create = (gameType: string, extra: Record<string, unknown> = {}) => ({
  type: 'table.create', gameType, variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0, ...extra,
});

describe('pileInspect', () => {
  it('oletus per peli, eksplisiittinen true/false ohittaa, välittyy lobbyyn, pelaajalle ja katsojalle', async () => {
    const { server } = await startServer(BIG);
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const lobby = await TestClient.connect(server, (await guest(server, 'Lobby')).token);
      await lobby.request({ type: 'lobby.subscribe' });
      for (const g of GAMES) {
        const cg = await TestClient.connect(server, (await guest(server, `P-${g.id}`)).token);
        const r = await cg.request(create(g.id, { seats: g.defaultPlayers ?? g.minPlayers, ...(g.id === 'ristikontra' ? { seats: 4 } : {}) }));
        expect(r, g.id).toMatchObject({ type: 'ok' });
        const st = await cg.waitFor((m) => m.type === 'table.state' && m.table.id === r.tableId);
        expect(st.table.pileInspect, g.id).toBe(PILE_INSPECT_DEFAULTS[g.id]);
      }
      const cb = await TestClient.connect(server, (await guest(server, 'Beda')).token);
      const on = (await ca.request(create('paskahousu', { pileInspect: true }))).tableId as string;
      const off = (await cb.request(create('ristikontra', { pileInspect: false, seats: 4 }))).tableId as string;
      const pick = (c: TestClient, id: string) => () => c.messages.filter((m) => m.type === 'lobby.table' && m.table.id === id).at(-1)?.table;
      await lobby.waitFor((m) => m.type === 'lobby.table' && m.table.id === off);
      expect(pick(lobby, on)()?.pileInspect).toBe(true);
      expect(pick(lobby, off)()?.pileInspect).toBe(false);
      const w = await TestClient.connect(server, (await guest(server, 'Katsoja')).token);
      await w.request({ type: 'table.spectate', tableId: on });
      expect((await w.waitFor((m) => m.type === 'table.state' && m.table.id === on)).table.pileInspect).toBe(true);
    } finally {
      await server.close();
    }
  });

  it('virheellinen tyyppi hylätään', async () => {
    const { server } = await startServer(BIG);
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      for (const bad of ['true', 1, null, {}]) {
        expect(await ca.request(create('paskahousu', { pileInspect: bad })), JSON.stringify(bad)).toMatchObject({ type: 'error', code: 'bad_request' });
      }
    } finally {
      await server.close();
    }
  });

  it('säilyy uusintapelissä ja palvelimen restoressa (SQLite)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'korttipeli-'));
    const dbPath = join(dir, 'test.sqlite');
    try {
      let store = new SqliteStore(dbPath);
      let { server } = await startServer({ store, ...BIG });
      const a = await guest(server, 'Aino');
      const ca = await TestClient.connect(server, a.token);
      // Oletus on päällä (ristikontra), joten kokeillaan ohitusta pois; toinen pöytä: oletuksen vastainen päällä.
      const t1 = (await ca.request(create('seiskanvaihto', { fillWithBots: true, pileInspect: true }))).tableId as string;
      const t2 = (await ca.request(create('ristiseiska', { pileInspect: false }))).tableId as string;
      const t3 = (await ca.request(create('ramina'))).tableId as string;
      ca.autoplay = true;
      ca.kick(t1);
      await ca.waitFor((m) => m.type === 'game.over' && m.tableId === t1, 30000);
      expect((await ca.request({ type: 'table.rematch', tableId: t1 })).type).toBe('ok');
      const st = await ca.waitFor((m) => m.type === 'table.state' && m.table.id === t1 && m.table.status === 'playing' && ca.messages.indexOf(m) > ca.messages.findLastIndex((x) => x.type === 'game.over'));
      expect(st.table.pileInspect).toBe(true);
      ca.autoplay = false;
      await ca.close();
      await server.close();
      await store.close();

      store = new SqliteStore(dbPath);
      ({ server } = await startServer({ store, ...BIG }));
      const ca2 = await TestClient.connect(server, a.token);
      const lobby = await TestClient.connect(server, (await guest(server, 'Lobby')).token);
      await lobby.request({ type: 'lobby.subscribe' });
      const res = await fetch(`http://127.0.0.1:${server.address.port}/tables`);
      const tables = (await res.json()) as { id: string; pileInspect?: boolean }[];
      const by = (id: string) => tables.find((t) => t.id === id)?.pileInspect;
      expect(by(t1)).toBe(true);
      expect(by(t2)).toBe(false);
      expect(by(t3)).toBe(PILE_INSPECT_DEFAULTS.ramina);
      await ca2.close();
      await server.close();
      await store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
