// Push-ilmoitukset (SPEC 2.5). PushSender-rajapinta; ApnsSender (token-pohjainen .p8, JWT ES256 + HTTP/2),
// NoopSender (ei konfiguraatiota) ja MemorySender testeihin. Web Push (VAPID): webpush.ts.

import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import { connect as http2Connect, type ClientHttp2Session } from 'node:http2';
import { renderSrv, srv, type MsgLang, type PushPayloadFields } from '@korttipeli/protocol';
import type { PushTokenRow } from './store.ts';
import type { Logger } from './errors.ts';
import { CompositeSender, webPushFromEnv } from './webpush.ts';

export interface PushMessage extends PushPayloadFields {
  title?: string;
  body: string;
}

/** 'invalid' = token ei kelpaa enää (poistetaan), 'failed' = väliaikainen virhe. */
export type PushResult = 'sent' | 'invalid' | 'failed';

export interface PushSender {
  send(token: PushTokenRow, message: PushMessage): Promise<PushResult>;
  close?(): Promise<void>;
}

export function deepLinkFor(tableId: string): string {
  return `korttipeli://table/${tableId}`;
}

export function turnText(gameName: string, tableNumber: number, lang: MsgLang = 'fi'): string {
  return renderSrv(srv('push.turn', { game: gameName, n: tableNumber }), lang);
}

export function reminderText(gameName: string, tableNumber: number, lang: MsgLang = 'fi'): string {
  return renderSrv(srv('push.reminder', { game: gameName, n: tableNumber }), lang);
}

export function pushText(kind: 'turn' | 'turn_reminder', gameName: string, tableNumber: number, lang: MsgLang = 'fi'): string {
  return kind === 'turn' ? turnText(gameName, tableNumber, lang) : reminderText(gameName, tableNumber, lang);
}

export class NoopSender implements PushSender {
  async send(): Promise<PushResult> {
    return 'sent';
  }
}

export interface SentPush {
  token: PushTokenRow;
  message: PushMessage;
}

/** Tallentaa lähetykset muistiin (testit). */
export class MemoryPushSender implements PushSender {
  sent: SentPush[] = [];
  /** Palautettava tulos (testaa virhepolkuja). */
  result: PushResult = 'sent';
  async send(token: PushTokenRow, message: PushMessage): Promise<PushResult> {
    this.sent.push({ token, message });
    return this.result;
  }
}

// ---------- APNs ----------

export interface ApnsConfig {
  /** .p8-avaimen PEM-sisältö (PKCS#8). Kirjaimelliset "\n"-merkit hyväksytään. */
  keyP8: string;
  keyId: string;
  teamId: string;
  bundleId: string;
}

export interface ApnsRequest {
  host: string;
  path: string;
  headers: Record<string, string>;
  body: string;
}

const b64url = (b: Buffer | string): string => Buffer.from(b).toString('base64url');

export class ApnsSender implements PushSender {
  private key: KeyObject;
  private jwt: { token: string; iat: number } | null = null;
  private sessions = new Map<string, ClientHttp2Session>();
  private cfg: ApnsConfig;
  private logger?: Logger;
  private nowMs: () => number;

  constructor(cfg: ApnsConfig, logger?: Logger, nowMs: () => number = Date.now) {
    this.cfg = cfg;
    this.logger = logger;
    this.nowMs = nowMs;
    this.key = createPrivateKey(cfg.keyP8.includes('\\n') ? cfg.keyP8.replace(/\\n/g, '\n') : cfg.keyP8);
  }

  /** Provider-JWT (ES256, raaka r||s -allekirjoitus). APNs vaatii uusimisen 20–60 min välein; välimuisti 40 min. */
  makeJwt(nowSec: number = Math.floor(this.nowMs() / 1000)): string {
    if (this.jwt && nowSec - this.jwt.iat < 40 * 60) return this.jwt.token;
    const header = b64url(JSON.stringify({ alg: 'ES256', kid: this.cfg.keyId }));
    const payload = b64url(JSON.stringify({ iss: this.cfg.teamId, iat: nowSec }));
    const sig = sign('sha256', Buffer.from(`${header}.${payload}`), { key: this.key, dsaEncoding: 'ieee-p1363' });
    const token = `${header}.${payload}.${b64url(sig)}`;
    this.jwt = { token, iat: nowSec };
    return token;
  }

  buildRequest(token: PushTokenRow, m: PushMessage): ApnsRequest {
    // Puolustus syvyyssuunnassa: rekisteröinti validoi jo, mutta kannassa voi olla vanhoja rivejä.
    if (!/^[0-9a-fA-F]{64,200}$/.test(token.token)) throw new Error('Virheellinen APNs-token');
    const sandbox = token.environment === 'sandbox';
    const body = JSON.stringify({
      aps: {
        alert: m.title ? { title: m.title, body: m.body } : { body: m.body },
        sound: 'default',
        'thread-id': m.tableId,
      },
      deepLink: m.deepLink,
      tableId: m.tableId,
      kind: m.kind,
    });
    return {
      host: sandbox ? 'api.sandbox.push.apple.com' : 'api.push.apple.com',
      path: `/3/device/${token.token}`,
      headers: {
        ':method': 'POST',
        ':path': `/3/device/${token.token}`,
        authorization: `bearer ${this.makeJwt()}`,
        'apns-topic': this.cfg.bundleId,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(body)),
      },
      body,
    };
  }

  private session(host: string): ClientHttp2Session {
    let s = this.sessions.get(host);
    if (!s || s.closed || s.destroyed) {
      s = http2Connect(`https://${host}`);
      s.on('error', (e) => this.logger?.warn('APNs-yhteysvirhe', e.message));
      s.on('close', () => this.sessions.delete(host));
      s.unref();
      this.sessions.set(host, s);
    }
    return s;
  }

  send(token: PushTokenRow, m: PushMessage): Promise<PushResult> {
    if (token.platform !== 'apns') return Promise.resolve('failed'); // Web Push: WebPushSender
    const req = this.buildRequest(token, m);
    return new Promise((resolve) => {
      try {
        const stream = this.session(req.host).request(req.headers);
        let status = 0;
        let data = '';
        const timer = setTimeout(() => {
          stream.close();
          resolve('failed');
        }, 10_000);
        timer.unref();
        stream.on('response', (h) => (status = Number(h[':status'])));
        stream.setEncoding('utf8');
        stream.on('data', (c: string) => (data += c));
        stream.on('error', () => {
          clearTimeout(timer);
          resolve('failed');
        });
        stream.on('end', () => {
          clearTimeout(timer);
          if (status === 200) return resolve('sent');
          this.logger?.warn(`APNs ${status}: ${data}`);
          resolve(status === 410 || (status === 400 && /BadDeviceToken|DeviceTokenNotForTopic/.test(data)) ? 'invalid' : 'failed');
        });
        stream.end(req.body);
      } catch (e) {
        this.logger?.warn('APNs-lähetys epäonnistui', e);
        resolve('failed');
      }
    });
  }

  async close(): Promise<void> {
    for (const s of this.sessions.values()) s.close();
    this.sessions.clear();
  }
}

/** APNs-lähettäjä env:stä (APNS_KEY_P8 / APNS_KEY_ID / APNS_TEAM_ID / APNS_BUNDLE_ID); puuttuessa NoopSender + lokirivi. */
function apnsSenderFromEnv(env: NodeJS.ProcessEnv, logger: Logger): PushSender {
  const { APNS_KEY_P8: keyP8, APNS_KEY_ID: keyId, APNS_TEAM_ID: teamId, APNS_BUNDLE_ID: bundleId } = env;
  if (!keyP8 || !keyId || !teamId || !bundleId) {
    logger.info('APNs-asetukset puuttuvat (APNS_KEY_P8, APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID): push-ilmoituksia ei lähetetä.');
    return new NoopSender();
  }
  try {
    return new ApnsSender({ keyP8, keyId, teamId, bundleId }, logger);
  } catch (e) {
    logger.error('APNs-avain virheellinen, push poissa käytöstä', e);
    return new NoopSender();
  }
}

/** APNs (APNS_*) ja Web Push (VAPID_*). Kumpikin puuttuessaan pois käytöstä; ilman VAPIDia palautuu pelkkä APNs-lähettäjä. */
export function pushSenderFromEnv(env: NodeJS.ProcessEnv, logger: Logger): PushSender {
  const apns = apnsSenderFromEnv(env, logger);
  const web = webPushFromEnv(env, logger);
  return web ? new CompositeSender(apns, web, web.publicKey) : apns;
}
