import { createHash, createHmac, generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { AppleIdentityVerifier, SupabaseJwtVerifier, deleteSupabaseUser, supabaseAdminFromEnv, type AuthVerifier } from '../src/auth.ts';
import type { RunningServer } from '../src/app.ts';
import { silentLogger } from '../src/errors.ts';
import { guest, startServer } from './helpers.ts';
import type { Store, UserRow } from '../src/store.ts';

const NOW = Date.now();
const nowS = Math.floor(NOW / 1000);
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
const SECRET = 'supabase-jwt-secret-1234567890';
const supaToken = (sub = 'sb-1') => {
  const input = `${b64({ alg: 'HS256' })}.${b64({ sub, email: 'salainen.osoite@example.com', aud: 'authenticated', exp: nowS + 600 })}`;
  return `${input}.${createHmac('sha256', SECRET).update(input).digest('base64url')}`;
};
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'a1', alg: 'RS256', use: 'sig' };
let n = 0;
const RAW = 'raw-nonce';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const appleToken = (claims: Record<string, unknown> = {}) => {
  const input = `${b64({ alg: 'RS256', kid: 'a1' })}.${b64({
    sub: 'ap-1', aud: 'fi.example.app', iss: 'https://appleid.apple.com', exp: nowS + 600, nonce: sha(RAW), jti: n++, ...claims,
  })}`;
  return `${input}.${cryptoSign('sha256', Buffer.from(input), privateKey).toString('base64url')}`;
};

const base = (s: RunningServer) => `http://127.0.0.1:${s.address.port}`;
const post = (s: RunningServer, body: unknown) =>
  fetch(`${base(s)}/auth/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const del = (s: RunningServer, token: string) => fetch(`${base(s)}/account`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
const ticket = (s: RunningServer, token: string) => fetch(`${base(s)}/ws-ticket`, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
type Auth = { token: string; user: { id: string; displayName: string } };

describe('ulkoinen kirjautuminen ja tilin poisto', () => {
  const servers: RunningServer[] = [];
  const start = async (opts: Parameters<typeof startServer>[0] = {}) => {
    const r = await startServer({ botDelayMs: 20, ...opts });
    servers.push(r.server);
    return r;
  };
  const verifiers = (store: Store) => ({
    supabase: new SupabaseJwtVerifier(store, { jwtSecret: SECRET }),
    apple: new AppleIdentityVerifier(store, { bundleIds: ['fi.example.app'], fetch: async () => ({ keys: [jwk] }) }),
  });
  afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); });

  it('rinnakkainen exchange + deleteAccount: myöntö hylätään (401), eikä poistetun käyttäjän token kelpaa', async () => {
    const { store } = await start();
    const inner = new SupabaseJwtVerifier(store, { jwtSecret: SECRET });
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const slow: AuthVerifier = {
      verify: async (t) => {
        const u = await inner.verify(t);
        if (++calls === 2) await gate; // toinen kutsu pysähtyy sen jälkeen kun käyttäjä on löydetty
        return u;
      },
    };
    const { server } = await start({ store, exchangeVerifiers: { supabase: slow } });
    const a = (await (await post(server, { provider: 'supabase', token: supaToken() })).json()) as Auth;
    const racing = post(server, { provider: 'supabase', token: supaToken() });
    await new Promise((r) => setTimeout(r, 50));
    expect((await del(server, a.token)).status).toBe(200);
    release();
    const res = await racing;
    expect(res.status).toBe(401);
    expect((await ticket(server, a.token)).status).toBe(401);
  });

  it('poistettu käyttäjä: vanha sessio ei kelpaa vaikka rivi olisi jäänyt (deleted-tila hylätään verifyssä)', async () => {
    const { server, store } = await start();
    const g = await guest(server, 'Aino');
    expect((await ticket(server, g.token)).status).toBe(200);
    // simuloi: sessio syntyy vielä poiston jälkeen
    await store.deleteAccount(g.user.id, 'Poistettu pelaaja');
    const { TokenAuth } = await import('../src/auth.ts');
    const ta = new TokenAuth(store, 'test-secret-test-secret-1234');
    await expect(ta.issue(g.user.id)).rejects.toMatchObject({ code: 'unauthorized' });
    expect((await ticket(server, g.token)).status).toBe(401);
  });

  it('poistettu Supabase- ja Apple-käyttäjä kirjautuu uudelleen: uusi tili, vanha id ei palaudu', async () => {
    const { store } = await start();
    const { server } = await start({ store, exchangeVerifiers: verifiers(store) });
    for (const [provider, tok, extra] of [
      ['supabase', () => supaToken(), {}],
      ['apple', () => appleToken(), { nonce: RAW }],
    ] as const) {
      const a = (await (await post(server, { provider, token: tok(), ...extra })).json()) as Auth;
      expect((await del(server, a.token)).status).toBe(200);
      expect((await ticket(server, a.token)).status).toBe(401);
      const b = (await (await post(server, { provider, token: tok(), ...extra })).json()) as Auth;
      expect(b.user.id).not.toBe(a.user.id);
      expect(b.user.displayName).toBe('Pelaaja');
      expect((await ticket(server, b.token)).status).toBe(200);
    }
  });

  it('Apple: nonce puuttuu / väärä -> hylätty; uudelleenkäyttö -> hylätty', async () => {
    const { store } = await start();
    const { server } = await start({ store, exchangeVerifiers: verifiers(store) });
    const t1 = appleToken();
    expect((await post(server, { provider: 'apple', token: t1 })).status).toBe(400);
    expect((await post(server, { provider: 'apple', token: t1, nonce: 'vaara' })).status).toBe(401);
    expect((await post(server, { provider: 'apple', token: t1, nonce: 5 })).status).toBe(400);
    expect((await post(server, { provider: 'apple', token: appleToken({ nonce: undefined }), nonce: RAW })).status).toBe(401);
    expect((await post(server, { provider: 'apple', token: t1, nonce: RAW })).status).toBe(200);
    expect((await post(server, { provider: 'apple', token: t1, nonce: RAW })).status).toBe(401);
  });

  it('nimi ei johdu sähköpostista (Supabase)', async () => {
    const { store } = await start();
    const { server } = await start({ store, exchangeVerifiers: verifiers(store) });
    const a = (await (await post(server, { provider: 'supabase', token: supaToken('sb-9') })).json()) as Auth;
    expect(a.user.displayName).toBe('Pelaaja');
    expect(JSON.stringify(await store.getUser(a.user.id))).not.toContain('salainen');
  });

  it('DELETE /blocks/<id>: virheellinen URI-koodaus ja liian pitkä id -> 400', async () => {
    const { server } = await start();
    const g = await guest(server, 'Aino');
    const call = (path: string) => fetch(`${base(server)}${path}`, { method: 'DELETE', headers: { authorization: `Bearer ${g.token}` } });
    expect((await call('/blocks/%E0%A4%A')).status).toBe(400);
    expect((await call(`/blocks/${'a'.repeat(65)}`)).status).toBe(400);
    expect((await call('/blocks/')).status).toBe(400);
    expect((await call('/blocks/tuntematon')).status).toBe(200);
  });

  describe('Supabase-käyttäjän poisto', () => {
    const mockFetch = (status = 200) => {
      const calls: { url: string; init: RequestInit }[] = [];
      const fn = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{}', { status }); }) as unknown as typeof fetch;
      return { calls, fn };
    };

    it('kutsuu admin-rajapintaa service role -avaimella ennen paikallista poistoa; vain supabase-käyttäjille', async () => {
      const { store } = await start();
      const m = mockFetch();
      const { server } = await start({
        store, exchangeVerifiers: verifiers(store),
        supabaseAdmin: { url: 'https://abc.supabase.co/', serviceRoleKey: 'srv-key', fetch: m.fn },
      });
      const a = (await (await post(server, { provider: 'supabase', token: supaToken('sb/ä 1') })).json()) as Auth;
      expect((await del(server, a.token)).status).toBe(200);
      expect(m.calls).toHaveLength(1);
      expect(m.calls[0].url).toBe(`https://abc.supabase.co/auth/v1/admin/users/${encodeURIComponent('sb/ä 1')}`);
      expect(m.calls[0].init.method).toBe('DELETE');
      expect(m.calls[0].init.headers).toEqual({ apikey: 'srv-key', authorization: 'Bearer srv-key' });
      const g = await guest(server, 'Vieras');
      expect((await del(server, g.token)).status).toBe(200);
      expect(m.calls).toHaveLength(1);
    });

    it('epäonnistuminen (HTTP 500 tai heitto) ei estä paikallista poistoa', async () => {
      for (const fn of [mockFetch(500).fn, (async () => { throw new Error('verkko'); }) as unknown as typeof fetch]) {
        const { store } = await start();
        const { server } = await start({
          store, exchangeVerifiers: verifiers(store),
          supabaseAdmin: { url: 'https://abc.supabase.co', serviceRoleKey: 'k', fetch: fn },
        });
        const a = (await (await post(server, { provider: 'supabase', token: supaToken('sb-f') })).json()) as Auth;
        expect((await del(server, a.token)).status).toBe(200);
        const row = (await store.getUser(a.user.id)) as UserRow;
        expect(row).toMatchObject({ authProvider: 'deleted', externalId: null });
      }
    });

    it('ilman asetuksia ohitetaan; env-apufunktio vaatii molemmat', async () => {
      expect(supabaseAdminFromEnv({})).toBeNull();
      expect(supabaseAdminFromEnv({ SUPABASE_URL: 'https://x.supabase.co' })).toBeNull();
      expect(supabaseAdminFromEnv({ SUPABASE_SERVICE_ROLE_KEY: 'k' })).toBeNull();
      expect(supabaseAdminFromEnv({ SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_SERVICE_ROLE_KEY: 'k' })).toMatchObject({ url: 'https://x.supabase.co', serviceRoleKey: 'k' });
      const m = mockFetch();
      expect(await deleteSupabaseUser({ url: 'https://x.supabase.co', serviceRoleKey: 'k', fetch: m.fn }, 'u', silentLogger)).toBe(true);
      expect(await deleteSupabaseUser({ url: 'https://x.supabase.co', serviceRoleKey: 'k', fetch: mockFetch(404).fn }, 'u', silentLogger)).toBe(true);
      expect(await deleteSupabaseUser({ url: 'https://x.supabase.co', serviceRoleKey: 'k', fetch: mockFetch(403).fn }, 'u', silentLogger)).toBe(false);
    });
  });
});
