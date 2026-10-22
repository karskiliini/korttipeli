// Kaatonippu (kaatoanimaatiot.md 2, C-E): pinon kortit kootaan keskelle suoriksi, nippu käännetään selkä ylöspäin ja liu'utetaan
// pöydän ulkopuolelle häipyen. Piirretään lentokerroksessa vaiheen kokoamishetkestä (`gatherAt`) liu'un loppuun (`endAt`).
// Reduce Motion: ei kokoamista eikä kääntöä, nippu häipyy paikallaan.

import { useEffect, useRef } from 'react';
import { ANIM } from '@korttipeli/protocol';
import type { BurnState } from '../game/useFlights.ts';
import { DEFAULT_CARD_W } from '../game/flightDom.ts';
import { slideVector } from '../game/tableLayout.ts';
import { CardImage } from './CardView.tsx';
import '../burn.css';

export function BurnStack({ burn, finnish, fourColor }: { burn: BurnState; finnish: boolean; fourColor: boolean }) {
  const stackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const flipRefs = useRef<(HTMLDivElement | null)[]>([]);
  const { plan, stack, reduced } = burn;
  const cards = (stack?.cards ?? []).slice(-12);
  const W = cards[0]?.rect.w && cards[0].rect.w > 0 ? cards[0].rect.w : DEFAULT_CARD_W;
  const H = W * 1.4;
  const center = stack?.center ?? cards[cards.length - 1]?.rect ?? null;
  const target = stack?.target ?? null;
  const faceDown = plan.sprite.faceDownAtStart;
  useEffect(() => {
    if (!center) return;
    const stackEl = stackRef.current;
    if (!stackEl || typeof stackEl.animate !== 'function') return;
    const anims: Animation[] = [];
    const n = cards.length;
    const gather = plan.gatherMs;
    const flip = plan.flipMs;
    const slide = plan.slideMs;
    cards.forEach((c, i) => {
      const el = cardRefs.current[i];
      if (el && gather > 0) {
        // Kerätään päältä alaspäin (ylin ensin), `gatherGapMs` porrastuksella.
        const delay = (n - 1 - i) * ANIM.burn.gatherGapMs;
        const dx = c.rect.cx - center.cx;
        const dy = c.rect.cy - center.cy;
        anims.push(el.animate(
          [{ transform: `translate(${dx}px, ${dy}px) rotate(${c.rect.rot ?? 0}deg)` }, { transform: 'translate(0px, 0px) rotate(0deg)' }],
          { duration: gather, delay, easing: 'ease-out', fill: 'both' },
        ));
      }
      const fl = flipRefs.current[i];
      if (fl && flip > 0 && !faceDown) {
        anims.push(fl.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: flip, delay: gather, easing: 'ease-in-out', fill: 'both' }));
      }
    });
    // Suunta lasketaan aina pinon keskipisteestä kaatopakan ankkuriin (tableLayout.ts); Reduce Motion: häivytys paikallaan.
    const { dx, dy } = reduced ? { dx: 0, dy: 0 } : slideVector(center, target);
    anims.push(stackEl.animate(
      [
        { transform: 'translate(0px, 0px)', opacity: 1, offset: 0 },
        { transform: `translate(${dx * 0.4}px, ${dy * 0.4}px)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 0, offset: 1 },
      ],
      { duration: Math.max(1, slide), delay: gather + flip, easing: 'ease-in', fill: 'both' },
    ));
    return () => { for (const a of anims) a.cancel(); };
    // Animaatio rakennetaan kerran kokoamisen alussa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burn.n, !!stack]);
  if (burn.phase !== 'gather' || !stack || !center || cards.length === 0) return null;
  return (
    <div className="burn-stack-layer" aria-hidden="true" data-testid="burn-stack" data-reduced={reduced ? '' : undefined}>
      <div ref={stackRef} className="burn-stack" style={{ left: center.cx - W / 2, top: center.cy - H / 2, width: W, height: H }}>
        {cards.map((c, i) => (
          <div key={c.uid || i} ref={(el) => { cardRefs.current[i] = el; }} className={`burn-card${faceDown ? ' faceDown' : ''}`} data-uid={c.uid} style={{ width: W, height: H, ...(plan.gatherMs > 0 ? { transform: `translate(${c.rect.cx - center.cx}px, ${c.rect.cy - center.cy}px) rotate(${c.rect.rot ?? 0}deg)` } : {}) }}>
            <div ref={(el) => { flipRefs.current[i] = el; }} className="flip-inner">
              <div className="flip-face flip-front"><CardImage card={faceDown ? null : c.card} finnish={finnish} fourColor={fourColor} /></div>
              <div className="flip-face flip-back"><CardImage card={null} finnish={finnish} fourColor={fourColor} /></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
