import { useEffect, useRef } from 'react';
import type { ActiveFlight } from '../game/useFlights.ts';
import { flightSize } from '../game/flightDom.ts';
import { CardImage } from './CardView.tsx';


function Flying({ f, finnish, fourColor, onDone, onLand }: { f: ActiveFlight; finnish: boolean; fourColor: boolean; onDone: (id: number) => void; onLand: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  const landRef = useRef(onLand);
  const cueRef = useRef<HTMLSpanElement>(null);
  const size = flightSize(f.from, f.to, f.cardRef);
  const W = size.w;
  const H = size.h;
  useEffect(() => {
    doneRef.current = onDone;
    landRef.current = onLand;
  });
  useEffect(() => {
    const el = ref.current;
    // Saumaton luovutus (animaatiojono.md 3.4): lennon loppuessa kohde tulee näkyviin (`land`) ja kopio pysyy päällä kahden
    // kuvan ajan, minkä jälkeen se poistetaan. Kohde ja kopio ovat samassa paikassa/koossa, joten aukkoa tai välähdystä ei synny.
    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      landRef.current(f.id);
      if (f.hideAt && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(() => doneRef.current(f.id)));
      else doneRef.current(f.id);
    };
    // Kohde jää paikalleen (kortti kädessä/pinossa): kopio pysyy täysin näkyvänä loppuun asti; muuten se häipyy perillä.
    const endOpacity = f.hideAt ? 1 : 0;
    const at = (r: { cx: number; cy: number; rot?: number }, s: number): string => `translate(${r.cx - W / 2}px, ${r.cy - H / 2}px) scale(${s})${r.rot ? ` rotate(${r.rot}deg)` : ''}`;
    const s0 = f.fromScale ?? size.fromScale;
    const s1 = f.toScale ?? size.toScale;
    // Pysähdys (linger) kuuluu samaan animaatioon: kortti pysyy kohteessa näkyvissä, kunnes seuraava vaihe alkaa.
    const total = f.duration + f.linger;
    const arrive = f.duration / total;
    let anim: Animation | undefined;
    let flipAnim: Animation | undefined;
    if (el && typeof el.animate === 'function') {
      const frames: Keyframe[] = f.latent ? [{ transform: at(f.from, s0), opacity: 0, offset: 0 }, { transform: at(f.from, s0), opacity: 0.95, offset: 0.001 }] : [{ transform: at(f.from, s0), opacity: 0.95, offset: 0 }];
      if (f.via && f.still) {
        // Reduce Motion: ei lentoa; kortti on suurena lyöjän paikalla koko pysähdyksen ajan.
        frames.length = 0;
        const v = at(f.via.rect, f.via.scale);
        frames.push({ transform: v, opacity: 0.95, offset: 0 }, { transform: v, opacity: 1, offset: 1 });
      } else if (f.via) {
        // Sama kortti: lähde -> väliasema (kasvaa, kääntyy näkyviin) -> pysähdys -> kohde (pienenee).
        const tIn = f.via.inMs / total;
        const tHold = (f.via.inMs + f.via.holdMs) / total;
        const v = at(f.via.rect, f.via.scale);
        frames.push({ transform: v, opacity: 1, offset: Math.min(tIn, 0.9) }, { transform: v, opacity: 1, offset: Math.min(tHold, 0.95) });
      }
      if (f.via && !f.still) {
        frames.push({ transform: at(f.to, s1), opacity: 1, offset: 0.97 }, { transform: at(f.to, s1), opacity: f.linger > 0 ? 1 : endOpacity, offset: 1 });
      } else if (!f.via) {
        frames.push({ transform: at(f.to, s1), opacity: 1, offset: arrive * 0.9 });
        if (f.linger > 0) frames.push({ transform: at(f.to, s1), opacity: 1, offset: 1 });
        else frames.push({ transform: at(f.to, s1), opacity: endOpacity, offset: 1 });
      }
      anim = el.animate(frames, { duration: total, delay: f.delay, easing: 'cubic-bezier(0.25, 0.8, 0.3, 1)', fill: 'both' });
      anim.onfinish = finish;
      // Käännös: selkäpuoli -> kuvapuoli (tai kuvapuoli -> selkäpuoli) lennon alkupuoliskolla.
      const flipEl = flipRef.current;
      if (flipEl && typeof flipEl.animate === 'function') {
        const flipEnd = f.via ? f.via.inMs : f.duration * 0.6;
        const [a, b] = f.flipToBack ? ['rotateY(0deg)', 'rotateY(180deg)'] : ['rotateY(180deg)', 'rotateY(0deg)'];
        flipAnim = flipEl.animate(
          [{ transform: a }, { transform: b, offset: Math.min(1, flipEnd / total) }, { transform: b }],
          { duration: total, delay: f.delay, easing: 'ease-in-out', fill: 'both' },
        );
      }
      if (f.cue && cueRef.current && typeof cueRef.current.animate === 'function') {
        cueRef.current.animate(
          [{ opacity: 0 }, { opacity: 0, offset: 0.62 * arrive }, { opacity: 1, offset: arrive }, { opacity: 1 }],
          { duration: total, delay: f.delay, easing: 'ease-out', fill: 'both' },
        );
      }
    }
    const timer = setTimeout(finish, f.delay + total + 120);
    return () => {
      clearTimeout(timer);
      anim?.cancel();
      flipAnim?.cancel();
    };
    // Lento rakennetaan kerran; vain uudelleentähtäys (kohteen sijainti) käynnistää animaation uudelleen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.id, f.to.cx, f.to.cy, f.to.rot]);
  const cls = `flying-card${f.flip || f.flipToBack ? ' flip' : ''}${f.emphasis ? ' capture-emphasis' : ''}${f.via ? ' showcase' : ''}`;
  const style = { width: W, height: H, transform: `translate(${f.from.cx - W / 2}px, ${f.from.cy - H / 2}px) scale(${f.fromScale ?? size.fromScale})${f.from.rot ? ` rotate(${f.from.rot}deg)` : ''}`, ...(f.latent ? { opacity: 0 } : {}), ...(f.z !== undefined ? { zIndex: f.z } : {}) };
  if (f.flip || f.flipToBack) {
    return (
      <div ref={ref} className={cls} data-testid="flight" data-step={f.step} data-delay={f.delay} data-card={f.card ?? 'back'} data-phase={f.capturePhase} data-landed={f.landed ? '1' : undefined} data-duration={f.duration} data-flip={f.flipToBack ? 'back' : 'front'} style={style}>
        <div ref={flipRef} className="flip-inner" style={{ transform: f.flipToBack ? 'rotateY(0deg)' : 'rotateY(180deg)' }}>
          <div className="flip-face flip-front"><CardImage card={f.card} finnish={finnish} fourColor={fourColor} /></div>
          <div className="flip-face flip-back"><CardImage card={null} finnish={finnish} fourColor={fourColor} /></div>
        </div>
      </div>
    );
  }
  return (
    <div ref={ref} className={cls} data-testid="flight" data-step={f.step} data-delay={f.delay} data-card={f.card ?? 'back'} data-phase={f.capturePhase} data-landed={f.landed ? '1' : undefined} data-duration={f.duration} style={style}>
      <CardImage card={f.card} finnish={finnish} fourColor={fourColor} />
      {f.cue && <span ref={cueRef} className="capture-sum">{f.cue}</span>}
    </div>
  );
}

/** Kiinteä, klikkaukset läpäisevä kerros, jossa pelitapahtumien kortit lentävät lähteestä kohteeseen. */
export function FlightLayer({ flights, done, land, finnish, fourColor }: { flights: ActiveFlight[]; done: (id: number) => void; land: (id: number) => void; finnish: boolean; fourColor: boolean }) {
  if (flights.length === 0) return null;
  return (
    <div className="flight-layer" aria-hidden="true">
      {flights.map((f) => (
        <Flying key={f.id} f={f} finnish={finnish} fourColor={fourColor} onDone={done} onLand={land} />
      ))}
    </div>
  );
}
