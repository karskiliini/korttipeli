// Lentävien korttien tila: uusista tapahtumista ja näkymän muutoksista johdetut lennot + paikkakorostukset.
// prefers-reduced-motion: ei lentoja eikä korostuksia (UI päivittyy suoraan).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { BaseView, GameEvent } from '@korttipeli/engine';
import { lookup, snapshotRects } from './flightDom.ts';
import type { Rect, RectMap } from './flightDom.ts';
import { BURN_FLIGHT_DELAY_MS, BURN_HOLD_MS, burnHoldFrom, burnRemovedHoldMs, pickUpHoldFrom } from './burn.ts';
import type { BurnHold } from './burn.ts';
import { CARD_FLIGHT_MS, deriveFlights, handGrowthFlights, initialDealFlights } from './flights.ts';
import type { Anchor, Flight } from './flights.ts';
import { revealHoldFrom, REVEAL_PICKUP_DEFER_MS } from './reveal.ts';
import type { RevealHold } from './reveal.ts';
import { eventsAfter } from './reactions.ts';
import { prefersReducedMotion } from './redking.ts';

export const FLIGHT_MS = CARD_FLIGHT_MS;
/** Turvaraja jonossa oleville lennoille; ylitys pudottaa vanhimmat (käytännössä ei koskaan: yksi erä on korkeintaan joitakin kymmeniä). */
export const MAX_ACTIVE = 400;
/** Jaon yhteenvetopaneeli avataan tämän ajan kuluttua siitä, kun viimeinen lento on perillä. */
export const DEAL_SUMMARY_DELAY_MS = 1500;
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
  flipToBack?: true;
  /** Väliasema (lyöjän paikan päällä suurena): sijainti, mittakaava, sisäänlennon ja pysähdyksen kesto. */
  via?: { rect: Rect; scale: number; inMs: number; holdMs: number };
  /** Reduce Motion: ei lentoa, kortti näytetään vain väliasemassa suurena pysähdyksen ajan. */
  still?: true;
  fromScale?: number;
  toScale?: number;
  latent?: true;
  /** Kortti, jonka lopullinen paikka pinossa mitataan, kun uusi näkymä on piirretty (F16). Null = ei uudelleentähtäystä. */
  retarget: string | null;
  /** Vertailukortin leveys (px), kun kumpikaan pää ei ole kortti (F25). */
  cardRef?: number;
  /** Kohdepinon (pile id) tai muun paikan (`seat:N`) näytetty määrä pienenee tämän lennon verran, kunnes lento on perillä (F17). */
  arrival: string | null;
  /** Uusi näkymä on jo saapunut: arrival lasketaan mukaan. */
  counted: boolean;
  /** Kohde on jo mitattu tarkasti uudesta näkymästä. */
  retargeted?: true;
}

/** Lisää uudet lennot jonoon; yli rajan pudotetaan vanhimmat. */
export function mergeActive<T>(cur: readonly T[], add: readonly T[], max = MAX_ACTIVE): T[] {
  return [...cur, ...add].slice(-max);
}

/**
 * Mikä jako animoidaan, kun näkymä vaihtuu: 'initial' = koko jako (Uusi peli: edellinen näkymä päättynyt, uusi ei; tai pöydän
 * avaus ilman tapahtumia pelin alussa), 'growth' = muiden kädenkoon kasvu, null = ei jakoa (F6).
 */
export function dealKind(a: {
  prior: Pick<BaseView, 'phase'> | null;
  view: Pick<BaseView, 'phase'>;
  seenBefore: boolean;
  opening: boolean;
  eventCount: number;
  game: string;
  seq?: number;
}): 'initial' | 'growth' | null {
  if (a.prior !== null && a.prior.phase === 'finished' && a.view.phase !== 'finished') return 'initial';
  if (a.seenBefore) return 'growth';
  if (a.opening && a.eventCount === 0 && (a.game === 'paskahousu' || a.seq === 0)) return 'initial';
  return null;
}

/** Kohdepinoon / paikalle saapumattomat kortit: avain -> lukumäärä (vain jo näkymään kirjatut lennot). */
export function pendingArrivals(flights: readonly Pick<ActiveFlight, 'arrival' | 'counted'>[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const f of flights) if (f.arrival && f.counted) m.set(f.arrival, (m.get(f.arrival) ?? 0) + 1);
  return m;
}

/** Pelaajan lennon kohteen "saapumisavain" (pino tai muun kuin oman paikan käsi); null = ei vaikuta näytettyyn määrään. */
export function arrivalKey(f: Pick<Flight, 'to' | 'card' | 'noArrival' | 'capturePhase'>, mySeat: number | null): string | null {
  if (f.noArrival) return null;
  const t: Anchor = f.to.k === 'card' ? f.to.fallback : f.to;
  if (t.k === 'pile') return t.id === 'removed' ? null : t.id;
  if (t.k === 'seat' && t.seat !== mySeat) return `seat:${t.seat}`;
  return null;
}

/** Pelaajan ruudulla näytettävä kortti on vielä lentämässä: kohdepinon/paikan määrä miinus saapumattomat. */
export function shownCount(count: number, pending: ReadonlyMap<string, number>, key: string): number {
  return Math.max(0, count - (pending.get(key) ?? 0));
}

export interface FlightsApi {
  flights: ActiveFlight[];
  done: (id: number) => void;
  /** Paikka -> korostuksen järjestysnumero (muuttuu aina uudesta korostuksesta). */
  pulses: Record<number, number>;
  /** Kohdeankkuri -> kortit, joiden kohdekopio on piilossa lennon ajan. */
  hidden: ReadonlyMap<string, ReadonlySet<string>>;
  /** Pino-id / `seat:N` -> lentämässä olevien (saapumattomien) korttien määrä; näytetty määrä = määrä - tämä. */
  pending: ReadonlyMap<string, number>;
  /** Paskahousun kaato: kaato on alkanut (teksti, ääni): kaatokortit pidetään pinossa BURN_HOLD_MS ajan (null = ei kaatoa käynnissä). */
  burn: BurnHold | null;
  /**
   * Kaadettava pino näkyy sellaisenaan (lyöty kortti mukana) heti tapahtuman saapumisesta kaadon loppuun asti, vaikka uusi näkymä
   * on jo tyhjä: pino ei kaadu ennen kuin lyöty kortti on laskeutunut (SPEC 22.10.).
   */
  burnPile: BurnHold | null;
  /** Paskahousun pakasta/piilosta paljastus, jonka jälkeen nostetaan pino: vanha pino + paljastettu kortti pysyy näkyvissä nostolentoon asti. */
  reveal: RevealHold | null;
  /** Poistopakan kaatoa edeltävä korttimäärä, kunnes kaatokortit ovat laskeutuneet poistoon (null = ei kaatoa kesken). */
  removedBefore: number | null;
  /** Kasino/laisto: näkyvä Mökki!-animaation tunniste. */
  sweep: number | null;
  /** Millisekunteja, kunnes jonossa olevat lennot (ml. lyödyn kortin laskeutuminen) ovat valmiit; 0 = ei lentoja. */
  settleIn: () => number;
}

export function useFlights(args: {
  root: RefObject<HTMLElement | null>;
  game: string;
  events: readonly GameEvent[] | undefined;
  view: BaseView | null;
  mySeat: number | null;
  /** Pelin tapahtumajärjestysnumero; 0 = pelin alku (aloitusjako animoidaan, kun pöytä avataan). */
  seq?: number;
}): FlightsApi {
  const { root, game, events, view, mySeat, seq } = args;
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
  const [burnPile, setBurnPile] = useState<BurnHold | null>(null);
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
    const seenBefore = seenView.current !== null;
    const prior = prevView.current;
    if (fresh.length > 0) {
      const d = deriveFlights(fresh, { game, mySeat, numPlayers: view.numPlayers, prev: prior, pileIds: view.piles.map((p) => p.id) });
      list = d.flights;
      pulseSeats = d.pulses;
      for (const [s, n] of Object.entries(d.intoSeat)) credit.current[Number(s)] = (credit.current[Number(s)] ?? 0) + n;
      hasSweep = fresh.some((event) => event.type === 'mokki');
    }
    if (viewChanged) {
      const kind = dealKind({ prior, view, seenBefore, opening, eventCount: events?.length ?? 0, game, seq });
      if (kind === 'initial') list = [...list, ...initialDealFlights(view, game, mySeat)];
      else if (kind === 'growth') list = [...list, ...handGrowthFlights(prior, view, mySeat, credit.current)];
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
        // Saapuminen: pino (lyöty kortti mukana) ja poistopakan määrä pysyvät kaatoa edeltävinä, vaikka uusi näkymä on jo kaadon jälkeinen.
        const base = (viewChanged ? prior : view)?.piles.find((p) => p.id === 'removed')?.count ?? 0;
        setBurnPile(hold);
        removedHeld.current += hold.count;
        setRemovedBefore((cur) => cur ?? base);
        clearTimeout(removedTimer.current);
        // Kaato alkaa vasta, kun lyöty kortti on laskeutunut pinoon: teksti, ääni ja kaatolento (jonotus).
        const start = (): void => {
          setBurn(hold);
          clearTimeout(burnTimer.current);
          burnTimer.current = setTimeout(() => {
            setBurn((cur) => (cur && cur.n === hold.n ? null : cur));
            setBurnPile((cur) => (cur && cur.n === hold.n ? null : cur));
          }, BURN_HOLD_MS);
          // Poistopakan määrä pysyy kaatoa edeltävänä, kunnes kortit laskeutuvat (Reduce Motion: pidätyksen loppuun).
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
    if (game === 'paskahousu' && fresh.length > 0 && !prefersReducedMotion() && !fresh.some((e) => e.type === 'reveal' && (e.fromDeck === true || e.hidden === true))) {
      // Pinon nosto: pino pidetään näkyvissä (lyöty kortti mukana) kunnes nostolennot alkavat, ettei nosto ala ennen lyönnin laskeutumista.
      const lifts = list.filter((f) => f.from.k === 'pile' && f.from.id === 'pile' && f.to.k === 'seat').map((f) => queueDelay + f.delay + (f.defer ?? 0));
      const pre = (viewChanged ? prior : view)?.piles.find((p) => p.id === 'pile')?.cards ?? [];
      const hold = lifts.length > 0 ? pickUpHoldFrom(fresh, pre, ++counter.current) : null;
      const releaseMs = lifts.length > 0 ? Math.min(...lifts) : 0;
      if (hold && releaseMs > 0) {
        setReveal({ n: hold.n, cards: hold.cards, count: hold.count, releaseMs });
        clearTimeout(revealTimer.current);
        revealTimer.current = setTimeout(() => setReveal((cur) => (cur && cur.n === hold.n ? null : cur)), releaseMs);
      }
    }
    const reducedMotion = prefersReducedMotion();
    if (reducedMotion) {
      // Reduce Motion: lennot pois, mutta lyöty kortti näytetään silti hetken suurena (pysähdys säilyy; SPEC 22.10.).
      list = list
        .filter((f) => f.capturePhase !== undefined || f.via !== undefined)
        .map((f) => ({
          ...f,
          delay: Math.round(f.delay * 0.22),
          duration: Math.min(120, Math.round((f.duration ?? FLIGHT_MS) * 0.3)),
          linger: f.via ? f.via.holdMs : Math.round((f.linger ?? 0) * 0.22),
          ...(f.via ? { still: true as const, flip: undefined } : {}),
        }));
      pulseSeats = [];
    }
    const cardRef = (live.get('cardref') ?? before.get('cardref'))?.w;
    const active: ActiveFlight[] = [];
    for (const f of list) {
      const fromBase = lookup(f.from, mySeat, before, live);
      const toBase = lookup(f.to, mySeat, live, before);
      const shifted = (r: NonNullable<typeof fromBase>, o?: { x: number; y: number }): typeof r =>
        o ? { ...r, cx: r.cx + o.x, cy: r.cy + o.y } : r;
      const from = fromBase ? shifted(fromBase, f.fromOffset) : null;
      const to = toBase ? shifted(toBase, f.toOffset) : null;
      if (!from || !to) continue;
      const viaBase = f.via ? lookup(f.via.at, mySeat, before, live) : null;
      const via = f.via && viaBase ? { rect: shifted(viaBase, f.via.offset), scale: f.via.scale, inMs: f.via.inMs, holdMs: f.via.holdMs } : null;
      const target: Anchor = f.to.k === 'card' ? f.to.fallback : f.to;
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
          : target.k === 'pile'
            ? target.id
            : target.k === 'seat' && target.seat === mySeat
              ? 'hand'
              : null,
        retarget: f.to.k === 'card' && f.card !== null ? f.to.card : null,
        arrival: arrivalKey(f, mySeat),
        counted: viewChanged,
        ...(cardRef ? { cardRef } : {}),
        ...(f.flipToBack ? { flipToBack: true as const } : {}),
        ...(f.fromScale !== undefined ? { fromScale: f.fromScale } : {}),
        ...(f.toScale !== undefined ? { toScale: f.toScale } : {}),
        ...(via ? { via } : {}),
        ...(via && f.still ? { still: true as const } : {}),
        ...(f.latent ? { latent: true as const } : {}),
        ...(f.flip ? { flip: true as const } : {}),
        ...(f.emphasis ? { emphasis: true as const } : {}),
        ...(f.cue ? { cue: f.cue } : {}),
        ...(f.capturePhase ? { capturePhase: f.capturePhase } : {}),
      });
    }
    if (viewChanged && seenBefore) {
      // Uusi näkymä on piirretty: lentävien korttien kohteeksi tarkka lopullinen paikka, ja saapumattomat lasketaan mukaan.
      setFlights((cur) => cur.map((fl) => {
        if (fl.counted && (!fl.retarget || fl.retargeted)) return fl;
        const r = fl.retarget ? live.get(`card:${fl.retarget}`) : undefined;
        return { ...fl, counted: true, ...(r ? { to: r, retargeted: true } : {}) };
      }));
    }
    if (active.length > 0) {
      queueUntil.current = now + Math.max(...active.map((f) => f.delay + f.duration + f.linger)) + 80;
      setFlights((cur) => mergeActive(cur, active));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seq vaikuttaa vain pöydän avaukseen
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
  const pending = useMemo(() => pendingArrivals(flights), [flights]);
  const settleIn = useCallback((): number => Math.max(0, queueUntil.current - Date.now()), []);
  return { flights, done, pulses, hidden, pending, burn, burnPile, reveal, removedBefore, sweep, settleIn };
}
