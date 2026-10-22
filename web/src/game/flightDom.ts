// Lentävien korttien DOM-mittaus: ankkurit -> ruutukoordinaatit (puhdas funktio juuresta).

import type { Anchor } from './flights.ts';

export interface Rect {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export type RectMap = Map<string, Rect>;

function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height };
}

/** Pöydän mitattavat kohteet: pinot, paikat, oma käsi, näkyvät kortit ja pöydän keskusta. */
export function snapshotRects(root: ParentNode): RectMap {
  const m: RectMap = new Map();
  root.querySelectorAll('[data-pile]').forEach((el) => {
    const id = el.getAttribute('data-pile');
    const cards = el.querySelector('.pile-cards') ?? el;
    if (!id) return;
    const pileRect = rectOf(cards);
    m.set(`pile:${id}`, pileRect);
    // Pinon seuraavan kortin paikka (viimeinen kortti + askel) ja askel: lentävä kortti voi tähdätä lopulliseen paikkaansa.
    const rs = [...el.querySelectorAll('[data-pcard]')].map(rectOf);
    const last = rs[rs.length - 1];
    if (last) {
      const prev = rs[rs.length - 2];
      const step = prev ? { cx: last.cx - prev.cx, cy: last.cy - prev.cy, w: 0, h: 0 } : { cx: Math.min(last.w * 0.4, 28), cy: 0, w: 0, h: 0 };
      m.set(`step:${id}`, step);
      m.set(`next:${id}`, { ...last, cx: last.cx + step.cx, cy: last.cy + step.cy });
    }
  });
  root.querySelectorAll('[data-seat]').forEach((el) => {
    const n = el.getAttribute('data-seat');
    const av = el.querySelector('.seat-avatar') ?? el;
    if (n !== null) m.set(`seat:${n}`, rectOf(av));
  });
  const hand = root.querySelector('.hand');
  if (hand) m.set('hand', rectOf(hand));
  const felt = root.querySelector('.felt');
  if (felt) m.set('center', rectOf(felt));
  root.querySelectorAll('.hand [data-card]').forEach((el) => {
    const c = el.getAttribute('data-card');
    if (c) m.set(`card:${c}`, rectOf(el));
  });
  root.querySelectorAll('[data-pcard]').forEach((el) => {
    const c = el.getAttribute('data-pcard');
    if (c && !m.has(`card:${c}`)) m.set(`card:${c}`, rectOf(el));
  });
  return m;
}

/** Ankkurin ehdokasavaimet tärkeysjärjestyksessä. */
export function anchorKeys(a: Anchor, mySeat: number | null): string[] {
  switch (a.k) {
    case 'seat': return a.seat === mySeat ? ['hand', `seat:${a.seat}`, 'center'] : [`seat:${a.seat}`, 'center'];
    case 'pile': return [`pile:${a.id}`, 'center'];
    case 'deck': return ['pile:deck', 'pile:stock', 'center'];
    case 'center': return ['center'];
    case 'card': return [`card:${a.card}`, ...anchorKeys(a.fallback, mySeat)];
    case 'seatShow': return anchorKeys({ k: 'seat', seat: a.seat }, mySeat);
  }
}

/** Lyöjän paikan ja pöydän keskustan välinen näyttöpiste (osuus matkasta paikalta keskustaan). */
export const SEAT_SHOW_T = 0.38;

function first(key: string, maps: RectMap[]): Rect | null {
  for (const map of maps) {
    const r = map.get(key);
    if (r) return r;
  }
  return null;
}

/** Ensimmäinen löytyvä sijainti annetuista mittauksista (avaimen ensisijaisuus ensin, sitten kartat järjestyksessä). */
export function lookup(a: Anchor, mySeat: number | null, ...maps: RectMap[]): Rect | null {
  if (a.k === 'seatShow') {
    const seat = lookup({ k: 'seat', seat: a.seat }, mySeat, ...maps);
    const center = lookup({ k: 'center' }, mySeat, ...maps);
    if (!seat || !center) return seat ?? center;
    return { ...seat, cx: seat.cx + (center.cx - seat.cx) * SEAT_SHOW_T, cy: seat.cy + (center.cy - seat.cy) * SEAT_SHOW_T };
  }
  if (a.k === 'card') {
    const exact = first(`card:${a.card}`, maps);
    if (exact) return exact;
    if (a.fallback.k === 'pile') {
      // Kortti ei ole (vielä) näkyvissä: pinon seuraava vapaa paikka (+ tämän erän järjestys).
      const next = first(`next:${a.fallback.id}`, maps);
      const step = first(`step:${a.fallback.id}`, maps);
      if (next && step) {
        const n = a.slot ?? 0;
        return { ...next, cx: next.cx + step.cx * n, cy: next.cy + step.cy * n };
      }
    }
    return lookup(a.fallback, mySeat, ...maps);
  }
  for (const key of anchorKeys(a, mySeat)) {
    for (const map of maps) {
      const r = map.get(key);
      if (r) return r;
    }
  }
  return null;
}
