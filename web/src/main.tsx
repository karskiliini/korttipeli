import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './components/App.tsx';
import { browserPushEnv, disableWebPush, enableWebPush } from './net/push.ts';
import { AppController } from './state/controller.ts';
import './styles.css';
import './tractor.css';

const controller = new AppController({
  storage: localStorage,
  location,
  enablePush: (token, opts) => enableWebPush(token, opts, browserPushEnv()),
  disablePush: () => disableWebPush(browserPushEnv()),
});
// VAIN KEHITYS: kuvasarja-/e2e-ajurit käyttävät ohjainta suoraan (window.__kp).
if (import.meta.env.DEV) (window as unknown as { __kp?: AppController }).__kp = controller;
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App controller={controller} />
  </StrictMode>,
);
