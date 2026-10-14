import { describe, it, expect } from 'vitest';
import type { Card } from '../../src/core/cards.ts';
import { rankOf, standardDeck, suitOf } from '../../src/core/cards.ts';
import { clientView } from '../../src/core/moves.ts';
import type { BaseMove, GameEvent, GameModule } from '../../src/core/types.ts';
import type { CasinoResultDetails, DealSummary } from '../../src/games/kasino.ts';
import { kasino } from '../../src/games/kasino.ts';
import { laistokasino } from '../../src/games/laistokasino.ts';

// Regressio (PROGRESS 23.18): lopputuloksessa näkyi vain viimeisen jaon kääntöpakka, koska pakat nollataan
// jokaisen jaon (täysi uusi sekoitus) alussa. Nyt jokaisen jaon pakat tallennetaan pisteyhteenvetoon.

type Mod = GameModule;
interface Probe {
  numPlayers: number;
  phase: string;
  current: number;
  captured: Card[][];
  dealNo?: number;
  roundNo?: number;
  result: { details?: unknown } | null;
}

function lcg(seed: number): (n: number) => number {
  let x = seed * 7919 + 1;
  return (n) => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 8) % n;
  };
}

const cases: { name: string; mod: Mod; config: Record<string, unknown>; players: number[]; laisto: boolean }[] = [
  { name: 'kasino', mod: kasino as Mod, config: {}, players: [2, 3, 4], laisto: false },
  { name: 'kasino pareittain', mod: kasino as Mod, config: { partnership: true }, players: [4], laisto: false },
  { name: 'kasino 8 syrjään', mod: kasino as Mod, config: { removeEightCards: true }, players: [2], laisto: false },
  { name: 'laistokasino', mod: laistokasino as Mod, config: {}, players: [2, 3, 4], laisto: true },
  { name: 'laistokasino toScore', mod: laistokasino as Mod, config: { endCondition: 'toScore', loseAtScore: 6 }, players: [2], laisto: true },
  { name: 'laistokasino pareittain', mod: laistokasino as Mod, config: { partnership: true }, players: [4], laisto: true },
  { name: 'laistokasino 8 syrjään', mod: laistokasino as Mod, config: { removeEightCards: true }, players: [2], laisto: true },
];

function play(mod: Mod, config: Record<string, unknown>, n: number, seed: number) {
  let s = mod.init(config, n, seed) as Probe;
  const pick = lcg(seed);
  const scoreEvents: GameEvent[] = [];
  for (let guard = 0; s.phase !== 'finished' && guard < 3000; guard++) {
    const moves = mod.legalMoves(s as never, s.current) as BaseMove[];
    const r = mod.apply(s as never, s.current, moves[pick(moves.length)]);
    for (const e of r.events as GameEvent[]) if (e.type === 'dealScore' || e.type === 'roundScore') scoreEvents.push(e);
    s = r.state as Probe;
  }
  expect(s.phase).toBe('finished');
  return { s, scoreEvents };
}

const pts = (item: { key: string; points: number }[], key: string): number => item.find((i) => i.key === key)?.points ?? NaN;
const isPointCard = (c: Card): boolean => c === 'TD' || c === '2S' || rankOf(c) === 1;

for (const { name, mod, config, players, laisto } of cases) {
  describe(`${name}: pisteyhteenveto ja koko kääntöpakka`, () => {
    for (const n of players) {
      it(`${n} pelaajaa: jokaisen jaon pakat + syrjään pannut + ottamatta jääneet = koko pakka ja pisteet täsmäävät`, () => {
        const removeEight = config.removeEightCards === true;
        const full = new Set<Card>(standardDeck());
        let multiDeal = false;
        for (let seed = 1; seed <= 8; seed++) {
          const { s, scoreEvents } = play(mod, config, n, seed);
          const details = s.result?.details as CasinoResultDetails;
          expect(details.lowerIsBetter).toBe(laisto);
          const deals: DealSummary[] = details.deals;
          const total = s.dealNo ?? s.roundNo ?? 0;
          expect(deals.length).toBe(total);
          expect(scoreEvents.length).toBe(total);
          expect((scoreEvents[total - 1] as unknown as { summary: DealSummary }).summary).toEqual(deals[total - 1]);
          if (total > 1) multiDeal = true;
          deals.forEach((d, i) => {
            expect(d.dealNo).toBe(i + 1);
            expect(d.complete).toBe(true);
            const all = [...d.units.flatMap((u) => u.pile), ...d.removed, ...d.dead];
            expect(all.length).toBe(52);
            expect(new Set(all).size).toBe(52);
            for (const c of all) expect(full.has(c)).toBe(true);
            expect(d.removed.length).toBe(removeEight ? 8 : 0);
            const cardCounts = d.units.map((u) => u.pile.length);
            const spadeCounts = d.units.map((u) => u.pile.filter((c) => suitOf(c) === 'S').length);
            const cardMax = Math.max(...cardCounts);
            const spadeMax = Math.max(...spadeCounts);
            const cardTie = cardCounts.filter((c) => c === cardMax).length > 1;
            const spadeTie = spadeCounts.filter((c) => c === spadeMax).length > 1;
            d.units.forEach((u, ui) => {
              expect(u.pointCards).toEqual(u.pile.filter(isPointCard));
              expect(pts(u.breakdown, 'tenOfDiamonds')).toBe(u.pile.includes('TD') ? 2 : 0);
              expect(pts(u.breakdown, 'twoOfSpades')).toBe(u.pile.includes('2S') ? 1 : 0);
              expect(pts(u.breakdown, 'aces')).toBe(u.pile.filter((c) => rankOf(c) === 1).length);
              expect(u.total).toBe(u.breakdown.reduce((a, b) => a + b.points, 0));
              if (cardCounts[ui] < cardMax) expect(pts(u.breakdown, 'cards')).toBe(0);
              if (spadeCounts[ui] < spadeMax) expect(pts(u.breakdown, 'spades')).toBe(0);
              if (!cardTie && cardCounts[ui] === cardMax) expect(pts(u.breakdown, 'cards')).toBeGreaterThanOrEqual(1);
              if (!spadeTie && spadeCounts[ui] === spadeMax && spadeMax > 0) {
                expect(pts(u.breakdown, 'spades')).toBeGreaterThanOrEqual(2);
              }
              if (laisto) {
                // laistokasinon tasasäännöt: kortit tasan 0 p, padat tasan 1 p kullekin
                expect(pts(u.breakdown, 'cards')).toBe(!cardTie && cardCounts[ui] === cardMax ? 1 : 0);
                expect(pts(u.breakdown, 'spades')).toBe(
                  spadeCounts[ui] === spadeMax && spadeMax > 0 ? (spadeTie ? 1 : 2) : 0,
                );
              }
            });
          });
          // viimeisen jaon pakat täsmäävät tilaan
          const last = deals[deals.length - 1];
          last.units.forEach((u, ui) => expect([...u.pile].sort()).toEqual([...s.captured[ui]].sort()));
          if (laisto) {
            const sums = last.units.map((_, ui) => deals.reduce((a, d) => a + d.units[ui].total, 0));
            expect(last.units.map((u) => u.cumulative)).toEqual(sums);
          }
        }
        if (name === 'kasino' || name === 'laistokasino toScore') expect(multiDeal).toBe(true);
      });

      it(`${n} pelaajaa: yhteenveto ei näy näkymässä ennen pelin loppua mutta result sisältää sen lopussa`, () => {
        let s = mod.init(config, n, 5) as Probe;
        const pick = lcg(5);
        for (let guard = 0; s.phase !== 'finished' && guard < 3000; guard++) {
          const v = clientView(mod, s as never, 'spectator') as unknown as { result: unknown };
          expect(v.result).toBeNull();
          expect(JSON.stringify(v)).not.toContain('"pointCards"');
          const moves = mod.legalMoves(s as never, s.current) as BaseMove[];
          s = mod.apply(s as never, s.current, moves[pick(moves.length)]).state as Probe;
        }
        const v = clientView(mod, s as never, 0) as unknown as { result: { details: CasinoResultDetails } };
        expect(v.result.details.deals.length).toBeGreaterThan(0);
      });
    }
  });
}

describe('kasino: stopImmediately', () => {
  it('kesken jaon päättyvän pelin viimeinen yhteenveto on merkitty keskeneräiseksi ja sisältää otetut kortit', () => {
    let sawPartial = false;
    for (let seed = 1; seed <= 5; seed++) {
      const { s } = play(kasino as Mod, { stopImmediately: true }, 2, seed);
      const deals = (s.result?.details as CasinoResultDetails).deals;
      const last = deals[deals.length - 1];
      last.units.forEach((u, ui) => expect([...u.pile].sort()).toEqual([...s.captured[ui]].sort()));
      expect(deals.slice(0, -1).every((d) => d.complete)).toBe(true);
      if (!last.complete) sawPartial = true;
    }
    expect(sawPartial).toBe(true);
  });
});

describe('kasino: koko pelin kääntöpakat (käyttäjän bugiraportti)', () => {
  it('monijakoisessa pelissä kaikkien jakojen pakat säilyvät tuloksessa (ennen korjausta vain viimeinen)', () => {
    let found = false;
    for (let seed = 1; seed <= 8 && !found; seed++) {
      const { s } = play(kasino as Mod, {}, 2, seed);
      const deals = (s.result?.details as CasinoResultDetails).deals;
      if (deals.length < 2) continue;
      found = true;
      for (const d of deals) expect(d.units.reduce((a, u) => a + u.pile.length, 0) + d.dead.length).toBe(52);
    }
    expect(found).toBe(true);
  });
});
