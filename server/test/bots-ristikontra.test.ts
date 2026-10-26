import { describe, expect, it } from 'vitest';
import { defaultConfig, GAMES } from './botsupport.ts';
import { createBotPicker, createBotRandom } from '../src/bots.ts';

const game = GAMES.find((g) => g.id === 'ristikontra')!;

// Paikat 0+2 = tiimi 0, 1+3 = tiimi 1.
const T0_QUEEN = { winner: 0, cards: ['QS', '2H', '3H', '4H'] };
const T1_QUEEN = { winner: 1, cards: ['QC', '2D', '3D', '4D'] };

function mk(over: Record<string, unknown>): any {
  const s0: any = game.init(defaultConfig(game.configSchema), 4, 1);
  return { ...s0, deck: [], trick: [], turn: 3, streak: { rank: 0, count: 0 }, tricks: [], ...over };
}

function picks(state: any, seat: number): Set<string> {
  const out = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const mv: any = createBotPicker(createBotRandom(seed))(game, state, seat)!;
    expect(game.legalMoves(state, seat)).toContainEqual(mv);
    out.add(mv.type === 'play' ? mv.cards[0] : mv.type);
  }
  return out;
}

const play = (player: number, card: string) => ({ player, card, fromDeck: false });

// Kaksi viimeistä tikkiä: jokaisella 2 korttia (tai 1 jo lyönyt). Molemmilla tiimeillä akka otettu.
const lateTricks = [T0_QUEEN, T1_QUEEN, { winner: 1, cards: ['KD', '6C', '7C', '8C'] }];

describe('ristikontran botti: punainen kurko loppupelissä', () => {
  it('tarkka bugitilanne: vastustaja voittamassa, kurko vs turha kortti -> ei kurkoa', () => {
    // Paikka 3 (tiimi 1) lyö viimeisenä; tiimi 0 (paikat 0,2) voittaa tikin (5S aloittaa, 5D vastaa).
    const state = mk({
      hands: [['9S'], ['4S'], ['3S'], ['KH', '2C']],
      trick: [play(0, '5S'), play(1, '7D'), play(2, '5D')],
      tricks: lateTricks,
    });
    expect([...picks(state, 3)]).toEqual(['2C']);
  });

  it('oman tiimin voittavassa tikissä kurkon saa (ja kannattaa) lyödä', () => {
    // 7S aloittaa, paikka 1 (tiimi 1) lyö 7D ja voittaa; paikka 3 on viimeinen.
    const state = mk({
      hands: [['9S'], ['4S'], ['3S'], ['KH', '2C']],
      trick: [play(0, '7S'), play(1, '7D'), play(2, '4C')],
      tricks: lateTricks,
    });
    expect([...picks(state, 3)]).toEqual(['KH']);
  });

  it('ainoa laillinen kortti lyödään vaikka se olisi kurko', () => {
    const state = mk({
      hands: [['9S'], ['4S'], ['3S'], ['KH']],
      trick: [play(0, '5S'), play(1, '7D'), play(2, '5D')],
      tricks: lateTricks,
    });
    expect([...picks(state, 3)]).toEqual(['KH']);
  });

  it('kurkoa ei anneta vastustajalle, kun botti ei ole viimeinen eikä voitto ole varma', () => {
    // Paikka 1 lyö toisena; vastustaja (paikka 0) johtaa 5S:llä. Näkemättömiä vitosia on, joten voitto on epävarma.
    const state = mk({
      hands: [['9S'], ['KH', '2C'], ['3S'], ['4S']],
      trick: [play(0, '5S')],
      tricks: lateTricks,
      turn: 1,
    });
    expect([...picks(state, 1)]).toEqual(['2C']);
  });
});

describe('ristikontran botti: pistekorttien suojaus ennen kuin molemmat tiimit ovat ottaneet akan', () => {
  it('vastustaja voittaa: A/10 pysyy kädessä, lyödään halvempi', () => {
    const state = mk({
      hands: [['9S'], ['4S'], ['3S'], ['AS', 'TD', '3C']],
      trick: [play(0, '5S'), play(1, '7D'), play(2, '5D')],
      tricks: [T0_QUEEN],
    });
    expect([...picks(state, 3)]).toEqual(['3C']);
  });

  it('voittaja epävarma: ei lyödä A/10', () => {
    const state = mk({
      hands: [['9S', '8S'], ['AS', '3C'], ['3S', '2S'], ['4S', '5H']],
      trick: [play(0, '5S')],
      turn: 1,
    });
    expect([...picks(state, 1)]).toEqual(['3C']);
  });

  it('oma tiimi voittaa varmasti: A/10 saa lyödä', () => {
    const state = mk({
      hands: [['9S'], ['4S'], ['3S'], ['AS', '3C']],
      trick: [play(0, '7S'), play(1, '7D'), play(2, '4C')],
      tricks: [T0_QUEEN],
    });
    expect([...picks(state, 3)]).toEqual(['AS']);
  });

  it('jos kaikki kortit ovat pistekortteja, lyödään halvin', () => {
    const state = mk({
      hands: [['9S'], ['4S'], ['3S'], ['AS', 'TD']],
      trick: [play(0, '5S'), play(1, '7D'), play(2, '5D')],
    });
    expect([...picks(state, 3)]).toEqual(['TD']);
  });

  it('molemmilla tiimeillä akka: suojaus ei rajoita, A voi lähteä', () => {
    const state = mk({
      hands: [['9S'], ['4S'], ['3S'], ['AS', '3C']],
      trick: [play(0, '5S'), play(1, '7D'), play(2, '5D')],
      tricks: [T0_QUEEN, T1_QUEEN],
    });
    expect(picks(state, 3).has('AS')).toBe(true);
  });
});

describe('ristikontran botti: pelaa loppuun ja valitsee aina laillisen', () => {
  it('50 peliä', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const pick = createBotPicker(createBotRandom(seed));
      let state: any = game.init(defaultConfig(game.configSchema), 4, seed);
      let n = 0;
      while (state.phase === 'playing' && n++ < 5000) {
        const seat = game.activePlayers(state)[0];
        const mv = pick(game, state, seat)!;
        expect(game.legalMoves(state, seat)).toContainEqual(mv);
        state = game.apply(state, seat, mv).state;
      }
      expect(state.phase).toBe('finished');
    }
  });
});
