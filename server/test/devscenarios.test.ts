import { describe, expect, it } from 'vitest';
import { GAMES } from '@korttipeli/engine';
import { buildScenario, devScenariosFromEnv } from '../src/devscenarios.ts';
import { guest, startServer, TestClient } from './helpers.ts';

const HIDDEN = { faceDownTableCards: true };
const create = (c: TestClient, extra: Record<string, unknown> = {}) =>
  c.request({
    type: 'table.create', gameType: 'paskahousu', variantConfig: HIDDEN, seats: 2, visibility: 'private', turnTimeoutSec: 0, fillWithBots: true,
    devScenario: 'paskahousu-hidden', ...extra,
  });

describe('KP_DEV_SCENARIOS (vain kehitys)', () => {
  it('oletuksena pois päältä, tuotannossa aina', () => {
    expect(devScenariosFromEnv({})).toBe(false);
    expect(devScenariosFromEnv({ KP_DEV_SCENARIOS: '0' })).toBe(false);
    expect(devScenariosFromEnv({ KP_DEV_SCENARIOS: '1' })).toBe(true);
    expect(devScenariosFromEnv({ KP_DEV_SCENARIOS: 'true' })).toBe(true);
    expect(devScenariosFromEnv({ KP_DEV_SCENARIOS: '1', NODE_ENV: 'production' })).toBe(false);
  });

  it('palvelin hylkää devScenario-pöydän ilman kehitysasetusta', async () => {
    const { server } = await startServer();
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const r = await create(c);
      expect(r.type).toBe('error');
      expect(r.code).toBe('bad_request');
    } finally {
      await server.close();
    }
  });

  it('palvelin hylkää devScenario-pöydän NODE_ENV=production-tilassa vaikka asetus on päällä', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const { server } = await startServer({ devScenarios: true });
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const r = await create(c);
      expect(r.type).toBe('error');
    } finally {
      process.env.NODE_ENV = prev;
      await server.close();
    }
  });

  it('hylkää sopimattoman asetuksen ja tuntemattoman skenaarion', async () => {
    const { server } = await startServer({ devScenarios: true });
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      expect((await create(c, { variantConfig: {} })).type).toBe('error');
      expect((await create(c, { devScenario: 'ei-ole' })).type).toBe('error');
    } finally {
      await server.close();
    }
  });

  it('skenaario on validi: 52 korttia, ei duplikaatteja, botilla kortteja, ihmisen ensimmäinen siirto on piilokortin kääntö', () => {
    const module = GAMES.find((g) => g.id === 'paskahousu')!;
    const config = module.configSchema ? { faceDownTableCards: true } : {};
    const plan = buildScenario('paskahousu-hidden', module, config as object, 2);
    expect(plan.seed).toMatch(/^[0-9a-f]{64}$/);
    // Toisto moottorin läpi alusta: sama lopputila.
    const resolved = module.init(config as object, 2, plan.seed).config;
    let s: any = module.init(resolved, 2, plan.seed);
    for (const { seat, move } of plan.moves) s = module.apply(s, seat, move).state;
    const live = (cs: (string | null)[]) => cs.filter((c): c is string => c !== null);
    const all = [...s.deck, ...s.pile, ...s.removed, ...s.hands.flat(), ...s.tableUp.flatMap(live), ...s.hidden.flatMap(live)];
    expect(all).toHaveLength(52);
    expect(new Set(all).size).toBe(52);
    expect(s.current).toBe(0);
    expect(s.phase).toBe('playing');
    expect(s.hands[0]).toHaveLength(0);
    expect(live(s.tableUp[0])).toHaveLength(0);
    expect(live(s.hidden[0])).toHaveLength(3);
    expect(s.hands[1].length).toBeGreaterThan(0);
    const legal = module.legalMoves(s, 0);
    expect(legal.length).toBeGreaterThan(0);
    expect(legal.every((m) => m.type === 'playHidden')).toBe(true);
  });

  it('palvelimella: pelaaja saa lopputilan, piilokortin kääntö kulkee normaalin validoinnin läpi, laiton siirto hylätään', async () => {
    const { server, store } = await startServer({ devScenarios: true });
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await create(c);
      expect(created.type).toBe('ok');
      const tableId = created.tableId as string;
      const v = await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      expect(c.mySeat.get(tableId)).toBe(0);
      expect(v.turn.turnSeats).toEqual([0]);
      expect(v.seq).toBeGreaterThan(0);
      // Siirrot ovat event logissa (replay-kelpoinen).
      const games = await store.getGamesByTable(tableId);
      expect(await store.getMoves(games[0].id)).toHaveLength(v.seq);
      // Laiton siirto (kortti ei ole kädessä) hylätään.
      const bad = await c.request({ type: 'game.move', tableId, seq: v.seq, move: { type: 'play', cards: ['3C'] } });
      expect(bad.type).toBe('error');
      expect(bad.code).toBe('illegal_move');
      // Piilokortin kääntö hyväksytään.
      const ok = await c.request({ type: 'game.move', tableId, seq: v.seq, move: { type: 'playHidden', slot: 0 } });
      expect(ok.type).toBe('ok');
      const next = await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId && m.seq > v.seq);
      expect(next.view.players[0].info.piilokortteja).toBe(2);
    } finally {
      await server.close();
    }
  });
});
