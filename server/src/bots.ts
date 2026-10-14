// Yksinkertainen botti: valitsee satunnaisen lailliset siirrot, mutta välttää vapaaehtoisia
// "nosta/ohita"-siirtoja jos muutakin on (muuten esim. paskahousu venyy loputtomiin).

import type { BaseMove, BaseState, GameModule } from '@korttipeli/engine';

const PASSIVE_TYPES = new Set(['pickUp', 'draw', 'pass']);

/** Pieni deterministinen PRNG (mulberry32); botin oma lähde, ei kosketa pelin rng:ään. */
export function createBotRandom(seed: number = (Math.random() * 2 ** 32) >>> 0): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Paskahousun heuristiikka: pienin pelattava arvo ja siitä mahdollisimman monta korttia; muuten ensimmäinen. */
function lowestRankMostCards(pool: BaseMove[]): BaseMove {
  const first = pool[0];
  if (first.type !== 'play' || !first.cards?.length) return first;
  const rank = first.cards[0][0];
  let best = first;
  for (const m of pool) {
    if (m.type === 'play' && m.cards?.[0]?.[0] === rank && m.cards.length > (best.cards?.length ?? 0)) best = m;
  }
  return best;
}

/** Pöytäkortin arvokkuus vaihtovaiheessa: kaataja/nollaaja (10, 2, A) parhaita, sitten korkeat kortit. */
function keepScore(card: string): number {
  const r = card[0];
  if (r === 'T') return 100;
  if (r === '2') return 90;
  if (r === 'A') return 80;
  const v = 'A23456789TJQK'.indexOf(r) + 1;
  return v;
}

/**
 * Vaihtovaihe: tehdään vain vaihto, joka nostaa pöytäkortin arvokkuutta (korkea/2/10 pöydälle,
 * matala käteen). Kokonaisarvo kasvaa joka vaihdolla, joten vaihdot loppuvat ja ready tulee aina.
 */
function chooseSwapMove(moves: BaseMove[]): BaseMove | null {
  const ready = moves.find((m) => m.type === 'ready');
  if (!ready) return null;
  let best: BaseMove | null = null;
  let bestGain = 0;
  for (const m of moves) {
    const table = (m as BaseMove & { table?: string }).table;
    if (m.type !== 'swap' || !m.cards || m.cards.length !== 1 || !table) continue;
    const gain = keepScore(m.cards[0]) - keepScore(table);
    if (gain > bestGain) {
      best = m;
      bestGain = gain;
    }
  }
  return best ?? ready;
}

/**
 * Paskahousun siirtovalinta. Täysin satunnainen pelaaja ei pääse eroon korteistaan (peli voi kestää
 * kymmeniätuhansia siirtoja), joten useimmiten pelataan pienin sopiva arvo ja siitä mahdollisimman
 * monta korttia (legalMoves on arvojärjestyksessä), ja välillä satunnainen siirto.
 * Kakkosketju: jos ainoat pelattavat kortit ovat kakkosia pinon päälle, kakkosia kierrättävät
 * pelaajat jäävät loputtomaan nostosykliin (pöytä-/piilokortteihin ei koskaan päästä; havaittu
 * livelock ruotsalaisella muunnelmalla) → silloin useimmiten nostetaan pino.
 * Jaettu testiasiakkaan (server/test/helpers.ts) kanssa.
 */
export function choosePaskahousuMove(moves: BaseMove[], pileSize: number, random: () => number): BaseMove {
  const swap = chooseSwapMove(moves);
  if (swap) return swap;
  const active = moves.filter((m) => !PASSIVE_TYPES.has(m.type));
  const pool = active.length > 0 ? active : moves;
  const cardsOfMove = (m: BaseMove): string[] => {
    const card = (m as BaseMove & { card?: string }).card;
    return m.cards ?? (card ? [card] : []);
  };
  const only2 = active.length > 0 && active.every((m) => cardsOfMove(m).length > 0 && cardsOfMove(m).every((c) => c[0] === '2'));
  const pickUp = moves.find((m) => m.type === 'pickUp');
  if (only2 && pileSize > 0 && pickUp && random() < 0.8) return pickUp;
  if (random() < 0.75) return lowestRankMostCards(pool);
  return pool[Math.floor(random() * pool.length)];
}

export type BotPicker = (module: GameModule, state: BaseState<any>, seat: number) => BaseMove;

export function createBotPicker(random: () => number = createBotRandom()): BotPicker {
  return (module, state, seat) => {
    const moves: BaseMove[] = module.legalMoves(state, seat);
    if (moves.length === 0) throw new Error('Botilla ei ole laillisia siirtoja');
    const active = moves.filter((m) => !PASSIVE_TYPES.has(m.type));
    const pool = active.length > 0 ? active : moves;
    if (module.id === 'paskahousu') {
      const pile = (state as unknown as { pile: string[] }).pile;
      return choosePaskahousuMove(moves, pile.length, random);
    }
    return pool[Math.floor(random() * pool.length)];
  };
}
