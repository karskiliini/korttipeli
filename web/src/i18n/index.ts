// Kevyt i18n: sanakirjat fi.ts / en.ts, t(avain, parametrit), monikot Intl.PluralRules:lla.
// Kieli: tallennettu asetus (localStorage) > selaimen kieli (fi* -> fi, muuten en).
// Monikko: avain `foo.one` / `foo.other` (+ muut Intl-luokat); t('foo', { count }) valitsee luokan.

import { ENG_EN, ENG_FI, renderMsgWith } from '@korttipeli/engine';
import { SRV_EN, SRV_FI } from '@korttipeli/protocol';
import type { Msg } from '@korttipeli/engine';
import { en } from './en.ts';
import { fi } from './fi.ts';
import type { FiKey } from './fi.ts';

export type Locale = 'fi' | 'en';
export const LOCALES: readonly Locale[] = ['fi', 'en'];
export const LOCALE_KEY = 'korttipeli.locale';

/** Avain sellaisenaan tai monikon kantaosa (`x.one`/`x.other` -> `x`). */
type Base<K> = K extends `${infer B}.${'zero' | 'one' | 'two' | 'few' | 'many' | 'other'}` ? B : K;
export type MessageKey = Base<FiKey>;
export type Params = Record<string, string | number>;

/**
 * Sanakirjat. Web-omien tekstien lisäksi mukana on moottorin näyttötekstien katalogi (`eng.*`, engine/src/i18n):
 * se on moottorin ja webin yhteinen totuus; palvelimen viestit (`srv.*`, shared/protocol) samoin, joten moottorin suomenkielinen teksti ja webin fi-käännös ovat sama malli.
 */
export const DICTIONARIES: Record<Locale, Readonly<Record<string, string>>> = {
  fi: { ...fi, ...ENG_FI, ...SRV_FI },
  en: { ...en, ...ENG_EN, ...SRV_EN },
};

function isLocale(v: unknown): v is Locale {
  return v === 'fi' || v === 'en';
}

/** Kielen valinta: tallennettu (fi/en) > selaimen kieli (fi* -> fi) > en. */
export function detectLocale(stored: string | null | undefined, navigatorLanguage: string | null | undefined): Locale {
  if (isLocale(stored)) return stored;
  return /^fi([-_]|$)/i.test(navigatorLanguage ?? '') ? 'fi' : 'en';
}

/** Selaimen localStorage (ei Noden tiedostotonta globaalia localStoragea); undefined jos ei saatavilla. */
function browserStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  try {
    const s = typeof window !== 'undefined' ? window.localStorage : undefined;
    return s && typeof s.getItem === 'function' && typeof s.setItem === 'function' ? s : undefined;
  } catch {
    return undefined;
  }
}

function readStored(): string | null {
  try {
    return browserStorage()?.getItem(LOCALE_KEY) ?? null;
  } catch {
    return null;
  }
}

function readNavigatorLanguage(): string | null {
  try {
    return typeof navigator !== 'undefined' ? navigator.language : null;
  } catch {
    return null;
  }
}

let current: Locale | null = null;
const listeners = new Set<() => void>();

function applyDocumentLang(l: Locale): void {
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

export function getLocale(): Locale {
  if (current === null) {
    current = detectLocale(readStored(), readNavigatorLanguage());
    applyDocumentLang(current);
  }
  return current;
}

/** Vaihtaa kielen; `persist` tallentaa valinnan localStorageen. */
export function setLocale(l: Locale, persist = true): void {
  if (persist) {
    try {
      browserStorage()?.setItem(LOCALE_KEY, l);
    } catch {
      /* tallennus ei onnistu: kieli pätee tämän session */
    }
  }
  if (current === l) return;
  current = l;
  applyDocumentLang(l);
  for (const fn of [...listeners]) fn();
}

/** Unohtaa nykyisen kielen: seuraava getLocale() päättelee uudelleen (testit). */
export function resetLocale(): void {
  current = null;
  for (const fn of [...listeners]) fn();
}

export function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const rulesCache = new Map<Locale, Intl.PluralRules>();
export function pluralCategory(locale: Locale, n: number): Intl.LDMLPluralRule {
  let r = rulesCache.get(locale);
  if (!r) rulesCache.set(locale, (r = new Intl.PluralRules(locale)));
  return r.select(n);
}

export function interpolate(template: string, params: Params | undefined): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

/** Käännös annetulle kielelle (mikä tahansa avain, myös moottorin `eng.*`). Puuttuva avain -> fi -> avain itse. */
export function translateKey(locale: Locale, key: string, params?: Params): string {
  const dict = DICTIONARIES[locale];
  const count = params?.count;
  let msg: string | undefined;
  if (typeof count === 'number') msg = dict[`${key}.${pluralCategory(locale, count)}`] ?? dict[`${key}.other`];
  msg ??= dict[key] ?? DICTIONARIES.fi[key] ?? key;
  return interpolate(msg, params);
}

/** Käännös annetulle kielelle. */
export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  return translateKey(locale, key, params);
}

/** Moottorin rakenteinen viesti (Msg) annetulle kielelle. */
export function translateMsg(locale: Locale, m: Msg): string {
  return renderMsgWith(m, (key, params) => translateKey(locale, key, params));
}

/** Moottorin viesti nykyisellä kielellä; puuttuessa viestiä palautetaan moottorin suomenkielinen teksti. */
export function tMsg(m: Msg | undefined, fallback: string): string {
  return m ? translateMsg(getLocale(), m) : fallback;
}

/** Onko avain (tai monikon kantaosa) sanakirjassa? Dynaamisille avaimille (esim. `ev.verb.${tyyppi}`). */
export function hasMessage(key: string): key is MessageKey {
  return key in fi || key + '.other' in fi;
}

/** Käännös nykyisellä kielellä. */
export function t(key: MessageKey, params?: Params): string {
  return translate(getLocale(), key, params);
}
