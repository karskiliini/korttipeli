// Tikkipelit (Ristikontra, Marjapussi, Ramina; 26.10.): jokainen tikin kortti lentää ensin pöytään (tikin paikalle), sitten keruu.
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '@korttipeli/engine';
import { CARD_FLIGHT_MS, TRICK_PAUSE_MS, deriveFlights } from '../src/game/flights.ts';
import type { FlightCtx } from '../src/game/flights.ts';

const derive = (game: string, events: GameEvent[], over: Partial<FlightCtx>) => deriveFlights(events, { game, mySeat: 0, numPlayers: 4, prev: null, pileIds: [], ...over });

const CARDS = ['6H', 'KS', 'AS', '9D'];
const plays = (order: number[]): GameEvent[] => order.map((player, i) => ({ type: 'play', player, card: CARDS[i] }) as GameEvent);
const ristikontra = (order: number[], winner: number): GameEvent[] => [...plays(order), { type: 'trickWon', player: winner, team: winner % 2, cards: CARDS, points: 5 } as GameEvent];
const marjapussi = (order: number[], winner: number): GameEvent[] => [...plays(order), { type: 'trick', winner, cards: CARDS } as GameEvent];
const ramina = (order: number[], winner: number): GameEvent[] => [...plays(order), { type: 'trickWon', player: winner, cards: CARDS } as GameEvent];

const GAMES = [
  ['ristikontra', ristikontra, ['trick', 'won0', 'won1']],
  ['marjapussi', marjapussi, ['trick', 'taken0', 'taken1']],
  ['ramina', ramina, ['trick', 'won']],
] as const;

describe('tikkipelit: jokainen tikin kortti lentää ensin pöytään, sitten keruu', () => {
  for (const [game, make, piles] of GAMES) {
    it(`${game}: jokainen oma paikka x aloittaja x ottaja: lähtö = käsi/istuin, määränpää = tikin paikka, perillä ennen keruuta`, () => {
      for (let mySeat = 0; mySeat < 4; mySeat++) {
        for (let first = 0; first < 4; first++) {
          for (let winner = 0; winner < 4; winner++) {
            const order = [0, 1, 2, 3].map((i) => (first + i) % 4);
            const d = derive(game, make(order, winner), { mySeat, pileIds: [...piles] });
            const where = `${game} oma ${mySeat} aloittaja ${first} ottaja ${winner}`;
            order.forEach((player, i) => {
              const card = CARDS[i];
              const play = d.flights.find((f) => f.card === card && !f.flipToBack);
              const collect = d.flights.find((f) => f.card === card && f.flipToBack);
              expect(play, `${where} ${card} lyöntilento`).toBeDefined();
              expect(collect, `${where} ${card} keruulento`).toBeDefined();
              expect(play!.from, where).toMatchObject(player === mySeat ? { k: 'card', card } : { k: 'seat', seat: player });
              expect(play!.to, where).toMatchObject({ k: 'card', card, fallback: { k: 'pile', id: 'trick' } });
              expect(play!.delay + (play!.duration ?? CARD_FLIGHT_MS), where).toBeLessThanOrEqual(collect!.delay);
              // Pinojärjestys = lyöntijärjestys: lyöntikopion ja keruukopion pinotaso on kortin sija tikissä (uusin päällimmäisenä).
              expect(play!.z, `${where} ${card} lyönnin z`).toBe(i);
              expect(collect!.z, `${where} ${card} keruun z`).toBe(i);
            });
            const lastLand = Math.max(...d.flights.filter((f) => !f.flipToBack).map((f) => f.delay + (f.duration ?? CARD_FLIGHT_MS)));
            expect(Math.min(...d.flights.filter((f) => f.flipToBack).map((f) => f.delay)), where).toBeGreaterThanOrEqual(lastLand + TRICK_PAUSE_MS);
          }
        }
      }
    });
  }
});
