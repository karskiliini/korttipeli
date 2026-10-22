import { describe, expect, it } from 'vitest';
import { MAX_ACTIVE, arrivalKey, dealKind, frameHidden, mergeActive, pendingArrivals, shownCount } from '../src/game/useFlights.ts';
import type { Flight } from '../src/game/flights.ts';
import { flightSize } from '../src/game/flightDom.ts';

const fl = (to: Flight['to'], over: Partial<Flight> = {}): Pick<Flight, 'to' | 'card' | 'noArrival' | 'capturePhase'> => ({ card: null, to, ...over });

describe('F17: saapumislaskuri', () => {
  it('arrivalKey: pino, muu paikka; oma paikka, poisto ja showcase eivät vaikuta määrään', () => {
    expect(arrivalKey(fl({ k: 'pile', id: 'taken-1' }), 0)).toBe('taken-1');
    expect(arrivalKey(fl({ k: 'card', card: '2C', fallback: { k: 'pile', id: 'table' } }), 0)).toBe('table');
    expect(arrivalKey(fl({ k: 'seat', seat: 2 }), 0)).toBe('seat:2');
    expect(arrivalKey(fl({ k: 'seat', seat: 0 }), 0)).toBeNull();
    expect(arrivalKey(fl({ k: 'pile', id: 'removed' }), 0)).toBeNull();
    expect(arrivalKey(fl({ k: 'seatShow', seat: 1 }, { noArrival: true }), 0)).toBeNull();
    expect(arrivalKey(fl({ k: 'center' }), 0)).toBeNull();
  });
  it('pendingArrivals: vain näkymään kirjatut (counted) lennot; näytetty määrä = määrä - saapumatta', () => {
    const p = pendingArrivals([
      { arrival: 'taken-1', counted: true }, { arrival: 'taken-1', counted: true }, { arrival: 'taken-1', counted: true },
      { arrival: 'taken-1', counted: false }, { arrival: null, counted: true },
    ]);
    expect(p.get('taken-1')).toBe(3);
    expect(shownCount(5, p, 'taken-1')).toBe(2);
    expect(shownCount(2, p, 'taken-1')).toBe(0);
    expect(shownCount(7, p, 'muu')).toBe(7);
  });
});

describe('F20: lentojono', () => {
  it('rajan sisällä mikään lento ei katoa; ylityksessä pudotetaan vanhimmat', () => {
    expect(MAX_ACTIVE).toBeGreaterThan(80);
    const a = Array.from({ length: 100 }, (_, i) => i);
    expect(mergeActive(a, [100, 101])).toHaveLength(102);
    expect(mergeActive([1, 2, 3], [4, 5], 4)).toEqual([2, 3, 4, 5]);
  });
});

describe('F6: jaon laukaisu', () => {
  const base = { opening: false, eventCount: 0, game: 'kasino', seq: 5 };
  it('Uusi peli (finished -> playing) jakaa alusta; muuten kasvu; pöydän avaus seq 0:ssa jakaa', () => {
    expect(dealKind({ ...base, prior: { phase: 'finished' }, view: { phase: 'playing' }, seenBefore: true })).toBe('initial');
    expect(dealKind({ ...base, prior: { phase: 'playing' }, view: { phase: 'playing' }, seenBefore: true })).toBe('growth');
    expect(dealKind({ ...base, prior: { phase: 'finished' }, view: { phase: 'finished' }, seenBefore: true })).toBe('growth');
    expect(dealKind({ ...base, prior: null, view: { phase: 'playing' }, seenBefore: false, opening: true, seq: 0 })).toBe('initial');
    expect(dealKind({ ...base, prior: null, view: { phase: 'playing' }, seenBefore: false, opening: true, seq: 7 })).toBeNull();
    expect(dealKind({ ...base, prior: null, view: { phase: 'playing' }, seenBefore: false, opening: true, eventCount: 3, seq: 0 })).toBeNull();
    expect(dealKind({ ...base, prior: null, view: { phase: 'playing' }, seenBefore: false, opening: true, game: 'paskahousu', seq: 9 })).toBe('initial');
  });
});

describe('F25: lentokopion koko', () => {
  const card = (w: number) => ({ cx: 0, cy: 0, w, h: w * 1.4 });
  const blob = { cx: 0, cy: 0, w: 120, h: 40 };
  it('käyttää kohdekortin leveyttä ja skaalaa 1', () => {
    const s = flightSize(card(50), card(72));
    expect(s.w).toBe(72);
    expect(s.toScale).toBe(1);
    expect(s.fromScale).toBeCloseTo(50 / 72);
  });
  it('kohde ei kortti: lähteen leveys, muuten oletus 46', () => {
    expect(flightSize(card(60), blob).w).toBe(60);
    expect(flightSize(card(60), blob).toScale).toBe(0.85);
    expect(flightSize(blob, blob).w).toBe(46);
    expect(flightSize(blob, blob, 80).w).toBe(80);
  });
});

describe('frameHidden (composeFrame yhteisenä totuuden lähteenä)', () => {
  const z = (cards: string[]) => ({ cards, count: cards.length });
  it('piilottaa saapuvan kortin uid:llä pinossa ja kädessä, kunnes lento on laskeutunut', () => {
    const zones = { pile: z(['9S', '5H']), hand: z(['3C', '4D', '4D']) };
    const flying = [
      { card: '5H', hideAt: 'pile', landed: undefined },
      { card: '4D', hideAt: 'hand', landed: undefined },
    ];
    const h = frameHidden(zones, flying);
    expect([...(h.pile ?? [])]).toEqual(['5H#0']);
    expect([...(h.hand ?? [])]).toEqual(['4D#1']); // kahdella samalla kortilla vain uusin esiintymä
    // Laskeutunut lento ei enää piilota mitään (kohde näkyy samassa kuvassa kuin kopio).
    expect(frameHidden(zones, [{ ...flying[0], landed: true as const }, { ...flying[1], landed: true as const }])).toEqual({});
    // Kortti, jota vyöhykkeessä ei (vielä) ole, ei piilota mitään.
    expect(frameHidden({ pile: z(['9S']) }, [flying[0]])).toEqual({});
    // Lento ilman kohdekorttia (selkäpuoli) ei piilota.
    expect(frameHidden(zones, [{ card: null, hideAt: null, landed: undefined }])).toEqual({});
  });
  it('kaksi samaa korttia lentää: molemmat esiintymät piilossa', () => {
    const h = frameHidden({ hand: z(['4D', '4D']) }, [{ card: '4D', hideAt: 'hand', landed: undefined }, { card: '4D', hideAt: 'hand', landed: undefined }]);
    expect([...(h.hand ?? [])].sort()).toEqual(['4D#0', '4D#1']);
  });
});
