// Ristikontran botin siirtovalinta. Käyttää vain omaa kättä ja julkista tietoa (pelatut kortit, käsikoot),
// ei kurkita muiden käsiin. Sama arviointi kaikille boteille (myös autopilot/aikakatkaisu).
//
// Tikin voittotodennäköisyys (pMine) arvioidaan jokaiselle pelattavalle kortille: katsotaan, kuka voittaa
// tikin, jos kortti pelataan, ja millä todennäköisyydellä jäljellä olevat pelaajat voivat vielä ylittää sen
// (aloituskortin numeron näkemättömät kortit jakautuvat pelaajien käsikokojen suhteessa).
// - Punainen kurko (♥K/♦K) kahdella viimeisellä tikillä: lyödään vain tikkiin, jonka oma tiimi varmasti
//   voittaa; muuten lyödään muu laillinen kortti (kurko vain jos muuta ei ole).
// - Pistekortit (A, 10): niin kauan kuin molemmat tiimit eivät ole ottaneet akkaa, ne lyödään vain oman
//   tiimin voittavaan tikkiin; muuten lyödään halvin kortti. Kun molemmilla on akka, valinta on vapaa.

import type { BaseMove, BaseState } from '@korttipeli/engine';

interface TrickPlay { player: number; card: string; fromDeck: boolean }
interface RistikontraBotState {
  hands: string[][];
  deck: string[];
  trick: TrickPlay[];
  tricks: { winner: number; cards: string[] }[];
  config: { cleanseTricks: number };
}

const RANKS = 'A23456789TJQK';
const RED_KINGS = ['KH', 'KD'];
/** Oma tiimi voittaa tikin vähintään tällä todennäköisyydellä: pistekortin saa lyödä. */
const WIN_ENOUGH = 0.85;
/** Punainen kurko lyödään vain (käytännössä) varmaan omaan voittoon. */
const WIN_SURE = 0.999;

const rankIdx = (card: string): number => RANKS.indexOf(card[0]) + 1;

function points(card: string): number {
  switch (rankIdx(card)) {
    case 1: return 11;
    case 10: return 10;
    case 13: return 4;
    case 12: return 3;
    case 11: return 2;
    default: return 0;
  }
}

const isPointCard = (card: string): boolean => rankIdx(card) === 1 || rankIdx(card) === 10;

/** Molemmat tiimit ovat ottaneet akan (kuningattaren sisältävän tikin): suojaus ei ole enää tärkeä. */
export function bothTeamsDirty(state: Pick<RistikontraBotState, 'tricks'>): boolean {
  const dirty = [false, false];
  for (const t of state.tricks) if (t.cards.some((c) => rankIdx(c) === 12)) dirty[t.winner % 2] = true;
  return dirty[0] && dirty[1];
}

function tricksRemaining(s: RistikontraBotState): number {
  if (s.deck.length > 0) return Infinity;
  let max = 0;
  for (let p = 0; p < 4; p++) max = Math.max(max, s.hands[p].length + (s.trick.some((t) => t.player === p) ? 1 : 0));
  return max;
}

/** Todennäköisyys, että seat:n tiimi voittaa tikin, jos seat pelaa kortin `card`. */
export function trickWinProbability(s: RistikontraBotState, seat: number, card: string): number {
  const plays = [...s.trick.map((t) => ({ player: t.player, card: t.card })), { player: seat, card }];
  const leadRank = rankIdx(plays[0].card);
  let winner = plays[0].player;
  for (const p of plays) if (rankIdx(p.card) === leadRank) winner = p.player;

  const later: number[] = [];
  for (let i = 1; i < 4; i++) {
    const p = (seat + i) % 4;
    if (!plays.some((x) => x.player === p) && (s.hands[p].length > 0 || s.deck.length > 0)) later.push(p);
  }

  let seen = s.hands[seat].filter((c) => rankIdx(c) === leadRank).length;
  for (const t of s.tricks) seen += t.cards.filter((c) => rankIdx(c) === leadRank).length;
  seen += s.trick.filter((t) => rankIdx(t.card) === leadRank).length;
  const unseen = Math.max(0, 4 - seen);
  let unknownTotal = s.deck.length;
  for (let p = 0; p < 4; p++) if (p !== seat) unknownTotal += s.hands[p].length;

  // Viimeinen jäljellä olevista pelaajista, jolla on aloitusnumeron kortti, voittaa.
  const myTeam = seat % 2;
  let noOneAfter = 1;
  let pMine = 0;
  for (let i = later.length - 1; i >= 0; i--) {
    const q = unknownTotal > 0 ? s.hands[later[i]].length / unknownTotal : 0;
    const hold = 1 - (1 - q) ** unseen;
    if (later[i] % 2 === myTeam) pMine += noOneAfter * hold;
    noOneAfter *= 1 - hold;
  }
  if (winner % 2 === myTeam) pMine += noOneAfter;
  return pMine;
}

export function chooseRistikontraMove(state: BaseState<any>, seat: number, moves: BaseMove[], random: () => number): BaseMove {
  const s = state as unknown as RistikontraBotState;
  const plays = moves.filter((m) => m.type === 'play' && m.cards?.length === 1);
  const fromDeck = moves.find((m) => m.type === 'playFromDeck');
  if (plays.length === 0) return fromDeck ?? moves[0];
  if (plays.length === 1) return plays[0];

  const pick = <T>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
  let cands = plays.map((move) => {
    const card = move.cards![0];
    return { move, card, pts: points(card), p: trickWinProbability(s, seat, card) };
  });

  // Punainen kurko loppupelissä: vain varmasti omaan tikkiin, muuten muu kortti.
  if (tricksRemaining(s) <= s.config.cleanseTricks) {
    const sureKings = cands.filter((c) => RED_KINGS.includes(c.card) && c.p >= WIN_SURE);
    if (sureKings.length > 0) return pick(sureKings).move;
    const others = cands.filter((c) => !RED_KINGS.includes(c.card));
    if (others.length > 0) cands = others;
    else {
      const best = Math.max(...cands.map((c) => c.p));
      return pick(cands.filter((c) => c.p === best)).move;
    }
  }

  // Pistekorttien suojaus, kunnes molemmat tiimit ovat ottaneet akan.
  if (!bothTeamsDirty(s)) {
    const allowed = cands.filter((c) => !isPointCard(c.card) || c.p >= WIN_ENOUGH);
    if (allowed.length > 0) cands = allowed;
    const winning = cands.filter((c) => c.p >= WIN_ENOUGH);
    if (winning.length > 0) {
      const most = Math.max(...winning.map((c) => c.pts));
      return pick(winning.filter((c) => c.pts === most)).move;
    }
    const least = Math.min(...cands.map((c) => c.pts));
    return pick(cands.filter((c) => c.pts === least)).move;
  }
  return pick(cands).move;
}
