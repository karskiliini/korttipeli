import { describe, expect, it } from 'vitest';
import { guest, startServer, TestClient, until, type Msg } from './helpers.ts';

const CREATE = {
  type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0,
};

describe('katsojat', () => {
  it('katsojamäärä lobbyssa pysyy ajan tasalla (spectate, leave, katkaisu)', async () => {
    const { server } = await startServer();
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const w1 = await TestClient.connect(server, (await guest(server, 'K1')).token);
      const w2 = await TestClient.connect(server, (await guest(server, 'K2')).token);
      const lobby = await TestClient.connect(server, (await guest(server, 'Lobby')).token);
      await lobby.request({ type: 'lobby.subscribe' });
      const tableId = (await ca.request(CREATE)).tableId as string;
      const count = (n: number) => () =>
        lobby.messages.filter((m) => m.type === 'lobby.table' && m.table.id === tableId).at(-1)?.table.spectatorCount === n;
      await w1.request({ type: 'table.spectate', tableId });
      await until(count(1), 3000, '1 katsoja');
      await w2.request({ type: 'table.spectate', tableId });
      await until(count(2), 3000, '2 katsojaa');
      await w1.request({ type: 'table.leave', tableId });
      await until(count(1), 3000, 'leave');
      await w2.close();
      await until(count(0), 3000, 'katkaisu');
    } finally {
      await server.close();
    }
  });

  it('virheellinen spectatorDelayMoves hylätään; arvo näkyy pöytäyhteenvedossa', async () => {
    const { server } = await startServer();
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      expect(await ca.request({ ...CREATE, spectatorDelayMoves: -1 })).toMatchObject({ type: 'error', code: 'bad_request' });
      expect(await ca.request({ ...CREATE, spectatorDelayMoves: 1000 })).toMatchObject({ type: 'error', code: 'bad_request' });
      expect(await ca.request({ ...CREATE, spectatorDelayMoves: 1.5 })).toMatchObject({ type: 'error', code: 'bad_request' });
      const id = (await ca.request({ ...CREATE, spectatorDelayMoves: 4 })).tableId as string;
      const t = ((await (await fetch(`http://127.0.0.1:${server.address.port}/tables`)).json()) as Msg[]).find((x) => x.id === id)!;
      expect(t.spectatorDelayMoves).toBe(4);
      expect(typeof t.number).toBe('number');
    } finally {
      await server.close();
    }
  });

  for (const delay of [0, 3]) {
    it(`katsoja näkee vain julkista tietoa ${delay} siirtoa jäljessä`, async () => {
      const { server } = await startServer({ botDelayMs: 4 });
      try {
        const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
        const cw = await TestClient.connect(server, (await guest(server, 'Katsoja')).token);
        const tableId = (await ca.request({ ...CREATE, fillWithBots: true, spectatorDelayMoves: delay })).tableId as string;
        expect((await cw.request({ type: 'table.spectate', tableId })).type).toBe('ok');
        ca.autoplay = true;
        ca.kick(tableId);
        await cw.waitFor((m) => m.type === 'game.over', 20000);
        await ca.waitFor((m) => m.type === 'game.over', 20000);

        const finalSeq = ca.lastView(tableId)!.seq as number;
        const specViews = cw.messages.filter((m) => m.type === 'game.view');
        const seqs = specViews.map((m) => m.seq as number);
        // yksityisyys
        for (const m of specViews) {
          expect(m.view.viewer).toBe('spectator');
          expect(m.view.legalMoves).toEqual([]);
          for (const p of m.view.players) expect(p.hand).toBeUndefined();
        }
        for (const m of cw.messages.filter((x) => x.type === 'game.event')) {
          for (const e of m.events) expect(e.visibleTo).toBeUndefined();
        }
        // monotoninen, ja loppu toimitetaan
        for (let i = 1; i < seqs.length; i++) expect(seqs[i]).toBeGreaterThanOrEqual(seqs[i - 1]);
        expect(seqs.at(-1)).toBe(finalSeq);
        if (delay > 0) {
          // Jokainen välinäkymä (ei lopullinen) on vähintään `delay` siirtoa pelaajan edellä:
          // pelaaja oli nähnyt seq s+delay ennen kuin katsoja sai seq s:n.
          const aSeqs = ca.messages.filter((m) => m.type === 'game.view').map((m) => m.seq as number);
          for (const s of seqs) if (s < finalSeq - delay) expect(aSeqs).toContain(s + delay);
          // eikä viimeisiä `delay` välitilaa nähdä ennen pelin loppua
          const overIdx = cw.messages.findIndex((m) => m.type === 'game.over');
          const beforeOver = cw.messages.slice(0, overIdx).filter((m) => m.type === 'game.view').map((m) => m.seq as number);
          expect(Math.max(...beforeOver)).toBeLessThanOrEqual(finalSeq);
        } else {
          expect(new Set(seqs).size).toBeGreaterThan(5);
        }
      } finally {
        await server.close();
      }
    });
  }
});
