// Avatarien reaktiot: puhdas funktio tapahtuma/tulos → reaktio. Animaatiot ovat CSS:ssä (styles.css, .react-*).

import type { GameEvent, GameResult } from '@korttipeli/engine';

/** win = pomppu + pyörähdys + kultainen hehku; lose = tärinä + harmaannus (häviö, paskahousu, pinon nosto). */
export type ReactionKind = 'win' | 'lose';

export interface Reaction {
  seat: number;
  kind: ReactionKind;
}

/** Yksittäinen pelitapahtuma → reaktio (tai null). Pinon nosto (pickUp) = tärinä; pelistä pääsy (out) = pomppu. */
export function reactionForEvent(ev: GameEvent): Reaction | null {
  if (typeof ev.type !== 'string' || typeof ev.player !== 'number' || !Number.isInteger(ev.player)) return null;
  switch (ev.type) {
    case 'pickUp':
      return { seat: ev.player, kind: 'lose' };
    case 'out':
    case 'trickWon':
      return { seat: ev.player, kind: 'win' };
    default:
      return null;
  }
}

/** Pelin lopputulos → reaktiot voittajille ja häviäjille (paskahousu on häviäjä). */
export function reactionsForResult(result: Pick<GameResult, 'winners' | 'losers'>): Reaction[] {
  return [
    ...result.winners.map((seat): Reaction => ({ seat, kind: 'win' })),
    ...result.losers.map((seat): Reaction => ({ seat, kind: 'lose' })),
  ];
}

/** Tapahtumat `last`:n jälkeen (identiteetillä). Jos `last` on null tai pudonnut listasta, kaikki. */
export function eventsAfter(events: readonly GameEvent[], last: GameEvent | null): GameEvent[] {
  const i = last === null ? -1 : events.lastIndexOf(last);
  return i < 0 ? [...events] : events.slice(i + 1);
}

/** Uudet tapahtumat → reaktiot, enintään yksi per paikka (viimeisin voittaa). */
export function reactionsForEvents(events: readonly GameEvent[]): Reaction[] {
  const bySeat = new Map<number, Reaction>();
  for (const ev of events) {
    const r = reactionForEvent(ev);
    if (r) bySeat.set(r.seat, r);
  }
  return [...bySeat.values()];
}

export function reactionClass(kind: ReactionKind | undefined): string {
  return kind ? `react-${kind}` : '';
}
