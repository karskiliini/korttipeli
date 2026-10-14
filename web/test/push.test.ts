import { describe, expect, it } from 'vitest';
import { enableWebPush, urlBase64ToBytes } from '../src/net/push.ts';
import type { PushEnv, PushSubscriptionLike } from '../src/net/push.ts';
import { AppController, PUSH_ASKED_KEY } from '../src/state/controller.ts';
import type { StorageLike } from '../src/state/controller.ts';

const subJson = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', expirationTime: null, keys: { p256dh: 'P', auth: 'A' } };
const subscription: PushSubscriptionLike = { toJSON: () => subJson };

function fakeEnv(permission: NotificationPermission, grant: NotificationPermission = 'granted', existing: PushSubscriptionLike | null = null) {
  const log: string[] = [];
  let subscribeArgs: { userVisibleOnly: boolean; applicationServerKey: Uint8Array } | null = null;
  const env: PushEnv = {
    supported: () => true,
    permission: () => permission,
    requestPermission: async () => {
      log.push('request');
      permission = grant;
      return grant;
    },
    pushManager: async () => ({
      getSubscription: async () => existing,
      subscribe: async (o) => {
        subscribeArgs = o;
        log.push('subscribe');
        return subscription;
      },
    }),
  };
  return { env, log, args: () => subscribeArgs };
}

function fakeFetch(publicKey: string | null, registerStatus = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith('/push/vapid-public-key')) return new Response(JSON.stringify({ publicKey }), { status: 200 });
    return new Response('{}', { status: registerStatus });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe('enableWebPush', () => {
  it('kysyy luvan, tilaa ja rekisteröi POST /api/push/register', async () => {
    const { env, log, args } = fakeEnv('default');
    const { f, calls } = fakeFetch('AQID'); // 0x01 0x02 0x03
    expect(await enableWebPush('tok', { prompt: true, fetchFn: f }, env)).toBe('registered');
    expect(log).toEqual(['request', 'subscribe']);
    expect(args()?.userVisibleOnly).toBe(true);
    expect([...args()!.applicationServerKey]).toEqual([1, 2, 3]);
    const reg = calls[1];
    expect(reg.url).toBe('/api/push/register');
    expect((reg.init?.headers as Record<string, string>).authorization).toBe('Bearer tok');
    const body = JSON.parse(reg.init?.body as string);
    expect(body.platform).toBe('webpush');
    expect(JSON.parse(body.token)).toEqual({ endpoint: subJson.endpoint, keys: { p256dh: 'P', auth: 'A' } });
  });

  it('käyttää olemassa olevaa tilausta, ei kysy uudelleen kun lupa on annettu', async () => {
    const { env, log } = fakeEnv('granted', 'granted', subscription);
    expect(await enableWebPush('tok', { prompt: false, fetchFn: fakeFetch('AQID').f }, env)).toBe('registered');
    expect(log).toEqual([]);
  });

  it('ilman promptia ja lupaa ei tehdä mitään (ei verkkokutsuja)', async () => {
    const { env } = fakeEnv('default');
    const { f, calls } = fakeFetch('AQID');
    expect(await enableWebPush('tok', { prompt: false, fetchFn: f }, env)).toBe('not-asked');
    expect(calls).toHaveLength(0);
  });

  it('palvelin ilman VAPIDia: ei lupakyselyä', async () => {
    const { env, log } = fakeEnv('default');
    expect(await enableWebPush('tok', { prompt: true, fetchFn: fakeFetch(null).f }, env)).toBe('disabled');
    expect(log).toEqual([]);
  });

  it('lupa evätty / ei tuettu / rekisteröinti epäonnistuu', async () => {
    expect(await enableWebPush('t', { prompt: true, fetchFn: fakeFetch('AQID').f }, fakeEnv('default', 'denied').env)).toBe('denied');
    expect(await enableWebPush('t', { prompt: true, fetchFn: fakeFetch('AQID').f }, fakeEnv('denied').env)).toBe('denied');
    const unsupported = { ...fakeEnv('default').env, supported: () => false };
    expect(await enableWebPush('t', { prompt: true }, unsupported)).toBe('unsupported');
    expect(await enableWebPush('t', { prompt: true, fetchFn: fakeFetch('AQID', 400).f }, fakeEnv('granted').env)).toBe('error');
  });

  it('urlBase64ToBytes', () => {
    expect([...urlBase64ToBytes('-_8')]).toEqual([251, 255]);
  });
});

describe('AppController: Web Push -lupa', () => {
  function setup() {
    const data = new Map<string, string>();
    const storage: StorageLike = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const calls: { token: string; prompt: boolean }[] = [];
    let onState!: (s: 'connected') => void;
    const app = new AppController({
      storage,
      location: { protocol: 'http:', host: 'x' },
      login: async (r) => ({ token: 'tok', user: { id: 'u', displayName: r.displayName, avatarId: 'a' } }),
      fetchTicket: async () => 't',
      enablePush: async (token, o) => {
        calls.push({ token, prompt: o.prompt });
        return 'registered';
      },
      makeConnection: (_o, h) => {
        onState = h.onState as typeof onState;
        return { start: () => {}, stop: () => {}, send: () => {}, request: async () => ({ tableId: 'tbl' }) };
      },
    });
    return { app, calls, data, connected: () => onState('connected') };
  }

  it('ei kysy lupaa kirjautuessa, vaan ensimmäisellä liittymisellä (kerran)', async () => {
    const t = setup();
    await t.app.signInAsGuest('Maija', 'x');
    expect(t.calls).toEqual([]);
    await t.app.join('tbl');
    expect(t.calls).toEqual([{ token: 'tok', prompt: true }]);
    expect(t.data.get(PUSH_ASKED_KEY)).toBe('1');
    await t.app.join('tbl2');
    await t.app.createTable({ gameType: 'kasino', variantConfig: {}, seats: 2, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true });
    expect(t.calls).toHaveLength(1);
  });

  it('yhteyden muodostuessa uusitaan tilaus hiljaa (prompt=false), kerran', async () => {
    const t = setup();
    await t.app.signInAsGuest('Maija', 'x');
    t.connected();
    t.connected();
    expect(t.calls).toEqual([{ token: 'tok', prompt: false }]);
  });
});
