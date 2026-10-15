import { useEffect } from 'react';
import type { Msg } from '@korttipeli/engine';
import { tMsg } from '../i18n/index.ts';
import { useI18n } from '../i18n/react.ts';
import { RULE_POPUP_MS } from '../game/ruleHints.ts';

export interface RuleNotice {
  n: number;
  msg: Msg;
}

/** Laittoman siirron sääntö-popup: nousee pöydän keskelle, sulkeutuu itsestään; hylkäysanimaatio (kortin ravistus) on erikseen. */
export function RulePopup(props: { notice: RuleNotice; onClose: () => void; onDisable: () => void }) {
  const { notice, onClose, onDisable } = props;
  const { t } = useI18n();
  useEffect(() => {
    const id = window.setTimeout(onClose, RULE_POPUP_MS);
    return () => window.clearTimeout(id);
  }, [notice.n, onClose]);
  return (
    <div className="rule-popup" key={notice.n} role="alert" data-testid="rule-popup">
      <div className="rule-popup-title"><span aria-hidden="true">✖ </span>{t('rulepopup.title')}</div>
      <p className="rule-popup-text">{tMsg(notice.msg, '')}</p>
      <div className="rule-popup-actions">
        <button type="button" className="link" onClick={onDisable}>{t('rulepopup.disable')}</button>
        <button type="button" onClick={onClose}>{t('common.close')}</button>
      </div>
    </div>
  );
}
