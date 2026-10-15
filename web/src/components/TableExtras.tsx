// Pöytänäkymän pienet lisäkomponentit (vastustajan käsiviuhka, kaadon teksti, äänivalinta) omassa tiedostossaan.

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

export function SoundToggle() {
  const { t } = useI18n();
  const [on, setOn] = useSoundEnabled();
  return (
    <label className="toggle">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> {t('table.sounds')}
    </label>
  );
}
