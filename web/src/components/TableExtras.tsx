// Pöytänäkymän pienet lisäkomponentit (vastustajan käsiviuhka, kaadon teksti, äänivalinta) omassa tiedostossaan.

import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { PileView } from '@korttipeli/engine';
import { deckLayers } from '../game/deck.ts';
import { opponentFan } from '../game/layout.ts';
import { useSoundEnabled } from '../game/sound.ts';
import { tMsg } from '../i18n/index.ts';
import { useI18n } from '../i18n/react.ts';
import { CardView } from './CardView.tsx';
import { symbolLabel } from '../game/cards.ts';
import type { RedKingAnim } from '../game/redking.ts';

/** Kasinon/laiston pelaajakohtainen kääntöpakka. */
export function isCapturedPile(id: string): boolean {
  return /^taken-\d+$/.test(id);
}

/** Pino tihenee 12 selkäkorttiin: määrän voi arvioida, mutta sitä ei näytetä tarkkana numerona. */
export function capturedLayers(count: number): number {
  return Math.min(12, Math.max(0, count));
}

function scatter(seed: string, index: number): { x: number; y: number; degrees: number } {
  let h = 2166136261;
  for (const c of `${seed}:${index}`) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const unit = (shift: number, max: number): number => ((h >>> shift) % (max * 2 + 1)) - max;
  return { x: unit(0, 5), y: unit(8, 5), degrees: unit(16, 8) };
}

/**
 * Pelaajan vieressä oleva hieman hajanainen kääntöpakka. Myös tyhjä pino säilyttää lentoankkurin,
 * jotta ensimmäinen otto lentää oikean pelaajan luo.
 */
export function CapturedPileStack({ pile, fourColor, side, finnish = false, rk, markers, settling }: { pile: PileView; fourColor: boolean; side: 'left' | 'right' | 'above'; finnish?: boolean; rk?: RedKingAnim; markers?: (string | null)[]; settling?: boolean }) {
  const { t } = useI18n();
  const layers = capturedLayers(pile.count);
  return (
    <div className={`captured-pile ${side}`} data-pile={pile.id} aria-label={tMsg(pile.labelMsg, pile.label)}>
      <div className="pile-cards captured-cards" data-layers={layers}>
        {Array.from({ length: layers }, (_, i) => {
          const at = scatter(pile.id, i);
          return (
            <span key={i} className="captured-card" style={{ left: `calc(50% - var(--card-mini) / 2 + ${at.x}px)`, top: `${at.y}px`, transform: `rotate(${at.degrees}deg)` }}>
              <CardView card={null} fourColor={fourColor} size="mini" />
            </span>
          );
        })}
        {rk?.revealedCard && rk.phase !== 'reject' && (
          <div className={`rk-flip rk-${rk.phase}`} key={`flip-${rk.n}`} data-testid="rk-revealed" aria-label={t('rk.revealedAria', { card: symbolLabel(rk.revealedCard) })}>
            <CardView card={rk.revealedCard} finnish={finnish} fourColor={fourColor} size="pile" />
          </div>
        )}
        {markers && <MokkiMarks markers={markers} settling={!!settling} finnish={finnish} fourColor={fourColor} />}
      </div>
    </div>
  );
}

/** Mökin purkautuvan merkin kääntymisen kesto (ms). */
export const MOKKI_FLIP_MS = 600;

/**
 * Mökkimerkit: yksi kuvapuoli ylös käännetty kortti per voimassa oleva mökki (poikittain pinon vieressä). Uusi mökki kääntyy
 * esiin ja purkautuva kääntyy takaisin nurin (animoitu). Muutos odottaa (`settling`), kunnes ottolennot ovat perillä.
 */
export function MokkiMarks({ markers, settling, finnish, fourColor }: { markers: (string | null)[]; settling: boolean; finnish: boolean; fourColor: boolean }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(markers);
  const [leaving, setLeaving] = useState<(string | null)[]>([]);
  const [initial] = useState(markers.length);
  if (!settling && (shown.length !== markers.length || shown.some((c, i) => c !== markers[i]))) {
    if (markers.length < shown.length) setLeaving(shown.slice(markers.length));
    setShown(markers);
  }
  useEffect(() => {
    if (leaving.length === 0) return;
    const id = setTimeout(() => setLeaving([]), MOKKI_FLIP_MS + 50);
    return () => clearTimeout(id);
  }, [leaving]);
  const all = [...shown.map((card, i) => ({ card, i, leave: false })), ...leaving.map((card, k) => ({ card, i: shown.length + k, leave: true }))];
  if (all.length === 0) return null;
  return (
    <>
      {all.map(({ card, i, leave }) => (
        <span
          key={leave ? `leave-${i}` : `mark-${i}`}
          className={`mokki-mark${leave ? ' leaving' : i >= initial ? ' made' : ''}`}
          data-testid="mokki-mark"
          data-card={card ?? ''}
          aria-label={t('mokki.mark')}
          style={{ ['--mi' as string]: i }}
        >
          <span className="mokki-flip">
            <span className="mokki-face mokki-front"><CardView card={card} finnish={finnish} fourColor={fourColor} size="mini" /></span>
            <span className="mokki-face mokki-back"><CardView card={null} fourColor={fourColor} size="mini" /></span>
          </span>
        </span>
      ))}
    </>
  );
}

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

/** Pakkosiirron edistymispalkki (tyhjenee ajassa `ms`); pelaaja voi toimia itse ennen kuin palkki on tyhjä. */
export function AutoMoveBar({ ms, n }: { ms: number; n: number }) {
  const { t } = useI18n();
  return (
    <div className="auto-move" key={n} role="progressbar" aria-label={t('autoMove.aria')} aria-valuetext={t('autoMove.secs', { s: Math.max(1, Math.ceil(ms / 1000)) })} data-testid="auto-move">
      <span style={{ animationDuration: `${ms}ms` }} />
    </div>
  );
}
