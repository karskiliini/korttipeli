// Palvelimen rakenteiset viestit (srv.*): käännös valitulla kielellä, varateksti, push-kieli.
import { afterEach, describe, expect, it } from 'vitest';
import { SRV_EN, SRV_FI } from '@korttipeli/protocol';
import { ServerError } from '../src/net/connection.ts';
import { DICTIONARIES, resetLocale, setLocale } from '../src/i18n/index.ts';
import { enableWebPush } from '../src/net/push.ts';
import type { PushEnv, PushSubscriptionLike } from '../src/net/push.ts';
import { exchangeLogin } from '../src/net/rest.ts';
import { initialState, reduceServerMessage } from '../src/state/reducer.ts';
import { AppController } from '../src/state/controller.ts';
import type { StorageLike } from '../src/state/controller.ts';

afterEach(() => resetLocale());

describe('srv.*-avaimet webin sanakirjoissa', () => {
  it('kaikki palvelimen avaimet löytyvät fi- ja en-sanakirjasta samoina kuin protokollapaketissa', () => {
    for (const [k, v] of Object.entries(SRV_FI)) expect(DICTIONARIES.fi[k], k).toBe(v);
    for (const [k, v] of Object.entries(SRV_EN)) expect(DICTIONARIES.en[k], k).toBe(v);
  });
});

describe('palvelimen virheet käännetään', () => {
  const m = { key: 'srv.table.notFound' };

  it('ServerError: msg käännetään nykyiselle kielelle, ilman msg:tä palvelimen teksti', () => {
    setLocale('en', false);
    expect(new ServerError('not_found', 'Pöytää ei löydy', m).message).toBe('Table not found');
    expect(new ServerError('not_found', 'Pöytää ei löydy').message).toBe('Pöytää ei löydy');
    setLocale('fi', false);
    expect(new ServerError('not_found', 'Pöytää ei löydy', m).message).toBe('Pöytää ei löydy');
  });

  it('tuntematon avain -> avain tulee näkyviin vain jos varatekstiä ei ole; parametrit täytetään', () => {
    setLocale('en', false);
    const e = new ServerError('stale_move', 'Vanhentunut siirto: seq 1, nyt 2', { key: 'srv.game.stale', params: { seq: 1, current: 2 } });
    expect(e.message).toBe('Outdated move: seq 1, now 2');
  });

  it('reducer: error, table.banned ja notice-viesti käyttävät msg:tä', () => {
    setLocale('en', false);
    const s = reduceServerMessage(initialState(), { type: 'error', code: 'rate_limited', message: 'Liian monta viestiä', msg: { key: 'srv.ws.rateLimited' } });
    expect(s.errorMessage).toBe('Too many messages');
    const s2 = reduceServerMessage(initialState(), { type: 'error', code: 'internal', message: 'Palvelinvirhe' });
    expect(s2.errorMessage).toBe('Palvelinvirhe');
  });

  it('REST-virhe: error.msg käännetään', async () => {
    setLocale('en', false);
    const f = (async () => new Response(JSON.stringify({ error: { code: 'bad_request', message: 'Token puuttuu', msg: { key: 'srv.auth.tokenMissing' } } }), { status: 400 })) as unknown as typeof fetch;
    await expect(exchangeLogin({ provider: 'supabase', token: 'x' }, '/api', f)).rejects.toThrow('Token is missing');
  });
});

describe('push-rekisteröinnin kieli', () => {
  const sub: PushSubscriptionLike = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'P', auth: 'A' } }) };
  const env: PushEnv = {
    supported: () => true, permission: () => 'granted', requestPermission: async () => 'granted',
    pushManager: async () => ({ getSubscription: async () => sub, subscribe: async () => sub }),
  };
  function fetchSpy() {
    const bodies: Record<string, unknown>[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      if (url.endsWith('/vapid-public-key')) return new Response(JSON.stringify({ publicKey: 'AQID' }));
      bodies.push(JSON.parse(init?.body as string));
      return new Response('{}');
    }) as unknown as typeof fetch;
    return { f, bodies };
  }

  it('lähettää valitun kielen', async () => {
    const { f, bodies } = fetchSpy();
    setLocale('en', false);
    await enableWebPush('tok', { prompt: false, fetchFn: f }, env);
    setLocale('fi', false);
    await enableWebPush('tok', { prompt: false, fetchFn: f }, env);
    expect(bodies.map((b) => b.lang)).toEqual(['en', 'fi']);
  });

  it('kielen vaihtuessa kirjautunut kontrolleri rekisteröi tilauksen uudelleen (ilman promptia); pois-kytkimellä ei', async () => {
    const data = new Map<string, string>();
    const storage: StorageLike = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    const calls: { prompt: boolean }[] = [];
    const c = new AppController({
      storage, location: { protocol: 'http:', host: 'x' },
      login: async (r) => ({ token: 'tok', user: { id: 'u', displayName: r.displayName, avatarId: 'a' } }),
      fetchTicket: async () => 't',
      enablePush: async (_t, o) => (calls.push({ prompt: o.prompt }), 'registered'),
      makeConnection: () => ({ start: () => {}, stop: () => {}, send: () => {}, request: async () => ({}) }),
    });
    setLocale('en', false); // ei kirjautunut -> ei kutsua
    expect(calls).toEqual([]);
    await c.signInAsGuest('Maija', 'x');
    calls.length = 0;
    setLocale('fi', false);
    expect(calls).toEqual([{ prompt: false }]);
    data.set('korttipeli.pushOff', '1');
    setLocale('en', false);
    expect(calls).toHaveLength(1);
  });
});
