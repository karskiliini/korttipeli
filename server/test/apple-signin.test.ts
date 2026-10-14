import { createHash, createPublicKey, generateKeyPairSync, sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { AppleIdentityVerifier } from '../src/auth.ts';
import { APPLE_REVOKE_URL, APPLE_TOKEN_URL, AppleSignInClient, appleSignInFromEnv, type AppleFetch } from '../src/apple-signin.ts';
import type { RunningServer } from '../src/app.ts';
import { silentLogger, type Logger } from '../src/errors.ts';
import { SqliteStore } from '../src/store.ts';
import { TokenCipher } from '../src/token-crypto.ts';
import { startServer } from './helpers.ts';

const NOW = Date.now();
const nowS = Math.floor(NOW / 1000);
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
const BUNDLE = 'fi.example.app';
const RAW = 'raw-nonce';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...rsa.publicKey.export({ format: 'jwk' }), kid: 'a1', alg: 'RS256', use: 'sig' };
let n = 0;
const appleToken = () => {
  const input = `${b64({ alg: 'RS256', kid: 'a1' })}.${b64({ sub: 'ap-1', aud: BUNDLE, iss: 'https://appleid.apple.com', exp: nowS + 600, nonce: sha(RAW), jti: n++ })}`;
  return `${input}.${cryptoSign('sha256', Buffer.from(input), rsa.privateKey).toString('base64url')}`;
};

const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const p8 = ec.privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;

const idToken = (claims: Record<string, unknown> = {}) => `${b64({ alg: 'RS256' })}.${b64({ sub: 'ap-1', aud: BUNDLE, ...claims })}.x`;

interface Call { url: string; form: URLSearchParams }
function mockFetch(handler: (c: Call) => { status: number; body?: unknown } | Error = () => ({ status: 200, body: { refresh_token: 'rt-1', id_token: idToken() } })) {
  const calls: Call[] = [];
  const fn: AppleFetch = async (url, init) => {
    const c = { url, form: new URLSearchParams(init.body) };
    calls.push(c);
    const r = handler(c);
    if (r instanceof Error) throw r;
    return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => JSON.stringify(r.body ?? {}) };
  };
  return { fn, calls };
}
const client = (fetch: AppleFetch) => new AppleSignInClient({ teamId: 'TEAM123456', keyId: 'KEY1234567', privateKey: p8 }, { fetch, now: () => NOW, logger: silentLogger });

describe('AppleSignInClient', () => {
  it('client secret: ES256-JWT, rakenne ja allekirjoitus tarkistuu julkisella avaimella', () => {
    const jwt = client(mockFetch().fn).clientSecret(BUNDLE);
    const [h, p, s] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    expect(payload).toEqual({ iss: 'TEAM123456', iat: nowS, exp: nowS + 300, aud: 'https://appleid.apple.com', sub: BUNDLE });
    const sig = Buffer.from(s, 'base64url');
    expect(sig.length).toBe(64);
    const key = createPublicKey(ec.privateKey);
    expect(cryptoVerify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, sig)).toBe(true);
    expect(cryptoVerify('sha256', Buffer.from(`${h}.${p}x`), { key, dsaEncoding: 'ieee-p1363' }, sig)).toBe(false);
  });

  it('exchangeCode lähettää lomakkeen ja palauttaa refresh tokenin; virheet -> null', async () => {
    const m = mockFetch();
    expect(await client(m.fn).exchangeCode('code-1', BUNDLE)).toBe('rt-1');
    expect(m.calls[0].url).toBe(APPLE_TOKEN_URL);
    expect(m.calls[0].form.get('grant_type')).toBe('authorization_code');
    expect(m.calls[0].form.get('code')).toBe('code-1');
    expect(m.calls[0].form.get('client_id')).toBe(BUNDLE);
    expect(m.calls[0].form.get('client_secret')?.split('.')).toHaveLength(3);
    expect(await client(mockFetch(() => ({ status: 400, body: { error: 'invalid_grant' } })).fn).exchangeCode('c', BUNDLE)).toBeNull();
    expect(await client(mockFetch(() => ({ status: 200, body: {} })).fn).exchangeCode('c', BUNDLE)).toBeNull();
    expect(await client(mockFetch(() => new Error('verkko')).fn).exchangeCode('c', BUNDLE)).toBeNull();
  });

  it('appleSignInFromEnv: puuttuva asetus = null + lokirivi; kelvollinen = client; rikkinäinen avain = null', () => {
    const logs: string[] = [];
    const logger: Logger = { info: (m) => logs.push(String(m)), warn() {}, error: (m) => logs.push(String(m)) };
    expect(appleSignInFromEnv({}, logger)).toBeNull();
    expect(appleSignInFromEnv({ APPLE_TEAM_ID: 't', APPLE_KEY_ID: 'k' }, logger)).toBeNull();
    expect(logs).toHaveLength(2);
    expect(appleSignInFromEnv({ APPLE_TEAM_ID: 't', APPLE_KEY_ID: 'k', APPLE_SIGNIN_PRIVATE_KEY: p8.replace(/\n/g, '\\n') }, logger)).toBeInstanceOf(AppleSignInClient);
    expect(appleSignInFromEnv({ APPLE_TEAM_ID: 't', APPLE_KEY_ID: 'k', APPLE_SIGNIN_PRIVATE_KEY: 'roskaa' }, logger)).toBeNull();
    expect(appleSignInFromEnv({ APPLE_TEAM_ID: 't', APPLE_KEY_ID: 'k', APPLE_SIGNIN_PRIVATE_KEY_FILE: '/ei/ole/olemassa.p8' }, logger)).toBeNull();
  });
});

describe('Apple-tunnuksen mitätöinti: exchange ja DELETE /account', () => {
  const servers: RunningServer[] = [];
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });
  const base = (s: RunningServer) => `http://127.0.0.1:${s.address.port}`;
  const post = (s: RunningServer, body: unknown) =>
    fetch(`${base(s)}/auth/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const del = (s: RunningServer, token: string) => fetch(`${base(s)}/account`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  type Auth = { token: string; user: { id: string } };

  async function setup(apple: AppleSignInClient | null) {
    const store = new SqliteStore(':memory:');
    const { server } = await startServer({
      store, botDelayMs: 20, appleSignIn: apple,
      exchangeVerifiers: { apple: new AppleIdentityVerifier(store, { bundleIds: [BUNDLE], fetch: async () => ({ keys: [jwk] }) }) },
    });
    servers.push(server);
    return { store, server };
  }
  const login = async (server: RunningServer, extra: Record<string, unknown> = { authorizationCode: 'code-1' }) =>
    (await (await post(server, { provider: 'apple', token: appleToken(), nonce: RAW, ...extra })).json()) as Auth;

  it('koodin kanssa: refresh token tallentuu (client id = tokenin aud)', async () => {
    const m = mockFetch();
    const { server, store } = await setup(client(m.fn));
    const a = await login(server);
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0].form.get('client_id')).toBe(BUNDLE);
    expect(await store.getAppleToken(a.user.id)).toEqual({ clientId: BUNDLE, refreshToken: 'rt-1' });
  });

  it('ilman koodia ei kutsuta Applea; virheellinen koodikenttä -> 400', async () => {
    const m = mockFetch();
    const { server, store } = await setup(client(m.fn));
    const a = await login(server, {});
    expect(m.calls).toHaveLength(0);
    expect(await store.getAppleToken(a.user.id)).toBeNull();
    expect((await post(server, { provider: 'apple', token: appleToken(), nonce: RAW, authorizationCode: 5 })).status).toBe(400);
  });

  it('ominaisuus pois päältä: ei tallennusta, kirjautuminen ja poisto toimivat', async () => {
    const { server, store } = await setup(null);
    const a = await login(server);
    expect(await store.getAppleToken(a.user.id)).toBeNull();
    expect((await del(server, a.token)).status).toBe(200);
  });

  it('id_tokenin sub ei täsmää (toisen käyttäjän koodi) -> refresh tokenia ei tallenneta, kirjautuminen onnistuu', async () => {
    const { server, store } = await setup(client(mockFetch(() => ({ status: 200, body: { refresh_token: 'rt-x', id_token: idToken({ sub: 'joku-muu' }) } })).fn));
    const res = await post(server, { provider: 'apple', token: appleToken(), nonce: RAW, authorizationCode: 'x' });
    expect(res.status).toBe(200);
    expect(await store.getAppleToken(((await res.json()) as Auth).user.id)).toBeNull();
  });

  it('koodin vaihdon epäonnistuminen ei kaada kirjautumista', async () => {
    const { server, store } = await setup(client(mockFetch(() => ({ status: 400, body: { error: 'invalid_grant' } })).fn));
    const res = await post(server, { provider: 'apple', token: appleToken(), nonce: RAW, authorizationCode: 'x' });
    expect(res.status).toBe(200);
    expect(await store.getAppleToken(((await res.json()) as Auth).user.id)).toBeNull();
  });

  it('DELETE /account kutsuu revoke-rajapintaa oikealla lomakkeella ja poistaa tokenrivin', async () => {
    const m = mockFetch();
    const { server, store } = await setup(client(m.fn));
    const a = await login(server);
    expect((await del(server, a.token)).status).toBe(200);
    expect(m.calls).toHaveLength(2);
    const r = m.calls[1];
    expect(r.url).toBe(APPLE_REVOKE_URL);
    expect(r.form.get('client_id')).toBe(BUNDLE);
    expect(r.form.get('token')).toBe('rt-1');
    expect(r.form.get('token_type_hint')).toBe('refresh_token');
    expect(r.form.get('client_secret')?.split('.')).toHaveLength(3);
    expect(await store.getAppleToken(a.user.id)).toBeNull();
  });

  it('revoke-virhe (HTTP 500 tai verkkovirhe) ei estä tilin poistoa', async () => {
    for (const failure of [{ status: 500 }, new Error('verkko')]) {
      const m = mockFetch((c) => (c.url === APPLE_REVOKE_URL ? failure : { status: 200, body: { refresh_token: 'rt-1', id_token: idToken() } }));
      const { server, store } = await setup(client(m.fn));
      const a = await login(server);
      expect((await del(server, a.token)).status).toBe(200);
      expect(m.calls.at(-1)?.url).toBe(APPLE_REVOKE_URL);
      expect((await store.getUser(a.user.id))?.authProvider).toBe('deleted');
      expect(await store.getAppleToken(a.user.id)).toBeNull();
    }
  });

  it('salattu token ei pura (avain vaihtunut): revoke ohitetaan ja lokitetaan, tilin poisto onnistuu', async () => {
    const m = mockFetch();
    const warns: unknown[][] = [];
    const logger: Logger = { info() {}, error() {}, warn: (...a) => { warns.push(a); } };
    const store = new SqliteStore(':memory:', { tokenCipher: new TokenCipher(Buffer.alloc(32, 1)) });
    const { server } = await startServer({
      store, botDelayMs: 20, appleSignIn: client(m.fn), logger,
      exchangeVerifiers: { apple: new AppleIdentityVerifier(store, { bundleIds: [BUNDLE], fetch: async () => ({ keys: [jwk] }) }) },
    });
    servers.push(server);
    const a = await login(server);
    expect(((store as any).db.prepare('SELECT refresh_token FROM apple_tokens').get() as any).refresh_token).toMatch(/^v1:/);
    (store as any).cipher = new TokenCipher(Buffer.alloc(32, 2)); // simuloi avaimen vaihtumista
    expect((await del(server, a.token)).status).toBe(200);
    expect(m.calls.some((c) => c.url === APPLE_REVOKE_URL)).toBe(false);
    expect(warns.some((w) => String(w[0]).includes('mitätöinti epäonnistui'))).toBe(true);
    expect((await store.getUser(a.user.id))?.authProvider).toBe('deleted');
    expect(await store.getAppleToken(a.user.id)).toBeNull();
  });
});
