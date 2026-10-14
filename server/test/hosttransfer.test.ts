import { afterEach, describe, expect, it } from 'vitest';
import { guest, startServer, TestClient, type Msg } from './helpers.ts';
import type { RunningServer } from '../src/app.ts';

const base = (s: RunningServer) => `http://127.0.0.1:${s.address.port}`;
const tables = async (s: RunningServer) => (await (await fetch(`${base(s)}/tables`)).json()) as Msg[];

describe('isännän siirto odottavassa pöydässä', () => {
  const servers: RunningServer[] = [];
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });

  async function setup() {
    const { server, store } = await startServer({ botDelayMs: 20 });
    servers.push(server);
    const [a, b, c] = [await guest(server, 'Aino'), await guest(server, 'Beda'), await guest(server, 'Cecil')];
    const [ca, cb, cc] = [await TestClient.connect(server, a.token), await TestClient.connect(server, b.token), await TestClient.connect(server, c.token)];
    const tableId = (await ca.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 4, visibility: 'public', turnTimeoutSec: 0 })).tableId as string;
    // Cecil liittyy ensin (paikka 1), Beda sen jälkeen (paikka 2 -> Beda on korkeammalla paikalla mutta myöhemmin istunut)
    await cc.request({ type: 'table.join', tableId, seat: 2 });
    await cb.request({ type: 'table.join', tableId, seat: 1 });
    return { server, store, a, b, c, ca, cb, cc, tableId };
  }

  it('isännän poistuessa isännyys siirtyy aiemmin istuneelle ihmiselle ja kaikki saavat päivitetyn tilan', async () => {
    const { server, store, a, b, c, ca, cb, cc, tableId } = await setup();
    const lobby = await TestClient.connect(server, (await guest(server, 'Katsoja')).token);
    lobby.send({ type: 'lobby.subscribe' });
    await lobby.waitFor((m) => m.type === 'lobby.snapshot');
    expect((await tables(server))[0].createdBy).toBe(a.user.id);

    const stateP = cb.waitNext((m) => m.type === 'table.state' && m.table.createdBy === c.user.id);
    const lobbyP = lobby.waitNext((m) => m.type === 'lobby.table' && m.table.createdBy === c.user.id);
    await ca.request({ type: 'table.leave', tableId });
    await stateP;
    await lobbyP;
    expect((await tables(server))[0].createdBy).toBe(c.user.id);
    expect((await store.getTable(tableId))!.createdBy).toBe(c.user.id);
    // Cecil on nyt isäntä: voi lisätä botin, Beda ei voi.
    expect((await cb.request({ type: 'table.addBot', tableId })).type).toBe('error');
    expect((await cc.request({ type: 'table.addBot', tableId })).type).toBe('ok');
    void b;
  });

  it('muun kuin isännän poistuminen ei vaihda isäntää', async () => {
    const { server, a, cb, tableId } = await setup();
    await cb.request({ type: 'table.leave', tableId });
    expect((await tables(server))[0].createdBy).toBe(a.user.id);
  });

  it('tilin poisto siirtää isännyyden', async () => {
    const { server, store, a, c, tableId } = await setup();
    expect((await fetch(`${base(server)}/account`, { method: 'DELETE', headers: { authorization: `Bearer ${a.token}` } })).status).toBe(200);
    expect((await tables(server))[0].createdBy).toBe(c.user.id);
    expect((await store.getTable(tableId))!.createdBy).toBe(c.user.id);
  });

  it('isännyys säilyy uudelleenkäynnistyksen yli', async () => {
    const { server, store, c, ca, tableId } = await setup();
    await ca.request({ type: 'table.leave', tableId });
    await server.close();
    servers.length = 0;
    const s2 = await startServer({ store, botDelayMs: 20 });
    servers.push(s2.server);
    expect((await tables(s2.server))[0].createdBy).toBe(c.user.id);
  });
});
