// Maaryhmän siirto vetämällä käden alalaidasta (Risti-seiska, SPEC 22.10. klo 14:17): käsi järjestyy livenä vedon aikana.
// Pelkkä näkymäasetus (ei pelitilaa). Hiiri ja kosketus: pointer-tapahtumat; veto alkaa kortin alalaidasta, joten kortin
// valinta/pelaaminen (napautus yläosaan) ja liukuvalinta (swipe.ts, vain kortin yläosasta) eivät sekoitu siihen.

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { dropIndex, moveSuit } from './sevens.ts';

/** Kortin alaosa (osuus korkeudesta), josta veto alkaa. */
export const DRAG_ZONE = 0.28;
/** Vedon aloituskynnys pikseleinä: sitä pienempi liike on tavallinen napautus. */
export const DRAG_THRESHOLD = 6;

/** Osuuko painallus kortin alalaitaan (`y` = painalluksen y, `rect` = kortin laatikko)? */
export function inDragZone(y: number, rect: { top: number; height: number }): boolean {
  return rect.height > 0 && y >= rect.top + rect.height * (1 - DRAG_ZONE);
}

interface Group {
  suit: string;
  left: number;
  right: number;
}

interface DragRun {
  suit: string;
  startX: number;
  pointerId: number;
  active: boolean;
  groups: Group[];
}

export interface SuitDrag {
  /** Esikatseluna näytettävä maajärjestys vedon aikana (null = ei vetoa). */
  preview: string[] | null;
  /** Vedettävä maa (null = ei vetoa). */
  suit: string | null;
  handlers: {
    onPointerDown: (e: ReactPointerEvent) => void;
    onPointerMove: (e: ReactPointerEvent) => void;
    onPointerUp: (e: ReactPointerEvent) => void;
    onPointerCancel: (e: ReactPointerEvent) => void;
  };
}

/** Käsikorttien maaryhmien laatikot (offsetLeft/Width kuvaavat asettelua ilman kiertoa tai siirtymiä). */
function measureGroups(root: HTMLElement): Group[] {
  const groups: Group[] = [];
  root.querySelectorAll<HTMLElement>('[data-hand-idx][data-suit]').forEach((el) => {
    const suit = el.getAttribute('data-suit')!;
    const last = groups[groups.length - 1];
    const left = el.offsetLeft;
    const right = left + el.offsetWidth;
    if (last && last.suit === suit) last.right = right;
    else groups.push({ suit, left, right });
  });
  return groups;
}

export function useSuitDrag(args: { enabled: boolean; handRef: RefObject<HTMLElement | null>; order: readonly string[]; setOrder: (o: string[]) => void; blockClick: () => void }): SuitDrag {
  const { enabled, handRef, order, setOrder, blockClick } = args;
  const run = useRef<DragRun | null>(null);
  const latest = useRef<string[] | null>(null);
  const [state, setState] = useState<{ suit: string; dx: number; preview: string[] } | null>(null);

  const finish = useCallback((commit: boolean): void => {
    const r = run.current;
    run.current = null;
    if (!r || !r.active) return;
    blockClick();
    if (commit && latest.current) setOrder(latest.current);
    latest.current = null;
    setState(null);
  }, [blockClick, setOrder]);

  const onPointerDown = (e: ReactPointerEvent): void => {
    const hand = handRef.current;
    if (!enabled || !hand || (e.button ?? 0) !== 0) return;
    const card = (e.target as Element | null)?.closest?.('[data-hand-idx]') as HTMLElement | null;
    if (!card || !hand.contains(card)) return;
    if (!inDragZone(e.clientY, card.getBoundingClientRect())) return;
    const suit = card.getAttribute('data-suit');
    if (!suit) return;
    run.current = { suit, startX: e.clientX, pointerId: e.pointerId, active: false, groups: measureGroups(hand) };
  };

  const onPointerMove = (e: ReactPointerEvent): void => {
    const r = run.current;
    if (!r || e.pointerId !== r.pointerId) return;
    const dx = e.clientX - r.startX;
    if (!r.active) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      r.active = true;
      try { handRef.current?.setPointerCapture?.(e.pointerId); } catch { /* ei tuettu */ }
    }
    const self = r.groups.find((g) => g.suit === r.suit);
    if (!self) return;
    const others = r.groups.filter((g) => g.suit !== r.suit).map((g) => (g.left + g.right) / 2);
    const center = (self.left + self.right) / 2 + dx;
    const target = dropIndex(others, center);
    // Maajärjestys = käden nykyiset maaryhmät (ei kaikki pelin maat): siirretään vedettävä ryhmä kohtaan `target`.
    const visible = r.groups.map((g) => g.suit);
    const moved = moveSuit(visible, r.suit, target);
    const preview = [...moved, ...order.filter((s) => !moved.includes(s))];
    latest.current = preview;
    setState((cur) => (cur && cur.dx === dx && cur.preview.join() === preview.join() ? cur : { suit: r.suit, dx, preview }));
  };

  const onPointerUp = (e: ReactPointerEvent): void => {
    const r = run.current;
    if (!r || e.pointerId !== r.pointerId) return;
    try { handRef.current?.releasePointerCapture?.(e.pointerId); } catch { /* ei tuettu */ }
    finish(true);
  };
  const onPointerCancel = (): void => finish(false);

  // Vedettävä ryhmä seuraa osoitinta: siirtymä = (alkuperäinen paikka + veto) - paikka järjestyksen vaihdon jälkeen.
  useLayoutEffect(() => {
    const hand = handRef.current;
    if (!hand) return;
    const all = hand.querySelectorAll<HTMLElement>('[data-hand-idx]');
    if (!state) {
      all.forEach((el) => el.style.removeProperty('--drag-x'));
      return;
    }
    const r = run.current;
    const self = r?.groups.find((g) => g.suit === state.suit);
    const mine = Array.from(all).filter((el) => el.getAttribute('data-suit') === state.suit);
    if (!self || mine.length === 0) return;
    const natural = mine[0].offsetLeft;
    const shift = self.left + state.dx - natural;
    mine.forEach((el) => el.style.setProperty('--drag-x', `${shift}px`));
  }, [state, handRef]);

  const live = enabled ? state : null;
  return { preview: live?.preview ?? null, suit: live?.suit ?? null, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } };
}

/**
 * Käden uudelleenjärjestyksen animointi (FLIP): kun korttien paikka muuttuu, kortti liukuu vanhasta paikastaan uuteen.
 * `skipSuit` = vedettävä maa (seuraa osoitinta eikä liu'u).
 */
export function useFlipHand(handRef: RefObject<HTMLElement | null>, key: string, skipSuit: string | null, enabled: boolean): void {
  const prev = useRef<Map<string, number>>(new Map());
  useLayoutEffect(() => {
    const hand = handRef.current;
    if (!hand || !enabled) return;
    const next = new Map<string, number>();
    hand.querySelectorAll<HTMLElement>('[data-hand-idx]').forEach((el) => {
      const id = el.getAttribute('data-card-id');
      if (!id) return;
      const left = el.offsetLeft;
      next.set(id, left);
      const before = prev.current.get(id);
      if (before === undefined || before === left || el.getAttribute('data-suit') === skipSuit) return;
      if (typeof el.animate === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        el.animate([{ translate: `${before - left}px 0` }, { translate: '0 0' }], { duration: 220, easing: 'cubic-bezier(0.25, 0.8, 0.3, 1)' });
      }
    });
    prev.current = next;
  }, [handRef, key, skipSuit, enabled]);
}
