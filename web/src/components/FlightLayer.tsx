import { useEffect, useRef } from 'react';
import type { ActiveFlight } from '../game/useFlights.ts';
import { CardImage } from './CardView.tsx';

const W = 46;
const H = W * 1.4;

function Flying({ f, finnish, fourColor, onDone }: { f: ActiveFlight; finnish: boolean; fourColor: boolean; onDone: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  useEffect(() => {
    const el = ref.current;
    const finish = (): void => doneRef.current(f.id);
    const at = (r: { cx: number; cy: number }, s: number): string => `translate(${r.cx - W / 2}px, ${r.cy - H / 2}px) scale(${s})`;
    let anim: Animation | undefined;
    if (el && typeof el.animate === 'function') {
      anim = el.animate(
        [
          { transform: at(f.from, 1), opacity: 0.95 },
          { transform: at(f.to, 0.85), opacity: 1, offset: 0.9 },
          { transform: at(f.to, 0.85), opacity: 0 },
        ],
        { duration: f.duration, delay: f.delay, easing: 'cubic-bezier(0.25, 0.8, 0.3, 1)', fill: 'both' },
      );
      anim.onfinish = finish;
    }
    const timer = setTimeout(finish, f.delay + f.duration + 120);
    return () => {
      clearTimeout(timer);
      anim?.cancel();
    };
  }, [f]);
  return (
    <div ref={ref} className="flying-card" data-testid="flight" data-card={f.card ?? 'back'} style={{ width: W, height: H, transform: `translate(${f.from.cx - W / 2}px, ${f.from.cy - H / 2}px)` }}>
      <CardImage card={f.card} finnish={finnish} fourColor={fourColor} />
    </div>
  );
}

/** Kiinteä, klikkaukset läpäisevä kerros, jossa pelitapahtumien kortit lentävät lähteestä kohteeseen. */
export function FlightLayer({ flights, done, finnish, fourColor }: { flights: ActiveFlight[]; done: (id: number) => void; finnish: boolean; fourColor: boolean }) {
  if (flights.length === 0) return null;
  return (
    <div className="flight-layer" aria-hidden="true">
      {flights.map((f) => (
        <Flying key={f.id} f={f} finnish={finnish} fourColor={fourColor} onDone={done} />
      ))}
    </div>
  );
}
