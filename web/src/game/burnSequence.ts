// Paskahousun kaatosarja (docs/kaatoanimaatiot.md luvut 2-5): puhdas aikataulu. Kaato on yhden vaiheen aikajanan osa:
// A lyönti laskeutuu -> B yhdistelmä korostetaan ("Kaato!") -> C kokoaminen -> D kääntö -> E liuku pöydän ulkopuolelle
// -> (F nosto pakasta alkaa vasta tämän jälkeen). Poistopinoa ei näytetä. Piirto: BurnStack.tsx, ajoitus: useStepPlayer.ts.

import { ANIM } from '@korttipeli/protocol';
import type { GameEvent } from '@korttipeli/engine';
import { isCard } from './cards.ts';

export interface BurnPileCard {
  /** `koodi#n`: n = esiintymä pinossa (kaksi pakkaa: sama koodi kahdesti). */
  uid: string;
  /** Kortti kuvapuoli ylöspäin tai null = selkäpuoli (valepaska). */
  card: string | null;
}

export interface BurnInput {
  /** Vaiheen tapahtumat. */
  events: readonly GameEvent[];
  /** Näytetyn kehyksen pino ennen vaihetta (kuvat tai selät). */
  prevPile: readonly BurnPileCard[];
  /** A:n alku vaiheen aikajanalla (yleensä 0). */
  playStartMs: number;
  /** Viimeisen lyöntilennon luovutus (A:n loppu). */
  playEndMs: number;
  reducedMotion: boolean;
  game: string;
}

export interface BurnPlan {
  showAt: number;
  gatherAt: number;
  flipAt: number;
  slideAt: number;
  endAt: number;
  /** B:ssä korostettavat pinon kortit (uid). Tyhjä = ei korostusta (valepaska: kortit nurin). */
  highlight: string[];
  bannerText: 'burn' | null;
  /** Valepaskan ilmoitettu yhdistelmä bannerin alle (esim. "4 × J"); asiakas täyttää tarvittaessa. */
  claimLabel?: string;
  /** Pinosta "lähtevät" kortit: kehyksessä näkyvät kunnes `at`. */
  departures: { uid: string; at: number }[];
  sprite: { from: 'pile'; to: 'offTable' | 'deck' | { pile: string }; faceDownAtStart: boolean };
  /** F:n lennot alkavat aikaisintaan tästä (= endAt). */
  drawNotBefore: number;
  /** Kaadettava pino täydellisenä (pino ennen vaihetta + lyödyt) uid-tunnuksin; null-kortti = selkäpuoli (tuntematon). */
  pile: BurnPileCard[];
  /** Aikajana ilman kaatoa eteenpäin: kokoamisen/kierron/liu'un kestot (Reduce Motion: 0 / 0 / häivytys). */
  gatherMs: number;
  flipMs: number;
  slideMs: number;
}

const rankOf = (c: string): string => c.slice(0, -1);

export function uidsOf(cards: readonly (string | null)[], offsets: Map<string, number> = new Map()): string[] {
  return cards.map((c, i) => {
    if (c === null) return `back#${i}`;
    const n = offsets.get(c) ?? 0;
    offsets.set(c, n + 1);
    return `${c}#${n}`;
  });
}

function cardsOfEvent(ev: GameEvent): string[] {
  const raw = Array.isArray(ev.cards) ? ev.cards : [ev.card];
  return raw.filter((c): c is string => typeof c === 'string' && isCard(c));
}

export function planBurn(input: BurnInput): BurnPlan | null {
  if (input.game !== 'paskahousu') return null;
  const { events } = input;
  let burnAt = -1;
  events.forEach((e, i) => { if (e.type === 'burn') burnAt = i; });
  if (burnAt < 0) return null;
  // Edellisen kaadon/noston jälkeiset tapahtumat: vain ne kuuluvat tähän pinoon.
  let start = 0;
  for (let i = burnAt - 1; i >= 0; i--) {
    if (events[i].type === 'burn' || events[i].type === 'pickUp') { start = i + 1; break; }
  }
  const segment = events.slice(start, burnAt);
  const accept = segment.some((e) => e.type === 'accept');
  const played: string[] = [];
  let last: string[] = [];
  const seen = new Set<string>();
  segment.forEach((e, i) => {
    const fromReveal = e.type === 'reveal' && (e.fromDeck === true || e.hidden === true);
    if (e.type === 'play' || fromReveal) {
      const cs = cardsOfEvent(e);
      // Pakasta/piilosta paljastus ja sitä seuraava play kuvaavat samaa korttia.
      const fresh = cs.filter((c) => !(e.type === 'play' && seen.has(`${i}:${c}`)));
      if (fromReveal) for (const c of cs) seen.add(`${i + 1}:${c}`);
      played.push(...fresh);
      if (fresh.length > 0) last = fresh;
    }
  });
  const prior = start === 0 ? [...input.prevPile] : [];
  const priorCards = prior.map((p) => p.card);
  const pileCards: (string | null)[] = [...priorCards, ...played];
  const uids = [...prior.map((p) => p.uid), ...uidsOf(played, countOccurrences(priorCards))];
  const faceDown = accept || (pileCards.length > 0 && pileCards.every((c) => c === null));

  // Korostus (3.1-3.6): kaatava lyönti kokonaan; neljä samaa -> neljä päällimmäistä samanarvoista korttia.
  let highlight: string[] = [];
  if (!faceDown && last.length > 0 && played.length > 0) {
    const lastRank = rankOf(last[0]);
    const top4 = pileCards.slice(-4);
    const four = top4.length === 4 && top4.every((c) => c !== null && rankOf(c) === rankOf(top4[0] as string)) && lastRank === rankOf(top4[0] as string);
    highlight = four && lastRank !== 'T' && lastRank !== 'A' ? uids.slice(-4) : uids.slice(-last.length);
  } else if (!faceDown && played.length === 0) {
    // Epäilyn paljastus (reveal{cards}): paljastetut kortit korostetaan.
    const revealed = segment.filter((e) => e.type === 'reveal' && e.fromDeck !== true && e.hidden !== true).flatMap(cardsOfEvent);
    highlight = revealed.length > 0 ? uids.slice(-revealed.length) : [];
  }

  const r = input.reducedMotion;
  const showMs = r ? ANIM.reduced.burnShowMs : ANIM.burn.showMs;
  const gatherMs = r ? 0 : ANIM.burn.gatherMs;
  const flipMs = r || faceDown ? 0 : ANIM.burn.flipMs;
  const slideMs = r ? ANIM.reduced.burnFadeMs : ANIM.burn.slideMs;
  const showAt = Math.max(input.playStartMs, input.playEndMs);
  const gatherAt = showAt + showMs;
  const flipAt = gatherAt + gatherMs;
  const slideAt = flipAt + flipMs;
  const endAt = slideAt + slideMs;
  return {
    showAt,
    gatherAt,
    flipAt,
    slideAt,
    endAt,
    highlight,
    bannerText: 'burn',
    pile: pileCards.map((card, i) => ({ uid: uids[i], card })),
    departures: uids.map((uid) => ({ uid, at: gatherAt })),
    sprite: { from: 'pile', to: 'offTable', faceDownAtStart: faceDown },
    drawNotBefore: endAt,
    gatherMs,
    flipMs,
    slideMs,
  };
}

function countOccurrences(cards: readonly (string | null)[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of cards) if (c !== null) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}
