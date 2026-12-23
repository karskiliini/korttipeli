import { useEffect, useState } from 'react';
import type { Msg } from '@korttipeli/engine';
import { tMsg } from '../i18n/index.ts';
import { useI18n } from '../i18n/react.ts';
import { RULE_POPUP_EXIT_MS, RULE_POPUP_MS } from '../game/ruleHints.ts';

export interface RuleNotice {
  n: number;
  msg: Msg;
  /** Vastaus nimenomaiseen siirtoyritykseen: näytetään, vaikka popupit olisivat pois päältä. */
  forced?: true;
}

/**
 * Laittoman siirron sääntö-toast: näytetään pöydän ulkopuolella (yläpalkin kohdalla, ei peitä pöytää eikä kättä),
 * häipyy animoidusti RULE_POPUP_MS jälkeen; napautus sulkee heti. Hylkäysanimaatio (kortin ravistus) on erikseen.
 * Kutsujan tulee antaa `key={notice.n}`, jolloin uusi viesti käynnistää ajastuksen alusta.
 */
export function RulePopup(props: { notice: RuleNotice; onClose: () => void; onDisable: () => void }) {
  const { notice, onClose, onDisable } = props;
  const { t } = useI18n();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLeaving(true), RULE_POPUP_MS);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(onClose, RULE_POPUP_EXIT_MS);
    return () => window.clearTimeout(id);
  }, [leaving, onClose]);
  return (
    <div className={`rule-popup${leaving ? ' leaving' : ''}`} role="alert" data-testid="rule-popup" onClick={() => setLeaving(true)}>
      <div className="rule-popup-body">
        <div className="rule-popup-title"><span aria-hidden="true">✖ </span>{t('rulepopup.title')}</div>
        <p className="rule-popup-text">{tMsg(notice.msg, '')}</p>
      </div>
      <div className="rule-popup-actions">
        <button type="button" className="link" onClick={(e) => { e.stopPropagation(); onDisable(); }}>{t('rulepopup.disable')}</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); setLeaving(true); }}>{t('common.close')}</button>
      </div>
    </div>
  );
}
