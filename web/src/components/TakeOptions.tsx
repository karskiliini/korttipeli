import type { LabeledMove } from '@korttipeli/engine';
import type { TakeOptions as TakeChoices } from '../game/moves.ts';
import { cardsOf, takeOf } from '../game/moves.ts';
import { symbolLabel } from '../game/cards.ts';
import { useI18n } from '../i18n/react.ts';
import { CardImage } from './CardView.tsx';

/**
 * Kasino/laistokasino: valitun käsikortin ottokombinaatiot pöydän päällä omina nappeinaan.
 * Hover/fokus korostaa otettavat pöytäkortit ja himmentää pöytään jäävät (onPreview); klikkaus lähettää siirron.
 */
export function TakeOptions({ choices, finnish, fourColor, onPreview, onPlay, onEnter, onLeave }: { choices: TakeChoices; finnish: boolean; fourColor: boolean; onPreview: (cards: string[] | null) => void; onPlay: (m: LabeledMove) => void; onEnter?: () => void; onLeave?: () => void }) {
  const { t } = useI18n();
  const handler = (take: string[]) => ({
    onMouseEnter: () => onPreview(take),
    onMouseLeave: () => onPreview(null),
    onFocus: () => onPreview(take),
    onBlur: () => onPreview(null),
  });
  return (
    <div className="take-options" role="group" aria-label={t('take.aria')} onMouseEnter={onEnter} onMouseLeave={onLeave}>
      {choices.captures.map((m, i) => {
        const take = takeOf(m);
        return (
          <button key={i} type="button" className="take-option primary" aria-label={t('take.option', { cards: take.map(symbolLabel).join(' + ') })} onClick={() => onPlay(m)} {...handler(take)}>
            <span className="take-label" aria-hidden="true">{t('take.option', { cards: '' }).trim()}</span>
            {take.map((c) => (
              <span key={c} className="take-mini" aria-hidden="true"><CardImage card={c} finnish={finnish} fourColor={fourColor} /></span>
            ))}
          </button>
        );
      })}
      {choices.trail && (
        <button type="button" className="take-option trail" aria-label={t('take.trail', { card: cardsOf(choices.trail).map(symbolLabel).join(' ') })} onClick={() => onPlay(choices.trail as LabeledMove)} {...handler([])}>
          {t('take.trail', { card: cardsOf(choices.trail).map(symbolLabel).join(' ') })}
        </button>
      )}
    </div>
  );
}
