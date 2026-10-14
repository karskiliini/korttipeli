import { useState } from 'react';
import { REPORT_REASONS } from '@korttipeli/protocol';
import type { ReportReason, UserSummary } from '@korttipeli/protocol';
import { useController } from '../state/useApp.ts';

export const REASON_LABELS: Record<ReportReason, string> = {
  offensive: 'Loukkaava tai sopimaton sisältö',
  harassment: 'Häirintä tai uhkailu',
  spam: 'Roskaviesti',
  other: 'Muu syy',
};

/** Toisen pelaajan chat-viestin toimintovalikko ("…"): Ilmianna / Estä (App Store 1.2). */
export function ChatMessageMenu({ from, text, tableId }: { from: UserSummary; text: string; tableId: string }) {
  const app = useController();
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
        aria-label={`Viestin toiminnot: ${from.displayName}`}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => setMenu((v) => !v)}
      >
        …
      </button>
      {menu && (
        <span className="msg-menu-list" role="menu">
          <button type="button" role="menuitem" onClick={() => { setMenu(false); setDialog('report'); }}>Ilmianna</button>
          <button type="button" role="menuitem" onClick={() => { setMenu(false); setDialog('block'); }}>Estä</button>
        </span>
      )}
      {dialog === 'report' && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="rep-title" aria-describedby="rep-desc">
          <div className="modal">
            <h2 id="rep-title">Ilmianna viesti</h2>
            {sent ? (
              <>
                <p id="rep-desc" role="status">Kiitos, ilmoitus lähetetty.</p>
                <div className="modal-actions"><button type="button" onClick={close}>Sulje</button></div>
              </>
            ) : (
              <>
                <p id="rep-desc">Ilmiannetaan käyttäjän {from.displayName} viesti: “{text}”</p>
                <label>
                  Syy{' '}
                  <select value={reason} disabled={busy} onChange={(e) => setReason(e.target.value as ReportReason)}>
                    {REPORT_REASONS.map((r) => <option key={r} value={r}>{REASON_LABELS[r]}</option>)}
                  </select>
                </label>
                {error && <p className="error" role="alert">{error}</p>}
                <div className="modal-actions">
                  <button type="button" disabled={busy} onClick={close}>Peruuta</button>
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
                    Lähetä ilmoitus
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
            <h2 id="blk-title">Estetäänkö {from.displayName}?</h2>
            <p id="blk-desc">
              Käyttäjän {from.displayName} viestit piilotetaan sinulta. Eston voi poistaa lobbyn kohdasta Estetyt käyttäjät.
            </p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={close}>Peruuta</button>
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
                Estä käyttäjä
              </button>
            </div>
          </div>
        </div>
      )}
    </span>
  );
}
