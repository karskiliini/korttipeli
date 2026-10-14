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

/** Valepaskan botille annettava (julkisesti pääteltävissä oleva) tieto. */
export interface ValepaskaInfo {
  /** Epäiltävä lyönti on mahdoton: ilmoitettua arvoa on kädessä + lyödyissä korteissa yli 4 (8 kahdella pakalla). */
  impossible?: boolean;
}

/**
 * Valepaska (bluffMode): botti epäilee varmasti mahdottoman ilmoituksen, muuten silloin tällöin
 * (kaatoilmoitusta useammin); lyö useimmiten rehellisesti (pienin arvo, eniten kortteja) mutta bluffaa
 * joskus, ja nostaa pinon vain jos lyötävää ei ole. Termination: bluffi on harvinainen ja epäily
 * muuttaa pinon käden korteiksi, joten kädet tyhjenevät lopulta.
 */
function chooseValepaskaMove(moves: BaseMove[], random: () => number, info: ValepaskaInfo): BaseMove {
  const challenge = moves.find((m) => m.type === 'challenge')!;
  const accept = moves.find((m) => m.type === 'accept');
  if (info.impossible) return challenge;
  if (accept) return random() < 0.35 ? challenge : accept;
  const plays = moves.filter((m) => m.type === 'play');
  if (plays.length === 0) {
    // Ei lyötävää (kuollut pino): nosta tai epäile.
    return random() < 0.4 ? challenge : (moves.find((m) => m.type === 'pickUp') ?? challenge);
  }
  if (random() < 0.15) return challenge;
  const honest = plays.filter((m) => m.cards?.[0]?.[0] === (m as BaseMove & { claim?: string }).claim);
  const bluffs = plays.filter((m) => m.cards?.[0]?.[0] !== (m as BaseMove & { claim?: string }).claim);
  if (bluffs.length > 0 && (honest.length === 0 || random() < 0.2)) {
    // Bluffi: yksi kortti, satunnainen laillinen ilmoitus.
    const singles = bluffs.filter((m) => m.cards?.length === 1);
    const pool = singles.length > 0 ? singles : bluffs;
    return pool[Math.floor(random() * pool.length)];
  }
  return lowestRankMostCards(honest);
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
export function choosePaskahousuMove(moves: BaseMove[], pileSize: number, random: () => number, info: ValepaskaInfo = {}): BaseMove {
  if (moves.some((m) => m.type === 'challenge')) return chooseValepaskaMove(moves, random, info);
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
      return choosePaskahousuMove(moves, pile.length, random, valepaskaInfo(state, seat));
    }
    return pool[Math.floor(random() * pool.length)];
  };
}

/** Valepaska: onko viimeisin ilmoitus mahdoton botin oman käden perusteella (ei kurkita pinoon). */
export function valepaskaInfo(state: BaseState<any>, seat: number): ValepaskaInfo {
  const s = state as unknown as { config: { bluffMode?: string; twoDecks?: boolean }; hands: string[][]; claims?: number[]; lastPlay?: { count: number } | null };
  if (s.config.bluffMode !== 'valepaska' || !s.lastPlay || !s.claims?.length) return {};
  const claim = s.claims[s.claims.length - 1];
  const ch = 'A23456789TJQK'[claim - 1];
  const own = s.hands[seat].filter((c) => c[0] === ch).length;
  return { impossible: own + s.lastPlay.count > (s.config.twoDecks ? 8 : 4) };
}
