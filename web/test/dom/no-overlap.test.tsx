// @vitest-environment jsdom
// Animaatiojono (docs/animaatiojono.md 6 kohta 3): kolme bottisiirtoa (yksi kaato) 10 ms:n välein ei tuota päällekkäisiä
// lentoja, näytetty tila ei hyppää animaation yli, eikä DEV-tarkistus (käsi vs. näytetty vaihe) valita.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { devCheck } from '../../src/game/devCheck.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const bots = [1, 2].map((index) => ({ index, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }));
const T = table({ id: 't1', number: 1, status: 'playing', seats: [{ index: 0, user: me, isBot: false, connected: true }, ...bots] });
const HAND = ['3H', '8S', 'KD'];

const mk = (pile: string[], counts: [number, number], activeSeat: number) =>
  view({
    activePlayers: [activeSeat],
    players: [{ handCount: 3, hand: HAND }, { handCount: counts[0] }, { handCount: counts[1] }],
    piles: [
      { id: 'deck', label: 'Pakka', cards: [], count: 20 },
      { id: 'pile', label: 'Pino', cards: pile, count: pile.length },
      { id: 'removed', label: 'Poistetut', cards: [], count: 0 },
    ],
  });
const turn = (s: number) => ({ activeSeats: [s], deadline: null });

async function open(h: Harness, v: ReturnType<typeof view>) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: turn(1) });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  h.skipAnimations();
}

const step = (h: Harness, seq: number, events: unknown[], v: ReturnType<typeof view>, seat: number): void => {
  h.push({ type: 'game.event', tableId: 't1', seq, events } as never);
  h.push({ type: 'game.view', tableId: 't1', seq, view: v, turn: turn(seat) });
};

beforeEach(() => {
  devCheck.strict = true;
  devCheck.violations.length = 0;
});
afterEach(() => {
  devCheck.strict = true;
  vi.useRealTimers();
});

describe('animaatiojono: ei päällekkäisiä lentoja', () => {
  it('kolme bottisiirtoa (yksi kaato) 10 ms:n välein: lennot omissa vaiheissaan, pino ei hyppää, DEV-tarkistus hiljaa', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const h = makeHarness();
    await open(h, mk(['4C', '5C'], [5, 4], 1));
    // seq 5: botti 1 lyö 7H; seq 6: botti 2 kaataa kympillä ja nostaa; seq 7: botti 1 lyö 9D.
    step(h, 5, [{ type: 'play', player: 1, cards: ['7H'] }], mk(['4C', '5C', '7H'], [4, 4], 2), 2);
    act(() => void vi.advanceTimersByTime(10));
    step(h, 6, [{ type: 'play', player: 2, cards: ['TS'] }, { type: 'burn', player: 2, count: 4 }, { type: 'draw', player: 2, count: 1 }], mk([], [4, 4], 1), 1);
    act(() => void vi.advanceTimersByTime(10));
    step(h, 7, [{ type: 'play', player: 1, cards: ['9D'] }], mk(['9D'], [3, 4], 2), 2);

    const stepsSeen: string[] = [];
    const sampleFlights = (): Set<string> => new Set([...document.querySelectorAll<HTMLElement>('[data-testid="flight"]')].map((f) => f.dataset.step ?? '?'));
    const pileSizes: number[] = [];
    for (let ms = 0; ms < 14000; ms += 16) {
      act(() => void vi.advanceTimersByTime(16));
      const now = sampleFlights();
      // Kahden eri siirron lentoa ei saa olla yhtä aikaa.
      expect(now.size).toBeLessThanOrEqual(1);
      for (const s of now) if (stepsSeen[stepsSeen.length - 1] !== s) stepsSeen.push(s);
      pileSizes.push(document.querySelectorAll('[data-pile="pile"] [data-pcard]').length);
    }
    expect(stepsSeen).toEqual(['5', '6', '7']);
    // Näytetty tila ei hyppää animaation yli: pino ei koskaan ole 9D:n vaiheen lopputilassa ennen kaatoa (yksi kortti heti alussa).
    expect(pileSizes[0]).toBeGreaterThanOrEqual(2);
    expect(pileSizes.slice(0, 20).every((n) => n >= 2)).toBe(true);
    // Lopuksi jono on levossa ja näytetään uusin tila.
    const q = h.app.getState().sessions.t1.queue;
    expect(q.current).toBeNull();
    expect(q.inbox).toHaveLength(0);
    expect(q.displayed?.seq).toBe(7);
    expect(document.querySelectorAll('[data-pile="pile"] [data-pcard]')).toHaveLength(1);
    expect(devCheck.violations).toEqual([]);
  });

  it('kaatovaihe: nostolento alkaa vasta kun pino on tyhjä ja kaatonippu liukunut pois', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const h = makeHarness();
    await open(h, mk(['4C', '5C'], [5, 4], 1));
    step(h, 5, [{ type: 'play', player: 1, cards: ['TS'] }, { type: 'burn', player: 1, count: 3 }, { type: 'draw', player: 1, count: 1 }], mk([], [5, 4], 0), 0);
    const log: string[] = [];
    const drawStarts: number[] = [];
    let stackGoneAt = -1;
    for (let ms = 0; ms < 5000; ms += 16) {
      act(() => void vi.advanceTimersByTime(16));
      const pile = document.querySelectorAll('[data-pile="pile"] [data-pcard]').length;
      const stack = document.querySelector('[data-testid="burn-stack"]') !== null;
      const banner = document.querySelector('[data-testid="burn-banner"]') !== null;
      for (const f of document.querySelectorAll<HTMLElement>('[data-testid="flight"][data-card="back"]')) drawStarts.push(Number(f.dataset.delay));
      const tag = stack ? 'nippu' : banner ? 'teksti' : pile === 0 ? 'tyhjä' : 'lyönti';
      if (log[log.length - 1] !== tag) log.push(tag);
      if (log[log.length - 1] === 'tyhjä' && log.includes('nippu') && stackGoneAt < 0) stackGoneAt = ms;
    }
    // lyönti -> teksti (korostus) -> nippu (kokoaminen, kääntö, liuku) -> tyhjä pino; poistopinoa ei ole.
    expect(log).toEqual(['lyönti', 'teksti', 'nippu', 'tyhjä']);
    // Nostolento (selkäpuoli pakasta) lähtee vasta kaatosarjan jälkeen: viive >= kaatosarjan loppu.
    expect(drawStarts.length).toBeGreaterThan(0);
    expect(Math.min(...drawStarts)).toBeGreaterThanOrEqual(1130 + 900 + 350 + 250 + 450);
    expect(stackGoneAt).toBeGreaterThan(0);
    expect(devCheck.violations).toEqual([]);
  });
});
