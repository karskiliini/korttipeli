// Uusi peli (table.rematch) ja poistuminen: sama config ja paikat, jakaja kiertää, uusi siemen ja uusi games-rivi,
// kesken pelin poistunut korvataan botilla ja paikka vapautuu uudessa pelissä.
import { afterEach, describe, expect, it } from 'vitest';
import { renderSrv } from '@korttipeli/protocol';
import type { RunningServer } from '../src/app.ts';
import { guest, startServer, TestClient, type Msg } from './helpers.ts';

const base = (s: RunningServer) => `http://127.0.0.1:${s.address.port}`;
const BIG = { rateLimitPerSec: 100000, rateBurst: 100000 };

describe('Uusi peli ja Poistu', () => {
  const servers: RunningServer[] = [];
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });

  async function start(opts: Parameters<typeof startServer>[0] = {}) {
    const r = await startServer({ ...BIG, ...opts });
    servers.push(r.server);
    return r;
  }

  const overCount = (c: TestClient) => c.messages.filter((m) => m.type === 'game.over').length;

  it('uusi peli: sama config ja paikat, jakaja kiertää, uusi siemen, boteilla loppuun asti kolme kertaa', async () => {
    const { server, store } = await start();
    const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
    const cfg = { twoDecks: false };
    const created = await ca.request({
      type: 'table.create', gameType: 'seiskanvaihto', variantConfig: cfg, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
    });
    const tableId = created.tableId as string;
    ca.autoplay = true;
    ca.kick(tableId);
    const startActive: number[] = [];
    for (let game = 1; game <= 3; game++) {
      const first = await ca.waitFor((m) => m.type === 'game.view' && m.seq === 0 && ca.messages.filter((x) => x.type === 'game.view' && x.seq === 0).indexOf(m) === game - 1);
      startActive.push(first.view.activePlayers[0]);
      await ca.waitFor(() => overCount(ca) >= game, 30000);
      if (game < 3) {
        const waitOver = ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing' && overCount(ca) >= game && ca.messages.indexOf(m) > ca.messages.findLastIndex((x) => x.type === 'game.over'));
        const r = await ca.request({ type: 'table.rematch', tableId });
        expect(r.type, JSON.stringify(r)).toBe('ok');
        const st = await waitOver;
        // Samat paikat ja samat säännöt.
        expect(st.table.seats.map((s: Msg) => [s.isBot, s.user?.displayName ?? null])).toEqual([[false, 'Aino'], [true, null], [true, null]]);
        expect(st.table.variantConfig).toMatchObject(cfg);
        ca.kick(tableId);
      }
    }
    // Jakaja kiertää: vuorossa on dealer + 1 (oletusjakaja viimeinen paikka -> paikka 0 aloittaa, sitten 1, sitten 2).
    expect(startActive).toEqual([0, 1, 2]);
    const games = await store.getGamesByTable(tableId);
    expect(games).toHaveLength(3);
    expect(games.map((g) => g.dealer)).toEqual([undefined, 0, 1]);
    expect(new Set(games.map((g) => g.seed)).size).toBe(3);
    expect(games.every((g) => g.endedAt !== null && g.result !== null)).toBe(true);
    for (const g of games) expect((await store.getMoves(g.id)).length).toBeGreaterThan(0);
    // Event log pysyy yhtenäisenä: siirrot kuuluvat omille peleilleen, seq alkaa nollasta jokaisessa.
    for (const g of games) expect((await store.getMoves(g.id))[0].seq).toBe(0);
  }, 60000);

  it('uuden pelin voi käynnistää vain istuva ihminen ja vain päätyneessä pelissä', async () => {
    const { server } = await start();
    const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
    const out = await TestClient.connect(server, (await guest(server, 'Ulko')).token);
    const created = await ca.request({
      type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
    });
    const tableId = created.tableId as string;
    await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
    const early = await ca.request({ type: 'table.rematch', tableId });
    expect(early).toMatchObject({ type: 'error', code: 'conflict' });
    expect(renderSrv(early.msg, 'en')).toBe('A new game can only be started after the game has ended');
    ca.autoplay = true;
    ca.kick(tableId);
    await ca.waitFor((m) => m.type === 'game.over', 30000);
    const spec = await out.request({ type: 'table.spectate', tableId });
    expect(spec.type).toBe('ok');
    const r = await out.request({ type: 'table.rematch', tableId });
    expect(r).toMatchObject({ type: 'error', code: 'forbidden' });
    expect(renderSrv(r.msg, 'fi')).toBe('Vain pöydässä istuva pelaaja voi aloittaa uuden pelin');
    const none = await out.request({ type: 'table.rematch', tableId: 'ei-ole' });
    expect(none).toMatchObject({ type: 'error', code: 'not_found' });
  }, 40000);

  it('kuka tahansa istuva ihminen voi aloittaa uuden pelin', async () => {
    const { server } = await start({ botDelayMs: 5 });
    const [a, b] = [await guest(server, 'Aino'), await guest(server, 'Beda')];
    const [ca, cb] = [await TestClient.connect(server, a.token), await TestClient.connect(server, b.token)];
    const tableId = (await ca.request({
      type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0,
    })).tableId as string;
    await cb.request({ type: 'table.join', tableId });
    await ca.request({ type: 'table.addBot', tableId });
    ca.autoplay = cb.autoplay = true;
    ca.kick(tableId);
    cb.kick(tableId);
    await cb.waitFor((m) => m.type === 'game.over', 30000);
    // Beda (ei isäntä) aloittaa uuden pelin, molemmat saavat uuden alkunäkymän.
    const again = ca.waitNext((m) => m.type === 'game.view' && m.seq === 0);
    expect((await cb.request({ type: 'table.rematch', tableId })).type).toBe('ok');
    await again;
    // Toinen pyyntö, kun peli on jo käynnissä, hylätään.
    expect((await ca.request({ type: 'table.rematch', tableId })).type).toBe('error');
  }, 40000);

  it('Poistu kesken pelin: botti ottaa paikan, peli jatkuu, ja paikka vapautuu uudessa pelissä', async () => {
    const { server, store } = await start({ botDelayMs: 5 });
    const [a, b, c] = [await guest(server, 'Aino'), await guest(server, 'Beda'), await guest(server, 'Cecil')];
    const [ca, cb, cc] = [await TestClient.connect(server, a.token), await TestClient.connect(server, b.token), await TestClient.connect(server, c.token)];
    const tableId = (await ca.request({
      type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0,
    })).tableId as string;
    await cb.request({ type: 'table.join', tableId });
    await ca.request({ type: 'table.addBot', tableId });
    await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
    // Beda lähtee kesken pelin.
    expect((await cb.request({ type: 'table.leave', tableId })).type).toBe('ok');
    const mid = await ca.waitFor((m) => m.type === 'table.state' && m.table.seats.filter((s: Msg) => s.isBot).length === 2);
    expect(mid.table.status).toBe('playing');
    ca.autoplay = true;
    ca.kick(tableId);
    await ca.waitFor((m) => m.type === 'game.over', 30000);
    // Uusi peli: Bedan paikka vapautuu (ei botti), alkuperäinen botti pysyy; pöytä odottaa uutta pelaajaa.
    const waiting = ca.waitNext((m) => m.type === 'table.state' && m.table.status === 'waiting');
    expect((await ca.request({ type: 'table.rematch', tableId })).type).toBe('ok');
    const st = await waiting;
    const open = st.table.seats.filter((s: Msg) => !s.user && !s.isBot);
    expect(open).toHaveLength(1);
    expect(st.table.seats.filter((s: Msg) => s.isBot)).toHaveLength(1);
    expect(st.table.seats.find((s: Msg) => s.user)?.user.displayName).toBe('Aino');
    expect((await store.getTable(tableId))!.status).toBe('waiting');
    // Cecil istuu vapautuneelle paikalle ja peli alkaa heti (täysi pöytä).
    const started = cc.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
    expect((await cc.request({ type: 'table.join', tableId })).type).toBe('ok');
    const sc = await started;
    expect(sc.table.seats.map((s: Msg) => s.user?.displayName ?? (s.isBot ? 'botti' : null)).filter(Boolean).sort()).toEqual(['Aino', 'Cecil', 'botti']);
    const games = await store.getGamesByTable(tableId);
    expect(games).toHaveLength(2);
    expect(games[1].dealer).toBe(0);
  }, 40000);

  it('päättyneessä pöydässä Poistu vapauttaa paikan; viimeisen ihmisen lähtö poistaa pöydän lobbystä mutta event log säilyy', async () => {
    const { server } = await start({ botDelayMs: 5, finishedLingerMs: 60_000 });
    const [a, b] = [await guest(server, 'Aino'), await guest(server, 'Beda')];
    const [ca, cb] = [await TestClient.connect(server, a.token), await TestClient.connect(server, b.token)];
    const w = await TestClient.connect(server, (await guest(server, 'Katsoja')).token);
    await w.request({ type: 'lobby.subscribe' });
    const tableId = (await ca.request({
      type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0,
    })).tableId as string;
    await cb.request({ type: 'table.join', tableId });
    await ca.request({ type: 'table.addBot', tableId });
    ca.autoplay = cb.autoplay = true;
    ca.kick(tableId);
    cb.kick(tableId);
    await ca.waitFor((m) => m.type === 'game.over', 30000);
    await cb.waitFor((m) => m.type === 'game.over', 30000);
    const stateOf = (c: TestClient) => c.waitNext((m) => m.type === 'table.state' && m.mySeat === null);
    const bLeft = stateOf(cb);
    expect((await cb.request({ type: 'table.leave', tableId })).type).toBe('ok');
    expect((await bLeft).table.seats.filter((s: Msg) => s.user)).toHaveLength(1);
    // Aino jää: uusi peli palauttaa pöydän odotustilaan, koska Bedan paikka on vapaa.
    const waiting = ca.waitNext((m) => m.type === 'table.state' && m.table.status === 'waiting');
    await ca.request({ type: 'table.rematch', tableId });
    await waiting;
    // Aino lähtee: odottava pöytä ilman ihmisiä poistetaan.
    const gone = w.waitNext((m) => m.type === 'lobby.tableRemoved' && m.tableId === tableId);
    expect((await ca.request({ type: 'table.leave', tableId })).type).toBe('ok');
    await gone;
    expect(await (await fetch(`${base(server)}/tables`)).json()).toEqual([]);
  }, 40000);

  it('päättynyt pöytä pysyy muistissa linger-ajan jälkeen niin kauan kuin istuja on paikalla; viimeisen lähtiessä poistuu ja game-rivit säilyvät', async () => {
    const { server, store } = await start({ finishedLingerMs: 50 });
    const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
    const w = await TestClient.connect(server, (await guest(server, 'Katsoja')).token);
    await w.request({ type: 'lobby.subscribe' });
    const tableId = (await ca.request({
      type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
    })).tableId as string;
    ca.autoplay = true;
    ca.kick(tableId);
    await ca.waitFor((m) => m.type === 'game.over', 30000);
    await w.waitFor((m) => m.type === 'lobby.tableRemoved' && m.tableId === tableId);
    expect(await (await fetch(`${base(server)}/tables`)).json()).toEqual([]);
    // Pöytä on edelleen olemassa istujalle: uusi peli onnistuu ja pöytä palaa lobbyyn.
    const back = w.waitNext((m) => m.type === 'lobby.table' && m.table.id === tableId && m.table.status === 'playing');
    expect((await ca.request({ type: 'table.rematch', tableId })).type).toBe('ok');
    await back;
    ca.autoplay = true;
    ca.kick(tableId);
    await ca.waitFor(() => overCount(ca) >= 2, 30000);
    await w.waitFor((m) => m.type === 'lobby.tableRemoved' && w.messages.indexOf(m) > w.messages.findLastIndex((x) => x.type === 'lobby.table'));
    // Viimeinen istuja lähtee päättyneestä pöydästä: pöytä poistuu muistista, event log säilyy.
    expect((await ca.request({ type: 'table.leave', tableId })).type).toBe('ok');
    expect((await ca.request({ type: 'table.rematch', tableId })).code).toBe('not_found');
    expect(await store.getGamesByTable(tableId)).toHaveLength(2);
  }, 40000);

  it('kesken pelin lähteneen paikka vapautuu uusinnassa myös uudelleenkäynnistyksen jälkeen', async () => {
    const { server, store } = await start({ botDelayMs: 100000 });
    const [a, b] = [await guest(server, 'Aino'), await guest(server, 'Beda')];
    const [ca, cb] = [await TestClient.connect(server, a.token), await TestClient.connect(server, b.token)];
    const tableId = (await ca.request({
      type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0,
    })).tableId as string;
    await cb.request({ type: 'table.join', tableId });
    await ca.request({ type: 'table.addBot', tableId });
    await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
    expect((await cb.request({ type: 'table.leave', tableId })).type).toBe('ok');
    expect((await store.getSeats(tableId)).filter((x) => x.vacated)).toHaveLength(1);
    await server.close();
    servers.length = 0;
    // Uudelleenkäynnistys samalla tallennuksella: vapautuva paikka palautuu tietokannasta.
    const s2 = await start({ store, botDelayMs: 0 });
    const ca2 = await TestClient.connect(s2.server, a.token);
    await ca2.waitFor((m) => m.type === 'game.view');
    ca2.autoplay = true;
    ca2.kick(tableId);
    await ca2.waitFor((m) => m.type === 'game.over', 30000);
    const waiting = ca2.waitNext((m) => m.type === 'table.state' && m.table.status === 'waiting');
    expect((await ca2.request({ type: 'table.rematch', tableId })).type).toBe('ok');
    const st = await waiting;
    expect(st.table.seats.filter((x: Msg) => !x.user && !x.isBot)).toHaveLength(1);
    expect(st.table.seats.filter((x: Msg) => x.isBot)).toHaveLength(1);
    expect((await store.getSeats(tableId)).some((x) => x.vacated)).toBe(false);
  }, 60000);

  it('uusinnan jakaja säilyy uudelleenkäynnistyksessä (replay: sama käsi ja aloittaja)', async () => {
    const { server, store } = await start({ botDelayMs: 100000 });
    const a = await guest(server, 'Aino');
    const ca = await TestClient.connect(server, a.token);
    const tableId = (await ca.request({
      type: 'table.create', gameType: 'seiskanvaihto', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
    })).tableId as string;
    // Botit eivät liiku (iso viive); käynnistys uudelleen nopeilla boteilla ja pelataan ensimmäinen peli loppuun.
    await ca.waitFor((m) => m.type === 'game.view');
    await server.close();
    servers.length = 0;
    const s2 = await start({ store, botDelayMs: 0 });
    const cb = await TestClient.connect(s2.server, a.token);
    cb.autoplay = true;
    await cb.waitFor((m) => m.type === 'game.view');
    cb.kick(tableId);
    await cb.waitFor((m) => m.type === 'game.over', 30000);
    cb.autoplay = false; // oma käsi ei muutu uusinnassa ennen uudelleenkäynnistystä
    expect((await cb.request({ type: 'table.rematch', tableId })).type).toBe('ok');
    const v2 = await cb.waitFor((m) => m.type === 'game.view' && m.seq === 0 && cb.messages.filter((x) => x.type === 'game.view' && x.seq === 0).indexOf(m) === 1);
    expect(v2.view.activePlayers).toEqual([1]); // jakaja 0 -> paikka 1 aloittaa
    // Käynnistä palvelin uudelleen kesken toisen pelin: tila toistetaan siemenestä + jakajasta.
    await s2.server.close();
    servers.length = 0;
    const s3 = await start({ store, botDelayMs: 100000 });
    const cc = await TestClient.connect(s3.server, a.token);
    const v3 = await cc.waitFor((m) => m.type === 'game.view');
    // Nopeat botit voivat ehtiä siirtää ennen sulkemista (kilpatilanne), joten vuoro voi olla edennyt paikalle 2;
    // toiston oikeellisuus tarkistetaan omasta kädestä ja tallennetusta jakajasta.
    expect([[1], [2]]).toContainEqual(v3.view.activePlayers);
    expect(v3.view.players[0].hand).toEqual(v2.view.players[0].hand);
    expect((await store.getGamesByTable(tableId))[1].dealer).toBe(0);
  }, 60000);
});
