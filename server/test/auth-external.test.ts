import { createHash, createHmac, generateKeyPairSync, sign as cryptoSign, type KeyObject } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { AppleIdentityVerifier, SupabaseJwtVerifier, externalVerifiersFromEnv, type JwksFetch } from '../src/auth.ts';
import { SqliteStore } from '../src/store.ts';
import { startServer } from './helpers.ts';

const NOW = 1_800_000_000_000;
const nowS = NOW / 1000;
const b64 = (x: unknown) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const SUPA_URL = 'https://abc.supabase.co';
const SECRET = 'supabase-jwt-secret-1234567890';

interface Keys { kid: string; priv: KeyObject; jwk: Record<string, unknown> }
function ecKey(kid: string): Keys {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { kid, priv: privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' } };
}
function rsaKey(kid: string): Keys {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { kid, priv: privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } };
}
function jwt(header: Record<string, unknown>, payload: Record<string, unknown>, signer: (input: string) => Buffer): string {
  const input = `${b64(header)}.${b64(payload)}`;
  return `${input}.${signer(input).toString('base64url')}`;
}
const es256 = (k: Keys) => (i: string) => cryptoSign('sha256', Buffer.from(i), { key: k.priv, dsaEncoding: 'ieee-p1363' });
const rs256 = (k: Keys) => (i: string) => cryptoSign('sha256', Buffer.from(i), k.priv);
const hs256 = (secret: string) => (i: string) => createHmac('sha256', secret).update(i).digest();

const supaClaims = (o: Record<string, unknown> = {}) => ({
  sub: 'user-1', email: 'liisa@example.com', aud: 'authenticated', iss: `${SUPA_URL}/auth/v1`, exp: nowS + 600, ...o,
});
const RAW = 'raw-nonce-123';
const hashNonce = (n: string) => createHash('sha256').update(n).digest('hex');
let jtiCounter = 0;
// jti tekee jokaisesta tokenista uniikin (muuten uudelleenkäyttösuoja hylkäisi toistuvat testikutsut).
const appleClaims = (o: Record<string, unknown> = {}) => ({
  sub: 'apple-1', aud: 'fi.example.korttipeli', iss: 'https://appleid.apple.com', exp: nowS + 600, nonce: hashNonce(RAW), jti: `j${jtiCounter++}`, ...o,
});
const N = { nonce: RAW };

function jwksFetcher(keys: () => Keys[]) {
  const calls: string[] = [];
  const fn: JwksFetch = async (url) => { calls.push(url); return { keys: keys().map((k) => k.jwk) }; };
  return { fn, calls };
}

describe('SupabaseJwtVerifier', () => {
  const stores: SqliteStore[] = [];
  const mk = (opts: Partial<ConstructorParameters<typeof SupabaseJwtVerifier>[1]> = {}) => {
    const store = new SqliteStore(':memory:');
    stores.push(store);
    return { store, v: new SupabaseJwtVerifier(store, { now: () => NOW, ...opts }) };
  };
  afterEach(() => { stores.splice(0).forEach((s) => void s.close()); });

  it('HS256 secretillä: kelvollinen, käyttäjä luodaan kerran, nimi sähköpostin alusta', async () => {
    const { v, store } = mk({ jwtSecret: SECRET });
    const t = jwt({ alg: 'HS256', typ: 'JWT' }, supaClaims(), hs256(SECRET));
    const u = await v.verify(t);
    expect(u).toMatchObject({ authProvider: 'supabase', externalId: 'user-1', displayName: 'Pelaaja' });
    expect((await v.verify(t))?.id).toBe(u!.id);
    expect(await store.getUser(u!.id)).not.toBeNull();
    // sähköpostia ei tallenneta eikä nimi johdu siitä
    expect(JSON.stringify(u)).not.toContain('example.com');
    expect(JSON.stringify(u)).not.toContain('liisa');
  });

  it('ilman sähköpostia nimi on Pelaaja', async () => {
    const { v } = mk({ jwtSecret: SECRET });
    const u = await v.verify(jwt({ alg: 'HS256' }, supaClaims({ email: undefined }), hs256(SECRET)));
    expect(u?.displayName).toBe('Pelaaja');
  });

  it('hylkää: vanhentunut, nbf tulevaisuudessa, väärä aud/iss, väärä salaisuus, puuttuva exp', async () => {
    const { v } = mk({ jwtSecret: SECRET, url: SUPA_URL, fetch: async () => ({ keys: [] }) });
    const h = { alg: 'HS256' };
    const t = (c: Record<string, unknown>, s = SECRET) => v.verify(jwt(h, c, hs256(s)));
    expect(await t(supaClaims())).not.toBeNull();
    expect(await t(supaClaims({ exp: nowS - 1 }))).toBeNull();
    expect(await t(supaClaims({ exp: undefined }))).toBeNull();
    expect(await t(supaClaims({ nbf: nowS + 100 }))).toBeNull();
    expect(await t(supaClaims({ aud: 'anon' }))).toBeNull();
    expect(await t(supaClaims({ aud: undefined }))).toBeNull();
    expect(await t(supaClaims({ aud: ['x', 'authenticated'] }))).not.toBeNull();
    expect(await t(supaClaims({ iss: 'https://evil.example/auth/v1' }))).toBeNull();
    expect(await t(supaClaims({ sub: '' }))).toBeNull();
    expect(await t(supaClaims(), 'toinen-salaisuus-toinen-salaisuus')).toBeNull();
  });

  it('hylkää alg none, roskan ja peukaloidun payloadin', async () => {
    const { v } = mk({ jwtSecret: SECRET });
    expect(await v.verify(`${b64({ alg: 'none' })}.${b64(supaClaims())}.`)).toBeNull();
    expect(await v.verify(`${b64({ alg: 'none' })}.${b64(supaClaims())}.abc`)).toBeNull();
    expect(await v.verify(`${b64({ alg: 'None' })}.${b64(supaClaims())}.`)).toBeNull();
    expect(await v.verify('roska')).toBeNull();
    expect(await v.verify('')).toBeNull();
    expect(await v.verify('a.b.c')).toBeNull();
    const good = jwt({ alg: 'HS256' }, supaClaims(), hs256(SECRET));
    const [h, , s] = good.split('.');
    expect(await v.verify(`${h}.${b64(supaClaims({ sub: 'admin' }))}.${s}`)).toBeNull();
  });

  it('ES256 JWKS:llä; ilman secretiä HS256 ei kelpaa; kid täsmättävä', async () => {
    const k = ecKey('k1');
    const { fn, calls } = jwksFetcher(() => [k]);
    const { v } = mk({ url: SUPA_URL, fetch: fn });
    const t = jwt({ alg: 'ES256', kid: 'k1' }, supaClaims(), es256(k));
    expect((await v.verify(t))?.externalId).toBe('user-1');
    expect(calls).toEqual([`${SUPA_URL}/auth/v1/.well-known/jwks.json`]);
    // HS256 ilman secretiä
    expect(await v.verify(jwt({ alg: 'HS256' }, supaClaims(), hs256(SECRET)))).toBeNull();
    // kid puuttuu
    expect(await v.verify(jwt({ alg: 'ES256' }, supaClaims(), es256(k)))).toBeNull();
    // väärä allekirjoitus (toinen avain, sama kid)
    const other = ecKey('k1');
    expect(await v.verify(jwt({ alg: 'ES256', kid: 'k1' }, supaClaims(), es256(other)))).toBeNull();
    // väärä allekirjoitusmuoto (DER ei ole raw r||s)
    const der = (i: string) => cryptoSign('sha256', Buffer.from(i), k.priv);
    expect(await v.verify(jwt({ alg: 'ES256', kid: 'k1' }, supaClaims(), der))).toBeNull();
  });

  it('RS256 JWKS:llä', async () => {
    const k = rsaKey('r1');
    const { v } = mk({ url: SUPA_URL, fetch: jwksFetcher(() => [k]).fn });
    expect(await v.verify(jwt({ alg: 'RS256', kid: 'r1' }, supaClaims(), rs256(k)))).not.toBeNull();
  });

  it('algoritmisekaannus: HS256-token jonka "salaisuutena" on JWKS-julkinen avain, ei kelpaa; alg/kty-ristiriita ei kelpaa', async () => {
    const rk = rsaKey('r1');
    const ek = ecKey('e1');
    const { v } = mk({ url: SUPA_URL, fetch: jwksFetcher(() => [rk, ek]).fn });
    // hyökkääjä allekirjoittaa HS256:lla julkisen avaimen PEM:llä; secret ei ole konfiguroitu
    const pem = (await import('node:crypto')).createPublicKey({ key: rk.jwk as never, format: 'jwk' }).export({ type: 'spki', format: 'pem' }) as string;
    expect(await v.verify(jwt({ alg: 'HS256', kid: 'r1' }, supaClaims(), hs256(pem)))).toBeNull();
    // RS256-väite EC-avaimella ja ES256-väite RSA-avaimella
    expect(await v.verify(jwt({ alg: 'RS256', kid: 'e1' }, supaClaims(), rs256(ek)))).toBeNull();
    expect(await v.verify(jwt({ alg: 'ES256', kid: 'r1' }, supaClaims(), es256(rk as never)))).toBeNull();
    // secret konfiguroitu: epäsymmetrinen alg ei voi mennä HMAC-polun kautta
    const both = mk({ jwtSecret: SECRET, url: SUPA_URL, fetch: jwksFetcher(() => [ek]).fn }).v;
    expect(await both.verify(jwt({ alg: 'ES256', kid: 'e1' }, supaClaims(), hs256(SECRET)))).toBeNull();
    expect(await both.verify(jwt({ alg: 'HS512', kid: 'e1' }, supaClaims(), hs256(SECRET)))).toBeNull();
  });

  it('tuntematon kid -> uudelleenhaku (rajoitettu), vanha avain säilyy, TTL vanhentaa', async () => {
    let t = NOW;
    const k1 = ecKey('k1');
    const k2 = ecKey('k2');
    let current = [k1];
    const { fn, calls } = jwksFetcher(() => current);
    const { v } = mk({ url: SUPA_URL, fetch: fn, now: () => t, jwksMinRefetchMs: 30_000, jwksTtlMs: 600_000 });
    const t1 = jwt({ alg: 'ES256', kid: 'k1' }, supaClaims({ exp: nowS + 5000 }), es256(k1));
    const t2 = jwt({ alg: 'ES256', kid: 'k2' }, supaClaims({ exp: nowS + 5000 }), es256(k2));
    expect(await v.verify(t1)).not.toBeNull();
    expect(calls).toHaveLength(1);
    // k2 tuntematon, mutta uudelleenhaku liian pian
    current = [k1, k2];
    expect(await v.verify(t2)).toBeNull();
    expect(calls).toHaveLength(1);
    // aikaa kulunut -> uudelleenhaku löytää k2:n
    t += 31_000;
    expect(await v.verify(t2)).not.toBeNull();
    expect(calls).toHaveLength(2);
    // tunnetulla kid:llä ei hakuja
    expect(await v.verify(t1)).not.toBeNull();
    expect(calls).toHaveLength(2);
    // roskakid:n spämmi ei aiheuta hakuja minRefetchin sisällä
    for (let i = 0; i < 5; i++) await v.verify(jwt({ alg: 'ES256', kid: `x${i}` }, supaClaims(), es256(k1)));
    expect(calls).toHaveLength(2);
    // TTL: avaimet haetaan uudelleen vanhetessaan
    t += 601_000;
    expect(await v.verify(t1)).not.toBeNull();
    expect(calls).toHaveLength(3);
  });

  it('JWKS-haun virhe -> hylkäys, ei heitä; vanhat avaimet säilyvät', async () => {
    let t = NOW;
    const k = ecKey('k1');
    let fail = false;
    const calls: number[] = [];
    const fn: JwksFetch = async () => { calls.push(1); if (fail) throw new Error('verkko'); return { keys: [k.jwk] }; };
    const { v } = mk({ url: SUPA_URL, fetch: fn, now: () => t, jwksTtlMs: 1000, jwksMinRefetchMs: 10 });
    const tok = jwt({ alg: 'ES256', kid: 'k1' }, supaClaims({ exp: nowS + 5000 }), es256(k));
    expect(await v.verify(tok)).not.toBeNull();
    fail = true;
    t += 5000;
    expect(await v.verify(tok)).not.toBeNull();
    expect(calls).toHaveLength(2);
  });

  it('ilman asetuksia hylkää kaiken eikä hae verkosta', async () => {
    const { v } = mk();
    expect(v.enabled).toBe(false);
    expect(await v.verify(jwt({ alg: 'HS256' }, supaClaims(), hs256(SECRET)))).toBeNull();
  });
});

describe('AppleIdentityVerifier', () => {
  const store = new SqliteStore(':memory:');
  const k = rsaKey('a1');
  const mk = (bundleIds: string[], now = () => NOW) => {
    const f = jwksFetcher(() => [k]);
    return { f, v: new AppleIdentityVerifier(store, { bundleIds, fetch: f.fn, now }) };
  };

  it('pois päältä ilman bundle id:tä: null, ei verkkokutsua', async () => {
    const { v, f } = mk([]);
    expect(v.enabled).toBe(false);
    expect(await v.verify(jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(k)), N)).toBeNull();
    expect(f.calls).toHaveLength(0);
    expect(externalVerifiersFromEnv(store, {})).toEqual({});
    expect(externalVerifiersFromEnv(store, { APPLE_BUNDLE_IDS: ' , ' })).toEqual({});
  });

  it('kelvollinen, useita bundle id:itä', async () => {
    const { v, f } = mk(['x.y', ' fi.example.korttipeli ']);
    const u = await v.verify(jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(k)), N);
    expect(u).toMatchObject({ authProvider: 'apple', externalId: 'apple-1', displayName: 'Pelaaja' });
    expect(f.calls).toEqual(['https://appleid.apple.com/auth/keys']);
  });

  it('hylkää: väärä aud/iss, vanhentunut, väärä alg, väärä allekirjoitus, tuntematon kid', async () => {
    const { v } = mk(['fi.example.korttipeli']);
    const ok = (c: Record<string, unknown>, h: Record<string, unknown> = { alg: 'RS256', kid: 'a1' }, key = k) => v.verify(jwt(h, c, rs256(key)), N);
    expect(await ok(appleClaims())).not.toBeNull();
    expect(await ok(appleClaims({ aud: 'muu.app' }))).toBeNull();
    expect(await ok(appleClaims({ iss: 'https://evil.example' }))).toBeNull();
    expect(await ok(appleClaims({ exp: nowS - 5 }))).toBeNull();
    expect(await ok(appleClaims(), { alg: 'RS256', kid: 'tuntematon' })).toBeNull();
    expect(await ok(appleClaims(), { alg: 'RS256', kid: 'a1' }, rsaKey('a1'))).toBeNull();
    expect(await v.verify(jwt({ alg: 'HS256', kid: 'a1' }, appleClaims(), hs256('x')), N)).toBeNull();
    expect(await v.verify(`${b64({ alg: 'none' })}.${b64(appleClaims())}.`, N)).toBeNull();
  });

  it('nonce: puuttuva, väärä ja claimista puuttuva hylätään; oikea hyväksytään', async () => {
    const { v } = mk(['fi.example.korttipeli']);
    const t = (c: Record<string, unknown>) => jwt({ alg: 'RS256', kid: 'a1' }, c, rs256(k));
    expect(await v.verify(t(appleClaims()))).toBeNull();
    expect(await v.verify(t(appleClaims()), { nonce: '' })).toBeNull();
    expect(await v.verify(t(appleClaims()), { nonce: 'vaara' })).toBeNull();
    expect(await v.verify(t(appleClaims({ nonce: undefined })), N)).toBeNull();
    // claim ilman hashausta (raakana) ei kelpaa
    expect(await v.verify(t(appleClaims({ nonce: RAW })), N)).toBeNull();
    expect(await v.verify(t(appleClaims()), N)).not.toBeNull();
  });

  it('sama token kelpaa vain kerran (uudelleenkäyttö hylätään); rajattu koko', async () => {
    const { v } = mk(['fi.example.korttipeli']);
    const tok = jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(k));
    expect(await v.verify(tok, N)).not.toBeNull();
    expect(await v.verify(tok, N)).toBeNull();
    // rinnakkain vain yksi läpi
    const tok2 = jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(k));
    const rs = await Promise.all([v.verify(tok2, N), v.verify(tok2, N), v.verify(tok2, N)]);
    expect(rs.filter(Boolean)).toHaveLength(1);
    // koko rajattu: pienellä rajalla vanhin unohtuu
    const small = new AppleIdentityVerifier(store, { bundleIds: ['fi.example.korttipeli'], fetch: jwksFetcher(() => [k]).fn, now: () => NOW, maxUsedTokens: 2 });
    const a = jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(k));
    const b = jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(k));
    const c = jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(k));
    for (const t of [a, b, c]) expect(await small.verify(t, N)).not.toBeNull();
    expect(await small.verify(c, N)).toBeNull();
    expect(await small.verify(a, N)).not.toBeNull(); // pudotettu
  });
});

describe('POST /auth/exchange', () => {
  const post = (port: number, body: unknown) =>
    fetch(`http://127.0.0.1:${port}/auth/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('vaihtaa Supabase- ja Apple-tokenin omaan sessiotokeniin, joka toimii REST:ssä', async () => {
    const store = new SqliteStore(':memory:');
    const ak = rsaKey('a1');
    const exchangeVerifiers = {
      supabase: new SupabaseJwtVerifier(store, { jwtSecret: SECRET, now: () => NOW }),
      apple: new AppleIdentityVerifier(store, { bundleIds: ['fi.example.korttipeli'], fetch: jwksFetcher(() => [ak]).fn, now: () => NOW }),
    };
    const { server } = await startServer({ store, exchangeVerifiers });
    try {
      const port = server.address.port;
      const res = await post(port, { provider: 'supabase', token: jwt({ alg: 'HS256' }, supaClaims({ iss: undefined }), hs256(SECRET)) });
      expect(res.status).toBe(200);
      const a = (await res.json()) as { token: string; user: { id: string; displayName: string } };
      expect(a.user.displayName).toBe('Pelaaja');
      expect(a.token.startsWith('v1.')).toBe(true);
      const tk = await fetch(`http://127.0.0.1:${port}/ws-ticket`, { method: 'POST', headers: { authorization: `Bearer ${a.token}` } });
      expect(tk.status).toBe(200);
      // sama käyttäjä toisella vaihdolla
      const again = (await (await post(port, { provider: 'supabase', token: jwt({ alg: 'HS256' }, supaClaims({ iss: undefined }), hs256(SECRET)) })).json()) as typeof a;
      expect(again.user.id).toBe(a.user.id);

      const ap = await post(port, { provider: 'apple', nonce: RAW, token: jwt({ alg: 'RS256', kid: 'a1' }, appleClaims(), rs256(ak)) });
      expect(ap.status).toBe(200);
      expect(((await ap.json()) as typeof a).user.id).not.toBe(a.user.id);

      // virheet
      expect((await post(port, { provider: 'supabase', token: 'roska' })).status).toBe(401);
      expect((await post(port, { provider: 'supabase', token: jwt({ alg: 'HS256' }, supaClaims({ exp: nowS - 1 }), hs256(SECRET)) })).status).toBe(401);
      expect((await post(port, { provider: 'google', token: 'x' })).status).toBe(400);
      expect((await post(port, { provider: 'apple' })).status).toBe(400);
      expect((await post(port, [])).status).toBe(400);
    } finally {
      await server.close();
    }
  });

  it('ei käytössä olevalle providerille 400', async () => {
    const { server } = await startServer();
    try {
      expect((await post(server.address.port, { provider: 'apple', token: 'x' })).status).toBe(400);
      expect((await post(server.address.port, { provider: 'supabase', token: 'x' })).status).toBe(400);
    } finally {
      await server.close();
    }
  });

  it('rate limit', async () => {
    const { server } = await startServer({ limits: { exchangesPerIpPerMin: 2 } });
    try {
      const p = server.address.port;
      expect((await post(p, { provider: 'apple', token: 'x' })).status).toBe(400);
      expect((await post(p, { provider: 'apple', token: 'x' })).status).toBe(400);
      expect((await post(p, { provider: 'apple', token: 'x' })).status).toBe(429);
    } finally {
      await server.close();
    }
  });
});
