import { describe, expect, it } from 'vitest';
import { pickUpHoldFrom } from '../src/game/burn.ts';
import { deriveFlights } from '../src/game/flights.ts';
import { buildTimeline } from '../src/game/timeline.ts';
import type { Flight } from '../src/game/flights.ts';

describe('kaato ja nosto alkavat vasta kun lyöty kortti on laskeutunut (SPEC 22.10.)', () => {
  const ctx = (mySeat: number) => ({ game: 'paskahousu', mySeat, numPlayers: 3, prev: null, pileIds: ['deck', 'pile', 'removed'] });
  const end = (f: Flight): number => f.delay + (f.defer ?? 0) + (f.duration ?? 520) + (f.linger ?? 0);
  const landing = (flights: Flight[], card: string): number => Math.max(...flights.filter((f) => f.card === card).map(end));

  // Ässä ja kymppi kaatavat; lyöjä on joko muu pelaaja (käännä-suurenna-tauko-lento) tai minä (suora lento).
  it.each([['AS', 1], ['TH', 1], ['AS', 0], ['TH', 0]])('%s pelaajalta %i: kaato alkaa vasta kortin laskeuduttua ja nosto pakasta vasta kaadon jälkeen; poistopinolentoja ei ole', (card, player) => {
    const events = [
      { type: 'play', player, cards: [card] },
      { type: 'burn', player, count: 3 },
      { type: 'drawn', player: 0, cards: ['5C'] },
    ];
    const tl = buildTimeline({ events, ctx: ctx(0), reducedMotion: false, prevPile: [] });
    const land = landing(tl.flights, card);
    expect(tl.flights.some((f) => f.to.k === 'pile' && f.to.id === 'removed')).toBe(false);
    expect(tl.burn).not.toBeNull();
    expect(tl.burn!.showAt).toBeGreaterThanOrEqual(land);
    for (const f of tl.flights.filter((x) => x.card === '5C')) expect(f.delay + (f.defer ?? 0)).toBeGreaterThanOrEqual(tl.burn!.endAt);
    // Muun pelaajan lyönnissä pysähdys (suurennus) kuuluu laskeutumiseen.
    const f = tl.flights.find((x) => x.card === card)!;
    if (player !== 0) expect(f.via).toBeDefined();
    expect(f.duration).toBeGreaterThanOrEqual(f.via ? f.via.inMs + f.via.holdMs : 0);
  });

  it('pinon nosto lyönnin jälkeen alkaa vasta lyödyn kortin laskeuduttua (myös suurennusvaihe)', () => {
    const d = deriveFlights([{ type: 'play', player: 1, cards: ['KD'] }, { type: 'pickUp', player: 2, count: 3 }], { ...ctx(0), prev: { piles: [{ id: 'pile', cards: ['4H', '6H'] }] } as never });
    const land = landing(d.flights, 'KD');
    const lifts = d.flights.filter((f) => f.from.k === 'pile' && f.to.k === 'seat');
    expect(lifts.length).toBeGreaterThan(0);
    for (const l of lifts) expect(l.delay + (l.defer ?? 0)).toBeGreaterThanOrEqual(land);
  });

  it('pickUpHoldFrom: pino ennen + saman erän lyönnit; tuntematon sisältö = vain määrä; ei nostoa = null', () => {
    expect(pickUpHoldFrom([{ type: 'play', player: 1, cards: ['KD'] }, { type: 'pickUp', player: 2, count: 3 }], ['4H', '6H'], 2)).toEqual({ n: 2, cards: ['4H', '6H', 'KD'], count: 3 });
    expect(pickUpHoldFrom([{ type: 'pickUp', player: 2, count: 5 }], ['4H'], 3)).toEqual({ n: 3, cards: [], count: 5 });
    expect(pickUpHoldFrom([{ type: 'play', player: 1, cards: ['KD'] }], ['4H'], 1)).toBeNull();
  });
});
