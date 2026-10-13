import { describe, it, expect } from 'vitest';
import {
  seedRng,
  nextRandom,
  randomInt,
  shuffle,
  type RngState,
  chachaBlock,
} from '../../src/core/rng.ts';

function sequence(seed: number, count: number): number[] {
  const out: number[] = [];
  let state: RngState = seedRng(seed);
  for (let i = 0; i < count; i++) {
    const r = nextRandom(state);
    out.push(r.value);
    state = r.state;
  }
  return out;
}

describe('seedRng', () => {
  it('normalizes seeds to uint32', () => {
    const key = (w: string) => ({ key: w + '0'.repeat(56), n: 0 });
    expect(seedRng(-1)).toEqual(key('ffffffff'));
    expect(seedRng(2 ** 32 + 5)).toEqual(key('00000005'));
    expect(seedRng(1.9)).toEqual(key('00000001'));
    expect(seedRng(NaN)).toEqual(key('00000000'));
  });
});

describe('nextRandom', () => {
  it('same seed gives same sequence', () => {
    expect(sequence(42, 20)).toEqual(sequence(42, 20));
  });

  it('different seeds differ', () => {
    expect(sequence(1, 5)).not.toEqual(sequence(2, 5));
  });

  it('values are in [0, 1)', () => {
    for (const v of sequence(123, 1000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('state is a key plus a word counter and survives JSON', () => {
    let state: RngState = seedRng(7);
    for (let i = 0; i < 40; i++) state = nextRandom(state).state;
    expect(state.n).toBe(40);
    expect(state.key).toMatch(/^[0-9a-f]{64}$/);
    const copy = JSON.parse(JSON.stringify(state)) as RngState;
    expect(nextRandom(copy)).toEqual(nextRandom(state));
  });

  it('accepts a 256-bit hex seed and rejects malformed ones', () => {
    expect(seedRng('AB'.repeat(32))).toEqual({ key: 'ab'.repeat(32), n: 0 });
    expect(() => seedRng('abc')).toThrow(RangeError);
    expect(() => seedRng('g'.repeat(64))).toThrow(RangeError);
  });

  it('chachaBlock matches the RFC 8439 2.3.2 test vector', () => {
    const key = [0x03020100, 0x07060504, 0x0b0a0908, 0x0f0e0d0c, 0x13121110, 0x17161514, 0x1b1a1918, 0x1f1e1d1c];
    const block = chachaBlock(key, 1, [0x09000000, 0x4a000000, 0]);
    expect(block.slice(0, 4)).toEqual([0xe4e7f110, 0x15593bd1, 0x1fdd0f50, 0xc47120a3]);
    expect(block[15]).toBe(0x4e3c50a2);
  });
});

describe('randomInt', () => {
  it('returns integers in [0, n)', () => {
    let state: RngState = seedRng(99);
    for (let i = 0; i < 1000; i++) {
      const r = randomInt(state, 7);
      expect(Number.isInteger(r.value)).toBe(true);
      expect(r.value).toBeGreaterThanOrEqual(0);
      expect(r.value).toBeLessThan(7);
      state = r.state;
    }
  });

  it('throws for non-positive or non-integer n', () => {
    const s = seedRng(1);
    expect(() => randomInt(s, 0)).toThrow(RangeError);
    expect(() => randomInt(s, -1)).toThrow(RangeError);
    expect(() => randomInt(s, 1.5)).toThrow(RangeError);
    expect(() => randomInt(s, NaN)).toThrow(RangeError);
  });
});

describe('shuffle', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it('returns a permutation of the input', () => {
    const r = shuffle(items, seedRng(5));
    expect([...r.items].sort((a, b) => a - b)).toEqual(items);
  });

  it('is deterministic per seed', () => {
    expect(shuffle(items, seedRng(5))).toEqual(shuffle(items, seedRng(5)));
  });

  it('does not mutate the input', () => {
    const input = [1, 2, 3, 4];
    shuffle(input, seedRng(3));
    expect(input).toEqual([1, 2, 3, 4]);
  });

  it('advances state for length >= 2', () => {
    const s = seedRng(11);
    expect(shuffle([1, 2], s).state).not.toEqual(s);
    expect(shuffle(items, s).state).not.toEqual(s);
  });
});
