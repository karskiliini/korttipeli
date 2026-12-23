// Lentävien korttien DOM-mittaus: ankkurit -> ruutukoordinaatit (puhdas funktio juuresta).

import type { Anchor } from './flights.ts';
import { DISCARD_ANCHOR, discardAnchorRect } from './tableLayout.ts';

export interface Rect {
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** Kortin kierto asteina (heitetty kortti pinossa); puuttuu = suora. */
  rot?: number;
}

export type RectMap = Map<string, Rect>;

function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  const base = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height };
  const rot = Number(el.getAttribute('data-rot'));
  if (!el.hasAttribute('data-rot') || !Number.isFinite(rot) || rot === 0) return base;
  // Kierretyn kortin rajaruutu on suurempi kuin kortti: palautetaan kortin oma koko (pienillä kulmilla käänteinen 2x2-ratkaisu).
  const a = Math.abs((rot * Math.PI) / 180);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const det = c * c - s * s;
  const w = det > 0.2 ? (r.width * c - r.height * s) / det : r.width;
  const h = det > 0.2 ? (r.height * c - r.width * s) / det : r.height;
  return { ...base, w, h, rot };
}

export const DEFAULT_CARD_W = 46;

const cardLike = (r: Rect): boolean => r.w >= 20 && r.w <= 160 && r.h / r.w >= 1.25 && r.h / r.w <= 1.55;

/** Lentokopion koko (F25): kohdekortin todellinen leveys; muuten lähteen; muuten oletus. Skaalat suhteessa tähän. */
export function flightSize(from: Rect, to: Rect, ref?: number): { w: number; h: number; fromScale: number; toScale: number } {
  const w = cardLike(to) ? to.w : cardLike(from) ? from.w : ref ?? DEFAULT_CARD_W;
  return {
    w,
    h: w * 1.4,
    fromScale: cardLike(from) ? from.w / w : 1,
    toScale: cardLike(to) ? 1 : 0.85,
  };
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
  if (felt) {
    const f = rectOf(felt);
    m.set('center', f);
    // Kaatopakka (tableLayout.ts): kaikki kaatokortit ja -niput liukuvat samaan ankkuriin; poistopino on sama paikka.
    const cardW = (m.get('cardref') ?? rectOfFirstCard(root))?.w ?? DEFAULT_CARD_W;
    const discard = discardAnchorRect(f, cardW);
    m.set(DISCARD_ANCHOR, discard);
    if (!m.has('pile:removed')) m.set('pile:removed', discard);
  }
  // Merkityt paikat (Tractorin tikki pelaajittain) ja pinon kortit uid:llä: kahden pakan samat kortit erottuvat toisistaan.
  root.querySelectorAll('[data-spot]').forEach((el) => m.set(`spot:${el.getAttribute('data-spot')}`, rectOf(el)));
  root.querySelectorAll('[data-pile] [data-uid]').forEach((el) => {
    m.set(`uid:${el.closest('[data-pile]')?.getAttribute('data-pile')}:${el.getAttribute('data-uid')}`, rectOf(el));
  });
  root.querySelectorAll('.hand [data-card]').forEach((el) => {
    const c = el.getAttribute('data-card');
    if (c) m.set(`card:${c}`, rectOf(el));
  });
  root.querySelectorAll('[data-pcard]').forEach((el) => {
    const c = el.getAttribute('data-pcard');
    if (c && !m.has(`card:${c}`)) m.set(`card:${c}`, rectOf(el));
  });
  // Vertailukortin leveys (pöydän kortti, muuten käden): kortittomien päiden (paikka, keskusta) lennoille.
  const refEl = root.querySelector('[data-pcard]') ?? root.querySelector('.hand [data-card]');
  if (refEl) {
    const r = rectOf(refEl);
    if (cardLike(r)) m.set('cardref', r);
  }
  return m;
}

/** Mittaus ilman yksittäisten korttien paikkoja (`card:*`): pinojen, paikkojen ja keskustan paikat säilyvät. */
export function withoutCardKeys(m: RectMap): RectMap {
  const out: RectMap = new Map();
  for (const [k, v] of m) if (!k.startsWith('card:') && !k.startsWith('uid:')) out.set(k, v);
  return out;
}

function rectOfFirstCard(root: ParentNode): Rect | null {
  const el = root.querySelector('[data-pcard]') ?? root.querySelector('.hand [data-card]');
  return el ? rectOf(el) : null;
}

/** Pinon näkyvät kortit (uid, kortti, sijainti) kaatonipun kokoamisen lähtöasennoiksi. */
export function measurePileCards(root: ParentNode, pileId: string): { uid: string; card: string | null; rect: Rect }[] {
  const pile = [...root.querySelectorAll('[data-pile]')].find((el) => el.getAttribute('data-pile') === pileId);
  if (!pile) return [];
  return [...pile.querySelectorAll('[data-pcard]')].map((el) => ({ uid: el.getAttribute('data-uid') ?? '', card: el.getAttribute('data-pcard'), rect: rectOf(el) }));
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
    case 'offTable': return [DISCARD_ANCHOR, 'pile:removed', 'center'];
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
  if (a.k === 'card' && a.uid && a.fallback.k === 'pile') {
    const own = first(`uid:${a.fallback.id}:${a.uid}`, maps);
    if (own) return own;
    const spot = a.spot ? first(`spot:${a.spot}`, maps) : null;
    const ref = first('cardref', maps);
    if (spot && ref) return { cx: spot.cx, cy: spot.cy, w: ref.w, h: ref.h };
    return lookup(a.fallback, mySeat, ...maps);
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
