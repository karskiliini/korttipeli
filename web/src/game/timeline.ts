// Vaiheen aikajana (docs/animaatiojono.md 3.3, 3.6): yhden palvelimen siirron tapahtumista johdetut lennot + kaatosarja
// järjestyksessä lyönti -> kaato -> nosto. Puhdas funktio; kellot ja DOM ovat useFlights/useStepPlayer-koukuissa.

import { ANIM } from '@korttipeli/protocol';
import type { GameEvent } from '@korttipeli/engine';
import { planBurn } from './burnSequence.ts';
import type { BurnPileCard, BurnPlan } from './burnSequence.ts';
import { CARD_FLIGHT_MS, deriveFlights } from './flights.ts';
import type { Flight, FlightCtx } from './flights.ts';

export interface Timeline {
  flights: Flight[];
  pulses: number[];
  intoSeat: Record<number, number>;
  /** Paskahousun kaatosarja (null = vaiheessa ei kaatoa). Ajat vaiheen alusta. */
  burn: BurnPlan | null;
  /** Vaiheen loppu (ms vaiheen alusta) sisältäen vaiheen loppuvälin. */
  endMs: number;
}

export interface TimelineArgs {
  events: readonly GameEvent[];
  ctx: FlightCtx;
  reducedMotion: boolean;
  /** Näytetyn kehyksen pino ennen vaihetta (kaatosarjan kokoamiseen). */
  prevPile?: readonly BurnPileCard[];
  /** Kiritila (3.8): kestot puolitetaan. */
  catchUp?: boolean;
}

export const flightEnd = (f: Flight): number => f.delay + (f.defer ?? 0) + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0);

/** Reduce Motion: lennot pois, mutta lyöty kortti näytetään silti hetken suurena (pysähdys säilyy; SPEC 22.10.). */
function reduceFlights(list: Flight[]): Flight[] {
  return list
    .filter((f) => f.capturePhase !== undefined || f.via !== undefined)
    .map((f) => ({
      ...f,
      delay: Math.round(f.delay * 0.22),
      duration: Math.min(ANIM.reduced.flightMs, Math.round((f.duration ?? CARD_FLIGHT_MS) * 0.3)),
      linger: f.via ? f.via.holdMs : Math.round((f.linger ?? 0) * 0.22),
      ...(f.via ? { still: true as const, flip: undefined } : {}),
    }));
}

/** Kiritila: lennon kesto ja viiveet × catchUpFactor (alaraja catchUpMinFlightMs). */
function speedUp(list: Flight[]): Flight[] {
  const k = ANIM.catchUpFactor;
  return list.map((f) => {
    const duration = Math.max(ANIM.catchUpMinFlightMs, Math.round((f.duration ?? CARD_FLIGHT_MS) * k));
    return {
      ...f,
      delay: Math.round(f.delay * k),
      ...(f.defer ? { defer: Math.round(f.defer * k) } : {}),
      duration,
      linger: Math.round((f.linger ?? 0) * k),
      ...(f.via ? { via: { ...f.via, inMs: Math.round(f.via.inMs * k), holdMs: Math.max(200, Math.round(f.via.holdMs * k)) } } : {}),
    };
  });
}

function scalePlan(p: BurnPlan, k: number): BurnPlan {
  const r = (n: number): number => Math.round(n * k);
  const gatherAt = r(p.gatherAt);
  const flipAt = gatherAt + r(p.gatherMs);
  const slideAt = flipAt + r(p.flipMs);
  const endAt = slideAt + r(p.slideMs);
  return {
    ...p,
    showAt: r(p.showAt), gatherAt, flipAt, slideAt, endAt, drawNotBefore: endAt,
    gatherMs: r(p.gatherMs), flipMs: r(p.flipMs), slideMs: r(p.slideMs),
    departures: p.departures.map((d) => ({ ...d, at: gatherAt })),
  };
}

export function buildTimeline(args: TimelineArgs): Timeline {
  const { events, ctx, reducedMotion, catchUp } = args;
  const d = deriveFlights(events, ctx);
  let flights = reducedMotion ? reduceFlights(d.flights) : d.flights;
  if (catchUp && !reducedMotion) flights = speedUp(flights);
  const playEnd = Math.max(0, ...flights.filter((f) => f.afterBurn !== true).map(flightEnd));
  let burn = planBurn({ events, prevPile: args.prevPile ?? [], playStartMs: 0, playEndMs: playEnd, reducedMotion, game: ctx.game });
  if (burn && catchUp) burn = scalePlan(burn, ANIM.catchUpFactor);
  if (burn) {
    // Nosto (ja muu kaadon jälkeinen) alkaa vasta kaatosarjan jälkeen (`drawNotBefore`).
    const after = flights.filter((f) => f.afterBurn === true);
    if (after.length > 0) {
      const first = Math.min(...after.map((f) => f.delay + (f.defer ?? 0)));
      const shift = Math.max(0, burn.drawNotBefore - first);
      flights = flights.map((f) => (f.afterBurn === true ? { ...f, delay: f.delay + shift } : f));
    }
  }
  const lastFlight = Math.max(0, ...flights.map(flightEnd));
  const gap = catchUp ? Math.round(ANIM.stepGapMs * ANIM.catchUpFactor) : ANIM.stepGapMs;
  const endMs = Math.max(burn?.endAt ?? 0, lastFlight) + gap;
  return { flights, pulses: d.pulses, intoSeat: d.intoSeat, burn, endMs };
}
