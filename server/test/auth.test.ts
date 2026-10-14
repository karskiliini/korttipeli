import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { TokenAuth, validateAvatarId, validateDisplayName, AuthError } from '../src/auth.ts';
import { SqliteStore } from '../src/store.ts';
import { guest, startServer, TestClient } from './helpers.ts';

describe('nimen validointi', () => {
  it('trimmaa ja rajaa pituuden', () => {
    expect(validateDisplayName('  Matti  ')).toBe('Matti');
    expect(() => validateDisplayName('   ')).toThrow(AuthError);
    expect(() => validateDisplayName('x'.repeat(25))).toThrow(AuthError);
    expect(validateDisplayName('x'.repeat(24))).toHaveLength(24);
    expect(() => validateDisplayName(5)).toThrow(AuthError);
    expect(() => validateDisplayName('a\u0000b')).toThrow(AuthError);
    expect(() => validateAvatarId('../x')).toThrow(AuthError);
    expect(validateAvatarId(undefined)).toBe('default');
  });
});

describe('TokenAuth', () => {
  it('hyväksyy oman tokenin ja hylkää väärennökset', async () => {
    const store = new SqliteStore(':memory:');
    let t = 1_000_000;
    const auth = new TokenAuth(store, 'secret-secret-secret-1', () => t);
    const { token, user } = await auth.createGuest('Liisa');
    expect((await auth.verify(token))?.id).toBe(user.id);

    const [v, body, sig] = token.split('.');
    // muutettu payload (toinen uid) samalla allekirjoituksella
    const forged = Buffer.from(JSON.stringify({ sid: 'x', uid: 'admin', exp: t + 1e12 })).toString('base64url');
    expect(await auth.verify(`${v}.${forged}.${sig}`)).toBeNull();
    // muutettu allekirjoitus
    expect(await auth.verify(`${v}.${body}.${sig.slice(0, -2)}AA`)).toBeNull();
    expect(await auth.verify(`${v}.${body}.`)).toBeNull();
    expect(await auth.verify('roska')).toBeNull();
    expect(await auth.verify('')).toBeNull();
    // toisella avaimella allekirjoitettu
    const other = new TokenAuth(store, 'toinen-avain-toinen-avain', () => t);
    expect(await other.verify(token)).toBeNull();
    // vanhentunut
    t += 31 * 24 * 3600 * 1000;
    expect(await auth.verify(token)).toBeNull();
  });

  it('mitätöity sessio ei kelpaa', async () => {
    const store = new SqliteStore(':memory:');
    const auth = new TokenAuth(store, 'secret-secret-secret-1');
    const { token } = await auth.createGuest('Pekka');
    const sid = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sid as string;
    await store.deleteSession(sid);
    expect(await auth.verify(token)).toBeNull();
  });
});

describe('HTTP/WS-autentikointi', () => {
  it('REST ja WS hylkäävät huonon tokenin', async () => {
    const { server, store } = await startServer();
    try {
      const base = `http://127.0.0.1:${server.address.port}`;
      expect((await fetch(`${base}/health`)).status).toBe(200);
      const bad = await fetch(`${base}/auth/guest`, { method: 'POST', body: JSON.stringify({ displayName: '' }) });
      expect(bad.status).toBe(400);
      const notJson = await fetch(`${base}/auth/guest`, { method: 'POST', body: 'xx' });
      expect(notJson.status).toBe(400);
      const a = await guest(server, 'Anna');
      expect(a.user.displayName).toBe('Anna');
      await expect(TestClient.connect(server, a.token + 'x')).rejects.toThrow('401');
      await expect(TestClient.connect(server, '')).rejects.toThrow('401');
      const c = await TestClient.connect(server, a.token);
      const welcome = await c.waitFor((m) => m.type === 'welcome');
      expect(welcome.user.id).toBe(a.user.id);
      expect(welcome.games.length).toBeGreaterThan(0);
      await c.close();
    } finally {
      await server.close();
      await store.close();
    }
  });

  it('WS hyväksyy tokenin Authorization-otsakkeessa (ei URL:ssa)', async () => {
    const { server, store } = await startServer();
    const open = (token: string) =>
      new Promise<number>((resolve) => {
        const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}/ws`, { headers: { authorization: `Bearer ${token}` } });
        ws.on('open', () => { ws.close(); resolve(101); });
        ws.on('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
        ws.on('error', () => {});
      });
    try {
      const a = await guest(server, 'Anna');
      expect(await open(a.token)).toBe(101);
      expect(await open(a.token + 'x')).toBe(401);
    } finally {
      await server.close();
      await store.close();
    }
  });
});
