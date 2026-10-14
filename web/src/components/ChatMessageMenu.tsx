import { useState } from 'react';
import { REPORT_REASONS } from '@korttipeli/protocol';
import type { ReportReason, UserSummary } from '@korttipeli/protocol';
import type { MessageKey } from '../i18n/index.ts';
import { useI18n } from '../i18n/react.ts';
import { useController } from '../state/useApp.ts';

const REASON_KEYS: Record<ReportReason, MessageKey> = {
  offensive: 'report.reasonOffensive',
  harassment: 'report.reasonHarassment',
  spam: 'report.reasonSpam',
  other: 'report.reasonOther',
};

/** Toisen pelaajan chat-viestin toimintovalikko ("…"): Ilmianna / Estä (App Store 1.2). */
export function ChatMessageMenu({ from, text, tableId }: { from: UserSummary; text: string; tableId: string }) {
  const app = useController();
  const { t } = useI18n();
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<'report' | 'block' | null>(null);
  const [reason, setReason] = useState<ReportReason>('offensive');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const close = (): void => {
    setDialog(null);
    setError(null);
    setSent(false);
    setBusy(false);
  };

  return (
    <span className="msg-menu">
      <button
        type="button"
        className="msg-menu-btn"
        aria-label={t('report.menuAria', { name: from.displayName })}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => setMenu((v) => !v)}
      >
        …
      </button>
      {menu && (
        <span className="msg-menu-list" role="menu">
          <button type="button" role="menuitem" onClick={() => { setMenu(false); setDialog('report'); }}>{t('report.report')}</button>
          <button type="button" role="menuitem" onClick={() => { setMenu(false); setDialog('block'); }}>{t('report.block')}</button>
        </span>
      )}
      {dialog === 'report' && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="rep-title" aria-describedby="rep-desc">
          <div className="modal">
            <h2 id="rep-title">{t('report.title')}</h2>
            {sent ? (
              <>
                <p id="rep-desc" role="status">{t('report.thanks')}</p>
                <div className="modal-actions"><button type="button" onClick={close}>{t('common.close')}</button></div>
              </>
            ) : (
              <>
                <p id="rep-desc">{t('report.body', { name: from.displayName, text })}</p>
                <label>
                  {t('report.reason')}{' '}
                  <select value={reason} disabled={busy} onChange={(e) => setReason(e.target.value as ReportReason)}>
                    {REPORT_REASONS.map((r) => <option key={r} value={r}>{t(REASON_KEYS[r])}</option>)}
                  </select>
                </label>
                {error && <p className="error" role="alert">{error}</p>}
                <div className="modal-actions">
                  <button type="button" disabled={busy} onClick={close}>{t('common.cancel')}</button>
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      setError(null);
                      void app.reportUser({ reportedUserId: from.id, tableId, text, reason }).then((err) => {
                        setBusy(false);
                        if (err) setError(err);
                        else setSent(true);
                      });
                    }}
                  >
                    {t('report.submit')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {dialog === 'block' && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="blk-title" aria-describedby="blk-desc">
          <div className="modal">
            <h2 id="blk-title">{t('block.title', { name: from.displayName })}</h2>
            <p id="blk-desc">{t('block.body', { name: from.displayName })}</p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={close}>{t('common.cancel')}</button>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  setError(null);
                  void app.blockUser(from).then((err) => {
                    if (err) {
                      setBusy(false);
                      setError(err);
                    }
                  });
                }}
              >
                {t('block.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </span>
  );
}
