// Palvelimen tekstit kahdella kielellä: srv.*-katalogi, rakenteiset virheet (WS + REST), push-kieli ja migraatio.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { renderSrv, SRV_EN, SRV_FI, srv } from '@korttipeli/protocol';
import { ManualClock } from '../src/clock.ts';
import { MemoryPushSender, pushText, turnText } from '../src/push.ts';
import { SqliteStore } from '../src/store.ts';
import { guest, startServer, TestClient, until } from './helpers.ts';

const params = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const PUSH_TOKEN = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

describe('srv.*-katalogi', () => {
  it('fi ja en sisältävät samat avaimet ja samat parametrit', () => {
    expect(Object.keys(SRV_EN).sort()).toEqual(Object.keys(SRV_FI).sort());
    for (const k of Object.keys(SRV_FI)) {
      expect(k.startsWith('srv.')).toBe(true);
      expect(params(SRV_EN[k]), k).toEqual(params(SRV_FI[k]));
      expect(SRV_EN[k], k).not.toBe('');
    }
  });

  it('renderSrv täyttää parametrit ja puuttuva avain palautuu avaimena', () => {
    expect(renderSrv(srv('game.stale', { seq: 3, current: 5 }), 'fi')).toBe('Vanhentunut siirto: seq 3, nyt 5');
    expect(renderSrv(srv('game.stale', { seq: 3, current: 5 }), 'en')).toBe('Outdated move: seq 3, now 5');
    expect(renderSrv(srv('ei.ole'), 'en')).toBe('srv.ei.ole');
  });

  it('push-tekstit molemmilla kielillä', () => {
    expect(turnText('Kasino', 4)).toBe('Sinun vuorosi – Kasino, pöytä 4');
    expect(turnText('Casino', 4, 'en')).toBe('Your turn – Casino, table 4');
    expect(pushText('turn_reminder', 'Casino', 4, 'en')).toBe('Your turn is waiting – Casino, table 4');
    expect(pushText('turn_reminder', 'Kasino', 4)).toBe('Vuorosi odottaa – Kasino, pöytä 4');
  });
});

describe('rakenteiset virheet', () => {
  it('WS: error-viestissä suomenkielinen message ja msg-avain', async () => {
    const { server } = await startServer();
    try {
      const a = await guest(server, 'Aino');
      const c = await TestClient.connect(server, a.token);
      const r = await c.request({ type: 'table.join', tableId: 'ei-ole' });
      expect(r.type).toBe('error');
      expect(r.code).toBe('not_found');
      expect(r.message).toBe('Pöytää ei löydy');
      expect(r.msg).toEqual({ key: 'srv.table.notFound' });
      expect(renderSrv(r.msg, 'en')).toBe('Table not found');
      // parametrillinen
      const bad = await c.request({ ...{ type: 'table.create', variantConfig: {}, seats: 2, visibility: 'public', turnTimeoutSec: 0 }, gameType: 'olematon' });
      expect(bad.msg).toEqual({ key: 'srv.table.unknownGame', params: { game: 'olematon' } });
      expect(bad.message).toBe('Tuntematon peli: olematon');
      await c.close();
    } finally {
      await server.close();
    }
  });

  it('REST: error.msg mukana, ja viallinen kieli push-rekisteröinnissä hylätään', async () => {
    const { server } = await startServer();
    try {
      const base = `http://127.0.0.1:${server.address.port}`;
      const r = await fetch(`${base}/push/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      expect(r.status).toBe(401);
      const body = (await r.json()) as { error: { message: string; msg: { key: string } } };
      expect(body.error.message).toBe('Kirjautuminen vaaditaan');
      expect(body.error.msg.key).toBe('srv.auth.required');
      const a = await guest(server, 'Aino');
      const bad = await fetch(`${base}/push/register`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${a.token}` },
        body: JSON.stringify({ platform: 'apns', token: PUSH_TOKEN, lang: 'sv' }),
      });
      expect(bad.status).toBe(400);
      expect(((await bad.json()) as { error: { msg: { key: string } } }).error.msg.key).toBe('srv.push.badLang');
    } finally {
      await server.close();
    }
  });

  it('table.notice sisältää msg-avaimen', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock });
    try {
      const a = await guest(server, 'Aino');
      const ca = await TestClient.connect(server, a.token);
      await ca.request({ type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 60, fillWithBots: true });
      await until(() => ca.messages.some((m) => m.type === 'game.view' && m.turn.deadline !== null), 5000);
      clock.advance(30_000);
      const n = await ca.waitFor((m) => m.type === 'table.notice' && m.kind === 'turn_reminder');
      expect(n.message).toBe('Vuoroaikaa on jäljellä puolet.');
      expect(n.msg).toEqual({ key: 'srv.notice.turnReminder' });
      await ca.close();
    } finally {
      await server.close();
    }
  });
});

describe('push-ilmoituksen kieli', () => {
  async function run(lang: 'fi' | 'en' | undefined): Promise<string> {
    const push = new MemoryPushSender();
    const { server } = await startServer({ clock: new ManualClock(), pushSender: push });
    try {
      const a = await guest(server, 'Aino');
      const b = await guest(server, 'Beda');
      const reg = await fetch(`http://127.0.0.1:${server.address.port}/push/register`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${a.token}` },
        body: JSON.stringify({ platform: 'apns', token: PUSH_TOKEN, environment: 'sandbox', ...(lang ? { lang } : {}) }),
      });
      expect(reg.status).toBe(200);
      const ca = await TestClient.connect(server, a.token);
      const cb = await TestClient.connect(server, b.token);
      const tableId = (await cb.request({ type: 'table.create', gameType: 'kasino', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 60, fillWithBots: false })).tableId as string;
      await ca.request({ type: 'table.join', tableId });
      await ca.close();
      await cb.request({ type: 'table.addBot', tableId });
      cb.autoplay = true;
      cb.kick(tableId);
      await until(() => push.sent.length >= 1, 5000, 'push');
      await cb.close();
      return push.sent[0].message.body;
    } finally {
      await server.close();
    }
  }

  it('englanti: teksti ja pelin nimi englanniksi', async () => {
    expect(await run('en')).toMatch(/^Your turn – Casino, table \d+$/);
  });
  it('suomi ja oletus (ei kieltä): suomeksi', async () => {
    expect(await run('fi')).toMatch(/^Sinun vuorosi – Kasino, pöytä \d+$/);
    expect(await run(undefined)).toMatch(/^Sinun vuorosi – Kasino, pöytä \d+$/);
  });
});

describe('push_tokens.lang tallennus ja migraatio', () => {
  const row = (lang?: 'fi' | 'en' | null) => ({ userId: 'u1', platform: 'apns' as const, token: 'tok', environment: null, ...(lang !== undefined ? { lang } : {}), createdAt: 'a' });

  it('tallentuu, päivittyy ja säilyy kun uudelleenrekisteröinti ei anna kieltä', async () => {
    const s = new SqliteStore(':memory:');
    await s.createUser({ id: 'u1', displayName: 'A', avatarId: 'napoleon', authProvider: 'guest', externalId: null, createdAt: 'x' });
    await s.upsertPushToken(row('en'));
    expect((await s.getPushTokens('u1'))[0].lang).toBe('en');
    await s.upsertPushToken(row(undefined));
    expect((await s.getPushTokens('u1'))[0].lang).toBe('en');
    await s.upsertPushToken(row('fi'));
    expect((await s.getPushTokens('u1'))[0].lang).toBe('fi');
    await s.close();
  });

  it('vanha kanta ilman lang-saraketta migroituu (rivit säilyvät, kieli null) ja migraatio on idempotentti', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-'));
    const path = join(dir, 'old.sqlite');
    try {
      const db = new DatabaseSync(path);
      db.exec(readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8').replace(/ {2}lang +TEXT,.*\n/, ''));
      expect((db.prepare('PRAGMA table_info(push_tokens)').all() as { name: string }[]).some((c) => c.name === 'lang')).toBe(false);
      db.exec("INSERT INTO users (id, display_name, avatar_id, auth_provider, created_at) VALUES ('u1','A','napoleon','guest','x')");
      db.exec("INSERT INTO push_tokens (user_id, platform, token, environment, created_at) VALUES ('u1','apns','old',NULL,'a')");
      db.close();
      const s = new SqliteStore(path);
      expect(await s.getPushTokens('u1')).toEqual([{ userId: 'u1', platform: 'apns', token: 'old', environment: null, lang: null, createdAt: 'a' }]);
      await s.upsertPushToken({ ...row('en'), token: 'old' });
      expect((await s.getPushTokens('u1'))[0].lang).toBe('en');
      await s.close();
      const again = new SqliteStore(path);
      expect((await again.getPushTokens('u1'))[0].lang).toBe('en');
      await again.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
