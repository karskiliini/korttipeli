import { describe, expect, it } from 'vitest';
import { BURN_FLIGHT_DELAY_MS, BURN_HOLD_MS, burnHoldFrom, burnRemovedHoldMs, pickUpHoldFrom, removedShownCount } from '../src/game/burn.ts';
import { deriveFlights } from '../src/game/flights.ts';
import type { Flight } from '../src/game/flights.ts';

describe('kaadon pidätys', () => {
  it('kaatokortti lisätään edellisen pinon päälle', () => {
    const h = burnHoldFrom([{ type: 'play', player: 1, cards: ['TH'] }, { type: 'burn', player: 1, count: 3 }], ['4H', '6H'], 7);
    expect(h).toEqual({ n: 7, cards: ['4H', '6H', 'TH'], count: 3 });
  });
  it('neljän samanarvoisen kaato: kaikki neljä näkyvät', () => {
    const h = burnHoldFrom([{ type: 'play', player: 0, cards: ['7S', '7D'] }, { type: 'burn', player: 0, count: 4 }], ['7H', '7C'], 1);
    expect(h?.cards).toHaveLength(4);
  });
  it('piilotetut kortit (määrä ei täsmää): vain määrä', () => {
    const h = burnHoldFrom([{ type: 'play', player: 0, count: 1, faceDown: true }, { type: 'burn', player: 0, count: 5 }], [], 1);
    expect(h).toEqual({ n: 1, cards: [], count: 5 });
  });
  it('ei kaatoa -> null', () => {
    expect(burnHoldFrom([{ type: 'play', player: 0, cards: ['7S'] }], [], 1)).toBeNull();
  });
  it('kaadon poistolennot viivästetään pidätyksen verran', () => {
    const d = deriveFlights([{ type: 'burn', player: 1, count: 2 }], { game: 'paskahousu', mySeat: 0, numPlayers: 3, prev: null, pileIds: ['pile', 'removed'] });
    expect(d.flights).toHaveLength(2);
    expect(d.flights.every((f) => f.defer === BURN_FLIGHT_DELAY_MS)).toBe(true);
    expect(BURN_FLIGHT_DELAY_MS).toBeGreaterThan(BURN_HOLD_MS);
  });
  it('poistopakan näytetty määrä on kaatoa edeltävä, kunnes kortit ovat laskeutuneet', () => {
    expect(removedShownCount(4, 0)).toBe(0); // näkymä jo päivittynyt: pino 4, poisto 0
    expect(removedShownCount(7, 3)).toBe(3);
    expect(removedShownCount(3, 3)).toBe(3); // näkymä ei vielä päivittynyt
    expect(removedShownCount(4, null)).toBe(4); // laskeutumisen jälkeen todellinen
  });
  it('poistomäärän pidätys kestää lennon yli, Reduce Motionissa vain pidätyksen', () => {
    expect(burnRemovedHoldMs(4, true)).toBe(BURN_HOLD_MS);
    expect(burnRemovedHoldMs(4, false)).toBeGreaterThan(BURN_FLIGHT_DELAY_MS + 520);
  });
});

describe('kaato ja nosto alkavat vasta kun lyöty kortti on laskeutunut (SPEC 22.10.)', () => {
  const ctx = (mySeat: number) => ({ game: 'paskahousu', mySeat, numPlayers: 3, prev: null, pileIds: ['deck', 'pile', 'removed'] });
  const end = (f: Flight): number => f.delay + (f.defer ?? 0) + (f.duration ?? 520) + (f.linger ?? 0);
  const landing = (flights: Flight[], card: string): number => Math.max(...flights.filter((f) => f.card === card).map(end));

  // Ässä ja kymppi kaatavat; lyöjä on joko muu pelaaja (käännä-suurenna-tauko-lento) tai minä (suora lento).
  it.each([['AS', 1], ['TH', 1], ['AS', 0], ['TH', 0]])('%s pelaajalta %i: kaatolennot alkavat vasta kortin laskeuduttua ja nosto pakasta vasta kaadon jälkeen', (card, player) => {
    const events = [
      { type: 'play', player, cards: [card] },
      { type: 'burn', player, count: 3 },
      { type: 'drawn', player: 0, cards: ['5C'] },
    ];
    const d = deriveFlights(events, ctx(0));
    const land = landing(d.flights, card);
    const burns = d.flights.filter((f) => f.card === null && f.to.k === 'pile' && f.to.id === 'removed');
    expect(burns).toHaveLength(3);
    for (const b of burns) expect(b.delay + (b.defer ?? 0)).toBeGreaterThanOrEqual(land + BURN_FLIGHT_DELAY_MS);
    const burnEnd = Math.max(...burns.map(end));
    const draws = d.flights.filter((f) => f.card === '5C');
    for (const f of draws) expect(f.delay).toBeGreaterThanOrEqual(burnEnd);
    // Muun pelaajan lyönnissä pysähdys (suurennus) kuuluu laskeutumiseen.
    const f = d.flights.find((x) => x.card === card)!;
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
