import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SqliteStore } from '../src/store.ts';
import { guest, sleep, startServer, TestClient, type Msg } from './helpers.ts';

const CREATE = { type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0 };

/** A luo pöydän, B liittyy, botti täyttää kolmannen paikan -> peli alkaa. */
async function setupGame(server: Parameters<typeof guest>[0]) {
  const a = await guest(server, 'Aino');
  const b = await guest(server, 'Beda');
  const ca = await TestClient.connect(server, a.token);
  const cb = await TestClient.connect(server, b.token);
  const created = await ca.request(CREATE);
  expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
  const tableId = created.tableId as string;
  expect((await cb.request({ type: 'table.join', tableId })).type).toBe('ok');
  expect((await ca.request({ type: 'table.addBot', tableId })).type).toBe('ok');
  return { a, b, ca, cb, tableId };
}

function assertNoLeaks(c: TestClient, tableId: string) {
  const mine = c.mySeat.get(tableId)!;
  for (const m of c.messages) {
    if (m.type === 'game.view') {
      m.view.players.forEach((p: Msg, i: number) => {
        if (i !== mine) expect(p.hand, `viewer ${mine} näkee paikan ${i} käden`).toBeUndefined();
      });
    }
    if (m.type === 'game.event') {
      for (const e of m.events) if (e.visibleTo) expect(e.visibleTo).toContain(mine);
    }
  }
}

describe('integraatio: pelin kulku WebSocketilla', () => {
  it('kaksi käyttäjää + botti pelaa ristiseiskan loppuun; lobby, katsoja, yksityisyys', async () => {
    const { server, store } = await startServer();
    try {
      const watcher = await guest(server, 'Katsoja');
      const cw = await TestClient.connect(server, watcher.token);
      const snap = await cw.request({ type: 'lobby.subscribe' });
      expect(snap.type).toBe('ok');
      expect((await cw.waitFor((m) => m.type === 'lobby.snapshot')).tables).toEqual([]);

      const { ca, cb, tableId } = await setupGame(server);
      const lobbyTable = await cw.waitFor((m) => m.type === 'lobby.table' && m.table.id === tableId && m.table.status === 'playing');
      expect(lobbyTable.table.seats.filter((s: Msg) => s.isBot)).toHaveLength(1);
      expect(lobbyTable.table.configSummary.length).toBeGreaterThan(0);

      // REST näyttää pöydän
      const rest = (await (await fetch(`http://127.0.0.1:${server.address.port}/tables`)).json()) as Msg[];
      expect(rest.map((t) => t.id)).toContain(tableId);

      // katsoja
      expect((await cw.request({ type: 'table.spectate', tableId })).type).toBe('ok');
      const sv = await cw.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      expect(sv.view.viewer).toBe('spectator');
      expect(sv.view.legalMoves).toEqual([]);

      ca.autoplay = cb.autoplay = true;
      ca.kick(tableId);
      cb.kick(tableId);
      const [overA, overB, overW] = await Promise.all([
        ca.waitFor((m) => m.type === 'game.over', 15000),
        cb.waitFor((m) => m.type === 'game.over', 15000),
        cw.waitFor((m) => m.type === 'game.over', 15000),
      ]);
      expect(overA.result.summary).toBeTruthy();
      expect(overB.result).toEqual(overA.result);
      expect(overW.result).toEqual(overA.result);

      // yksityisyys
      assertNoLeaks(ca, tableId);
      assertNoLeaks(cb, tableId);
      for (const m of cw.messages) {
        if (m.type === 'game.view') {
          for (const p of m.view.players) expect(p.hand).toBeUndefined();
          expect(m.view.legalMoves).toEqual([]);
        }
        if (m.type === 'game.event') for (const e of m.events) expect(e.visibleTo).toBeUndefined();
      }

      // tallennus: peli päättynyt, siirrot event logissa, pöytä finished
      const games = await store.getGamesByTable(tableId);
      expect(games).toHaveLength(1);
      expect(games[0].endedAt).not.toBeNull();
      expect(games[0].result?.summary).toBe(overA.result.summary);
      const finalSeq = ca.lastView(tableId)!.seq;
      expect((await store.getMoves(games[0].id)).length).toBe(finalSeq);
      expect((await store.getTable(tableId))?.status).toBe('finished');

      // valmis pöytä poistuu lobbystä hetken kuluttua
      await cw.waitFor((m) => m.type === 'lobby.tableRemoved' && m.tableId === tableId);
      await Promise.all([ca.close(), cb.close(), cw.close()]);
    } finally {
      await server.close();
      await store.close();
    }
  });

  it('laiton siirto -> illegal_move, vanha seq -> stale_move, ei-istuva -> not_seated', async () => {
    const { server, store } = await startServer({ botDelayMs: 20 });
    try {
      const { ca, cb, tableId } = await setupGame(server);
      const outsider = await TestClient.connect(server, (await guest(server, 'Ulko')).token);
      const clients = [ca, cb];
      // odota että jommalla kummalla ihmisellä on vuoro
      const turnMsg = (c: TestClient) =>
        c.waitFor((m) => m.type === 'game.view' && m.turn.activeSeats.includes(c.mySeat.get(tableId)) && m.view.legalMoves.length > 0);
      const [view, who] = await Promise.race(
        clients.map(async (c) => [await turnMsg(c), c] as const),
      );
      const seq = view.seq as number;

      const bogus = await who.request({ type: 'game.move', tableId, move: { type: 'play', cards: ['ZZ'] }, seq });
      expect(bogus).toMatchObject({ type: 'error', code: 'illegal_move' });
      const stale = await who.request({ type: 'game.move', tableId, move: view.view.legalMoves[0].move, seq: seq + 3 });
      expect(stale).toMatchObject({ type: 'error', code: 'stale_move' });
      const notSeated = await outsider.request({ type: 'game.move', tableId, move: { type: 'pass' }, seq });
      expect(notSeated).toMatchObject({ type: 'error', code: 'not_seated' });
      // se jolla ei ole vuoroa
      const other = who === ca ? cb : ca;
      const wrongTurn = await other.request({ type: 'game.move', tableId, move: view.view.legalMoves[0].move, seq });
      expect(wrongTurn).toMatchObject({ type: 'error', code: 'illegal_move', msg: { key: 'eng.rule.generic.notYourTurn' } });
      expect((bogus as { msg?: { key: string } }).msg?.key).toMatch(/^eng\.rule\./); // sääntökoodi lokalisoitavana viestinä
      // laillinen siirto menee läpi
      const okMove = await who.request({ type: 'game.move', tableId, move: view.view.legalMoves[0].move, seq });
      expect(okMove.type).toBe('ok');
      // sama seq uudelleen on nyt vanhentunut
      const again = await who.request({ type: 'game.move', tableId, move: view.view.legalMoves[0].move, seq });
      expect(again).toMatchObject({ type: 'error', code: 'stale_move' });
      // resync palauttaa näkymän
      const rs = who.waitNext((m) => m.type === 'game.view' && m.seq > seq);
      expect((await who.request({ type: 'game.resync', tableId })).type).toBe('ok');
      expect((await rs).view.viewer).toBe(who.mySeat.get(tableId));
      await Promise.all([ca.close(), cb.close(), outsider.close()]);
    } finally {
      await server.close();
      await store.close();
    }
  });

  it('validoi viestit ja asetukset', async () => {
    const { server, store } = await startServer();
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Vera')).token);
      c.send({ type: 'nonsense' });
      expect((await c.waitFor((m) => m.type === 'error')).code).toBe('bad_request');
      c.ws.send('ei json');
      await sleep(30);
      expect(c.messages.filter((m) => m.type === 'error' && m.code === 'bad_request')).toHaveLength(2);
      expect(await c.request({ type: 'table.join', tableId: 5 })).toMatchObject({ code: 'bad_request' });
      expect(await c.request({ type: 'table.join', tableId: 'ei-ole' })).toMatchObject({ code: 'not_found' });
      expect(await c.request({ ...CREATE, variantConfig: { olematon: 1 } })).toMatchObject({ code: 'config_error' });
      expect(await c.request({ ...CREATE, seats: 99 })).toMatchObject({ code: 'config_error' });
      expect(await c.request({ ...CREATE, gameType: 'shakki' })).toMatchObject({ code: 'config_error' });
      expect(await c.request({ ...CREATE, visibility: 'x' })).toMatchObject({ code: 'bad_request' });
      expect(await c.request({ type: 'hello', protocolVersion: 999 })).toMatchObject({ code: 'bad_request' });
      expect((await c.request({ type: 'ping' })).type).toBe('ok');
      // liian suuri viesti katkaisee yhteyden
      c.ws.send(JSON.stringify({ type: 'chat.send', tableId: 'x', text: 'a'.repeat(20000) }));
      await c.waitFor(() => c.closed, 100).catch(() => undefined);
      await sleep(100);
      expect(c.closed).toBe(true);
    } finally {
      await server.close();
      await store.close();
    }
  });

  it('rate limit', async () => {
    const { server, store } = await startServer({ rateBurst: 5, rateLimitPerSec: 1 });
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Rane')).token);
      for (let i = 0; i < 20; i++) c.send({ type: 'ping' });
      await c.waitFor((m) => m.type === 'error' && m.code === 'rate_limited');
      await c.close();
    } finally {
      await server.close();
      await store.close();
    }
  });

  it('pöydän poistuminen ennen alkua ja tyhjän pöydän poisto', async () => {
    const { server, store } = await startServer();
    try {
      const a = await TestClient.connect(server, (await guest(server, 'Aaro')).token);
      const b = await TestClient.connect(server, (await guest(server, 'Bertta')).token);
      const { tableId } = await a.request(CREATE) as Msg;
      await b.request({ type: 'table.join', tableId });
      expect(await b.request({ type: 'table.join', tableId })).toMatchObject({ code: 'conflict' });
      expect((await b.request({ type: 'table.leave', tableId })).type).toBe('ok');
      expect(await b.request({ type: 'table.leave', tableId })).toMatchObject({ code: 'not_seated' });
      expect(await b.request({ type: 'table.start', tableId })).toMatchObject({ code: 'forbidden' });
      expect((await a.request({ type: 'table.leave', tableId })).type).toBe('ok');
      expect(await b.request({ type: 'table.join', tableId })).toMatchObject({ code: 'not_found' });
      expect(await store.listTables(['waiting'])).toHaveLength(0);
      await Promise.all([a.close(), b.close()]);
    } finally {
      await server.close();
      await store.close();
    }
  });

  it('palvelimen uudelleenkäynnistys palauttaa pelin replaylla ja peli jatkuu', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'korttipeli-'));
    const dbPath = join(dir, 'test.sqlite');
    try {
      let store = new SqliteStore(dbPath);
      let { server } = await startServer({ store });
      const { a, b, ca, cb, tableId } = await setupGame(server);
      ca.autoplay = cb.autoplay = true;
      ca.maxSeq = cb.maxSeq = 10;
      ca.kick(tableId);
      cb.kick(tableId);
      // odota kunnes peli on pysähtynyt (siirtoja ei enää tule)
      await ca.waitFor((m) => m.type === 'game.view' && m.seq >= 10);
      await sleep(300);
      const before = ca.lastView(tableId)!;
      expect(before.seq).toBeGreaterThanOrEqual(10);
      expect(before.seq).toBe(cb.lastView(tableId)!.seq);
      const seatA = ca.mySeat.get(tableId);
      const seatB = cb.mySeat.get(tableId);
      await Promise.all([ca.close(), cb.close()]);
      await server.close();
      await store.close();

      // uusi palvelin samalla tiedostolla; samat tokenit kelpaavat
      store = new SqliteStore(dbPath);
      ({ server } = await startServer({ store }));
      const ca2 = await TestClient.connect(server, a.token);
      const state = await ca2.waitFor((m) => m.type === 'table.state' && m.table.id === tableId);
      expect(state.mySeat).toBe(seatA);
      expect(state.table.status).toBe('playing');
      const view = await ca2.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      expect(view.seq).toBe(before.seq);
      expect(view.view).toEqual(before.view);
      expect(view.turn).toEqual(before.turn);

      // peli jatkuu loppuun
      const cb2 = await TestClient.connect(server, b.token);
      await cb2.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      expect(cb2.mySeat.get(tableId)).toBe(seatB);
      ca2.autoplay = cb2.autoplay = true;
      ca2.kick(tableId);
      cb2.kick(tableId);
      const over = await ca2.waitFor((m) => m.type === 'game.over', 15000);
      await cb2.waitFor((m) => m.type === 'game.over', 15000);
      const games = await store.getGamesByTable(tableId);
      expect(games[0].result?.summary).toBe(over.result.summary);
      await Promise.all([ca2.close(), cb2.close()]);
      await server.close();
      await store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
