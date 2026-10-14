// Valepaska palvelimen kautta: vuoron ulkopuolinen epäily WS:llä, ei vuoroaikaa/pakotusta epäilijälle,
// ja botit pelaavat valepaskan loppuun.

import { describe, expect, it } from 'vitest';
import { ManualClock } from '../src/clock.ts';
import { guest, startServer, TestClient, until } from './helpers.ts';

const notices = (c: TestClient, kind: string) => c.messages.filter((m) => m.type === 'table.notice' && m.kind === kind);

describe('valepaska palvelimella', () => {
  it('vuoron ulkopuolinen ihminen epäilee WS:n kautta; hänelle ei tule vuoroaikaa eikä pakotettua siirtoa', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock });
    try {
      const names = ['Aino', 'Beda', 'Cecil'];
      const clients: TestClient[] = [];
      for (const n of names) clients.push(await TestClient.connect(server, (await guest(server, n)).token));
      const created = await clients[0].request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { bluffMode: 'valepaska' }, seats: 3, visibility: 'public',
        turnTimeoutSec: 60, fillWithBots: false,
      });
      expect(created.type).toBe('ok');
      const tableId = created.tableId as string;
      for (const c of clients.slice(1)) expect((await c.request({ type: 'table.join', tableId })).type).toBe('ok');
      for (const c of clients) await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      const seatOf = (c: TestClient) => c.mySeat.get(tableId)!;
      const bySeat = (s: number) => clients.find((c) => seatOf(c) === s)!;

      // Alkuvuoro: vain yksi vuoropaikka, ja vain hän voi siirtää.
      const v0 = clients[0].lastView(tableId)!;
      expect(v0.turn.turnSeats).toHaveLength(1);
      const p = v0.turn.turnSeats[0] as number;
      const mover = bySeat(p);
      const play = mover.lastView(tableId)!.view.legalMoves.find((x: { move: { type: string } }) => x.move.type === 'play')!;
      expect((await mover.request({ type: 'game.move', tableId, move: play.move, seq: mover.lastView(tableId)!.seq })).type).toBe('ok');

      // Nyt vuorossa n; kolmas (t) on vuoron ulkopuolella mutta voi epäillä.
      const n = (p + 1) % 3;
      const t = (p + 2) % 3;
      const tc = bySeat(t);
      await until(() => tc.lastView(tableId)!.turn.activeSeats.includes(t), 3000, 'epäilyoikeus');
      const tv = tc.lastView(tableId)!;
      expect(tv.turn.turnSeats).toEqual([n]);
      expect(tv.turn.activeSeats).toEqual([n, t]);
      expect(tv.view.legalMoves.map((x: { move: { type: string } }) => x.move.type)).toEqual(['challenge']);
      expect(tv.turn.deadline).not.toBeNull(); // yhteinen määräaika kuuluu n:n vuorolle

      // Aika kuluu: muistutus vain vuoropaikalle, ei epäilijälle.
      clock.advance(30_000);
      await until(() => notices(bySeat(n), 'turn_reminder').length === 1, 3000, 'n muistutus');
      expect(notices(tc, 'turn_reminder')).toHaveLength(0);

      // Epäily vuoron ulkopuolelta.
      const r = await tc.request({ type: 'game.move', tableId, move: { type: 'challenge' }, seq: tv.seq });
      expect(r.type, JSON.stringify(r)).toBe('ok');
      const ev = await tc.waitFor((m) => m.type === 'game.event' && m.seq > tv.seq && m.events.some((e: { type: string }) => e.type === 'challenge'));
      const ch = ev.events.find((e: { type: string }) => e.type === 'challenge');
      expect(ch).toMatchObject({ player: t, target: p, outOfTurn: true });
      expect(ev.events.some((e: { type: string }) => e.type === 'reveal')).toBe(true);

      // Uusi tilanne: vuorossa joko n (väärä epäily) tai t (valehtelija jäi kiinni); epäilijää ei ole pakotettu.
      clock.advance(60_000);
      await until(() => notices(bySeat(n), 'turn_timeout').length + notices(tc, 'turn_timeout').length >= 1, 3000, 'aikakatkaisu');
      expect(notices(bySeat(p), 'turn_timeout')).toHaveLength(0);
    } finally {
      await server.close();
    }
  });

  it('vuoron ulkopuolinen ei saa muita siirtoja kuin epäilyn', async () => {
    const { server } = await startServer();
    try {
      const clients: TestClient[] = [];
      for (const n of ['A', 'B', 'C']) clients.push(await TestClient.connect(server, (await guest(server, n)).token));
      const created = await clients[0].request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { bluffMode: 'valepaska' }, seats: 3, visibility: 'public',
        turnTimeoutSec: 0, fillWithBots: false,
      });
      const tableId = created.tableId as string;
      for (const c of clients.slice(1)) await c.request({ type: 'table.join', tableId });
      for (const c of clients) await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      const p = clients[0].lastView(tableId)!.turn.turnSeats[0] as number;
      const bySeat = (s: number) => clients.find((c) => c.mySeat.get(tableId) === s)!;
      const mover = bySeat(p);
      const play = mover.lastView(tableId)!.view.legalMoves.find((x: { move: { type: string } }) => x.move.type === 'play')!;
      await mover.request({ type: 'game.move', tableId, move: play.move, seq: mover.lastView(tableId)!.seq });
      const t = (p + 2) % 3;
      const tc = bySeat(t);
      await until(() => tc.lastView(tableId)!.turn.activeSeats.includes(t), 3000, 'epäilyoikeus');
      const tv = tc.lastView(tableId)!;
      const r = await tc.request({ type: 'game.move', tableId, move: { type: 'pickUp' }, seq: tv.seq });
      expect(r.type).toBe('error');
    } finally {
      await server.close();
    }
  });

  it('botit ja autoplay-ihminen pelaavat valepaskan loppuun', async () => {
    const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await ca.request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { bluffMode: 'valepaska' }, seats: 4, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
      ca.autoplay = true;
      ca.kick(created.tableId as string);
      const over = await ca.waitFor((m) => m.type === 'game.over', 60000);
      expect(over.result.summary).toBeTruthy();
    } finally {
      await server.close();
    }
  }, 70000);
});
