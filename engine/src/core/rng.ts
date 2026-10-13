// Deterministinen RNG: ChaCha20-avainvirta 256-bittisestä siemenestä. Tila on avain +
// kulutettujen sanojen laskuri, joten se mahtuu JSON-pelitilaan ja replay toimii.
// Kryptografinen generaattori, koska pelaaja näkee osan sekoituksen tuloksesta (oman kätensä)
// eikä siitä saa pystyä päättelemään pakan loppua. Palvelin luo siemenen CSPRNG:llä
// (64 heksamerkkiä); numerosiemenet ovat vain testejä varten.
export interface RngState {
  /** 256-bittinen avain, 64 heksamerkkiä. */
  key: string;
  /** Montako 32-bittistä sanaa avainvirrasta on kulutettu. */
  n: number;
}
export type Seed = number | string;

const rotl = (x: number, k: number): number => ((x << k) | (x >>> (32 - k))) >>> 0;

function quarterRound(s: number[], a: number, b: number, c: number, d: number): void {
  s[a] = (s[a] + s[b]) >>> 0;
  s[d] = rotl(s[d] ^ s[a], 16);
  s[c] = (s[c] + s[d]) >>> 0;
  s[b] = rotl(s[b] ^ s[c], 12);
  s[a] = (s[a] + s[b]) >>> 0;
  s[d] = rotl(s[d] ^ s[a], 8);
  s[c] = (s[c] + s[d]) >>> 0;
  s[b] = rotl(s[b] ^ s[c], 7);
}

/** ChaCha20-lohko (RFC 8439 §2.3): 8 avainsanaa, laskuri, 3 nonce-sanaa → 16 sanaa. */
export function chachaBlock(
  key: readonly number[],
  counter: number,
  nonce: readonly number[] = [0, 0, 0],
): number[] {
  const init = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574, ...key, counter >>> 0, ...nonce];
  const s = [...init];
  for (let i = 0; i < 10; i++) {
    quarterRound(s, 0, 4, 8, 12);
    quarterRound(s, 1, 5, 9, 13);
    quarterRound(s, 2, 6, 10, 14);
    quarterRound(s, 3, 7, 11, 15);
    quarterRound(s, 0, 5, 10, 15);
    quarterRound(s, 1, 6, 11, 12);
    quarterRound(s, 2, 7, 8, 13);
    quarterRound(s, 3, 4, 9, 14);
  }
  return s.map((x, i) => (x + init[i]) >>> 0);
}

function keyWords(key: string): number[] {
  const words: number[] = [];
  for (let i = 0; i < 64; i += 8) words.push(parseInt(key.slice(i, i + 8), 16) >>> 0);
  return words;
}

/** Tuotanto: 64 heksamerkkiä CSPRNG:stä. Testit: mikä tahansa numero. */
export function seedRng(seed: Seed): RngState {
  if (typeof seed === 'string') {
    if (!/^[0-9a-f]{64}$/i.test(seed)) throw new RangeError('Siemenen pitää olla 64 heksamerkkiä');
    return { key: seed.toLowerCase(), n: 0 };
  }
  // Testisiemen: numero avaimen ensimmäiseen sanaan, loput nollia.
  const word = (Number.isNaN(seed) ? 0 : Math.floor(seed)) >>> 0;
  return { key: word.toString(16).padStart(8, '0') + '0'.repeat(56), n: 0 };
}

function nextWord(state: RngState): { word: number; state: RngState } {
  const block = chachaBlock(keyWords(state.key), Math.floor(state.n / 16));
  return { word: block[state.n % 16], state: { key: state.key, n: state.n + 1 } };
}

/** Liukuluku väliltä [0, 1). */
export function nextRandom(state: RngState): { value: number; state: RngState } {
  const r = nextWord(state);
  return { value: r.word / 4294967296, state: r.state };
}

/** Kokonaisluku väliltä [0, n), tasajakautunut (hylkäysotanta). */
export function randomInt(state: RngState, n: number): { value: number; state: RngState } {
  if (!Number.isInteger(n) || n <= 0 || n > 4294967296) {
    throw new RangeError(`randomInt requires a positive integer, got ${n}`);
  }
  const limit = 4294967296 - (4294967296 % n);
  let s = state;
  for (;;) {
    const r = nextWord(s);
    s = r.state;
    if (r.word < limit) return { value: r.word % n, state: s };
  }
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
