import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openToken, sealToken, TokenCipher, tokenCipherFromEnv } from '../src/token-crypto.ts';

describe('TokenCipher (AES-256-GCM)', () => {
  const c = new TokenCipher(randomBytes(32));

  it('salaus ja purku edestakaisin; v1-etuliite; satunnainen iv', () => {
    const e1 = c.encrypt('refresh-token-ääkköset', 'u1');
    const e2 = c.encrypt('refresh-token-ääkköset', 'u1');
    expect(e1.startsWith('v1:')).toBe(true);
    expect(e1).not.toBe(e2);
    expect(c.decrypt(e1, 'u1')).toBe('refresh-token-ääkköset');
  });

  it('väärä avain, väärä aad, muokattu data ja katkaistu data heittävät', () => {
    const e = c.encrypt('abc', 'u1');
    expect(() => new TokenCipher(randomBytes(32)).decrypt(e, 'u1')).toThrow();
    expect(() => c.decrypt(e, 'u2')).toThrow();
    const b = Buffer.from(e.slice(3), 'base64'); b[20] ^= 1;
    expect(() => c.decrypt('v1:' + b.toString('base64'), 'u1')).toThrow();
    expect(() => c.decrypt('v1:AAAA', 'u1')).toThrow();
  });

  it('etuliitteetön arvo on vanha selväkielinen', () => {
    expect(c.decrypt('plain')).toBe('plain');
    expect(openToken(undefined, 'plain', 'u1')).toBe('plain');
    expect(() => openToken(undefined, c.encrypt('x', 'u1'), 'u1')).toThrow();
    expect(sealToken(undefined, 'x', 'u1')).toBe('x');
  });

  it('avaimen pitää olla 32 tavua', () => {
    expect(() => new TokenCipher(randomBytes(16))).toThrow();
  });
});

describe('tokenCipherFromEnv', () => {
  const key = randomBytes(32);

  it('TOKEN_ENCRYPTION_KEY (base64) ja _FILE antavat saman avaimen', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-key-'));
    try {
      const f = join(dir, 'key'); writeFileSync(f, key.toString('base64') + '\n');
      const a = tokenCipherFromEnv({ TOKEN_ENCRYPTION_KEY: key.toString('base64') }, 'secret-secret-secret');
      const b = tokenCipherFromEnv({ TOKEN_ENCRYPTION_KEY_FILE: f }, 'secret-secret-secret');
      expect(b.decrypt(a.encrypt('t', 'u'), 'u')).toBe('t');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('puuttuessa johdetaan AUTH_SECRETistä vakaasti; eri secret -> eri avain', () => {
    const a = tokenCipherFromEnv({}, 'secret-secret-secret');
    expect(tokenCipherFromEnv({}, 'secret-secret-secret').decrypt(a.encrypt('t', 'u'), 'u')).toBe('t');
    expect(() => tokenCipherFromEnv({}, 'toinen-secret-toinen').decrypt(a.encrypt('t', 'u'), 'u')).toThrow();
  });

  it('virheellinen avain heittää', () => {
    expect(() => tokenCipherFromEnv({ TOKEN_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') }, 'x'.repeat(20))).toThrow(/32 tavun/);
    expect(() => tokenCipherFromEnv({ TOKEN_ENCRYPTION_KEY_FILE: '/ei/ole/olemassa' }, 'x'.repeat(20))).toThrow();
  });
});
