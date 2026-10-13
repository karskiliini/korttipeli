// Deterministinen RNG (xoshiro128**). Tila on neljä uint32-lukua, joten se mahtuu
// JSON-pelitilaan. Palvelin siementää pelit 128-bittisellä CSPRNG-siemenellä (heksamerkkijono),
// jottei siementä voi arvata nähdyistä korteista; numerosiemenet ovat testejä varten.
export type RngState = readonly [number, number, number, number];
export type Seed = number | string;

// splitmix32: laajentaa 32-bittisen numerosiemenen koko tilaksi.
function splitmix32(a: number): { value: number; next: number } {
  const next = (a + 0x9e3779b9) >>> 0;
  let t = next ^ (next >>> 16);
  t = Math.imul(t, 0x21f0aaad);
  t ^= t >>> 15;
  t = Math.imul(t, 0x735a2d97);
  t ^= t >>> 15;
  return { value: t >>> 0, next };
}

/** Numero (testit) tai täsmälleen 32 heksamerkkiä (128 bittiä, tuotanto). */
export function seedRng(seed: Seed): RngState {
  if (typeof seed === 'string') {
    if (!/^[0-9a-fA-F]{32}$/.test(seed)) throw new RangeError('Siemenen pitää olla 32 heksamerkkiä');
    const w = [0, 8, 16, 24].map((i) => parseInt(seed.slice(i, i + 8), 16) >>> 0);
    // Pelkkä nollatila on xoshiron kiintopiste.
    if (w.every((x) => x === 0)) w[0] = 1;
    return [w[0], w[1], w[2], w[3]];
  }
  let a = (Number.isNaN(seed) ? 0 : Math.floor(seed)) >>> 0;
  const w: number[] = [];
  for (let i = 0; i < 4; i++) {
    const r = splitmix32(a);
    w.push(r.value);
    a = r.next;
  }
  return [w[0], w[1], w[2], w[3]];
}

const rotl = (x: number, k: number): number => ((x << k) | (x >>> (32 - k))) >>> 0;

export function nextRandom(state: RngState): { value: number; state: RngState } {
  let [s0, s1, s2, s3] = state;
  const result = Math.imul(rotl(Math.imul(s1, 5), 7), 9) >>> 0;
  const t = (s1 << 9) >>> 0;
  s2 = (s2 ^ s0) >>> 0;
  s3 = (s3 ^ s1) >>> 0;
  s1 = (s1 ^ s2) >>> 0;
  s0 = (s0 ^ s3) >>> 0;
  s2 = (s2 ^ t) >>> 0;
  s3 = rotl(s3, 11);
  return { value: result / 4294967296, state: [s0, s1, s2, s3] };
}

// Kokonaisluku väliltä [0, n).
export function randomInt(state: RngState, n: number): { value: number; state: RngState } {
  if (!Number.isInteger(n) || n <= 0) {
    throw new RangeError(`randomInt requires a positive integer, got ${n}`);
  }
  const next = nextRandom(state);
  return { value: Math.floor(next.value * n), state: next.state };
}

// Fisher–Yates kopiolle; syötettä ei muuteta.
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
