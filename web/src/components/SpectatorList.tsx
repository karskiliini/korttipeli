import { useState } from 'react';
import type { SpectatorInfo } from '@korttipeli/protocol';
import { useI18n } from '../i18n/react.ts';
import { useController } from '../state/useApp.ts';

/** Katsojalista: Hiljennä / Poista hiljennys (oma näkymä) ja, pöydässä istuvalle pelaajalle, Bannaa vahvistuksella. */
export function SpectatorList({ tableId, spectators, canBan }: { tableId: string; spectators: SpectatorInfo[]; canBan: boolean }) {
  const app = useController();
  const { t } = useI18n();
  const [banning, setBanning] = useState<SpectatorInfo['user'] | null>(null);
  const [busy, setBusy] = useState(false);
  if (spectators.length === 0) return null;
  return (
    <>
      <h3>{t('spectators.title')}</h3>
      <ul className="spectators" aria-label={t('spectators.title')}>
        {spectators.map(({ user, muted }) => (
          <li key={user.id}>
            <span>
              {user.displayName}
              {muted && <span className="muted"> ({t('spectators.muted')})</span>}
            </span>
            <button
              type="button"
              aria-label={t(muted ? 'spectators.unmuteAria' : 'spectators.muteAria', { name: user.displayName })}
              onClick={() => void app.muteSpectator(tableId, user.id, !muted)}
            >
              {t(muted ? 'spectators.unmute' : 'spectators.mute')}
            </button>
            {canBan && (
              <button type="button" aria-label={t('spectators.banAria', { name: user.displayName })} onClick={() => setBanning(user)}>
                {t('spectators.ban')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {banning && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="ban-title" aria-describedby="ban-desc">
          <div className="modal">
            <h2 id="ban-title">{t('spectators.banTitle', { name: banning.displayName })}</h2>
            <p id="ban-desc">{t('spectators.banBody', { name: banning.displayName })}</p>
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={() => setBanning(null)}>{t('common.cancel')}</button>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void app.banSpectator(tableId, banning.id).then(() => {
                    setBusy(false);
                    setBanning(null);
                  });
                }}
              >
                {t('spectators.banConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
