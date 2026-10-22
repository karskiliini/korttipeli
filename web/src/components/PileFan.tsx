import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode, RefObject } from 'react';
import { FAN_MS, LONG_PRESS_MS, fanLayout } from '../game/pileFan.ts';
import type { FanLayout } from '../game/pileFan.ts';
import { prefersReducedMotion } from '../game/redking.ts';

type Phase = 'in' | 'open' | 'closing';

interface FanState {
  phase: Phase;
  layout: FanLayout;
  home: { x: number; y: number };
}

/**
 * Pinon tutkiminen: hover (hiiri) tai pitkä painallus (kosketus) avaa viuhkan, poistuminen/vapautus sulkee sen.
 * Palauttaa pinoelementille liitettävät kuuntelijat ja viuhkaelementin. `enabled` false -> ei tee mitään.
 */
export function usePileFan(args: { enabled: boolean; cards: readonly string[]; target: RefObject<HTMLElement | null>; render: (card: string) => ReactNode }): { handlers: Record<string, unknown>; fan: ReactNode } {
  const { enabled, cards, target, render } = args;
  const [state, setState] = useState<FanState | null>(null);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openRef = useRef(false);
  const later = (fn: () => void, ms: number): void => {
    const id = setTimeout(() => { timers.current.delete(id); fn(); }, ms);
    timers.current.add(id);
  };
  useEffect(() => {
    const set = timers.current;
    return () => { for (const id of set) clearTimeout(id); clearTimeout(press.current); };
  }, []);

  const open = useCallback((): void => {
    const el = target.current;
    if (!enabled || !el || cards.length < 2 || openRef.current) return;
    const first = el.querySelector('[data-pcard]') ?? el;
    const cr = first.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const w = cr.width || 60;
    const h = cr.height || w * 1.4;
    const home = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const layout = fanLayout(cards.length, { w, h }, { w: window.innerWidth, h: window.innerHeight }, home);
    openRef.current = true;
    const reduced = prefersReducedMotion();
    setState({ phase: reduced ? 'open' : 'in', layout, home });
    if (!reduced) later(() => setState((cur) => (cur && cur.phase === 'in' ? { ...cur, phase: 'open' } : cur)), 30);
  }, [enabled, cards.length, target]);

  const close = useCallback((): void => {
    clearTimeout(press.current);
    if (!openRef.current) return;
    openRef.current = false;
    if (prefersReducedMotion()) { setState(null); return; }
    setState((cur) => (cur ? { ...cur, phase: 'closing' } : cur));
    later(() => { if (!openRef.current) setState(null); }, FAN_MS + 20);
  }, []);

  // Asetus pois tai pino pienenee: viuhka ei näy (ja voidaan avata uudelleen).
  const usable = enabled && cards.length >= 2;
  useEffect(() => {
    if (!usable) openRef.current = false;
  }, [usable]);

  const handlers: Record<string, unknown> = enabled
    ? {
        onPointerEnter: (e: PointerEvent) => { if (e.pointerType !== 'touch') open(); },
        onPointerLeave: (e: PointerEvent) => { if (e.pointerType !== 'touch') close(); },
        onPointerDown: (e: PointerEvent) => {
          if (e.pointerType !== 'touch') return;
          clearTimeout(press.current);
          press.current = setTimeout(open, LONG_PRESS_MS);
        },
        onPointerUp: (e: PointerEvent) => { if (e.pointerType === 'touch') close(); },
        onPointerCancel: close,
        onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
        'data-inspect': '',
      }
    : {};

  const fan = usable && state && (
    <div className="pile-fan" data-testid="pile-fan" data-phase={state.phase} aria-hidden="true" style={{ left: state.layout.cx, top: state.layout.cy }}>
      {cards.map((c, i) => {
        const at = state.layout.cards[i];
        const out = state.phase === 'open';
        const from = { x: state.home.x - state.layout.cx, y: state.home.y - state.layout.cy };
        const x = out ? at.x : from.x;
        const y = out ? at.y : from.y;
        const rot = out ? at.rot : 0;
        return (
          <span key={`${c}#${i}`} className="pile-fan-card" data-fan-card={c} style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${rot}deg)`, zIndex: i }}>
            {render(c)}
          </span>
        );
      })}
    </div>
  );
  return { handlers, fan };
}
