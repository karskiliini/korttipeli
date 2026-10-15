import { describe, expect, it } from 'vitest';
import { BURN_FLIGHT_DELAY_MS, BURN_HOLD_MS, burnHoldFrom, burnRemovedHoldMs, removedShownCount } from '../src/game/burn.ts';
import { deriveFlights } from '../src/game/flights.ts';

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
