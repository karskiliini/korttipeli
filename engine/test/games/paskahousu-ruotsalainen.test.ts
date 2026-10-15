import { describe, it, expect } from 'vitest';
import { standardDeck, sortCards, rankOf, suitOf } from '../../src/core/cards.ts';
import type { Card } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { checkInvariants, playRandomGame, runStandardPlayouts as runPlayouts } from '../../src/core/testing.ts';
import { IllegalMoveError } from '../../src/core/types.ts';
import { configSchema, paskahousu } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

// Ruotsalainen paskahousu (faceDownTableCards), käyttäjän säännöt 14.10.: ks. Tulkinnat engine/src/games/paskahousu.ts.

const cfg = (o: Partial<PaskahousuConfig> = {}): PaskahousuConfig =>
  resolveConfig<PaskahousuConfig>(configSchema, { faceDownTableCards: true, tableCardSwap: false, ...o });

interface Setup {
  config?: Partial<PaskahousuConfig>;
  hands: Card[][];
  pile?: Card[];
  tableUp?: (Card | null)[][];
  hidden?: (Card | null)[][];
  current?: number;
  dead?: boolean;
}

/** Käsin rakennettu tila: pakka tyhjä, käyttämättömät kortit poistettuihin. */
function setup(o: Setup): PaskahousuState {
  const base = paskahousu.init(cfg(o.config), o.hands.length, 1);
  const live = (xs?: (Card | null)[][]) => (xs ?? []).flat().filter((c): c is Card => c !== null);
  const used = [...o.hands.flat(), ...(o.pile ?? []), ...live(o.tableUp), ...live(o.hidden)];
  const rest = [...paskahousu.fullDeck(cfg(o.config), o.hands.length)];
  for (const c of used) rest.splice(rest.indexOf(c), 1);
  return {
    ...base,
    starter: null,
    starterAnnounced: true,
    hands: o.hands.map((h) => sortCards(h)),
    pile: [...(o.pile ?? [])],
    deck: [],
    removed: rest,
    current: o.current ?? 0,
    dead: o.dead ?? false,
    out: o.hands.map(() => false),
    tableUp: o.tableUp ?? o.hands.map(() => []),
    hidden: o.hidden ?? o.hands.map(() => []),
    swapping: false,
    swapReady: o.hands.map(() => false),
  };
}
void standardDeck;

const ok = (s: PaskahousuState, p: number, m: PaskahousuMove) => {
  const r = paskahousu.apply(s, p, m);
  checkInvariants(paskahousu, r.state);
  return r;
};
const bad = (s: PaskahousuState, p: number, m: PaskahousuMove) => expect(() => paskahousu.apply(s, p, m)).toThrow(IllegalMoveError);
const moves = (s: PaskahousuState, p = s.current) => paskahousu.legalMoves(s, p);
const tableMove = (...cards: Card[]): PaskahousuMove =>
  cards.length === 1 ? { type: 'playTable', card: cards[0] } : { type: 'playTable', tableCards: sortCards(cards) };
const cardsOfMove = (m: PaskahousuMove): Card[] =>
  m.type === 'play' ? m.cards : m.type === 'playTable' ? ('tableCards' in m ? m.tableCards : [m.card]) : [];
const sizes = (ms: PaskahousuMove[], type: 'play' | 'playTable'): number[] =>
  ms.filter((m) => m.type === type).map((m) => cardsOfMove(m).length);
const hasMove = (s: PaskahousuState, m: PaskahousuMove) => moves(s).some((x) => JSON.stringify(x) === JSON.stringify(m));

const other: Card[] = ['3C', '3D'];
/** Pelaajan 0 käsi tyhjä, pöytäkortit annettu, pakka tyhjä -> pöytävaihe. */
const tableSetup = (tableUp: Card[], o: Partial<Setup> = {}) =>
  setup({
    hands: [[], other],
    tableUp: [[...tableUp, ...Array<null>(3 - tableUp.length).fill(null)] as (Card | null)[], []],
    hidden: [[null, null, null], []],
    ...o,
  });

describe('ruotsalainen A1: piilokortit yksitellen', () => {
  it('piilokortit tarjotaan vain yksi paikka kerrallaan (playHidden { slot }), ei korttitietoa', () => {
    const s = setup({
      config: { multiCardMaxRank: 15 },
      hands: [[], other],
      tableUp: [[null, null, null], []],
      hidden: [['6H', '6S', '6D'], []],
    });
    expect(moves(s)).toEqual([
      { type: 'playHidden', slot: 0 },
      { type: 'playHidden', slot: 1 },
      { type: 'playHidden', slot: 2 },
    ]);
    const r = ok(s, 0, { type: 'playHidden', slot: 1 });
    expect(r.state.pile).toEqual(['6S']);
    expect(r.state.hidden[0]).toEqual(['6H', null, '6D']);
  });
});

describe('ruotsalainen A2: avoimet pöytäkortit useita kerralla', () => {
  it('samanarvoiset pöytäkortit voi lyödä yhdessä (multiCardMaxRank), kuten kädestä', () => {
    const s = tableSetup(['6H', '6S', '6D'], { config: { multiCardMaxRank: 9 }, pile: ['4C'] });
    expect(sizes(moves(s), 'playTable').sort()).toEqual([1, 1, 1, 2, 2, 2, 3]);
    expect(hasMove(s, tableMove('6H', '6S', '6D'))).toBe(true);
    const r = ok(s, 0, tableMove('6H', '6D'));
    expect(r.state.pile).toEqual(['4C', '6D', '6H']);
    expect(r.state.tableUp[0]).toEqual([null, '6S', null]);
    expect(r.events.find((e) => e.type === 'play')).toMatchObject({ player: 0, cards: ['6D', '6H'] });
    expect(r.state.current).toBe(1);
  });
  it('kaikki kolme: pöytä tyhjenee ja piilokortit tulevat seuraavaksi', () => {
    const s = tableSetup(['6H', '6S', '6D'], { config: { multiCardMaxRank: 9 }, pile: ['4C'], hidden: [['9H', '9S', '9D'], []] });
    const r = ok(s, 0, tableMove('6H', '6S', '6D'));
    expect(r.state.tableUp[0]).toEqual([null, null, null]);
    expect(r.state.out[0]).toBe(false);
    expect(moves(ok(r.state, 1, { type: 'pickUp' }).state, 0).every((m) => m.type === 'playHidden')).toBe(true);
  });
  it('multiCardMaxRank rajaa: rajalla 7 kahdeksikkoja ei lyödä yhdessä, seiskat kyllä', () => {
    expect(sizes(moves(tableSetup(['8H', '8S'], { config: { multiCardMaxRank: 7 }, pile: ['4C'] })), 'playTable')).toEqual([1, 1]);
    expect(sizes(moves(tableSetup(['8H', '8S'], { pile: ['4C'] })), 'playTable').sort()).toEqual([1, 1, 2]);
    expect(sizes(moves(tableSetup(['7H', '7S'], { config: { multiCardMaxRank: 7 }, pile: ['4C'] })), 'playTable').sort()).toEqual([1, 1, 2]);
    expect(sizes(moves(tableSetup(['8H', '8S'], { config: { multiCardMaxRank: 3 }, pile: ['4C'] })), 'playTable')).toEqual([1, 1]);
  });
  it('vain samanarvoisia: eriarvoiset pöytäkortit eivät käy pareina', () => {
    const s = tableSetup(['6H', '7S'], { pile: ['4C'] });
    bad(s, 0, tableMove('6H', '7S'));
    expect(sizes(moves(s), 'playTable')).toEqual([1, 1]);
  });
  it('pöytäkortin pitää sopia pinoon: ei lyöntiä pienemmän päälle', () => {
    const s = tableSetup(['6H', '6S'], { pile: ['9C'] });
    expect(moves(s).map((m) => m.type)).toEqual(['pickUp']);
    bad(s, 0, tableMove('6H', '6S'));
  });
  it('kovat kakkoset (hardTwo) pöydältä vain yksi kerrallaan, vaikka multiCardMaxRank ei rajaisi', () => {
    const s = tableSetup(['2S', '2C'], { config: { multiCardMaxRank: 15 }, pile: ['9C'] });
    expect(sizes(moves(s), 'playTable')).toEqual([1, 1]);
    bad(s, 0, tableMove('2S', '2C'));
  });
  it('nollaavat kakkoset (anyOnTwo) pöydältä vain yksi kerrallaan', () => {
    const s = tableSetup(['2S', '2C'], { config: { multiCardMaxRank: 15, anyOnTwo: true }, pile: ['9C'] });
    expect(sizes(moves(s), 'playTable')).toEqual([1, 1]);
  });
  it('ilman hardTwo:ta kakkonen on tavallinen kortti eikä rajoitus koske sitä', () => {
    const s = tableSetup(['2H', '2S'], { config: { multiCardMaxRank: 15, hardTwo: false }, pile: ['2C'] });
    expect(sizes(moves(s), 'playTable').sort()).toEqual([1, 1, 2]);
  });
  it('käsikortit ennen pöytäkortteja: pöytäkortteja ei tarjota kun kädessä on kortteja', () => {
    const s = setup({
      config: { multiCardMaxRank: 9 },
      hands: [['5C'], other],
      tableUp: [['6H', '6S', null], []],
      hidden: [[null, null, null], []],
      pile: ['4C'],
    });
    expect(moves(s).some((m) => m.type === 'playTable')).toBe(false);
  });
  it('kaksi pakkaa: kaksi samaa pöytäkorttia -> yksi single-siirto ja yksi pari, lyönti poistaa kappaleet', () => {
    const s = setup({
      config: { multiCardMaxRank: 9, twoDecks: true },
      hands: [[], other],
      tableUp: [['6H', '6H', null], []],
      hidden: [[null, null, null], []],
      pile: ['4C'],
    });
    expect(sizes(moves(s), 'playTable')).toEqual([1, 2]);
    const r = ok(s, 0, tableMove('6H', '6H'));
    expect(r.state.tableUp[0]).toEqual([null, null, null]);
    expect(r.state.pile).toEqual(['4C', '6H', '6H']);
  });
  it('moveLabel ja yhden kortin muoto säilyy entisenä', () => {
    expect(paskahousu.moveLabel!(tableMove('6H'))).toBe('Lyö pöytäkortti hertta-6');
    expect(paskahousu.moveLabel!(tableMove('6H', '6S'))).toContain('Lyö pöytäkortit');
    expect(tableMove('6H')).toEqual({ type: 'playTable', card: '6H' });
  });
});

describe('ruotsalainen A3: kaatokortit yksi kerrallaan (käsi ja pöytä)', () => {
  // kaatoSingle pois: testataan ruotsalaisen tilan alkuperäistä (14.10.) kaatokorttisääntöä.
  const burn = { multiCardMaxRank: 15, kaatoSingle: false, twoSingle: false, strictBurners: false };
  it('kaatava 10 (3–9:n päälle) kädestä vain yksin', () => {
    const s = setup({ config: burn, hands: [['TH', 'TS', '4C'], other], pile: ['5D'] });
    const plays = moves(s).filter((m) => m.type === 'play') as { cards: Card[] }[];
    expect(plays.filter((m) => m.cards.includes('TH') || m.cards.includes('TS')).every((m) => m.cards.length === 1)).toBe(true);
    bad(s, 0, { type: 'play', cards: ['TH', 'TS'] });
    expect(ok(s, 0, { type: 'play', cards: ['TH'] }).state.pile).toEqual([]);
  });
  it('kaatava 10 pöydältä vain yksin', () => {
    const s = tableSetup(['TH', 'TS'], { config: burn, pile: ['5D'] });
    expect(sizes(moves(s), 'playTable')).toEqual([1, 1]);
    bad(s, 0, tableMove('TH', 'TS'));
    const r = ok(s, 0, tableMove('TH'));
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(0);
  });
  it('kaatava ässä kuvakortin päällä vain yksin (käsi ja pöytä)', () => {
    const h = setup({ config: burn, hands: [['AH', 'AS'], other], pile: ['KD'] });
    expect(sizes(moves(h), 'play')).toEqual([1, 1]);
    const t = tableSetup(['AH', 'AS'], { config: burn, pile: ['KD'] });
    expect(sizes(moves(t), 'playTable')).toEqual([1, 1]);
  });
  it('tyhjään pöytään lyöty kaatokortti (kuollut kaato) vain yksin', () => {
    const h = setup({ config: burn, hands: [['TH', 'TS'], other] });
    expect(sizes(moves(h), 'play')).toEqual([1, 1]);
    const t = tableSetup(['AH', 'AS'], { config: burn });
    expect(sizes(moves(t), 'playTable')).toEqual([1, 1]);
  });
  it('10 tavallisena lyöntinä (10:n päälle) ei ole kaato: useita saa lyödä', () => {
    const h = setup({ config: burn, hands: [['TH', 'TS'], other], pile: ['TC'] });
    expect(sizes(moves(h), 'play').sort()).toEqual([1, 1, 2]);
    const t = tableSetup(['TH', 'TS'], { config: burn, pile: ['TC'] });
    expect(sizes(moves(t), 'playTable').sort()).toEqual([1, 1, 2]);
    expect(ok(t, 0, tableMove('TH', 'TS')).state.pile).toEqual(['TC', 'TH', 'TS']);
  });
  it('ässä 3–9:n päälle ei kaada: ässiä saa lyödä useita; aceIsHigh14: ässä on tavallinen', () => {
    expect(sizes(moves(setup({ config: burn, hands: [['AH', 'AS'], other], pile: ['5D'] })), 'play').sort()).toEqual([1, 1, 2]);
    expect(sizes(moves(setup({ config: { ...burn, aceIsHigh14: true }, hands: [['AH', 'AS'], other], pile: ['KD'] })), 'play').sort()).toEqual([1, 1, 2]);
    // aceIsHigh14: 10 kaataa aina -> yksin
    expect(sizes(moves(setup({ config: { ...burn, aceIsHigh14: true }, hands: [['TH', 'TS'], other], pile: ['KD'] })), 'play')).toEqual([1, 1]);
  });
  it('muut samanarvoiset kortit (ei kaataja) lyödään edelleen useana kädestä', () => {
    const s = setup({ config: burn, hands: [['8H', '8S', '8D'], other], pile: ['5D'] });
    expect(sizes(moves(s), 'play').sort()).toEqual([1, 1, 1, 2, 2, 2, 3]);
  });
  it('peruspeli (ei faceDownTableCards) ennallaan: kaatajat saa lyödä useana', () => {
    const s = setup({ config: { faceDownTableCards: false, multiCardMaxRank: 15, kaatoSingle: false }, hands: [['TH', 'TS'], other], pile: ['5D'] });
    expect(sizes(moves(s), 'play').sort()).toEqual([1, 1, 2]);
    const d = setup({ config: { faceDownTableCards: false, multiCardMaxRank: 15, kaatoSingle: false }, hands: [['TH', 'TS'], other] });
    expect(sizes(moves(d), 'play').sort()).toEqual([1, 1, 2]);
  });
});

describe('ruotsalainen A4: tyhjään pöytään lyöty kaatokortti -> seuraava nostaa ja menettää vuoronsa', () => {
  const three: Card[] = ['3C', '3D'];
  const nextMustPick = (s: PaskahousuState, next: number, after: number) => {
    expect(s.dead).toBe(true);
    expect(s.current).toBe(next);
    expect(moves(s)).toEqual([{ type: 'pickUp' }]);
    const r = ok(s, next, { type: 'pickUp' });
    expect(r.state.dead).toBe(false);
    expect(r.state.pile).toEqual([]);
    expect(r.state.current).toBe(after);
    expect(r.state.hands[next].length).toBeGreaterThan(s.hands[next].length);
    expect(r.events.find((e) => e.type === 'pickUp')).toMatchObject({ player: next });
    return r.state;
  };
  it('kädestä lyötynä', () => {
    const s = ok(setup({ hands: [['TH', '4C'], [...three, '5H'], ['6C', '7C']] }), 0, { type: 'play', cards: ['TH'] }).state;
    const after = nextMustPick(s, 1, 2);
    expect(after.hands[1]).toContain('TH');
  });
  it('ässä kädestä tyhjään pöytään', () => {
    const s = ok(setup({ hands: [['AH', '4C'], [...three, '5H'], ['6C', '7C']] }), 0, { type: 'play', cards: ['AH'] }).state;
    nextMustPick(s, 1, 2);
  });
  it('pöytäkortista lyötynä', () => {
    const base = setup({
      hands: [[], [...three, '5H'], ['6C', '7C']],
      tableUp: [['TH', '8S', null], [], []],
      hidden: [[null, null, '9D'], [], []],
    });
    const s = ok(base, 0, tableMove('TH')).state;
    nextMustPick(s, 1, 2);
  });
  it('piilokortista lyötynä', () => {
    const base = setup({
      hands: [[], [...three, '5H'], ['6C', '7C']],
      tableUp: [[null, null, null], [], []],
      hidden: [['TH', '9D', null], [], []],
    });
    const rev = ok(base, 0, { type: 'playHidden', slot: 0 });
    expect(rev.events.find((e) => e.type === 'reveal')).toMatchObject({ player: 0, card: 'TH', hidden: true });
    const after = nextMustPick(rev.state, 1, 2);
    expect(after.hands[1]).toContain('TH');
    expect(after.hidden[0]).toEqual([null, '9D', null]);
  });
  it('kaatokortti viimeisenä korttina: lyöjä pääsee ulos, seuraava silti nostaa', () => {
    const base = setup({
      hands: [[], [...three, '5H'], ['6C', '7C']],
      tableUp: [[null, null, null], [], []],
      hidden: [['AH', null, null], [], []],
    });
    const r = ok(base, 0, { type: 'playHidden', slot: 0 });
    expect(r.state.out[0]).toBe(true);
    expect(r.state.dead).toBe(true);
    expect(moves(r.state)).toEqual([{ type: 'pickUp' }]);
  });
  it('kuolleen pinon päällä ei voi lyödä kädestä, pöydältä eikä piilosta', () => {
    const s = setup({
      hands: [['9C'], three],
      tableUp: [['KS', null, null], []],
      hidden: [[null, '4H', null], []],
      pile: ['TC'],
      dead: true,
    });
    expect(moves(s)).toEqual([{ type: 'pickUp' }]);
    bad(s, 0, { type: 'play', cards: ['9C'] });
    bad(s, 0, tableMove('KS'));
    bad(s, 0, { type: 'playHidden', slot: 1 });
  });
  it('sokkona kaatavaksi osuva 10 muun kortin päälle kaataa ja lyöjä jatkaa', () => {
    const base = setup({
      hands: [[], three],
      tableUp: [[null, null, null], []],
      hidden: [['TH', '9D', null], []],
      pile: ['5C'],
    });
    const r = ok(base, 0, { type: 'playHidden', slot: 0 });
    expect(r.state.pile).toEqual([]);
    expect(r.state.removed).toContain('TH');
    expect(r.state.current).toBe(0);
  });
});

describe('ruotsalainen: satunnaispelit ja invariantit', () => {
  const variants: [string, Partial<PaskahousuConfig>, number[]][] = [
    ['oletus', {}, [2, 3, 4]],
    ['monet kortit ilman rajaa', { multiCardMaxRank: 15 }, [2, 3, 4]],
    ['rajaus 9, 6 korttia', { multiCardMaxRank: 9, handSize: 6 }, [2, 3, 4]],
    ['anyOnTwo + neljä samaa', { multiCardMaxRank: 15, anyOnTwo: true, fourOfKindBurns: true }, [3, 4]],
    ['pehmeä kakkonen', { multiCardMaxRank: 15, hardTwo: false }, [2, 3]],
    ['ässä ylin', { multiCardMaxRank: 15, aceIsHigh14: true }, [2, 4]],
    ['kaksi pakkaa, 5–8 pelaajaa', { multiCardMaxRank: 15, twoDecks: true }, [5, 8]],
  ];
  const choose = (ms: PaskahousuMove[], pick: (n: number) => number): PaskahousuMove => {
    const ready = ms.find((m) => m.type === 'ready');
    if (ready) return ready;
    const others = ms.filter((m) => m.type !== 'pickUp');
    if (others.length > 0 && pick(12) !== 0) return pick(3) !== 0 ? others[0] : others[pick(others.length)];
    return ms[pick(ms.length)];
  };
  for (const [name, o, counts] of variants) {
    it(`pelataan loppuun, korttien säilyvyys ja säännöt joka siirrolla: ${name}`, () => {
      for (const n of counts) {
        for (let seed = 1; seed <= 6; seed++) {
          const c = cfg({ ...o, tableCardSwap: seed % 2 === 0 });
          const res = playRandomGame(paskahousu, c, n, seed, { choose: choose as never });
          // Toisto: jokaisessa tilassa jokainen laillinen monikorttisiirto noudattaa A2/A3-rajoituksia.
          let s = paskahousu.init(c, n, seed);
          for (const { player, move } of res.moves) {
            for (const m of paskahousu.legalMoves(s, player)) {
              const cards = cardsOfMove(m);
              if (cards.length < 2) continue;
              expect(new Set(cards.map(rankOf)).size).toBe(1);
              // Monikorttisiirto ei koskaan ole kaato eikä kuollut kaato (paitsi neljän samaa -kaato).
              const r = paskahousu.apply(s, player, m);
              const burned = r.events.some((e) => e.type === 'burn') && !c.fourOfKindBurns;
              expect(burned || r.state.dead).toBe(false);
              if (m.type === 'playTable' && rankOf(cards[0]) === 2 && (!c.redTwoOrdinary || 'SC'.includes(suitOf(cards[0])))) expect(c.hardTwo || c.anyOnTwo).toBe(false);
            }
            s = paskahousu.apply(s, player, move as PaskahousuMove).state;
          }
          expect(s.phase).toBe('finished');
        }
      }
    }, 120000);
  }
  it('standardiharness (replay-determinismi) ruotsalaisella ja moninkertaisilla pöytäkorteilla', () => {
    runPlayouts(paskahousu, cfg({ multiCardMaxRank: 15 }), [2, 3, 4], 8, { choose: choose as never });
  }, 60000);
});

describe('ruotsalainen 15.10.: uudet oletukset pöydällä', () => {
  it('oletuksella K asti useita, 10 ja kaatokortti-ässä aina yksin (myös tavallisena lyöntinä)', () => {
    expect(sizes(moves(tableSetup(['9H', '9S', '9D'], { pile: ['4C'] })), 'playTable').sort()).toEqual([1, 1, 1, 2, 2, 2, 3]);
    expect(sizes(moves(tableSetup(['TH', 'TS'], { config: { strictBurners: false }, pile: ['TC'] })), 'playTable')).toEqual([1, 1]);
    expect(sizes(moves(tableSetup(['AH', 'AS'], { config: { strictBurners: false }, pile: ['5D'] })), 'playTable')).toEqual([1, 1]);
  });
  it('kovat kakkoset pöydältä yksitellen riippumatta twoSingle-asetuksesta', () => {
    const base = { config: { multiCardMaxRank: 15 }, pile: ['9C'] as Card[] };
    expect(sizes(moves(tableSetup(['2S', '2C'], base)), 'playTable')).toEqual([1, 1]);
    expect(sizes(moves(tableSetup(['2S', '2C'], { ...base, config: { multiCardMaxRank: 15, twoSingle: false } })), 'playTable')).toEqual([1, 1]);
  });
});
