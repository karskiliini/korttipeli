// Lentävien korttien tila: uusista tapahtumista ja näkymän muutoksista johdetut lennot + paikkakorostukset.
// prefers-reduced-motion: ei lentoja eikä korostuksia (UI päivittyy suoraan).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { BaseView, GameEvent } from '@korttipeli/engine';
import { lookup, snapshotRects } from './flightDom.ts';
import type { Rect, RectMap } from './flightDom.ts';
import { deriveFlights, handGrowthFlights } from './flights.ts';
import type { Flight } from './flights.ts';
import { eventsAfter } from './reactions.ts';
import { prefersReducedMotion } from './redking.ts';

export const FLIGHT_MS = 520;
const MAX_ACTIVE = 40;
const PULSE_MS = 900;

export interface ActiveFlight {
  id: number;
  card: string | null;
  from: Rect;
  to: Rect;
  delay: number;
  duration: number;
  /** Kohdekortti piilotetaan pinossa/kädessä kunnes lento laskeutuu (ei tuplakopiota). */
  hides: boolean;
}

export interface FlightsApi {
  flights: ActiveFlight[];
  done: (id: number) => void;
  /** Paikka -> korostuksen järjestysnumero (muuttuu aina uudesta korostuksesta). */
  pulses: Record<number, number>;
  /** Kortit, joiden kohdekopio on piilossa lennon ajan. */
  hidden: ReadonlySet<string>;
}

export function useFlights(args: {
  root: RefObject<HTMLElement | null>;
  game: string;
  events: readonly GameEvent[] | undefined;
  view: BaseView | null;
  mySeat: number | null;
}): FlightsApi {
  const { root, game, events, view, mySeat } = args;
  const [flights, setFlights] = useState<ActiveFlight[]>([]);
  const [pulses, setPulses] = useState<Record<number, number>>({});
  const counter = useRef(0);
  const lastEvent = useRef<GameEvent | null | undefined>(undefined);
  const prevView = useRef<BaseView | null>(null);
  const seenView = useRef<BaseView | null>(null);
  const prevRects = useRef<RectMap>(new Map());
  const credit = useRef<Record<number, number>>({});

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !view) return;
    const live = snapshotRects(el);
    const before = prevRects.current;
    prevRects.current = live;
    let list: Flight[] = [];
    let pulseSeats: number[] = [];
    let fresh: GameEvent[] = [];
    if (events) {
      if (lastEvent.current === undefined) {
        lastEvent.current = events[events.length - 1] ?? null; // pöydän avautuessa ei toisteta historiaa
      } else {
        const prev = lastEvent.current;
        lastEvent.current = events[events.length - 1] ?? null;
        fresh = eventsAfter(events, prev ?? null);
      }
    }
    const viewChanged = seenView.current !== view;
    const prior = prevView.current;
    if (fresh.length > 0) {
      const d = deriveFlights(fresh, { game, mySeat, numPlayers: view.numPlayers, prev: prior, pileIds: view.piles.map((p) => p.id) });
      list = d.flights;
      pulseSeats = d.pulses;
      for (const [s, n] of Object.entries(d.intoSeat)) credit.current[Number(s)] = (credit.current[Number(s)] ?? 0) + n;
    }
    if (viewChanged) {
      if (seenView.current !== null) list = [...list, ...handGrowthFlights(prior, view, mySeat, credit.current)];
      credit.current = {};
      prevView.current = view;
      seenView.current = view;
    }
    if (prefersReducedMotion()) return;
    const active: ActiveFlight[] = [];
    for (const f of list) {
      const from = lookup(f.from, mySeat, before, live);
      const to = lookup(f.to, mySeat, live, before);
      if (!from || !to) continue;
      active.push({ id: ++counter.current, card: f.card, from, to, delay: f.delay, duration: FLIGHT_MS, hides: f.card !== null && (f.to.k === 'pile' || (f.to.k === 'seat' && f.to.seat === mySeat)) });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- DOM-mittaus (ulkoinen järjestelmä) -> tila
    if (active.length > 0) setFlights((cur) => [...cur, ...active].slice(-MAX_ACTIVE));
    if (pulseSeats.length > 0) {
      setPulses((cur) => {
        const next = { ...cur };
        for (const s of pulseSeats) next[s] = ++counter.current;
        return next;
      });
    }
  }, [root, game, events, view, mySeat]);

  useEffect(() => {
    if (Object.keys(pulses).length === 0) return;
    const id = setTimeout(() => setPulses({}), PULSE_MS);
    return () => clearTimeout(id);
  }, [pulses]);

  const done = useCallback((id: number): void => setFlights((cur) => cur.filter((f) => f.id !== id)), []);
  const hidden = useMemo(() => new Set(flights.flatMap((f) => (f.hides && f.card ? [f.card] : []))), [flights]);
  return { flights, done, pulses, hidden };
}
