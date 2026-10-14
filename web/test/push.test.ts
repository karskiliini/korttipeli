import { describe, expect, it } from 'vitest';
import { disableWebPush, enableWebPush, urlBase64ToBytes } from '../src/net/push.ts';
import type { PushEnv, PushSubscriptionLike } from '../src/net/push.ts';
import { AppController, PUSH_ASKED_KEY, PUSH_OFF_KEY } from '../src/state/controller.ts';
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

  it('lupakyselyn sulkeminen valitsematta → dismissed (ei denied)', async () => {
    expect(await enableWebPush('t', { prompt: true, fetchFn: fakeFetch('AQID').f }, fakeEnv('default', 'default').env)).toBe('dismissed');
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

describe('disableWebPush', () => {
  it('peruu olemassa olevan tilauksen', async () => {
    let unsubscribed = 0;
    const sub: PushSubscriptionLike = { toJSON: () => subJson, unsubscribe: async () => (++unsubscribed, true) };
    expect(await disableWebPush(fakeEnv('granted', 'granted', sub).env)).toBe(true);
    expect(unsubscribed).toBe(1);
  });
  it('ei tilausta / ei tukea / virhe → false', async () => {
    expect(await disableWebPush(fakeEnv('granted').env)).toBe(false);
    expect(await disableWebPush({ ...fakeEnv('granted').env, supported: () => false })).toBe(false);
    const broken: PushEnv = { ...fakeEnv('granted').env, pushManager: async () => { throw new Error('x'); } };
    expect(await disableWebPush(broken)).toBe(false);
  });
});

describe('AppController: push-kytkin ja uudelleenkysely', () => {
  function setup(outcome: 'registered' | 'dismissed' | 'denied' = 'registered') {
    const data = new Map<string, string>();
    const storage: StorageLike = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const calls: { prompt: boolean }[] = [];
    let disabled = 0;
    const mk = () => new AppController({
      storage,
      location: { protocol: 'http:', host: 'x' },
      login: async (r) => ({ token: 'tok', user: { id: 'u', displayName: r.displayName, avatarId: 'a' } }),
      fetchTicket: async () => 't',
      enablePush: async (_t, o) => (calls.push({ prompt: o.prompt }), outcome),
      disablePush: async () => void disabled++,
      makeConnection: () => ({ start: () => {}, stop: () => {}, send: () => {}, request: async () => ({ tableId: 'tbl' }) }),
    });
    return { mk, calls, data, disabled: () => disabled };
  }

  it('suljettu lupakysely ei merkitse pushAsked; kysytään uudelleen seuraavassa sessiossa, ei saman session toisella pöydällä', async () => {
    const t = setup('dismissed');
    const a = t.mk();
    await a.signInAsGuest('Maija', 'x');
    await a.join('t1');
    await a.join('t2');
    expect(t.calls).toEqual([{ prompt: true }]);
    expect(t.data.get(PUSH_ASKED_KEY)).toBeUndefined();
    const b = t.mk(); // uusi sessio
    await b.signInAsGuest('Maija', 'x');
    await b.join('t1');
    expect(t.calls).toHaveLength(2);
  });

  it('vastattu kysely (denied) merkitään pysyvästi', async () => {
    const t = setup('denied');
    const a = t.mk();
    await a.signInAsGuest('Maija', 'x');
    await a.join('t1');
    expect(t.data.get(PUSH_ASKED_KEY)).toBe('1');
    const b = t.mk();
    await b.signInAsGuest('Maija', 'x');
    await b.join('t1');
    expect(t.calls).toHaveLength(1);
  });

  it('pois-kytkin: peruu tilauksen, estää kyselyt ja hiljaiset uusinnat; päälle kysyy luvan', async () => {
    const t = setup();
    const a = t.mk();
    await a.signInAsGuest('Maija', 'x');
    expect(a.pushEnabled()).toBe(true);
    await a.setPushEnabled(false);
    expect(t.disabled()).toBe(1);
    expect(t.data.get(PUSH_OFF_KEY)).toBe('1');
    expect(a.pushEnabled()).toBe(false);
    await a.join('t1');
    expect(t.calls).toEqual([]);
    await a.setPushEnabled(true);
    expect(t.data.has(PUSH_OFF_KEY)).toBe(false);
    expect(t.calls).toEqual([{ prompt: true }]);
    expect(t.data.get(PUSH_ASKED_KEY)).toBe('1');
  });
});
