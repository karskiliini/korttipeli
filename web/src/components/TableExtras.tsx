// Pöytänäkymän pienet lisäkomponentit (vastustajan käsiviuhka, kaadon teksti, äänivalinta) omassa tiedostossaan.

import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { deckLayers } from '../game/deck.ts';
import { opponentFan } from '../game/layout.ts';
import { useSoundEnabled } from '../game/sound.ts';
import { useI18n } from '../i18n/react.ts';
import { CardView } from './CardView.tsx';

/** Vastustajan kortit viuhkana selkäpuoli ylöspäin; leveys kertoo korttimäärän. Muutokset animoituvat (CSS-siirtymä). */
export function OpponentHand({ count, fourColor, title }: { count: number; fourColor: boolean; title: string }) {
  const fan = opponentFan(count);
  return (
    <div className="seat-hand" title={title} data-count={count} data-fan-width={fan.width.toFixed(2)} style={{ ['--fan-w' as string]: fan.width }}>
      {fan.lefts.map((left, i) => (
        <span key={i} className="fan-card" style={{ ['--fan-left' as string]: left, transform: `rotate(${fan.angles[i] ?? 0}deg)` }}>
          <CardView card={null} fourColor={fourColor} size="mini" />
        </span>
      ))}
      <b>{count}</b>
    </div>
  );
}

/** "Kaato!" -teksti pinon päällä kaadon pidätyksen ajan (animaatio poistuu reduced-motionilla, teksti jää). */
export function BurnBanner({ n }: { n: number }) {
  const { t } = useI18n();
  return (
    <div className="burn-banner" key={n} role="status" data-testid="burn-banner">
      {t('burn.banner')}
    </div>
  );
}

/** Kasinon/laiston pöydän tyhjennyksen näkyvä erikoismaininta. */
export function SweepBanner({ n }: { n: number }) {
  const { t } = useI18n();
  return <div className="sweep-banner" key={n} role="status">{t('take.mokki')}</div>;
}

export function SoundToggle() {
  const { t } = useI18n();
  const [on, setOn] = useSoundEnabled();
  return (
    <label className="toggle">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> {t('table.sounds')}
    </label>
  );
}

/** Pakan loppumisen animaation kesto (ms); CSS:n deck-vanish vastaa tätä. */
export const DECK_VANISH_MS = 450;

/**
 * Ottopakka korttipinona selkäpuoli ylöspäin: paksuus kerroksina (1, 2, 3, 4–5, 6–10, 11+), ei korttimäärää
 * numerona eikä ruudunlukijatekstissä. Kun pakka loppuu, pino häipyy animoidusti. `onActivate` tekee pakasta klikattavan
 * (kokeile pakasta).
 */
export function DeckStack({ count, fourColor, onActivate, activateLabel }: { count: number; fourColor: boolean; onActivate?: () => void; activateLabel?: string }) {
  const layers = deckLayers(count);
  const [last, setLast] = useState(layers);
  if (layers > 0 && layers !== last) setLast(layers);
  const leaving = layers === 0 && last > 0;
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setLast(0), DECK_VANISH_MS);
    return () => clearTimeout(id);
  }, [leaving]);
  const n = layers > 0 ? layers : last;
  const activate = onActivate && layers > 0 ? onActivate : undefined;
  if (n === 0) return <div className="pile-cards empty deck-stack" data-layers={0}><div className="pile-empty" /></div>;
  return (
    <div
      className={`pile-cards deck-stack${leaving ? ' leaving' : ''}${activate ? ' deck-try' : ''}`}
      data-layers={n}
      style={{ width: `calc(var(--card-pile) + ${n - 1} * var(--deck-dx))`, height: `calc(var(--card-pile) * 1.4 + ${n - 1} * var(--deck-dy))` }}
      {...(activate
        ? { role: 'button', tabIndex: 0, 'aria-label': activateLabel, title: activateLabel, onClick: activate, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } } }
        : {})}
    >
      {Array.from({ length: n - 1 }, (_, i) => (
        <span key={i} className="deck-edge" aria-hidden="true" style={{ left: `calc(${i} * var(--deck-dx))`, top: `calc(${n - 1 - i} * var(--deck-dy))` }} />
      ))}
      <span className="deck-top" style={{ left: `calc(${n - 1} * var(--deck-dx))`, top: 0 }}>
        <CardView card={null} fourColor={fourColor} size="pile" />
      </span>
    </div>
  );
}
