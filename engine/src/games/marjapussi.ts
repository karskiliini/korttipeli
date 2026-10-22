// Marjapussi: suomalainen tikkipeli, jossa tavoitellaan tasan 12 pistettä. Pelataan 4 pelaajalla
// pareittain (1+3 vs 2+4) tai 3 pelaajalla yksin (pirunpakka sivussa). Tikin voittaja voi ennen
// seuraavaa ajoa ilmoittaa kuningas+rouva-parin valtiksi (2 p) tai valtin jälkeen pikkuvaltiksi
// (1 p); nelinpelissä hän voi myös kysyä paria. Jaon pisteet: valtti 2, pikkuvaltit 1/kpl,
// voitto 1 (eniten mattia = ässiä ja kymppejä, tasan silmät), viimeinen tikki 1.
//
// Tulkinnat:
// - Pelaajia 3–4. Kahden pelaajan avomarjapussi jätetty pois (liian erilainen pelimuoto).
// - 3 pelaajaa: pirunpakka (36 kortilla 3, 32 kortilla 2 korttia) on pelin ulkopuolella piilossa
//   koko jaon eikä se kuulu kenellekään; kortit paljastetaan jaon päättyessä (tapahtuma).
//   Jos ♣A on pirunpakassa, ensimmäisen jaon aloittaa paikka 0.
// - Aloittaja: ensimmäisessä jaossa ♣A:n haltija, myöhemmin edellisen jaon aloittajan seuraaja.
//   Ensimmäisen tikin aloittaja ei voi ilmoittaa (ilmoittaja on aina tikin voittaja).
// - Aloituspakot ennen valttia: jos aloittajalla on ässä, hänen on aloitettava jollain ässällä
//   (ässäpakko); muuten, jos hänellä on pataa, hänen on aloitettava pataa (patapakko).
// - Tikkipakot: maantunnustus; ylimenopakko (jos tikin ylin kortti on aloitusmaata ja voi lyödä
//   korkeamman samaa maata, on pakko; jos tikki on jo valtitettu, mikä tahansa aloitusmaa kelpaa);
//   jos ei aloitusmaata ja valtti on ilmoitettu, on lyötävä valttia jos on, ja ylivaltitettava
//   jos voi.
// - Ilmoitus: yksi toimi (ilmoitus tai kysely) per tikinvoitto, ennen aloituskorttia. Jokainen maa
//   voidaan ilmoittaa vain kerran. Ilmoitettu pari jää käteen. Ensimmäinen ilmoitus on valtti,
//   sen jälkeiset pikkuvaltteja. Pikkuvaltin ilmoittajan on aloitettava sillä maalla; valtin
//   ilmoittajan valtilla, jos mustLeadTrump on päällä (jos aloittajalla ei ole maata, ei pakkoa).
// - Kysely (vain 4 pelaajaa): "kokonainen" = onko parilla K+Q samasta maasta (pari vastaa
//   totuudenmukaisesti maalla tai ei-vastauksella); "puolikas" + maa = aloittajalla on maasta
//   toinen puoli ja hän kysyy, onko parilla toinen puoli. Myönteinen vastaus on joukkueen
//   ilmoitus (valtti tai pikkuvaltti kuten ilmoituksessa). Vastaukset ovat julkisia.
// - Pisteet kirjataan jaon lopussa. Joukkue, jolla ei ole yhtään tikkiä, putoaa Porvooseen (0 p)
//   jaon pisteistä huolimatta. Yli 12 -> 7 p. Tasan 12 voittaa (jos useampi, kaikki voittavat).
// - Silmät: K 4, Q 3, J 2, A 1 (kymppi 0). Matit = ässät ja kympit. Tasatilanteessa piste jää pakkaan.
// - Pois jätetty: strongLeadForTrump, strongAceRule, askingBreaksPairs, winBy=matsAsPoints,
//   laistoAt12, huutopussi, 2 pelaajaa. Lisätty maxDeals (0 = ei rajaa) pelin päättymisen
//   varmistamiseksi; rajan täyttyessä eniten pisteitä saanut voittaa.

import type { Card, Suit } from '../core/cards.ts';
import type { Msg } from '../core/msg.ts';
import { finishedStatus, labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
import { deckOfRanks, rankOf, removeCards, SUITS, sortCards, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import { requireLegal } from '../core/moves.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type { Seed } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseMove,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  RuleCode,
  PlayerIndex,
  Viewer,
} from '../core/types.ts';

export interface MarjapussiConfig {
  deck: number;
  mustLeadTrump: boolean;
  winBy: string;
  maxDeals: number;
}

export type MarjapussiMove = BaseMove & {
  type: 'play' | 'declare' | 'ask' | 'answer';
  suit?: Suit | null;
  kind?: 'whole' | 'half';
};

export interface Declaration {
  suit: Suit;
  team: number;
  by: PlayerIndex;
  kind: 'trump' | 'small';
}

export interface MarjapussiState extends BaseState<MarjapussiConfig> {
  numTeams: number;
  /** Tikkivaihe: 'lead' aloittaja, 'play' muut, 'answer' pari vastaa kyselyyn. */
  stage: 'lead' | 'play' | 'answer';
  dealNo: number;
  dealLeader: PlayerIndex;
  leader: PlayerIndex;
  turn: PlayerIndex;
  /** Aloittaja on jo ilmoittanut/kysynyt tällä vuorolla (tai ei voi). */
  acted: boolean;
  trump: Suit | null;
  /** Maa, jolla aloittajan on aloitettava. */
  mustLead: Suit | null;
  ask: { kind: 'whole' | 'half'; suit?: Suit } | null;
  declared: Declaration[];
  hands: Card[][];
  devil: Card[];
  plays: { player: PlayerIndex; card: Card }[];
  /** Joukkueittain voitetut kortit. */
  taken: Card[][];
  tricksWon: number[];
  lastTrickTeam: number | null;
  /** Joukkueittain kokonaispisteet. */
  scores: number[];
}

export interface MarjapussiView extends BaseView {
  trump: Suit | null;
  stage: 'lead' | 'play' | 'answer';
  dealNo: number;
  teamScores: number[];
  declared: Declaration[];
  mustLead: Suit | null;
  leader: PlayerIndex;
}

export const marjapussiConfigSchema: ConfigSchema = {
  type: 'object',
  properties: {
    deck: {
      type: 'integer',
      title: 'Pakan koko',
      titleEn: 'Deck size',
      default: 36,
      enum: [36, 32],
      enumTitles: ['36 korttia (6–A)', '32 korttia (7–A)'],
      enumTitlesEn: ['36 cards (6–A)', '32 cards (7–A)'],
    },
    mustLeadTrump: {
      type: 'boolean',
      title: 'Valtin ilmoittaja aloittaa valtilla',
      titleEn: 'Trump declarer leads trump',
      default: true,
    },
    winBy: {
      type: 'string',
      title: 'Voittopisteen peruste',
      titleEn: 'Winning points basis',
      default: 'mats',
      enum: ['mats', 'eyes'],
      enumTitles: ['Matit (ässät ja kympit), tasan silmät', 'Pelkät silmät'],
      enumTitlesEn: ['Matit (aces and tens), ties by eyes', 'Eyes only'],
    },
    maxDeals: {
      type: 'integer',
      title: 'Jakojen enimmäismäärä (0 = ei rajaa)',
      titleEn: 'Maximum number of deals (0 = no limit)',
      default: 0,
      minimum: 0,
      maximum: 100,
    },
  },
};

export const marjapussiPresets: ConfigPreset<MarjapussiConfig>[] = [
  { id: 'traditional', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
  { id: 'deck32', name: '32 kortin pakka', nameEn: '32-card deck', config: { deck: 32 } },
  { id: 'eyes', name: 'Silmäpisteet', nameEn: 'Eye points', config: { winBy: 'eyes' } },
];

// ---------- Apufunktiot ----------

/** Voimajärjestys: A > 10 > K > Q > J > 9 > … > 6. */
export function rankValue(c: Card): number {
  const r = rankOf(c);
  if (r === 1) return 20;
  if (r === 10) return 19;
  return r;
}

const sortHand = (cards: readonly Card[]): Card[] => sortCards(cards, rankValue);

function deckRanks(deck: number): number[] {
  return deck === 36 ? [1, 6, 7, 8, 9, 10, 11, 12, 13] : [1, 7, 8, 9, 10, 11, 12, 13];
}

function teamOf(s: { numPlayers: number }, p: PlayerIndex): number {
  return s.numPlayers === 4 ? p % 2 : p;
}

function partnerOf(s: { numPlayers: number }, p: PlayerIndex): PlayerIndex | null {
  return s.numPlayers === 4 ? (p + 2) % 4 : null;
}

function isMat(c: Card): boolean {
  const r = rankOf(c);
  return r === 1 || r === 10;
}

function eyesOf(c: Card): number {
  switch (rankOf(c)) {
    case 13: return 4;
    case 12: return 3;
    case 11: return 2;
    case 1: return 1;
    default: return 0;
  }
}

const bySuit = (hand: readonly Card[], suit: Suit): Card[] => hand.filter((c) => suitOf(c) === suit);

/** Tikin tähän asti voittava lyönti. */
function bestPlay(plays: { player: PlayerIndex; card: Card }[], trump: Suit | null): { player: PlayerIndex; card: Card } {
  let best = plays[0];
  for (const p of plays.slice(1)) {
    const ps = suitOf(p.card);
    const bs = suitOf(best.card);
    if (ps === bs ? rankValue(p.card) > rankValue(best.card) : ps === trump && bs !== trump) best = p;
  }
  return best;
}

function leadCards(s: MarjapussiState, p: PlayerIndex): Card[] {
  const hand = s.hands[p];
  if (s.mustLead) {
    const same = bySuit(hand, s.mustLead);
    if (same.length) return same;
    return hand;
  }
  if (!s.trump) {
    const aces = hand.filter((c) => rankOf(c) === 1);
    if (aces.length) return aces;
    const spades = bySuit(hand, 'S');
    if (spades.length) return spades;
  }
  return hand;
}

function followCards(s: MarjapussiState, p: PlayerIndex): Card[] {
  const hand = s.hands[p];
  const led = suitOf(s.plays[0].card);
  const best = bestPlay(s.plays, s.trump).card;
  const same = bySuit(hand, led);
  if (same.length) {
    if (suitOf(best) === led) {
      const higher = same.filter((c) => rankValue(c) > rankValue(best));
      return higher.length ? higher : same;
    }
    return same;
  }
  if (s.trump) {
    const trumps = bySuit(hand, s.trump);
    if (trumps.length) {
      if (suitOf(best) === s.trump) {
        const higher = trumps.filter((c) => rankValue(c) > rankValue(best));
        return higher.length ? higher : trumps;
      }
      return trumps;
    }
  }
  return hand;
}

function playableCards(s: MarjapussiState, p: PlayerIndex): Card[] {
  return s.stage === 'lead' ? leadCards(s, p) : followCards(s, p);
}

function hasMarriage(hand: readonly Card[], suit: Suit): boolean {
  return hand.includes(`K${suit}`) && hand.includes(`Q${suit}`);
}

function isDeclared(s: MarjapussiState, suit: Suit): boolean {
  return s.declared.some((d) => d.suit === suit);
}

function dealHands(s: MarjapussiState): GameEvent[] {
  const deck = deckOfRanks(deckRanks(s.config.deck));
  const sh = shuffle(deck, s.rng);
  s.rng = sh.state;
  const n = s.numPlayers;
  const devilSize = n === 3 ? (deck.length % 3 === 0 ? 3 : deck.length % 3) : 0;
  const per = (deck.length - devilSize) / n;
  s.hands = [];
  for (let p = 0; p < n; p++) s.hands.push(sortHand(sh.items.slice(p * per, (p + 1) * per)));
  s.devil = sh.items.slice(n * per);
  s.plays = [];
  s.taken = Array.from({ length: s.numTeams }, () => []);
  s.tricksWon = Array(s.numTeams).fill(0);
  s.lastTrickTeam = null;
  s.trump = null;
  s.mustLead = null;
  s.ask = null;
  s.declared = [];
  s.dealNo += 1;
  if (s.dealNo === 1) {
    const ace = s.hands.findIndex((h) => h.includes('AC'));
    s.dealLeader = ace >= 0 ? ace : s.dealLeader;
  } else {
    s.dealLeader = (s.dealLeader + 1) % n;
  }
  s.leader = s.dealLeader;
  s.turn = s.leader;
  s.stage = 'lead';
  s.acted = true;
  const events: GameEvent[] = [{ type: 'deal', dealNo: s.dealNo, leader: s.leader }];
  for (let p = 0; p < n; p++) events.push({ type: 'hand', player: p, cards: [...s.hands[p]], visibleTo: [p] });
  return events;
}

function declare(s: MarjapussiState, by: PlayerIndex, suit: Suit, events: GameEvent[]): void {
  const kind = s.trump ? 'small' : 'trump';
  s.declared.push({ suit, team: teamOf(s, by), by, kind });
  if (kind === 'trump') {
    s.trump = suit;
    s.mustLead = s.config.mustLeadTrump ? suit : null;
  } else {
    s.mustLead = suit;
  }
  events.push({ type: 'declare', player: by, suit, kind });
}

function maxUnique(values: number[]): number | null {
  const max = Math.max(...values);
  const idx = values.flatMap((v, i) => (v === max ? [i] : []));
  return idx.length === 1 ? idx[0] : null;
}

function endDeal(s: MarjapussiState, events: GameEvent[]): void {
  const nt = s.numTeams;
  const pts: number[] = Array(nt).fill(0);
  for (const d of s.declared) pts[d.team] += d.kind === 'trump' ? 2 : 1;
  const mats = s.taken.map((cs) => cs.filter(isMat).length);
  const eyes = s.taken.map((cs) => cs.reduce((a, c) => a + eyesOf(c), 0));
  let winner: number | null;
  if (s.config.winBy === 'eyes') {
    winner = maxUnique(eyes);
  } else {
    const top = Math.max(...mats);
    const tied = mats.flatMap((m, i) => (m === top ? [i] : []));
    if (tied.length === 1) winner = tied[0];
    else {
      const k = maxUnique(tied.map((t) => eyes[t]));
      winner = k === null ? null : tied[k];
    }
  }
  if (winner !== null) pts[winner] += 1;
  if (s.lastTrickTeam !== null) pts[s.lastTrickTeam] += 1;
  const porvoo: number[] = [];
  for (let t = 0; t < nt; t++) {
    s.scores[t] += pts[t];
    if (s.tricksWon[t] === 0) {
      s.scores[t] = 0;
      porvoo.push(t);
    } else if (s.scores[t] > 12) {
      s.scores[t] = 7;
    }
  }
  events.push({
    type: 'deal_end',
    points: pts,
    mats,
    eyes,
    porvoo,
    scores: [...s.scores],
    devil: [...s.devil],
  });
  let winners = s.scores.flatMap((v, t) => (v === 12 ? [t] : []));
  if (winners.length === 0 && s.config.maxDeals > 0 && s.dealNo >= s.config.maxDeals) {
    const top = Math.max(...s.scores);
    winners = s.scores.flatMap((v, t) => (v === top ? [t] : []));
  }
  if (winners.length > 0) {
    const winPlayers = Array.from({ length: s.numPlayers }, (_, p) => p).filter((p) => winners.includes(teamOf(s, p)));
    const losePlayers = Array.from({ length: s.numPlayers }, (_, p) => p).filter((p) => !winners.includes(teamOf(s, p)));
    s.phase = 'finished';
    s.result = {
      winners: winPlayers,
      losers: losePlayers,
      scores: Array.from({ length: s.numPlayers }, (_, p) => s.scores[teamOf(s, p)]),
      ...summaryOf(`eng.marjapussi.result.${s.numPlayers === 4 ? 'pair' : 'seat'}.${winners.length}`, {
        ...Object.fromEntries(
          winners.map((t, i) => [String.fromCharCode(97 + i), s.numPlayers === 4 ? (t === 0 ? '1+3' : '2+4') : t + 1]),
        ),
        points: s.scores[winners[0]],
      }),
      details: { deals: s.dealNo, teamScores: [...s.scores] },
    };
    s.stage = 'lead';
    return;
  }
  events.push(...dealHands(s));
}

// ---------- Moduuli ----------

// ---------- Laittoman siirron selitys (sääntökoodit eng.rule.marjapussi.*) ----------

function explainMarjapussi(s: MarjapussiState, player: PlayerIndex, move: MarjapussiMove): RuleCode | null {
  const hand = s.hands[player];
  if (s.stage === 'answer') return move.type === 'answer' ? null : { code: 'marjapussi.mustAnswer' };
  if (move.type === 'answer') return { code: 'marjapussi.noQuestion' };
  if (move.type === 'declare' || move.type === 'ask') {
    if (s.stage !== 'lead') return { code: 'marjapussi.leaderOnly' };
    if (s.acted) return { code: 'marjapussi.oneActionPerTrick' };
    if (move.type === 'ask') return partnerOf(s, player) === null ? { code: 'marjapussi.askFourOnly' } : null;
    const suit = move.suit as Suit | null | undefined;
    if (!suit) return null;
    if (isDeclared(s, suit)) return { code: 'marjapussi.alreadyDeclared', params: { cardSuit: suit } };
    if (!hasMarriage(hand, suit)) return { code: 'marjapussi.noMarriage', params: { cardSuit: suit } };
    return null;
  }
  const cards = move.cards;
  if (!Array.isArray(cards) || cards.length !== 1) return cards && cards.length > 1 ? { code: 'marjapussi.oneCardOnly' } : null;
  const c = cards[0];
  if (!hand.includes(c)) return null;
  if (s.stage === 'lead') {
    if (s.mustLead && suitOf(c) !== s.mustLead && bySuit(hand, s.mustLead).length > 0) {
      return { code: 'marjapussi.mustLeadSuit', params: { cardSuit: s.mustLead } };
    }
    if (!s.mustLead && !s.trump) {
      if (rankOf(c) !== 1 && hand.some((x) => rankOf(x) === 1)) return { code: 'marjapussi.aceLead' };
      if (!hand.some((x) => rankOf(x) === 1) && suitOf(c) !== 'S' && bySuit(hand, 'S').length > 0) return { code: 'marjapussi.spadeLead' };
    }
    return null;
  }
  const led = suitOf(s.plays[0].card);
  const best = bestPlay(s.plays, s.trump).card;
  if (bySuit(hand, led).length > 0) {
    if (suitOf(c) !== led) return { code: 'marjapussi.followSuit', params: { cardSuit: led } };
    if (suitOf(best) === led && rankValue(c) < rankValue(best)) return { code: 'marjapussi.mustOvertake', params: { cardSuit: led } };
    return null;
  }
  if (s.trump && bySuit(hand, s.trump).length > 0) {
    if (suitOf(c) !== s.trump) return { code: 'marjapussi.mustTrump', params: { cardSuit: s.trump } };
    if (suitOf(best) === s.trump && rankValue(c) < rankValue(best)) return { code: 'marjapussi.mustOvertrump', params: { cardSuit: s.trump } };
  }
  return null;
}

function moveMsg(m: MarjapussiMove): Msg {
  switch (m.type) {
    case 'play':
      return msg('eng.marjapussi.move.play', { moveCard: m.cards![0] });
    case 'declare':
      return msg('eng.marjapussi.move.declare', { declareSuit: m.suit as Suit });
    case 'ask':
      return m.kind === 'whole' ? msg('eng.marjapussi.move.askWhole') : msg('eng.marjapussi.move.askHalf', { askSuit: m.suit as Suit });
    default:
      return m.suit ? msg('eng.marjapussi.move.answerYes', { answerSuit: m.suit }) : msg('eng.marjapussi.move.answerNo');
  }
}

export const marjapussi: GameModule<MarjapussiConfig, MarjapussiState, MarjapussiMove, MarjapussiView> = {
  id: 'marjapussi',
  name: 'Marjapussi',
  nameEn: 'Marjapussi',
  minPlayers: 3,
  maxPlayers: 4,
  configSchema: marjapussiConfigSchema,
  presets: marjapussiPresets,

  fullDeck(config) {
    return deckOfRanks(deckRanks(config.deck));
  },

  init(config, numPlayers, seed: Seed, dealer?: PlayerIndex) {
    checkPlayerCount(marjapussi, numPlayers);
    const cfg = resolveConfig<MarjapussiConfig>(marjapussiConfigSchema, config);
    const numTeams = numPlayers === 4 ? 2 : numPlayers;
    const s: MarjapussiState = {
      game: 'marjapussi',
      config: cfg,
      numPlayers,
      rng: seedRng(seed),
      phase: 'playing',
      result: null,
      numTeams,
      stage: 'lead',
      dealNo: 0,
      dealLeader: ((dealer ?? numPlayers - 1) + 1) % numPlayers,
      leader: 0,
      turn: 0,
      acted: true,
      trump: null,
      mustLead: null,
      ask: null,
      declared: [],
      hands: [],
      devil: [],
      plays: [],
      taken: [],
      tricksWon: [],
      lastTrickTeam: null,
      scores: Array(numTeams).fill(0),
    };
    dealHands(s);
    return s;
  },

  activePlayers(s) {
    return s.phase === 'finished' ? [] : [s.turn];
  },

  explainIllegal: explainMarjapussi,

  legalMoves(s, player) {
    if (s.phase === 'finished' || player !== s.turn) return [];
    const moves: MarjapussiMove[] = [];
    if (s.stage === 'answer') {
      const ask = s.ask!;
      const hand = s.hands[player];
      if (ask.kind === 'whole') {
        for (const suit of SUITS) if (!isDeclared(s, suit) && hasMarriage(hand, suit)) moves.push({ type: 'answer', suit });
      } else {
        const suit = ask.suit!;
        const asker = s.hands[s.leader];
        const need = asker.includes(`K${suit}`) ? `Q${suit}` : `K${suit}`;
        if (hand.includes(need)) moves.push({ type: 'answer', suit });
      }
      if (moves.length === 0) moves.push({ type: 'answer', suit: null });
      return moves;
    }
    for (const c of sortHand(playableCards(s, player))) moves.push({ type: 'play', cards: [c] });
    if (s.stage === 'lead' && !s.acted) {
      const hand = s.hands[player];
      for (const suit of SUITS) if (!isDeclared(s, suit) && hasMarriage(hand, suit)) moves.push({ type: 'declare', suit });
      if (partnerOf(s, player) !== null) {
        moves.push({ type: 'ask', kind: 'whole' });
        for (const suit of SUITS) {
          if (isDeclared(s, suit)) continue;
          if (hand.includes(`K${suit}`) !== hand.includes(`Q${suit}`)) moves.push({ type: 'ask', kind: 'half', suit });
        }
      }
    }
    return moves;
  },

  apply(state, player, move): ApplyResult<MarjapussiState> {
    requireLegal(marjapussi, state, player, move);
    const s: MarjapussiState = structuredClone(state);
    const events: GameEvent[] = [];
    if (move.type === 'declare') {
      declare(s, player, move.suit as Suit, events);
      s.acted = true;
    } else if (move.type === 'ask') {
      s.ask = move.kind === 'half' ? { kind: 'half', suit: move.suit as Suit } : { kind: 'whole' };
      s.stage = 'answer';
      s.turn = partnerOf(s, player)!;
      events.push({ type: 'ask', player, kind: move.kind, ...(move.kind === 'half' ? { suit: move.suit } : {}) });
    } else if (move.type === 'answer') {
      events.push({ type: 'answer', player, suit: move.suit ?? null });
      if (move.suit) declare(s, player, move.suit, events);
      s.ask = null;
      s.acted = true;
      s.stage = 'lead';
      s.turn = s.leader;
    } else {
      const c = move.cards![0];
      s.hands[player] = removeCards(s.hands[player], [c]);
      if (s.stage === 'lead') {
        s.mustLead = null;
        s.stage = 'play';
      }
      s.plays.push({ player, card: c });
      events.push({ type: 'play', player, card: c });
      if (s.plays.length < s.numPlayers) {
        s.turn = (s.turn + 1) % s.numPlayers;
      } else {
        const win = bestPlay(s.plays, s.trump);
        const team = teamOf(s, win.player);
        s.taken[team].push(...s.plays.map((p) => p.card));
        s.tricksWon[team] += 1;
        s.lastTrickTeam = team;
        events.push({ type: 'trick', winner: win.player, team, cards: s.plays.map((p) => p.card) });
        s.plays = [];
        if (s.hands.every((h) => h.length === 0)) {
          endDeal(s, events);
        } else {
          s.leader = win.player;
          s.turn = win.player;
          s.stage = 'lead';
          s.acted = false;
        }
      }
    }
    return { state: s, events };
  },

  view(s, viewer: Viewer): MarjapussiView {
    const players = s.hands.map((h, p) => ({
      handCount: h.length,
      ...(viewer === p ? { hand: sortHand(h) } : {}),
      score: s.scores[teamOf(s, p)],
      info: {
        joukkue: s.numPlayers === 4 ? (teamOf(s, p) === 0 ? '1+3' : '2+4') : p + 1,
        tikit: s.tricksWon[teamOf(s, p)],
      },
      infoMsg: { joukkue: msg('eng.marjapussi.info.team'), tikit: msg('eng.marjapussi.info.tricks') },
    }));
    const piles = [
      { id: 'trick', ...labelOf('eng.common.pile.table'), cards: s.plays.map((p) => p.card), count: s.plays.length },
      { id: 'devil', ...labelOf('eng.marjapussi.pile.devil'), cards: [], count: s.devil.length },
      ...s.taken.map((cs, t) => ({ id: `taken${t}`, ...labelOf('eng.marjapussi.pile.taken', { n: t + 1 }), cards: [], count: cs.length })),
    ];
    const suffix = s.stage === 'answer' ? 'answer' : s.mustLead ? 'lead' : 'plain';
    const status =
      s.phase === 'finished'
        ? s.result
          ? finishedStatus(s.result)
          : { status: '' }
        : statusOf(`eng.marjapussi.status.${s.trump ? 'trump' : 'none'}.${suffix}`, {
            deal: s.dealNo,
            ...(s.trump ? { trumpSuit: s.trump } : {}),
            ...(s.stage === 'answer' ? { seat: s.turn + 1 } : s.mustLead ? { leadSuit: s.mustLead } : {}),
          });
    return {
      game: s.game,
      viewer,
      numPlayers: s.numPlayers,
      phase: s.phase,
      result: s.result,
      activePlayers: s.phase === 'finished' ? [] : [s.turn],
      players,
      piles,
      ...status,
      trump: s.trump,
      stage: s.stage,
      dealNo: s.dealNo,
      teamScores: [...s.scores],
      declared: s.declared.map((d) => ({ ...d })),
      mustLead: s.mustLead,
      leader: s.leader,
    };
  },

  allCards(s) {
    return [...s.hands.flat(), ...s.devil, ...s.plays.map((p) => p.card), ...s.taken.flat()];
  },

  moveLabel: (m) => renderMsg(moveMsg(m)),
  moveMsg,

};
