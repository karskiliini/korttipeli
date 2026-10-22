// Asiakkaan animaatiojono (docs/animaatiojono.md luku 3): palvelimen siirrot puskuroidaan vaiheiksi (Step), ja pöytä
// näyttää yhden vaiheen kerrallaan. Puhtaat funktiot; tila asuu reducerissa (TableSession.queue), joten viestien niputus
// ei voi hävittää välitiloja. Ajoitus (kellot, DOM) on useStepPlayer.ts:ssä.

import { ANIM, estimateStepMs } from '@korttipeli/protocol';
import type { TurnInfo } from '@korttipeli/protocol';
import type { ClientView, GameEvent } from '@korttipeli/engine';
import { initialDealFlights } from './flights.ts';

/** Yksi palvelimen siirto: saman `seq`:n tapahtumat (suodatettu katsojan mukaan) ja niitä seuraava näkymä. */
export interface Step {
  seq: number;
  events: GameEvent[];
  view: ClientView;
  turn: TurnInfo;
  /** Kuinka monta tapahtumaa on tullut pöydän avauksesta tämän vaiheen loppuun (näytettyjen tapahtumien rajaus). */
  eventEnd: number;
  /** 'initial' = aloitusjakovaihe (näytetty tila on tyhjä pöytä, johon kortit jaetaan). */
  kind: 'normal' | 'initial';
}

export interface QueueState {
  /** Viimeisin vastaanotettu vaihe. Vain siirron lähetykseen ja vertailuun: ei renderöidä ennen kuin jono saavuttaa sen. */
  latest: Step | null;
  /** Viimeinen vaihe, jonka animaatio on valmis. */
  displayed: Step | null;
  /** Vaihe, jonka aikajana on käynnissä. */
  current: Step | null;
  inbox: Step[];
  pendingEvents: Record<number, GameEvent[]>;
  /** Pöydän avauksesta lähtien vastaanotettujen tapahtumien määrä. */
  eventTotal: number;
  /** Kasvaa pikakelauksesta: ajaja nollaa kellonsa. */
  epoch: number;
  /** Kiritila (3.8): lennot ja tauot puolitetaan. */
  catchUp: boolean;
}

export function emptyQueue(): QueueState {
  return { latest: null, displayed: null, current: null, inbox: [], pendingEvents: {}, eventTotal: 0, epoch: 0, catchUp: false };
}

export type ViewClass = 'first' | 'append' | 'replace' | 'rematch' | 'gap';

/** Saapuvan `game.view`n luokitus (3.2). */
export function classify(q: Pick<QueueState, 'latest'>, seq: number): ViewClass {
  const latest = q.latest;
  if (latest === null) return 'first';
  if (seq === 0 && latest.seq > 0) return 'rematch';
  if (seq === latest.seq + 1) return 'append';
  if (seq === latest.seq) return 'replace';
  return 'gap';
}

export function isIdle(q: Pick<QueueState, 'current' | 'inbox'>): boolean {
  return q.current === null && q.inbox.length === 0;
}

/** `game.event`: tapahtumat odottavat samaa seq:ää olevaa näkymää. Seq 0 rematchissa aloittaa puskurin alusta. */
export function onEvent(q: QueueState, seq: number, events: readonly GameEvent[]): QueueState {
  const restart = seq === 0 && q.latest !== null && q.latest.seq > 0;
  const pending = restart ? {} : { ...q.pendingEvents };
  pending[seq] = [...(pending[seq] ?? []), ...events];
  return { ...q, pendingEvents: pending, eventTotal: (restart ? 0 : q.eventTotal) + events.length };
}

/** Tyhjä pöytä, johon aloitusjako jakaa kortit: kädet ja pinot nollattu. */
export function emptiedView(view: ClientView): ClientView {
  return {
    ...view,
    phase: 'playing',
    result: null,
    activePlayers: [],
    legalMoves: [],
    players: view.players.map((p) => ({ ...p, handCount: 0, ...(p.hand ? { hand: [] } : {}) })),
    piles: view.piles.map((p) => ({ ...p, cards: [], count: 0 })),
  };
}

/** Vaihe, jossa ei ole mitään animoitavaa (ei tapahtumia eikä muiden kädenkoon kasvua): näytetään heti. */
export function isQuiet(prev: ClientView | null, step: Step): boolean {
  if (step.kind === 'initial' || step.events.length > 0) return false;
  if (!prev) return true;
  const me = typeof step.view.viewer === 'number' ? step.view.viewer : null;
  return !(step.view.players ?? []).some((p, i) => i !== me && p.handCount > (prev.players[i]?.handCount ?? p.handCount));
}

function mySeatOf(view: ClientView): number | null {
  return typeof view.viewer === 'number' ? view.viewer : null;
}

/** Kiritilan tila seuraavaa vaihetta aloitettaessa (3.8): alkaa 3 vaiheesta tai yli 6 s jonosta, päättyy kun jonossa on enintään 1. */
export function nextCatchUp(was: boolean, inbox: readonly Step[]): boolean {
  // `inbox` = jono ennen käynnistettävän vaiheen poistoa.
  if (inbox.length <= 1) return false;
  if (was) return true;
  if (inbox.length >= 3) return true;
  const ms = inbox.reduce((sum, s) => sum + estimateStepMs(s.events, { game: s.view.game, numPlayers: s.view.numPlayers }), 0);
  return ms > 6000;
}

/** Pikakelaus: jono ja puskurit tyhjennetään ja näytetään uusin (3.7). */
export function fastForward(q: QueueState): QueueState {
  const latest = q.latest;
  return { ...q, displayed: latest, current: null, inbox: [], pendingEvents: {}, epoch: q.epoch + 1, catchUp: false };
}

/** Siirtää jonon seuraavan vaiheen käyntiin; hiljaiset vaiheet näytetään heti. */
export function startNext(q: QueueState): QueueState {
  if (q.current !== null) return q;
  let displayed = q.displayed;
  const inbox = [...q.inbox];
  let current: Step | null = null;
  let catchUp = q.catchUp;
  while (inbox.length > 0 && current === null) {
    const s = inbox[0];
    if (isQuiet(displayed?.view ?? null, s)) {
      inbox.shift();
      displayed = s;
      continue;
    }
    catchUp = nextCatchUp(catchUp, inbox);
    inbox.shift();
    current = s;
  }
  if (inbox.length === 0 && current === null) catchUp = false;
  return { ...q, displayed, current, inbox, catchUp };
}

/** Käynnissä oleva vaihe on valmis: se on nyt näytetty, ja seuraava käynnistyy. */
export function finish(q: QueueState): QueueState {
  if (q.current === null) return q;
  return startNext({ ...q, displayed: q.current, current: null });
}

/** Aloitusjakovaihe, jos näkymässä on animoitava jako (ensimmäinen näkymä / uusi peli). */
function dealKindOf(view: ClientView): 'initial' | null {
  if (view.phase === 'finished' || !Array.isArray(view.piles) || !Array.isArray(view.players)) return null;
  return initialDealFlights(view, view.game, mySeatOf(view)).length > 0 ? 'initial' : null;
}

/** `game.view` jonoon (3.2). `now` ei tarvita: vaiheen aikajanan ajaa useStepPlayer. */
export function onView(q: QueueState, msg: { seq: number; view: ClientView; turn: TurnInfo }): QueueState {
  const cls = classify(q, msg.seq);
  const events = q.pendingEvents[msg.seq] ?? [];
  const rest = { ...q.pendingEvents };
  delete rest[msg.seq];
  const step: Step = { seq: msg.seq, events, view: msg.view, turn: msg.turn, eventEnd: q.eventTotal, kind: 'normal' };
  switch (cls) {
    case 'first':
    case 'rematch': {
      const deal = (msg.seq === 0 || msg.view.game === 'paskahousu') && dealKindOf(msg.view) === 'initial';
      const base: QueueState = { ...q, latest: step, pendingEvents: rest, epoch: q.epoch + 1, catchUp: false };
      if (!deal) return { ...base, displayed: step, current: null, inbox: [] };
      const dealStep: Step = { ...step, kind: 'initial' };
      const empty: Step = { ...step, view: emptiedView(msg.view), events: [], kind: 'normal' };
      return startNext({ ...base, latest: dealStep, displayed: empty, current: null, inbox: [dealStep] });
    }
    case 'gap':
      return fastForward({ ...q, latest: step, pendingEvents: rest });
    case 'replace': {
      const same = (s: Step | null): Step | null => (s && s.seq === msg.seq ? { ...s, view: msg.view, turn: msg.turn } : s);
      const out: QueueState = {
        ...q,
        latest: { ...step, events: q.latest?.events ?? events, eventEnd: q.latest?.eventEnd ?? step.eventEnd, kind: q.latest?.kind ?? 'normal' },
        pendingEvents: rest,
        current: same(q.current),
        inbox: q.inbox.map((s) => same(s) as Step),
        displayed: same(q.displayed),
      };
      return out;
    }
    case 'append': {
      const inbox = [...q.inbox, step];
      const next: QueueState = { ...q, latest: step, pendingEvents: rest, inbox };
      if (inbox.length >= ANIM.maxBacklogSteps) return fastForward(next);
      return startNext(next);
    }
  }
}

/** Jonon ruuhkatila (3.8) tilannekuvasta: 'fast' = pikakelaus, 'catchUp' = kiritila, 'normal'. */
export function backlogMode(q: Pick<QueueState, 'inbox' | 'catchUp'>): 'normal' | 'catchUp' | 'fast' {
  if (q.inbox.length >= ANIM.maxBacklogSteps) return 'fast';
  return q.catchUp ? 'catchUp' : 'normal';
}

/** Näytettyjen tapahtumien määrä `events`-listan (viimeiset MAX) alusta laskettuna: rajaus vaiheeseen `upTo`. */
export function shownEventCount(total: number, listLength: number, upTo: number): number {
  return Math.max(0, listLength - Math.max(0, total - upTo));
}
