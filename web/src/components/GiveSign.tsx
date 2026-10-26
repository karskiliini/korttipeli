import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/react.ts';
import { giveGeometry, isCompactSign } from '../game/giveSign.ts';
import type { GiveSign as GiveSignState } from '../game/giveSign.ts';
import { prefersReducedMotion } from '../game/redking.ts';
import '../give.css';

/** Yksinkertainen vektorikäsi (avoin kämmen, sormet ylös) hihalla; piirretty 60 x 96 -ruutuun, sormet osoittavat ylös. */
export function HandFigure() {
  return (
    <svg className="give-hand-svg" viewBox="0 0 60 96" width="60" height="96" aria-hidden="true">
      <path className="give-sleeve" d="M14 96 L18 66 H44 L48 96 Z" />
      <rect className="give-skin" x="15" y="30" width="30" height="40" rx="12" />
      <rect className="give-skin" x="15" y="8" width="7" height="34" rx="3.5" />
      <rect className="give-skin" x="23" y="2" width="7" height="40" rx="3.5" />
      <rect className="give-skin" x="31" y="4" width="7" height="38" rx="3.5" />
      <rect className="give-skin" x="39" y="12" width="7" height="30" rx="3.5" />
      <rect className="give-skin" x="4" y="38" width="9" height="26" rx="4.5" transform="rotate(-28 8 62)" />
    </svg>
  );
}

function useSize(ref: React.RefObject<HTMLElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = (): void => {
      const r = el.getBoundingClientRect();
      setSize((cur) => (cur.w === r.width && cur.h === r.height ? cur : { w: r.width, h: r.height }));
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/**
 * Antamisen merkki pöydän päällä: kaareva, piirtyvä nuoli antajan alueelta vastaanottajan suuntaan ja (leveällä näytöllä)
 * vastaanottajan puolelta antajaa kohti ojentuva, kevyesti heiluva käsi. Vähennetyssä liikkeessä kaikki on paikallaan.
 * Alle 400 px leveällä näytöllä näytetään vain nuoli (korostus on kädessä ja ohjetekstissä).
 */
export function GiveOverlay({ sign, giverPos, receiverPos }: { sign: GiveSignState; giverPos: { left: number; top: number }; receiverPos: { left: number; top: number } }) {
  const ref = useRef<HTMLDivElement>(null);
  const { w: mw, h: mh } = useSize(ref);
  const w = mw || 800;
  const h = mh || 500;
  const [vw, setVw] = useState(() => (typeof window === 'undefined' ? 1280 : window.innerWidth));
  useEffect(() => {
    const on = (): void => setVw(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const compact = isCompactSign(vw);
  const reduced = prefersReducedMotion();
  const geo = giveGeometry(giverPos, receiverPos, w, h);
  return (
    <div ref={ref} className={`give-overlay${reduced ? ' reduced' : ''}${compact ? ' compact' : ''}`} data-testid="give-sign" data-role={sign.role} data-giver={sign.giver} data-receiver={sign.receiver} data-reduced={reduced ? '' : undefined} data-compact={compact ? '' : undefined} aria-hidden="true">
      <svg className="give-arrow" viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" data-testid="give-arrow">
        <path className="give-arrow-line" d={geo.path} pathLength={1} />
        <polygon className="give-arrow-head" points={geo.head.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} />
      </svg>
      {!compact && (
        <div className="give-hand" data-testid="give-hand" style={{ left: geo.hand.x, top: geo.hand.y, ['--give-angle' as string]: `${geo.handAngle.toFixed(1)}deg` }}>
          <div className="give-hand-wave"><HandFigure /></div>
        </div>
      )}
    </div>
  );
}

/** Ohjeteksti antajalle (korostus) tai selite muille: kuka miettii ja kenelle. */
export function GiveHint({ sign, nameOf }: { sign: GiveSignState; nameOf: (seat: number) => string }) {
  const { t } = useI18n();
  const params = { from: nameOf(sign.giver), to: nameOf(sign.receiver) };
  const text = sign.role === 'giver' ? t('give.hintGiver', params) : sign.role === 'receiver' ? t('give.hintReceiver', params) : t('give.hintOther', params);
  return <div className={`give-hint ${sign.role}`} data-testid="give-hint" data-role={sign.role} role="status">{text}</div>;
}
