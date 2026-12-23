// Yksinkertainen botti: valitsee satunnaisen lailliset siirrot, mutta välttää vapaaehtoisia
// "nosta/ohita"-siirtoja jos muutakin on (muuten esim. paskahousu venyy loputtomiin).

import type { BaseMove, BaseState, GameModule } from '@korttipeli/engine';
import { chooseRistikontraMove } from './botristikontra.ts';
import { chooseTractorMove } from './bottractor.ts';

/** Siirrot, joita botti/autopilot/aikakatkaisu ei koskaan valitse (ristikontran kielletyn punaisen kurkon yritys). */
const NEVER_BOT_TYPES = new Set(['tryRedKing']);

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
  if (r === '2') return card[1] === 'S' || card[1] === 'C' ? 90 : 2; // vain mustat kakkoset ovat kovia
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

/** Valepaskan botille annettava tieto: vain botin omasta kädestä ja julkisista tiedoista johdettu (ei kurkita pinoon). */
export interface ValepaskaInfo {
  /** Epäiltävä lyönti on mahdoton: ilmoitettua arvoa on kädessä + lyödyissä korteissa yli 4 (8 kahdella pakalla). */
  impossible?: boolean;
  /** Arvio todennäköisyydestä, että epäiltävä ilmoitus on valhe (0–1); puuttuu jos ei epäiltävää. */
  pLie?: number;
  /** Pinon koko ja onko kyseessä ilmoitettu kaato: vaikuttavat epäilyn arvoon. */
  pileSize?: number;
  burn?: boolean;
}

/** Prioriarvio: kuinka suuri osa ilmoituksista on rehellisiä. */
const HONEST_PRIOR = 0.8;
/** Perustaso, jonka alla valheen todennäköisyys ei vielä houkuta epäilemään (= 1 − HONEST_PRIOR). */
const LIE_BASE = 0.2;

function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** P(X >= k), X ~ hypergeometrinen: n korttia nostetaan joukosta U, jossa R on haluttua arvoa. */
export function hypergeomAtLeast(U: number, R: number, n: number, k: number): number {
  if (n > U) n = U;
  let p = 0;
  for (let x = k; x <= Math.min(R, n); x++) p += (choose(R, x) * choose(U - R, n - x)) / choose(U, n);
  return Math.min(1, p);
}

/**
 * Todennäköisyys, että k kortin ilmoitus arvolla r on valhe, kun botti näkee vain oman kätensä.
 * Rehellinen lyöjä (prioriosuus HONEST_PRIOR) pystyy ilmoitukseen vain jos hänellä on k kappaletta arvoa
 * (hypergeometrinen pHold lyöjän käsikoolla jäljellä olevista kopioista); bluffaaja voi ilmoittaa mitä
 * tahansa (vakiopaino 0,5). Posteriori: P(totta) = h·pHold / (h·pHold + (1−h)·0,5).
 */
export function lieProbability(args: { ownOfRank: number; claimCount: number; handOfPlayer: number; copies: number; deckTotal: number; ownHand: number }): number {
  const { ownOfRank, claimCount: k, handOfPlayer, copies, deckTotal, ownHand } = args;
  const R = copies - ownOfRank;
  if (k > R) return 1;
  const U = deckTotal - ownHand;
  const pHold = hypergeomAtLeast(U, R, Math.max(handOfPlayer, k), k);
  const truth = HONEST_PRIOR * pHold;
  return 1 - truth / (truth + (1 - HONEST_PRIOR) * 0.5);
}

/**
 * Epäilyn todennäköisyys: varmasti mahdoton aina; muuten kohtuullinen ja valheen todennäköisyyteen sidottu
 * (perustason LIE_BASE ylittävä osuus, katto 0,6), isompi pino ja kaato painavat enemmän. Pieni pohja pitää
 * epäilyn mahdollisena ja pelin kulun elävänä.
 */
export function challengeProbability(info: ValepaskaInfo): number {
  if (info.impossible) return 1;
  if (info.pLie === undefined) return 0.15;
  let p = Math.max(0, info.pLie - LIE_BASE);
  if ((info.pileSize ?? 0) >= 8) p *= 1.3;
  if (info.burn) p *= 1.5;
  return Math.min(0.6, Math.max(0.03, p));
}

/**
 * Valepaska (bluffMode): botti epäilee varmasti mahdottoman ilmoituksen ja muuten todennäköisyyden
 * mukaan (challengeProbability); lyö useimmiten rehellisesti (pienin arvo, eniten kortteja) mutta bluffaa
 * joskus, ja nostaa pinon vain jos lyötävää ei ole. Termination: bluffi on harvinainen ja epäily
 * muuttaa pinon käden korteiksi, joten kädet tyhjenevät lopulta. Vuoron ulkopuolella (vain challenge
 * laillinen) palauttaa null, jos botti ei epäile.
 */
function chooseValepaskaMove(moves: BaseMove[], random: () => number, info: ValepaskaInfo): BaseMove | null {
  const challenge = moves.find((m) => m.type === 'challenge')!;
  const accept = moves.find((m) => m.type === 'accept');
  if (info.impossible) return challenge;
  const pC = challengeProbability(info);
  if (moves.every((m) => m.type === 'challenge')) return random() < pC ? challenge : null;
  if (accept) return random() < Math.max(pC, 0.1) ? challenge : accept;
  const plays = moves.filter((m) => m.type === 'play');
  if (plays.length === 0) {
    // Ei lyötävää (kuollut pino): nosta tai epäile.
    return random() < Math.max(pC, 0.3) ? challenge : (moves.find((m) => m.type === 'pickUp') ?? challenge);
  }
  if (random() < pC) return challenge;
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
export function choosePaskahousuMove(allMoves: BaseMove[], pileSize: number, random: () => number, info: ValepaskaInfo = {}): BaseMove {
  let moves = allMoves.filter((m) => !NEVER_BOT_TYPES.has(m.type));
  // tryDeck on aina sallittu (tryDeckAlways), mutta botti kokeilee pakkaa vain jos sillä ei ole lyötävää.
  if (moves.some((m) => m.type === 'play' || m.type === 'playTable' || m.type === 'playHidden')) moves = moves.filter((m) => m.type !== 'tryDeck');
  if (moves.some((m) => m.type === 'challenge')) {
    // Ei-epäily (null) on mahdollinen vain pelkän epäilyn tilanteessa; tämä jaettu apuri palauttaa silloin epäilyn.
    return chooseValepaskaMove(moves, random, info) ?? moves.find((m) => m.type === 'challenge')!;
  }
  const swap = chooseSwapMove(moves);
  if (swap) return swap;
  // Neljä samaa: botti (ja autopilot/aikakatkaisu) kaataa aina.
  const burnFour = moves.find((m) => m.type === 'burnFour');
  if (burnFour) return burnFour;
  const active = moves.filter((m) => !PASSIVE_TYPES.has(m.type));
  const pool = active.length > 0 ? active : moves;
  const cardsOfMove = (m: BaseMove): string[] => {
    const card = (m as BaseMove & { card?: string }).card;
    return m.cards ?? (card ? [card] : []);
  };
  const only2 = active.length > 0 && active.every((m) => cardsOfMove(m).length > 0 && cardsOfMove(m).every((c) => c[0] === '2'));
  const pickUp = moves.find((m) => m.type === 'pickUp');
  // Tarkoituksellinen strateginen nosto: katkaisee kakkosketjun livelockin. createBotPicker on jo
  // palauttanut mahdollisen voittavan lyönnin ennen tätä heuristiikkaa, joten voittoa ei uhrata nostoon.
  if (only2 && pileSize > 0 && pickUp && random() < 0.8) return pickUp;
  if (random() < 0.75) return lowestRankMostCards(pool);
  return pool[Math.floor(random() * pool.length)];
}

interface RistiseiskaBotState {
  hands: string[][];
  rows: Record<string, { lo: number; hi: number }>;
  aceEnd: 'low' | 'high' | null;
}

const RANK_VALUE = 'A23456789TJQK';

/** Montako askelta kortti on rivin pelattavasta rajasta (0 = pelattavissa nyt; ässän arvo 1 tai 14 ässäpään mukaan). */
function ristiseiskaDistance(s: RistiseiskaBotState, card: string, aceEnd: 'low' | 'high' | null = s.aceEnd): number {
  let r = RANK_VALUE.indexOf(card[0]) + 1;
  if (r === 1 && aceEnd === 'high') r = 14;
  const row = s.rows[card[1]];
  if (r === 7) return row.lo === 0 ? 0 : 99;
  if (row.lo === 0) return Math.abs(r - 7) + 1;
  return r < 7 ? row.lo - r : r - row.hi;
}

/**
 * Risti-seiskan botti: antopelissä annetaan kortti, joka on kauimpana pelattavasta rajasta (vastaanottaja
 * hyötyy siitä vähiten); ässän arvon valinnassa (siirron kenttä ace) valitaan se pää, jossa botin omat
 * ässät pääsevät pelattaviksi nopeimmin. Muuten satunnainen aktiivinen siirto.
 */
function chooseRistiseiskaMove(state: RistiseiskaBotState, seat: number, moves: BaseMove[], random: () => number): BaseMove {
  const gives = moves.filter((m) => m.type === 'give');
  if (gives.length > 0) {
    const dist = (m: BaseMove): number => ristiseiskaDistance(state, m.cards![0]);
    const best = Math.max(...gives.map(dist));
    const pool = gives.filter((m) => dist(m) === best);
    return pool[Math.floor(random() * pool.length)];
  }
  const active = moves.filter((m) => !PASSIVE_TYPES.has(m.type));
  const pool = active.length > 0 ? active : moves;
  const pick = pool[Math.floor(random() * pool.length)];
  const ace = (pick as BaseMove & { ace?: 'low' | 'high' }).ace;
  if (!ace) return pick;
  const played = pick.cards![0];
  const aces = state.hands[seat].filter((c) => c[0] === 'A' && c !== played);
  const cost = (end: 'low' | 'high'): number => aces.reduce((sum, c) => sum + ristiseiskaDistance(state, c, end), 0);
  const [lowCost, highCost] = [cost('low'), cost('high')];
  const end = lowCost === highCost ? (random() < 0.5 ? 'low' : 'high') : lowCost < highCost ? 'low' : 'high';
  return moves.find((m) => m.cards?.[0] === played && (m as BaseMove & { ace?: string }).ace === end) ?? pick;
}

/** Palauttaa null vain vuoron ulkopuoliselle botille, joka päättää olla epäilemättä. */
export type BotPicker = (module: GameModule, state: BaseState<any>, seat: number) => BaseMove | null;

/**
 * Etsii Paskahousun laillisen lyönnin, joka vie pelaajan tällä siirrolla ulos. Valepaskassa
 * tyhjentävä lyönti jää ensin odottamaan mahdollista epäilyä, jolloin suositaan rehellistä ilmoitusta.
 */
function winningPaskahousuMove(module: GameModule, state: BaseState<object>, seat: number, moves: BaseMove[]): BaseMove | null {
  const paskahousuState = state as BaseState<object> & {
    hands: string[][];
    deck: string[];
    tableUp?: (string | null)[][];
    hidden?: (string | null)[][];
  };
  if (paskahousuState.deck.length > 0) return null;
  const live = (cards: readonly (string | null)[] | undefined): number => cards?.filter((card) => card !== null).length ?? 0;
  const cardsLeft = paskahousuState.hands[seat].length + live(paskahousuState.tableUp?.[seat]) + live(paskahousuState.hidden?.[seat]);
  let pending: BaseMove | null = null;
  for (const move of moves) {
    if (move.type !== 'play' && move.type !== 'playTable') continue;
    const tableCards = (move as BaseMove & { card?: string; tableCards?: string[] }).tableCards;
    const played = move.cards?.length ?? tableCards?.length ?? ((move as BaseMove & { card?: string }).card ? 1 : 0);
    if (played !== cardsLeft) continue;
    const next = module.apply(state, seat, move).state as BaseState<object> & {
      out?: boolean[];
      pendingOut?: number | null;
    };
    if (next.out?.[seat] || next.result?.winners.includes(seat)) return move;
    if (next.pendingOut === seat) {
      const claim = (move as BaseMove & { claim?: string }).claim;
      const honest = claim === undefined || move.cards?.every((card) => card[0] === claim);
      if (honest) return move;
      pending ??= move;
    }
  }
  return pending;
}

export function createBotPicker(random: () => number = createBotRandom()): BotPicker {
  return (module, state, seat) => {
    const moves: BaseMove[] = module.legalMoves(state, seat).filter((m: BaseMove) => !NEVER_BOT_TYPES.has(m.type));
    if (moves.length === 0) throw new Error('Botilla ei ole laillisia siirtoja');
    const active = moves.filter((m) => !PASSIVE_TYPES.has(m.type));
    const pool = active.length > 0 ? active : moves;
    if (module.id === 'paskahousu') {
      // Voittava lyönti ohittaa kaikki heuristiikat ja satunnaisuuden, myös vapaaehtoisen noston.
      const winning = winningPaskahousuMove(module, state, seat, moves);
      if (winning) return winning;
      const pile = (state as unknown as { pile: string[] }).pile;
      const info = valepaskaInfo(state, seat);
      // Valepaska: vuoron ulkopuolella epäily tai ei mitään (null).
      if (moves.some((m) => m.type === 'challenge')) return chooseValepaskaMove(moves, random, info);
      return choosePaskahousuMove(moves, pile.length, random, info);
    }
    if (module.id === 'ristiseiska') return chooseRistiseiskaMove(state as unknown as RistiseiskaBotState, seat, moves, random);
    if (module.id === 'ristikontra') return chooseRistikontraMove(state, seat, moves, random);
    if (module.id === 'tractor') return chooseTractorMove(module, state, seat, moves, random);
    return pool[Math.floor(random() * pool.length)];
  };
}

/** Valepaska: botin tieto viimeisimmästä ilmoituksesta omasta kädestä ja julkisista tiedoista (ei kurkita pinoon). */
export function valepaskaInfo(state: BaseState<any>, seat: number): ValepaskaInfo {
  const s = state as unknown as {
    config: { bluffMode?: string; twoDecks?: boolean };
    hands: string[][];
    claims?: number[];
    pile?: string[];
    burnPending?: boolean;
    lastPlay?: { player: number; count: number } | null;
  };
  if (s.config.bluffMode !== 'valepaska' || !s.lastPlay || !s.claims?.length) return {};
  const claim = s.claims[s.claims.length - 1];
  const ch = 'A23456789TJQK'[claim - 1];
  const copies = s.config.twoDecks ? 8 : 4;
  const own = s.hands[seat].filter((c) => c[0] === ch).length;
  const k = s.lastPlay.count;
  const pLie = lieProbability({
    ownOfRank: own,
    claimCount: k,
    // Lyöjän käsikoko ennen lyöntiä (kädet näkyvät lukumäärinä).
    handOfPlayer: s.hands[s.lastPlay.player].length + k,
    copies,
    deckTotal: s.config.twoDecks ? 104 : 52,
    ownHand: s.hands[seat].length,
  });
  return { impossible: own + k > copies, pLie, pileSize: s.pile?.length ?? 0, burn: s.burnPending === true };
}
