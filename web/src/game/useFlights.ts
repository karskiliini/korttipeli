// Lentävien korttien tila: uusista tapahtumista ja näkymän muutoksista johdetut lennot + paikkakorostukset.
// prefers-reduced-motion: ei lentoja eikä korostuksia (UI päivittyy suoraan).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { BaseView, GameEvent } from '@korttipeli/engine';
import { lookup, snapshotRects } from './flightDom.ts';
import type { Rect, RectMap } from './flightDom.ts';
import { BURN_FLIGHT_DELAY_MS, BURN_HOLD_MS, burnHoldFrom, burnRemovedHoldMs } from './burn.ts';
import type { BurnHold } from './burn.ts';
import { CARD_FLIGHT_MS, deriveFlights, handGrowthFlights, initialDealFlights } from './flights.ts';
import type { Flight } from './flights.ts';
import { revealHoldFrom, REVEAL_PICKUP_DEFER_MS } from './reveal.ts';
import type { RevealHold } from './reveal.ts';
import { eventsAfter } from './reactions.ts';
import { prefersReducedMotion } from './redking.ts';

export const FLIGHT_MS = CARD_FLIGHT_MS;
const MAX_ACTIVE = 80;
const PULSE_MS = 900;
const SWEEP_MS = 1600;

export interface ActiveFlight {
  id: number;
  card: string | null;
  from: Rect;
  to: Rect;
  delay: number;
  duration: number;
  /** Kohdekortti piilotetaan pinossa/kädessä kunnes lento laskeutuu (ei tuplakopiota). */
  hideAt: string | null;
  /** Alkaa selkäpuoli ylöspäin ja kääntyy lennon aikana. */
  flip?: true;
  linger: number;
  emphasis?: true;
  cue?: string;
  capturePhase?: 'played' | 'group' | 'collect';
}

export interface FlightsApi {
  flights: ActiveFlight[];
  done: (id: number) => void;
  /** Paikka -> korostuksen järjestysnumero (muuttuu aina uudesta korostuksesta). */
  pulses: Record<number, number>;
  /** Kohdeankkuri -> kortit, joiden kohdekopio on piilossa lennon ajan. */
  hidden: ReadonlyMap<string, ReadonlySet<string>>;
  /** Paskahousun kaato: pino pidetään näkyvissä BURN_HOLD_MS ajan (null = ei kaatoa käynnissä). */
  burn: BurnHold | null;
  /** Paskahousun pakasta/piilosta paljastus, jonka jälkeen nostetaan pino: vanha pino + paljastettu kortti pysyy näkyvissä nostolentoon asti. */
  reveal: RevealHold | null;
  /** Poistopakan kaatoa edeltävä korttimäärä, kunnes kaatokortit ovat laskeutuneet poistoon (null = ei kaatoa kesken). */
  removedBefore: number | null;
  /** Kasino/laisto: näkyvä Mökki!-animaation tunniste. */
  sweep: number | null;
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
  const queueUntil = useRef(0);
  const lastEvent = useRef<GameEvent | null | undefined>(undefined);
  const prevView = useRef<BaseView | null>(null);
  const seenView = useRef<BaseView | null>(null);
  const prevRects = useRef<RectMap>(new Map());
  const credit = useRef<Record<number, number>>({});
  const [burn, setBurn] = useState<BurnHold | null>(null);
  const [reveal, setReveal] = useState<RevealHold | null>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [removedBefore, setRemovedBefore] = useState<number | null>(null);
  const [sweep, setSweep] = useState<number | null>(null);
  const sweepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const removedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const removedHeld = useRef(0);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const burnTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const set = timers.current;
    return () => {
      for (const t of set) clearTimeout(t);
      clearTimeout(burnTimer.current);
      clearTimeout(revealTimer.current);
      clearTimeout(removedTimer.current);
      clearTimeout(sweepTimer.current);
    };
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !view) return;
    const live = snapshotRects(el);
    const before = prevRects.current;
    prevRects.current = live;
    let list: Flight[] = [];
    let pulseSeats: number[] = [];
    let fresh: GameEvent[] = [];
    let hasSweep = false;
    let opening = false;
    if (events) {
      if (lastEvent.current === undefined) {
        opening = true;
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
      hasSweep = fresh.some((event) => event.type === 'mokki');
    }
    if (viewChanged) {
      if (seenView.current !== null) list = [...list, ...handGrowthFlights(prior, view, mySeat, credit.current)];
      else if (opening && (events?.length ?? 0) === 0) list = initialDealFlights(view, game);
      credit.current = {};
      prevView.current = view;
      seenView.current = view;
    }
    const now = Date.now();
    const queueDelay = Math.max(0, queueUntil.current - now);
    if (game === 'paskahousu' && fresh.length > 0) {
      // Pino ennen kaatoa: tapahtumat tulevat ennen uutta näkymää, joten tuore näkymä ei vielä ole kaadon jälkeinen.
      const pre = (viewChanged ? prior : view)?.piles.find((p) => p.id === 'pile')?.cards ?? [];
      const hold = burnHoldFrom(fresh, pre, ++counter.current);
      if (hold) {
        const burnStarts = list.filter((f) => f.defer === BURN_FLIGHT_DELAY_MS).map((f) => f.delay);
        const eventDelay = burnStarts.length > 0 ? Math.min(...burnStarts) : 0;
        const startDelay = prefersReducedMotion() ? 0 : queueDelay + Math.max(0, eventDelay);
        const start = (): void => {
          setBurn(hold);
          clearTimeout(burnTimer.current);
          burnTimer.current = setTimeout(() => setBurn((cur) => (cur && cur.n === hold.n ? null : cur)), BURN_HOLD_MS);
          // Poistopakan määrä pysyy kaatoa edeltävänä, kunnes kortit laskeutuvat (Reduce Motion: pidätyksen loppuun).
          removedHeld.current += hold.count;
          const base = (viewChanged ? prior : view)?.piles.find((p) => p.id === 'removed')?.count ?? 0;
          setRemovedBefore((cur) => cur ?? base);
          clearTimeout(removedTimer.current);
          removedTimer.current = setTimeout(() => {
            removedHeld.current = 0;
            setRemovedBefore(null);
          }, burnRemovedHoldMs(removedHeld.current, prefersReducedMotion()));
        };
        if (startDelay > 0) {
          const t = setTimeout(() => { timers.current.delete(t); start(); }, startDelay);
          timers.current.add(t);
        } else start();
      }
    }
    if (game === 'paskahousu' && fresh.length > 0 && !prefersReducedMotion()) {
      // Paljastettu kortti ei käy: pino pidetään näkyvissä (kortti päällä) kunnes nostolennot alkavat.
      const pre = (viewChanged ? prior : view)?.piles.find((p) => p.id === 'pile')?.cards ?? [];
      const pickupDelay = Math.min(...list.filter((f) => f.defer === REVEAL_PICKUP_DEFER_MS).map((f) => f.delay));
      const hold = Number.isFinite(pickupDelay) ? revealHoldFrom(fresh, pre, ++counter.current, pickupDelay) : null;
      if (hold) {
        setReveal(hold);
        clearTimeout(revealTimer.current);
        revealTimer.current = setTimeout(() => setReveal((cur) => (cur && cur.n === hold.n ? null : cur)), hold.releaseMs);
      }
    }
    const reducedMotion = prefersReducedMotion();
    if (reducedMotion) {
      list = list
        .filter((f) => f.capturePhase !== undefined)
        .map((f) => ({
          ...f,
          delay: Math.round(f.delay * 0.22),
          duration: Math.min(120, Math.round((f.duration ?? FLIGHT_MS) * 0.3)),
          linger: Math.round((f.linger ?? 0) * 0.22),
        }));
      pulseSeats = [];
    }
    const active: ActiveFlight[] = [];
    for (const f of list) {
      const fromBase = lookup(f.from, mySeat, before, live);
      const toBase = lookup(f.to, mySeat, live, before);
      const shifted = (r: NonNullable<typeof fromBase>, o?: { x: number; y: number }): typeof r =>
        o ? { ...r, cx: r.cx + o.x, cy: r.cy + o.y } : r;
      const from = fromBase ? shifted(fromBase, f.fromOffset) : null;
      const to = toBase ? shifted(toBase, f.toOffset) : null;
      if (!from || !to) continue;
      active.push({
        id: ++counter.current,
        card: f.card,
        from,
        to,
        delay: queueDelay + f.delay + (f.defer ?? 0),
        duration: f.duration ?? FLIGHT_MS,
        linger: f.linger ?? 0,
        hideAt: f.card === null
          ? null
          : f.to.k === 'pile'
            ? f.to.id
            : f.to.k === 'seat' && f.to.seat === mySeat
              ? 'hand'
              : null,
        ...(f.flip ? { flip: true as const } : {}),
        ...(f.emphasis ? { emphasis: true as const } : {}),
        ...(f.cue ? { cue: f.cue } : {}),
        ...(f.capturePhase ? { capturePhase: f.capturePhase } : {}),
      });
    }
    if (active.length > 0) {
      queueUntil.current = now + Math.max(...active.map((f) => f.delay + f.duration + f.linger)) + 80;
      setFlights((cur) => [...cur, ...active].slice(-MAX_ACTIVE));
    }
    if (hasSweep) {
      const token = ++counter.current;
      const captureEnds = active
        .filter((flight) => flight.capturePhase !== undefined)
        .map((flight) => flight.delay + flight.duration + flight.linger);
      const startDelay = captureEnds.length > 0 ? Math.max(...captureEnds) : 0;
      clearTimeout(sweepTimer.current);
      setSweep(null);
      const show = (): void => {
        setSweep(token);
        sweepTimer.current = setTimeout(() => setSweep((current) => current === token ? null : current), SWEEP_MS);
      };
      if (startDelay > 0) sweepTimer.current = setTimeout(show, startDelay);
      else show();
    }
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
  const hidden = useMemo(() => {
    const byTarget = new Map<string, Set<string>>();
    for (const flight of flights) {
      if (!flight.hideAt || !flight.card) continue;
      const cards = byTarget.get(flight.hideAt) ?? new Set<string>();
      cards.add(flight.card);
      byTarget.set(flight.hideAt, cards);
    }
    return byTarget;
  }, [flights]);
  return { flights, done, pulses, hidden, burn, reveal, removedBefore, sweep };
}
