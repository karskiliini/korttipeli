import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './components/App.tsx';
import { browserPushEnv, disableWebPush, enableWebPush } from './net/push.ts';
import { AppController } from './state/controller.ts';
import './styles.css';

const controller = new AppController({
  storage: localStorage,
  location,
  enablePush: (token, opts) => enableWebPush(token, opts, browserPushEnv()),
  disablePush: () => disableWebPush(browserPushEnv()),
});
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App controller={controller} />
  </StrictMode>,
);
