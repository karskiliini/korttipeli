import { useState } from 'react';
import { cardVariant, faceLetter, isJoker, isRed, jokerName, jokerSymbol, pipPositions, rankOf, rankText, suitName, SUIT_SYMBOL, suitOf } from '../game/cards.ts';
import { useI18n } from '../i18n/react.ts';

export interface CardViewProps {
  /** Kortti "7H"; null = selkäpuoli. */
  card: string | null;
  finnish?: boolean;
  /** Nelivärinen pakka (kuvakortit ja selkäpuoli). */
  fourColor?: boolean;
  width?: number;
  /** Responsiivinen koko CSS-muuttujista (ks. styles.css): käsi, pino tai pieni selkäkortti. Ohittaa `width`n. */
  size?: 'hand' | 'pile' | 'mini';
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}

/** Kortti piirretty SVG:nä (viewBox 100x140). Valmiit kortti-SVG:t voi myöhemmin korvata tämän. */
export function CardFace({ card, finnish = false }: { card: string; finnish?: boolean }) {
  return isJoker(card) ? <JokerFace card={card} /> : <SuitFace card={card} finnish={finnish} />;
}

function JokerFace({ card }: { card: string }) {
  return (
    <svg viewBox="0 0 100 140" role="img" aria-label={jokerName(card)}>
      <rect x="1" y="1" width="98" height="138" rx="9" fill="#fff" stroke="#8a8a8a" />
      <g fill={card === 'XR' ? '#c62828' : '#1b1b1b'} fontFamily="Georgia, 'Times New Roman', serif" textAnchor="middle" fontWeight="700">
        <text x="14" y="26" fontSize="22">{jokerSymbol(card)}</text>
        <text x="50" y="92" fontSize="60">{jokerSymbol(card)}</text>
        <text x="50" y="118" fontSize="18">JOKER</text>
      </g>
    </svg>
  );
}

function SuitFace({ card, finnish }: { card: string; finnish: boolean }) {
  const { t } = useI18n();
  const suit = suitOf(card);
  const rank = rankOf(card);
  const color = isRed(suit) ? '#c62828' : '#1b1b1b';
  const symbol = SUIT_SYMBOL[suit];
  const text = rankText(card, finnish);
  const letter = faceLetter(card);
  return (
    <svg viewBox="0 0 100 140" role="img" aria-label={t('card.label', { suit: suitName(suit), rank: text })}>
      <rect x="1" y="1" width="98" height="138" rx="9" fill="#fff" stroke="#8a8a8a" />
      <g fill={color} fontFamily="Georgia, 'Times New Roman', serif" textAnchor="middle">
        <text x="14" y="26" fontSize={text.length > 1 ? 20 : 24} fontWeight="700">{text}</text>
        <text x="14" y="46" fontSize="20">{symbol}</text>
        <g transform="rotate(180 50 70)">
          <text x="14" y="26" fontSize={text.length > 1 ? 20 : 24} fontWeight="700">{text}</text>
          <text x="14" y="46" fontSize="20">{symbol}</text>
        </g>
        {letter ? (
          <>
            <rect x="26" y="34" width="48" height="72" rx="5" fill="none" stroke={color} strokeWidth="2" />
            <text x="50" y="82" fontSize="40" fontWeight="700">{letter}</text>
            <text x="50" y="104" fontSize="20">{symbol}</text>
          </>
        ) : (
          pipPositions(rank).map(([x, y], i) => {
            const fs = rank === 1 ? 52 : 24;
            const cx = 26 + (x / 100) * 48;
            const cy = 30 + (y / 100) * 80;
            return (
              <text key={i} x={cx} y={cy + fs * 0.35} fontSize={fs} transform={y > 50 && rank !== 1 ? `rotate(180 ${cx} ${cy})` : undefined}>
                {symbol}
              </text>
            );
          })
        )}
      </g>
    </svg>
  );
}

export function CardBack() {
  const { t } = useI18n();
  return (
    <svg viewBox="0 0 100 140" role="img" aria-label={t('card.back')}>
      <rect x="1" y="1" width="98" height="138" rx="9" fill="#fff" stroke="#8a8a8a" />
      <rect x="7" y="7" width="86" height="126" rx="6" fill="#1e3f8a" />
      <rect x="13" y="13" width="74" height="114" rx="4" fill="none" stroke="#9db4ec" strokeWidth="1.5" />
      <path d="M50 30 L78 70 L50 110 L22 70 Z" fill="none" stroke="#9db4ec" strokeWidth="1.5" />
    </svg>
  );
}

/** Valmis kortti-SVG (/cards/<variantti>/<kortti>.svg, ks. assets/); jos kuvaa ei löydy, piirretään kortti itse. */
export function CardImage({ card, finnish = false, fourColor = false }: { card: string | null; finnish?: boolean; fourColor?: boolean }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  if (failed) return card ? <CardFace card={card} finnish={finnish} /> : <CardBack />;
  const src = `/cards/${cardVariant(finnish, fourColor)}/${card ?? 'back'}.svg`;
  return <img src={src} alt={card ? (isJoker(card) ? jokerName(card) : `${card}`) : t('card.back')} draggable={false} onError={() => setFailed(true)} style={{ width: '100%', height: '100%', display: 'block' }} />;
}

export function CardView({ card, finnish, fourColor, width = 54, size, selected, dimmed, onClick, onDoubleClick }: CardViewProps) {
  const cls = ['card', size ? `card-${size}` : '', selected ? 'selected' : '', dimmed ? 'dimmed' : '', onClick ? 'clickable' : ''].filter(Boolean).join(' ');
  const inner = <CardImage card={card} finnish={finnish} fourColor={fourColor} />;
  const style = size ? undefined : { width, height: width * 1.4 };
  if (!onClick) return <div className={cls} style={style}>{inner}</div>;
  return (
    <button type="button" className={cls} style={style} onClick={onClick} onDoubleClick={onDoubleClick} aria-pressed={selected} data-card={card ?? ''}>
      {inner}
    </button>
  );
}
