// Web Push -tilaus: lupa, service worker, PushManager.subscribe ja rekisteröinti palvelimelle.
// Selainriippuvuudet (PushEnv) ovat injektoitavissa testejä varten.

import type { RegisterPushRequest, VapidPublicKeyResponse } from '@korttipeli/protocol';

export interface PushSubscriptionLike {
  toJSON(): { endpoint?: string; keys?: Record<string, string> };
}

export interface PushEnv {
  supported(): boolean;
  permission(): NotificationPermission;
  requestPermission(): Promise<NotificationPermission>;
  /** Rekisteröi service workerin ja palauttaa PushManagerin. */
  pushManager(): Promise<{
    getSubscription(): Promise<PushSubscriptionLike | null>;
    subscribe(options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array<ArrayBuffer> }): Promise<PushSubscriptionLike>;
  }>;
}

export type PushOutcome = 'registered' | 'unsupported' | 'disabled' | 'denied' | 'not-asked' | 'error';

export function urlBase64ToBytes(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function fetchVapidPublicKey(base = '/api', fetchFn: typeof fetch = fetch): Promise<string | null> {
  const res = await fetchFn(`${base}/push/vapid-public-key`);
  if (!res.ok) return null;
  const body = (await res.json()) as Partial<VapidPublicKeyResponse>;
  return typeof body.publicKey === 'string' && body.publicKey ? body.publicKey : null;
}

export async function registerSubscription(
  token: string, subscription: PushSubscriptionLike, base = '/api', fetchFn: typeof fetch = fetch,
): Promise<void> {
  const j = subscription.toJSON();
  // Lähetetään vain tarvittavat kentät (ei expirationTimea).
  const body: RegisterPushRequest = {
    platform: 'webpush',
    token: JSON.stringify({ endpoint: j.endpoint, keys: { p256dh: j.keys?.p256dh, auth: j.keys?.auth } }),
  };
  const res = await fetchFn(`${base}/push/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Push-rekisteröinti epäonnistui (${res.status})`);
}

export interface EnablePushOptions {
  /** true = saa kysyä lupaa (käyttäjän toiminnon yhteydessä); false = rekisteröi vain jos lupa on jo annettu. */
  prompt: boolean;
  base?: string;
  fetchFn?: typeof fetch;
}

export async function enableWebPush(token: string, opts: EnablePushOptions, env: PushEnv): Promise<PushOutcome> {
  try {
    if (!env.supported()) return 'unsupported';
    if (env.permission() === 'denied') return 'denied';
    if (env.permission() !== 'granted' && !opts.prompt) return 'not-asked';
    // Älä kysy lupaa, jos palvelin ei tue Web Pushia.
    const key = await fetchVapidPublicKey(opts.base, opts.fetchFn);
    if (!key) return 'disabled';
    if (env.permission() !== 'granted') {
      if ((await env.requestPermission()) !== 'granted') return 'denied';
    }
    const pm = await env.pushManager();
    const sub = (await pm.getSubscription()) ?? (await pm.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(key) }));
    await registerSubscription(token, sub, opts.base, opts.fetchFn);
    return 'registered';
  } catch {
    return 'error';
  }
}

/** Oikea selainympäristö. */
export function browserPushEnv(): PushEnv {
  return {
    supported: () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    permission: () => Notification.permission,
    requestPermission: () => Notification.requestPermission(),
    pushManager: async () => {
      await navigator.serviceWorker.register('/sw.js');
      return (await navigator.serviceWorker.ready).pushManager;
    },
  };
}
