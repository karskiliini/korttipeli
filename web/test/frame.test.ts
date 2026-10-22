import { describe, expect, it } from 'vitest';
import { arrivalUid, composeFrame } from '../src/game/frame.ts';
import type { FrameFlight, ZoneMap } from '../src/game/frame.ts';

const zone = (cards: string[], count = cards.length) => ({ cards, count });

describe('composeFrame: saapuvat ja lähtevät kortit', () => {
  it('saapuva kortti on piilossa kohteessa kunnes lento laskeutuu; määrä on next miinus laskeutumattomat', () => {
    const prev: ZoneMap = { pile: zone(['4H']), hand: zone(['7C', 'KD']) };
    const next: ZoneMap = { pile: zone(['4H', '9S']), hand: zone(['7C', 'KD']) };
    const flights: FrameFlight[] = [{ card: '9S', from: 'hand', to: 'pile', startMs: 100, endMs: 600 }];
    const mid = composeFrame(prev, next, flights, 300);
    expect(mid.pile.cards).toEqual(['4H', '9S']);
    expect([...mid.pile.hidden]).toEqual(['9S#0']);
    expect(mid.pile.count).toBe(1);
    const done = composeFrame(prev, next, flights, 600);
    expect(done.pile.hidden.size).toBe(0);
    expect(done.pile.count).toBe(2);
  });

  it('lähtevä kortti näkyy lähteessä entisessä paikassaan, kunnes sen lento alkaa', () => {
    const prev: ZoneMap = { hand: zone(['2C', '7C', 'KD']), pile: zone([]) };
    const next: ZoneMap = { hand: zone(['2C', 'KD']), pile: zone(['7C']) };
    const flights: FrameFlight[] = [{ card: '7C', from: 'hand', to: 'pile', startMs: 400, endMs: 900 }];
    const early = composeFrame(prev, next, flights, 0);
    expect(early.hand.cards).toEqual(['2C', '7C', 'KD']);
    expect(early.hand.count).toBe(3);
    expect(early.pile.count).toBe(0);
    const flying = composeFrame(prev, next, flights, 500);
    expect(flying.hand.cards).toEqual(['2C', 'KD']);
    expect(flying.hand.count).toBe(2);
    expect([...flying.pile.hidden]).toEqual(['7C#0']);
  });

  it('kahdella pakalla vain uusi esiintymä piilotetaan', () => {
    const next: ZoneMap = { pile: zone(['5H', '9S', '5H']) };
    const flights: FrameFlight[] = [{ card: '5H', from: null, to: 'pile', startMs: 0, endMs: 500 }];
    const f = composeFrame({ pile: zone(['5H', '9S']) }, next, flights, 100);
    expect([...f.pile.hidden]).toEqual(['5H#1']);
    // Kaksi saapuvaa samaa korttia: molemmat uudet esiintymät, vanha ei.
    const two = composeFrame({ pile: zone(['9S']) }, { pile: zone(['9S', '5H', '5H']) }, [flights[0], flights[0]], 100);
    expect([...two.pile.hidden].sort()).toEqual(['5H#0', '5H#1']);
    expect(arrivalUid(['5H', '9S', '5H'], '5H', new Set(['5H#1']))).toBe('5H#0');
    expect(arrivalUid(['9S'], '5H', new Set())).toBeNull();
  });

  it('selkäpuolinen kortti vaikuttaa vain määrään (ei uid-piilotusta)', () => {
    const prev: ZoneMap = { 'seat:1': zone([], 3), deck: zone([], 20) };
    const next: ZoneMap = { 'seat:1': zone([], 4), deck: zone([], 19) };
    const flights: FrameFlight[] = [{ card: null, from: 'deck', to: 'seat:1', startMs: 300, endMs: 800 }];
    const mid = composeFrame(prev, next, flights, 200);
    expect(mid['seat:1'].count).toBe(3);
    expect(mid.deck.count).toBe(20);
    const done = composeFrame(prev, next, flights, 800);
    expect(done['seat:1'].count).toBe(4);
    expect(done.deck.count).toBe(19);
  });
});
