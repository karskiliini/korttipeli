import { useState } from 'react';
import { PUSH_OFF_KEY } from '../state/controller.ts';
import { useController, useLocalFlag } from '../state/useApp.ts';

/** Ilmoitusten (Web Push) päälle/pois -kytkin. Piilossa jos selain ei tue pushia. */
export function PushToggle() {
  const app = useController();
  const [off] = useLocalFlag(PUSH_OFF_KEY);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) return null;
  const denied = Notification.permission === 'denied';
  const on = !off && !denied;
  return (
    <label className="toggle" title={denied ? 'Ilmoitukset on estetty selaimen asetuksissa' : undefined}>
      <input
        type="checkbox"
        checked={on}
        disabled={busy || denied}
        onChange={(e) => {
          const want = e.target.checked;
          setBusy(true);
          setNote(null);
          void app
            .setPushEnabled(want)
            .then((o) => {
              if (want && (o === 'denied' || o === 'dismissed' || o === 'error' || o === 'disabled')) setNote('Ilmoituksia ei voitu ottaa käyttöön.');
            })
            .finally(() => {
              window.dispatchEvent(new Event('korttipeli-flag'));
              setBusy(false);
            });
        }}
      />{' '}
      Ilmoitukset{note ? ` (${note})` : ''}
    </label>
  );
}
