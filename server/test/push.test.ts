import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ApnsSender, deepLinkFor, MemoryPushSender, NoopSender, pushSenderFromEnv, turnText } from '../src/push.ts';
import { silentLogger } from '../src/errors.ts';
import { ManualClock } from '../src/clock.ts';

function p8(): { pem: string; publicKey: ReturnType<typeof createPublicKey> } {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, publicKey };
}
const cfg = (pem: string) => ({ keyP8: pem, keyId: 'KEY1234567', teamId: 'TEAM123456', bundleId: 'fi.example.korttipeli' });
const tok = (environment: string | null = 'production') => ({
  userId: 'u1', platform: 'apns' as const, token: 'abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123', environment, createdAt: '2026-01-01T00:00:00Z',
});
const msg = { body: turnText('Paskahousu', 3), deepLink: deepLinkFor('t-1'), tableId: 't-1', kind: 'turn' as const };

describe('ApnsSender', () => {
  it('muodostaa kelvollisen ES256-JWT:n generoidulla avaimella', () => {
    const { pem, publicKey } = p8();
    const s = new ApnsSender(cfg(pem), silentLogger);
    const jwt = s.makeJwt(1_800_000_000);
    const [h, p, sig] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
    expect(JSON.parse(Buffer.from(p, 'base64url').toString())).toEqual({ iss: 'TEAM123456', iat: 1_800_000_000 });
    const raw = Buffer.from(sig, 'base64url');
    expect(raw).toHaveLength(64);
    expect(verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, raw)).toBe(true);
    // välimuisti: sama token 40 min sisällä, uusi sen jälkeen
    expect(s.makeJwt(1_800_000_000 + 600)).toBe(jwt);
    expect(s.makeJwt(1_800_000_000 + 3000)).not.toBe(jwt);
  });

  it('hyväksyy avaimen kirjaimellisilla \\n-merkeillä', () => {
    const { pem } = p8();
    const s = new ApnsSender(cfg(pem.trim().replace(/\n/g, '\\n')), silentLogger);
    expect(s.makeJwt(1).split('.')).toHaveLength(3);
  });

  it('rakentaa pyynnön: host, polku, otsakkeet ja payload (deep link)', () => {
    const s = new ApnsSender(cfg(p8().pem), silentLogger);
    const prod = s.buildRequest(tok('production'), msg);
    expect(prod.host).toBe('api.push.apple.com');
    expect(prod.path).toBe('/3/device/abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abc123');
    expect(prod.headers['apns-topic']).toBe('fi.example.korttipeli');
    expect(prod.headers['apns-push-type']).toBe('alert');
    expect(prod.headers.authorization).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    const body = JSON.parse(prod.body);
    expect(body.aps.alert.body).toBe('Sinun vuorosi – Paskahousu, pöytä 3');
    expect(body.deepLink).toBe('korttipeli://table/t-1');
    expect(s.buildRequest(tok('sandbox'), msg).host).toBe('api.sandbox.push.apple.com');
  });

  it('web push -token ei lähde APNsiin (ei verkkokutsua)', async () => {
    const s = new ApnsSender(cfg(p8().pem), silentLogger);
    expect(await s.send({ ...tok(), platform: 'webpush' }, msg)).toBe('failed');
  });
});

describe('pushSenderFromEnv', () => {
  it('puuttuva konfiguraatio -> NoopSender ja lokirivi', () => {
    const lines: unknown[][] = [];
    const s = pushSenderFromEnv({}, { info: (...a) => lines.push(a), warn() {}, error() {} });
    expect(s).toBeInstanceOf(NoopSender);
    expect(lines.length).toBe(2); // APNs + VAPID
  });
  it('täysi konfiguraatio -> ApnsSender', () => {
    const s = pushSenderFromEnv(
      { APNS_KEY_P8: p8().pem, APNS_KEY_ID: 'K', APNS_TEAM_ID: 'T', APNS_BUNDLE_ID: 'B' }, silentLogger,
    );
    expect(s).toBeInstanceOf(ApnsSender);
  });
  it('MemoryPushSender tallentaa', async () => {
    const m = new MemoryPushSender();
    await m.send(tok(), msg);
    expect(m.sent).toHaveLength(1);
  });
});

describe('ManualClock', () => {
  it('laukaisee ajastimet järjestyksessä ja tukee peruutusta', () => {
    const c = new ManualClock(0);
    const order: number[] = [];
    c.setTimeout(() => order.push(2), 20);
    c.setTimeout(() => order.push(1), 10);
    const h = c.setTimeout(() => order.push(3), 15);
    c.clearTimeout(h);
    c.advance(25);
    expect(order).toEqual([1, 2]);
    expect(c.now()).toBe(25);
  });
});

describe('push-tokenin validointi', () => {
  it('ApnsSender hylkää muun kuin heksatokenin (polkuinjektio)', () => {
    const s = new ApnsSender(cfg(p8().pem), silentLogger);
    expect(() => s.buildRequest({ ...tok(), token: '../../x?y' }, msg)).toThrow();
  });
});
