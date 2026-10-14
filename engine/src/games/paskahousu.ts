// Paskahousu – suomalainen häviäjäpeli: kortit pitää päästä eroon, viimeinen kortillinen häviää.
// Pelaajia 2–8 (suositus 3–6), 52 kortin pakka. Sääntödokumentti: rules/paskahousu.md.
//
// Tulkinnat:
// - Arvojärjestys 3 < … < K < A; kakkonen on erikoinen. Pinoon lyödään vähintään yhtä suuri kortti.
// - Aloittaja: jaetuista korteista pienimmän (3, sitten 4 …; tasatilanteessa maajärjestys
//   risti < ruutu < hertta < pata) haltija. Aloituskorttia ei ole pakko pelata.
// - Siirrot: play (yksi tai useampi samanarvoinen kortti), tryDeck (pakan päällimmäinen paljastetaan;
//   käy -> lyödään, muuten kortti ja pino nostetaan käteen) ja pickUp (nosta pino).
//   tryDeck on sallittu vain, jos kädessä ei ole yhtään sopivaa korttia ja pakkaa on jäljellä.
//   pickUp on aina sallittu, kun pinossa on kortteja (myös vapaaehtoisesti).
// - Käsi täydennetään handSize:en jokaisen pelatun kortin/kaadon jälkeen, kunnes pakka loppuu.
// - 10 kaataa, kun päällä on 3–9 (hardTwo=false: myös kakkonen, koska se on tällöin pienin kortti,
//   eli 10 kaataa 2–9; aceIsHigh14: 10 kaataa minkä tahansa kortin). Ässä kaataa, kun
//   päällä on kuvakortti J/Q/K (aceIsHigh14: ässä on tavallinen ylin kortti, arvo 14). Ässä ja 10
//   voi muuten pelata normaalin vähintään-yhtä-suuri-säännön mukaan (esim. ässä 3–9:n päälle ei kaada).
//   Kaadossa pino ja kaataja poistetaan ("Poistetut") ja kaataja jatkaa.
// - 10 (ja ässä, jos ei aceIsHigh14) tyhjään pöytään ei kaada: se jää pinoon ja seuraavan pelaajan
//   ainoa siirto on nostaa se (hän menettää vuoronsa, nosto päättää vuoron).
// - hardTwo (oletus): kakkonen käy minkä tahansa päälle paitsi elävän 10:n tai ässän (sääntödokumentin
//   "paitsi 10/A"; kaatajakorttien päälle ei lyödä kakkosta) ja sen päälle voi lyödä vain toisen kakkosen.
//   anyOnTwo: kakkosen päälle saa lyödä mitä tahansa (kakkonen on "nollaaja"). Ilman hardTwo:ta
//   kakkonen on tavallinen pienin kortti (arvo 2) eikä sillä ole erityisvoimia.
// - multiCardMaxRank: useita samanarvoisia kortteja saa lyödä kerralla, jos kortin arvo (3–13, ässä 14,
//   kakkonen 15) on enintään tämä; 15 = ei rajaa. Kaikki suitit-yhdistelmät ovat erillisiä siirtoja.
// - minRankForFaceCards: kuvakortin (J/Q/K) saa lyödä vain päälle, jonka arvo on vähintään tämä
//   (tyhjään pöytään saa aina). 3 = ei rajoitusta.
// - fourOfKindBurns: jos pinon neljä päällimmäistä korttia ovat samanarvoiset, pino poistetaan ja
//   viimeisen lyöjä jatkaa.
// - Peli päättyy, kun vain yksi pelaaja on vielä kortillinen: hän on paskahousu (losers), muut voittajia
//   (winners = tyhjäksi pääsyn järjestys). Tyhjäksi päässeet ohitetaan vuorossa.
// - Pois jätetyt muunnelmat: faceDownTableCards (pöytä- ja piilokortit) ja bluffMode (valepaska).

import type { Card } from '../core/cards.ts';
import { SUITS, cardName, groupByRank, rankOf, removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import { requireLegal } from '../core/moves.ts';
import type { Seed } from '../core/rng.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  PileView,
  PlayerIndex,
  PlayerView,
  Viewer,
} from '../core/types.ts';

export interface PaskahousuConfig {
  handSize: number;
  aceIsHigh14: boolean;
  hardTwo: boolean;
  anyOnTwo: boolean;
  multiCardMaxRank: number;
  minRankForFaceCards: number;
  fourOfKindBurns: boolean;
}

export interface PaskahousuState extends BaseState<PaskahousuConfig> {
  hands: Card[][];
  /** Nostopakka, päällimmäinen = viimeinen. */
  deck: Card[];
  /** Pelipino, päällimmäinen = viimeinen. */
  pile: Card[];
  /** Kaadetut kortit. */
  removed: Card[];
  current: PlayerIndex;
  /** Tyhjäksi päässeet. */
  out: boolean[];
  /** Tyhjäksi pääsyn järjestys. */
  finishOrder: PlayerIndex[];
  /** Pinon päällä on tyhjään pöytään lyöty 10/ässä: seuraavan on nostettava pino. */
  dead: boolean;
}

export type PaskahousuMove =
  | { type: 'play'; cards: Card[] }
  | { type: 'tryDeck' }
  | { type: 'pickUp' };

export interface PaskahousuView extends BaseView {
  current: PlayerIndex;
  /** Pinon päällä on kaatamaton 10/ässä, joka pitää nostaa. */
  dead: boolean;
}

export const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    handSize: {
      type: 'integer',
      title: 'Kädessä kortteja',
      description: 'Käsi täydennetään tähän määrään niin kauan kuin pakkaa riittää.',
      default: 5,
      enum: [5, 6],
      enumTitles: ['5 korttia', '6 korttia'],
    },
    aceIsHigh14: {
      type: 'boolean',
      title: 'Ässä ylin (ei kaada)',
      description: 'Ässä on tavallinen ylin kortti; 10 kaataa minkä tahansa kortin.',
      default: false,
    },
    hardTwo: {
      type: 'boolean',
      title: 'Kova kakkonen',
      description: 'Kakkonen käy minkä päälle tahansa; sen päälle vain toinen kakkonen. Muuten kakkonen on pienin kortti.',
      default: true,
    },
    anyOnTwo: {
      type: 'boolean',
      title: 'Kakkosen päälle mikä tahansa',
      description: 'Kova kakkonen ei estä muita kortteja: sen päälle saa lyödä mitä tahansa.',
      default: false,
    },
    multiCardMaxRank: {
      type: 'integer',
      title: 'Useat kortit enintään arvoon',
      description: 'Samanarvoisia kortteja saa lyödä kerralla, jos arvo on enintään tämä (J=11, Q=12, K=13, A=14, 15 = ei rajaa).',
      default: 7,
      minimum: 3,
      maximum: 15,
    },
    minRankForFaceCards: {
      type: 'integer',
      title: 'Kuvakortin vähimmäispohja',
      description: 'Kuvakortin saa lyödä vain vähintään tämänarvoisen kortin päälle (3 = ei rajoitusta).',
      default: 3,
      minimum: 3,
      maximum: 10,
    },
    fourOfKindBurns: {
      type: 'boolean',
      title: 'Neljä samaa kaataa',
      description: 'Neljä samanarvoista korttia peräkkäin pinon päällä poistaa pinon.',
      default: false,
    },
  },
};

export const presets: ConfigPreset<PaskahousuConfig>[] = [
  { id: 'perinteinen', name: 'Perinteinen', config: {} },
  { id: 'kuusi-korttia', name: 'Kuusi korttia, ässä ylin', config: { handSize: 6, aceIsHigh14: true } },
  { id: 'neloset', name: 'Neljä samaa kaataa', config: { fourOfKindBurns: true, multiCardMaxRank: 15 } },
];

// ---------- Apufunktiot ----------

/** Vertailuarvo pinossa: 3…K = 3…13, ässä 14, kakkonen 2 (kova kakkonen käsitellään erikseen). */
function value(c: Card): number {
  const r = rankOf(c);
  return r === 1 ? 14 : r;
}

/** Käden/aloituksen järjestys: 3 … K, A, 2. */
function rankHandValue(r: number): number {
  return r === 1 ? 14 : r === 2 ? 15 : r;
}

function handValue(c: Card): number {
  return rankHandValue(rankOf(c));
}

function sortHand(cards: readonly Card[]): Card[] {
  return sortCards(cards, handValue);
}

/** Voiko tämän arvoisen kortin lyödä pinon päälle. */
function canPlayRank(cfg: PaskahousuConfig, pile: readonly Card[], dead: boolean, rank: number): boolean {
  if (dead) return false;
  if (pile.length === 0) return true;
  const top = pile[pile.length - 1];
  const topRank = rankOf(top);
  if (topRank === 2 && cfg.hardTwo) return rank === 2 || cfg.anyOnTwo;
  // Kova kakkonen käy kaiken päälle paitsi 10:n ja ässän (kaatajakortit).
  if (rank === 2) return cfg.hardTwo ? topRank !== 10 && topRank !== 1 : topRank === 2;
  if (rank === 10 && cfg.aceIsHigh14) return true;
  const v = rank === 1 ? 14 : rank;
  const tv = value(top);
  if (v < tv) return false;
  if (rank >= 11 && rank <= 13 && tv < cfg.minRankForFaceCards) return false;
  return true;
}

function multiAllowed(cfg: PaskahousuConfig, rank: number): boolean {
  const v = rank === 1 ? 14 : rank === 2 ? 15 : rank;
  return v <= cfg.multiCardMaxRank;
}

/** Kaikki k-kokoiset osajoukot (järjestys säilyy). */
function combinations(items: readonly Card[], k: number): Card[][] {
  const out: Card[][] = [];
  const walk = (start: number, acc: Card[]): void => {
    if (acc.length === k) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < items.length; i++) {
      acc.push(items[i]);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

function nextActive(s: PaskahousuState, from: PlayerIndex): PlayerIndex {
  for (let i = 1; i <= s.numPlayers; i++) {
    const p = (from + i) % s.numPlayers;
    if (!s.out[p]) return p;
  }
  return from;
}

function playableFromHand(s: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
  const moves: PaskahousuMove[] = [];
  const groups = groupByRank(s.hands[player]);
  const ranks = [...groups.keys()].sort((a, b) => rankHandValue(a) - rankHandValue(b));
  for (const rank of ranks) {
    if (!canPlayRank(s.config, s.pile, s.dead, rank)) continue;
    const cards = sortCards(groups.get(rank)!);
    const maxK = multiAllowed(s.config, rank) ? cards.length : 1;
    for (let k = 1; k <= maxK; k++) {
      for (const combo of combinations(cards, k)) moves.push({ type: 'play', cards: combo });
    }
  }
  return moves;
}

// ---------- Moduuli ----------

function clone(s: PaskahousuState): PaskahousuState {
  return structuredClone(s);
}

function refill(s: PaskahousuState, player: PlayerIndex, events: GameEvent[]): void {
  const drawn: Card[] = [];
  while (s.hands[player].length + drawn.length < s.config.handSize && s.deck.length > 0) {
    drawn.push(s.deck.pop()!);
  }
  if (drawn.length === 0) return;
  s.hands[player] = sortHand([...s.hands[player], ...drawn]);
  events.push({ type: 'draw', player, count: drawn.length });
  events.push({ type: 'drawn', player, cards: drawn, visibleTo: [player] });
}

function finishGame(s: PaskahousuState): void {
  const left = s.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  s.phase = 'finished';
  const loser = left[0];
  s.result = {
    winners: [...s.finishOrder],
    losers: left,
    summary: left.length === 1 ? `Paikka ${loser + 1} on paskahousu` : 'Peli päättyi',
    details: { finishOrder: [...s.finishOrder] },
  };
}

/**
 * Lyö kortit pinoon (käsistä tai pakasta), käsittelee kaadot, täydennyksen, tyhjäksi pääsyn
 * ja vuoron siirron. `cards` on jo poistettu lähteestä.
 */
function resolvePlay(s: PaskahousuState, player: PlayerIndex, cards: Card[], events: GameEvent[]): void {
  const cfg = s.config;
  const rank = rankOf(cards[0]);
  const wasEmpty = s.pile.length === 0;
  const topBefore = wasEmpty ? null : s.pile[s.pile.length - 1];
  s.pile.push(...cards);
  events.push({ type: 'play', player, cards });

  let burn = false;
  const burnerAce = rank === 1 && !cfg.aceIsHigh14;
  if (wasEmpty && (rank === 10 || burnerAce)) {
    s.dead = true;
    events.push({ type: 'deadPile', player });
  } else if (topBefore !== null) {
    const tv = value(topBefore);
    const tr = rankOf(topBefore);
    if (rank === 10 && (cfg.aceIsHigh14 || (cfg.hardTwo ? tr !== 2 && tv >= 3 && tv <= 9 : tv >= 2 && tv <= 9))) burn = true;
    else if (burnerAce && tr >= 11 && tr <= 13) burn = true;
  }
  if (!burn && !s.dead && cfg.fourOfKindBurns && s.pile.length >= 4) {
    const last4 = s.pile.slice(-4);
    if (last4.every((c) => rankOf(c) === rank)) burn = true;
  }
  if (burn) {
    s.removed.push(...s.pile);
    events.push({ type: 'burn', player, count: s.pile.length });
    s.pile = [];
  }

  refill(s, player, events);
  if (s.hands[player].length === 0 && s.deck.length === 0) {
    s.out[player] = true;
    s.finishOrder.push(player);
    events.push({ type: 'out', player });
  }
  if (s.out.filter((o) => !o).length <= 1) {
    finishGame(s);
    return;
  }
  s.current = burn && !s.out[player] ? player : nextActive(s, player);
}

function pickUpPile(s: PaskahousuState, player: PlayerIndex, extra: Card[], events: GameEvent[]): void {
  const taken = s.pile.length + extra.length;
  s.hands[player] = sortHand([...s.hands[player], ...s.pile, ...extra]);
  s.pile = [];
  s.dead = false;
  events.push({ type: 'pickUp', player, count: taken });
  s.current = nextActive(s, player);
}

export const paskahousu: GameModule<PaskahousuConfig, PaskahousuState, PaskahousuMove, PaskahousuView> = {
  id: 'paskahousu',
  name: 'Paskahousu',
  minPlayers: 2,
  maxPlayers: 8,
  configSchema,
  presets,

  fullDeck(): Card[] {
    return standardDeck();
  },

  init(config: PaskahousuConfig, numPlayers: number, seed: Seed): PaskahousuState {
    checkPlayerCount(paskahousu, numPlayers);
    const cfg = resolveConfig<PaskahousuConfig>(configSchema, config);
    const shuffled = shuffle(standardDeck(), seedRng(seed));
    const deck = shuffled.items;
    const hands: Card[][] = [];
    for (let p = 0; p < numPlayers; p++) hands.push(sortHand(deck.splice(0, cfg.handSize)));
    let starter = 0;
    let best: Card | null = null;
    const key = (c: Card): number => handValue(c) * 4 + SUITS.indexOf(suitOf(c));
    hands.forEach((h, p) => {
      for (const c of h) {
        if (best === null || key(c) < key(best)) {
          best = c;
          starter = p;
        }
      }
    });
    return {
      game: 'paskahousu',
      config: cfg,
      numPlayers,
      rng: shuffled.state,
      phase: 'playing',
      result: null,
      hands,
      deck,
      pile: [],
      removed: [],
      current: starter,
      out: hands.map(() => false),
      finishOrder: [],
      dead: false,
    };
  },

  activePlayers(state: PaskahousuState): PlayerIndex[] {
    return state.phase === 'finished' ? [] : [state.current];
  },

  legalMoves(state: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
    if (state.phase === 'finished' || player !== state.current) return [];
    const moves = playableFromHand(state, player);
    if (state.pile.length > 0) {
      if (moves.length === 0 && state.deck.length > 0 && !state.dead) moves.push({ type: 'tryDeck' });
      moves.push({ type: 'pickUp' });
    }
    return moves;
  },

  apply(state: PaskahousuState, player: PlayerIndex, move: PaskahousuMove): ApplyResult<PaskahousuState> {
    const m = requireLegal(paskahousu, state, player, move);
    const s = clone(state);
    const events: GameEvent[] = [];
    if (m.type === 'play') {
      s.hands[player] = removeCards(s.hands[player], m.cards);
      resolvePlay(s, player, [...m.cards], events);
    } else if (m.type === 'tryDeck') {
      const c = s.deck.pop()!;
      events.push({ type: 'reveal', player, card: c });
      if (canPlayRank(s.config, s.pile, s.dead, rankOf(c))) {
        resolvePlay(s, player, [c], events);
      } else {
        pickUpPile(s, player, [c], events);
      }
    } else {
      pickUpPile(s, player, [], events);
    }
    return { state: s, events };
  },

  view(state: PaskahousuState, viewer: Viewer): PaskahousuView {
    const players: PlayerView[] = state.hands.map((h, i) => {
      const pv: PlayerView = { handCount: h.length, info: { ulkona: state.out[i] } };
      if (viewer === i) pv.hand = [...h];
      return pv;
    });
    const piles: PileView[] = [
      { id: 'deck', label: 'Pakka', cards: [], count: state.deck.length },
      { id: 'pile', label: 'Pino', cards: [...state.pile], count: state.pile.length },
      { id: 'removed', label: 'Poistetut', cards: [...state.removed], count: state.removed.length },
    ];
    let status: string;
    if (state.phase === 'finished') status = state.result?.summary ?? 'Peli päättyi';
    else if (state.dead) status = `Paikan ${state.current + 1} vuoro: pinon päällä kaatamaton kaataja, pino on nostettava`;
    else if (state.pile.length === 0) status = `Paikan ${state.current + 1} vuoro: pöytä tyhjä`;
    else status = `Paikan ${state.current + 1} vuoro: päällä ${cardName(state.pile[state.pile.length - 1])}`;
    return {
      game: state.game,
      viewer,
      numPlayers: state.numPlayers,
      phase: state.phase,
      result: state.result,
      activePlayers: state.phase === 'finished' ? [] : [state.current],
      players,
      piles,
      status,
      current: state.current,
      dead: state.dead,
    };
  },

  allCards(state: PaskahousuState): Card[] {
    return [...state.hands.flat(), ...state.deck, ...state.pile, ...state.removed];
  },

  moveLabel(move: PaskahousuMove): string {
    if (move.type === 'pickUp') return 'Nosta pino';
    if (move.type === 'tryDeck') return 'Kokeile pakasta';
    return `Lyö ${move.cards.map(cardName).join(', ')}`;
  },
};
