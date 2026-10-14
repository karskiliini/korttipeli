import { useSyncExternalStore } from 'react';
import { getLocale, setLocale, subscribeLocale, t } from './index.ts';
import type { Locale } from './index.ts';

/** Kieli + t(); komponentti piirtyy uudelleen kielen vaihtuessa. */
export function useI18n(): { locale: Locale; t: typeof t; setLocale: typeof setLocale } {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  return { locale, t, setLocale };
}
