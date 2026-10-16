import { describe, expect, it } from 'vitest';
import { defaultConfig, GAMES, newSeedForTest } from './botsupport.ts';
import { createBotPicker, createBotRandom, lieProbability } from '../src/bots.ts';
import { GameSession } from '../src/session.ts';
import { silentLogger } from '../src/errors.ts';
import type { GameRow, Store } from '../src/store.ts';

describe('botti', () => {
  for (const game of GAMES) {
    it(`pelaa ${game.id}n loppuun laillisilla siirroilla`, () => {
      const pick = createBotPicker(createBotRandom(42));
      const n = Math.min(Math.max(game.minPlayers, 3), game.maxPlayers);
      let state = game.init(defaultConfig(game.configSchema), n, newSeedForTest());
      let moves = 0;
      while (state.phase === 'playing' && moves < 20000) {
        const seat = game.activePlayers(state)[0];
        const move = pick(game, state, seat)!;
        expect(game.legalMoves(state, seat)).toContainEqual(move);
        state = game.apply(state, seat, move).state;
        moves++;
      }
      expect(state.phase).toBe('finished');
    });
  }
});

describe('botti: laistokasinon pakollinen Q+A-otto K:lla', () => {
  it('valitsee kaikilla siemenillä enginen laillisen oton eikä laitonta pöytäystä', () => {
    const game = GAMES.find((g) => g.id === 'laistokasino')!;
    const base: any = game.init(defaultConfig(game.configSchema), 2, 1);
    const state = {
      ...base,
      hands: [['KD'], ['3C']],
      table: ['QH', 'AD', '9C', 'TD', 'AC'],
      deck: ['2C'],
      current: 0,
    };

    for (let seed = 1; seed <= 50; seed++) {
      const move = createBotPicker(createBotRandom(seed))(game, state, 0)!;
      expect(game.legalMoves(state, 0)).toContainEqual(move);
      expect(move.type).toBe('capture');
      expect(move.cards).toEqual(['KD']);
      const take = (move as typeof move & { take?: string[] }).take;
      expect(take).toHaveLength(2);
      expect(take).toContain('QH');
      expect(take?.some((card) => card === 'AD' || card === 'AC')).toBe(true);
      expect(() => game.apply(state, 0, move)).not.toThrow();
    }

    expect(() => game.apply(state, 0, { type: 'trail', cards: ['KD'] })).toThrow();
  });
});

describe('botti: sama palvelin- ja engine-validointi kuin ihmisellä', () => {
  it('hylkää saman laittoman siirron illegal_move-virheenä kummaltakin', async () => {
    const module = GAMES.find((g) => g.id === 'laistokasino')!;
    const state = module.init(defaultConfig(module.configSchema), 2, 1);
    const illegal = { type: 'trail', cards: ['XX'] };
    const game: GameRow = {
      id: 'bot-validation', tableId: 'table', seed: '1', engineVersion: '1',
      startedAt: new Date(0).toISOString(), endedAt: null, result: null,
    };
    const session = () => new GameSession({
      store: {} as Store,
      module,
      config: state.config,
      game,
      state,
      seq: 0,
      hooks: { send() {}, onTurnChanged() {}, currentDeadline: () => null, onOver() {} },
      pickBot: () => illegal,
      now: () => 0,
      logger: silentLogger,
    });

    const bot = session();
    await expect(bot.botMove(state.current)).rejects.toMatchObject({ code: 'illegal_move' });
    expect(bot.seq).toBe(0);
    expect(bot.state).toBe(state);

    const human = session();
    await expect(human.applyMove(state.current, illegal, 0)).rejects.toMatchObject({ code: 'illegal_move' });
    expect(human.seq).toBe(0);
    expect(human.state).toBe(state);
  });
});

describe('botti: ristikontran kielletty punainen kurko', () => {
  it('botti ei koskaan valitse tryRedKing-siirtoa', () => {
    const game = GAMES.find((g) => g.id === 'ristikontra')!;
    const s0 = game.init(defaultConfig(game.configSchema), 4, 1);
    const state = {
      ...s0,
      hands: [['5S', '6S', '7S'], ['KD', '8S', '9S'], ['5D', '6D', '7D'], ['8D', '9D', 'TD']],
      deck: [], trick: [], turn: 1, streak: { rank: 0, count: 0 },
      tricks: [{ winner: 1, cards: ['KH', '2C', '3C', '4C'] }],
    };
    expect(game.legalMoves(state, 1).some((m: { type: string }) => m.type === 'tryRedKing')).toBe(true);
    for (let seed = 1; seed <= 300; seed++) {
      const pick = createBotPicker(createBotRandom(seed));
      expect(pick(game, state, 1)!.type).not.toBe('tryRedKing');
    }
  });

  it('ristikontra pelataan loppuun botilla monella siemenellä', () => {
    const game = GAMES.find((g) => g.id === 'ristikontra')!;
    for (let seed = 1; seed <= 50; seed++) {
      const pick = createBotPicker(createBotRandom(seed));
      let state = game.init(defaultConfig(game.configSchema), 4, seed);
      let n = 0;
      while (state.phase === 'playing' && n++ < 5000) {
        const seat = game.activePlayers(state)[0];
        const mv = pick(game, state, seat)!;
        expect(mv.type).not.toBe('tryRedKing');
        state = game.apply(state, seat, mv).state;
      }
      expect(state.phase).toBe('finished');
    }
  });
});

describe('botti: paskahousun livelock-regressio', () => {
  // Ennen kakkosketjun korjausta ~1/4 siemenistä (3 pelaajaa, ruotsalainen) ei päättynyt 400 000 siirrossakaan.
  for (const [name, cfg] of [['ruotsalainen', { faceDownTableCards: true }], ['oletus', {}], ['valepaska', { bluffMode: 'valepaska' }]] as const) {
    it(`paskahousu (${name}) päättyy kohtuullisessa siirtomäärässä kiinteillä siemenillä`, () => {
      const game = GAMES.find((g) => g.id === 'paskahousu')!;
      for (const seed of [4, 70, 82, 10, 47]) {
        const pick = createBotPicker(createBotRandom(seed));
        let state = game.init({ ...defaultConfig(game.configSchema), ...cfg }, 3, seed);
        let moves = 0;
        while (state.phase === 'playing' && moves < 5000) {
          state = game.apply(state, state.current, pick(game, state, state.current)!).state;
          moves++;
        }
        expect(state.phase, `siemen ${seed}`).toBe('finished');
      }
    });
  }
});

describe('botti: paskahousun voittava siirto', () => {
  const game = GAMES.find((g) => g.id === 'paskahousu')!;

  function stateWithWinningHand(hand: string[], pile: string[]) {
    const base: any = game.init(defaultConfig(game.configSchema), 3, 1);
    return {
      ...base,
      hands: [hand, ['QH', 'KH'], ['QD', 'KD']],
      deck: [],
      pile,
      removed: [],
      current: 0,
      out: [false, false, false],
      finishOrder: [],
      starter: null,
      starterAnnounced: true,
    };
  }

  it('lyö viimeisen mustan kakkosen mustan kakkosen päälle jokaisella siemenellä', () => {
    const state = stateWithWinningHand(['2C'], ['2S']);
    expect(game.legalMoves(state, 0)).toEqual(expect.arrayContaining([
      { type: 'play', cards: ['2C'] },
      { type: 'pickUp' },
    ]));

    for (let seed = 1; seed <= 100; seed++) {
      const move = createBotPicker(createBotRandom(seed))(game, state, 0)!;
      expect(move, `siemen ${seed}`).toEqual({ type: 'play', cards: ['2C'] });
      expect((game.apply(state, 0, move).state as unknown as { out: boolean[] }).out[0], `siemen ${seed}`).toBe(true);
    }
  });

  it('valitsee kaikki loput kortit lyövän siirron satunnaistetuissa tiloissa ja siemenillä', () => {
    const ranks = ['3', '4', '5', '6', '7', '8', '9'];
    for (let seed = 1; seed <= 200; seed++) {
      const scenarioRandom = createBotRandom(seed * 7919);
      const topIndex = Math.floor(scenarioRandom() * (ranks.length - 1));
      const winningIndex = topIndex + Math.floor(scenarioRandom() * (ranks.length - topIndex));
      const count = 1 + Math.floor(scenarioRandom() * 3);
      const hand = ['H', 'S', 'D'].slice(0, count).map((suit) => `${ranks[winningIndex]}${suit}`);
      const state = stateWithWinningHand(hand, [`${ranks[topIndex]}C`]);

      const move = createBotPicker(createBotRandom(seed))(game, state, 0)!;
      expect(move.type, `siemen ${seed}`).toBe('play');
      expect([...(move.cards ?? [])].sort(), `siemen ${seed}`).toEqual([...hand].sort());
      expect((game.apply(state, 0, move).state as unknown as { out: boolean[] }).out[0], `siemen ${seed}`).toBe(true);
    }
  });
});

describe('botti: valepaska', () => {
  it('epäilee ja bluffaa pelin aikana ja pelaa loppuun usealla siemenellä ja pelaajamäärällä', () => {
    const game = GAMES.find((g) => g.id === 'paskahousu')!;
    let challenges = 0;
    let lies = 0;
    let truths = 0;
    for (const n of [2, 3, 5]) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const pick = createBotPicker(createBotRandom(seed));
        let state = game.init({ ...defaultConfig(game.configSchema), bluffMode: 'valepaska' }, n, seed);
        let moves = 0;
        while (state.phase === 'playing' && moves < 20000) {
          const seat = state.current;
          const move = pick(game, state, seat)!;
          const r = game.apply(state, seat, move);
          if (move.type === 'challenge') challenges++;
          for (const e of r.events) if (e.type === 'reveal') (e.lie ? lies++ : truths++);
          state = r.state;
          moves++;
        }
        expect(state.phase, `${n} pelaajaa, siemen ${seed}`).toBe('finished');
      }
    }
    expect(challenges).toBeGreaterThan(0);
    expect(lies).toBeGreaterThan(0);
    expect(truths).toBeGreaterThan(0);
  });
});

describe('botti: valepaskan epäilyheuristiikka (vuoron ulkopuolinen botti)', () => {
  const game = GAMES.find((g) => g.id === 'paskahousu')!;
  // Pelaaja 0 on lyönyt `count` korttia ilmoituksella `claim`; vuorossa 1; botti on paikka 2 (vuoron ulkopuolella).
  function scenario(claim: string, count: number, botHand: string[], layerHand = 4) {
    const base: any = game.init({ ...defaultConfig(game.configSchema), bluffMode: 'valepaska' }, 3, 7);
    const filler = ['3H', '4H', '5H', '6H', '8H', '9H', 'JH', 'QH'];
    const rank = 'A23456789TJQK'.indexOf(claim) + 1;
    return {
      ...base,
      current: 1,
      hands: [filler.slice(0, layerHand), filler.slice(0, 5), botHand],
      pile: Array.from({ length: count }, () => '2D'),
      claims: Array.from({ length: count }, () => rank),
      lastPlay: { player: 0, count },
      burnPending: false,
      pendingOut: null,
    };
  }
  /** Epäilyjen osuus 1000 siemenellä (jokaisella oma botti-RNG). */
  function rate(state: any, seat = 2): number {
    let n = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const pick = createBotPicker(createBotRandom(seed));
      const m = pick(game, state, seat);
      if (m && m.type === 'challenge') n++;
    }
    return n / 1000;
  }

  it('varmasti mahdoton ilmoitus epäillään aina', () => {
    expect(rate(scenario('7', 1, ['7C', '7D', '7H', '7S', '3C']))).toBe(1);
    expect(rate(scenario('7', 2, ['7C', '7D', '7H', '3C', 'KC']))).toBe(1); // 3 + 2 > 4
  });

  it('uskottavaa ilmoitusta epäillään harvoin', () => {
    const r = rate(scenario('7', 1, ['3C', '4D', '5S', '9C', 'KC']));
    expect(r).toBeGreaterThan(0);
    expect(r).toBeLessThan(0.1);
  });

  it('epäilyttävää ilmoitusta (harvinainen arvo, useita kortteja) epäillään usein mutta ei aina', () => {
    const r = rate(scenario('7', 2, ['7C', '7D', '4C', '5S', 'KC']));
    expect(r).toBeGreaterThan(0.25);
    expect(r).toBeLessThan(0.9);
  });

  it('epäilyttävämpi ilmoitus epäillään useammin kuin uskottava', () => {
    expect(rate(scenario('7', 2, ['7C', '7D', '4C', '5S', 'KC']))).toBeGreaterThan(rate(scenario('7', 1, ['3C', '4D', '5S', '9C', 'KC'])));
  });

  it('lieProbability: uskottava < 0,3, mahdoton = 1, erittäin epätodennäköinen > 0,7', () => {
    expect(lieProbability({ ownOfRank: 0, claimCount: 1, handOfPlayer: 6, copies: 4, deckTotal: 52, ownHand: 5 })).toBeLessThan(0.3);
    expect(lieProbability({ ownOfRank: 3, claimCount: 2, handOfPlayer: 6, copies: 4, deckTotal: 52, ownHand: 5 })).toBe(1);
    expect(lieProbability({ ownOfRank: 2, claimCount: 2, handOfPlayer: 6, copies: 4, deckTotal: 52, ownHand: 5 })).toBeGreaterThan(0.7);
  });

  it('vuorossa oleva botti epäilee kaatoilmoitusta joskus mutta ei useimmiten', () => {
    const r = rate({ ...scenario('T', 1, ['3C', '4D', '5S', '9C', 'KC']), current: 2, burnPending: true });
    expect(r).toBeGreaterThan(0);
    expect(r).toBeLessThan(0.4);
  });
});
