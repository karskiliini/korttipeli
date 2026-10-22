// Ristiseiskan 22.10. lisätyt säännöt: sarjan sulkeutuminen, otto-/antopeli, viitosen ehto, ässän arvo.
import { describe, it, expect } from 'vitest';
import { ristiseiska as G } from '../../src/games/ristiseiska.ts';
import type { RistiseiskaConfig, RistiseiskaMove, RistiseiskaState, Row } from '../../src/games/ristiseiska.ts';
import { runStandardPlayouts, playRandomGame, replay } from '../../src/core/testing.ts';
import { defaultConfig } from '../../src/core/config.ts';
import { explainMove } from '../../src/core/moves.ts';
import { IllegalMoveError } from '../../src/core/types.ts';
import type { Card, Suit } from '../../src/core/cards.ts';

const defaults = defaultConfig<RistiseiskaConfig>(G.configSchema);
const cfg = (o: Partial<RistiseiskaConfig> = {}): RistiseiskaConfig => ({ ...defaults, ...o });

function row(suit: Suit, lo: number, hi: number): Row {
  const ch = 'A23456789TJQK';
  const c = (r: number): Card => ch[(r === 14 ? 1 : r) - 1] + suit;
  const cards: Card[] = [];
  if (lo === 0) return { cards, lo: 0, hi: 0 };
  cards.push(c(7));
  for (let r = 6; r >= lo; r--) cards.push(c(r));
  for (let r = 8; r <= hi; r++) cards.push(c(r));
  return { cards, lo, hi };
}

function mk(o: {
  config?: Partial<RistiseiskaConfig>;
  hands: Card[][];
  rows?: Partial<Record<Suit, Row>>;
  turn?: number;
  aceEnd?: 'low' | 'high' | null;
}): RistiseiskaState {
  const s = G.init(cfg(o.config), o.hands.length, 5);
  return {
    ...s,
    hands: o.hands,
    rows: { ...s.rows, ...(o.rows ?? {}) },
    turn: o.turn ?? 0,
    started: true,
    aceEnd: o.aceEnd !== undefined ? o.aceEnd : s.aceEnd,
  };
}

const play = (c: Card, ace?: 'low' | 'high'): RistiseiskaMove => (ace ? { type: 'play', cards: [c], ace } : { type: 'play', cards: [c] });
const plays = (s: RistiseiskaState, p: number): Card[] =>
  G.legalMoves(s, p).filter((m) => m.type === 'play').map((m) => (m.cards as Card[])[0]);
const closes = (events: { type: string }[]) => events.filter((e) => e.type === 'close');

describe('ristiseiska: oletukset', () => {
  it('ässä on 1 ja oletuksena antopeli', () => {
    expect(defaults.aceEnd).toBe('low');
    expect(defaults.cannotPlay).toBe('prevGives');
    const s = G.init(defaults, 4, 3);
    expect(s.aceEnd).toBe('low');
  });
});

describe('ristiseiska: viitosen ehto', () => {
  it('5 ei käy ennen kuin 6 ja 8 on pelattu, sen jälkeen molemmat suunnat vapaat', () => {
    const s0 = mk({ hands: [['5D', '8D', '9C'], ['2C']], rows: { D: row('D', 6, 7) } });
    expect(plays(s0, 0)).toEqual(['8D']);
    expect(() => G.apply(s0, 0, play('5D'))).toThrow(IllegalMoveError);
    expect(explainMove(G, s0, 0, play('5D'))?.code).toBe('ristiseiska.fiveNeedsSixAndEight');
    const s1 = { ...G.apply(s0, 0, play('8D')).state, turn: 0 };
    expect(plays({ ...s1, hands: [['5D', '9D', '9C'], ['2C']] }, 0).sort()).toEqual(['5D', '9D']);
    // 5 ei ole pakollinen jatko: 9 ja 5 toisistaan riippumatta
    const s2 = { ...s1, hands: [['5D', '9D', '4D'], ['2C']] as Card[][] };
    const a = { ...G.apply(s2, 0, play('9D')).state, turn: 0 };
    expect(plays(a, 0).sort()).toEqual(['5D']);
  });
  it('ilman sixBeforeEight: 8 ensin, sitten 6, sitten vasta 5', () => {
    const s = mk({ config: { sixBeforeEight: false }, hands: [['6D', '8D', '5D'], ['2C']], rows: { D: row('D', 7, 7) } });
    expect(plays(s, 0).sort()).toEqual(['6D', '8D']);
    const t = { ...G.apply(s, 0, play('8D')).state, turn: 0 };
    expect(plays(t, 0)).toEqual(['6D']);
    const u = { ...G.apply(t, 0, play('6D')).state, turn: 0 };
    expect(plays(u, 0)).toEqual(['5D']);
  });
  it('ehto on maakohtainen', () => {
    const s = mk({ hands: [['5D', '5H'], ['2C']], rows: { D: row('D', 6, 7), H: row('H', 6, 8) } });
    expect(plays(s, 0)).toEqual(['5H']);
  });
});

describe('ristiseiska: sarjan sulkeutuminen, A = 1', () => {
  it('ässä sulkee alapuolen A–6, seiska jää, close-tapahtuma kertoo kortit', () => {
    const s = mk({ hands: [['AD', '3C'], ['2C']], rows: { D: row('D', 2, 9) }, aceEnd: 'low' });
    const r = G.apply(s, 0, play('AD'));
    expect(closes(r.events)).toEqual([
      { type: 'close', player: 0, suit: 'D', side: 'low', cards: ['6D', '5D', '4D', '3D', '2D', 'AD'] },
    ]);
    const v = G.view(r.state, 1);
    expect(v.rows.D.lowClosed).toBe(true);
    expect(v.rows.D.highClosed).toBe(false);
    expect(v.rows.D.seven).toBe('7D');
    expect(v.rows.D.lowCards).toEqual(['6D', '5D', '4D', '3D', '2D', 'AD']);
    expect(v.rows.D.highCards).toEqual(['8D', '9D']);
    // alapuolelle ei voi enää pelata, yläpuolelle voi
    const t = { ...r.state, turn: 1, hands: [['3C'], ['TD', '2D']] as Card[][] };
    expect(plays(t, 1)).toEqual(['TD']);
  });
  it('kuningas sulkee yläpuolen 8–K, ei alapuolta; ässän järjestys: ässä ei mene yläpäähän', () => {
    const s = mk({ hands: [['KD', '3C'], ['2C']], rows: { D: row('D', 4, 12) }, aceEnd: 'low' });
    const r = G.apply(s, 0, play('KD'));
    expect(closes(r.events)).toEqual([
      { type: 'close', player: 0, suit: 'D', side: 'high', cards: ['8D', '9D', 'TD', 'JD', 'QD', 'KD'] },
    ]);
    const v = G.view(r.state, 'spectator');
    expect(v.rows.D.highClosed).toBe(true);
    expect(v.rows.D.lowClosed).toBe(false);
    // ässä ei käy kuninkaan päälle
    expect(plays({ ...r.state, turn: 0, hands: [['AD', '3D'], ['2C']] }, 0)).toEqual(['3D']);
  });
  it('tavallinen kortti ei sulje; 2 ei sulje A=1:llä', () => {
    const s = mk({ hands: [['2D', '3C'], ['2C']], rows: { D: row('D', 3, 9) }, aceEnd: 'low' });
    const r = G.apply(s, 0, play('2D'));
    expect(closes(r.events)).toEqual([]);
    expect(G.view(r.state, 0).rows.D.lowClosed).toBe(false);
  });
});

describe('ristiseiska: sarjan sulkeutuminen, A = 14', () => {
  it('kakkonen sulkee alapuolen 2–6, kuningas ei sulje; ässä sulkee 8–A', () => {
    const s = mk({ config: { aceEnd: 'high' }, hands: [['2D', 'KD', 'AD'], ['2C']], rows: { D: row('D', 3, 12) } });
    const r = G.apply(s, 0, play('2D'));
    expect(closes(r.events)).toEqual([
      { type: 'close', player: 0, suit: 'D', side: 'low', cards: ['6D', '5D', '4D', '3D', '2D'] },
    ]);
    const k = { ...r.state, turn: 0 };
    const rk = G.apply(k, 0, play('KD'));
    expect(closes(rk.events)).toEqual([]);
    const ra = G.apply({ ...rk.state, turn: 0 }, 0, play('AD'));
    expect(closes(ra.events)).toEqual([
      { type: 'close', player: 0, suit: 'D', side: 'high', cards: ['8D', '9D', 'TD', 'JD', 'QD', 'KD', 'AD'] },
    ]);
    const v = G.view(ra.state, 0);
    expect(v.rows.D.highCards.at(-1)).toBe('AD');
    expect(v.rows.D.lowClosed && v.rows.D.highClosed).toBe(true);
    expect(v.aceValue).toBe(14);
  });
  it('A=14: ässä ei käy 2:n jälkeen, vain K:n jälkeen', () => {
    const s = mk({ config: { aceEnd: 'high' }, hands: [['AD', 'AH'], ['2C']], rows: { D: row('D', 2, 7), H: row('H', 6, 13) } });
    expect(plays(s, 0)).toEqual(['AH']);
  });
});

describe('ristiseiska: ässän valinta pelin aikana', () => {
  const choose = (hands: Card[][], rows: Partial<Record<Suit, Row>>) => mk({ config: { aceEnd: 'chooseFirst' }, hands, rows });
  it('ennen valintaa ässää ei voi pelata, valinta on siirron mukana', () => {
    const s = choose([['AD', 'KD'], ['2C']], { D: row('D', 3, 12) });
    expect(s.aceEnd).toBeNull();
    expect([...new Set(plays(s, 0))]).toEqual(['KD']);
    expect(G.legalMoves(s, 0)).toEqual([play('KD', 'low'), play('KD', 'high')]);
    expect(G.view(s, 1).aceChoicePending).toBe(true);
    expect(explainMove(G, { ...s, hands: [['AD', 'QD'], ['2C']] }, 0, play('AD'))?.code).toBe('ristiseiska.aceNotChosen');
  });
  it('K + A=1 sulkee yläpuolen heti; K + A=14 ei sulje', () => {
    const s = choose([['KD', '3C'], ['2C']], { D: row('D', 3, 12) });
    const low = G.apply(s, 0, play('KD', 'low'));
    expect(low.events.map((e) => e.type)).toEqual(['aceEnd', 'play', 'close']);
    expect(low.events[0]).toMatchObject({ type: 'aceEnd', player: 0, end: 'low', value: 1 });
    expect(low.state.aceEnd).toBe('low');
    const high = G.apply(s, 0, play('KD', 'high'));
    expect(high.events.map((e) => e.type)).toEqual(['aceEnd', 'play']);
    expect(high.state.aceEnd).toBe('high');
    const v = G.view(high.state, 'spectator');
    expect(v.aceValue).toBe(14);
    expect(v.aceChoicePending).toBe(false);
  });
  it('2 + A=14 sulkee alapuolen heti, 2 + A=1 ei; valinta koskee kaikkia maita', () => {
    const s = choose([['2D', '3C'], ['2C']], { D: row('D', 3, 9), H: row('H', 2, 12) });
    const hi = G.apply(s, 0, play('2D', 'high'));
    expect(closes(hi.events)).toMatchObject([{ suit: 'D', side: 'low' }]);
    // hertan yläpää on nyt A=14: ässä käy K:n jälkeen mutta hertta on 12:ssa -> kuningas ei sulje
    const t = { ...hi.state, turn: 0, hands: [['KH', 'AH'], ['2C']] as Card[][] };
    expect(plays(t, 0)).toEqual(['KH']);
    expect(G.legalMoves(t, 0)).toEqual([play('KH')]);
    const lo = G.apply(s, 0, play('2D', 'low'));
    expect(closes(lo.events)).toEqual([]);
    expect(lo.state.aceEnd).toBe('low');
  });
  it('myöhemmät 2/K eivät tarjoa valintaa', () => {
    const s = mk({ config: { aceEnd: 'chooseFirst' }, hands: [['KD'], ['2C']], rows: { D: row('D', 2, 12) }, aceEnd: 'high' });
    expect(G.legalMoves(s, 0)).toEqual([play('KD')]);
  });
});

describe('ristiseiska: yhdistelmä A=14 + sulkeutuminen + viitosen ehto', () => {
  it('koko hertarivi läpi', () => {
    let s = mk({
      config: { aceEnd: 'high' },
      hands: [['7H', '6H', '8H', '5H', '9H', '4H', 'TH', '3H', 'JH', '2H', 'QH', 'KH', 'AH'], ['2C']],
      rows: {},
    });
    const order: Card[] = ['7H', '6H', '8H', '5H', '9H', '4H', 'TH', '3H', 'JH', '2H', 'QH', 'KH', 'AH'];
    const closed: string[] = [];
    for (const c of order) {
      s = { ...s, turn: 0 };
      if (c === '8H') expect(plays({ ...s, hands: [['5H', '8H'], ['2C']] }, 0)).toEqual(['8H']);
      const r = G.apply(s, 0, play(c));
      for (const e of closes(r.events)) closed.push(`${(e as unknown as { side: string }).side}@${c}`);
      s = r.state;
      if (c === 'AH') break;
      if (s.phase === 'finished') break;
    }
    expect(closed).toEqual(['low@2H', 'high@AH']);
  });
});

describe('ristiseiska: antopeli', () => {
  it('ask -> edeltäjä valitsee annettavan kortin (give), saaja saa sen ja vuoro etenee', () => {
    const s = mk({ config: { cannotPlay: 'prevGives' }, hands: [['KD', '2H', '9S'], ['3C', '4C'], ['5C', '6C']], turn: 1 });
    expect(plays(s, 1)).toEqual([]);
    expect(G.legalMoves(s, 1)).toEqual([{ type: 'ask' }]);
    const a = G.apply(s, 1, { type: 'ask' });
    expect(a.events).toEqual([{ type: 'ask', player: 1, from: 0 }]);
    expect(G.activePlayers(a.state)).toEqual([0]);
    // vain antaja saa siirtoja, ja vain omista korteistaan
    expect(G.legalMoves(a.state, 1)).toEqual([]);
    expect(G.legalMoves(a.state, 0).map((m) => m.cards![0]).sort()).toEqual(['2H', '9S', 'KD']);
    expect(() => G.apply(a.state, 0, { type: 'give', cards: ['3C'] })).toThrow(IllegalMoveError);
    expect(() => G.apply(a.state, 1, { type: 'give', cards: ['3C'] })).toThrow(IllegalMoveError);
    const g = G.apply(a.state, 0, { type: 'give', cards: ['9S'] });
    expect(g.state.hands[0]).toHaveLength(2);
    expect(g.state.hands[0]).not.toContain('9S');
    expect(g.state.hands[1]).toContain('9S');
    expect(g.state.pendingFor).toBeNull();
    expect(g.state.turn).toBe(2);
    expect(g.events).toEqual([
      { type: 'give', player: 0, to: 1 },
      { type: 'giveCard', player: 0, to: 1, card: '9S', visibleTo: [0, 1] },
    ]);
  });
  it('annettu kortti ei vuoda julkisiin tapahtumiin eikä muiden näkymiin', () => {
    const s = mk({ config: { cannotPlay: 'prevGives' }, hands: [['KD', '2H', '9S'], ['3C', '4C'], ['5C', '6C']], turn: 1 });
    const a = G.apply(s, 1, { type: 'ask' }).state;
    const g = G.apply(a, 0, { type: 'give', cards: ['9S'] });
    const pub = g.events.filter((e) => e.visibleTo === undefined);
    expect(JSON.stringify(pub)).not.toContain('9S');
    // pending-tilan näkymä: odottavan paikan käsi ei paljasta, muut näkevät vain määrät
    const vOther = G.view(g.state, 2);
    expect(JSON.stringify(vOther.players[0])).not.toContain('9S');
    expect(JSON.stringify(vOther.players[1])).not.toContain('9S');
    expect(vOther.players[1].handCount).toBe(3);
    expect(G.view(g.state, 1).players[1].hand).toContain('9S');
    const vPending = G.view(a, 2);
    expect(vPending.pendingFor).toBe(1);
    expect(vPending.activePlayers).toEqual([0]);
  });
  it('edeltäjällä vain yksi kortti -> ohitus', () => {
    const s = mk({ config: { cannotPlay: 'prevGives' }, hands: [['KD'], ['3C', '4C']], turn: 1 });
    expect(G.legalMoves(s, 1)).toEqual([{ type: 'pass' }]);
  });
  it('ask kielletty jos pelattavaa on', () => {
    const s = mk({ config: { cannotPlay: 'prevGives' }, hands: [['KD', '2H'], ['6D', '4C']], turn: 1, rows: { D: row('D', 7, 7) } });
    expect(() => G.apply(s, 1, { type: 'ask' })).toThrow(IllegalMoveError);
  });
});

describe('ristiseiska: ottopeli', () => {
  it('summittainen kortti rng:stä (deterministinen), vain osapuolet näkevät kortin', () => {
    const s = mk({ config: { cannotPlay: 'takeFromPrev' }, hands: [['KD', '2H', '9S', 'QD'], ['3C', '4C'], ['5C', '6C']], turn: 1 });
    expect(G.legalMoves(s, 1)).toEqual([{ type: 'take' }]);
    const a = G.apply(s, 1, { type: 'take' });
    const b = G.apply(s, 1, { type: 'take' });
    expect(a.state).toEqual(b.state);
    const tc = a.events.find((e) => e.type === 'takeCard') as unknown as { card: Card; visibleTo: number[]; from: number };
    expect(tc.visibleTo).toEqual([1, 0]);
    expect(a.state.hands[1]).toContain(tc.card);
    expect(a.state.hands[0]).not.toContain(tc.card);
    expect(a.state.turn).toBe(2);
    const pub = a.events.filter((e) => e.visibleTo === undefined);
    expect(pub).toEqual([{ type: 'take', player: 1, from: 0 }]);
    expect(JSON.stringify(G.view(a.state, 2))).not.toContain(tc.card);
    // eri siemenillä nähdään eri kortteja
    const seen = new Set<Card>();
    for (let i = 0; i < 40; i++) {
      const t = G.apply({ ...s, rng: G.init(cfg(), 3, 100 + i).rng }, 1, { type: 'take' });
      seen.add((t.events[1] as unknown as { card: Card }).card);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('ristiseiska: playoutit kaikilla asetusyhdistelmillä', () => {
  it('kaikki yhdistelmät päättyvät, invariantit ja replay pitävät', () => {
    for (const aceEnd of ['low', 'high', 'chooseFirst'] as const)
      for (const cannotPlay of ['prevGives', 'takeFromPrev', 'pass', 'pledge25'] as const)
        for (const sixBeforeEight of [true, false])
          for (const kingOrAceFlipsAndContinue of [true, false])
            runStandardPlayouts(G, cfg({ aceEnd, cannotPlay, sixBeforeEight, kingOrAceFlipsAndContinue, scoring: cannotPlay === 'pledge25' }), [2, 5], 2);
  });
  it('replay tuottaa saman tilan ja sulkeutumistapahtumat toistuvat', () => {
    for (const aceEnd of ['low', 'high', 'chooseFirst'] as const) {
      const c = cfg({ aceEnd });
      const r = playRandomGame(G, c, 4, 11);
      expect(replay(G, c, 4, 11, r.moves)).toEqual(r.state);
      const r2 = playRandomGame(G, c, 4, 11);
      expect(r2.events).toEqual(r.events);
    }
  });
});
