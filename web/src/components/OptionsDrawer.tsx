import { useEffect } from 'react';
import { useI18n } from '../i18n/react.ts';
import { LanguageSwitch } from './LanguageSwitch.tsx';
import { PushToggle } from './PushToggle.tsx';
import { SoundToggle } from './TableExtras.tsx';

export interface OptionsDrawerProps {
  finnish: boolean;
  setFinnish: (v: boolean) => void;
  fourColor: boolean;
  setFourColor: (v: boolean) => void;
  /** Sääntö-popupit päällä (pelaajakohtainen, tallentuu paikallisesti). */
  rulePopups: boolean;
  setRulePopups: (v: boolean) => void;
  /** Pelaamattomien korttien tummennus omassa kädessä (oletus päällä, tallentuu paikallisesti). */
  dimUnplayable: boolean;
  setDimUnplayable: (v: boolean) => void;
  onOpenRules: () => void;
  onClose: () => void;
}

/** Options-sivulaatikko: pelaajan asetukset ja sääntöoppaan avaus. Sulkeutuu Esc:llä tai taustaa napsauttamalla. */
export function OptionsDrawer(p: OptionsDrawerProps) {
  const { t } = useI18n();
  const { onClose } = p;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="drawer-backdrop" onClick={p.onClose} data-testid="options-backdrop">
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={t('options.title')} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h3>{t('options.title')}</h3>
          <button type="button" onClick={p.onClose} aria-label={t('common.close')}>✕</button>
        </div>
        <button type="button" className="primary" onClick={p.onOpenRules}>{t('options.openRules')}</button>
        <label className="toggle">
          <input type="checkbox" checked={p.rulePopups} onChange={(e) => p.setRulePopups(e.target.checked)} /> {t('options.rulePopups')}
        </label>
        <small className="muted">{t('options.rulePopupsHint')}</small>
        <label className="toggle">
          <input type="checkbox" checked={p.dimUnplayable} onChange={(e) => p.setDimUnplayable(e.target.checked)} /> {t('options.dimUnplayable')}
        </label>
        <small className="muted">{t('options.dimUnplayableHint')}</small>
        <label className="toggle">
          <input type="checkbox" checked={p.finnish} onChange={(e) => p.setFinnish(e.target.checked)} /> {t('table.finnishIndex')}
        </label>
        <label className="toggle">
          <input type="checkbox" checked={p.fourColor} onChange={(e) => p.setFourColor(e.target.checked)} /> {t('table.fourColor')}
        </label>
        <SoundToggle />
        <PushToggle />
        <LanguageSwitch />
      </aside>
    </div>
  );
}
