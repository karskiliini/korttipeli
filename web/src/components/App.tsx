import { useEffect } from 'react';
import type { AppController } from '../state/controller.ts';
import { ControllerContext, useAppState, useController } from '../state/useApp.ts';
import { useI18n } from '../i18n/react.ts';
import { Lobby } from './Lobby.tsx';
import { Login } from './Login.tsx';
import { TableScreen } from './TableScreen.tsx';

/** Pöytä-osoite: #/table/<id> (jaettava linkki; avautuu kirjautumisen ja yhteyden jälkeen). */
export function parseHash(hash: string): string | null {
  const m = /^#\/table\/([^/?#]+)/.exec(hash);
  return m ? decodeURIComponent(m[1]) : null;
}

function Shell() {
  const app = useController();
  const state = useAppState();
  const { t, locale } = useI18n();

  useEffect(() => {
    app.restoreSession();
  }, [app]);

  // Sivun otsikko ja lang-attribuutti seuraavat kieltä.
  useEffect(() => {
    document.title = t('app.title');
  }, [t, locale]);

  // Pöytä <-> osoite
  useEffect(() => {
    const fromHash = (): void => {
      const id = parseHash(location.hash);
      if (id && app.getState().phase === 'signedIn' && app.getState().currentTable !== id) app.openTable(id, true);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [app, state.phase]);

  useEffect(() => {
    const want = state.currentTable ? `#/table/${encodeURIComponent(state.currentTable)}` : '';
    if (location.hash !== want && (want !== '' || parseHash(location.hash) !== null)) {
      history.replaceState(null, '', want || location.pathname);
    }
  }, [state.currentTable]);

  const toastId = state.toast?.id;
  useEffect(() => {
    if (toastId === undefined) return;
    const t = setTimeout(() => app.dismissToast(toastId), 5000);
    return () => clearTimeout(t);
  }, [app, toastId]);

  if (state.phase === 'signedOut') return <Login />;
  return (
    <>
      {state.currentTable ? <TableScreen tableId={state.currentTable} /> : <Lobby />}
      {state.toast && (
        <div className="toast" role="status" onClick={() => app.dismissToast(state.toast?.id)}>
          {state.toast.text}
        </div>
      )}
      {state.errorMessage && (
        <div className="error-banner" role="alert">
          <span>{state.errorMessage}</span>
          <button type="button" onClick={() => app.clearError()}>{t('common.close')}</button>
        </div>
      )}
    </>
  );
}

export function App({ controller }: { controller: AppController }) {
  return (
    <ControllerContext.Provider value={controller}>
      <Shell />
    </ControllerContext.Provider>
  );
}
