// Joukkueen/yksikön ottopino (tikkipino, kasinon kääntöpakka) sijoitetaan sen pelaajan viereen, joka ottaa yksikölle
// ensimmäisen oton tai tikin, ja se pysyy siinä koko jaon (SPEC §10, F23). Puhdas logiikka; tila elää TableScreenissä.

import type { BaseView, GameEvent } from '@korttipeli/engine';
import { eventsAfter } from './reactions.ts';
import { trickPileSeat } from './layout.ts';

const int = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);

/** Tapahtuma, jossa yksikkö ottaa kortteja: mihin pinoon ja kuka ottaa. Muut tapahtumat -> null. */
export function takeOwner(game: string, ev: GameEvent, pileIds: readonly string[], numPlayers: number): { pile: string; seat: number } | null {
  switch (game) {
    case 'ristikontra':
    case 'tractor': {
      if (ev.type !== 'trickWon') return null;
      const seat = int(ev.player);
      const team = int(ev.team) ?? (seat !== undefined ? seat % 2 : undefined);
      return seat === undefined || team === undefined ? null : { pile: `won${team}`, seat };
    }
    case 'marjapussi': {
      if (ev.type !== 'trick') return null;
      const seat = int(ev.winner);
      if (seat === undefined) return null;
      const team = int(ev.team) ?? (numPlayers === 4 ? seat % 2 : seat);
      return { pile: `taken${team}`, seat };
    }
    case 'kasino':
    case 'laistokasino': {
      if (ev.type !== 'capture' && ev.type !== 'sweepRest') return null;
      const seat = int(ev.player);
      if (seat === undefined) return null;
      const pile = pileIds.includes(`taken-${seat}`) ? `taken-${seat}` : `taken-${seat % 2}`;
      return { pile, seat };
    }
    default:
      return null;
  }
}

/** Pino, jonka omistaja seurataan (joukkue-/yksikköpinot). Ramina `won` on aina oman paikan luona. */
export function isOwnedPile(game: string, pileId: string): boolean {
  if (game === 'kasino' || game === 'laistokasino') return /^taken-\d+$/.test(pileId);
  return trickPileSeat(game, pileId, 4, 0) !== null && game !== 'ramina';
}

export interface OwnerState {
  /** Viimeksi käsitelty tapahtuma (undefined = ei vielä käsitelty mitään). */
  last: GameEvent | null | undefined;
  /** Pino -> paikka, jonka luona pino on tässä jaossa. */
  owners: ReadonlyMap<string, number>;
  /** Pinojen edellinen korttimäärä (tyhjenemisen havaitsemiseen: uusi jako nollaa pinot). */
  counts: ReadonlyMap<string, number>;
}

export const EMPTY_OWNERS: OwnerState = { last: undefined, owners: new Map(), counts: new Map() };

/**
 * Seuraava omistajatila. Palauttaa saman olion, jos mikään ei muutu. Pinon omistaja asetetaan ensimmäisestä otosta
 * ja unohdetaan vasta kun pino on nähty tyhjenevän (uusi jako). Pöydän avautuessa kesken pelin vanha historia
 * hyväksytään vain pinoille, joissa on jo kortteja.
 */
export function advanceOwners(state: OwnerState, args: { game: string; events: readonly GameEvent[] | undefined; view: BaseView | null }): OwnerState {
  const { game, events, view } = args;
  const lastNow = events ? (events[events.length - 1] ?? null) : undefined;
  const opening = state.last === undefined;
  const fresh = events && lastNow !== undefined && (opening || state.last !== lastNow) ? (opening ? [...events] : eventsAfter(events, state.last ?? null)) : [];
  let owners: Map<string, number> | null = null;
  const counts = new Map<string, number>();
  const pileIds = view?.piles.map((p) => p.id) ?? [];
  const mut = (): Map<string, number> => (owners ??= new Map(state.owners));
  for (const p of view?.piles ?? []) {
    if (!isOwnedPile(game, p.id)) continue;
    counts.set(p.id, p.count);
    if ((state.counts.get(p.id) ?? 0) > 0 && p.count === 0 && state.owners.has(p.id)) mut().delete(p.id);
  }
  if (view) {
    for (const ev of fresh) {
      const o = takeOwner(game, ev, pileIds, view.numPlayers);
      if (!o) continue;
      if (opening && (view.piles.find((p) => p.id === o.pile)?.count ?? 0) === 0) continue;
      const cur = owners ?? state.owners;
      if (!cur.has(o.pile)) mut().set(o.pile, o.seat);
    }
  }
  const sameCounts = counts.size === state.counts.size && [...counts].every(([k, v]) => state.counts.get(k) === v);
  const nextLast = lastNow === undefined ? state.last : lastNow;
  if (!owners && sameCounts && nextLast === state.last) return state;
  return { last: nextLast, owners: owners ?? state.owners, counts: sameCounts ? state.counts : counts };
}

/** Pinon paikka: ensimmäisen oton tehnyt pelaaja, muuten oletuspaikka (kasino: yksikön numero; tikkipelit: layout.trickPileSeat). */
export function pileSeat(game: string, pileId: string, numPlayers: number, mySeat: number | null, owners: ReadonlyMap<string, number>): number | null {
  if (!isOwnedPile(game, pileId) && trickPileSeat(game, pileId, numPlayers, mySeat) === null) {
    return null;
  }
  const owned = owners.get(pileId);
  if (owned !== undefined && owned < numPlayers) return owned;
  const kasino = /^taken-(\d+)$/.exec(pileId);
  if (kasino && (game === 'kasino' || game === 'laistokasino')) return Number(kasino[1]) < numPlayers ? Number(kasino[1]) : null;
  return trickPileSeat(game, pileId, numPlayers, mySeat);
}
