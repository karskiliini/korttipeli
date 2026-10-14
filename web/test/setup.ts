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
