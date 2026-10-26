// Risti-seiska: ylä- (8–K) ja alapakka (A–6) sulkeutuvat itsenäisesti (käyttäjän bugi 26.10.).
import { describe, it, expect } from 'vitest';
import { ristiseiska as G } from '../../src/games/ristiseiska.ts';
import type { RistiseiskaConfig, RistiseiskaMove, RistiseiskaState, Row } from '../../src/games/ristiseiska.ts';
import { defaultConfig } from '../../src/core/config.ts';
import type { Card, Suit } from '../../src/core/cards.ts';

const defaults = defaultConfig<RistiseiskaConfig>(G.configSchema);

function row(suit: Suit, lo: number, hi: number): Row {
  const ch = 'A23456789TJQK';
  const c = (r: number): Card => ch[(r === 14 ? 1 : r) - 1] + suit;
  const cards: Card[] = [c(7)];
  for (let r = 6; r >= lo; r--) cards.push(c(r));
  for (let r = 8; r <= hi; r++) cards.push(c(r));
  return { cards, lo, hi };
}

function mk(hand: Card[], r: Row, config: Partial<RistiseiskaConfig>, aceEnd?: 'low' | 'high' | null): RistiseiskaState {
  const s = G.init({ ...defaults, ...config }, 2, 5);
  return { ...s, hands: [hand, ['2C']], rows: { ...s.rows, D: r }, turn: 0, started: true, aceEnd: aceEnd !== undefined ? aceEnd : s.aceEnd };
}
const play = (c: Card, ace?: 'low' | 'high'): RistiseiskaMove => (ace ? { type: 'play', cards: [c], ace } : { type: 'play', cards: [c] });
const closes = (events: { type: string }[]) => events.filter((e) => e.type === 'close');
const sides = (s: RistiseiskaState) => {
  const v = G.view(s, 'spectator').rows.D;
  return { lowClosed: v.lowClosed, highClosed: v.highClosed, highCards: [...v.highCards], lowCards: [...v.lowCards] };
};

describe('ristiseiska: pakat sulkeutuvat itsenäisesti', () => {
  it('A = 1: K sulkee 8–K, myöhemmin A sulkee A–6; yläpuoli ei muutu eikä sulkeudu uudestaan', () => {
    const k = G.apply(mk(['KD', 'AD', '3C'], row('D', 2, 12), {}, 'low'), 0, play('KD'));
    expect(closes(k.events)).toMatchObject([{ suit: 'D', side: 'high' }]);
    const before = sides(k.state);
    expect(before).toMatchObject({ highClosed: true, lowClosed: false });
    const a = G.apply({ ...k.state, turn: 0 }, 0, play('AD'));
    expect(closes(a.events)).toMatchObject([{ suit: 'D', side: 'low' }]);
    expect(closes(a.events)).toHaveLength(1);
    expect(sides(a.state)).toMatchObject({ highClosed: true, lowClosed: true, highCards: before.highCards });
  });
  it('A = 1: A sulkee A–6 ensin, sitten K sulkee 8–K', () => {
    const a = G.apply(mk(['AD', 'KD', '3C'], row('D', 2, 12), {}, 'low'), 0, play('AD'));
    expect(closes(a.events)).toMatchObject([{ side: 'low' }]);
    const before = sides(a.state);
    const k = G.apply({ ...a.state, turn: 0 }, 0, play('KD'));
    expect(closes(k.events)).toMatchObject([{ side: 'high' }]);
    expect(closes(k.events)).toHaveLength(1);
    expect(sides(k.state)).toMatchObject({ highClosed: true, lowClosed: true, lowCards: before.lowCards });
  });
  it('A = 14: ässä sulkee 8–A, myöhemmin 2 sulkee vain alapuolen', () => {
    const a = G.apply(mk(['AD', '2D', '3C'], row('D', 3, 13), { aceEnd: 'high' }), 0, play('AD'));
    expect(closes(a.events)).toMatchObject([{ side: 'high' }]);
    const two = G.apply({ ...a.state, turn: 0 }, 0, play('2D'));
    expect(closes(two.events)).toMatchObject([{ side: 'low' }]);
    expect(closes(two.events)).toHaveLength(1);
    expect(sides(two.state)).toMatchObject({ highClosed: true, lowClosed: true });
  });
  it('valitaan pelin aikana: K valitsee A=1 ja sulkee yläpuolen, myöhempi A sulkee vain alapuolen', () => {
    const k = G.apply(mk(['KD', 'AD', '3C'], row('D', 2, 12), { aceEnd: 'chooseFirst' }, null), 0, play('KD', 'low'));
    expect(closes(k.events)).toMatchObject([{ side: 'high' }]);
    const a = G.apply({ ...k.state, turn: 0 }, 0, play('AD'));
    expect(closes(a.events)).toMatchObject([{ side: 'low' }]);
    expect(closes(a.events)).toHaveLength(1);
  });
});
