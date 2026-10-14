// Valepaska: ilmoitetun kaadon automaattinen accept (GameModule.autoMove + palvelimen ajastin).
// Pelaajat ovat ihmisiä (ei botteja) ja kello on ManualClock, joten ajoitus on deterministinen.

import { describe, expect, it } from 'vitest';
import { getGame } from '@korttipeli/engine';
import { ManualClock } from '../src/clock.ts';
import { guest, startServer, TestClient, until, type Msg } from './helpers.ts';

const settle = () => new Promise((r) => setTimeout(r, 40));

type RunningStart = Awaited<ReturnType<typeof startServer>>;

async function setup(extra: Parameters<typeof startServer>[0] = {}) {
  const clock = new ManualClock();
  const started: RunningStart = await startServer({ clock, ...extra });
  const { server } = started;
  const clients: TestClient[] = [];
  for (const n of ['Aino', 'Beda', 'Cecil']) clients.push(await TestClient.connect(server, (await guest(server, n)).token));
  const created = await clients[0].request({
    type: 'table.create', gameType: 'paskahousu', variantConfig: { bluffMode: 'valepaska' }, seats: 3, visibility: 'public',
    turnTimeoutSec: 0, fillWithBots: false,
  });
  const tableId = created.tableId as string;
  for (const c of clients.slice(1)) await c.request({ type: 'table.join', tableId });
  for (const c of clients) await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
  const bySeat = (s: number) => clients.find((c) => c.mySeat.get(tableId) === s)!;
  const view = (c: TestClient) => c.lastView(tableId)!;
  const first = view(clients[0]).turn.turnSeats[0] as number;
  // Ensimmäinen lyö matalan ilmoituksen (5), seuraava ilmoittaa päälle kympin: kaato (burnPending).
  const lowMover = bySeat(first);
  const low = view(lowMover).view.legalMoves.find((x: Msg) => x.move.type === 'play' && x.move.claim === '5');
  expect(low, 'viitosen ilmoitus on laillinen tyhjälle pöydälle').toBeTruthy();
  expect((await lowMover.request({ type: 'game.move', tableId, move: low.move, seq: view(lowMover).seq })).type).toBe('ok');
  const p = (first + 1) % 3; // kaataja
  const burner = bySeat(p);
  await until(() => view(burner).turn.turnSeats[0] === p && view(burner).seq === 1, 3000, 'kaataja vuorossa');
  const burn = view(burner).view.legalMoves.find((x: Msg) => x.move.type === 'play' && x.move.claim === 'T');
  expect(burn, 'kympin ilmoitus on laillinen viitosen päälle').toBeTruthy();
  expect((await burner.request({ type: 'game.move', tableId, move: burn.move, seq: view(burner).seq })).type).toBe('ok');
  const n = (p + 1) % 3; // seuraava, jonka siirto accept olisi
  const t = first; // kolmas, voi epäillä vuoron ulkopuolelta
  await until(() => view(bySeat(n)).view.legalMoves.some((x: Msg) => x.move.type === 'accept'), 3000, 'burnPending');
  const moveCount = async () => {
    const games = await started.store.getGamesByTable(tableId);
    return { games, moves: await started.store.getMoves(games[0].id) };
  };
  return { clock, server, store: started.store, clients, tableId, bySeat, view, p, n, t, moveCount };
}

const types = (ms: { payload: unknown }[]) => ms.map((m) => (m.payload as { type: string }).type);

describe('valepaska: kaadon automaattinen accept', () => {
  it('kun kukaan ei epäile, palvelin pelaa accept-siirron seuraavan pelaajan puolesta ikkunan jälkeen', async () => {
    const s = await setup();
    try {
      const before = (await s.moveCount()).moves.length;
      s.clock.advance(3999);
      await settle();
      expect((await s.moveCount()).moves.length).toBe(before);
      s.clock.advance(1);
      await until(() => s.view(s.bySeat(s.n)).view.legalMoves.every((x: Msg) => x.move.type !== 'accept'), 3000, 'accept pelattu');
      const { moves, games } = await s.moveCount();
      expect(moves.length).toBe(before + 1);
      const last = moves[moves.length - 1];
      expect(last.payload).toEqual({ type: 'accept' });
      expect(last.seatIndex).toBe(s.n);
      // Pino poistui ja kaataja (p) jatkaa.
      const v = s.view(s.bySeat(s.p));
      expect(v.turn.turnSeats).toEqual([s.p]);
      const burnEv = s.bySeat(s.n).messages.flatMap((m) => (m.type === 'game.event' ? m.events : [])).find((e: Msg) => e.type === 'burn');
      expect(burnEv).toMatchObject({ player: s.p });

      // Replay: init(seed) + lokin siirrot antavat saman tilan kuin elävä peli.
      const module = getGame('paskahousu')!;
      let state = module.init((await s.store.getTable(s.tableId))!.variantConfig as never, 3, games[0].seed);
      for (const m of moves) state = module.apply(state, m.seatIndex, m.payload as never).state;
      expect(state.burnPending).toBe(false);
      expect(state.current).toBe(s.p);
      expect(types(moves)).toEqual(['play', 'play', 'accept']);
      // Kello ei laukaise toista siirtoa.
      s.clock.advance(60_000);
      await settle();
      expect((await s.moveCount()).moves.length).toBe(before + 1);
    } finally {
      await s.server.close();
    }
  });

  it('epäily ennen ajastinta mitätöi automaattisen acceptin', async () => {
    const s = await setup();
    try {
      const tc = s.bySeat(s.t);
      await until(() => s.view(tc).turn.activeSeats.includes(s.t), 3000, 'epäilyoikeus');
      s.clock.advance(2000);
      const r = await tc.request({ type: 'game.move', tableId: s.tableId, move: { type: 'challenge' }, seq: s.view(tc).seq });
      expect(r.type).toBe('ok');
      const after = (await s.moveCount()).moves.length;
      s.clock.advance(60_000);
      await settle();
      const { moves } = await s.moveCount();
      expect(moves.length).toBe(after);
      expect(types(moves)).toEqual(['play', 'play', 'challenge']);
    } finally {
      await s.server.close();
    }
  });

  it('seuraavan pelaajan oma accept mitätöi ajastimen (ei kaksoissiirtoa)', async () => {
    const s = await setup();
    try {
      const nc = s.bySeat(s.n);
      s.clock.advance(1000);
      const r = await nc.request({ type: 'game.move', tableId: s.tableId, move: { type: 'accept' }, seq: s.view(nc).seq });
      expect(r.type).toBe('ok');
      s.clock.advance(60_000);
      await settle();
      const { moves } = await s.moveCount();
      expect(types(moves)).toEqual(['play', 'play', 'accept']);
      expect(s.clock.pending).toBe(0);
    } finally {
      await s.server.close();
    }
  });

  it('viiveen voi ylikirjoittaa (autoMoveDelayMs)', async () => {
    const s = await setup({ autoMoveDelayMs: 500 });
    try {
      s.clock.advance(499);
      await settle();
      expect((await s.moveCount()).moves.length).toBe(2);
      s.clock.advance(1);
      await until(() => s.view(s.bySeat(s.p)).turn.turnSeats[0] === s.p && s.view(s.bySeat(s.p)).view.legalMoves.some((x: Msg) => x.move.type === 'play'), 3000, 'kaataja jatkaa');
      expect(types((await s.moveCount()).moves)).toEqual(['play', 'play', 'accept']);
    } finally {
      await s.server.close();
    }
  });
});
