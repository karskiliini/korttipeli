import { describe, expect, it } from 'vitest';
import { GAMES } from '@korttipeli/engine';
import { buildScenario, checkScenario, DEV_SCENARIO_NAMES, devChecksFromEnv, devScenariosFromEnv, scenarioGameType, scenarioWantedMove } from '../src/devscenarios.ts';
import { createBotPicker, createBotRandom } from '../src/bots.ts';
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

// ---------- Kaatoskenaariot (docs/kaatoanimaatiot.md luku 6) ----------

interface KaatoCase {
  name: string;
  config: Record<string, unknown>;
  seats: number;
  /** Vaaditut tapahtumatyypit halutun siirron (ja tarvittaessa burnFour-jatkon) tuottamissa tapahtumissa. */
  events: string[];
}
const NEL = { fourOfKindBurns: true, fourOfKindChoice: true };
const KAATO: KaatoCase[] = [
  { name: 'paskahousu-burn10', config: {}, seats: 2, events: ['play', 'burn'] },
  { name: 'paskahousu-burnace', config: {}, seats: 2, events: ['play', 'burn'] },
  { name: 'paskahousu-four', config: NEL, seats: 2, events: ['play', 'burn'] },
  { name: 'paskahousu-four-draw', config: { ...NEL, refillAfterFourChoice: true }, seats: 2, events: ['play', 'burn', 'draw'] },
  { name: 'paskahousu-four-multi', config: NEL, seats: 2, events: ['play', 'burn'] },
  { name: 'paskahousu-four-all', config: { ...NEL, multiCardMaxRank: 15 }, seats: 2, events: ['play', 'burn'] },
  { name: 'paskahousu-bot-burn', config: {}, seats: 2, events: ['play'] },
  { name: 'paskahousu-trydeck-burn', config: { tryDeckAlways: true }, seats: 2, events: ['reveal', 'play', 'burn'] },
  { name: 'paskahousu-hidden-burn', config: { faceDownTableCards: true }, seats: 2, events: ['reveal', 'play', 'burn'] },
  { name: 'paskahousu-valepaska-burn', config: { bluffMode: 'valepaska' }, seats: 2, events: ['play', 'burn'] },
  { name: 'paskahousu-out-four', config: NEL, seats: 2, events: ['play', 'out', 'burn'] },
  { name: 'seiskanvaihto-reshuffle', config: {}, seats: 2, events: ['reshuffle', 'draw'] },
];

describe('kaatoskenaariot', () => {
  it('kaikki taulukon skenaariot on listattu ja yhdelle pelille', () => {
    expect(new Set(KAATO.map((k) => k.name))).toEqual(new Set(DEV_SCENARIO_NAMES.filter((n) => n !== 'paskahousu-hidden' && !n.startsWith('ristiseiska-') && !n.startsWith('ristikontra-'))));
  });

  for (const k of KAATO) {
    it(`${k.name}: maalitila löytyy ja ensimmäinen haluttu siirto kaataa/sekoittaa`, () => {
      expect(checkScenario(k.name, k.config, k.seats)).toBeNull();
      const module = GAMES.find((g) => g.id === scenarioGameType(k.name))!;
      const plan = buildScenario(k.name, module, k.config, k.seats);
      // Toisto moottorin läpi alusta: sama maalitila, pelaaja 0 vuorossa.
      const resolved = module.init(k.config as object, k.seats, plan.seed).config;
      let s: any = module.init(resolved, k.seats, plan.seed);
      for (const { seat, move } of plan.moves) s = module.apply(s, seat, move).state;
      expect(s.phase).toBe('playing');
      expect(s.current).toBe(0);
      const wanted = scenarioWantedMove(k.name, s, module);
      expect(wanted, 'haluttu siirto').toBeDefined();
      expect(module.legalMoves(s, 0)).toContainEqual(wanted);
      const first = module.apply(s, 0, wanted!);
      let events = first.events.map((e) => e.type);
      if (k.name === 'paskahousu-bot-burn') {
        // Botti (oikea valitsin) kaataa varmasti.
        const bot = createBotPicker(createBotRandom(1))(module, first.state, 1)!;
        events = [...events, ...module.apply(first.state, 1, bot).events.map((e) => e.type)];
        expect(events.filter((t) => t === 'burn')).toHaveLength(1);
      } else if (k.name === 'paskahousu-valepaska-burn') {
        // Ilmoitettu kaato toteutuu hyväksynnällä.
        expect((first.state as any).burnPending).toBe(true);
        events = [...events, ...module.apply(first.state, (first.state as any).current, { type: 'accept' }).events.map((e) => e.type)];
      } else if ((first.state as any).fourPending === true) {
        events = [...events, ...module.apply(first.state, 0, { type: 'burnFour' }).events.map((e) => e.type)];
      }
      for (const t of k.events) expect(events, `tapahtuma ${t}`).toContain(t);
      if (k.name === 'paskahousu-burn10' || k.name === 'paskahousu-burnace') expect(events.indexOf('play')).toBeLessThan(events.indexOf('burn'));
    });
  }

  it('palvelin rakentaa pöydän uusilla skenaarioilla (pelaaja 0 vuorossa)', async () => {
    const { server } = await startServer({ devScenarios: true });
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      for (const k of KAATO.filter((x) => ['paskahousu-burn10', 'paskahousu-trydeck-burn', 'seiskanvaihto-reshuffle'].includes(x.name))) {
        const r = await c.request({
          type: 'table.create', gameType: scenarioGameType(k.name), variantConfig: k.config, seats: k.seats, visibility: 'private', turnTimeoutSec: 0, fillWithBots: true,
          devScenario: k.name,
        });
        expect(r.type, JSON.stringify(r)).toBe('ok');
        const v = await c.waitFor((m) => m.type === 'game.view' && m.tableId === r.tableId);
        expect(v.turn.turnSeats).toEqual([0]);
      }
    } finally {
      await server.close();
    }
  }, 30_000);
});

describe('ristikontra-tikkiskenaariot', () => {
  const module = GAMES.find((g) => g.id === 'ristikontra')!;
  const build = (name: string): any => {
    expect(checkScenario(name, {}, 4)).toBeNull();
    const plan = buildScenario(name, module, {}, 4);
    let s: any = module.init(module.init({}, 4, plan.seed).config, 4, plan.seed);
    for (const { seat, move } of plan.moves) s = module.apply(s, seat, move).state;
    return s;
  };
  it('ristikontra-own-last: ihminen lyö neljäntenä ja ottaa tikin', () => {
    const s = build('ristikontra-own-last');
    expect(s.turn).toBe(0);
    expect(s.trick).toHaveLength(3);
    const wanted = scenarioWantedMove('ristikontra-own-last', s, module)!;
    expect(module.legalMoves(s, 0)).toContainEqual(wanted);
    const r = module.apply(s, 0, wanted);
    expect(r.events.find((e) => e.type === 'trickWon')).toMatchObject({ player: 0 });
  });
  it('ristikontra-right-last: ihminen aloittaa, paikka 3 lyö viimeisenä', () => {
    const s = build('ristikontra-right-last');
    expect(s.turn).toBe(0);
    expect(s.trick).toHaveLength(0);
    const wanted = scenarioWantedMove('ristikontra-right-last', s, module)!;
    expect(module.legalMoves(s, 0)).toContainEqual(wanted);
    let t: any = module.apply(s, 0, wanted).state;
    expect(t.turn).toBe(1);
    t = module.apply(t, 1, module.legalMoves(t, 1)[0]).state;
    t = module.apply(t, 2, module.legalMoves(t, 2)[0]).state;
    expect(t.turn).toBe(3);
  });
});

describe('dev.check (vain kehitys)', () => {
  it('devChecksFromEnv: oletuksena pois, tuotannossa aina', () => {
    expect(devChecksFromEnv({})).toBe(false);
    expect(devChecksFromEnv({ KP_DEV_CHECKS: '1' })).toBe(true);
    expect(devChecksFromEnv({ KP_DEV_CHECKS: '1', NODE_ENV: 'production' })).toBe(false);
  });

  async function table(opts: Parameters<typeof startServer>[0]) {
    const { server } = await startServer(opts);
    const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
    const created = await c.request({ type: 'table.create', gameType: 'paskahousu', variantConfig: {}, seats: 2, visibility: 'private', turnTimeoutSec: 0, fillWithBots: true });
    const tableId = created.tableId as string;
    const v = await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
    return { server, c, tableId, v };
  }

  it('hylätään, kun devChecks ei ole päällä', async () => {
    const { server, c, tableId, v } = await table({ botDelayMs: 600_000 });
    try {
      const r = await c.request({ type: 'dev.check', tableId, seq: v.seq, hand: [] });
      expect(r.type).toBe('error');
      expect(r.code).toBe('bad_request');
    } finally {
      await server.close();
    }
  });

  it('hylätään NODE_ENV=production-tilassa vaikka devChecks on päällä', async () => {
    const prev = process.env.NODE_ENV;
    const { server, c, tableId, v } = await table({ devChecks: true, botDelayMs: 600_000 });
    process.env.NODE_ENV = 'production';
    try {
      const r = await c.request({ type: 'dev.check', tableId, seq: v.seq, hand: [] });
      expect(r.type).toBe('error');
    } finally {
      process.env.NODE_ENV = prev;
      await server.close();
    }
  });

  it('vastaa match, mismatch (palvelimen käsi) ja stale', async () => {
    const { server, c, tableId, v } = await table({ devChecks: true, botDelayMs: 600_000 });
    try {
      const seat = c.mySeat.get(tableId)!;
      const hand = v.view.players[seat].hand as string[];
      expect(hand.length).toBeGreaterThan(0);
      const ok = await c.request({ type: 'dev.check', tableId, seq: v.seq, hand: [...hand].reverse() });
      expect(ok.type).toBe('ok');
      const res = c.messages.filter((m) => m.type === 'dev.checkResult');
      expect(res.at(-1)).toMatchObject({ tableId, seq: v.seq, match: true });
      await c.request({ type: 'dev.check', tableId, seq: v.seq, hand: hand.slice(1) });
      const bad = c.messages.filter((m) => m.type === 'dev.checkResult').at(-1)!;
      expect(bad.match).toBe(false);
      expect([...bad.server].sort()).toEqual([...hand].sort());
      await c.request({ type: 'dev.check', tableId, seq: v.seq + 5, hand: [] });
      expect(c.messages.filter((m) => m.type === 'dev.checkResult').at(-1)).toMatchObject({ match: true, stale: true });
    } finally {
      await server.close();
    }
  });
});

describe('ristiseiska-give-* (antamisen merkin kuvatodennus)', () => {
  const module = GAMES.find((g) => g.id === 'ristiseiska')!;
  const cfg = { cannotPlay: 'prevGives' };
  for (const [name, pending, giver] of [['ristiseiska-give-giver', 1, 0], ['ristiseiska-give-receiver', 0, 2], ['ristiseiska-give-other', 2, 1]] as const) {
    it(`${name}: pelaajalla 0 on rooli odottavassa antovaiheessa`, () => {
      expect(scenarioGameType(name)).toBe('ristiseiska');
      expect(checkScenario(name, { cannotPlay: 'pass' }, 3)).not.toBeNull();
      expect(checkScenario(name, {}, 3)).toBeNull();
      expect(checkScenario(name, cfg, 2)).not.toBeNull();
      expect(checkScenario(name, cfg, 3)).toBeNull();
      const plan = buildScenario(name, module, cfg, 3);
      const resolved = module.init(cfg, 3, plan.seed).config;
      let s: any = module.init(resolved, 3, plan.seed);
      for (const { seat, move } of plan.moves) s = module.apply(s, seat, move).state;
      expect(s.phase).toBe('playing');
      expect(s.pendingFor).toBe(pending);
      expect(module.legalMoves(s, giver).length).toBeGreaterThan(0);
      expect(module.legalMoves(s, giver).every((m) => m.type === 'give')).toBe(true);
    });
  }
});

describe('ristiseiska-decks (Risti-seiskan pakkojen kuvatodennus)', () => {
  it('rakentuu moottorin läpi: pelaaja 0 vuorossa, kaikilla mailla ylä- ja alapakkaa, suljettu K- ja A-pakka', () => {
    const module = GAMES.find((g) => g.id === 'ristiseiska')!;
    expect(scenarioGameType('ristiseiska-decks')).toBe('ristiseiska');
    expect(checkScenario('ristiseiska-decks', {}, 2)).not.toBeNull();
    expect(checkScenario('ristiseiska-decks', {}, 3)).toBeNull();
    const plan = buildScenario('ristiseiska-decks', module, {}, 3);
    const resolved = module.init({}, 3, plan.seed).config;
    let s: any = module.init(resolved, 3, plan.seed);
    for (const { seat, move } of plan.moves) s = module.apply(s, seat, move).state;
    expect(s.phase).toBe('playing');
    expect(s.turn).toBe(0);
    const rows = Object.values(s.rows) as { lo: number; hi: number }[];
    expect(rows.every((r) => r.lo > 0 && r.lo <= 5 && r.hi >= 9)).toBe(true);
    expect(rows.some((r) => r.hi >= 13)).toBe(true);
    expect(rows.some((r) => r.lo === 1)).toBe(true);
  });

  it('palvelin hylkää skenaarion ilman KP_DEV_SCENARIOS-asetusta', async () => {
    const { server } = await startServer();
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const r = await c.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'private', turnTimeoutSec: 0, fillWithBots: true, devScenario: 'ristiseiska-decks' });
      expect(r.type).toBe('error');
    } finally {
      await server.close();
    }
  });
});
