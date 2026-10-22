import { describe, it, expect } from 'vitest';
import { ristiseiska as G } from '../../src/games/ristiseiska.ts';
import type { RistiseiskaConfig, RistiseiskaMove, RistiseiskaState, Row } from '../../src/games/ristiseiska.ts';
import { runStandardPlayouts } from '../../src/core/testing.ts';
import { defaultConfig } from '../../src/core/config.ts';
import { IllegalMoveError, ConfigError } from '../../src/core/types.ts';
import type { Card } from '../../src/core/cards.ts';
import type { Suit } from '../../src/core/cards.ts';

const defaults = defaultConfig<RistiseiskaConfig>(G.configSchema);
/** Vanhat testit olettavat entiset oletukset; uudet oletukset testataan erikseen. */
const base: RistiseiskaConfig = { ...defaults, aceEnd: 'chooseFirst', cannotPlay: 'pass' };
const cfg = (o: Partial<RistiseiskaConfig> = {}): RistiseiskaConfig => ({ ...base, ...o });

/** Rivi, jossa on avattu seiska ja pelattu alaspäin arvoon lo ja ylöspäin arvoon hi. */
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

function mk(
  o: {
    config?: Partial<RistiseiskaConfig>;
    n?: number;
    hands: Card[][];
    rows?: Partial<Record<Suit, Row>>;
    turn?: number;
    started?: boolean;
    aceEnd?: 'low' | 'high' | null;
    pledges?: number[];
  },
): RistiseiskaState {
  const n = o.n ?? o.hands.length;
  const s = G.init(cfg(o.config), n, 5);
  const aceEnd = o.aceEnd !== undefined ? o.aceEnd : s.aceEnd;
  return {
    ...s,
    hands: o.hands,
    rows: { ...s.rows, ...(o.rows ?? {}) },
    turn: o.turn ?? 0,
    started: o.started ?? true,
    aceEnd,
    pledges: o.pledges ?? s.pledges,
  };
}

const play = (c: Card, ace?: 'low' | 'high'): RistiseiskaMove =>
  ace ? { type: 'play', cards: [c], ace } : { type: 'play', cards: [c] };
const plays = (s: RistiseiskaState, p: number): Card[] =>
  G.legalMoves(s, p).filter((m) => m.type === 'play').map((m) => (m.cards as Card[])[0]);

describe('ristiseiska: playoutit', () => {
  it('oletusconfig 2–8 pelaajaa', () => {
    runStandardPlayouts(G, base, [2, 3, 4, 5, 6, 7, 8], 6);
  });
  it('muunnelmat', () => {
    const variants: Partial<RistiseiskaConfig>[] = [
      { sixBeforeEight: false },
      { aceEnd: 'low' },
      { aceEnd: 'high' },
      { cannotPlay: 'pledge25', scoring: true },
      { cannotPlay: 'takeFromPrev' },
      { cannotPlay: 'prevGives' },
      { kingOrAceFlipsAndContinue: true },
      { kingOrAceFlipsAndContinue: true, cannotPlay: 'takeFromPrev', aceEnd: 'high', sixBeforeEight: false },
    ];
    for (const v of variants) runStandardPlayouts(G, cfg(v), [2, 4, 7], 5);
  });
});

describe('ristiseiska: jako ja alku', () => {
  it('kaikki 52 korttia jaetaan, epätasainen jako sallittu', () => {
    const s = G.init(base, 5, 3);
    expect(s.hands.map((h) => h.length).sort()).toEqual([10, 10, 10, 11, 11]);
    expect(G.allCards(s)).toHaveLength(52);
    expect(G.init(base, 8, 3).hands.reduce((a, h) => a + h.length, 0)).toBe(52);
  });
  it('♣7:n haltija aloittaa ja ensimmäinen siirto on pakko olla ♣7', () => {
    const s = G.init(base, 4, 11);
    expect(s.hands[s.turn]).toContain('7C');
    expect(G.legalMoves(s, s.turn)).toEqual([play('7C')]);
    expect(() => G.apply(s, s.turn, play('7D'))).toThrow(IllegalMoveError);
    const r = G.apply(s, s.turn, play('7C'));
    expect(r.state.rows.C.cards).toEqual(['7C']);
    expect(r.state.turn).toBe((s.turn + 1) % 4);
  });
  it('pelaajamäärä 2–8', () => {
    expect(() => G.init(base, 1, 1)).toThrow(ConfigError);
    expect(() => G.init(base, 9, 1)).toThrow(ConfigError);
  });
  it('vuorossa väärä pelaaja ei saa pelata', () => {
    const s = G.init(base, 3, 2);
    const other = (s.turn + 1) % 3;
    expect(() => G.apply(s, other, play('7C'))).toThrow(IllegalMoveError);
  });
});

describe('ristiseiska: rivit', () => {
  it('seiskat voi pelata milloin tahansa ja ne avaavat maan', () => {
    const s = mk({ hands: [['7D', '3H', 'KS'], ['2C']], rows: { C: row('C', 7, 7) } });
    expect(plays(s, 0)).toEqual(['7D']);
    const r = G.apply(s, 0, play('7D'));
    expect(r.state.rows.D).toEqual({ cards: ['7D'], lo: 7, hi: 7 });
  });
  it('kortti suljetussa maassa ei ole pelattavissa', () => {
    const s = mk({ hands: [['6D', '8D', 'KD'], ['2C']] });
    expect(plays(s, 0)).toEqual([]);
    expect(() => G.apply(s, 0, play('6D'))).toThrow(IllegalMoveError);
  });
  it('seiskan jälkeen ensin 6, sitten 8 (sixBeforeEight)', () => {
    const s = mk({ hands: [['6D', '8D', '5D', '9D'], ['2C']], rows: { D: row('D', 7, 7) } });
    expect(plays(s, 0)).toEqual(['6D']);
    expect(() => G.apply(s, 0, play('8D'))).toThrow(IllegalMoveError);
    const s2 = G.apply(s, 0, play('6D')).state;
    const s3 = { ...s2, turn: 0 };
    // viitonen vaatii myös kasin
    expect(plays(s3, 0).sort()).toEqual(['8D']);
  });
  it('ilman sixBeforeEight 8 käy heti seiskan jälkeen', () => {
    const s = mk({ config: { sixBeforeEight: false }, hands: [['6D', '8D', '5D'], ['2C']], rows: { D: row('D', 7, 7) } });
    expect(plays(s, 0).sort()).toEqual(['6D', '8D']);
  });
  it('rivi jatkuu molempiin suuntiin järjestyksessä, ei yli ohitettavaa', () => {
    const s = mk({ hands: [['4D', '9D', '3D', 'TD'], ['2C']], rows: { D: row('D', 5, 8) } });
    expect(plays(s, 0).sort()).toEqual(['4D', '9D']);
    expect(() => G.apply(s, 0, play('3D'))).toThrow(IllegalMoveError);
    expect(() => G.apply(s, 0, play('TD'))).toThrow(IllegalMoveError);
  });
  it('pelattu kortti poistuu kädestä ja siirtää vuoron', () => {
    const s = mk({ hands: [['6D', '2H'], ['2C'], ['3C']], rows: { D: row('D', 7, 7) } });
    const r = G.apply(s, 0, play('6D'));
    expect(r.state.hands[0]).toEqual(['2H']);
    expect(r.state.rows.D.lo).toBe(6);
    expect(r.state.turn).toBe(1);
    expect(s.hands[0]).toEqual(['6D', '2H']); // syöte ei muutu
  });
  it('pelaajan on pakko pelata, jos voi (ei ohitusta)', () => {
    const s = mk({ hands: [['6D', '2H'], ['2C']], rows: { D: row('D', 7, 7) } });
    expect(G.legalMoves(s, 0).map((m) => m.type)).toEqual(['play']);
    expect(() => G.apply(s, 0, { type: 'pass' })).toThrow(IllegalMoveError);
  });
});

describe('ristiseiska: ässän paikka', () => {
  it('chooseFirst: ensimmäinen kuningas valitsee ässän pään', () => {
    const s = mk({ hands: [['KD', '2H'], ['3C']], rows: { D: row('D', 7, 12) } });
    expect(G.legalMoves(s, 0)).toEqual([play('KD', 'low'), play('KD', 'high')]);
    expect(() => G.apply(s, 0, play('KD'))).toThrow(IllegalMoveError);
    const r = G.apply(s, 0, play('KD', 'high'));
    expect(r.state.aceEnd).toBe('high');
    expect(r.state.rows.D.hi).toBe(13);
  });
  it('chooseFirst: ensimmäinen kakkonen valitsee, valinta pätee kaikkiin maihin', () => {
    const s = mk({ hands: [['2D', '9H'], ['3C']], rows: { D: row('D', 3, 7), H: row('H', 7, 13) } });
    expect(G.legalMoves(s, 0).filter((m) => m.cards![0] === '2D')).toHaveLength(2);
    const r = G.apply(s, 0, play('2D', 'low')).state;
    expect(r.aceEnd).toBe('low');
    // ässä ylhäällä ei enää käy hertan kuninkaan jälkeen
    const t = { ...r, turn: 0, hands: [['AH', 'AD'], ['3C']] };
    expect(plays(t, 0)).toEqual(['AD']);
  });
  it('lukituksen jälkeen valintaa ei tarjota', () => {
    const s = mk({ hands: [['KD', '2H'], ['3C']], rows: { D: row('D', 7, 12) }, aceEnd: 'high' });
    expect(G.legalMoves(s, 0)).toEqual([play('KD')]);
  });
  it('aceEnd high: ässä vasta kuninkaan jälkeen, ei kakkosen alle', () => {
    const s = mk({
      config: { aceEnd: 'high' },
      hands: [['AD', 'AH', '2C'], ['3C']],
      rows: { D: row('D', 2, 13), H: row('H', 2, 7) },
    });
    expect(s.aceEnd).toBe('high');
    expect(plays(s, 0)).toEqual(['AD']);
    const r = G.apply(s, 0, play('AD'));
    expect(r.state.rows.D.hi).toBe(14);
  });
  it('aceEnd low: ässä kakkosen alle, ei kuninkaan päälle', () => {
    const s = mk({
      config: { aceEnd: 'low' },
      hands: [['AD', 'AH', '2C'], ['3C']],
      rows: { D: row('D', 2, 7), H: row('H', 7, 13) },
    });
    expect(plays(s, 0)).toEqual(['AD']);
    const r = G.apply(s, 0, play('AD'));
    expect(r.state.rows.D.lo).toBe(1);
  });
  it('ässä ei ole pelattavissa ennen kuin pää on edennyt (2 / K)', () => {
    const s = mk({ config: { aceEnd: 'low' }, hands: [['AD', '2C'], ['3C']], rows: { D: row('D', 3, 7) } });
    expect(plays(s, 0)).toEqual([]);
  });
});

describe('ristiseiska: kun ei voi pelata', () => {
  const stuck = (o: Partial<RistiseiskaConfig>, hands: Card[][] = [['KD', '2H'], ['3C', '4C'], ['5C']]): RistiseiskaState =>
    mk({ config: o, hands });
  it('pass: vain ohitus', () => {
    const s = stuck({});
    expect(G.legalMoves(s, 0)).toEqual([{ type: 'pass' }]);
    const r = G.apply(s, 0, { type: 'pass' });
    expect(r.state.turn).toBe(1);
    expect(() => G.apply(s, 0, { type: 'pledge' })).toThrow(IllegalMoveError);
  });
  it('pledge25: pantti kirjataan', () => {
    const s = stuck({ cannotPlay: 'pledge25', scoring: true });
    expect(G.legalMoves(s, 0)).toEqual([{ type: 'pledge' }]);
    const r = G.apply(s, 0, { type: 'pledge' });
    expect(r.state.pledges).toEqual([1, 0, 0]);
    expect(r.state.turn).toBe(1);
    expect(G.view(r.state, 0).pledges).toEqual([25, 0, 0]);
  });
  it('takeFromPrev: ottaa satunnaisen kortin edeltäjältä (rng) ja jää tietoon vain osapuolille', () => {
    const s = stuck({ cannotPlay: 'takeFromPrev' }, [['KD', '2H'], ['3C', '4C'], ['5C', '6C']]);
    expect(G.legalMoves(s, 0)).toEqual([{ type: 'take' }]);
    const r = G.apply(s, 0, { type: 'take' });
    expect(r.state.hands[2]).toHaveLength(1); // edeltäjä (paikka 2) menetti kortin
    expect(r.state.hands[0]).toHaveLength(3);
    expect(r.state.rng).not.toEqual(s.rng);
    expect(r.state.turn).toBe(1);
    const secret = r.events.find((e) => e.card !== undefined);
    expect(secret?.visibleTo).toEqual([0, 2]);
  });
  it('takeFromPrev: edeltäjän kortti valitaan rng:llä (kaikki 2 mahdollisuutta nähdään)', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const s0 = stuck({ cannotPlay: 'takeFromPrev' }, [['KD'], ['3C'], ['4C', '5C']]);
      const s = { ...s0, rng: G.init(base, 2, seed).rng };
      const r = G.apply(s, 0, { type: 'take' });
      seen.add(r.state.hands[2][0]);
    }
    expect(seen.size).toBe(2);
  });
  it('take: jos edeltäjällä on vain yksi kortti, ohitetaan', () => {
    const s = stuck({ cannotPlay: 'takeFromPrev' }, [['KD', '2H'], ['3C'], ['5C']]);
    expect(G.legalMoves(s, 0)).toEqual([{ type: 'pass' }]);
  });
  it('prevGives: edeltäjä on aktiivinen ja valitsee kortin', () => {
    const s = stuck({ cannotPlay: 'prevGives' }, [['KD', '2H'], ['3C', '4C'], ['5C', '6C']]);
    expect(G.legalMoves(s, 0)).toEqual([{ type: 'ask' }]);
    const a = G.apply(s, 0, { type: 'ask' }).state;
    expect(G.activePlayers(a)).toEqual([2]);
    expect(G.legalMoves(a, 0)).toEqual([]);
    expect(G.legalMoves(a, 2)).toEqual([
      { type: 'give', cards: ['5C'] },
      { type: 'give', cards: ['6C'] },
    ]);
    expect(() => G.apply(a, 0, { type: 'pass' })).toThrow(IllegalMoveError);
    const b = G.apply(a, 2, { type: 'give', cards: ['6C'] });
    expect(b.state.hands[0]).toContain('6C');
    expect(b.state.hands[2]).toEqual(['5C']);
    expect(G.activePlayers(b.state)).toEqual([1]);
    expect(b.events.find((e) => e.card !== undefined)?.visibleTo).toEqual([2, 0]);
  });
  it('prevGives: edeltäjä ei voi antaa korttia, jota hänellä ei ole', () => {
    const s = stuck({ cannotPlay: 'prevGives' }, [['KD', '2H'], ['3C', '4C'], ['5C', '6C']]);
    const a = G.apply(s, 0, { type: 'ask' }).state;
    expect(() => G.apply(a, 2, { type: 'give', cards: ['KD'] })).toThrow(IllegalMoveError);
  });
});

describe('ristiseiska: rivin päättäjä jatkaa', () => {
  it('päättävä kortti antaa jatkovuoron, jos pelattavaa on', () => {
    const s = mk({
      config: { kingOrAceFlipsAndContinue: true },
      hands: [['KD', '9H', '2S'], ['3C']],
      rows: { D: row('D', 7, 12), H: row('H', 7, 8) },
      aceEnd: 'high',
    });
    const r = G.apply(s, 0, play('KD'));
    expect(r.state.turn).toBe(1); // K ei päätä, kun ässä on ylhäällä
    const s2 = { ...s, rows: { ...s.rows, D: row('D', 7, 13) }, hands: [['AD', '9H', '2S'], ['3C']] };
    const r2 = G.apply(s2, 0, play('AD'));
    expect(r2.state.turn).toBe(0);
    expect(r2.events.some((e) => e.type === 'continue')).toBe(true);
  });
  it('kuningas päättää, kun ässä on alhaalla', () => {
    const s = mk({
      config: { kingOrAceFlipsAndContinue: true },
      hands: [['KD', '9H'], ['3C']],
      rows: { D: row('D', 7, 12), H: row('H', 7, 8) },
      aceEnd: 'low',
    });
    expect(G.apply(s, 0, play('KD')).state.turn).toBe(0);
  });
  it('jos jatkettavaa ei ole, vuoro siirtyy ilman seurauksia (ei panttia)', () => {
    const s = mk({
      config: { kingOrAceFlipsAndContinue: true, cannotPlay: 'pledge25' },
      hands: [['KD', '2S'], ['3C']],
      rows: { D: row('D', 7, 12) },
      aceEnd: 'low',
    });
    const r = G.apply(s, 0, play('KD'));
    expect(r.state.turn).toBe(1);
    expect(r.state.pledges).toEqual([0, 0]);
  });
  it('ilman asetusta vuoro siirtyy aina', () => {
    const s = mk({ hands: [['KD', '9H'], ['3C']], rows: { D: row('D', 7, 12), H: row('H', 7, 8) }, aceEnd: 'low' });
    expect(G.apply(s, 0, play('KD')).state.turn).toBe(1);
  });
});

describe('ristiseiska: loppu ja pisteet', () => {
  it('ensimmäisenä kortit pois voittaa', () => {
    const s = mk({ hands: [['6D'], ['KC', '2H']], rows: { D: row('D', 7, 7) } });
    const r = G.apply(s, 0, play('6D'));
    expect(r.state.phase).toBe('finished');
    expect(r.state.result?.winners).toEqual([0]);
    expect(r.state.result?.scores).toBeUndefined();
    expect(G.activePlayers(r.state)).toEqual([]);
    expect(() => G.apply(r.state, 1, { type: 'pass' })).toThrow(IllegalMoveError);
  });
  it('pisteet: käsikorttien arvot (A=1, kuvat 11–13) + pantit', () => {
    const s = mk({
      config: { scoring: true, cannotPlay: 'pledge25' },
      hands: [['6D'], ['AC', 'KC', 'QH'], ['JS', 'TS', '2H']],
      rows: { D: row('D', 7, 7) },
      pledges: [0, 1, 2],
    });
    const r = G.apply(s, 0, play('6D'));
    expect(r.state.result?.winners).toEqual([0]);
    expect(r.state.result?.scores).toEqual([0, 1 + 13 + 12 + 25, 11 + 10 + 2 + 50]);
  });
  it('voittajan pantit lasketaan hänen pisteisiinsä', () => {
    const s = mk({
      config: { scoring: true, cannotPlay: 'pledge25' },
      hands: [['6D'], ['AC']],
      rows: { D: row('D', 7, 7) },
      pledges: [2, 0],
    });
    expect(G.apply(s, 0, play('6D')).state.result?.scores).toEqual([50, 1]);
  });
  it('scoring=false: pantit näkyvät vain details-kentässä', () => {
    const s = mk({ config: { cannotPlay: 'pledge25' }, hands: [['6D'], ['AC']], rows: { D: row('D', 7, 7) }, pledges: [0, 3] });
    const res = G.apply(s, 0, play('6D')).state.result;
    expect(res?.scores).toBeUndefined();
    expect((res?.details as { pledges: number[] }).pledges).toEqual([0, 3]);
  });
  it('ässä-ketju päättää pelin ässällä', () => {
    const s = mk({ config: { aceEnd: 'high' }, hands: [['AD'], ['2C']], rows: { D: row('D', 7, 13) } });
    expect(G.apply(s, 0, play('AD')).state.phase).toBe('finished');
  });
});

describe('ristiseiska: näkymä', () => {
  it('muiden kädet eivät näy, katsojalla ei omia kortteja', () => {
    const s = G.init(base, 4, 9);
    const v = G.view(s, 1);
    expect(v.players[1].hand).toEqual(s.hands[1]);
    for (const i of [0, 2, 3]) {
      expect(v.players[i].hand).toBeUndefined();
      expect(v.players[i].handCount).toBe(s.hands[i].length);
    }
    const sp = G.view(s, 'spectator');
    expect(sp.players.every((p) => p.hand === undefined)).toBe(true);
    expect(JSON.stringify(v)).not.toContain(s.hands[0][0] === s.hands[1][0] ? 'x' : `"${s.hands[0].find((c) => !s.hands[1].includes(c))}"`);
  });
  it('pöytä on neljä riviä, yksi pile per maa, kortit näkyvät järjestyksessä', () => {
    const s = mk({ hands: [['2C'], ['3C']], rows: { D: row('D', 5, 9) } });
    const v = G.view(s, 'spectator');
    expect(v.piles.map((p) => p.id)).toEqual(['row-C', 'row-D', 'row-H', 'row-S']);
    expect(v.piles[1].cards).toEqual(['5D', '6D', '7D', '8D', '9D']);
    expect(v.piles[1].count).toBe(5);
    expect(v.piles[0].cards).toEqual([]);
  });
  it('ässä sijoittuu riviin valinnan mukaan', () => {
    // low: ässä pelattavissa 2:n jälkeen, ei K:n jälkeen, ja näkyy rivin alussa
    const lo = mk({ hands: [['AD', '5C'], ['3C', '4C']], rows: { D: row('D', 2, 12) }, aceEnd: 'low', config: { aceEnd: 'low' } });
    expect(plays(lo, 0)).toContain('AD');
    const loK = mk({ hands: [['AD', '5C'], ['3C', '4C']], rows: { D: row('D', 3, 13) }, aceEnd: 'low', config: { aceEnd: 'low' } });
    expect(plays(loK, 0)).not.toContain('AD');
    const after = G.apply(lo, 0, play('AD')).state;
    expect(after.rows.D.lo).toBe(1);
    expect(after.rows.D.hi).toBe(12);
    const cards = G.view(after, 'spectator').piles[1].cards;
    expect(cards[0]).toBe('AD');
    expect(cards[cards.length - 1]).toBe('QD');
    // high: ässä pelattavissa K:n jälkeen, ei 2:n jälkeen, ja näkyy rivin lopussa
    const hi = mk({ hands: [['AD', '5C'], ['3C', '4C']], rows: { D: row('D', 3, 13) }, aceEnd: 'high', config: { aceEnd: 'high' } });
    expect(plays(hi, 0)).toContain('AD');
    const hiTwo = mk({ hands: [['AD', '5C'], ['3C', '4C']], rows: { D: row('D', 2, 12) }, aceEnd: 'high', config: { aceEnd: 'high' } });
    expect(plays(hiTwo, 0)).not.toContain('AD');
    const afterHi = G.apply(hi, 0, play('AD')).state;
    expect(afterHi.rows.D.hi).toBe(14);
    expect(afterHi.rows.D.lo).toBe(3);
    const cardsHi = G.view(afterHi, 'spectator').piles[1].cards;
    expect(cardsHi[cardsHi.length - 1]).toBe('AD');
    expect(cardsHi[0]).toBe('3D');
  });
  it('prevGives: jos edeltäjällä on vain yksi kortti, ask ohitetaan (pass)', () => {
    const s = mk({ config: { cannotPlay: 'prevGives' }, hands: [['KD'], ['3C', '4C'], ['5C', '6C']], turn: 1 });
    expect(plays(s, 1)).toEqual([]);
    expect(G.legalMoves(s, 1)).toEqual([{ type: 'pass' }]);
    expect(() => G.apply(s, 1, { type: 'ask' })).toThrow(IllegalMoveError);
    const r = G.apply(s, 1, { type: 'pass' }).state;
    expect(r.pendingFor).toBeNull();
    expect(r.turn).toBe(2);
    expect(r.hands[0]).toEqual(['KD']);
    // kaksi korttia: ask on laillinen
    const s2 = mk({ config: { cannotPlay: 'prevGives' }, hands: [['KD', 'QD'], ['3C', '4C'], ['5C', '6C']], turn: 1 });
    expect(G.legalMoves(s2, 1)).toEqual([{ type: 'ask' }]);
  });
  it('prevGives: vuoroteksti ja aktiivinen pelaaja', () => {
    const s = mk({ config: { cannotPlay: 'prevGives' }, hands: [['KD', '2H'], ['3C', '4C'], ['5C', '6C']] });
    const a = G.apply(s, 0, { type: 'ask' }).state;
    const v = G.view(a, 2);
    expect(v.activePlayers).toEqual([2]);
    expect(v.status).toContain('antaa');
  });
});

describe('ristiseiska: config ja tekstit', () => {
  it('presetit ovat kelvollisia', () => {
    for (const p of G.presets) expect(() => G.init({ ...base, ...p.config }, 3, 1)).not.toThrow();
  });
  it('tuntematon asetus hylätään', () => {
    expect(() => G.init({ ...base, aceEnd: 'x' as never }, 3, 1)).toThrow(ConfigError);
  });
  it('moveLabel on suomeksi', () => {
    expect(G.moveLabel(play('7C'))).toBe('Pelaa risti-7');
    expect(G.moveLabel(play('KD', 'high'))).toContain('ässä = 14');
    expect(G.moveLabel({ type: 'pass' })).toBe('Ohita');
  });
});
