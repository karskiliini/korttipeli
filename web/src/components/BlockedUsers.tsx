import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/react.ts';
import { useAppState, useController } from '../state/useApp.ts';
import { Avatar } from './Avatar.tsx';

/** "Estetyt käyttäjät" -dialogi lobbyssa: lista ja "Poista esto" (App Store 1.2). */
export function BlockedUsers() {
  const app = useController();
  const { t } = useI18n();
  const { blocked } = useAppState();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    void app.loadBlocks().then(setError);
  }, [open, app]);
  return (
    <>
      <button type="button" onClick={() => { setError(null); setOpen(true); }}>{t('blocked.button')}</button>
      {open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="blocked-title">
          <div className="modal">
            <h2 id="blocked-title">{t('blocked.button')}</h2>
            {blocked.length === 0 ? (
              <p className="muted">{t('blocked.empty')}</p>
            ) : (
              <ul className="blocked-list" aria-label={t('blocked.button')}>
                {blocked.map((u) => (
                  <li key={u.id}>
                    <Avatar name={u.displayName} avatarId={u.avatarId} size={28} />
                    <span>{u.displayName}</span>
                    <button
                      type="button"
                      aria-label={t('blocked.unblockAria', { name: u.displayName })}
                      onClick={() => void app.unblockUser(u.id).then(setError)}
                    >
                      {t('blocked.unblock')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="modal-actions"><button type="button" onClick={() => setOpen(false)}>{t('common.close')}</button></div>
          </div>
        </div>
      )}
    </>
  );
}
