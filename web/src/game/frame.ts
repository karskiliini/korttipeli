// Näytetyn kehyksen muodostus (docs/animaatiojono.md 3.3): `next`-tila, josta saapuvat kortit on piilotettu ja johon lähtevät
// kortit on palautettu, kunnes niiden lento alkaa. Puhdas funktio; useFlights käyttää samaa uid-logiikkaa lentojen kohteisiin.
// Identiteetti on uid = `koodi#n` (n = esiintymä vyöhykkeessä), joten kahdella pakalla vain uusi esiintymä piilotetaan.

import { uniqueIds } from './moves.ts';

export interface ZoneState {
  cards: readonly string[];
  /** Kortteja yhteensä (suurempi kuin `cards.length`, kun osa on tuntemattomia). */
  count: number;
}
export type ZoneMap = Record<string, ZoneState>;

export interface FrameFlight {
  /** Kortti kuvapuoli ylöspäin tai null = selkäpuoli. */
  card: string | null;
  /** Lähdevyöhyke (null = ei vyöhykettä, esim. pöydän ulkopuoli). */
  from: string | null;
  /** Kohdevyöhyke. */
  to: string | null;
  startMs: number;
  endMs: number;
}

export interface FrameZone {
  /** Näytettävät kortit (lähtevät palautettuina). Saapuvat ovat mukana, mutta ne on piilotettu `hidden`illä. */
  cards: string[];
  /** Näytettävä määrä = next ± laskeutumattomat/lähtemättömät. */
  count: number;
  /** Piilotettavat kortit uid:llä (saapuva lentokopio on päällä). */
  hidden: Set<string>;
}

/**
 * Saapuvan kortin uid vyöhykkeessä: vyöhykkeen viimeinen vielä piilottamaton `code`-esiintymä. `taken` = jo piilotetut uid:t.
 * Null, jos korttia ei ole vyöhykkeessä (kohde ei näy).
 */
export function arrivalUid(cards: readonly string[], code: string, taken: ReadonlySet<string>): string | null {
  const ids = uniqueIds(cards);
  for (let i = ids.length - 1; i >= 0; i--) {
    if (cards[i] === code && !taken.has(ids[i])) return ids[i];
  }
  return null;
}

/** Kehys hetkellä `t` (ms vaiheen alusta) jokaiselle vyöhykkeelle. */
export function composeFrame(prev: ZoneMap, next: ZoneMap, flights: readonly FrameFlight[], t: number): Record<string, FrameZone> {
  const zones = new Set([...Object.keys(prev), ...Object.keys(next)]);
  const out: Record<string, FrameZone> = {};
  for (const z of zones) {
    const base = next[z] ?? { cards: [], count: 0 };
    const cards = [...base.cards];
    let count = base.count;
    // Lähtevät: lento ei ole vielä alkanut, joten kortti on yhä entisessä paikassaan ja asennossaan.
    const before = prev[z]?.cards ?? [];
    for (const f of flights) {
      if (f.from !== z || t >= f.startMs) continue;
      count += 1;
      if (f.card === null) continue;
      const at = before.lastIndexOf(f.card);
      cards.splice(at < 0 ? cards.length : Math.min(at, cards.length), 0, f.card);
    }
    // Saapuvat: kortti on kohteessa tilaa varaavana mutta piilossa, eikä sitä lasketa mukaan.
    const hidden = new Set<string>();
    for (const f of flights) {
      if (f.to !== z || t >= f.endMs) continue;
      count = Math.max(0, count - 1);
      if (f.card === null) continue;
      const uid = arrivalUid(cards, f.card, hidden);
      if (uid) hidden.add(uid);
    }
    out[z] = { cards, count, hidden };
  }
  return out;
}
