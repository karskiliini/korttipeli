// Palvelimen bottitahti (docs/animaatiojono.md luku 4): botti siirtää, kun edellisen siirron animaatio (estimateStepMs)
// on valmis + miettimistauko. ManualClock, botPacing 'animated', botThinkMs () => 1000. Aika ajetaan tarkasti seuraavaan
// ajastimeen (ManualClock.nextDue), joten jokaisen siirron palvelinhetki tunnetaan millisekunnin tarkkuudella.

import { describe, expect, it } from 'vitest';
import { estimateStepMs } from '@korttipeli/protocol';
import { createBotPicker, createBotRandom } from '../src/bots.ts';
import { ManualClock } from '../src/clock.ts';
import { defaultThinkMs, FORCED_MOVE_DELAY_MS } from '../src/forcedmove.ts';
import { guest, sleep, startServer, TestClient, type Msg } from './helpers.ts';

const THINK = 1000;

interface Run {
  clock: ManualClock;
  server: Awaited<ReturnType<typeof startServer>>['server'];
  spec: TestClient;
  human: TestClient | null;
  tableId: string;
  t0: number;
  /** seq -> palvelinhetki, jolla katsoja sai tilan. */
  at: Map<number, number>;
  events: Map<number, Msg[]>;
  stamped: number;
  game: string;
  seats: number;
}

interface SetupOpts {
  game?: string;
  config?: Record<string, unknown>;
  seats: number;
  /** Ihminen lähtee pelistä heti, jolloin kaikki paikat ovat botteja. */
  humanLeaves: boolean;
  /** `null` = palvelimen oletus-think. */
  think?: ((k: { tableId: string; seq: number; seat: number }) => number) | null;
  botSeed?: number;
}

async function setup(o: SetupOpts): Promise<Run> {
  const clock = new ManualClock();
  const game = o.game ?? 'paskahousu';
  const { server } = await startServer({
    clock, botPacing: 'animated',
    ...(o.think === null ? {} : { botThinkMs: o.think ?? (() => THINK) }),
    botPicker: createBotPicker(createBotRandom(o.botSeed ?? 11)),
  });
  const t0 = clock.now();
  const human = await TestClient.connect(server, (await guest(server, 'Aino')).token);
  const created = await human.request({
    type: 'table.create', gameType: game, variantConfig: o.config ?? {}, seats: o.seats, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
  });
  expect(created.type, JSON.stringify(created)).toBe('ok');
  const tableId = created.tableId as string;
  await human.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
  if (o.humanLeaves) await human.request({ type: 'table.leave', tableId });
  const spec = await TestClient.connect(server, (await guest(server, 'Katsoja')).token);
  await spec.request({ type: 'table.spectate', tableId });
  await spec.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
  return { clock, server, spec, human: o.humanLeaves ? null : human, tableId, t0, at: new Map(), events: new Map(), stamped: 0, game, seats: o.seats };
}

/** Odottaa, että katsojalle ei tule uusia viestejä (oikea aika), ja leimaa uudet viestit nykyisellä palvelinhetkellä. */
async function quiet(r: Run): Promise<void> {
  let n = -1;
  while (n !== r.spec.messages.length) {
    n = r.spec.messages.length;
    await sleep(14);
  }
  for (; r.stamped < r.spec.messages.length; r.stamped++) {
    const m = r.spec.messages[r.stamped];
    if (m.tableId !== r.tableId) continue;
    if (m.type === 'game.view' || m.type === 'game.event') {
      if (!r.at.has(m.seq)) r.at.set(m.seq, r.clock.now());
      if (m.type === 'game.event') r.events.set(m.seq, m.events);
    }
  }
}

const lastSeq = (r: Run) => Math.max(...r.at.keys());
const finished = (r: Run) => r.spec.lastView(r.tableId)?.view.phase === 'finished';
const seqsOf = (r: Run) => [...r.at.keys()].sort((a, b) => a - b).filter((s) => s > 0);

/** Ajaa peliä kunnes seq >= maxSeq tai peli päättyy; `onIdle` saa pelata ihmisen siirron (palauttaa true, jos pelasi). */
async function drive(r: Run, maxSeq: number, onIdle?: () => Promise<boolean>): Promise<void> {
  for (let i = 0; i < 4000; i++) {
    await quiet(r);
    if (lastSeq(r) >= maxSeq || finished(r)) return;
    if (onIdle && (await onIdle())) continue;
    const due = r.clock.nextDue();
    if (due === null) return;
    r.clock.advance(Math.max(0, due - r.clock.now()));
  }
  throw new Error('drive: liikaa kierroksia');
}

const est = (r: Run, seq: number) => estimateStepMs((r.events.get(seq) ?? []) as never, { game: r.game, numPlayers: r.seats });

/** Mallin busy-arvo siirron `upTo` jälkeen: busy = max(busy, t) + est, alkuarvo t0. */
function busyAfter(r: Run, upTo: number): number {
  let busy = r.t0;
  for (let s = 1; s <= upTo; s++) busy = Math.max(busy, r.at.get(s)!) + est(r, s);
  return busy;
}

describe('bottitahti (animaatiojono.md 4.3)', () => {
  it('1. kaksi bottia + katsoja: jokaisen siirron väli = estimateStepMs + 1000, ja kaatoketju on pitkä', async () => {
    const r = await setup({ seats: 3, humanLeaves: true });
    try {
      await drive(r, 40);
      const seqs = seqsOf(r);
      expect(seqs.length).toBeGreaterThanOrEqual(15);
      for (const s of seqs) expect(r.at.get(s), `siirto ${s}`).toBe(busyAfter(r, s - 1) + THINK);
      for (let i = 1; i < seqs.length; i++) {
        expect(r.at.get(seqs[i])! - r.at.get(seqs[i - 1])!).toBe(est(r, seqs[i - 1]) + THINK);
      }
      const burn = [...r.events.values()].find((evs) => evs.some((e) => e.type === 'burn'));
      if (burn) expect(estimateStepMs(burn as never, { game: 'paskahousu', numPlayers: 3 })).toBeGreaterThanOrEqual(2000);
    } finally {
      await r.server.close();
    }
  }, 90_000);

  it('2. kolme bottia + katsoja: sama kaava', async () => {
    const r = await setup({ seats: 4, humanLeaves: true, botSeed: 5 });
    try {
      await drive(r, 40);
      const seqs = seqsOf(r);
      expect(seqs.length).toBeGreaterThanOrEqual(15);
      for (const s of seqs) expect(r.at.get(s), `siirto ${s}`).toBe(busyAfter(r, s - 1) + THINK);
    } finally {
      await r.server.close();
    }
  }, 90_000);

  it('3. nopea ihminen vs. botti: busy kertyy ihmisen siirroista, botin siirto tulee busy + think', async () => {
    const r = await setup({ seats: 2, humanLeaves: false });
    const human = r.human!;
    const humanSeqs = new Set<number>();
    const forcedSeqs = new Set<number>();
    try {
      await drive(r, 24, async () => {
        const v = human.lastView(r.tableId);
        if (!v || v.seq !== lastSeq(r) || !v.turn.turnSeats.includes(human.mySeat.get(r.tableId))) return false;
        if (v.turn.autoMoveAt) {
          forcedSeqs.add(v.seq + 1); // palvelimen pakkosiirto: busy + 1500
          return false;
        }
        const moves = v.view.legalMoves as { move: Msg }[];
        const mv = (moves.find((x) => x.move.type === 'play') ?? moves[0]).move;
        // Ihminen siirtää heti (0 ms näkymän jälkeen).
        expect((await human.request({ type: 'game.move', tableId: r.tableId, move: mv, seq: v.seq })).type).toBe('ok');
        humanSeqs.add(v.seq + 1);
        return true;
      });
      expect(humanSeqs.size).toBeGreaterThanOrEqual(3);
      let botChecked = 0;
      for (const s of seqsOf(r)) {
        if (humanSeqs.has(s)) continue;
        expect(r.at.get(s), `botin siirto ${s}`).toBe(busyAfter(r, s - 1) + (forcedSeqs.has(s) ? FORCED_MOVE_DELAY_MS : THINK));
        botChecked++;
      }
      expect(botChecked).toBeGreaterThanOrEqual(3);
      // Ihmisen siirto ei viivästy: se tulee samalla palvelinhetkellä kuin edellinen siirto.
      for (const h of humanSeqs) if (r.at.has(h - 1) && h > 1) expect(r.at.get(h)).toBe(r.at.get(h - 1));
    } finally {
      await r.server.close();
    }
  }, 90_000);

  it('4. pakkosiirto: autoMoveAt = busy + 1500', async () => {
    let forced = 0;
    for (const botSeed of Array.from({ length: 30 }, (_, i) => i + 1)) {
      const r = await setup({ seats: 2, humanLeaves: false, botSeed });
      const human = r.human!;
      try {
        const seen = new Set<number>();
        await drive(r, 40, async () => {
          const v = human.lastView(r.tableId);
          if (!v || v.seq !== lastSeq(r) || !v.turn.turnSeats.includes(human.mySeat.get(r.tableId))) return false;
          if (v.turn.autoMoveAt) {
            if (!seen.has(v.seq)) {
              seen.add(v.seq);
              forced++;
              expect(Date.parse(v.turn.autoMoveAt)).toBe(busyAfter(r, v.seq) + FORCED_MOVE_DELAY_MS);
            }
            return false; // anna pakkosiirron ajastimen laueta
          }
          const moves = v.view.legalMoves as { move: Msg }[];
          const mv = (moves.find((x) => x.move.type === 'play') ?? moves[0]).move;
          await human.request({ type: 'game.move', tableId: r.tableId, move: mv, seq: v.seq });
          return true;
        });
        // Pakkosiirto itse tapahtuu täsmälleen autoMoveAt-hetkellä.
        for (const s of seen) expect(r.at.get(s + 1)).toBe(busyAfter(r, s) + FORCED_MOVE_DELAY_MS);
      } finally {
        await r.server.close();
      }
      if (forced >= 2) break;
    }
    expect(forced).toBeGreaterThanOrEqual(1);
  }, 180_000);

  it('5. determinismi: oletus-think on funktio avaimesta ja pysyy välillä 600-1400', () => {
    const seen = new Set<number>();
    for (let seq = 0; seq < 200; seq++) {
      const a = defaultThinkMs({ tableId: 't1', seq, seat: seq % 4 });
      expect(a).toBe(defaultThinkMs({ tableId: 't1', seq, seat: seq % 4 }));
      expect(a).toBeGreaterThanOrEqual(600);
      expect(a).toBeLessThanOrEqual(1400);
      seen.add(a);
    }
    expect(seen.size).toBeGreaterThan(50);
  });

  it('5b. palvelimen oletus-think antaa botin siirrot väliltä busy + [600, 1400] ja hashin mukaan', async () => {
    const r = await setup({ seats: 3, humanLeaves: true, think: null });
    try {
      await drive(r, 20);
      const seqs = seqsOf(r);
      expect(seqs.length).toBeGreaterThanOrEqual(8);
      for (const s of seqs) {
        const gap = r.at.get(s)! - busyAfter(r, s - 1);
        expect(gap).toBeGreaterThanOrEqual(600);
        expect(gap).toBeLessThanOrEqual(1400);
      }
    } finally {
      await r.server.close();
    }
  }, 90_000);

  it('6. valepaska, botit: myös epäilijät ja automaattihyväksyntä noudattavat busy-mallia', async () => {
    const r = await setup({ seats: 3, humanLeaves: true, config: { bluffMode: 'valepaska' }, botSeed: 3 });
    try {
      await drive(r, 40);
      const seqs = seqsOf(r);
      expect(seqs.length).toBeGreaterThanOrEqual(10);
      for (const s of seqs) {
        const busy = busyAfter(r, s - 1);
        // Bottisiirto tai epäily: busy + think. Automaattihyväksyntä: busy + 4000.
        expect([busy + THINK, busy + 4000], `siirto ${s}`).toContain(r.at.get(s));
      }
    } finally {
      await r.server.close();
    }
  }, 90_000);

  it('6b. valepaska, ihmiset: automaattihyväksyntä tapahtuu täsmälleen busy + 4000', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, botPacing: 'animated', botThinkMs: () => THINK });
    try {
      const clients: TestClient[] = [];
      for (const n of ['Aino', 'Beda', 'Cecil']) clients.push(await TestClient.connect(server, (await guest(server, n)).token));
      const created = await clients[0].request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { bluffMode: 'valepaska' }, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: false,
      });
      const tableId = created.tableId as string;
      for (const c of clients.slice(1)) await c.request({ type: 'table.join', tableId });
      for (const c of clients) await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId);
      const bySeat = (s: number) => clients.find((c) => c.mySeat.get(tableId) === s)!;
      const view = (c: TestClient) => c.lastView(tableId)!;
      const first = view(clients[0]).turn.turnSeats[0] as number;
      const low = view(bySeat(first)).view.legalMoves.find((x: Msg) => x.move.type === 'play' && x.move.claim === '5');
      expect((await bySeat(first).request({ type: 'game.move', tableId, move: low.move, seq: view(bySeat(first)).seq })).type).toBe('ok');
      const burner = bySeat((first + 1) % 3);
      await burner.waitFor((m) => m.type === 'game.view' && m.tableId === tableId && m.seq === 1);
      const ev1 = (await burner.waitFor((m) => m.type === 'game.event' && m.tableId === tableId && m.seq === 1)).events;
      const burn = view(burner).view.legalMoves.find((x: Msg) => x.move.type === 'play' && x.move.claim === 'T');
      const tBurn = clock.now();
      const evP = burner.waitFor((m) => m.type === 'game.event' && m.tableId === tableId && m.seq === 2);
      expect((await burner.request({ type: 'game.move', tableId, move: burn.move, seq: 1 })).type).toBe('ok');
      const ev2 = (await evP).events;
      const ctx = { game: 'paskahousu', numPlayers: 3 };
      // Kello ei liikkunut: kaksi siirtoa samalla hetkellä, busy = t + est(1) + est(2).
      const busy = tBurn + estimateStepMs(ev1, ctx) + estimateStepMs(ev2, ctx);
      clock.advance(busy + 4000 - tBurn - 1);
      await sleep(80);
      expect(view(burner).seq).toBe(2);
      clock.advance(1);
      await burner.waitFor((m) => m.type === 'game.view' && m.tableId === tableId && m.seq === 3);
    } finally {
      await server.close();
    }
  }, 30_000);

  it('7. regressio: botDelayMs annettuna tila on fixed (vanha käytös ilman animaatiotahtia)', async () => {
    const { server } = await startServer({ botDelayMs: 0 });
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await c.request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: {}, seats: 2, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
      });
      const tableId = created.tableId as string;
      c.autoplay = true;
      c.maxSeq = 12;
      c.kick(tableId);
      await c.waitFor((m) => m.type === 'game.view' && m.tableId === tableId && m.seq >= 6, 5000);
    } finally {
      await server.close();
    }
  });
});
