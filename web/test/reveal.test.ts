import { describe, expect, it } from 'vitest';
import { deriveFlights } from '../src/game/flights.ts';
import { REVEAL_PAUSE_MS, REVEAL_PICKUP_DEFER_MS, revealHoldFrom } from '../src/game/reveal.ts';

const ev = [{ type: 'reveal', player: 2, card: '5D', fromDeck: true }, { type: 'pickUp', player: 2, count: 3 }];

describe('paljastuksen pidätys', () => {
  it('vanha pino + paljastettu kortti pysyy näkyvissä nostolennon alkuun asti', () => {
    const h = revealHoldFrom(ev, ['4H', '9S'], 3, 380);
    expect(h).toEqual({ n: 3, cards: ['4H', '9S', '5D'], releaseMs: REVEAL_PICKUP_DEFER_MS + 380 });
  });
  it('nosto alkaa laskeutumisen (520 ms) + tauon jälkeen', () => {
    // paljastus on tapahtuma 0 (lento alkaa 0), nosto tapahtuma 1 (oma viive 380)
    expect(REVEAL_PICKUP_DEFER_MS + 380 - 520).toBe(REVEAL_PAUSE_MS);
  });
  it('piilokortin paljastus kelpaa', () => {
    expect(revealHoldFrom([{ type: 'reveal', player: 1, card: '4S', hidden: true }, { type: 'pickUp', player: 1, count: 2 }], ['KH'], 1, 380)?.cards).toEqual(['KH', '4S']);
  });
  it('kortti käy (play) -> ei pidätystä', () => {
    expect(revealHoldFrom([{ type: 'reveal', player: 1, card: '9H', fromDeck: true }, { type: 'play', player: 1, cards: ['9H'] }], ['4H'], 1, 380)).toBeNull();
  });
  it('toisen pelaajan nosto tai epäilyn reveal -> ei pidätystä', () => {
    expect(revealHoldFrom([{ type: 'reveal', player: 1, card: '9H', fromDeck: true }, { type: 'pickUp', player: 2, count: 2 }], [], 1, 380)).toBeNull();
    expect(revealHoldFrom([{ type: 'reveal', player: 1, cards: ['7H'], claim: '7', lie: true }, { type: 'pickUp', player: 1, count: 2 }], [], 1, 380)).toBeNull();
  });
  it('nostolennot lykätään, paljastuslento ei', () => {
    const prev = { piles: [{ id: 'pile', cards: ['4H', '9S'], count: 2 }] } as never;
    const d = deriveFlights(ev, { game: 'paskahousu', mySeat: 0, numPlayers: 3, prev, pileIds: ['pile'] });
    const reveal = d.flights.filter((f) => f.flip);
    const pick = d.flights.filter((f) => !f.flip);
    expect(reveal).toHaveLength(1);
    expect(reveal[0].defer).toBeUndefined();
    expect(pick.length).toBeGreaterThan(0);
    expect(pick.every((f) => f.defer === REVEAL_PICKUP_DEFER_MS)).toBe(true);
  });
  it('tavallinen nosto ilman paljastusta ei lykkäänny', () => {
    const d = deriveFlights([{ type: 'pickUp', player: 2, count: 2 }], { game: 'paskahousu', mySeat: 0, numPlayers: 3, prev: null, pileIds: ['pile'] });
    expect(d.flights.every((f) => f.defer === undefined)).toBe(true);
  });
});
