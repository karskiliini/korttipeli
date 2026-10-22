import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANIM, estimateStepMs } from '@korttipeli/protocol';
import type { GameEvent } from '@korttipeli/engine';
import { buildTimeline, flightEnd } from '../src/game/timeline.ts';

interface Case { id: string; game: string; numPlayers: number; events: GameEvent[]; expectedMs: number }
const fixture = JSON.parse(readFileSync(resolve(process.cwd(), 'shared/protocol/test/fixtures/anim-timing.json'), 'utf8')) as { cases: Case[] };

/** Palvelin suodattaa yksityiset tapahtumat: `drawn` näkyy vain nostajalle. */
const visibleTo = (events: GameEvent[], mySeat: number | null): GameEvent[] => events.filter((e) => e.type !== 'drawn' || e.player === mySeat);

const run = (c: Case, over: { mySeat?: number | null; reducedMotion?: boolean; catchUp?: boolean } = {}) =>
  buildTimeline({
    events: visibleTo(c.events, over.mySeat === undefined ? null : over.mySeat),
    ctx: { game: c.game, mySeat: over.mySeat === undefined ? null : over.mySeat, numPlayers: c.numPlayers, prev: null, pileIds: ['pile', 'deck', 'removed'] },
    reducedMotion: over.reducedMotion ?? false,
    ...(over.catchUp ? { catchUp: true } : {}),
    prevPile: [],
  });

describe('buildTimeline: kaatoanimaatiot.md luku 3, kesto <= estimateStepMs + 100', () => {
  const burnCases = fixture.cases.filter((c) => c.game === 'paskahousu' && c.events.some((e) => e.type === 'burn'));

  it('fixture sisältää kaatotapaukset 10, ässä, neljä samaa, valepaska, ulospääsy, kuollut pino ja pakkakortti', () => {
    expect(burnCases.map((c) => c.id)).toEqual(expect.arrayContaining(['burn-ten-draw1', 'burn-ace-draw2', 'four-of-kind-two-cards', 'valepaska-accept-burn', 'out-with-four', 'reveal-deck-play-burn-draw']));
  });

  it.each(burnCases.map((c) => [c.id, c] as const))('%s: alivaiheet oikeassa järjestyksessä ja kesto <= arvio + 100', (_id, c) => {
    for (const mySeat of [null, 0, 1]) {
      const tl = run(c, { mySeat });
      const p = tl.burn!;
      expect(p).not.toBeNull();
      // A lyönti laskeutuu -> B näyttö -> C kokoaminen -> D kääntö -> E liuku -> F nosto
      const playEnd = Math.max(0, ...tl.flights.filter((f) => !f.afterBurn).map(flightEnd));
      expect(p.showAt).toBeGreaterThanOrEqual(playEnd);
      expect(p.gatherAt).toBe(p.showAt + ANIM.burn.showMs);
      expect(p.flipAt).toBeGreaterThanOrEqual(p.gatherAt);
      expect(p.slideAt).toBeGreaterThanOrEqual(p.flipAt);
      expect(p.endAt).toBeGreaterThan(p.slideAt);
      for (const f of tl.flights.filter((x) => x.afterBurn)) expect(f.delay + (f.defer ?? 0)).toBeGreaterThanOrEqual(p.drawNotBefore);
      expect(tl.endMs).toBeLessThanOrEqual(c.expectedMs + 100);
      expect(tl.endMs).toBeLessThanOrEqual(estimateStepMs(c.events, { game: c.game, numPlayers: c.numPlayers }) + 100);
    }
  });

  it('valepaskan hyväksytty kaato ohittaa käännön (kortit ovat jo nurin)', () => {
    const c = fixture.cases.find((x) => x.id === 'valepaska-accept-burn')!;
    const p = run(c).burn!;
    expect(p.flipMs).toBe(0);
    expect(p.sprite.faceDownAtStart).toBe(true);
    expect(p.showAt).toBe(0);
  });

  it.each(burnCases.map((c) => [c.id, c] as const))('%s Reduce Motion: sama järjestys, lyhyempi kesto', (_id, c) => {
    const normal = run(c);
    const reduced = run(c, { reducedMotion: true });
    const p = reduced.burn!;
    expect(p.showAt).toBeLessThanOrEqual(normal.burn!.showAt);
    expect(p.gatherAt - p.showAt).toBe(ANIM.reduced.burnShowMs);
    expect(p.flipAt).toBeGreaterThanOrEqual(p.gatherAt);
    expect(p.slideAt).toBeGreaterThanOrEqual(p.flipAt);
    expect(p.endAt - p.slideAt).toBe(ANIM.reduced.burnFadeMs);
    expect(reduced.endMs).toBeLessThan(normal.endMs);
  });

  it('kiritila puolittaa kestot mutta säilyttää järjestyksen', () => {
    const c = fixture.cases.find((x) => x.id === 'burn-ten-draw1')!;
    const n = run(c);
    const fast = run(c, { catchUp: true });
    expect(fast.endMs).toBeLessThan(n.endMs * 0.7);
    const p = fast.burn!;
    expect(p.showAt).toBeLessThanOrEqual(p.gatherAt);
    expect(p.gatherAt).toBeLessThanOrEqual(p.flipAt);
    expect(p.flipAt).toBeLessThanOrEqual(p.slideAt);
    expect(p.slideAt).toBeLessThan(p.endAt);
  });
});

describe('buildTimeline: muut fixture-tapaukset (vaiheen kesto ei ylitä palvelimen arviota yli 100 ms)', () => {
  // Palvelin ajastaa seuraavan botin arviosta: asiakkaan aikajana ei saa venyä sitä pidemmäksi.
  const others = fixture.cases.filter((c) => ['plain-play', 'multi-play-3', 'pickup-5', 'pickup-20-capped'].includes(c.id));
  it.each(others.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    expect(run(c).endMs).toBeLessThanOrEqual(c.expectedMs + 100);
  });
});
