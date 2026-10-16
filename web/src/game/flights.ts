// Lentävät kortit: pelitapahtumista (ja näkymän muutoksista) johdetut lähde- ja kohdeankkurit.
// Puhdas logiikka; DOM-mittaus on flightDom.ts:ssä ja piirto FlightLayer.tsx:ssä.
// Piilotieto: käytetään vain asiakkaan saamia tapahtumia (palvelin suodattaa visibleTo:n); kortti, jonka
// identiteettiä tapahtuma ei kerro, lentää selkä ylöspäin (card = null).

import type { BaseView, GameEvent } from '@korttipeli/engine';
import { BURN_FLIGHT_DELAY_MS } from './burn.ts';
import { REVEAL_PICKUP_DEFER_MS } from './reveal.ts';
import { isCard } from './cards.ts';

export type Anchor =
  /** Paikka: oma paikka = käsi, muu paikka = avatar. */
  | { k: 'seat'; seat: number }
  /** Pöydän pino/rivi (data-pile). */
  | { k: 'pile'; id: string }
  /** Nostopakka (pakka tai stock). */
  | { k: 'deck' }
  /** Pöydän keskusta. */
  | { k: 'center' }
  /** Yksittäinen näkyvä kortti (kädessä tai pinossa); jos ei löydy, käytetään fallbackia. */
  | { k: 'card'; card: string; fallback: Anchor };

export interface Flight {
  /** Kortti kuvapuoli ylöspäin tai null = selkäpuoli. */
  card: string | null;
  from: Anchor;
  to: Anchor;
  /** Viive millisekunteina (porrastus). */
  delay: number;
  /** Lento alkaa vasta tämän ajan kuluttua tapahtumasta (kaadon pidätys); sijainnit mitataan tapahtuman hetkellä. */
  defer?: number;
  /** Alkaa selkäpuoli ylöspäin ja kääntyy kuvapuoli ylöspäin lennon aikana (pakasta/piilokortista paljastus). */
  flip?: true;
  /** Tämän yksittäisen lennon kesto; puuttuva käyttää yleistä korttilennon kestoa. */
  duration?: number;
  /** Kortti jää kohteeseen näkyviin ennen kuin tämä välivaiheen kopio poistuu. */
  linger?: number;
  /** Pieni siirtymä ankkurista ottoryhmien asettelua varten. */
  fromOffset?: { x: number; y: number };
  toOffset?: { x: number; y: number };
  /** Korostettu capture-välivaihe ja siinä näytettävä summalappu. */
  emphasis?: true;
  cue?: string;
  capturePhase?: 'played' | 'group' | 'collect';
}

export interface FlightCtx {
  game: string;
  mySeat: number | null;
  numPlayers: number;
  /** Edellinen näkymä (pinojen entiset sisällöt), jos tiedossa. */
  prev: BaseView | null;
  /** Nykyisen näkymän pinojen tunnisteet. */
  pileIds: readonly string[];
}

export interface Derived {
  flights: Flight[];
  /** Paikat, joiden tapahtumalle ei ole korttiliikettä: lyhyt korostus avatarilla. */
  pulses: number[];
  /** Kuinka monta korttia lensi kullekin (muulle kuin omalle) paikalle: selittää kädenkoon kasvun. */
  intoSeat: Record<number, number>;
}

const MAX_BACKS = 6;
export const CARD_FLIGHT_MS = 520;
const EVENT_SETTLE_MS = 80;
const CARD_GAP = 70;

const int = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);
const isCardStr = (v: unknown): v is string => typeof v === 'string' && isCard(v);

function cardList(ev: GameEvent): string[] {
  if (Array.isArray(ev.cards)) return ev.cards.filter(isCardStr);
  return isCardStr(ev.card) ? [ev.card] : [];
}

const seatAt = (seat: number): Anchor => ({ k: 'seat', seat });
const pileAt = (id: string): Anchor => ({ k: 'pile', id });

/** Pinon viimeiset n korttia edellisestä näkymästä (null = tuntematon). */
function prevTail(prev: BaseView | null, id: string, n: number): (string | null)[] {
  const pile = prev?.piles.find((p) => p.id === id);
  const cards = pile?.cards ?? [];
  const shown = Math.min(n, MAX_BACKS * 2);
  return Array.from({ length: shown }, (_, i) => (cards.length >= shown ? (cards[cards.length - shown + i] ?? null) : null));
}

class Builder {
  flights: Flight[] = [];
  intoSeat: Record<number, number> = {};
  private cursor = 0;
  private eventStart = 0;
  private inEvent = 0;
  readonly ctx: FlightCtx;
  constructor(ctx: FlightCtx) {
    this.ctx = ctx;
  }
  beginEvent(): void {
    this.eventStart = this.cursor;
    this.inEvent = 0;
  }
  endEvent(from: number): void {
    const added = this.flights.slice(from);
    if (added.length === 0) return;
    this.cursor = Math.max(...added.map((f) => f.delay + (f.defer ?? 0) + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0))) + EVENT_SETTLE_MS;
  }
  /** Paskahousun paljastettu kortti (reveal) ja sen pelaaja: seuraava play/pickUp ei lennä sitä uudestaan. */
  revealed: { card: string; player: number } | null = null;
  add(card: string | null, from: Anchor, to: Anchor, defer?: number, flip?: true): void {
    const delay = this.eventStart + this.inEvent * CARD_GAP;
    this.inEvent++;
    const f: Flight = { card, from, to, delay };
    if (defer) f.defer = defer;
    if (flip) f.flip = true;
    this.flights.push(f);
    if (to.k === 'seat' && to.seat !== this.ctx.mySeat) this.intoSeat[to.seat] = (this.intoSeat[to.seat] ?? 0) + 1;
  }
  addAt(card: string, from: Anchor, to: Anchor, at: number, extra: Omit<Flight, 'card' | 'from' | 'to' | 'delay'>): void {
    this.flights.push({ card, from, to, delay: this.eventStart + at, ...extra });
  }
  get count(): number {
    return this.flights.length;
  }
  /** Lähde omalle paikalle: itse kortti kädessä (tarkka sijainti), muille paikan avatar. */
  src(player: number, card: string | null): Anchor {
    return player === this.ctx.mySeat && card ? { k: 'card', card, fallback: seatAt(player) } : seatAt(player);
  }
  backs(n: number, from: Anchor, to: Anchor): void {
    for (let i = 0; i < Math.min(n, MAX_BACKS); i++) this.add(null, from, to);
  }
  /** Pöydän kortti tai pinon kortti: tarkka sijainti jos näkyvissä, muuten pino. */
  at(card: string, pile: string): Anchor {
    return { k: 'card', card, fallback: pileAt(pile) };
  }
  has(id: string): boolean {
    return this.ctx.pileIds.includes(id);
  }
}

/** Kasinon ottopakka: yksikön (paikka tai pari) kääntöpakka, muuten paikka. */
function takenAnchor(b: Builder, player: number): Anchor {
  if (b.has(`taken-${player}`)) return pileAt(`taken-${player}`);
  if (b.has(`taken-${player % 2}`)) return pileAt(`taken-${player % 2}`);
  return seatAt(player);
}

function tableCardValue(card: string): number {
  const rank = card[0];
  if (rank === 'A') return 1;
  if (rank === 'T') return 10;
  if (rank === 'J') return 11;
  if (rank === 'Q') return 12;
  if (rank === 'K') return 13;
  return Number(rank);
}

function handCardValue(card: string): number {
  if (card === '2S') return 15;
  if (card === 'TD') return 16;
  return card[0] === 'A' ? 14 : tableCardValue(card);
}

function eventCaptureGroups(ev: GameEvent, take: string[]): string[][] {
  if (!Array.isArray(ev.captureGroups)) return take.length > 0 ? [take] : [];
  const groups = ev.captureGroups
    .filter(Array.isArray)
    .map((g) => g.filter(isCardStr));
  return groups.length > 0 ? groups : take.length > 0 ? [take] : [];
}

function captureEvent(ev: GameEvent, b: Builder, player: number, card: string, take: string[]): void {
  const groups = eventCaptureGroups(ev, take);
  const value = int(ev.captureValue) ?? handCardValue(card);
  const opponent = player !== b.ctx.mySeat;
  const phase = opponent
    ? Math.min(480, Math.max(360, Math.floor(2680 / Math.max(3, groups.length + 2))))
    : 300;
  const pause = opponent ? 100 : 50;
  const collectAt = phase * (groups.length + 1) + pause;
  const to = takenAnchor(b, player);
  const playedOffset = { x: 0, y: -34 };
  b.addAt(card, b.src(player, card), { k: 'center' }, 0, {
    duration: phase,
    linger: collectAt - phase,
    toOffset: playedOffset,
    emphasis: true,
    capturePhase: 'played',
  });

  const staged: Array<{ card: string; offset: { x: number; y: number } }> = [{ card, offset: playedOffset }];
  groups.forEach((group, groupIndex) => {
    const at = phase * (groupIndex + 1);
    group.forEach((groupCard, cardIndex) => {
      const offset = {
        x: (cardIndex - (group.length - 1) / 2) * 30,
        y: 18 + groupIndex * 31,
      };
      staged.push({ card: groupCard, offset });
      b.addAt(groupCard, b.at(groupCard, 'table'), { k: 'center' }, at, {
        duration: phase,
        linger: collectAt - at - phase,
        toOffset: offset,
        emphasis: true,
        capturePhase: 'group',
        ...(cardIndex === 0 ? { cue: `${group.map(tableCardValue).join('+')} = ${value}` } : {}),
      });
    });
  });
  staged.forEach(({ card: stagedCard, offset }) => {
    b.addAt(stagedCard, { k: 'center' }, to, collectAt, {
      duration: phase,
      fromOffset: offset,
      capturePhase: 'collect',
    });
  });
}

function kasinoEvent(ev: GameEvent, b: Builder): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  const take = Array.isArray(ev.take) ? ev.take.filter(isCardStr) : [];
  switch (ev.type) {
    case 'capture': {
      const card = cards[0];
      if (p === undefined || card === undefined) return;
      captureEvent(ev, b, p, card, take);
      return;
    }
    case 'trail':
      if (p !== undefined) for (const c of cards) b.add(c, b.src(p, c), pileAt('table'));
      return;
    case 'build': {
      if (p === undefined) return;
      const to = pileAt(`build-${p}`);
      for (const c of cards) b.add(c, b.src(p, c), to);
      for (const t of take) b.add(t, b.at(t, 'table'), to);
      return;
    }
    case 'buildIncrease':
      if (p !== undefined) for (const c of cards) b.add(c, b.src(p, c), pileAt(`build-${p}`));
      return;
    case 'sweepRest':
      if (p !== undefined) for (const c of cards) b.add(c, b.at(c, 'table'), takenAnchor(b, p));
      return;
    case 'draw':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    case 'dealHand':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    case 'newDeal':
    case 'newRound': {
      const tableCards = Array.isArray(ev.table) ? ev.table.filter(isCardStr) : [];
      for (const c of tableCards.slice(0, MAX_BACKS * 2)) b.add(c, { k: 'deck' }, pileAt('table'));
      return;
    }
    default:
  }
}

function paskahousuEvent(ev: GameEvent, b: Builder, ctx: FlightCtx): void {
  const p = int(ev.player);
  const me = ctx.mySeat;
  const cards = cardList(ev);
  const n = int(ev.count);
  switch (ev.type) {
    case 'reveal': {
      // Pakasta (tryDeck) tai piilokortti (ruotsalainen): käännetään animoidusti pinoon; play/pickUp jatkaa siitä.
      const c = cards[0];
      if (p === undefined || c === undefined) return;
      const hiddenPile = `hidden-${p}`;
      const from: Anchor = ev.fromDeck === true ? { k: 'deck' } : ev.hidden === true && b.has(hiddenPile) ? pileAt(hiddenPile) : seatAt(p);
      if (ev.fromDeck !== true && ev.hidden !== true) return;
      b.add(c, from, pileAt('pile'), undefined, true);
      b.revealed = { card: c, player: p };
      return;
    }
    case 'play': {
      if (p === undefined) return;
      if (ev.faceDown === true || cards.length === 0) {
        b.backs(n ?? 1, seatAt(p), pileAt('pile'));
        return;
      }
      for (const c of cards) {
        // Paljastettu kortti on jo lentänyt pinoon.
        if (b.revealed && b.revealed.player === p && b.revealed.card === c) {
          b.revealed = null;
          continue;
        }
        b.add(c, b.src(p, c), pileAt('pile'));
      }
      return;
    }
    case 'draw':
      if (p !== undefined && p !== me) b.backs(n ?? 1, { k: 'deck' }, seatAt(p));
      return;
    case 'drawn':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    case 'burn': {
      const k = n ?? 0;
      // Poistopakka on piilossa: kaadetut kortit lentävät pinosta poistoon selkäpuoli ylöspäin.
      for (let i = 0; i < Math.min(k, MAX_BACKS * 2); i++) b.add(null, pileAt('pile'), pileAt('removed'), BURN_FLIGHT_DELAY_MS);
      return;
    }
    case 'pickUp': {
      if (p === undefined) return;
      const rev = b.revealed && b.revealed.player === p ? b.revealed.card : null;
      b.revealed = null;
      // Paljastettu kortti kuuluu nostettuun määrään (pino + kortti), mutta ei ole edellisen näkymän pinossa.
      // Paljastuksen jälkeen nosto lykätään, jotta paljastettu kortti ehtii laskeutua pinon päälle ja jäädä hetkeksi näkyviin.
      const defer = rev ? REVEAL_PICKUP_DEFER_MS : undefined;
      for (const c of prevTail(ctx.prev, 'pile', rev ? Math.max(0, (n ?? 0) - 1) : (n ?? 0))) b.add(c, pileAt('pile'), seatAt(p), defer);
      if (rev) b.add(rev, b.at(rev, 'pile'), seatAt(p), defer);
      return;
    }
    case 'swap': {
      if (p === undefined || cards.length !== 2) return;
      const tableId = `table-${p}`;
      b.add(cards[0], b.src(p, cards[0]), pileAt(tableId));
      b.add(cards[1], b.at(cards[1], tableId), seatAt(p));
      return;
    }
    default:
  }
}

function ristikontraEvent(ev: GameEvent, b: Builder, ctx: FlightCtx): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  switch (ev.type) {
    case 'play':
      if (p === undefined) return;
      for (const c of cards) b.add(c, ev.fromDeck === true ? { k: 'deck' } : b.src(p, c), pileAt('trick'));
      return;
    case 'trickWon': {
      const team = int(ev.team) ?? 0;
      const to = b.has(`won${team}`) ? pileAt(`won${team}`) : p !== undefined ? seatAt(p) : { k: 'center' as const };
      for (const c of cards) b.add(c, b.at(c, 'trick'), to);
      return;
    }
    case 'draw':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    case 'drawCount':
      if (p !== undefined && p !== ctx.mySeat) b.backs(int(ev.count) ?? 1, { k: 'deck' }, seatAt(p));
      return;
    default:
  }
}

function ristiseiskaEvent(ev: GameEvent, b: Builder, covered: Set<string>): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  switch (ev.type) {
    case 'play':
      if (p !== undefined) for (const c of cards) b.add(c, b.src(p, c), pileAt(`row-${c.slice(-1)}`));
      return;
    case 'give': {
      const to = int(ev.to);
      if (p !== undefined && to !== undefined && !covered.has(`give:${p}`)) b.add(null, seatAt(p), seatAt(to));
      return;
    }
    case 'giveCard': {
      const to = int(ev.to);
      if (p !== undefined && to !== undefined) b.add(cards[0] ?? null, b.src(p, cards[0] ?? null), seatAt(to));
      return;
    }
    case 'take': {
      const from = int(ev.from);
      if (p !== undefined && from !== undefined && !covered.has(`take:${p}`)) b.add(null, seatAt(from), seatAt(p));
      return;
    }
    case 'takeCard': {
      const from = int(ev.from);
      if (p !== undefined && from !== undefined) b.add(cards[0] ?? null, b.src(from, cards[0] ?? null), seatAt(p));
      return;
    }
    default:
  }
}

function seiskanvaihtoEvent(ev: GameEvent, b: Builder, ctx: FlightCtx): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  const n = int(ev.count);
  switch (ev.type) {
    case 'play':
    case 'seven':
      if (p !== undefined) for (const c of cards) b.add(c, b.src(p, c), pileAt('discard'));
      return;
    case 'draw':
      if (p !== undefined && p !== ctx.mySeat) b.backs(n ?? 1, { k: 'deck' }, seatAt(p));
      return;
    case 'drawn':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    case 'lappuPenalty':
      if (p !== undefined) b.backs(n ?? 1, { k: 'deck' }, seatAt(p));
      return;
    case 'reshuffle':
      b.backs(n ?? 3, pileAt('discard'), { k: 'deck' });
      return;
    default:
  }
}

function marjapussiEvent(ev: GameEvent, b: Builder, ctx: FlightCtx): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  switch (ev.type) {
    case 'play':
      if (p !== undefined) for (const c of cards) b.add(c, b.src(p, c), pileAt('trick'));
      return;
    case 'trick': {
      const w = int(ev.winner);
      if (w === undefined) return;
      const team = ctx.numPlayers === 4 ? w % 2 : w;
      const to = b.has(`taken${team}`) ? pileAt(`taken${team}`) : seatAt(w);
      for (const c of cards) b.add(c, b.at(c, 'trick'), to);
      return;
    }
    case 'hand':
      if (p !== undefined) for (const c of cards.slice(0, MAX_BACKS * 2)) b.add(c, { k: 'center' }, seatAt(p));
      return;
    default:
  }
}

function raminaEvent(ev: GameEvent, b: Builder, ctx: FlightCtx): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  switch (ev.type) {
    case 'play':
      if (p !== undefined) for (const c of cards) b.add(c, b.src(p, c), pileAt('trick'));
      return;
    case 'trickWon': {
      if (p === undefined) return;
      const prevTrick = ctx.prev?.piles.find((x) => x.id === 'trick')?.cards ?? [];
      const faces = prevTrick.length > 0 ? prevTrick : [null];
      for (const c of faces) b.add(c, c ? b.at(c, 'trick') : pileAt('trick'), seatAt(p));
      return;
    }
    case 'takeTrump':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    case 'exchange':
      if (p !== undefined) b.backs(int(ev.count) ?? 1, b.src(p, null), pileAt('discards'));
      return;
    case 'draw':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    default:
  }
}

/**
 * Uusista tapahtumista johdetut lennot ja korostukset. `ctx.prev` = näkymä ennen tapahtumia (jos tiedossa).
 * Tapahtumat, joilla ei ole korttiliikettä mutta joilla on paikka (ohitus, ilmoitus, kysymys, vastaus...), antavat
 * paikan korostuksen.
 */
export function deriveFlights(events: readonly GameEvent[], ctx: FlightCtx): Derived {
  const b = new Builder(ctx);
  const pulses = new Set<number>();
  // Yksityinen kortti-ilmoitus (giveCard/takeCard) korvaa saman siirron julkisen version.
  const covered = new Set<string>();
  for (const ev of events) {
    const p = int(ev.player);
    if (p === undefined) continue;
    if (ev.type === 'giveCard') covered.add(`give:${p}`);
    if (ev.type === 'takeCard') covered.add(`take:${p}`);
  }
  events.forEach((ev) => {
    const before = b.count;
    b.beginEvent();
    switch (ctx.game) {
      case 'kasino':
      case 'laistokasino': kasinoEvent(ev, b); break;
      case 'paskahousu': paskahousuEvent(ev, b, ctx); break;
      case 'ristikontra': ristikontraEvent(ev, b, ctx); break;
      case 'ristiseiska': ristiseiskaEvent(ev, b, covered); break;
      case 'seiskanvaihto': seiskanvaihtoEvent(ev, b, ctx); break;
      case 'marjapussi': marjapussiEvent(ev, b, ctx); break;
      case 'ramina': raminaEvent(ev, b, ctx); break;
      default:
    }
    b.endEvent(before);
    const actor = int(ev.player) ?? int(ev.winner);
    if (b.count === before && actor !== undefined && ev.visibleTo === undefined && ev.type !== 'redKingRejected') pulses.add(actor);
  });
  return { flights: b.flights, pulses: [...pulses], intoSeat: b.intoSeat };
}

/** Uuden Paskahousu-pöydän aloitusjako: viisi selkäkorttia poistoon, sitten kädet paikoille. */
export function initialDealFlights(view: BaseView, game: string): Flight[] {
  if (game !== 'paskahousu' || view.phase === 'finished') return [];
  const removed = view.piles.find((p) => p.id === 'removed')?.count ?? 0;
  if (removed !== 5) return [];
  const out: Flight[] = [];
  for (let i = 0; i < 5; i++) out.push({ card: null, from: { k: 'deck' }, to: pileAt('removed'), delay: i * CARD_GAP });
  let cursor = (5 - 1) * CARD_GAP + CARD_FLIGHT_MS + EVENT_SETTLE_MS;
  const maxHand = Math.max(0, ...view.players.map((p) => p.handCount));
  for (let round = 0; round < Math.min(maxHand, MAX_BACKS); round++) {
    for (let seat = 0; seat < view.players.length; seat++) {
      if (view.players[seat].handCount > round) {
        out.push({ card: null, from: { k: 'deck' }, to: seatAt(seat), delay: cursor });
        cursor += CARD_GAP;
      }
    }
  }
  return out;
}

/**
 * Jaossa ja muissa tilanteissa, joista muut kuin oma paikka eivät saa tapahtumaa (visibleTo), kädenkoon kasvu
 * näkymässä kertoo korttien tulleen: selkäpuolet pakasta paikalle. `explained` = tapahtumilla jo selitetyt kortit.
 */
export function handGrowthFlights(prev: BaseView | null, next: BaseView, mySeat: number | null, explained: Record<number, number>): Flight[] {
  if (!prev) return [];
  const out: Flight[] = [];
  next.players.forEach((pv, seat) => {
    if (seat === mySeat) return;
    const before = prev.players[seat]?.handCount;
    if (before === undefined) return;
    const grown = pv.handCount - before - (explained[seat] ?? 0);
    if (grown <= 0 || grown > 12) return;
    for (let i = 0; i < Math.min(grown, MAX_BACKS); i++) out.push({ card: null, from: { k: 'deck' }, to: seatAt(seat), delay: i * CARD_GAP });
  });
  return out;
}
