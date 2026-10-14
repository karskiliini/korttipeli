import { createContext, useContext, useSyncExternalStore } from 'react';
import type { AppController } from './controller.ts';
import type { AppState } from './reducer.ts';

export const ControllerContext = createContext<AppController | null>(null);

export function useController(): AppController {
  const c = useContext(ControllerContext);
  if (!c) throw new Error('ControllerContext puuttuu');
  return c;
}

export function useAppState(): AppState {
  const c = useController();
  return useSyncExternalStore(c.subscribe, c.getState);
}

/** Paikallinen asetus (localStorage), esim. suomalaiset indeksit. */
export function useLocalFlag(key: string): [boolean, (v: boolean) => void] {
  const subscribe = (fn: () => void): (() => void) => {
    window.addEventListener('storage', fn);
    window.addEventListener('korttipeli-flag', fn);
    return () => {
      window.removeEventListener('storage', fn);
      window.removeEventListener('korttipeli-flag', fn);
    };
  };
  const value = useSyncExternalStore(subscribe, () => localStorage.getItem(key) === '1');
  return [
    value,
    (v) => {
      localStorage.setItem(key, v ? '1' : '0');
      window.dispatchEvent(new Event('korttipeli-flag'));
    },
  ];
}
