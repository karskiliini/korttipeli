// Web-testien yhteinen asetus: oletuskieli on fi (selaimen kieli fi-FI), jotta suomenkieliset
// odotusarvot pätevät riippumatta koneen kielestä. Kielitestit vaihtavat kieltä itse (setLocale).
import { beforeEach } from 'vitest';
import { resetLocale } from '../src/i18n/index.ts';

try {
  if (typeof navigator !== 'undefined') Object.defineProperty(navigator, 'language', { value: 'fi-FI', configurable: true });
} catch {
  /* navigator.language ei ole ylikirjoitettavissa tässä ympäristössä */
}

beforeEach(() => resetLocale());

// DEV-tarkistus (animaatiojono.md 3.11) on tiukkana koko kokoelman ajan: poikkeama kaataa testin.
import { afterEach } from 'vitest';
import { devCheck } from '../src/game/devCheck.ts';
devCheck.strict = true;
afterEach(() => {
  const v = devCheck.violations.splice(0);
  if (v.length > 0) throw new Error(`[KP-DEV] ${JSON.stringify(v)}`);
});
