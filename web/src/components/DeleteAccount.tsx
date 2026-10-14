import { useState } from 'react';
import { useController } from '../state/useApp.ts';

/** "Poista tili" + vahvistusdialogi (App Store 5.1.1(v)). Onnistuessa kontrolleri kirjaa ulos, jolloin komponentti poistuu näkyvistä. */
export function DeleteAccount() {
  const app = useController();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className="danger" onClick={() => setOpen(true)}>Poista tili</button>
      {open && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="del-title" aria-describedby="del-desc">
          <div className="modal">
            <h2 id="del-title">Poistetaanko tili?</h2>
            <p id="del-desc">
              Tilisi, kirjautumisesi ja ilmoitustilauksesi poistetaan pysyvästi, eikä sitä voi perua.
              Kesken olevissa peleissä paikkasi siirtyy botille.
            </p>
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={() => setOpen(false)}>Peruuta</button>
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
                Poista tili pysyvästi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
