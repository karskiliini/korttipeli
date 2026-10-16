import type { LabeledMove } from '@korttipeli/engine';
import type { TakeOptions as TakeChoices } from '../game/moves.ts';
import { cardsOf, captureGroupsOf, captureMakesMokki, takeOf } from '../game/moves.ts';
import { rankOf, rankText, symbolLabel } from '../game/cards.ts';
import { useI18n } from '../i18n/react.ts';

function groupLabel(move: LabeledMove, finnish: boolean): string {
  const groups = captureGroupsOf(move).map((group) => [...group].sort((a, b) => rankOf(b) - rankOf(a)));
  groups.sort((a, b) => a.length - b.length || Math.max(...a.map(rankOf)) - Math.max(...b.map(rankOf)));
  return groups.map((group) => group.map((card) => rankText(card, finnish)).join('+')).join(' · ');
}

/**
 * Kasino/laistokasino: valitun käsikortin ottokombinaatiot pöydän päällä omina nappeinaan.
 * Hover/fokus korostaa otettavat pöytäkortit ja himmentää pöytään jäävät (onPreview); klikkaus lähettää siirron.
 */
export function TakeOptions({ choices, finnish, onPreview, onPlay, onEnter, onLeave }: { choices: TakeChoices; finnish: boolean; fourColor: boolean; onPreview: (cards: string[] | null) => void; onPlay: (m: LabeledMove) => void; onEnter?: () => void; onLeave?: () => void }) {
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
        const groups = groupLabel(m, finnish);
        const mokki = captureMakesMokki(m);
        const accessibleCards = take.map(symbolLabel).join(' + ');
        return (
          <button key={i} type="button" className="take-option primary" aria-label={`${t('take.option', { cards: accessibleCards })}${mokki ? ` · ${t('take.mokki')}` : ''}`} onClick={() => onPlay(m)} {...handler(take)}>
            <span className="take-label" aria-hidden="true">{groups}</span>
            {mokki && <span className="take-mokki">{t('take.mokki')}</span>}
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
