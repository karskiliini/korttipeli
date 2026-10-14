import { LOCALES } from '../i18n/index.ts';
import type { Locale } from '../i18n/index.ts';
import { useI18n } from '../i18n/react.ts';

/** Kielivalitsin (Suomi / English); valinta tallentuu localStorageen. Pieni, ei levennä yläpalkkia. */
export function LanguageSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <select className="lang-switch" aria-label={t('lang.label')} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
      {LOCALES.map((l) => (
        <option key={l} value={l}>{l === 'fi' ? t('lang.fi') : t('lang.en')}</option>
      ))}
    </select>
  );
}
