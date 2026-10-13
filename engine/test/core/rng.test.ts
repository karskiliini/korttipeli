import { describe, it, expect } from 'vitest';
import {
  seedRng,
  nextRandom,
  randomInt,
  shuffle,
  type RngState,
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
    expect(seedRng(-1)).toBe(0xffffffff);
    expect(seedRng(2 ** 32 + 5)).toBe(5);
    expect(seedRng(1.9)).toBe(1);
    expect(seedRng(NaN)).toBe(0);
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

  it('state is four uint32 words and survives JSON', () => {
    let state: RngState = seedRng(7);
    for (let i = 0; i < 100; i++) {
      state = nextRandom(state).state;
      expect(state).toHaveLength(4);
      for (const w of state) {
        expect(Number.isInteger(w)).toBe(true);
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeLessThanOrEqual(0xffffffff);
      }
    }
    const copy = JSON.parse(JSON.stringify(state)) as RngState;
    expect(nextRandom(copy)).toEqual(nextRandom(state));
  });

  it('accepts a 128-bit hex seed and rejects malformed ones', () => {
    const a = seedRng('00112233445566778899aabbccddeeff');
    expect(a).toEqual([0x00112233, 0x44556677, 0x8899aabb, 0xccddeeff]);
    expect(seedRng('0'.repeat(32))).not.toEqual([0, 0, 0, 0]);
    expect(() => seedRng('abc')).toThrow(RangeError);
    expect(() => seedRng('g'.repeat(32))).toThrow(RangeError);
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
