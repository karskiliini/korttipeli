import { useEffect } from 'react';
import { summarizeConfig } from '@korttipeli/engine';
import type { GameInfo, TableSummary } from '@korttipeli/protocol';
import { useI18n } from '../i18n/react.ts';
import { DICTIONARIES } from '../i18n/index.ts';
import { pileInspectEnabled } from '../game/pileFan.ts';

/** Pöydän sääntöopas: pelin säännöt (eng.guide.<peli>) ja tämän pöydän asetukset (skeema + pöydän arvot) nykyisellä kielellä. */
export function RulesGuide(props: { gameId: string; game: GameInfo | undefined; table: TableSummary | undefined; gameName: string; onClose: () => void }) {
  const { gameId, game, table, gameName, onClose } = props;
  const { t, locale } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const guide = DICTIONARIES[locale][`eng.guide.${gameId}`];
  const settings = game && table && Object.keys(game.configSchema.properties).length > 0
    ? summarizeConfig(game.configSchema, table.variantConfig, locale)
    : table?.configSummary ?? [];
  // Viuhka (lyöntipakan tutkiminen) on pöytäasetus, joka ei ole pelin säännöissä: korostetaan sekin.
  const inspect = table ? pileInspectEnabled(table, game, gameId) : null;
  const shown = inspect === null ? settings : [...settings, t(inspect ? 'rules.pileInspectOn' : 'rules.pileInspectOff')];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal rules-guide" role="dialog" aria-modal="true" aria-label={t('rules.title')} onClick={(e) => e.stopPropagation()}>
        <h3>{t('rules.title')}: {gameName}</h3>
        {guide ? (
          <ul className="rules-list">
            {guide.split('\n').map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        ) : (
          <p className="muted">{t('rules.noGuide')}</p>
        )}
        <h4>{t('rules.settings')}</h4>
        {shown.length > 0 ? (
          <ul className="rules-list settings" data-testid="rules-settings">
            {shown.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
        ) : (
          <p className="muted">{t('rules.noSettings')}</p>
        )}
        <div className="modal-actions"><button type="button" className="primary" onClick={onClose}>{t('common.close')}</button></div>
      </div>
    </div>
  );
}
