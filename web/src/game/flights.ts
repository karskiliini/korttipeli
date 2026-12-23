// Lentävät kortit: pelitapahtumista (ja näkymän muutoksista) johdetut lähde- ja kohdeankkurit.
// Puhdas logiikka; DOM-mittaus on flightDom.ts:ssä ja piirto FlightLayer.tsx:ssä.
// Piilotieto: käytetään vain asiakkaan saamia tapahtumia (palvelin suodattaa visibleTo:n); kortti, jonka
// identiteettiä tapahtuma ei kerro, lentää selkä ylöspäin (card = null).

import type { BaseView, GameEvent } from '@korttipeli/engine';
import { REVEAL_PICKUP_DEFER_MS } from './reveal.ts';
import { ANIM } from '@korttipeli/protocol';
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
  /** `uid` (`koodi#n`) erottaa saman kortin kaksi kappaletta; `spot` = merkitty paikka (data-spot), jos kortti ei ole vielä näkyvissä. */
  | { k: 'card'; card: string; fallback: Anchor; slot?: number; uid?: string; spot?: string }
  /** Lyöjän paikan ja pöydän keskustan välissä: lyödyt kortit näytetään tässä hetken suurempina (SPEC 22.10.). */
  | { k: 'seatShow'; seat: number }
  /** Pöydän ulkopuoli oikealla (huovan reunan yli, pinon korkeudella): kaatonipun liukukohde (kaatoanimaatiot.md 2). */
  | { k: 'offTable' };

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
  /** Alkaa kuvapuoli ylöspäin ja kääntyy selkäpuolelle lennon alussa (tikin keräys kääntöpakkaan). */
  flipToBack?: true;
  /**
   * Väliasema (muun pelaajan lyönti, SPEC 22.10.): sama kortti lentää lähteestä (kääntyy näkyviin) lyöjän paikan päälle,
   * kasvaa isoksi, pysähtyy hetkeksi ja jatkaa kohteeseen pienentyen. Ei erillistä suurennettua kopiota.
   */
  /** Reduce Motion: kortti näytetään vain väliasemassa (useFlights asettaa). */
  still?: true;
  via?: { at: Anchor; offset: { x: number; y: number }; scale: number; inMs: number; holdMs: number };
  /** Mittakaava lennon alussa ja lopussa (oletus 1 ja 0,85). */
  fromScale?: number;
  toScale?: number;
  /** Kopio on näkymätön viiveen aikana (ilmestyy vasta kun lento alkaa), ettei lähteessä ole ennenaikaista kaksoiskappaletta. */
  latent?: true;
  /**
   * Pinotaso lentokerroksessa (suurempi = päällä): tikin kortin sija lyöntijärjestyksessä. Uusin kortti on aina päällimmäisenä,
   * myös keruun aikana, jolloin aiemmat tikin kortit odottavat lähdössään (SPEC §10, 26.10.). Puuttuva = lentojen luontijärjestys.
   */
  z?: number;
  /** Lento ei kasvata kohdepinon/paikan näytettyä määrää (esim. paljastus samaan pinoon). */
  noArrival?: true;
  /** Lento kuuluu kaadon jälkeiseen osaan (nosto): buildTimeline siirtää sen alkamaan vasta kaatosarjan jälkeen. */
  afterBurn?: true;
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
/** Tikin täysi kuva näkyy tämän ajan ennen kuin kortit kääntyvät nurin ja liukuvat voittajalle (SPEC 22.10.). */
export const TRICK_PAUSE_MS = 650;
/** Lyöjän paikan päällä näytettävä suurennus: sisäänlento, pysähdys (oma / muu) ja mittakaava. */
export const SHOW_IN_MS = 260;
export const SHOW_HOLD_MS = 450;
/** Oma lyönti: suora lento kädestä pinoon. */
export const OWN_PLAY_MS = 480;
export const SHOW_SCALE = 1.4;
const SHOW_OUT_MS = 420;
const SHOW_SPREAD = 26;
/** Valepaskan epäilyssä paljastettujen korttien näkymisaika. */
export const REVEAL_SHOW_MS = 900;
/** Aloitusjaossa animoitavien korttien enimmäismäärä paikkaa (ja pinoa) kohti; sitä suuremmat kädet ovat poikkeuksia. */
const MAX_DEAL = 13;
const INITIAL_GAP = 40;
/** Aloitusjaon viisi poistettua korttia: sisääntulon ja nipun pysähdyksen kesto (ms). */
const BURN_FIVE_IN_MS = 380;
const BURN_FIVE_HOLD_MS = 220;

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
  /** Kaato (burn) on jo käsitelty tässä erässä: sen jälkeen lisätyt lennot merkitään `afterBurn`. */
  afterBurn = false;
  add(card: string | null, from: Anchor, to: Anchor, defer?: number, flip?: true): void {
    const delay = this.eventStart + this.inEvent * CARD_GAP;
    this.inEvent++;
    const f: Flight = { card, from, to, delay };
    if (defer) f.defer = defer;
    if (flip) f.flip = true;
    // Oma nostokortti pakasta: ei näy pakan päällä kuvapuoli ylöspäin odotusaikana (esim. kaadon jälkeinen nosto), vaan
    // ilmestyy selkäpuolena vasta kun sen lento alkaa ja kääntyy käteen tullessaan.
    if (card !== null && !flip && from.k === 'deck' && to.k === 'seat' && to.seat === this.ctx.mySeat) {
      f.flip = true;
      f.latent = true;
    }
    if (this.afterBurn) f.afterBurn = true;
    this.flights.push(f);
    if (to.k === 'seat' && to.seat !== this.ctx.mySeat) this.intoSeat[to.seat] = (this.intoSeat[to.seat] ?? 0) + 1;
  }
  addAt(card: string | null, from: Anchor, to: Anchor, at: number, extra: Omit<Flight, 'card' | 'from' | 'to' | 'delay'>): void {
    this.flights.push({ card, from, to, delay: this.eventStart + at, ...extra, ...(this.afterBurn ? { afterBurn: true as const } : {}) });
  }
  get count(): number {
    return this.flights.length;
  }
  /** Kirjaa selitettyjä kortteja paikalle ilman omaa lentoa. */
  credit(seat: number, n: number): void {
    if (n > 0 && seat !== this.ctx.mySeat) this.intoSeat[seat] = (this.intoSeat[seat] ?? 0) + n;
  }
  private slots = new Map<string, number>();
  private landed = new Map<string, Map<string, number>>();
  /** Tämän erän kortit, jotka on jo lyöty tikkiin ennen keräystä (Ramina: vanhoissa lokeissa ei trickWon.cards). */
  trickPlays: string[] = [];
  /** Kohde: kortin lopullinen paikka pinossa (tämän erän järjestysindeksillä), jos kortin identiteetti tiedetään. */
  land(card: string | null, pile: string): Anchor {
    if (card === null) return pileAt(pile);
    const slot = this.slots.get(pile) ?? 0;
    this.slots.set(pile, slot + 1);
    const m = this.landed.get(pile) ?? new Map<string, number>();
    m.set(card, slot);
    this.landed.set(pile, m);
    return { k: 'card', card, fallback: pileAt(pile), slot };
  }
  /**
   * Lyönti: muun pelaajan kortti lentää yhtenä lentona lähteestä lyöjän paikan päälle (suurena, pysähdys) ja pinoon. `items` = kortit (null = selkäpuoli).
   * Oma lyönti lentää suoraan pinoon ilman suurennettua välikopiota.
   */
  play(p: number, items: { card: string | null; from: Anchor; to?: Anchor }[], pile: string): void {
    const own = p === this.ctx.mySeat;
    if (own) {
      // Oma lyönti: vain yksi kortti kerrallaan näkyviin, suoraan kädestä pinoon (ei suurennettua kopiota paikan päälle; SPEC 22.10.).
      items.forEach((it, i) => {
        this.addAt(it.card, it.from, it.to ?? this.land(it.card, pile), i * CARD_GAP, { duration: OWN_PLAY_MS });
      });
      this.inEvent += items.length;
      return;
    }
    const n = items.length;
    const show: Anchor = { k: 'seatShow', seat: p };
    items.forEach((it, i) => {
      const off = { x: (i - (n - 1) / 2) * SHOW_SPREAD, y: 0 };
      const via = { at: show, offset: off, scale: SHOW_SCALE, inMs: SHOW_IN_MS, holdMs: SHOW_HOLD_MS };
      this.addAt(it.card, it.from, it.to ?? this.land(it.card, pile), i * CARD_GAP, {
        duration: SHOW_IN_MS + SHOW_HOLD_MS + SHOW_OUT_MS,
        via,
        ...(it.card ? { flip: true as const } : {}),
      });
    });
    this.inEvent += n;
  }
  /** Tikin keräys: tauko, kortit kääntyvät nurin ja liukuvat kohteeseen. Tämän erän tikkiin lyödyt kortit pysyvät näkyvissä keräykseen asti. */
  collect(cards: readonly string[], pile: string, to: Anchor): void {
    const earlier = this.flights.length;
    const startOf = new Map<string, number>();
    cards.forEach((c, i) => {
      const lands = this.landed.get(pile)?.has(c) === true;
      const at = TRICK_PAUSE_MS + i * CARD_GAP;
      startOf.set(c, this.eventStart + at);
      this.addAt(c, this.at(c, pile), to, at, { flipToBack: true, z: i, ...(lands ? { latent: true as const } : {}) });
    });
    // Pinojärjestys = lyöntijärjestys: tikin kortin lyöntikopio ja keruukopio ovat samalla pinotasolla (kortin sija tikissä).
    for (const f of this.flights.slice(0, earlier)) {
      if (f.card !== null && f.to.k === 'card' && f.to.fallback.k === 'pile' && f.to.fallback.id === pile) {
        const idx = cards.indexOf(f.card);
        if (idx >= 0) f.z = idx;
      }
    }
    // Tikkiin juuri laskeutunut kortti pysyy näkyvissä siihen asti, kun sen oma keräyskopio lähtee liikkeelle.
    for (const f of this.flights.slice(0, earlier)) {
      if (f.to.k === 'card' && f.to.fallback.k === 'pile' && f.to.fallback.id === pile && f.card !== null) {
        const start = startOf.get(f.card);
        if (start === undefined) continue;
        const end = f.delay + (f.defer ?? 0) + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0);
        if (start > end) f.linger = (f.linger ?? 0) + (start - end);
      }
    }
    this.slots.delete(pile);
    this.landed.delete(pile);
  }
  /** Tractorin tikin kortit lyöntijärjestyksessä (edellinen näkymä + tämän erän lyönnit). */
  tractorTrick: { card: string; uid: string; to: Anchor }[] = [];
  /**
   * Tractorin tikin keräys: sama kortti voi olla tikissä kahdesti, joten kopiot erotetaan uid:llä. Suuren tikin
   * porrastus tiivistyy, jottei keräys veny.
   */
  collectTractor(to: Anchor): void {
    const trick = this.tractorTrick;
    const gap = Math.min(CARD_GAP, 600 / Math.max(1, trick.length));
    const earlier = this.flights.slice();
    trick.forEach((c, i) => {
      const at = TRICK_PAUSE_MS + i * gap;
      const landing = earlier.find((f) => f.to === c.to);
      this.addAt(c.card, c.to, to, at, { flipToBack: true, z: i, ...(landing ? { latent: true as const } : {}) });
      if (!landing) return;
      landing.z = i;
      const end = landing.delay + (landing.duration ?? CARD_FLIGHT_MS);
      landing.linger = Math.max(0, this.eventStart + at - end);
    });
    this.tractorTrick = [];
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
    const slot = this.landed.get(pile)?.get(card);
    return { k: 'card', card, fallback: pileAt(pile), ...(slot !== undefined ? { slot } : {}) };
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
      if (p !== undefined) b.play(p, cards.map((c) => ({ card: c, from: b.src(p, c) })), 'table');
      return;
    case 'build': {
      if (p === undefined) return;
      const to = pileAt(`build-${p}`);
      for (const c of cards) b.add(c, b.src(p, c), to);
      for (const t of take) b.add(t, b.at(t, 'table'), to);
      return;
    }
    case 'buildIncrease': {
      if (p === undefined) return;
      // Rakennelman omistus siirtyy korottajalle vasta tapahtuman jälkeen: kortti lentää korotettavaan (`onto`) rakennelmaan.
      const onto = int(ev.onto);
      const target = onto !== undefined && (b.has(`build-${onto}`) || !b.has(`build-${p}`)) ? `build-${onto}` : `build-${p}`;
      for (const c of cards) b.add(c, b.src(p, c), pileAt(target));
      return;
    }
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
      for (const c of tableCards.slice(0, MAX_BACKS * 2)) b.add(c, { k: 'deck' }, b.land(c, 'table'), undefined, true);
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
      if (ev.fromDeck !== true && ev.hidden !== true) {
        // Valepaskan epäily: paljastetut kortit käännetään pinon päällä näkyviin hetkeksi, ennen nostoa tai kaatoa.
        const shown = cards.slice(0, MAX_BACKS * 2);
        shown.forEach((rc, i) => {
          b.addAt(rc, pileAt('pile'), pileAt('pile'), i * CARD_GAP, {
            flip: true,
            duration: SHOW_IN_MS + 140,
            linger: REVEAL_SHOW_MS,
            toOffset: { x: (i - (shown.length - 1) / 2) * 30, y: -34 },
            noArrival: true,
          });
        });
        return;
      }
      const from: Anchor = ev.fromDeck === true ? { k: 'deck' } : ev.hidden === true && b.has(hiddenPile) ? pileAt(hiddenPile) : seatAt(p);
      b.add(c, from, b.land(c, 'pile'), undefined, true);
      b.revealed = { card: c, player: p };
      return;
    }
    case 'play': {
      if (p === undefined) return;
      if (ev.faceDown === true || cards.length === 0) {
        const k = Math.min(n ?? 1, MAX_BACKS);
        b.play(p, Array.from({ length: k }, () => ({ card: null, from: seatAt(p) })), 'pile');
        return;
      }
      const items: { card: string; from: Anchor }[] = [];
      for (const c of cards) {
        // Paljastettu kortti on jo lentänyt pinoon.
        if (b.revealed && b.revealed.player === p && b.revealed.card === c) {
          b.revealed = null;
          continue;
        }
        // Avoimesta pöytäkortista lyönti lähtee pelaajan omasta pöytäpinosta (ei avatarista / käden keskeltä).
        const tableId = `table-${p}`;
        const fromTable = ctx.prev?.piles.find((x) => x.id === tableId)?.cards.includes(c) === true;
        items.push({ card: c, from: fromTable ? b.at(c, tableId) : b.src(p, c) });
      }
      if (items.length > 0) b.play(p, items, 'pile');
      return;
    }
    case 'draw':
      if (p !== undefined && p !== me) b.backs(n ?? 1, { k: 'deck' }, seatAt(p));
      return;
    case 'drawn':
      if (p !== undefined) for (const c of cards) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    case 'burn':
      // Kaatosarja (kokoaminen, kääntö, liuku pöydän ulkopuolelle) on burnSequence.ts:n suunnitelma; poistopinoa ei näytetä.
      // Tämän jälkeiset lennot (nosto) alkavat vasta kaatosarjan jälkeen (timeline.ts).
      b.afterBurn = true;
      return;
    case 'pickUp': {
      if (p === undefined) return;
      const rev = b.revealed && b.revealed.player === p ? b.revealed.card : null;
      b.revealed = null;
      // Paljastettu kortti kuuluu nostettuun määrään (pino + kortti), mutta ei ole edellisen näkymän pinossa.
      // Paljastuksen jälkeen nosto lykätään, jotta paljastettu kortti ehtii laskeutua pinon päälle ja jäädä hetkeksi näkyviin.
      const defer = rev ? REVEAL_PICKUP_DEFER_MS : undefined;
      const before = b.flights.length;
      for (const c of prevTail(ctx.prev, 'pile', rev ? Math.max(0, (n ?? 0) - 1) : (n ?? 0))) b.add(c, pileAt('pile'), seatAt(p), defer);
      if (rev) b.add(rev, b.at(rev, 'pile'), seatAt(p), defer);
      // Koko nostettu määrä kuuluu selitettyihin kortteihin, vaikka lentoja rajataan (F13).
      if (p !== ctx.mySeat && n !== undefined) b.credit(p, n - (b.flights.length - before));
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
      if (ev.fromDeck === true) for (const c of cards) b.add(c, { k: 'deck' }, b.land(c, 'trick'), undefined, true);
      else b.play(p, cards.map((c) => ({ card: c, from: b.src(p, c) })), 'trick');
      return;
    case 'trickWon': {
      const team = int(ev.team) ?? 0;
      const to = b.has(`won${team}`) ? pileAt(`won${team}`) : p !== undefined ? seatAt(p) : { k: 'center' as const };
      b.collect(cards, 'trick', to);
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

function tractorTrickCard(card: string, player: number | null, before: readonly { card: string }[]): { card: string; uid: string; to: Anchor } {
  const uid = `${card}#${before.filter((x) => x.card === card).length}`;
  return { card, uid, to: { k: 'card', card, fallback: pileAt('trick'), uid, ...(player === null ? {} : { spot: `trick-${player}` }) } };
}

function tractorEvent(ev: GameEvent, b: Builder, ctx: FlightCtx): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  switch (ev.type) {
    case 'play': {
      if (p === undefined) return;
      const items = cards.map((c) => {
        const target = tractorTrickCard(c, p, b.tractorTrick);
        b.tractorTrick.push(target);
        return { card: c, from: b.src(p, c), to: target.to };
      });
      b.play(p, items, 'trick');
      return;
    }
    case 'trickWon': {
      const pile = `won${int(ev.team) ?? (p ?? 0) % 2}`;
      b.collectTractor(b.has(pile) ? pileAt(pile) : p !== undefined ? seatAt(p) : { k: 'center' });
      return;
    }
    case 'kittyTaken': {
      // Aloittaja itse saa kortit yksityisessä kittyCards-tapahtumassa.
      if (p === undefined || p === ctx.mySeat) return;
      const n = int(ev.count) ?? 8;
      b.backs(n, pileAt('kitty'), seatAt(p));
      b.credit(p, n - Math.min(n, MAX_BACKS));
      return;
    }
    case 'kittyCards':
      if (p !== undefined) for (const c of cards) b.add(c, pileAt('kitty'), seatAt(p), undefined, true);
      return;
    case 'bury':
      if (p !== undefined) b.backs(int(ev.count) ?? 8, seatAt(p), pileAt('kitty'));
      return;
    default:
  }
}

function ristiseiskaEvent(ev: GameEvent, b: Builder, covered: Set<string>): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  switch (ev.type) {
    case 'play':
      if (p !== undefined) for (const c of cards) b.play(p, [{ card: c, from: b.src(p, c) }], `row-${c.slice(-1)}`);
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
      if (p !== undefined) b.play(p, cards.map((c) => ({ card: c, from: b.src(p, c) })), 'discard');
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
      if (p !== undefined) b.play(p, cards.map((c) => ({ card: c, from: b.src(p, c) })), 'trick');
      return;
    case 'trick': {
      const w = int(ev.winner);
      if (w === undefined) return;
      // Vanhoissa lokeissa ei ole `team`-kenttää: 4 pelaajaa = winner % 2, 3 pelaajaa = winner.
      const team = int(ev.team) ?? (ctx.numPlayers === 4 ? w % 2 : w);
      const to = b.has(`taken${team}`) ? pileAt(`taken${team}`) : seatAt(w);
      b.collect(cards, 'trick', to);
      return;
    }
    case 'hand':
      if (p !== undefined) for (const c of cards.slice(0, MAX_BACKS * 2)) b.add(c, { k: 'deck' }, seatAt(p));
      return;
    default:
  }
}

function raminaEvent(ev: GameEvent, b: Builder, ctx: FlightCtx): void {
  const p = int(ev.player);
  const cards = cardList(ev);
  switch (ev.type) {
    case 'play':
      if (p === undefined) return;
      b.trickPlays.push(...cards);
      b.play(p, cards.map((c) => ({ card: c, from: b.src(p, c) })), 'trick');
      return;
    case 'trickWon': {
      if (p === undefined) return;
      // Kaikki tikin kortit lyöntijärjestyksessä (`cards`); vanhoissa lokeissa edellisen näkymän tikki + tämän erän lyönnit.
      let trick = cardList(ev);
      if (!Array.isArray(ev.cards)) {
        const prevTrick = ctx.prev?.piles.find((x) => x.id === 'trick')?.cards ?? [];
        trick = [...new Set([...prevTrick, ...b.trickPlays, ...(isCardStr(ev.card) ? [ev.card] : [])])];
      }
      b.trickPlays = [];
      // Voittaja: muu pelaaja = hänen paikkansa; oma voitto = oma voittopino (jos näkymässä).
      const to = p === ctx.mySeat && b.has('won') ? pileAt('won') : seatAt(p);
      b.collect(trick, 'trick', to);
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
    case 'drawCount':
      // Julkinen määrätapahtuma vaihdon korvaavasta nostosta; nostaja itse saa yksityisen `draw`-tapahtuman (ei tuplaa).
      if (p !== undefined && p !== ctx.mySeat) b.backs(int(ev.count) ?? 1, { k: 'deck' }, seatAt(p));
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
  if (ctx.game === 'tractor') for (const c of ctx.prev?.piles.find((x) => x.id === 'trick')?.cards ?? []) b.tractorTrick.push(tractorTrickCard(c, null, b.tractorTrick));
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
      case 'tractor': tractorEvent(ev, b, ctx); break;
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

/** Oma käsi näkymästä (`players[mySeat].hand`; varalla ylätason `hand`). Muiden korttien identiteettiä ei tiedetä. */
function ownHand(view: BaseView, mySeat: number | null): string[] {
  const fromPlayer = mySeat !== null ? (view.players[mySeat] as { hand?: unknown } | undefined)?.hand : undefined;
  const raw = Array.isArray(fromPlayer) ? fromPlayer : (view as { hand?: unknown }).hand;
  return Array.isArray(raw) ? raw.filter(isCardStr) : [];
}

/** Käsien jako kierroksittain (yksi kortti kerrallaan jokaiselle paikalle). Oma käsi kuvapuoli ylöspäin, muut selkäpuolina. */
function dealHands(view: BaseView, mySeat: number | null, start: number): { flights: Flight[]; end: number } {
  const out: Flight[] = [];
  let cursor = start;
  const mine = ownHand(view, mySeat);
  const rounds = Math.min(MAX_DEAL, Math.max(0, ...view.players.map((p) => p.handCount)));
  for (let round = 0; round < rounds; round++) {
    for (let seat = 0; seat < view.players.length; seat++) {
      if (view.players[seat].handCount <= round) continue;
      const card = seat === mySeat ? (mine[round] ?? null) : null;
      out.push({ card, from: { k: 'deck' }, to: seatAt(seat), delay: cursor, ...(card ? { flip: true as const } : {}) });
      cursor += INITIAL_GAP;
    }
  }
  return { flights: out, end: cursor };
}

/** Paskahousun alkutilanne: pino tyhjä, poistopakassa vain ennen jakoa poistetut (0 tai 5) ja kaikilla yhtä monta korttia. Kesken pelin avattu pöytä ei jaa uudelleen. */
function paskahousuPristine(view: BaseView): boolean {
  const removed = view.piles.find((p) => p.id === 'removed')?.count ?? 0;
  const pile = view.piles.find((p) => p.id === 'pile')?.count ?? 0;
  const first = view.players[0]?.handCount ?? 0;
  return pile === 0 && (removed === 0 || removed === 5) && view.players.every((p) => p.handCount === first);
}

/**
 * Paskahousun aloitusjako: poistoon menevät kortit, piilokortit, avoimet pöytäkortit ja lopuksi kädet paikoille.
 * Jokainen kortti ilmestyy kohteeseensa vasta kun sen lento saapuu.
 */
function paskahousuDeal(view: BaseView, mySeat: number | null): Flight[] {
  const out: Flight[] = [];
  let cursor = 0;
  const removed = Math.min(view.piles.find((p) => p.id === 'removed')?.count ?? 0, MAX_BACKS * 2);
  if (removed > 0) {
    // kaatoanimaatiot.md 3.7: viisi selkää liukuu pakasta pinon paikalle nipuksi (porrastus INITIAL_GAP), nippu pysähtyy hetkeksi
    // ja liukuu yhtenä pöydän ulkopuolelle häipyen. Vasta sen jälkeen alkaa käsien jako (ei suoraan pois lentäviä kortteja).
    const slideAt = (removed - 1) * INITIAL_GAP + BURN_FIVE_IN_MS + BURN_FIVE_HOLD_MS;
    for (let i = 0; i < removed; i++) {
      const at = cursor + i * INITIAL_GAP;
      out.push({ card: null, from: { k: 'deck' }, to: pileAt('pile'), delay: at, duration: BURN_FIVE_IN_MS, linger: cursor + slideAt - (at + BURN_FIVE_IN_MS) });
    }
    for (let i = 0; i < removed; i++) {
      out.push({ card: null, from: pileAt('pile'), to: { k: 'offTable' }, delay: cursor + slideAt, duration: ANIM.burn.slideMs, latent: true });
    }
    cursor += slideAt + ANIM.burn.slideMs + EVENT_SETTLE_MS;
  }
  const n = view.players.length;
  const hiddenOf = (s: number): number => view.piles.find((p) => p.id === `hidden-${s}`)?.count ?? 0;
  const tableOf = (s: number): string[] => view.piles.find((p) => p.id === `table-${s}`)?.cards ?? [];
  const hiddenRounds = Math.min(MAX_DEAL, Math.max(0, ...Array.from({ length: n }, (_, s) => hiddenOf(s))));
  for (let r = 0; r < hiddenRounds; r++) {
    for (let s = 0; s < n; s++) {
      if (hiddenOf(s) > r) {
        out.push({ card: null, from: { k: 'deck' }, to: pileAt(`hidden-${s}`), delay: cursor });
        cursor += INITIAL_GAP;
      }
    }
  }
  const tableRounds = Math.min(MAX_DEAL, Math.max(0, ...Array.from({ length: n }, (_, s) => tableOf(s).length)));
  for (let r = 0; r < tableRounds; r++) {
    for (let s = 0; s < n; s++) {
      const c = tableOf(s)[r];
      if (c !== undefined) {
        out.push({ card: c, from: { k: 'deck' }, to: { k: 'card', card: c, fallback: pileAt(`table-${s}`) }, delay: cursor, flip: true });
        cursor += INITIAL_GAP;
      }
    }
  }
  out.push(...dealHands(view, mySeat, cursor).flights);
  return out;
}

/**
 * Uuden pelin (pöydän avaus ilman tapahtumia tai Uusi peli) aloitusjako: pöydän avokortit pakasta pinoon, sitten
 * kädet pakasta paikoille kierroksittain (yksi kortti kerrallaan jokaiselle). Oma käsi lentää kuvapuoli ylöspäin,
 * jos näkymä kertoo kortit (`hand`), muut selkäpuolina. Ei pakkaa: lähtö on pöydän keskusta (ankkurin varapolku).
 */
export function initialDealFlights(view: BaseView, game: string, mySeat: number | null = null): Flight[] {
  if (view.phase === 'finished') return [];
  if (game === 'paskahousu') return paskahousuPristine(view) ? paskahousuDeal(view, mySeat) : [];
  const out: Flight[] = [];
  let cursor = 0;
  const table = view.piles.find((p) => p.id === 'table');
  for (const c of (table?.cards ?? []).slice(0, MAX_BACKS * 2)) {
    out.push({ card: c, from: { k: 'deck' }, to: { k: 'card', card: c, fallback: pileAt('table') }, delay: cursor, flip: true });
    cursor += INITIAL_GAP;
  }
  if (out.length > 0) cursor += CARD_FLIGHT_MS / 2;
  out.push(...dealHands(view, mySeat, cursor).flights);
  return out;
}

/**
 * Jaossa ja muissa tilanteissa, joista muut kuin oma paikka eivät saa tapahtumaa (visibleTo), kädenkoon kasvu
 * näkymässä kertoo korttien tulleen: selkäpuolet pakasta paikalle. `explained` = tapahtumilla jo selitetyt kortit.
 */
export function handGrowthFlights(prev: BaseView | null, next: BaseView, mySeat: number | null, explained: Record<number, number>): Flight[] {
  if (!prev) return [];
  const grownBy = new Map<number, number>();
  next.players.forEach((pv, seat) => {
    if (seat === mySeat) return;
    const before = prev.players[seat]?.handCount;
    if (before === undefined) return;
    const grown = pv.handCount - before - (explained[seat] ?? 0);
    if (grown <= 0 || grown > MAX_DEAL) return;
    grownBy.set(seat, grown);
  });
  // Kierroksittain: yksi kortti kerrallaan jokaiselle paikalle (kuten oikea jako).
  const out: Flight[] = [];
  for (let round = 0; round < MAX_DEAL; round++) {
    for (const [seat, n] of grownBy) {
      if (n > round) out.push({ card: null, from: { k: 'deck' }, to: seatAt(seat), delay: out.length * CARD_GAP });
    }
  }
  return out;
}
