// Pakkosiirrot automaattisesti (SPEC §10): ainoa laillinen siirto on nosto -> palvelin pelaa sen
// 1,5 s + animaatioarvio kuluttua. Testipeli 'forcedtest' = paskahousu, jossa tyhjää poikkeava pino pakottaa noston.

import { describe, expect, it } from 'vitest';
import { GAMES, type GameModule } from '@korttipeli/engine';
import { ManualClock } from '../src/clock.ts';
import { estimateStepMs } from '@korttipeli/protocol';
import { FORCED_MOVE_DELAY_MS } from '../src/forcedmove.ts';
import { guest, startServer, TestClient, until, type Msg } from './helpers.ts';

const paskahousu = GAMES.find((g) => g.id === 'paskahousu')!;
const fake: GameModule = {
  ...paskahousu,
  id: 'forcedtest',
  legalMoves(state, player) {
    const moves = paskahousu.legalMoves(state, player);
    const s = state as unknown as { pile: string[]; current: number };
    // Pino on kasvanut: vuorossa olevan ainoa siirto on nosto.
    if (s.pile.length > 0 && player === s.current && moves.some((m) => m.type === 'pickUp')) return moves.filter((m) => m.type === 'pickUp');
    return moves;
  },
};
if (!GAMES.some((g) => g.id === 'forcedtest')) GAMES.push(fake);

const settle = () => new Promise((r) => setTimeout(r, 40));
const types = (ms: { payload: unknown }[]) => ms.map((m) => (m.payload as { type: string }).type);

async function setup(extra: Parameters<typeof startServer>[0] = {}, opts: { bots?: boolean; timeoutSec?: number; store?: any } = {}) {
  const clock = new ManualClock();
  const started = await startServer({ clock, ...extra, ...(opts.store ? { store: opts.store } : {}) });
  const { server } = started;
  const users = opts.bots ? ['Aino'] : ['Aino', 'Beda'];
  const clients: TestClient[] = [];
  for (const n of users) clients.push(await TestClient.connect(server, (await guest(server, n)).token));
  const created = await clients[0].request({
    type: 'table.create', gameType: 'forcedtest', variantConfig: {}, seats: 2, visibility: 'public',
    turnTimeoutSec: opts.timeoutSec ?? 0, fillWithBots: !!opts.bots,
  });
  expect(created.type, JSON.stringify(created)).toBe('ok');
  const tableId = created.tableId as string;
  for (const c of clients.slice(1)) await c.request({ type: 'table.join', tableId });
  for (const c of clients) await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
  const view = (c: TestClient) => c.lastView(tableId)!;
  const bySeat = (s: number) => clients.find((c) => c.mySeat.get(tableId) === s)!;
  const moveCount = async () => {
    const games = await started.store.getGamesByTable(tableId);
    return { games, moves: await started.store.getMoves(games[0].id) };
  };
  /** Vuorossa oleva lyö ensimmäisen laillisen kortin; palauttaa lyöjän ja seuraajan. */
  const firstPlay = async () => {
    const first = view(clients[0]).turn.turnSeats[0] as number;
    const mover = bySeat(first);
    await until(() => view(mover).view.legalMoves.length > 0, 3000, 'ensimmäinen vuoro');
    // Ensimmäisen vuoron mahdollinen vaihtovaihe ohitetaan.
    const mv = view(mover).view.legalMoves.find((x: Msg) => x.move.type === 'play')?.move;
    if (!mv) throw new Error('ei lyötävää');
    const r = await mover.request({ type: 'game.move', tableId, move: mv, seq: view(mover).seq });
    expect(r.type).toBe('ok');
    return { first, next: (first + 1) % 2 };
  };
  return { clock, server, store: started.store, clients, tableId, view, bySeat, moveCount, firstPlay };
}

describe('estimateStepMs (palvelimen animaatiomalli)', () => {
  it('summaa tapahtumat ja rajaa', () => {
    const ctx = { game: 'paskahousu', numPlayers: 2 };
    expect(estimateStepMs([], ctx)).toBe(120);
    expect(estimateStepMs([{ type: 'play', player: 0, cards: ['AS'] } as never], ctx)).toBe(260 + 450 + 420 + 120);
    expect(estimateStepMs(Array(40).fill({ type: 'burn', player: 0 }), ctx)).toBe(9000);
  });
});

describe('pakkosiirto automaattisesti', () => {
  it('laukeaa 1,5 s + animaatioarvio jälkeen, ilmoittaa autoMoveAt:n, kirjautuu lokiin eikä tuplaannu', async () => {
    const s = await setup();
    try {
      const { first, next } = await s.firstPlay();
      const nc = s.bySeat(next);
      await until(() => !!s.view(nc).turn.autoMoveAt, 3000, 'autoMoveAt');
      const at = Date.parse(s.view(nc).turn.autoMoveAt);
      const wait = at - s.clock.now();
      expect(wait).toBeGreaterThanOrEqual(FORCED_MOVE_DELAY_MS);
      expect(wait).toBeLessThanOrEqual(FORCED_MOVE_DELAY_MS + 6000);
      // Vastustaja (ei vuorossa) ei saa kenttää: se paljastaisi, ettei kädessä ole lyötävää.
      expect(s.view(s.bySeat(first)).turn.autoMoveAt).toBeUndefined();
      s.clock.advance(wait - 1);
      await settle();
      expect(types((await s.moveCount()).moves)).toEqual(['play']);
      s.clock.advance(1);
      await until(() => s.view(nc).seq >= 2, 3000, 'nosto tehty');
      const { moves, games } = await s.moveCount();
      expect(types(moves)).toEqual(['play', 'pickUp']);
      expect(moves[1].seatIndex).toBe(next);
      expect(s.view(nc).turn.autoMoveAt).toBeUndefined();
      // Replay antaa saman tilan.
      const row = (await s.store.getTable(s.tableId))!;
      let state = fake.init(row.variantConfig as never, 2, games[0].seed, games[0].dealer);
      for (const m of moves) state = fake.apply(state, m.seatIndex, m.payload as never).state;
      expect((state as any).pile).toEqual([]);
      s.clock.advance(120_000);
      await settle();
      expect(types((await s.moveCount()).moves)).toEqual(['play', 'pickUp']);
    } finally {
      await s.server.close();
    }
  });

  it('pelaajan oma siirto peruuttaa ajastimen', async () => {
    const s = await setup();
    try {
      const { next } = await s.firstPlay();
      const nc = s.bySeat(next);
      await until(() => !!s.view(nc).turn.autoMoveAt, 3000, 'autoMoveAt');
      s.clock.advance(500);
      const r = await nc.request({ type: 'game.move', tableId: s.tableId, move: { type: 'pickUp' }, seq: s.view(nc).seq });
      expect(r.type).toBe('ok');
      expect(s.clock.pending).toBe(0);
      s.clock.advance(120_000);
      await settle();
      expect(types((await s.moveCount()).moves)).toEqual(['play', 'pickUp']);
    } finally {
      await s.server.close();
    }
  });

  it('ei ajastinta kun laillisia siirtoja on useita eikä katsojille', async () => {
    const s = await setup();
    try {
      const a = s.clients[0];
      const first = s.view(a).turn.turnSeats[0] as number;
      expect(s.view(s.bySeat(first)).turn.autoMoveAt).toBeUndefined();
      expect(s.clock.pending).toBe(0);
      const watcher = await TestClient.connect(s.server, (await guest(s.server, 'Katsoja')).token);
      await watcher.request({ type: 'table.spectate', tableId: s.tableId });
      const { next } = await s.firstPlay();
      await until(() => !!s.view(s.bySeat(next)).turn.autoMoveAt, 3000, 'autoMoveAt');
      await settle();
      expect(watcher.lastView(s.tableId)?.turn.autoMoveAt).toBeUndefined();
      await watcher.waitFor((m) => m.type === 'game.view' && m.tableId === s.tableId);
    } finally {
      await s.server.close();
    }
  });

  it('botti hoitaa oman pakkonostonsa itse (ei ajastinta eikä tuplasiirtoa)', async () => {
    const s = await setup({ botDelayMs: 10, botDelayJitterMs: 0 }, { bots: true });
    try {
      const human = s.clients[0];
      // Jos botti aloitti, ihmisen oma pakkonosto ajetaan ajastimella; sen jälkeen ihminen lyö ja botti nostaa itse.
      for (let i = 0; i < 200 && !s.view(human)?.view?.legalMoves?.some((x: Msg) => x.move.type === 'play'); i++) {
        if (s.view(human)?.turn?.autoMoveAt) s.clock.advance(10_000);
        await new Promise((r) => setTimeout(r, 20));
      }
      const mv = s.view(human).view.legalMoves.find((x: Msg) => x.move.type === 'play')!.move;
      const before = (await s.moveCount()).moves.length;
      await human.request({ type: 'game.move', tableId: s.tableId, move: mv, seq: s.view(human).seq });
      for (let i = 0; i < 100 && (await s.moveCount()).moves.length < before + 2; i++) await new Promise((r) => setTimeout(r, 20));
      expect(s.view(human).turn.autoMoveAt).toBeUndefined();
      const { moves } = await s.moveCount();
      expect(types(moves).slice(before, before + 2)).toEqual(['play', 'pickUp']);
      for (let i = 1; i < moves.length; i++) expect(moves[i].seatIndex).not.toBe(moves[i - 1].seatIndex);
    } finally {
      await s.server.close();
    }
  });

  it('vuoroajan umpeutuminen ensin: tasan yksi nosto', async () => {
    const s = await setup({}, { timeoutSec: 1 });
    try {
      const { next } = await s.firstPlay();
      const nc = s.bySeat(next);
      await until(() => !!s.view(nc).turn.autoMoveAt, 3000, 'autoMoveAt');
      s.clock.advance(1000); // aikakatkaisu 1 s < 1,5 s: botti pelaa nostosta
      for (let i = 0; i < 100 && (await s.moveCount()).moves.length < 2; i++) await new Promise((r) => setTimeout(r, 20));
      s.clock.advance(30_000);
      await settle();
      const { moves } = await s.moveCount();
      expect(types(moves).slice(0, 2)).toEqual(['play', 'pickUp']);
      expect(moves[1].seatIndex).toBe(next);
      // Seuraava siirto on toisen pelaajan, ei toinen nosto samalta paikalta.
      expect(moves.length === 2 || moves[2].seatIndex !== next).toBe(true);
    } finally {
      await s.server.close();
    }
  });

  it('restore kesken ajastimen: ajastin asetetaan uudelleen ja nosto tehdään', async () => {
    const s = await setup();
    let s2: Awaited<ReturnType<typeof startServer>> | null = null;
    try {
      const { first, next } = await s.firstPlay();
      await until(() => !!s.view(s.bySeat(next)).turn.autoMoveAt, 3000, 'autoMoveAt');
      const tableId = s.tableId;
      const tokens = await Promise.all(['Aino', 'Beda'].map(async (n) => (await guest(s.server, n)).token));
      void tokens;
      const store = s.store;
      await s.server.close();
      const clock = new ManualClock();
      s2 = await startServer({ store, clock });
      // Pelaajat yhdistävät uudelleen (sama käyttäjä = sama guest-tunnus on tallennettu tokeniin).
      const users = s.clients.map((c) => c);
      void users;
      clock.advance(0);
      expect(clock.pending).toBeGreaterThan(0);
      clock.advance(FORCED_MOVE_DELAY_MS + 6000);
      for (let i = 0; i < 100; i++) {
        const g = await store.getGamesByTable(tableId);
        if ((await store.getMoves(g[0].id)).length >= 2) break;
        await new Promise((r) => setTimeout(r, 20));
      }
      const games = await store.getGamesByTable(tableId);
      const moves = await store.getMoves(games[0].id);
      expect(types(moves)).toEqual(['play', 'pickUp']);
      expect(moves[1].seatIndex).toBe(next);
      void first;
    } finally {
      await s2?.server.close();
    }
  });
});
