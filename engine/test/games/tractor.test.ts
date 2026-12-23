// Tractorin säännöt (rules/tractor.md): yksi testi sääntöä kohti sekä satunnaispelit.
import { describe, expect, it } from 'vitest';
import type { Card } from '../../src/core/cards.ts';
import { hasCards, sameMultiset } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { canonicalJson, explainMove, requireLegal } from '../../src/core/moves.ts';
import { namedResultMsg, renderMsg } from '../../src/core/msg.ts';
import { randomInt, seedRng } from '../../src/core/rng.ts';
import { checkInvariants, playRandomGame, runStandardPlayouts } from '../../src/core/testing.ts';
import type { GameEvent } from '../../src/core/types.ts';
import { ConfigError, IllegalMoveError } from '../../src/core/types.ts';
import type { TractorConfig, TractorMove, TractorPlay, TractorState, Trump } from '../../src/games/tractor.ts';
import { cardPower, effectiveSuit, handOutcome, leadShape, raiseLevel, revealKitty, sortTractor, tractor, trickWinner } from '../../src/games/tractor.ts';

const cfg = (o: Partial<TractorConfig> = {}): TractorConfig => resolveConfig<TractorConfig>(tractor.configSchema, o);
const SINGLE = cfg({ matchMode: 'single' });
/** Kortit merkkijonosta "3H 3H XR". */
const cs = (s: string): Card[] => (s === '' ? [] : s.split(' '));
const play = (s: string): TractorMove => ({ type: 'play', cards: cs(s) });
const declare = (s: string): TractorMove => ({ type: 'declare', cards: cs(s) });
const PASS: TractorMove = { type: 'pass' };

/** Käsin rakennettu tikkivaiheen tila: oletuksena taso 2, valtti hertta, paikka 0 aloittaa ja on pelinviejä. */
function st(hands: string[], o: Partial<TractorState> = {}): TractorState {
  return {
    ...tractor.init(cfg(), 4, 1),
    stage: 'play',
    level: 2,
    trump: 'H',
    starter: 0,
    declarerTeam: 0,
    turn: 0,
    hands: hands.map(cs),
    kitty: [],
    ...o,
  };
}

/** Tila, jossa paikka 0 on aloittanut `lead`illa ja paikka 1 on vuorossa kädellä `hand`. */
const following = (lead: string, hand: string, o: Partial<TractorState> = {}): TractorState =>
  st(['', hand, '', ''], { trick: [{ player: 0, cards: cs(lead) }], turn: 1, ...o });

const why = (s: TractorState, move: TractorMove): string | null => explainMove(tractor, s, s.turn as number, move)?.code ?? null;
const listed = (s: TractorState): string[] =>
  tractor.legalMoves(s, s.turn as number).map((m) => ('cards' in m ? m.cards.join(' ') : m.type)).sort();

function run(s: TractorState, moves: TractorMove[]): { state: TractorState; events: GameEvent[] } {
  let state = s;
  const events: GameEvent[] = [];
  for (const m of moves) {
    const r = tractor.apply(state, state.turn as number, m);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

const winner = (plays: string[], level = 2, trump: Trump = 'H'): number =>
  trickWinner(plays.map((c, player): TractorPlay => ({ player, cards: cs(c) })), { level, trump });

// ---------- Satunnaispelit ----------

describe('satunnaispelit', () => {
  it('yksi jako: 8 siementä päättyy, 108 korttia säilyy ja replay toistuu', () => {
    runStandardPlayouts(tractor, SINGLE, [4], 8);
  });

  it('lyhyt ottelu useine jakoineen', () => {
    const r = playRandomGame(tractor, cfg({ startLevel: 13 }), 4, 5);
    expect(r.state.result?.winners).toHaveLength(2);
    expect(r.events.filter((e) => e.type === 'handResult')).toHaveLength(r.state.hand);
  });

  it('pakolliset tasot, traktoripakko ja vaihtuva jakaja', () => {
    playRandomGame(tractor, cfg({ startLevel: 12, mandatoryLevels: 'tenKingAce', mustFollowTractor: true }), 4, 3, { dealer: 1 });
  });

  it('otoksen ulkopuoliset satunnaiset heitot, seuraamiset ja hautaukset pitävät invariantit', () => {
    let rng = seedRng(77);
    const pick = (n: number): number => {
      const r = randomInt(rng, n);
      rng = r.state;
      return r.value;
    };
    const seen = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      let s = tractor.init(cfg({ matchMode: 'single', mustFollowTractor: seed % 2 === 0 }), 4, seed);
      while (s.phase === 'playing') {
        const seat = s.turn as number;
        const legal = tractor.legalMoves(s, seat);
        let move = legal[pick(legal.length)];
        if (s.stage === 'play' || s.stage === 'bury') {
          const size = s.stage === 'bury' ? 8 : s.trick.length > 0 ? s.trick[0].cards.length : 1 + pick(4);
          for (let i = 0; i < 40; i++) {
            const pool = [...s.hands[seat]];
            const cards = Array.from({ length: Math.min(size, pool.length) }, () => pool.splice(pick(pool.length), 1)[0]);
            const m: TractorMove = { type: s.stage, cards };
            const ok = tractor.matchMove?.(s, seat, m) ?? null;
            expect(ok === null).toBe(explainMove(tractor, s, seat, m) !== null);
            if (ok) {
              move = m;
              break;
            }
          }
        }
        const r = tractor.apply(s, seat, move);
        r.events.forEach((e) => seen.add(e.type));
        s = r.state;
        checkInvariants(tractor, s);
      }
    }
    for (const t of ['declare', 'pass', 'kittyTaken', 'kittyCards', 'bury', 'throwFailed', 'play', 'trickWon', 'handResult', 'gameOver']) {
      expect(seen, t).toContain(t);
    }
  });
});

// ---------- Pakka ja jako ----------

describe('pakka ja jako', () => {
  it('108 korttia: kaikki kahdesti, 25 kullekin ja 8 pohjaan, 200 pistettä', () => {
    const s = tractor.init(cfg(), 4, 3);
    const deck = tractor.fullDeck(s.config, 4);
    expect(deck).toHaveLength(108);
    for (const c of deck) expect(deck.filter((d) => d === c)).toHaveLength(2);
    expect(deck.reduce((n, c) => n + ({ K: 10, T: 10, 5: 5 }[c[0]] ?? 0), 0)).toBe(200);
    expect(s.hands.map((h) => h.length)).toEqual([25, 25, 25, 25]);
    expect(s.kitty).toHaveLength(8);
    expect(sameMultiset(tractor.allCards(s), deck)).toBe(true);
  });

  it('vain neljä pelaajaa ja lopputaso vähintään aloitustaso', () => {
    expect(() => tractor.init(cfg(), 3, 1)).toThrow(ConfigError);
    expect(() => tractor.init(cfg({ startLevel: 9, endLevel: 8 }), 4, 1)).toThrow(ConfigError);
    expect(() => tractor.init(cfg({ startLevel: 9, endLevel: 9 }), 4, 1)).not.toThrow();
  });
});

// ---------- Järjestys ----------

describe('korttien järjestys', () => {
  it('valttimaa: jokerit, valtin tasoarvo, muut tasoarvot (yhtä suuria), A…2', () => {
    const p = (c: Card): number => cardPower(c, 7, 'S');
    const order = ['XR', 'XB', '7S', '7H', 'AS', 'KS', '8S', '6S', '2S'];
    for (const c of order) expect(effectiveSuit(c, 7, 'S'), c).toBe('T');
    for (let i = 1; i < order.length; i++) expect(p(order[i - 1]), order[i]).toBeGreaterThan(p(order[i]));
    expect(p('7H')).toBe(p('7D'));
    expect(p('7H')).toBe(p('7C'));
    expect(p('8S') - p('6S')).toBe(1);
  });

  it('muu maa: tasoarvon kortti ei kuulu painettuun maahansa', () => {
    expect(effectiveSuit('7H', 7, 'S')).toBe('T');
    expect(effectiveSuit('8H', 7, 'S')).toBe('H');
    expect(cardPower('AH', 7, 'S')).toBeGreaterThan(cardPower('KH', 7, 'S'));
  });

  it('NT: vain jokerit ja tasoarvot ovat valttia, tasoarvot yhtä suuria', () => {
    for (const c of ['XR', 'XB', '7S', '7H']) expect(effectiveSuit(c, 7, 'NT')).toBe('T');
    expect(effectiveSuit('AS', 7, 'NT')).toBe('S');
    expect(cardPower('7S', 7, 'NT')).toBe(cardPower('7H', 7, 'NT'));
    expect(cardPower('XR', 7, 'NT')).toBeGreaterThan(cardPower('XB', 7, 'NT'));
  });

  it('taso A: kuningas on maan suurin ja tasoarvon vieressä', () => {
    expect(cardPower('AC', 14, 'H') - cardPower('KH', 14, 'H')).toBe(1);
  });

  it('lajittelu: maat ryhmissä, valtit viimeisinä pienimmästä suurimpaan', () => {
    expect(sortTractor(cs('XR 3S AH 2D 9C XB 2H 3C 4H'), 2, 'H')).toEqual(cs('3C 9C 3S 4H AH 2D 2H XB XR'));
  });
});

describe('aloituslyönnin muoto', () => {
  const kind = (c: string, level = 2, trump: Trump = 'H'): string | undefined => leadShape(cs(c), { level, trump })?.kind;

  it('yksittäinen ja pari; saman arvon eri maat eivät ole pari', () => {
    expect(kind('9C')).toBe('single');
    expect(kind('9C 9C')).toBe('pair');
    expect(kind('9H 9C')).toBeUndefined();
    expect(kind('2S 2C')).toBe('throw'); // kaksi tasoarvoa: samaa (valtti)maata, mutta ei pari
  });

  it('traktori ohittaa tasoarvon', () => {
    expect(kind('3C 3C 5C 5C', 4)).toBe('tractor');
    expect(kind('6S 6S 8S 8S', 7)).toBe('tractor');
    expect(kind('3C 3C 5C 5C', 6)).toBe('throw');
    expect(kind('9C 9C TC TC JC JC')).toBe('tractor');
    expect(kind('KC KC AC AC')).toBe('tractor');
  });

  it('valttitraktorit: ässä, tasoarvot ja jokerit', () => {
    expect(kind('AH AH 2S 2S')).toBe('tractor');
    expect(kind('2S 2S 2H 2H')).toBe('tractor');
    expect(kind('2H 2H XB XB')).toBe('tractor');
    expect(kind('XB XB XR XR')).toBe('tractor');
    expect(kind('AH AH 2S 2S 2H 2H XB XB XR XR')).toBe('tractor');
    expect(kind('2S 2S 2C 2C')).toBe('throw'); // yhtä suuret parit eivät ole peräkkäisiä
    expect(kind('AH AH 2H 2H')).toBe('throw');
    expect(kind('2S 2S XB XB')).toBe('throw');
  });

  it('NT: tasoarvo ja musta jokeri ovat peräkkäisiä', () => {
    expect(kind('2S 2S XB XB', 2, 'NT')).toBe('tractor');
    expect(kind('2S 2S 2H 2H', 2, 'NT')).toBe('throw');
  });

  it('eri maiden kortteja ei voi aloittaa yhdessä', () => {
    const s = st(['3C 4D 5C', '3S', '3S', '3S']);
    expect(why(s, play('3C 4D'))).toBe('tractor.leadOneSuit');
    expect(why(s, play('3C 5C'))).toBeNull();
  });
});

// ---------- Ilmoittaminen ----------

describe('valtin ilmoittaminen', () => {
  const ds = (hands: string[], o: Partial<TractorState> = {}): TractorState =>
    st(hands, { stage: 'declare', trump: null, starter: null, declarerTeam: null, kitty: cs('3C 4C 5C 6C 7C 8C 9C TC'), ...o });

  it('kelpaavat: tasoarvo, sen pari ja jokeripari; yksittäinen jokeri ei', () => {
    const s = ds(['2C 2S 2S XR XB XB 9H 9H', '', '', '']);
    expect(listed(s)).toEqual(['pass', '2C', '2S', '2S 2S', 'XB XB'].sort());
    for (const bad of ['XR', '9H', '9H 9H', '2C 2S', 'XR XB']) expect(why(s, declare(bad)), bad).toBe('tractor.declareCards');
  });

  it('ylitys: pari > yksittäinen, jokeripari > pari, jokeriparia ei voi ylittää', () => {
    let s = run(ds(['2C', '2D 2S 2S', '2H 2H XB XB', 'XR XR']), [declare('2C')]).state;
    expect(why(s, declare('2D'))).toBe('tractor.needPair');
    s = run(s, [declare('2S 2S')]).state;
    expect(s.declaration).toEqual({ player: 1, cards: cs('2S 2S'), trump: 'S' });
    expect(why(s, declare('2H 2H'))).toBe('tractor.needJokers'); // myös joukkuetoverin yksittäisen jälkeen
    s = run(s, [declare('XB XB')]).state;
    expect(s.declaration?.trump).toBe('NT');
    expect(why(s, declare('XR XR'))).toBe('tractor.jokersFinal');
    expect(listed(s)).toEqual(['pass']);
  });

  it('joukkuetoverin yksittäisen saa ylittää, ja kolme passia päättää kierroksen', () => {
    const { state, events } = run(ds(['2C', '', '2D 2D', '']), [declare('2C'), PASS, declare('2D 2D'), PASS, PASS]);
    expect(state.stage).toBe('declare');
    const end = run(state, [PASS]);
    expect(end.state).toMatchObject({ stage: 'bury', trump: 'D', starter: 2, declarerTeam: 0, turn: 2, kitty: [] });
    expect(end.state.hands[2]).toHaveLength(10);
    expect(events[0]).toEqual({ type: 'declare', player: 0, cards: ['2C'], trump: 'C' });
    expect(end.events.map((e) => e.type)).toEqual(['pass', 'kittyTaken', 'kittyCards']);
    expect(end.events[2].visibleTo).toEqual([2]);
  });

  it('oma voimassa oleva ilmoitus ei tule enää itselle ylitettäväksi', () => {
    const { state } = run(ds(['2C 2S 2S', '', '', '']), [declare('2C'), PASS, PASS, PASS]);
    expect(state).toMatchObject({ stage: 'bury', trump: 'C', turn: 0 });
  });

  it('ensimmäinen jako ilman ilmoitusta jaetaan uudelleen', () => {
    const s = tractor.init(cfg(), 4, 9);
    const { state, events } = run(s, [PASS, PASS, PASS, PASS]);
    expect(events.at(-1)).toEqual({ type: 'redeal' });
    expect(state).toMatchObject({ stage: 'declare', hand: 1, passes: 0, turn: 0, declaration: null });
    expect(state.hands).not.toEqual(s.hands);
    checkInvariants(tractor, state);
  });

  it('myöhemmissä jaoissa pohjasta käännetään valtti', () => {
    const { state, events } = run(ds(['', '', '', ''], { hand: 2, starter: 0, declarerTeam: 0, kitty: cs('3C XR 2D KS 2S 9C 9C 9C') }), [PASS, PASS, PASS, PASS]);
    expect(events.find((e) => e.type === 'kittyReveal')).toEqual({ type: 'kittyReveal', cards: cs('3C XR 2D'), trump: 'D' });
    expect(state).toMatchObject({ stage: 'bury', trump: 'D', starter: 0 });
  });

  it('pohja ilman tasoarvoa: suurin kortti, ässä suurin, ensin käännetty ratkaisee, jokereita ei lasketa', () => {
    expect(revealKitty(cs('3C XR KS AD 9C AH 4C 4C'), 2)).toEqual({ cards: cs('3C XR KS AD 9C AH 4C 4C'), trump: 'D' });
    expect(revealKitty(cs('XR XR XB XB'), 2).trump).toBe('NT');
  });

  it('myöhemmän jaon ilmoitus määrää vain valtin, ei aloittajaa', () => {
    const { state } = run(ds(['', '2S', '', ''], { hand: 2, starter: 0, declarerTeam: 0 }), [PASS, declare('2S'), PASS, PASS, PASS]);
    expect(state).toMatchObject({ trump: 'S', starter: 0, declarerTeam: 0, turn: 0 });
  });
});

describe('hautaaminen', () => {
  const s = st(['3C 4C 5C KC TC 6C 7C 8C 9C JC QC XR 2H', '3S', '3S', '3S'], { stage: 'bury' });

  it('täsmälleen 8 korttia, mitkä tahansa omat', () => {
    expect(why(s, { type: 'bury', cards: cs('3C 4C 5C') })).toBe('tractor.buryCount');
    expect(why(s, { type: 'bury', cards: cs('3S 4C 5C KC TC 6C 7C 8C') })).toBe('generic.illegal');
    const r = run(s, [{ type: 'bury', cards: cs('XR KC TC 5C 2H 3C 4C 6C') }]);
    expect(r.state).toMatchObject({ stage: 'play', turn: 0 });
    expect(r.state.kitty).toHaveLength(8);
    expect(r.events).toEqual([{ type: 'bury', player: 0, count: 8 }]);
  });

  it('otos kattaa jokaisen kortin', () => {
    const all = tractor.legalMoves(s, 0).flatMap((m) => ('cards' in m ? m.cards : []));
    for (const c of s.hands[0]) expect(all).toContain(c);
  });
});

// ---------- Seuraaminen ----------

describe('seuraaminen', () => {
  it('yksittäinen: maata on seurattava, muuten mikä tahansa', () => {
    expect(listed(following('9C', '3C KC 4D 2C'))).toEqual(['3C', 'KC']); // 2C on tasoarvona valttia
    expect(why(following('9C', '3C 4D'), play('4D'))).toBe('tractor.followSuit');
    expect(listed(following('9C', '4D 2C'))).toEqual(['2C', '4D']);
    expect(why(following('9H', '2C 4D'), play('4D'))).toBe('tractor.followTrump');
    expect(why(following('9C', '3C 4C'), play('3C 4C'))).toBe('tractor.cardCount');
  });

  it('pari: saman maan pari, muuten kaksi saman maan korttia, sitten täydennys', () => {
    expect(listed(following('9C 9C', '3C 3C 4C 5D 5D'))).toEqual(['3C 3C']);
    expect(why(following('9C 9C', '3C 3C 4C'), play('3C 4C'))).toBe('tractor.followPairs');
    expect(listed(following('9C 9C', '3C 4C 5C 5D 5D'))).toEqual(['3C 4C', '3C 5C', '4C 5C']);
    expect(why(following('9C 9C', '3C 4C 5D 5D'), play('5D 5D'))).toBe('tractor.followSuit');
    expect(listed(following('9C 9C', '3C 5D 6D'))).toEqual(['3C 5D', '3C 6D']);
    expect(listed(following('9C 9C', '5D 5D 6D'))).toEqual(['5D 5D', '5D 6D']);
  });

  it('traktori: niin monta paria kuin on, ei tarvitse olla peräkkäisiä', () => {
    const lead = '9C 9C TC TC';
    expect(listed(following(lead, '3C 3C 4C 4C 7C 7C'))).toEqual(['3C 3C 4C 4C', '3C 3C 7C 7C', '4C 4C 7C 7C']);
    expect(listed(following(lead, '3C 3C 4C 5C 6C'))).toEqual(['3C 3C 4C 5C', '3C 3C 4C 6C', '3C 3C 5C 6C']);
    expect(why(following(lead, '3C 3C 4C 5C 6C'), play('3C 4C 5C 6C'))).toBe('tractor.followPairs');
    expect(listed(following(lead, '3C 4C 5D 5D'))).toEqual(['3C 4C 5D 5D']);
  });

  it('yhdistelmä: vähintään yhtä monta paria kuin aloituksessa', () => {
    const lead = 'AC AC KC';
    expect(listed(following(lead, '3C 3C 4C 5C'))).toEqual(['3C 3C 4C', '3C 3C 5C']);
    expect(why(following(lead, '3C 3C 4C 5C'), play('3C 4C 5C'))).toBe('tractor.followPairs');
    expect(listed(following(lead, '3C 4C 5C 6D'))).toEqual(['3C 4C 5C']);
    expect(listed(following('AC KC', '3C 3C 4C'))).toEqual(['3C 3C', '3C 4C']); // ei paripakkoa yksittäisiin
  });

  it('mustFollowTractor: otoksen siirroissa ei ole kortteja, joita kädessä ei ole', () => {
    const s = following(
      '3H 3H 4H 4H 5H 5H 6H 6H',
      '7H 7H 8H 8H 9H TH JH QH KH AH 2C 2D 2S 2H XB XR 3C 4C 5C 6C 7C 8C 9C TC JC',
      { config: cfg({ mustFollowTractor: true }) },
    );
    const moves = tractor.legalMoves(s, 1) as { type: 'play'; cards: Card[] }[];
    expect(moves.length).toBeGreaterThan(1);
    for (const m of moves) {
      expect(hasCards(s.hands[1], m.cards), m.cards.join(' ')).toBe(true);
      expect(tractor.matchMove?.(s, 1, m), m.cards.join(' ')).not.toBeNull();
      expect(() => tractor.apply(s, 1, m)).not.toThrow();
    }
  });

  it('mustFollowTractor: yhtä pitkä tai pisin mahdollinen traktori', () => {
    const o = { config: cfg({ mustFollowTractor: true }) };
    const s = following('9C 9C TC TC', '3C 3C 4C 4C 7C 7C', o);
    expect(listed(s)).toEqual(['3C 3C 4C 4C']);
    expect(why(s, play('3C 3C 7C 7C'))).toBe('tractor.followTractor');
    // Kolmen parin traktoriin riittää kahden parin traktori ja yksi muu pari.
    expect(listed(following('9C 9C TC TC JC JC', '3C 3C 4C 4C 7C 7C 8C', o))).toEqual(['3C 3C 4C 4C 7C 7C']);
    expect(listed(following('9C 9C TC TC', '3C 3C 5C 5C 7C 7C', o))).toHaveLength(3); // ei traktoria: tavallinen paripakko
  });

  it('kortteja, joita ei ole kädessä, tai samaa korttia liikaa ei voi lyödä', () => {
    const s = following('9C 9C', '3C 4C');
    expect(why(s, play('3C 3C'))).toBe('generic.illegal');
    expect(() => tractor.apply(s, 1, play('3C 3C'))).toThrow(IllegalMoveError);
  });
});

// ---------- Tikin voittaja ----------

describe('tikin voittaja', () => {
  it('yksittäinen: suurin aloitusmaassa tai suurin valtti; yhtä suurista ensin lyöty', () => {
    expect(winner(['9C', 'KC', 'AD', 'AC'])).toBe(3);
    expect(winner(['9C', '3H', 'AC', '4H'])).toBe(3);
    expect(winner(['9C', 'AC', 'AC', '3C'])).toBe(1);
    expect(winner(['3H', '2S', '2C', 'AH'])).toBe(1); // muiden maiden tasoarvot ovat yhtä suuria
    expect(winner(['3H', '2S', '2H', '2C'])).toBe(2);
  });

  it('pari: vain pari voittaa, valttipari lyö maan', () => {
    expect(winner(['9C 9C', 'AC KC', 'TC TC', 'QC QC'])).toBe(3);
    expect(winner(['9C 9C', 'XR XB', '3H 3H', 'AC AC'])).toBe(2);
    expect(winner(['2S 2S', '2C 2C', 'XR 2H', '3H 3H'])).toBe(0);
    expect(winner(['9C 9C', 'AD AD', '3D 3D', '4C 4C'])).toBe(0);
  });

  it('traktori: vain samanpituinen traktori voittaa', () => {
    expect(winner(['5C 5C 6C 6C', 'KC KC AC AC', '7C 7C 8C 8C', '3C 3C 4C 4C'])).toBe(1);
    expect(winner(['5C 5C 6C 6C', 'QC QC AC AC', 'XR XR AH AH', '3C 3C 4C 4C'])).toBe(0);
    expect(winner(['5C 5C 6C 6C', 'KC KC AC AC', '3H 3H 4H 4H', '3C 3C 4C 4C'])).toBe(2);
  });

  it('yhdistelmä: aloittaja voittaa, ellei valteissa ole tarpeeksi pareja', () => {
    expect(winner(['AC KC', 'QC JC', '3H 4H', '3H 9H'])).toBe(3);
    expect(winner(['AC AC KC', '3H 4H XR', '3H 3H 4H', '5H 5H 4H'])).toBe(3);
    expect(winner(['AC AC KC', '3H 4H XR', '3H 3H 4D', '3C 4C 5C'])).toBe(0);
    expect(winner(['AC AC KC', '4H 4H 3H', '3H 3H XR', '3C 4C 5C'])).toBe(1); // ratkaisee suurin pari, ei suurin kortti
    expect(winner(['XR 2H', 'AH KH', '3C 4C', '5H 6H'])).toBe(0);
  });

  it('voittaja aloittaa seuraavan tikin ja vain puolustajien pisteet lasketaan', () => {
    let r = run(st(['KC 3D', 'AC 4D', 'TC 6D', '5C 7D']), [play('KC'), play('AC'), play('TC'), play('5C')]);
    expect(r.state).toMatchObject({ turn: 1, attackerPoints: 25, trick: [] });
    expect(r.events.at(-1)).toEqual({ type: 'trickWon', player: 1, team: 1, cards: cs('KC AC TC 5C'), points: 25 });
    expect(r.state.won[1]).toHaveLength(4);
    r = run(st(['AC 3D', 'KC 4D', 'TC 6D', '5C 7D']), [play('AC'), play('KC'), play('TC'), play('5C')]);
    expect(r.state).toMatchObject({ turn: 0, attackerPoints: 0 });
  });
});

// ---------- Yhdistelmän heitto ----------

describe('yhdistelmän heitto', () => {
  it('onnistuu, kun mitään osaa ei voi voittaa samassa maassa (valtti ei estä)', () => {
    const { state, events } = run(st(['AC AC KC 3D', 'QC QC JC 4D', '3H 3H 4H 5H', '3C 4C 5C 6D']), [play('KC AC AC')]);
    expect(events).toEqual([{ type: 'play', player: 0, cards: cs('KC AC AC') }]);
    expect(state.mustBeat).toBeNull();
  });

  it('epäonnistuu: vain pienin voitettava osa lyödään, 10 pistettä palautetusta kortista vastapuolelle', () => {
    const s = st(['AC QC QC JC 3D', '3C 4C 5C 6C 7C', 'KC KC 4D 5D 6D', '3C 7C 8C 9C TC']);
    const { state, events } = run(s, [play('AC QC QC JC')]);
    expect(events).toEqual([
      { type: 'throwFailed', player: 0, attempted: cs('JC QC QC AC'), forced: ['JC'], penalty: 30 },
      { type: 'play', player: 0, cards: ['JC'] },
    ]);
    expect(state.attackerPoints).toBe(30); // pelinviejä heitti: puolustajat saavat
    expect(sameMultiset(state.hands[0], cs('AC QC QC 3D'))).toBe(true);
    expect(state.mustBeat).toBe(2);
    const at2 = run(state, [play('7C')]).state;
    expect(listed(at2)).toEqual(['KC']);
  });

  it('puolustajan epäonnistunut heitto vähentää puolustajien pisteitä, myös alle nollan', () => {
    const { state } = run(st(['3C', 'AC JC', '4C', 'KC'], { turn: 1 }), [play('AC JC')]);
    expect(state.attackerPoints).toBe(-10);
  });

  it('yksittäiset ennen pareja, ja parin voittaa vain pari', () => {
    // Pari 9C 9C on voitettavissa, yksittäinen AC ei.
    const { events, state } = run(st(['AC 9C 9C', 'KC QC 3C', 'TC TC 3C', '4C 5C 6C']), [play('AC 9C 9C')]);
    expect(events[0]).toMatchObject({ forced: cs('9C 9C'), penalty: 10 });
    expect(state.mustBeat).toBe(2);
  });

  it('voittamispakko on ensimmäisellä vuorossa olevalla, muut seuraavat tavallisesti', () => {
    const s = run(st(['AC JC', '3C QC 5D', 'KC 4C 5D', 'KC 6C 5D']), [play('AC JC')]).state;
    expect(s.mustBeat).toBe(1);
    expect(why(s, play('3C'))).toBe('tractor.mustBeat');
    const next = run(s, [play('QC')]).state;
    expect(listed(next)).toEqual(['4C', 'KC']);
    expect(run(next, [play('4C'), play('6C')]).state.mustBeat).toBeNull();
  });
});

// ---------- Jaon loppu ----------

/** Viimeinen tikki: paikka 0 (pelinviejä) aloittaa `lead`illa, paikka 1 lyö `beat`in ja pohjassa on `kitty`. */
function lastTrick(lead: string, beat: string, kitty: string, o: Partial<TractorState> = {}): { state: TractorState; events: GameEvent[] } {
  const filler = cs(lead).map((_, i) => ['3D', '4D', '6D', '7D'][i]).join(' ');
  return run(st([lead, beat, filler, filler], { kitty: cs(kitty), ...o }), [play(lead), play(beat), play(filler), play(filler)]);
}

describe('pohjan kerroin', () => {
  it.each([
    ['3C', '4C', 2],
    ['3C 3C', '4C 4C', 4],
    ['3C 3C 4C 4C', '6C 6C 7C 7C', 8],
    ['AC QC', '3H 4H', 4],
  ])('puolustajat voittavat viimeisen tikin %s / %s: kerroin %i', (lead, beat, multiplier) => {
    const { state, events } = lastTrick(lead, beat, 'KS 5S 3S 3S 4S 4S 6S 6S');
    expect(events.find((e) => e.type === 'handResult')).toMatchObject({ kittyPoints: 15, multiplier, attackerPoints: 15 * multiplier });
    expect(state.stage).toBe('handOver');
  });

  it('pelinviejien voittamasta viimeisestä tikistä ei tule pohjan pisteitä', () => {
    const { state } = lastTrick('4C', '3C', 'KS KS TS TS 5S 5S 3S 3S', { attackerPoints: 40 });
    expect(state.lastHand).toMatchObject({ attackerPoints: 40, kittyPoints: 50, multiplier: 0 });
  });

  it('alle nollan tulos käsitellään nollana', () => {
    const { state } = lastTrick('4C', '3C', '', { attackerPoints: -20 });
    expect(state.lastHand).toMatchObject({ attackerPoints: 0, winnerTeam: 0, levelsGained: 3 });
  });
});

describe('tasot', () => {
  it.each([
    [0, false, 3],
    [5, false, 2],
    [35, false, 2],
    [40, false, 1],
    [75, false, 1],
    [80, true, 0],
    [115, true, 0],
    [120, true, 1],
    [155, true, 1],
    [160, true, 2],
    [195, true, 2],
    [200, true, 3],
    [235, true, 3],
    [240, true, 4],
    [280, true, 5],
  ])('%i pistettä: puolustajat voittavat %s, nousu %i', (points, attackersWin, gain) => {
    expect(handOutcome(points)).toEqual({ attackersWin, gain });
    const { state } = lastTrick('4C', '3C', '', { attackerPoints: points });
    const team = attackersWin ? 1 : 0;
    expect(state.lastHand).toMatchObject({ winnerTeam: team, levelsGained: gain });
    expect(state.levels[team]).toBe(2 + gain);
    expect(state.levels[1 - team]).toBe(2);
  });

  it('pakolliset tasot pysäyttävät nousun', () => {
    expect(raiseLevel(8, 3, 'none')).toBe(11);
    expect(raiseLevel(8, 3, 'tenKingAce')).toBe(10);
    expect(raiseLevel(10, 2, 'tenKingAce')).toBe(12);
    expect(raiseLevel(12, 3, 'tenKingAce')).toBe(13);
    expect(raiseLevel(13, 3, 'tenKingAce')).toBe(14);
    expect(raiseLevel(14, 1, 'tenKingAce')).toBe(15);
    const { state } = lastTrick('4C', '3C', '', { levels: [12, 2], config: cfg({ mandatoryLevels: 'tenKingAce' }) });
    expect(state).toMatchObject({ phase: 'playing', levels: [13, 2] });
    expect(state.lastHand?.levelsGained).toBe(1);
  });

  it('pelinviejät säilyttävät: aloittaja on edellisen pari ja jako pelataan uudella tasolla', () => {
    const { state } = lastTrick('4C', '3C', '');
    expect(state.turn).toBe(2);
    expect(listed(state)).toEqual(['nextHand']);
    expect(why(state, play('3C'))).toBe('tractor.handOver');
    const next = run({ ...state, hands: [[], [], [], []] }, [{ type: 'nextHand' }]);
    expect(next.events).toEqual([{ type: 'newHand', hand: 2, level: 5, starter: 2 }]);
    expect(next.state).toMatchObject({ stage: 'declare', hand: 2, level: 5, starter: 2, declarerTeam: 0, turn: 2, trump: null, attackerPoints: 0 });
    checkInvariants(tractor, next.state);
  });

  it('puolustajien voittaessa aloittaja on seuraava paikka ja taso heidän omansa', () => {
    const { state } = lastTrick('4C', '3C', '', { attackerPoints: 80, levels: [6, 4], level: 2 });
    expect(state.turn).toBe(1);
    const next = run(state, [{ type: 'nextHand' }]).state;
    expect(next).toMatchObject({ level: 4, starter: 1, declarerTeam: 1, levels: [6, 4] });
  });

  it('ottelu päättyy, kun taso nousee lopputason yli', () => {
    const at = lastTrick('4C', '3C', '', { levels: [13, 9], attackerPoints: 40 });
    expect(at.state).toMatchObject({ phase: 'playing', levels: [14, 9] });
    const { state, events } = lastTrick('4C', '3C', '', { levels: [14, 9], attackerPoints: 40 });
    expect(state).toMatchObject({ phase: 'finished', levels: [14, 9], turn: null });
    expect(state.result).toMatchObject({ winners: [0, 2], losers: [1, 3], scores: [14, 9, 14, 9] });
    expect(events.at(-1)?.type).toBe('gameOver');
    const named = namedResultMsg(state.result?.summaryMsg, (i) => 'ABCD'[i]);
    expect(named && renderMsg(named, 'fi')).toBe('A ja C voittivat ottelun. Häviäjien taso: 9.');
  });

  it.each([
    [75, [0, 2]],
    [80, [1, 3]],
  ])('yksi jako: %i pisteellä voittavat paikat %j', (attackerPoints, winners) => {
    const { state } = lastTrick('4C', '3C', '', { attackerPoints, config: SINGLE });
    expect(state.phase).toBe('finished');
    expect(state.result?.winners).toEqual(winners);
  });
});

// ---------- Piilotieto ----------

describe('piilotieto', () => {
  it('muiden kädet ja pohja eivät näy muille pelaajille eivätkä katsojalle', () => {
    let s = run(tractor.init(SINGLE, 4, 2), []).state;
    while (s.stage === 'declare') s = tractor.apply(s, s.turn as number, tractor.legalMoves(s, s.turn as number).at(-1) as TractorMove).state;
    const starter = s.starter as number;
    const buried = tractor.apply(s, starter, tractor.legalMoves(s, starter)[0]);
    expect(JSON.stringify(buried.events)).not.toContain('cards');
    s = buried.state;
    for (const viewer of [0, 1, 2, 3, 'spectator'] as const) {
      const v = tractor.view(s, viewer);
      v.players.forEach((p, i) => expect(p.hand !== undefined).toBe(i === viewer));
      const kitty = v.piles.find((p) => p.id === 'kitty');
      expect(kitty?.count).toBe(8);
      expect(kitty?.cards).toHaveLength(viewer === starter ? 8 : 0);
      expect(v).not.toHaveProperty('mustBeat');
      for (const p of v.piles) if (p.id.startsWith('won')) expect(p.cards).toEqual([]);
    }
  });

  it('jaon jälkeen pohja näkyy kaikille', () => {
    const { state } = lastTrick('4C', '3C', 'KS KS TS TS 5S 5S 3S 3S');
    expect(tractor.view(state, 'spectator').piles.find((p) => p.id === 'kitty')?.cards).toHaveLength(8);
  });

  it('heiton laillisuus ja siirtolista eivät riipu muiden käsistä', () => {
    const a = st(['AC QC JC', 'KC 3C 4C', '3D 4D 5D', '3S 4S 5S']);
    const b = st(['AC QC JC', '3S 4S 5S', '3D 4D 5D', '6C 3C 4C']);
    expect(tractor.legalMoves(a, 0)).toEqual(tractor.legalMoves(b, 0));
    expect(why(a, play('AC QC JC'))).toBeNull();
    expect(why(b, play('AC QC JC'))).toBeNull();
  });
});

// ---------- legalMoves ja matchMove ----------

describe('legalMoves ja matchMove', () => {
  const BIG = '3C 3C 4C 4C 5C 6C 6C 7C 8C 8C 9C TC JC JC QC KC AC 3D 3D 4D 5S 6S 3H XR XB';

  it('pieni joukko luetellaan kokonaan, kanonisessa järjestyksessä', () => {
    expect(listed(st(['3C 3C 5C 4D', '', '', '']))).toEqual(['3C', '3C 3C', '3C 3C 5C', '3C 5C', '4D', '5C']);
  });

  it.each([
    ['aloitus', st([BIG, '', '', ''])],
    ['traktoriin seuraaminen', following('9C 9C TC TC', BIG)],
    ['pitkään heittoon seuraaminen', following('AC KC QC TC 9C', BIG)],
    ['täydennys muista maista', following('9D 9D TD TD JD JD', BIG)],
    ['traktoripakko', following('9C 9C TC TC JC JC', BIG, { config: cfg({ mustFollowTractor: true }) })],
    ['hautaus', st([`${BIG} KS KS QS QS TS 9S 8S 7S`, '', '', ''], { stage: 'bury' })],
  ])('suuri joukko (%s): enintään noin 200, lailliset, ei kaksoiskappaleita, jokainen käypä kortti mukana', (_name, s) => {
    const seat = s.turn as number;
    const moves = tractor.legalMoves(s, seat);
    expect(moves.length).toBeGreaterThanOrEqual(2);
    expect(moves.length).toBeLessThanOrEqual(220);
    expect(new Set(moves.map(canonicalJson)).size).toBe(moves.length);
    for (const m of moves) expect(tractor.matchMove?.(s, seat, m), canonicalJson(m)).toEqual(m);
    // Satunnaisista laillisista siirroista jokainen kortti löytyy otoksesta.
    const covered = new Set(moves.flatMap((m) => ('cards' in m ? m.cards : [])));
    const size = 'cards' in moves[0] && s.trick.length + (s.stage === 'bury' ? 1 : 0) > 0 ? moves[0].cards.length : 2;
    let rng = seedRng(5);
    let found = 0;
    for (let i = 0; i < 3000; i++) {
      const pool = [...s.hands[seat]];
      const cards: Card[] = [];
      while (cards.length < size) {
        const r = randomInt(rng, pool.length);
        rng = r.state;
        cards.push(...pool.splice(r.value, 1));
      }
      if (!tractor.matchMove?.(s, seat, { type: s.stage as 'play', cards })) continue;
      found++;
      for (const c of cards) expect(covered, c).toContain(c);
    }
    if (_name === 'aloitus' || _name === 'hautaus') expect(found).toBeGreaterThan(0);
  });

  it('matchMove hyväksyy otoksen ulkopuolisen siirron missä tahansa järjestyksessä ja palauttaa kanonisen', () => {
    const s = st([BIG, '3S', '3S', '3S']);
    const wanted = play('AC 3C 7C 9C QC');
    expect(tractor.legalMoves(s, 0).map(canonicalJson)).not.toContain(canonicalJson(wanted));
    expect(requireLegal(tractor, s, 0, wanted)).toEqual(play('3C 7C 9C QC AC'));
    expect(why(s, wanted)).toBeNull();
    expect(() => requireLegal(tractor, s, 0, { ...wanted, extra: 1 } as unknown as TractorMove)).toThrow(IllegalMoveError);
  });

  it('epämuotoinen syöte ja väärä vaihe hylätään', () => {
    const s = st([BIG, '3S', '3S', '3S']);
    for (const bad of [{ type: 'play' }, { type: 'play', cards: [] }, { type: 'play', cards: 'AC' }, { type: 'play', cards: [null] }, { type: 'play', cards: ['ZZ'] }]) {
      expect(() => tractor.apply(s, 0, bad as TractorMove), JSON.stringify(bad)).toThrow(IllegalMoveError);
      expect(why(s, bad as TractorMove)).toBe('generic.illegal');
    }
    expect(why(s, PASS)).toBe('tractor.playPhase');
    expect(why({ ...s, stage: 'bury' }, play('3C'))).toBe('tractor.buryFirst');
    expect(why({ ...s, stage: 'declare' }, play('3C'))).toBe('tractor.declareFirst');
    expect(() => tractor.apply(s, 1, play('3S'))).toThrow(IllegalMoveError);
  });

  it('on nopea (selvästi alle 20 ms suurimmillakin käsillä)', () => {
    const s = following('9D 9D TD TD JD JD', BIG);
    tractor.legalMoves(s, 1);
    const t = performance.now();
    for (let i = 0; i < 20; i++) tractor.legalMoves(s, 1);
    expect((performance.now() - t) / 20).toBeLessThan(20);
    expect(hasCards(s.hands[1], cs('XR'))).toBe(true);
  });
});
