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
// - faceDownTableCards (oletus pois, ruotsalainen "Shithead"): jaossa kullekin 3 piilokorttia (kuvapuoli
//   alas), niiden "päälle" 3 pöytäkorttia (kuvapuoli ylös, näkyvät kaikille) ja käsi (handSize).
//   Kun nostopakka ja käsi ovat tyhjät, pelataan pöytäkortit (siirto playTable { card }), ja kun ne
//   on pelattu, piilokortit sokkona (siirto playHidden { slot } – vain indeksi 0–2, kortti ei paljastu
//   ennen lyöntiä). Sopimaton piilokortti paljastetaan ja nostetaan käteen yhdessä pinon kanssa.
//   Pinon nosto (pickUp) tuo kortit käteen, jolloin käsi pelataan tyhjäksi ennen pöytä-/piilokortteja.
//   Pelaaja on "ulkona" vasta kun käsi, pakka, pöytä- ja piilokortit ovat kaikki loppu.
//   Rajaukset: pöytäkortit lyödään yksi kerrallaan (ei useita samanarvoisia); piilokortit ovat
//   pelattavissa vasta kun kaikki pöytäkortit on pelattu (ei paikkakohtaista peittoa); pöytäkorttien
//   aloittaja valitaan vain jaetuista käsikorteista (ilman vaihtovaihetta) tai vaihdon jälkeisistä käsistä.
//   Jako vie 6+handSize korttia/pelaaja, joten pelaajia saa olla enintään 4 (52 kortin pakka).
// - tableCardSwap (oletus päällä, vaikuttaa vain faceDownTableCards-tilassa): jaon jälkeen on vaihtovaihe
//   ennen pelin alkua. Engine tukee vain yhtä vuorossa olevaa pelaajaa, joten vaihtovaihe on vuorotellen:
//   paikasta 1 alkaen kukin pelaaja vaihtaa vuorollaan 0..n kertaa (siirto swap { cards: [käsikortti],
//   table: pöytäkortti } – cards-kenttä on käsikortti, jotta asiakkaat valitsevat sen kuten pelattavan kortin – käsikortti ja avoin pöytäkortti vaihtavat paikkaa, pöytäkortin paikka säilyy) ja
//   päättää vuoronsa siirrolla ready, jonka jälkeen hän ei enää vaihda. Kun kaikki ovat ready, peli
//   alkaa normaalisti; aloittaja lasketaan vaihdon jälkeisistä käsistä (pienin kortti kuten ennenkin).
//   Vaihdot ovat julkisia tapahtumia (swap): vaihtoon laitettu käsikortti päätyy avoimeksi pöytäkortiksi
//   ja pöytäkortti oli jo avoin, joten muuta piilotietoa ei paljastu; view ei näytä muiden käsiä.
// - Pois jätetty muunnelma: bluffMode (valepaska).

import type { Card } from '../core/cards.ts';
import { SUITS, cardName, groupByRank, rankOf, removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import { requireLegal } from '../core/moves.ts';
import { ConfigError } from '../core/types.ts';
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
  faceDownTableCards: boolean;
  tableCardSwap: boolean;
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
  /** Pöytäkortit (kuvapuoli ylös) paikoittain, 3 paikkaa/pelaaja; null = pelattu. Tyhjä lista ilman muunnelmaa. */
  tableUp: (Card | null)[][];
  /** Piilokortit (kuvapuoli alas) paikoittain; null = pelattu/nostettu. Tyhjä lista ilman muunnelmaa. */
  hidden: (Card | null)[][];
  /** Vaihtovaihe käynnissä (ennen pelin alkua); current = vaihtovuorossa oleva. */
  swapping: boolean;
  /** Pelaaja on ilmoittanut valmiiksi vaihtovaiheessa. */
  swapReady: boolean[];
}

export type PaskahousuMove =
  | { type: 'play'; cards: Card[] }
  | { type: 'playTable'; card: Card }
  | { type: 'playHidden'; slot: number }
  | { type: 'swap'; cards: [Card]; table: Card }
  | { type: 'ready' }
  | { type: 'tryDeck' }
  | { type: 'pickUp' };

export interface PaskahousuView extends BaseView {
  current: PlayerIndex;
  /** Pinon päällä on kaatamaton 10/ässä, joka pitää nostaa. */
  dead: boolean;
  /** Pöytäkorttien vaihtovaihe käynnissä. */
  swapping: boolean;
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
    faceDownTableCards: {
      type: 'boolean',
      title: 'Pöytä- ja piilokortit',
      description: 'Ruotsalainen tapa: jaossa kolme piilokorttia ja kolme avointa pöytäkorttia; ne pelataan käden ja pakan jälkeen (piilokortit sokkona). Enintään 4 pelaajaa.',
      default: false,
    },
    tableCardSwap: {
      type: 'boolean',
      title: 'Pöytäkorttien vaihto ennen alkua',
      description: 'Ruotsalaisen tavan vakiosääntö: jaon jälkeen kukin pelaaja saa vaihtaa käsikortteja avoimiin pöytäkortteihinsa ennen kuin peli alkaa. Vaikuttaa vain, kun pöytä- ja piilokortit ovat päällä.',
      default: true,
    },
  },
};

export const presets: ConfigPreset<PaskahousuConfig>[] = [
  { id: 'perinteinen', name: 'Perinteinen', config: {} },
  { id: 'kuusi-korttia', name: 'Kuusi korttia, ässä ylin', config: { handSize: 6, aceIsHigh14: true } },
  { id: 'neloset', name: 'Neljä samaa kaataa', config: { fourOfKindBurns: true, multiCardMaxRank: 15 } },
  { id: 'ruotsalainen', name: 'Ruotsalainen', config: { faceDownTableCards: true } },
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

/** Aloittaja: pienimmän kortin (3, 4 …; maajärjestys risti < ruutu < hertta < pata) haltija. */
function findStarter(hands: readonly (readonly Card[])[]): PlayerIndex {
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
  return starter;
}

function nextActive(s: PaskahousuState, from: PlayerIndex): PlayerIndex {
  for (let i = 1; i <= s.numPlayers; i++) {
    const p = (from + i) % s.numPlayers;
    if (!s.out[p]) return p;
  }
  return from;
}

const TABLE_SLOTS = 3;

function liveCards(slots: readonly (Card | null)[] | undefined): Card[] {
  return (slots ?? []).filter((c): c is Card => c !== null);
}

/** Kaikki pelaajan kortit (käsi, pöytä, piilo) – pakkaa lukuun ottamatta. */
function cardsLeft(s: PaskahousuState, player: PlayerIndex): number {
  return s.hands[player].length + liveCards(s.tableUp[player]).length + liveCards(s.hidden[player]).length;
}

/** Pöytäkortit lyödään vasta kun käsi ja pakka ovat tyhjät. */
function tablePhase(s: PaskahousuState, player: PlayerIndex): boolean {
  return s.hands[player].length === 0 && s.deck.length === 0;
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
  if (s.deck.length === 0 && cardsLeft(s, player) === 0) {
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
    if (cfg.faceDownTableCards && numPlayers * (2 * TABLE_SLOTS + cfg.handSize) > deck.length) {
      throw new ConfigError(
        `Paskahousu (pöytä- ja piilokortit): jako vaatii ${2 * TABLE_SLOTS + cfg.handSize} korttia/pelaaja, pakka riittää enintään ${Math.floor(deck.length / (2 * TABLE_SLOTS + cfg.handSize))} pelaajalle`,
      );
    }
    const hands: Card[][] = [];
    const tableUp: (Card | null)[][] = [];
    const hidden: (Card | null)[][] = [];
    for (let p = 0; p < numPlayers; p++) {
      hidden.push(cfg.faceDownTableCards ? deck.splice(0, TABLE_SLOTS) : []);
      tableUp.push(cfg.faceDownTableCards ? deck.splice(0, TABLE_SLOTS) : []);
      hands.push(sortHand(deck.splice(0, cfg.handSize)));
    }
    const swapping = cfg.faceDownTableCards && cfg.tableCardSwap;
    const starter = swapping ? 0 : findStarter(hands);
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
      tableUp,
      hidden,
      swapping,
      swapReady: hands.map(() => false),
    };
  },

  activePlayers(state: PaskahousuState): PlayerIndex[] {
    return state.phase === 'finished' ? [] : [state.current];
  },

  legalMoves(state: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
    if (state.phase === 'finished' || player !== state.current) return [];
    if (state.swapping) {
      const swaps: PaskahousuMove[] = [];
      for (const h of sortHand(state.hands[player])) {
        for (const t of sortHand(liveCards(state.tableUp[player]))) swaps.push({ type: 'swap', cards: [h], table: t });
      }
      swaps.push({ type: 'ready' });
      return swaps;
    }
    const moves = playableFromHand(state, player);
    if (state.config.faceDownTableCards && tablePhase(state, player) && !state.dead) {
      const up = sortHand(liveCards(state.tableUp[player]));
      if (up.length > 0) {
        for (const card of up) {
          if (canPlayRank(state.config, state.pile, state.dead, rankOf(card))) moves.push({ type: 'playTable', card });
        }
      } else {
        state.hidden[player].forEach((c, slot) => {
          if (c !== null) moves.push({ type: 'playHidden', slot });
        });
      }
    }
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
    if (m.type === 'swap') {
      const h = m.cards[0];
      const t = m.table;
      s.hands[player] = sortHand([...removeCards(s.hands[player], [h]), t]);
      s.tableUp[player] = s.tableUp[player].map((c) => (c === t ? h : c));
      events.push({ type: 'swap', player, cards: [h, t] });
    } else if (m.type === 'ready') {
      s.swapReady[player] = true;
      events.push({ type: 'ready', player });
      const next = s.swapReady.findIndex((r) => !r);
      if (next < 0) {
        s.swapping = false;
        s.current = findStarter(s.hands);
      } else {
        // Seuraava vielä valmistumaton pelaaja kiertojärjestyksessä.
        for (let i = 1; i <= s.numPlayers; i++) {
          const p = (player + i) % s.numPlayers;
          if (!s.swapReady[p]) {
            s.current = p;
            break;
          }
        }
      }
    } else if (m.type === 'play') {
      s.hands[player] = removeCards(s.hands[player], m.cards);
      resolvePlay(s, player, [...m.cards], events);
    } else if (m.type === 'playTable') {
      s.tableUp[player] = s.tableUp[player].map((c) => (c === m.card ? null : c));
      resolvePlay(s, player, [m.card], events);
    } else if (m.type === 'playHidden') {
      const c = s.hidden[player][m.slot]!;
      s.hidden[player][m.slot] = null;
      events.push({ type: 'reveal', player, card: c, hidden: true });
      if (canPlayRank(s.config, s.pile, s.dead, rankOf(c))) resolvePlay(s, player, [c], events);
      else pickUpPile(s, player, [c], events);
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
      if (state.config.faceDownTableCards) {
        pv.info = { ...pv.info, pöytäkortteja: liveCards(state.tableUp[i]).length, piilokortteja: liveCards(state.hidden[i]).length };
      }
      if (viewer === i) pv.hand = [...h];
      return pv;
    });
    const piles: PileView[] = [
      { id: 'deck', label: 'Pakka', cards: [], count: state.deck.length },
      { id: 'pile', label: 'Pino', cards: [...state.pile], count: state.pile.length },
      { id: 'removed', label: 'Poistetut', cards: [...state.removed], count: state.removed.length },
    ];
    if (state.config.faceDownTableCards) {
      // Pöytäkortit näkyvät kaikille; piilokorteista vain lukumäärä (cards on tyhjä → asiakas piirtää selät).
      state.tableUp.forEach((_, i) => {
        const up = liveCards(state.tableUp[i]);
        piles.push({ id: `table-${i}`, label: `Pöytä · paikka ${i + 1}`, cards: up, count: up.length });
        piles.push({ id: `hidden-${i}`, label: `Piilo · paikka ${i + 1}`, cards: [], count: liveCards(state.hidden[i]).length });
      });
    }
    let status: string;
    if (state.phase === 'finished') status = state.result?.summary ?? 'Peli päättyi';
    else if (state.swapping) status = `Paikan ${state.current + 1} vuoro: vaihda käsikortteja pöytäkortteihin tai ilmoittaudu valmiiksi`;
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
      swapping: state.swapping,
    };
  },

  allCards(state: PaskahousuState): Card[] {
    return [
      ...state.hands.flat(),
      ...state.deck,
      ...state.pile,
      ...state.removed,
      ...state.tableUp.flatMap(liveCards),
      ...state.hidden.flatMap(liveCards),
    ];
  },

  moveLabel(move: PaskahousuMove): string {
    if (move.type === 'pickUp') return 'Nosta pino';
    if (move.type === 'tryDeck') return 'Kokeile pakasta';
    if (move.type === 'swap') return `Vaihda ${cardName(move.cards[0])} pöytäkorttiin ${cardName(move.table)}`;
    if (move.type === 'ready') return 'Valmis (ei enempää vaihtoja)';
    if (move.type === 'playTable') return `Lyö pöytäkortti ${cardName(move.card)}`;
    if (move.type === 'playHidden') return `Käännä piilokortti ${move.slot + 1}`;
    return `Lyö ${move.cards.map(cardName).join(', ')}`;
  },
};
