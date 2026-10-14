import { useState } from 'react';
import { useI18n } from '../i18n/react.ts';
import { useController } from '../state/useApp.ts';

/** "Poista tili" + vahvistusdialogi (App Store 5.1.1(v)). Onnistuessa kontrolleri kirjaa ulos, jolloin komponentti poistuu näkyvistä. */
export function DeleteAccount() {
  const app = useController();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className="danger" onClick={() => setOpen(true)}>{t('account.delete')}</button>
      {open && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="del-title" aria-describedby="del-desc">
          <div className="modal">
            <h2 id="del-title">{t('account.deleteTitle')}</h2>
            <p id="del-desc">{t('account.deleteBody')}</p>
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={() => setOpen(false)}>{t('common.cancel')}</button>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void app.deleteAccount().then((ok) => {
                    if (!ok) {
                      setBusy(false);
                      setOpen(false);
                    }
                  });
                }}
              >
                {t('account.deleteConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
