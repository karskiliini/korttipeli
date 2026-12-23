import { describe, expect, it } from 'vitest';
import type { BaseMove } from '@korttipeli/engine';
import { defaultConfig, GAMES } from './botsupport.ts';
import { createBotPicker, createBotRandom } from '../src/bots.ts';
import { forcedDelayMs, forcedMoveOf, FORCED_MOVE_DELAY_MS, NEXT_HAND_DELAY_MS } from '../src/forcedmove.ts';
import { guest, startServer, TestClient } from './helpers.ts';

const game = GAMES.find((g) => g.id === 'tractor')!;
const config = (over: object = {}) => ({ ...defaultConfig(game.configSchema), ...over });

/** Pelitilanne: taso 2, valtti pata, pelinviejä joukkue 0. */
function mk(over: Record<string, unknown>): any {
  return { ...game.init(config(), 4, 1), stage: 'play', trump: 'S', starter: 0, declarerTeam: 0, kitty: [], trick: [], ...over };
}

function pick(state: any, seat: number, seed = 1): BaseMove {
  const move = createBotPicker(createBotRandom(seed))(game, state, seat)!;
  expect(() => game.apply(state, seat, move)).not.toThrow();
  return move;
}

/** Sama valinta usealla siemenellä: satunnaisuus ei saa muuttaa selvää ratkaisua. */
function always(state: any, seat: number): BaseMove {
  const first = pick(state, seat);
  for (let seed = 2; seed <= 12; seed++) expect(pick(state, seat, seed)).toEqual(first);
  return first;
}

function playOut(cfg: object, seed: number): { state: any; stages: Set<string>; moves: number } {
  const picker = createBotPicker(createBotRandom(seed));
  let state: any = game.init(cfg, 4, seed);
  const stages = new Set<string>();
  let moves = 0;
  while (state.phase === 'playing' && moves < 20000) {
    stages.add(state.stage);
    const seat = game.activePlayers(state)[0];
    state = game.apply(state, seat, picker(game, state, seat)!).state;
    moves++;
  }
  return { state, stages, moves };
}

describe('tractorin botti: kokonaiset pelit', () => {
  it('neljä bottia pelaa yhden jaon loppuun', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { state, stages } = playOut(config({ matchMode: 'single' }), seed);
      expect(state.phase, `siemen ${seed}`).toBe('finished');
      expect([...stages]).toEqual(expect.arrayContaining(['declare', 'bury', 'play']));
      expect(state.lastHand.kitty).toHaveLength(8);
    }
  });

  it('usean jaon ottelu päättyy ja kulkee jakojen välivaiheen kautta', () => {
    const { state, stages } = playOut(config({ startLevel: 12 }), 7);
    expect(state.phase).toBe('finished');
    expect(stages).toContain('handOver');
  });
});

describe('tractorin botti: valinnat', () => {
  it('ilmoittaa pitkän valtin ja passaa heikolla', () => {
    const base = { stage: 'declare', trump: null, starter: null, declarerTeam: null, turn: 0 };
    const long = ['2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', 'JS', 'QS', '3H', '4H', '6D'];
    expect(always(mk({ ...base, hands: [long, [], [], []] }), 0)).toEqual({ type: 'declare', cards: ['2S'] });
    const weak = ['2S', '3S', '3H', '4H', '6H', '7H', '6D', '7D', '8D', '9C', 'JC'];
    expect(always(mk({ ...base, hands: [weak, [], [], []] }), 0)).toEqual({ type: 'pass' });
  });

  it('hautaa pienet pisteettömät sivukortit, pitää valtit, ässät ja parit', () => {
    const low = ['3C', '4C', '6C', '7C', '3D', '4D', '6D', '7D'];
    const keep = ['AH', 'KH', 'KH', '9H', '9H', 'TC', '3S', '4S', '5S', '2H', 'XB', 'XR'];
    const move = always(mk({ stage: 'bury', turn: 0, hands: [[...keep, ...low], [], [], []] }), 0);
    expect([...move.cards!].sort()).toEqual([...low].sort());
  });

  it('aloittaa sivumaan traktorilla eikä heitä epävarmaa yhdistelmää', () => {
    const hand = ['9H', '9H', 'TH', 'TH', '3C', '4D', '6D', '3S'];
    expect(always(mk({ turn: 0, hands: [hand, ['3H'], ['4H'], ['6H']] }), 0).cards).toEqual(['9H', '9H', 'TH', 'TH']);
  });

  it('antaa pisteet varmasti voittavalle parille, ei vastustajalle', () => {
    const hand = ['3H', 'KH', '7H'];
    const trick = (cards: string[]) => cards.map((c, player) => ({ player, cards: [c] }));
    // Paikka 3 lyö viimeisenä; pari on paikka 1.
    const partner = mk({ turn: 3, hands: [[], [], [], hand], trick: trick(['4H', 'AH', '6H']) });
    expect(always(partner, 3).cards).toEqual(['KH']);
    const opponent = mk({ turn: 3, hands: [[], [], [], hand], trick: trick(['AH', '4H', '6H']) });
    expect(always(opponent, 3).cards).toEqual(['3H']);
  });

  it('lyö valtilla, kun tikissä on pisteitä, mutta ei tyhjään tikkiin', () => {
    const hand = ['3S', '9S', '3C', '4D'];
    const trick = (cards: string[]) => cards.map((c, player) => ({ player, cards: [c] }));
    expect(always(mk({ turn: 3, hands: [[], [], [], hand], trick: trick(['KH', '4H', 'TH']) }), 3).cards).toEqual(['3S']);
    const empty = always(mk({ turn: 3, hands: [[], [], [], hand], trick: trick(['9H', '4H', '6H']) }), 3).cards!;
    expect(empty[0][1]).not.toBe('S');
  });

  it('valinta ei riipu muiden käsistä eikä haudatuista korteista', () => {
    const mine = ['3H', '9H', 'KH', '4S', '7C'];
    const trick = [{ player: 0, cards: ['TH'] }];
    const a = mk({ turn: 1, hands: [['AH'], mine, ['5H'], ['QH']], trick, kitty: ['3C', '4C', '6C', '7C', '3D', '4D', '6D', '7D'] });
    const b = mk({ turn: 1, hands: [['4C'], mine, ['XR'], ['3S']], trick, kitty: ['KC', 'KC', 'TD', 'TD', '5D', '5D', 'AH', 'AH'] });
    for (let seed = 1; seed <= 10; seed++) expect(pick(a, 1, seed)).toEqual(pick(b, 1, seed));
  });
});

describe('tractor: pakkosiirto ja aikakatkaisu', () => {
  it('jakojen välissä seuraava jako on pakkosiirto pidemmällä viiveellä; ainoaa passia ei automatisoida', () => {
    const over = mk({ stage: 'handOver', turn: 2, hands: [[], [], [], []] });
    expect(forcedMoveOf(game, over)).toEqual({ seat: 2, move: { type: 'nextHand' } });
    expect(forcedDelayMs('nextHand')).toBe(NEXT_HAND_DELAY_MS);
    expect(forcedDelayMs('draw')).toBe(FORCED_MOVE_DELAY_MS);
    const pass = mk({ stage: 'declare', trump: null, starter: null, declarerTeam: null, turn: 0, hands: [['3H'], [], [], []] });
    expect(game.legalMoves(pass, 0)).toEqual([{ type: 'pass' }]);
    expect(forcedMoveOf(game, pass)).toBeNull();
  });

  it('palvelin pelaa poissaolevan pelaajan siirrot aikakatkaisulla joka vaiheessa yhden jaon loppuun', async () => {
    const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await ca.request({
        type: 'table.create', gameType: 'tractor', variantConfig: { matchMode: 'single' }, seats: 4, visibility: 'public', turnTimeoutSec: 1, fillWithBots: true,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      const over = await ca.waitFor((m) => m.type === 'game.over', 30000);
      expect(over.result.winners).toHaveLength(2);
    } finally {
      await server.close();
    }
  }, 40000);
});
