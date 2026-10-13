// Mulberry32 PRNG. The whole state is one uint32, so it fits in JSON game state.
export type RngState = number;

export function seedRng(seed: number): RngState {
  const n = Number.isNaN(seed) ? 0 : Math.floor(seed);
  return n >>> 0;
}

export function nextRandom(state: RngState): { value: number; state: RngState } {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: s };
}

// Integer in [0, n).
export function randomInt(state: RngState, n: number): { value: number; state: RngState } {
  if (!Number.isInteger(n) || n <= 0) {
    throw new RangeError(`randomInt requires a positive integer, got ${n}`);
  }
  const next = nextRandom(state);
  return { value: Math.floor(next.value * n), state: next.state };
}

// Fisher-Yates on a copy; the input array is not mutated.
export function shuffle<T>(
  items: readonly T[],
  state: RngState,
): { items: T[]; state: RngState } {
  const out = [...items];
  let s = state;
  for (let i = out.length - 1; i >= 1; i--) {
    const r = randomInt(s, i + 1);
    s = r.state;
    const j = r.value;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return { items: out, state: s };
}
