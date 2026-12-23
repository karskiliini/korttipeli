// Yhteinen animaatioiden kestoarvio (docs/animaatiojono.md luku 5, docs/kaatoanimaatiot.md luku 4).
// Yksi lähde: web käyttää ANIM-vakioita suoraan, palvelin ajastaa botit `estimateStepMs`illä ja iOS:llä on peili
// ios/KorttipeliKit/Sources/KorttipeliCore/AnimTiming.swift. Testivektorit: test/fixtures/anim-timing.json
// (kopio iOS:n Fixtures-kansiossa). Muutettaessa lukuja päivitä molemmat kopiot ja Swift-peili.

import type { GameEvent } from '@korttipeli/engine';

export const ANIM = {
  flightMs: 520, ownPlayMs: 480, cardGapMs: 70, multiPlayGapMs: 120, stepGapMs: 120,
  showInMs: 260, showHoldMs: 450, showOutMs: 420, showScale: 1.4,
  trickPauseMs: 650, collectMs: 450, revealShowMs: 900, revealPauseMs: 250,
  /** Seiskanvaihdon pakan sekoitus (kolme 80 ms:n heilahdusta) kokoamisen jälkeen. */
  shuffleMs: 300,
  burn: { showMs: 1400, gatherMs: 350, gatherGapMs: 25, flipMs: 250, slideMs: 450 },
  dealGapMs: 40, catchUpFactor: 0.5, catchUpMinFlightMs: 120, maxBacklogSteps: 12,
  reduced: { flightMs: 120, showHoldMs: 450, burnShowMs: 700, burnFadeMs: 200 },
  maxStepMs: 9000,
} as const;

export interface StepCtx {
  game: string;
  numPlayers: number;
}

/** Tapahtumatyypit, joilla on oma kesto `estimateStepMs`issä (tuntematon tyyppi = UNKNOWN_EVENT_MS). */
export const TIMED_EVENT_TYPES: readonly string[] = [
  'play', 'seven', 'trail', 'burn', 'draw', 'drawCount', 'lappuPenalty', 'takeTrump', 'dealHand', 'hand', 'exchange',
  'newDeal', 'newRound', 'build', 'buildIncrease', 'sweepRest', 'give', 'giveCard', 'take', 'takeCard',
  'pickUp', 'reveal', 'trickWon', 'trick', 'capture', 'reshuffle', 'deadPile', 'out', 'starter', 'swap', 'deal', 'dealMore',
  'redeal', 'kittyReveal', 'kittyTaken', 'bury', 'throwFailed', 'handResult', 'newHand',
];

/** Tapahtumat, joilla ei ole omaa animaatiokestoa (ei korttiliikettä tai sama liike kuvataan toisella tapahtumalla): 0 ms. */
export const ZERO_EVENT_TYPES: readonly string[] = [
  'drawn', 'ready', 'finish', 'accept', 'challenge', 'pass', 'ask', 'answer', 'declare', 'win', 'gameOver', 'gameEnd',
  'dealScore', 'roundScore', 'decision', 'chip', 'continue', 'reverse', 'rest', 'pledge', 'lappu', 'aceEnd', 'trump',
  'voidDeal', 'redKingRejected', 'lonePlayer', 'close', 'mokki', 'kittyCards',
];

const UNKNOWN_EVENT_MS = 600;
const DEAD_PILE_MS = 700;
const OUT_MS = 400;
const STARTER_MS = 1000;
const SWAP_MS = 600;
/** Jaon arvioitu enimmäiskierrosmäärä (web MAX_DEAL). */
const MAX_DEAL_ROUNDS = 13;
const PICKUP_MAX_CARDS = 12;
/** Tractor: pohjakorttien lentojen enimmäismäärä. */
const MAX_KITTY_FLIGHTS = 8;
/** Tractor: uuden jaon ilmestyminen, ilmoitukset (käännetty pohja, epäonnistunut heitto) ja jaon tuloksen lukuaika ennen seuraavaa jakoa. */
const NEW_HAND_MS = 1500;
const NOTICE_MS = 2500;
const HAND_RESULT_MS = 6000;

const ZERO = new Set<string>(ZERO_EVENT_TYPES);

function int(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) ? v : undefined;
}

function cardsOf(ev: GameEvent): string[] {
  if (Array.isArray(ev.cards)) return ev.cards.filter((c): c is string => typeof c === 'string');
  return typeof ev.card === 'string' ? [ev.card] : [];
}

/** Korttien määrä: kortit jos tiedossa, muuten `count`, muuten oletus. */
function countOf(ev: GameEvent, fallback: number): number {
  const cards = cardsOf(ev);
  if (cards.length > 0) return cards.length;
  return int(ev.count) ?? fallback;
}

const flightsMs = (k: number): number => (k <= 0 ? 0 : ANIM.flightMs + (k - 1) * ANIM.cardGapMs);

function showcaseMs(k: number): number {
  if (k <= 0) return 0;
  return ANIM.showInMs + ANIM.showHoldMs + ANIM.showOutMs + (k - 1) * ANIM.multiPlayGapMs;
}

function captureMs(ev: GameEvent): number {
  const take = Array.isArray(ev.take) ? ev.take.length : 0;
  const groups = Array.isArray(ev.captureGroups) && ev.captureGroups.length > 0 ? ev.captureGroups.length : take > 0 ? 1 : 0;
  const phase = Math.min(480, Math.max(360, Math.floor(2680 / Math.max(3, groups + 2))));
  const collectAt = phase * (groups + 1) + 100;
  return collectAt + phase;
}

/**
 * Vaiheen (yhden palvelimen siirron tapahtumat) kesto millisekunteina pisimmän katsojan näkökulmasta (vastustajan showcase),
 * normaalilla liikkeellä. Tapahtumien kestot summataan, loppuun lisätään `stepGapMs`, ja summa rajataan `maxStepMs`iin.
 */
export function estimateStepMs(events: readonly GameEvent[], ctx: StepCtx): number {
  const hasAccept = events.some((e) => e.type === 'accept');
  // Pakasta tai piilosta paljastettu kortti lentää pinoon jo `reveal`issä: sen `play` ei lennä uudestaan.
  const revealed = new Map<number, Set<string>>();
  let sum = 0;
  for (const ev of events) {
    const p = int(ev.player);
    switch (ev.type) {
      case 'play':
      case 'seven':
      case 'trail': {
        let cards = cardsOf(ev);
        if (cards.length > 0 && p !== undefined) {
          const done = revealed.get(p);
          if (done) cards = cards.filter((c) => !done.has(c));
          sum += showcaseMs(cards.length);
        } else {
          sum += showcaseMs(Math.max(1, int(ev.count) ?? 1));
        }
        break;
      }
      case 'burn':
        // Ramina: "palaminen" on pistetapahtuma, ei korttiliikettä.
        if (ctx.game === 'ramina') break;
        sum += ANIM.burn.showMs + ANIM.burn.gatherMs + (hasAccept ? 0 : ANIM.burn.flipMs) + ANIM.burn.slideMs;
        break;
      case 'draw':
      case 'drawCount':
      case 'lappuPenalty':
      case 'takeTrump':
      case 'dealHand':
      case 'hand':
      case 'exchange':
      case 'give':
      case 'giveCard':
      case 'take':
      case 'takeCard':
      case 'build':
      case 'buildIncrease':
      case 'sweepRest':
        sum += flightsMs(countOf(ev, 1));
        break;
      case 'newDeal':
      case 'newRound': {
        const table = Array.isArray(ev.table) ? ev.table.length : 0;
        sum += flightsMs(table);
        break;
      }
      case 'deal':
      case 'dealMore':
        sum += ANIM.flightMs + MAX_DEAL_ROUNDS * Math.max(1, ctx.numPlayers) * ANIM.dealGapMs;
        break;
      case 'pickUp':
        sum += ANIM.flightMs + Math.min(countOf(ev, 0), PICKUP_MAX_CARDS) * ANIM.cardGapMs;
        break;
      case 'reveal': {
        if (ev.fromDeck === true || ev.hidden === true) {
          sum += ANIM.flightMs + ANIM.revealPauseMs;
          if (p !== undefined) {
            const set = revealed.get(p) ?? new Set<string>();
            for (const c of cardsOf(ev)) set.add(c);
            revealed.set(p, set);
          }
        } else {
          sum += ANIM.revealShowMs;
        }
        break;
      }
      case 'trickWon':
      case 'trick':
        sum += ANIM.trickPauseMs + ANIM.collectMs + ANIM.cardGapMs * (Math.max(1, cardsOf(ev).length) - 1);
        break;
      case 'capture':
        sum += captureMs(ev);
        break;
      case 'reshuffle':
        sum += ANIM.burn.gatherMs + ANIM.burn.flipMs + ANIM.burn.slideMs + ANIM.shuffleMs;
        break;
      case 'deadPile':
        sum += DEAD_PILE_MS;
        break;
      case 'out':
        sum += OUT_MS;
        break;
      case 'kittyTaken':
      case 'bury':
        sum += flightsMs(Math.min(countOf(ev, 8), MAX_KITTY_FLIGHTS));
        break;
      case 'kittyReveal':
      case 'throwFailed':
        sum += NOTICE_MS;
        break;
      case 'redeal':
      case 'newHand':
        sum += NEW_HAND_MS;
        break;
      case 'handResult':
        sum += HAND_RESULT_MS;
        break;
      case 'starter':
        sum += STARTER_MS;
        break;
      case 'swap':
        sum += SWAP_MS;
        break;
      default:
        if (!ZERO.has(ev.type)) sum += UNKNOWN_EVENT_MS;
    }
  }
  return Math.min(ANIM.maxStepMs, sum + ANIM.stepGapMs);
}
