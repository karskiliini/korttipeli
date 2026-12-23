// Heitetyt kortit (SPEC §10): pelipakkaan/tikkiin lyöty kortti jää pienellä deterministisellä kiertymällä ja siirtymällä,
// hieman lyöjän istumapaikan puolelle pinon keskipisteestä. Kortit ovat aina osittain päällekkäin (myöhempi päällä).
// Puhdas logiikka; piirto on TableScreen.tsx:n Pile-komponentissa ja lopullisen paikan mittaus flightDom.ts:ssä.

import type { GameEvent } from '@korttipeli/engine';
import { isCard } from './cards.ts';
import { seatPosition, slotOf } from './layout.ts';

/**
 * Pelikohtainen pino, jonka kortit "heitetään". Casinon/Laistocasinon pöytäkortit eivät kuulu tähän: ne pysyvät erillään.
 * Tractorin tikissä voi olla kymmeniä kortteja, joten se piirretään pelaajittain (TractorTrick) eikä heitettynä pinona.
 */
const THROW_PILE: Readonly<Record<string, string>> = {
  paskahousu: 'pile',
  ristikontra: 'trick',
  marjapussi: 'trick',
  ramina: 'trick',
  seiskanvaihto: 'discard',
};

export function isThrowPile(game: string, pileId: string): boolean {
  return THROW_PILE[game] === pileId;
}

/** Siirtymä kortin leveyksinä (x oikealle, y alas) ja kierto asteina. */
export interface Throw {
  dx: number;
  dy: number;
  rot: number;
}

/**
 * Heiton mitat (kortin leveyksinä): kortit sijoitetaan kultaisen kulman mukaan soikiolle pinon keskipisteen ympärille,
 * jolloin mitkä tahansa peräkkäiset THROW_VISIBLE korttia ovat selvästi erillään toisistaan (jokaisen erottaa),
 * ja lisäksi lyöjän suuntaan on pieni siirtymä. Kierto on aina vähintään THROW_ROT_MIN astetta (ei suoraan).
 */
export const THROW_VISIBLE = 5;
export const THROW_RING_X = 0.5;
export const THROW_RING_Y = 0.36;
export const THROW_SIDE_X = 0.06;
export const THROW_SIDE_Y = 0.05;
export const THROW_JITTER = 0.03;
export const THROW_ROT_MIN = 4;
export const THROW_ROT_MAX = 18;
/** Pinon korttialueen mitat kortin leveyksinä (leveys, ylimääräinen korkeus kortin korkeuden päälle) ja kortin keskipisteen yläreuna. */
export const THROW_AREA_W = 2 * (0.5 + THROW_RING_X + THROW_SIDE_X + THROW_JITTER);
export const THROW_AREA_EXTRA_H = 2 * (THROW_RING_Y + THROW_SIDE_Y + THROW_JITTER);
const GOLDEN_ANGLE = 2.399963229728653;

export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h >>> 0;
}

/** Luku väliltä -1..1 hashin kahdeksan bitin lohkosta. */
const unit = (h: number, shift: number): number => ((h >>> shift) & 0xff) / 127.5 - 1;

/** Yksi heitto: `dir` = yksikkövektorin suuntainen (≈ -1..1) suunta pinon keskeltä lyöjän paikkaa kohti (null = ei tiedossa). */
export function throwFor(card: string, moveNo: number, dir: { x: number; y: number } | null): Throw {
  const h = hash32(`${card}:${moveNo}`);
  const a = moveNo * GOLDEN_ANGLE;
  const mag = THROW_ROT_MIN + ((unit(h, 16) + 1) / 2) * (THROW_ROT_MAX - THROW_ROT_MIN);
  return {
    dx: Math.cos(a) * THROW_RING_X + (dir ? dir.x * THROW_SIDE_X : 0) + unit(h, 0) * THROW_JITTER,
    dy: Math.sin(a) * THROW_RING_Y + (dir ? dir.y * THROW_SIDE_Y : 0) + unit(h, 8) * THROW_JITTER,
    rot: unit(h, 24) < 0 ? -mag : mag,
  };
}

/** Suunta felt-keskipisteestä paikkaan (näyttöpaikan mukaan, oma paikka alhaalla). */
export function seatDirection(seat: number, count: number, mySeat: number | null): { x: number; y: number } {
  const p = seatPosition(slotOf(seat, count, mySeat), count);
  return { x: (p.left - 50) / 43, y: (p.top - 50) / 41 };
}

/** Kortti -> viimeisin lyöjä tapahtumista (play/seven/paljastus pakasta tai piilosta). Tuntematon kortti puuttuu kartasta. */
export function playersOfCards(events: readonly GameEvent[] | undefined): Map<string, number> {
  const m = new Map<string, number>();
  for (const ev of events ?? []) {
    if (typeof ev.player !== 'number') continue;
    const played = ev.type === 'play' || ev.type === 'seven' || (ev.type === 'reveal' && (ev.fromDeck === true || ev.hidden === true));
    if (!played) continue;
    const cards = Array.isArray(ev.cards) ? ev.cards : [ev.card];
    for (const c of cards) if (typeof c === 'string' && isCard(c)) m.set(c, ev.player);
  }
  return m;
}

export interface PlacedThrow extends Throw {
  card: string;
  /** Kortin sijainti pinossa (siirron järjestysnumero pinossa); myöhempi = suurempi z-index. */
  z: number;
}

/**
 * Pinon näkyvien korttien heitot. `first` = ensimmäisen näytetyn kortin absoluuttinen indeksi pinossa
 * (siirron numero ei muutu, kun vanhimmat kortit karsiutuvat näkyvistä).
 */
export function pileThrows(cards: readonly string[], first: number, seatOf: (card: string) => number | null, dirOf: (seat: number) => { x: number; y: number }): PlacedThrow[] {
  return cards.map((card, i) => {
    const seat = seatOf(card);
    return { card, z: first + i, ...throwFor(card, first + i, seat === null ? null : dirOf(seat)) };
  });
}
