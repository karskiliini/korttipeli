// Levossa-salaus tallennetuille salaisuuksille (Applen refresh tokenit). AES-256-GCM, vain node:crypto.
// Tallennusmuoto: `v1:` + base64(iv[12] | authTag[16] | ciphertext). Etuliitteetön arvo on vanha selväkielinen rivi.
// `aad` (esim. user id) sidotaan tägiin, jotta rivin sisältöä ei voi siirtää toiselle käyttäjälle.

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const PREFIX = 'v1:';
const IV_LEN = 12;
const TAG_LEN = 16;

export class TokenCipher {
  private key: Buffer;

  constructor(key: Buffer) {
    if (key.length !== 32) throw new Error('Salausavaimen pitää olla 32 tavua (AES-256)');
    this.key = Buffer.from(key);
  }

  /** Onko arvo salattu (versioetuliite)? Muu = vanha selväkielinen. */
  static isEncrypted(stored: string): boolean {
    return stored.startsWith(PREFIX);
  }

  encrypt(plain: string, aad = ''): string {
    const iv = randomBytes(IV_LEN);
    const c = createCipheriv('aes-256-gcm', this.key, iv, { authTagLength: TAG_LEN });
    c.setAAD(Buffer.from(aad, 'utf8'));
    const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return PREFIX + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
  }

  /** Selväkielinen (etuliitteetön) arvo palautetaan sellaisenaan. Väärä avain/aad tai muokattu data heittää. */
  decrypt(stored: string, aad = ''): string {
    if (!stored.startsWith(PREFIX)) return stored;
    const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
    if (raw.length < IV_LEN + TAG_LEN) throw new Error('Salattu arvo on vioittunut');
    try {
      const d = createDecipheriv('aes-256-gcm', this.key, raw.subarray(0, IV_LEN), { authTagLength: TAG_LEN });
      d.setAAD(Buffer.from(aad, 'utf8'));
      d.setAuthTag(raw.subarray(IV_LEN, IV_LEN + TAG_LEN));
      return Buffer.concat([d.update(raw.subarray(IV_LEN + TAG_LEN)), d.final()]).toString('utf8');
    } catch {
      throw new Error('Salatun arvon purku epäonnistui (väärä avain tai muokattu data)');
    }
  }
}

/** Salaa arvon, jos salain on; muuten selväkielisenä. */
export function sealToken(cipher: TokenCipher | undefined, plain: string, aad: string): string {
  return cipher ? cipher.encrypt(plain, aad) : plain;
}

/** Purkaa tallennetun arvon. Salattu arvo ilman salainta heittää. */
export function openToken(cipher: TokenCipher | undefined, stored: string, aad: string): string {
  if (!TokenCipher.isEncrypted(stored)) return stored;
  if (!cipher) throw new Error('Salattu arvo mutta TOKEN_ENCRYPTION_KEY puuttuu');
  return cipher.decrypt(stored, aad);
}

/**
 * Avain: TOKEN_ENCRYPTION_KEY (base64, 32 tavua) tai TOKEN_ENCRYPTION_KEY_FILE (sama muoto tiedostossa, kuten muut salaisuudet).
 * Jos ei asetettu, johdetaan HKDF-SHA256:lla AUTH_SECRETistä (erillinen info-merkkijono, joten avain ei ole HMAC-avain sellaisenaan).
 * Virheellinen avain heittää: käynnistys kaatuu mieluummin kuin tallentaa tokeneita väärällä avaimella.
 */
export function tokenCipherFromEnv(env: Record<string, string | undefined>, authSecret: string): TokenCipher {
  let raw = env.TOKEN_ENCRYPTION_KEY;
  if (!raw && env.TOKEN_ENCRYPTION_KEY_FILE) raw = readFileSync(env.TOKEN_ENCRYPTION_KEY_FILE, 'utf8');
  if (raw !== undefined && raw.trim() !== '') {
    const key = Buffer.from(raw.trim(), 'base64');
    if (key.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY: base64-koodattu 32 tavun avain vaaditaan (esim. openssl rand -base64 32)');
    return new TokenCipher(key);
  }
  return new TokenCipher(Buffer.from(hkdfSync('sha256', authSecret, 'korttipeli', 'apple-token-encryption v1', 32)));
}
