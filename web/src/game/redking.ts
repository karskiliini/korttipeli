// Ristikontran punaisen kurkon hylkäysanimaatio (redKingRejected-tapahtuma): puhdas jäsennys + vaiheaikataulu.

import { useEffect, useRef, useState } from 'react';
import type { GameEvent } from '@korttipeli/engine';
import { isCard } from './cards.ts';

export interface RedKingRejection {
  /** Yrittäjän paikka. */
  player: number;
  /** Yritetty (kielletty) kortti, esim. "KD". */
  card: string;
  /** Ottopakassa piilossa ollut ensimmäinen punainen kurko. */
  revealedCard: string | null;
  /** Ottopakan omistava paikka/joukkue; null jos kurko on vielä käynnissä olevassa tikissä. */
  revealedSeat: number | null;
  revealedTeam: number | null;
}

const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);

export function parseRedKingRejected(ev: GameEvent): RedKingRejection | null {
  if (ev.type !== 'redKingRejected') return null;
  const player = int(ev.player);
  if (player === null || typeof ev.card !== 'string' || !isCard(ev.card)) return null;
  const r = (ev.revealed ?? {}) as { card?: unknown; seat?: unknown; team?: unknown };
  return {
    player,
    card: ev.card,
    revealedCard: typeof r.card === 'string' && isCard(r.card) ? r.card : null,
    revealedSeat: int(r.seat),
    revealedTeam: int(r.team),
  };
}

/** reject = hylkäys (kortti nousee + ravistus + "Ei sallittu"); reveal = ottopakan kurko näkyvissä; hide = kääntyy takaisin piiloon. */
export type RedKingPhase = 'reject' | 'reveal' | 'hide';

export const RK_TIMING = { reject: 900, reveal: 1800, hide: 500 } as const;

export interface RedKingAnim extends RedKingRejection {
  n: number;
  phase: RedKingPhase;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Animaatiotila: start() käynnistää, vaiheet etenevät ajastimilla ja lopuksi tila tyhjenee. */
export function useRedKingAnim(): { anim: RedKingAnim | null; start: (r: RedKingRejection) => void } {
  const [anim, setAnim] = useState<RedKingAnim | null>(null);
  const counter = useRef(0);
  const n = anim?.n;
  const phase = anim?.phase;
  useEffect(() => {
    if (n === undefined || phase === undefined) return;
    const reduced = prefersReducedMotion();
    const id = setTimeout(() => {
      setAnim((cur) => {
        if (!cur || cur.n !== n) return cur;
        if (cur.phase === 'reject') return { ...cur, phase: 'reveal' };
        if (cur.phase === 'reveal' && !reduced) return { ...cur, phase: 'hide' };
        return null;
      });
    }, RK_TIMING[phase]);
    return () => clearTimeout(id);
  }, [n, phase]);
  const start = (r: RedKingRejection): void => setAnim({ ...r, n: ++counter.current, phase: 'reject' });
  return { anim, start };
}
