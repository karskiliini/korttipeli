// Web Push (SPEC 2): RFC 8291 (aes128gcm-sisältösalaus) + RFC 8292 (VAPID, JWT ES256), pelkällä node:cryptolla.
// Tilaus (PushSubscription) tallennetaan push_tokens.token-kenttään kanonisena JSONina {endpoint, keys:{p256dh, auth}}.

import {
  createCipheriv, createECDH, createPrivateKey, createPublicKey, hkdfSync, randomBytes, sign, type KeyObject,
} from 'node:crypto';
import type { PushTokenRow } from './store.ts';
import type { Logger } from './errors.ts';
import type { PushMessage, PushResult, PushSender } from './push.ts';

// ---------- Tilauksen validointi ----------

export interface WebPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export const MAX_ENDPOINT_LENGTH = 512;
export const MAX_WEBPUSH_TOKEN_LENGTH = 1024;

/** Tunnetut push-palvelut (SSRF-esto: palvelin ei koskaan kutsu muita isäntiä). */
const EXACT_HOSTS = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com']);
const HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com'];

export function isAllowedPushHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (EXACT_HOSTS.has(h)) return true;
  return HOST_SUFFIXES.some((s) => h.length > s.length && h.endsWith(s) && /^[a-z0-9.-]+$/.test(h) && !h.includes('..'));
}

/** Palauttaa vain sallitun https-endpointin (ei tunnuksia, portti 443, tunnettu isäntä), muuten null. */
export function validateEndpoint(endpoint: unknown): URL | null {
  if (typeof endpoint !== 'string' || endpoint.length === 0 || endpoint.length > MAX_ENDPOINT_LENGTH) return null;
  let u: URL;
  try {
    u = new URL(endpoint);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port !== '' && u.port !== '443') || u.hash) return null;
  if (!isAllowedPushHost(u.hostname)) return null;
  return u;
}

const B64URL = /^[A-Za-z0-9_-]+$/;

function decodeKey(s: unknown, len: number): Buffer | null {
  if (typeof s !== 'string' || !B64URL.test(s) || s.length > 128) return null;
  const b = Buffer.from(s, 'base64url');
  return b.length === len && b.toString('base64url') === s ? b : null;
}

/** Jäsentää ja validoi tilaus-JSONin (token-merkkijono). Null jos virheellinen. */
export function parseWebPushToken(token: string): WebPushSubscription | null {
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_WEBPUSH_TOKEN_LENGTH) return null;
  let o: unknown;
  try {
    o = JSON.parse(token);
  } catch {
    return null;
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return null;
  const sub = o as { endpoint?: unknown; keys?: unknown };
  if (!validateEndpoint(sub.endpoint)) return null;
  const keys = sub.keys;
  if (typeof keys !== 'object' || keys === null || Array.isArray(keys)) return null;
  const { p256dh, auth } = keys as { p256dh?: unknown; auth?: unknown };
  const pub = decodeKey(p256dh, 65);
  if (!pub || pub[0] !== 0x04 || !decodeKey(auth, 16)) return null;
  // Pisteen on oltava kelvollinen P-256-pisteen (muuten ECDH heittää myöhemmin).
  try {
    createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33, 65).toString('base64url') }, format: 'jwk' });
  } catch {
    return null;
  }
  return { endpoint: sub.endpoint as string, p256dh: p256dh as string, auth: auth as string };
}

/** Kanoninen token-merkkijono (vain tunnetut kentät, vakio järjestys) -> sama laite = sama token. */
export function canonicalWebPushToken(sub: WebPushSubscription): string {
  return JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } });
}

// ---------- RFC 8291 -salaus ----------

const utf8 = (s: string): Buffer => Buffer.from(s, 'utf8');
const hkdf = (ikm: Buffer, salt: Buffer, info: Buffer, len: number): Buffer =>
  Buffer.from(hkdfSync('sha256', ikm, salt, info, len));

export interface EncryptOptions {
  /** Testikäyttöön: kiinteä palvelimen väliaikainen avainpari ja suola (RFC 8291 §5). */
  asPrivateKey?: Buffer;
  salt?: Buffer;
}

/**
 * Salaa viestin vastaanottajan avaimella (aes128gcm, yksi tietue). Palauttaa koko pyynnön rungon:
 * otsake (salt | rs | idlen | keyid=as_public) + salattu tietue.
 */
export function encryptWebPush(plaintext: Buffer, uaPublic: Buffer, authSecret: Buffer, opts: EncryptOptions = {}): Buffer {
  const ecdh = createECDH('prime256v1');
  if (opts.asPrivateKey) ecdh.setPrivateKey(opts.asPrivateKey);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(); // 65 tavua, pakkaamaton
  const salt = opts.salt ?? randomBytes(16);
  const shared = ecdh.computeSecret(uaPublic);

  const ikm = hkdf(shared, authSecret, Buffer.concat([utf8('WebPush: info\0'), uaPublic, asPublic]), 32);
  const cek = hkdf(ikm, salt, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(ikm, salt, utf8('Content-Encoding: nonce\0'), 12);

  const rs = 4096;
  if (plaintext.length > rs - 17) throw new Error('Web Push -viesti liian pitkä'); // 1 delimiter + 16 tag
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([0x02])])), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(16 + 4 + 1);
  salt.copy(header, 0);
  header.writeUInt32BE(rs, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, encrypted]);
}

// ---------- RFC 8292 VAPID ----------

const b64url = (b: Buffer | string): string => Buffer.from(b).toString('base64url');

export interface VapidConfig {
  /** Uncompressed P-256 -julkinen avain, base64url (65 tavua). */
  publicKey: string;
  /** Yksityinen avain d, base64url (32 tavua). */
  privateKey: string;
  /** mailto: tai https: -osoite. */
  subject: string;
}

export function vapidKeyObject(cfg: VapidConfig): KeyObject {
  const pub = decodeKey(cfg.publicKey, 65);
  const d = decodeKey(cfg.privateKey, 32);
  if (!pub || pub[0] !== 0x04 || !d) throw new Error('VAPID-avaimet virheellisiä (base64url, julkinen 65 ja yksityinen 32 tavua)');
  let key: KeyObject;
  try {
    key = createPrivateKey({
      key: { kty: 'EC', crv: 'P-256', d: b64url(d), x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)) },
      format: 'jwk',
    });
  } catch {
    throw new Error('VAPID_PUBLIC_KEY ei vastaa VAPID_PRIVATE_KEY:tä (tai ei ole P-256-avain)');
  }
  if (!/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(cfg.subject)) throw new Error('VAPID_SUBJECT: käytä mailto:- tai https:-osoitetta');
  return key;
}

/** VAPID JWT (ES256, raaka r||s). `aud` = push-palvelun origin; exp ≤ 24 h. */
export function makeVapidJwt(key: KeyObject, aud: string, subject: string, nowSec: number, ttlSec = 12 * 3600): string {
  const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64url(JSON.stringify({ aud, exp: nowSec + ttlSec, sub: subject }));
  const sig = sign('sha256', Buffer.from(`${header}.${payload}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${header}.${payload}.${b64url(sig)}`;
}

// ---------- Lähettäjä ----------

export class WebPushSender implements PushSender {
  private key: KeyObject;
  private cfg: VapidConfig;
  get publicKey(): string {
    return this.cfg.publicKey;
  }
  private logger?: Logger;
  private fetchFn: typeof fetch;
  private nowMs: () => number;
  private jwts = new Map<string, { token: string; exp: number }>();

  constructor(cfg: VapidConfig, logger?: Logger, fetchFn: typeof fetch = fetch, nowMs: () => number = Date.now) {
    this.cfg = cfg;
    this.key = vapidKeyObject(cfg);
    this.logger = logger;
    this.fetchFn = fetchFn;
    this.nowMs = nowMs;
  }

  private jwtFor(aud: string): string {
    const now = Math.floor(this.nowMs() / 1000);
    const c = this.jwts.get(aud);
    if (c && c.exp - now > 3600) return c.token;
    const ttl = 12 * 3600;
    const token = makeVapidJwt(this.key, aud, this.cfg.subject, now, ttl);
    this.jwts.set(aud, { token, exp: now + ttl });
    return token;
  }

  /** Rakentaa pyynnön (ei verkkoa). Heittää, jos tilaus on virheellinen. */
  buildRequest(token: PushTokenRow, m: PushMessage): { url: string; init: RequestInit } {
    const sub = parseWebPushToken(token.token);
    if (!sub) throw new Error('Virheellinen Web Push -tilaus');
    const url = validateEndpoint(sub.endpoint)!; // parseWebPushToken on jo tarkistanut
    const payload = Buffer.from(JSON.stringify({
      title: m.title ?? 'Korttipelit', body: m.body, deepLink: m.deepLink, tableId: m.tableId, kind: m.kind,
    }));
    const body = encryptWebPush(payload, Buffer.from(sub.p256dh, 'base64url'), Buffer.from(sub.auth, 'base64url'));
    return {
      url: url.href,
      init: {
        method: 'POST',
        headers: {
          authorization: `vapid t=${this.jwtFor(url.origin)}, k=${this.cfg.publicKey}`,
          'content-encoding': 'aes128gcm',
          'content-type': 'application/octet-stream',
          ttl: '3600',
          urgency: 'high',
          topic: m.kind === 'turn' ? 'turn' : 'remind', // korvaa saman lajin odottavan ilmoituksen
        },
        body,
        redirect: 'error', // ei seurata uudelleenohjauksia (SSRF)
      },
    };
  }

  async send(token: PushTokenRow, m: PushMessage): Promise<PushResult> {
    if (token.platform !== 'webpush') return 'failed';
    let req: { url: string; init: RequestInit };
    try {
      req = this.buildRequest(token, m);
    } catch (e) {
      this.logger?.warn('Web Push -pyyntö virheellinen', e instanceof Error ? e.message : e);
      return 'invalid';
    }
    try {
      const res = await this.fetchFn(req.url, { ...req.init, signal: AbortSignal.timeout(10_000) });
      if (res.status >= 200 && res.status < 300) return 'sent';
      this.logger?.warn(`Web Push ${res.status}`);
      return res.status === 404 || res.status === 410 ? 'invalid' : 'failed';
    } catch (e) {
      this.logger?.warn('Web Push -lähetys epäonnistui', e instanceof Error ? e.message : e);
      return 'failed';
    }
  }
}

/** Reitittää alustan mukaan; puuttuva lähettäjä = ei lähetystä (kuten NoopSender). */
export class CompositeSender implements PushSender {
  private apns: PushSender;
  private web: PushSender;
  /** Julkinen VAPID-avain (selain tarvitsee sen tilaukseen); null = Web Push pois. */
  readonly vapidPublicKey: string | null;
  constructor(apns: PushSender, web: PushSender, vapidPublicKey: string | null) {
    this.apns = apns;
    this.web = web;
    this.vapidPublicKey = vapidPublicKey;
  }
  send(token: PushTokenRow, message: PushMessage): Promise<PushResult> {
    return (token.platform === 'webpush' ? this.web : this.apns).send(token, message);
  }
  async close(): Promise<void> {
    await this.apns.close?.();
    await this.web.close?.();
  }
}

/** VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT; puuttuessa tai virheellisinä null + lokirivi. */
export function webPushFromEnv(env: NodeJS.ProcessEnv, logger: Logger): WebPushSender | null {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env;
  if (!publicKey || !privateKey || !subject) {
    logger.info('VAPID-asetukset puuttuvat (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT): Web Push poissa käytöstä.');
    return null;
  }
  try {
    return new WebPushSender({ publicKey, privateKey, subject }, logger);
  } catch (e) {
    logger.error('VAPID-asetukset virheellisiä, Web Push poissa käytöstä', e instanceof Error ? e.message : e);
    return null;
  }
}
