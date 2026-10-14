import { createDecipheriv, createECDH, createPublicKey, generateKeyPairSync, hkdfSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  canonicalWebPushToken, CompositeSender, encryptWebPush, isAllowedPushHost, makeVapidJwt, parseWebPushToken,
  vapidKeyObject, WebPushSender, webPushFromEnv,
} from '../src/webpush.ts';
import { MemoryPushSender, NoopSender, pushSenderFromEnv, deepLinkFor, turnText } from '../src/push.ts';
import { silentLogger } from '../src/errors.ts';
import { guest, startServer } from './helpers.ts';

const b = (s: string) => Buffer.from(s, 'base64url');

function newVapid(subject = 'mailto:test@example.com') {
  const e = createECDH('prime256v1');
  e.generateKeys();
  return { publicKey: e.getPublicKey().toString('base64url'), privateKey: Buffer.from(e.getPrivateKey().toString('hex').padStart(64, '0'), 'hex').toString('base64url'), subject };
}
/** Selaimen puoli: tilaus + avaimet vastaanotolle. */
function newSubscription(endpoint = 'https://fcm.googleapis.com/fcm/send/abc:123') {
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  const auth = Buffer.from('0123456789abcdef');
  const sub = { endpoint, keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } };
  return { ua, auth, sub, token: JSON.stringify(sub) };
}
const row = (token: string, platform: 'webpush' | 'apns' = 'webpush') => ({ userId: 'u1', platform, token, environment: null, createdAt: 'x' });
const msg = { body: turnText('Paskahousu', 3), deepLink: deepLinkFor('t-1'), tableId: 't-1', kind: 'turn' as const };

/** Vastaanottajan purku (RFC 8291 §3.4), toteutettu erikseen salauksesta. */
function decrypt(body: Buffer, ua: ReturnType<typeof createECDH>, auth: Buffer): Buffer {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPub = body.subarray(21, 21 + idlen);
  const ct = body.subarray(21 + idlen);
  const shared = ua.computeSecret(asPub);
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub]), 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  expect(plain[plain.length - 1]).toBe(0x02);
  return plain.subarray(0, plain.length - 1);
}

describe('RFC 8291 -salaus', () => {
  it('täsmää RFC 8291 §5:n esimerkkivektoriin', () => {
    const body = encryptWebPush(
      Buffer.from('When I grow up, I want to be a watermelon'),
      b('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'),
      b('BTBZMqHH6r4Tts7J_aSIgg'),
      { asPrivateKey: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt: b('DGv6ra1nlYgDCS1FRnbzlw') },
    );
    expect(body.toString('base64url')).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('vastaanottaja purkaa viestin (satunnaiset avaimet)', () => {
    const { ua, auth } = newSubscription();
    const plain = Buffer.from('Sinun vuorosi – ääkköset ✓');
    const body = encryptWebPush(plain, ua.getPublicKey(), auth);
    expect(decrypt(body, ua, auth).equals(plain)).toBe(true);
    expect(body.readUInt32BE(16)).toBe(4096);
    expect(body[20]).toBe(65);
  });

  it('liian pitkä viesti hylätään', () => {
    const { ua, auth } = newSubscription();
    expect(() => encryptWebPush(Buffer.alloc(4100), ua.getPublicKey(), auth)).toThrow();
  });
});

describe('VAPID', () => {
  it('JWT:n rakenne ja ES256-allekirjoitus tarkistuvat julkisella avaimella', () => {
    const v = newVapid();
    const key = vapidKeyObject(v);
    const jwt = makeVapidJwt(key, 'https://fcm.googleapis.com', v.subject, 1_800_000_000);
    const [h, p, sig] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(Buffer.from(p, 'base64url').toString())).toEqual({
      aud: 'https://fcm.googleapis.com', exp: 1_800_000_000 + 12 * 3600, sub: 'mailto:test@example.com',
    });
    const pub = b(v.publicKey);
    const pubKey = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
    const raw = b(sig);
    expect(raw).toHaveLength(64);
    expect(verify('sha256', Buffer.from(`${h}.${p}`), { key: pubKey, dsaEncoding: 'ieee-p1363' }, raw)).toBe(true);
  });

  it('hylkää virheelliset avaimet ja subjectin', () => {
    const v = newVapid();
    expect(() => vapidKeyObject({ ...v, publicKey: newVapid().publicKey })).toThrow(/vastaa/);
    expect(() => vapidKeyObject({ ...v, privateKey: 'abc' })).toThrow();
    expect(() => vapidKeyObject({ ...v, subject: 'foo' })).toThrow(/VAPID_SUBJECT/);
    expect(() => vapidKeyObject({ ...v, subject: 'https://example.com/contact' })).not.toThrow();
  });

  it('webPushFromEnv: puuttuva/virheellinen -> null, kelvollinen -> WebPushSender', () => {
    const lines: unknown[][] = [];
    const log = { info: (...a: unknown[]) => lines.push(a), warn() {}, error: (...a: unknown[]) => lines.push(a) };
    expect(webPushFromEnv({}, log)).toBeNull();
    expect(webPushFromEnv({ VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y', VAPID_SUBJECT: 'mailto:a@b.fi' }, log)).toBeNull();
    expect(lines).toHaveLength(2);
    const v = newVapid();
    expect(webPushFromEnv({ VAPID_PUBLIC_KEY: v.publicKey, VAPID_PRIVATE_KEY: v.privateKey, VAPID_SUBJECT: v.subject }, log)).toBeInstanceOf(WebPushSender);
  });

  it('pushSenderFromEnv: ilman VAPIDia ei komposiittia, VAPIDilla komposiitti + julkinen avain', () => {
    expect(pushSenderFromEnv({}, silentLogger)).toBeInstanceOf(NoopSender);
    const v = newVapid();
    const s = pushSenderFromEnv({ VAPID_PUBLIC_KEY: v.publicKey, VAPID_PRIVATE_KEY: v.privateKey, VAPID_SUBJECT: v.subject }, silentLogger);
    expect(s).toBeInstanceOf(CompositeSender);
    expect((s as CompositeSender).vapidPublicKey).toBe(v.publicKey);
  });
});

describe('tilauksen validointi ja SSRF-esto', () => {
  const ok = newSubscription();
  it('hyväksyy kelvollisen tilauksen ja kanonisoi', () => {
    const sub = parseWebPushToken(ok.token)!;
    expect(sub.endpoint).toBe(ok.sub.endpoint);
    expect(JSON.parse(canonicalWebPushToken(sub))).toEqual(ok.sub);
    for (const ep of [
      'https://updates.push.services.mozilla.com/wpush/v2/xyz',
      'https://web.push.apple.com/QAbc',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
    ]) expect(parseWebPushToken(JSON.stringify({ ...ok.sub, endpoint: ep }))).not.toBeNull();
  });

  const mk = (patch: Record<string, unknown>) => JSON.stringify({ ...ok.sub, ...patch });
  it.each([
    ['http', 'http://fcm.googleapis.com/x'],
    ['loopback', 'https://127.0.0.1/x'],
    ['localhost', 'https://localhost/x'],
    ['yksityinen IP', 'https://10.0.0.1/x'],
    ['metadata', 'https://169.254.169.254/latest'],
    ['vieras isäntä', 'https://evil.example.com/x'],
    ['jälkiliite ilman pistettä', 'https://evilpush.apple.com.evil.com/x'],
    ['pelkkä suffiksi', 'https://push.apple.com/x'],
    ['samanniminen alidomain', 'https://notpush.apple.com.evil.com/x'],
    ['tunnukset', 'https://user:pw@fcm.googleapis.com/x'],
    ['erikoisportti', 'https://fcm.googleapis.com:8443/x'],
    ['@-huijaus', 'https://fcm.googleapis.com@evil.com/x'],
    ['liian pitkä', 'https://fcm.googleapis.com/' + 'a'.repeat(600)],
    ['ei merkkijono', 42],
  ])('hylkää endpointin: %s', (_n, endpoint) => {
    expect(parseWebPushToken(mk({ endpoint }))).toBeNull();
  });

  it('hylkää virheelliset avaimet ja muodot', () => {
    expect(parseWebPushToken('ei json')).toBeNull();
    expect(parseWebPushToken('[]')).toBeNull();
    expect(parseWebPushToken(mk({ keys: undefined }))).toBeNull();
    expect(parseWebPushToken(mk({ keys: { p256dh: ok.sub.keys.p256dh } }))).toBeNull();
    expect(parseWebPushToken(mk({ keys: { ...ok.sub.keys, auth: 'lyhyt' } }))).toBeNull();
    expect(parseWebPushToken(mk({ keys: { ...ok.sub.keys, p256dh: 'AAAA' } }))).toBeNull();
    expect(parseWebPushToken(mk({ keys: { ...ok.sub.keys, auth: ok.sub.keys.auth + '=' } }))).toBeNull();
    // 65 tavua mutta ei P-256-piste
    expect(parseWebPushToken(mk({ keys: { ...ok.sub.keys, p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url') } }))).toBeNull();
    expect(parseWebPushToken('x'.repeat(2000))).toBeNull();
  });

  it('isAllowedPushHost', () => {
    expect(isAllowedPushHost('FCM.googleapis.com')).toBe(true);
    expect(isAllowedPushHost('api.push.apple.com')).toBe(true);
    expect(isAllowedPushHost('googleapis.com')).toBe(false);
    expect(isAllowedPushHost('evil.com')).toBe(false);
  });
});

describe('WebPushSender', () => {
  function setup(status: number | Error) {
    const v = newVapid();
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (status instanceof Error) throw status;
      return new Response(null, { status });
    }) as unknown as typeof fetch;
    return { sender: new WebPushSender(v, silentLogger, fetchFn, () => 1_800_000_000_000), calls, v };
  }

  it('lähettää salatun, VAPID-allekirjoitetun pyynnön', async () => {
    const { sender, calls, v } = setup(201);
    const s = newSubscription();
    expect(await sender.send(row(s.token), msg)).toBe('sent');
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe(s.sub.endpoint);
    expect(init.redirect).toBe('error');
    const h = init.headers as Record<string, string>;
    expect(h['content-encoding']).toBe('aes128gcm');
    expect(h.ttl).toBe('3600');
    const m = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(h.authorization)!;
    expect(m[2]).toBe(v.publicKey);
    expect(JSON.parse(Buffer.from(m[1].split('.')[1], 'base64url').toString()).aud).toBe('https://fcm.googleapis.com');
    const payload = JSON.parse(decrypt(init.body as Buffer, s.ua, s.auth).toString());
    expect(payload).toEqual({ title: 'Korttipelit', body: 'Sinun vuorosi – Paskahousu, pöytä 3', deepLink: 'korttipeli://table/t-1', tableId: 't-1', kind: 'turn' });
  });

  it('404 ja 410 -> invalid, muut virheet ja verkkovirhe -> failed', async () => {
    const s = newSubscription();
    expect(await setup(410).sender.send(row(s.token), msg)).toBe('invalid');
    expect(await setup(404).sender.send(row(s.token), msg)).toBe('invalid');
    expect(await setup(429).sender.send(row(s.token), msg)).toBe('failed');
    expect(await setup(500).sender.send(row(s.token), msg)).toBe('failed');
    expect(await setup(new TypeError('fetch failed')).sender.send(row(s.token), msg)).toBe('failed');
  });

  it('ei kutsu verkkoa kannan virheelliselle tilaukselle (SSRF puolustus syvyyssuunnassa)', async () => {
    const { sender, calls } = setup(201);
    const bad = JSON.stringify({ ...newSubscription().sub, endpoint: 'https://169.254.169.254/x' });
    expect(await sender.send(row(bad), msg)).toBe('invalid');
    expect(calls).toHaveLength(0);
    expect(await sender.send(row('abc', 'apns'), msg)).toBe('failed');
  });

  it('CompositeSender reitittää alustan mukaan', async () => {
    const apns = new MemoryPushSender();
    const web = new MemoryPushSender();
    const c = new CompositeSender(apns, web, 'k');
    await c.send(row('a', 'apns'), msg);
    await c.send(row('w', 'webpush'), msg);
    expect(apns.sent.map((x) => x.token.token)).toEqual(['a']);
    expect(web.sent.map((x) => x.token.token)).toEqual(['w']);
  });
});

describe('HTTP: /push/vapid-public-key ja /push/register (webpush)', () => {
  const call = (server: { address: { port: number } }, path: string, token: string | null, body?: unknown) =>
    fetch(`http://127.0.0.1:${server.address.port}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it('ilman VAPIDia: avain null ja webpush-rekisteröinti hylätään', async () => {
    const { server } = await startServer();
    try {
      const a = await guest(server, 'Aino');
      expect(await (await call(server, '/push/vapid-public-key', null)).json()).toEqual({ publicKey: null });
      const r = await call(server, '/push/register', a.token, { platform: 'webpush', token: newSubscription().token });
      expect(r.status).toBe(400);
    } finally {
      await server.close();
    }
  });

  it('VAPIDilla: palauttaa avaimen, tallentaa kanonisen tilauksen, hylkää SSRF-yrityksen', async () => {
    const v = newVapid();
    const sender = pushSenderFromEnv({ VAPID_PUBLIC_KEY: v.publicKey, VAPID_PRIVATE_KEY: v.privateKey, VAPID_SUBJECT: v.subject }, silentLogger);
    const { server, store } = await startServer({ pushSender: sender });
    try {
      const a = await guest(server, 'Aino');
      expect(await (await call(server, '/push/vapid-public-key', null)).json()).toEqual({ publicKey: v.publicKey });
      const s = newSubscription();
      const withExtra = JSON.stringify({ ...s.sub, expirationTime: null, extra: 'x' });
      expect((await call(server, '/push/register', a.token, { platform: 'webpush', token: withExtra })).status).toBe(200);
      const rows = await store.getPushTokens(a.user.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].platform).toBe('webpush');
      expect(rows[0].token).toBe(JSON.stringify(s.sub));
      const evil = JSON.stringify({ ...s.sub, endpoint: 'https://127.0.0.1:9999/x' });
      expect((await call(server, '/push/register', a.token, { platform: 'webpush', token: evil })).status).toBe(400);
      expect((await call(server, '/push/register', null, { platform: 'webpush', token: s.token })).status).toBe(401);
    } finally {
      await server.close();
    }
  });
});
