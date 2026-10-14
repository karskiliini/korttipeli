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
    if (id) m.set(`pile:${id}`, rectOf(cards));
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
  }
}

/** Ensimmäinen löytyvä sijainti annetuista mittauksista (avaimen ensisijaisuus ensin, sitten kartat järjestyksessä). */
export function lookup(a: Anchor, mySeat: number | null, ...maps: RectMap[]): Rect | null {
  for (const key of anchorKeys(a, mySeat)) {
    for (const map of maps) {
      const r = map.get(key);
      if (r) return r;
    }
  }
  return null;
}
