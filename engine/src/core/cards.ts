export const SUITS = ['C', 'D', 'H', 'S'] as const; // risti, ruutu, hertta, pata
export type Suit = (typeof SUITS)[number];
export type Rank = number; // 1 (ässä) … 13 (kuningas)
export type Card = string; // rank char + suit char, e.g. "AC", "7H", "TS", "KD"; jokerit "XR" ja "XB"
export const RANK_CHARS = 'A23456789TJQK'; // index = rank - 1

/** Jokerit (vain Tractorin pakassa). Niillä ei ole maata: tarkista isJoker ennen suitOf-kutsua. */
export const JOKER_RED: Card = 'XR';
export const JOKER_BLACK: Card = 'XB';

export function isJoker(c: unknown): boolean {
  return c === JOKER_RED || c === JOKER_BLACK;
}

const SUIT_NAMES: Record<Suit, string> = {
  C: 'risti',
  D: 'ruutu',
  H: 'hertta',
  S: 'pata',
};

const RANK_NAMES: readonly string[] = [
  'ässä', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jätkä', 'rouva', 'kuningas',
];

// Validates a card string and returns its rank and suit; throws if invalid.
function parse(c: Card): { rank: Rank; suit: Suit } {
  if (typeof c !== 'string' || c.length !== 2) {
    throw new Error(`Invalid card: ${String(c)}`);
  }
  const rankIndex = RANK_CHARS.indexOf(c[0]);
  const suit = c[1];
  if (rankIndex < 0 || !(SUITS as readonly string[]).includes(suit)) {
    throw new Error(`Invalid card: ${c}`);
  }
  return { rank: rankIndex + 1, suit: suit as Suit };
}

export function card(rank: Rank, suit: Suit): Card {
  if (!Number.isInteger(rank) || rank < 1 || rank > 13) {
    throw new RangeError(`Invalid rank: ${rank}`);
  }
  if (!(SUITS as readonly string[]).includes(suit)) {
    throw new RangeError(`Invalid suit: ${suit}`);
  }
  return RANK_CHARS[rank - 1] + suit;
}

/** Arvo 1–13; musta jokeri 14, punainen jokeri 15. */
export function rankOf(c: Card): Rank {
  if (isJoker(c)) return c === JOKER_RED ? 15 : 14;
  return parse(c).rank;
}

/** Kortin maa; heittää jokerille. */
export function suitOf(c: Card): Suit {
  return parse(c).suit;
}

export function isCard(x: unknown): x is Card {
  if (typeof x !== 'string') return false;
  if (isJoker(x)) return true;
  try {
    parse(x);
    return true;
  } catch {
    return false;
  }
}

export function standardDeck(): Card[] {
  return deckOfRanks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
}

export function deckOfRanks(ranks: readonly Rank[]): Card[] {
  const out: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of ranks) {
      out.push(card(rank, suit));
    }
  }
  return out;
}

/** Maan järjestysnumero lajitteluun; jokerit viimeisinä. */
function suitIndex(c: Card): number {
  return isJoker(c) ? SUITS.length : SUITS.indexOf(suitOf(c));
}

export function sortCards(
  cards: readonly Card[],
  rankValue: (c: Card) => number = rankOf,
): Card[] {
  return [...cards].sort((a, b) => {
    const diff = rankValue(a) - rankValue(b);
    if (diff !== 0) return diff;
    return suitIndex(a) - suitIndex(b);
  });
}

// Counts occurrences of each card.
function countCards(cards: readonly Card[]): Map<Card, number> {
  const counts = new Map<Card, number>();
  for (const c of cards) {
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return counts;
}

export function removeCards(from: readonly Card[], cards: readonly Card[]): Card[] {
  const out = [...from];
  for (const c of cards) {
    const idx = out.indexOf(c);
    if (idx < 0) {
      throw new Error(`Card not found: ${c}`);
    }
    out.splice(idx, 1);
  }
  return out;
}

export function hasCards(from: readonly Card[], cards: readonly Card[]): boolean {
  const counts = countCards(from);
  for (const c of cards) {
    const n = counts.get(c) ?? 0;
    if (n <= 0) return false;
    counts.set(c, n - 1);
  }
  return true;
}

export function sameMultiset(a: readonly Card[], b: readonly Card[]): boolean {
  // Same size and b contained in a implies identical multisets.
  return a.length === b.length && hasCards(a, b);
}

export function groupByRank(cards: readonly Card[]): Map<Rank, Card[]> {
  const groups = new Map<Rank, Card[]>();
  for (const c of cards) {
    const r = rankOf(c);
    const group = groups.get(r);
    if (group) {
      group.push(c);
    } else {
      groups.set(r, [c]);
    }
  }
  return groups;
}

export function cardName(c: Card): string {
  if (isJoker(c)) return c === JOKER_RED ? 'punainen jokeri' : 'musta jokeri';
  const { rank, suit } = parse(c);
  return `${SUIT_NAMES[suit]}-${RANK_NAMES[rank - 1]}`;
}
