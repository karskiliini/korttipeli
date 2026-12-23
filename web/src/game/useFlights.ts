// Lentävien korttien tila: uusista tapahtumista ja näkymän muutoksista johdetut lennot + paikkakorostukset.
// prefers-reduced-motion: ei lentoja eikä korostuksia (UI päivittyy suoraan).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { BaseView, GameEvent } from '@korttipeli/engine';
import { lookup, measurePileCards, snapshotRects, withoutCardKeys } from './flightDom.ts';
import { devCheck, outOfViewport, reportDev } from './devCheck.ts';
import type { Rect, RectMap } from './flightDom.ts';
import { pickUpHoldFrom } from './burn.ts';
import { DISCARD_ANCHOR } from './tableLayout.ts';
import type { BurnPileCard, BurnPlan } from './burnSequence.ts';
import { CARD_FLIGHT_MS, handGrowthFlights, initialDealFlights } from './flights.ts';
import type { Anchor, Flight } from './flights.ts';
import { buildTimeline } from './timeline.ts';
import { composeFrame } from './frame.ts';
import type { FrameFlight, ZoneMap } from './frame.ts';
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
  /** Vaihe (palvelimen siirron seq), johon lento kuuluu: kahden eri vaiheen lennot eivät saa olla yhtä aikaa. */
  step?: number;
  /** Kohdekortti piilotetaan pinossa/kädessä kunnes lento laskeutuu (ei tuplakopiota). */
  hideAt: string | null;
  /** Pinotaso lentokerroksessa (tikin kortin sija lyöntijärjestyksessä); puuttuva = luontijärjestys. */
  z?: number;
  /** Lento on perillä: kohde on jo näkyvissä, kopio poistuu vasta hetken päästä (saumaton luovutus, 3.4). */
  landed?: true;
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
  /** Uudelleentähtäyksen mittausavain, kun kortti tunnistetaan uid:llä (muuten `card:<koodi>`). */
  retargetKey?: string;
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
export function pendingArrivals(flights: readonly Pick<ActiveFlight, 'arrival' | 'counted' | 'landed'>[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const f of flights) if (f.arrival && f.counted && !f.landed) m.set(f.arrival, (m.get(f.arrival) ?? 0) + 1);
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

/** Käynnissä oleva kaatosarja (kaatoanimaatiot.md 2): vaihe, pino ja kokoamisen lähtöasennot. */
export interface BurnState {
  /** Järjestysnumero: muuttuu jokaisesta uudesta kaadosta (animaation uudelleenkäynnistys). */
  n: number;
  plan: BurnPlan;
  /** 'play' = lyönti laskeutuu (pino näkyy sellaisenaan), 'show' = "Kaato!" + korostus, 'gather' = pino tyhjä, nippu lentokerroksessa. */
  phase: 'play' | 'show' | 'gather';
  /** Kaadettava pino (pino ennen vaihetta + lyödyt). */
  pile: BurnPileCard[];
  /** Mitatut kortit kokoamisen alussa (vain vaiheessa 'gather'). */
  stack: { cards: { uid: string; card: string | null; rect: Rect }[]; center: Rect | null; target: Rect | null } | null;
  reduced: boolean;
}

export interface FlightsApi {
  flights: ActiveFlight[];
  done: (id: number) => void;
  /** Lento on perillä: kohdekortti tulee näkyviin (kopio poistetaan `done`lla hetken päästä). */
  land: (id: number) => void;
  /** Paikka -> korostuksen järjestysnumero (muuttuu aina uudesta korostuksesta). */
  pulses: Record<number, number>;
  /** Kohdeankkuri -> kortit (koodi), joiden kohdekopio on piilossa lennon ajan (Seiskat). */
  hidden: ReadonlyMap<string, ReadonlySet<string>>;
  /** Pino-id / `seat:N` -> lentämässä olevien (saapumattomien) korttien määrä; näytetty määrä = määrä - tämä. */
  pending: ReadonlyMap<string, number>;
  /** Paskahousun kaatosarja (null = ei kaatoa käynnissä). */
  burn: BurnState | null;
  /** Paskahousun pakasta/piilosta paljastus, jonka jälkeen nostetaan pino: vanha pino + paljastettu kortti pysyy näkyvissä nostolentoon asti. */
  reveal: RevealHold | null;
  /** Kasino/laisto: näkyvä Mökki!-animaation tunniste. */
  sweep: number | null;
  /** Millisekunteja, kunnes lyönnin lennot ovat valmiit (avatarin reaktio); 0 = ei lentoja. */
  settleIn: () => number;
  /** Jokin vaiheen animaatio on vielä käynnissä (lennot, kaatosarja, paljastuspidätys, Mökki-banneri). */
  busy: boolean;
}

export function useFlights(args: {
  root: RefObject<HTMLElement | null>;
  game: string;
  events: readonly GameEvent[] | undefined;
  view: BaseView | null;
  mySeat: number | null;
  /** Pelin tapahtumajärjestysnumero; 0 = pelin alku (aloitusjako animoidaan, kun pöytä avataan). */
  seq?: number;
  /** Jonon pikakelauskierros: muuttuessa lennot ja pidätykset nollataan eikä historiaa animoida. */
  epoch?: number;
  /** Kiritila (animaatiojono.md 3.8): kestot puolitetaan. */
  catchUp?: boolean;
  /** Pikakelauksen jälkeen (ei käynnissä olevaa vaihetta): uutta kuvaa ei animoida lainkaan. */
  quiet?: boolean;
}): FlightsApi {
  const { root, game, events, view, mySeat, seq, epoch = 0, catchUp = false, quiet = false } = args;
  const [flights, setFlights] = useState<ActiveFlight[]>([]);
  const [pulses, setPulses] = useState<Record<number, number>>({});
  const counter = useRef(0);
  const queueUntil = useRef(0);
  const lastEvent = useRef<GameEvent | null | undefined>(undefined);
  const prevView = useRef<BaseView | null>(null);
  const seenView = useRef<BaseView | null>(null);
  const prevRects = useRef<RectMap>(new Map());
  const credit = useRef<Record<number, number>>({});
  const epochRef = useRef(epoch);
  const [burn, setBurn] = useState<BurnState | null>(null);
  const [reveal, setReveal] = useState<RevealHold | null>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [sweep, setSweep] = useState<number | null>(null);
  const sweepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  useEffect(() => {
    const set = timers.current;
    return () => {
      for (const t of set) clearTimeout(t);
      clearTimeout(revealTimer.current);
      clearTimeout(sweepTimer.current);
    };
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !view) return;
    // Pikakelaus / uusi peli: lennot, kaatosarja ja pidätykset nollataan, ja kuvaa kohdellaan pöydän avauksena.
    if (epochRef.current !== epoch) {
      epochRef.current = epoch;
      for (const t of timers.current) clearTimeout(t);
      timers.current.clear();
      clearTimeout(revealTimer.current);
      clearTimeout(sweepTimer.current);
      setFlights([]);
      setBurn(null);
      setReveal(null);
      setSweep(null);
      lastEvent.current = undefined;
      seenView.current = null;
      prevView.current = null;
      credit.current = {};
      queueUntil.current = 0;
      if (quiet) {
        // Pikakelaus: näytetään uusin kuva sellaisenaan ilman lentoja, kaatosarjaa tai reaktioita.
        lastEvent.current = events ? (events[events.length - 1] ?? null) : undefined;
        seenView.current = view;
        prevView.current = view;
        prevRects.current = snapshotRects(el);
        return;
      }
    }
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
    const reducedMotion = prefersReducedMotion();
    const priorPileView = prior?.piles.find((p) => p.id === 'pile');
    const priorPile = uidsFor(paddedPileCards(priorPileView?.cards ?? [], priorPileView?.count ?? 0));
    let burnPlan: BurnPlan | null = null;
    if (fresh.length > 0) {
      const tl = buildTimeline({
        events: fresh,
        ctx: { game, mySeat, numPlayers: view.numPlayers, prev: prior, pileIds: view.piles.map((p) => p.id) },
        reducedMotion,
        catchUp,
        prevPile: priorPile,
      });
      list = tl.flights;
      pulseSeats = tl.pulses;
      burnPlan = tl.burn;
      for (const [st, n] of Object.entries(tl.intoSeat)) credit.current[Number(st)] = (credit.current[Number(st)] ?? 0) + n;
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
    // Kaatosarja (kaatoanimaatiot.md 2): lyönti laskeutuu -> "Kaato!" -> kokoaminen -> kääntö -> liuku. Ajastimet vaiheen alusta.
    if (burnPlan) {
      const plan = burnPlan;
      const n = ++counter.current;
      const at = (ms: number, fn: () => void): void => {
        if (ms <= 0) { fn(); return; }
        const t = setTimeout(() => { timers.current.delete(t); fn(); }, ms);
        timers.current.add(t);
      };
      setBurn({ n, plan, phase: 'play', pile: plan.pile, stack: null, reduced: reducedMotion });
      at(plan.showAt, () => setBurn((cur) => (cur && cur.n === n ? { ...cur, phase: 'show' } : cur)));
      at(plan.gatherAt, () => {
        const root2 = root.current;
        const m = root2 ? snapshotRects(root2) : new Map<string, Rect>();
        const pileRect = m.get('pile:pile') ?? null;
        const cards = stackCardsFor(root2 ? measurePileCards(root2, 'pile') : [], plan.pile, pileRect);
        setBurn((cur) => (cur && cur.n === n ? { ...cur, phase: 'gather', stack: { cards, center: pileRect, target: m.get(DISCARD_ANCHOR) ?? null } } : cur));
      });
      at(plan.endAt, () => setBurn((cur) => (cur && cur.n === n ? null : cur)));
    }
    if (game === 'paskahousu' && fresh.length > 0 && !reducedMotion) {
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
    if (game === 'paskahousu' && fresh.length > 0 && !reducedMotion && !burnPlan && !fresh.some((e) => e.type === 'reveal' && (e.fromDeck === true || e.hidden === true))) {
      // Pinon nosto: pino pidetään näkyvissä (lyöty kortti mukana) kunnes nostolennot alkavat, ettei nosto ala ennen lyönnin laskeutumista.
      const lifts = list.filter((f) => f.from.k === 'pile' && f.from.id === 'pile' && f.to.k === 'seat').map((f) => f.delay + (f.defer ?? 0));
      const pre = (viewChanged ? prior : view)?.piles.find((p) => p.id === 'pile')?.cards ?? [];
      const hold = lifts.length > 0 ? pickUpHoldFrom(fresh, pre, ++counter.current) : null;
      const releaseMs = lifts.length > 0 ? Math.min(...lifts) : 0;
      if (hold && releaseMs > 0) {
        setReveal({ n: hold.n, cards: hold.cards, count: hold.count, releaseMs });
        clearTimeout(revealTimer.current);
        revealTimer.current = setTimeout(() => setReveal((cur) => (cur && cur.n === hold.n ? null : cur)), releaseMs);
      }
    }
    if (reducedMotion) pulseSeats = [];
    const cardRef = (live.get('cardref') ?? before.get('cardref'))?.w;
    // Kohdekortin tarkka paikka vain uudesta kuvasta: edellisen kuvan `card:`-paikka on kortin ENTINEN paikka (esim. oma käsi),
    // ei kohde (tikin ratkaiseva viimeinen lyönti, jossa tikki on uudessa näkymässä jo tyhjä).
    const beforeNoCards = withoutCardKeys(before);
    const active: ActiveFlight[] = [];
    for (const f of list) {
      const fromBase = lookup(f.from, mySeat, before, live);
      const toBase = lookup(f.to, mySeat, live, beforeNoCards);
      const shifted = (r: NonNullable<typeof fromBase>, o?: { x: number; y: number }): typeof r =>
        o ? { ...r, cx: r.cx + o.x, cy: r.cy + o.y } : r;
      const fromRaw = fromBase ? shifted(fromBase, f.fromOffset) : null;
      // Vierittyvän käden (overflow-x) ruudun ulkopuolelle jäävästä kortista lento alkaa ruudun reunasta, ei ruudun ulkopuolelta.
      const from = fromRaw && (f.from.k === 'card' || f.from.k === 'seat') && cardRef ? clampRectX(fromRaw, window.innerWidth, cardRef / 2) : fromRaw;
      const to = toBase ? shifted(toBase, f.toOffset) : null;
      if (!from || !to) {
        // Lennolle ei löydy lähdettä tai kohdetta DOMista: lento putoaa pois ja kortti ilmestyy ilman animaatiota (DEV-varoitus).
        if (devCheck.enabled()) reportMissingEnd(game, f, from ? 'to' : 'from');
        continue;
      }
      if (devCheck.enabled()) checkFlightBounds(f, from, to, cardRef);
      const viaBase = f.via ? lookup(f.via.at, mySeat, before, live) : null;
      const via = f.via && viaBase ? { rect: shifted(viaBase, f.via.offset), scale: f.via.scale, inMs: f.via.inMs, holdMs: f.via.holdMs } : null;
      const target: Anchor = f.to.k === 'card' ? f.to.fallback : f.to;
      const hideAt = f.card === null
        ? null
        : target.k === 'pile'
          ? target.id
          : target.k === 'seat' && target.seat === mySeat
            ? 'hand'
            : null;
      active.push({
        id: ++counter.current,
        ...(seq !== undefined ? { step: seq } : {}),
        card: f.card,
        from,
        to,
        delay: f.delay + (f.defer ?? 0),
        duration: f.duration ?? FLIGHT_MS,
        linger: f.linger ?? 0,
        hideAt,
        retarget: f.to.k === 'card' && f.card !== null ? f.to.card : null,
        ...(f.to.k === 'card' && f.to.uid && f.to.fallback.k === 'pile' ? { retargetKey: `uid:${f.to.fallback.id}:${f.to.uid}` } : {}),
        arrival: arrivalKey(f, mySeat),
        counted: viewChanged,
        ...(cardRef ? { cardRef } : {}),
        ...(f.flipToBack ? { flipToBack: true as const } : {}),
        ...(f.fromScale !== undefined ? { fromScale: f.fromScale } : {}),
        ...(f.toScale !== undefined ? { toScale: f.toScale } : {}),
        ...(via ? { via } : {}),
        ...(via && f.still ? { still: true as const } : {}),
        ...(f.z !== undefined ? { z: f.z } : {}),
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
        const r = fl.retarget ? live.get(fl.retargetKey ?? `card:${fl.retarget}`) : undefined;
        return { ...fl, counted: true, ...(r ? { to: r, retargeted: true } : {}) };
      }));
    }
    if (active.length > 0) {
      // Lyönnin laskeutuminen (avatarin reaktio): kaadossa ennen kaatosarjaa, muuten kaikkien lentojen loppu.
      const playEnd = burnPlan ? burnPlan.showAt : Math.max(...active.map((f) => f.delay + f.duration + f.linger));
      queueUntil.current = now + playEnd;
      setFlights((cur) => mergeActive(cur, active));
    } else if (burnPlan) queueUntil.current = now + burnPlan.showAt;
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
        for (const st of pulseSeats) next[st] = ++counter.current;
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seq vaikuttaa vain pöydän avaukseen; epoch/catchUp luetaan vain muutoshetkellä
  }, [root, game, events, view, mySeat, epoch]);

  useEffect(() => {
    if (Object.keys(pulses).length === 0) return;
    const id = setTimeout(() => setPulses({}), PULSE_MS);
    return () => clearTimeout(id);
  }, [pulses]);

  const done = useCallback((id: number): void => setFlights((cur) => cur.filter((f) => f.id !== id)), []);
  const land = useCallback((id: number): void => setFlights((cur) => cur.map((f) => (f.id === id && !f.landed ? { ...f, landed: true as const } : f))), []);
  // Kohdeankkuri -> lentämässä olevat kortit (koodi): Seiskat piilottavat näillä kohdekopion.
  const hidden = useMemo(() => {
    const byTarget = new Map<string, Set<string>>();
    for (const flight of flights) {
      if (!flight.hideAt || !flight.card || flight.landed) continue;
      const cards = byTarget.get(flight.hideAt) ?? new Set<string>();
      cards.add(flight.card);
      byTarget.set(flight.hideAt, cards);
    }
    return byTarget;
  }, [flights]);
  const pending = useMemo(() => pendingArrivals(flights), [flights]);
  const settleIn = useCallback((): number => Math.max(0, queueUntil.current - Date.now()), []);
  const busy = flights.length > 0 || burn !== null || reveal !== null || sweep !== null;
  return { flights, done, land, pulses, hidden, pending, burn, reveal, sweep, settleIn, busy };
}

/**
 * Näytettyjen vyöhykkeiden piilotettavat kortit (uid) `composeFrame`n kautta: saapuvan lennon kohdekortti on piilossa, kunnes lento
 * laskeutuu (`land`). Vyöhykkeet ovat sitä, mitä ruudulla näytetään (pinot, `hand` = oma käsi). Yksi totuuden lähde kaikille
 * piilotuksille (docs/animaatiojono.md 3.3); lähtevien korttien pidätys on yhä pinon näyttömuunnoksissa (kaato, paljastus, nosto).
 */
export function frameHidden(zones: ZoneMap, flights: readonly Pick<ActiveFlight, 'card' | 'hideAt' | 'landed'>[]): Record<string, ReadonlySet<string>> {
  const fl: FrameFlight[] = [];
  for (const f of flights) {
    if (!f.hideAt || !f.card || f.landed) continue;
    fl.push({ card: f.card, from: null, to: f.hideAt, startMs: 0, endMs: Number.POSITIVE_INFINITY });
  }
  const frame = composeFrame(zones, zones, fl, 0);
  const out: Record<string, ReadonlySet<string>> = {};
  for (const [z, v] of Object.entries(frame)) if (v.hidden.size > 0) out[z] = v.hidden;
  return out;
}

/** DEV: lennon päätepisteen pitää olla ruudulla, paitsi tarkoituksellisessa liu'ussa pöydän ulkopuolelle (offTable / poistopino). */
export function reportMissingEnd(game: string, f: Pick<Flight, 'card' | 'from' | 'to'>, missing: 'from' | 'to'): void {
  reportDev('missing-target', { game, card: f.card, from: f.from, to: f.to, missing });
}

/** Rajaa suorakulmion keskipisteen vaakasuunnassa väliin [-margin, w + margin]; ei muuta, jos leveys ei ole tiedossa. */
export function clampRectX<T extends { cx: number }>(r: T, w: number, margin: number): T {
  if (!(w > 0)) return r;
  const cx = Math.min(w + margin, Math.max(-margin, r.cx));
  return cx === r.cx ? r : { ...r, cx };
}

export function checkFlightBounds(f: Flight, from: Rect, to: Rect, cardRef: number | undefined): void {
  if (typeof window === 'undefined') return;
  const exits = (a: Anchor): boolean => a.k === 'offTable' || (a.k === 'pile' && a.id === 'removed');
  if (exits(f.to) || exits(f.from)) return;
  const vp = { w: window.innerWidth, h: window.innerHeight };
  if (vp.w <= 0 || vp.h <= 0) return;
  if (!cardRef) return; // ei asettelua (testiympäristö): rajoja ei voi arvioida
  const margin = cardRef / 2;
  for (const [end, r] of [['from', from], ['to', to]] as const) {
    if (outOfViewport(r, vp, margin)) reportDev('out-of-bounds', { where: 'flight', card: f.card, end, rect: { cx: Math.round(r.cx), cy: Math.round(r.cy) }, viewport: vp });
  }
}

/** Pinon näkymä antaa vain näkyvät kortit (valepaskassa nurin olevat puuttuvat): puuttuvat täydennetään tuntemattomilla (null) pinon alle. */
export function paddedPileCards(cards: readonly string[], count: number): (string | null)[] {
  return [...Array.from({ length: Math.max(0, count - cards.length) }, () => null), ...cards];
}

/** Kaatonipun kortit: DOMista mitatut; jos pinon kortteja ei ole DOMissa (nurin olevat valepaskassa), suunnitelman kortit pinon paikalle. */
export function stackCardsFor(measured: { uid: string; card: string | null; rect: Rect }[], plan: readonly BurnPileCard[], pileRect: Rect | null): { uid: string; card: string | null; rect: Rect }[] {
  if (measured.length > 0 || !pileRect) return measured;
  return plan.map((c) => ({ uid: c.uid, card: c.card, rect: pileRect }));
}

/** Pinon kortit uid-tunnuksin (`koodi#n`); null-kortti (tuntematon) saa tunnuksen `back#i`. */
function uidsFor(cards: readonly (string | null)[]): BurnPileCard[] {
  const seen = new Map<string, number>();
  return cards.map((c, i) => {
    if (c === null) return { uid: `back#${i}`, card: null };
    const n = seen.get(c) ?? 0;
    seen.set(c, n + 1);
    return { uid: `${c}#${n}`, card: c };
  });
}
