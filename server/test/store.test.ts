import { afterEach, describe, expect, it } from 'vitest';
import { DELETED_USER_ID, SqliteStore, type Store, type TableRow, type UserRow } from '../src/store.ts';
import { PgStore } from '../src/pgstore.ts';
import { TokenCipher } from '../src/token-crypto.ts';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openTestPg } from './helpers.ts';

const user = (id: string): UserRow => ({
  id, displayName: `Pelaaja ${id}`, avatarId: 'default', authProvider: 'guest', externalId: null, createdAt: '2026-01-01T00:00:00.000Z',
});
const table = (id: string, by: string): TableRow => ({
  id, gameType: 'ristiseiska', variantConfig: { a: 1 }, seats: 3, visibility: 'public', status: 'waiting',
  createdBy: by, turnTimeoutSec: 0, createdAt: '2026-01-01T00:00:00.000Z',
});

// Sama sopimustestisarja SQLitea ja (jos TEST_DATABASE_URL on asetettu) Postgresia vastaan.
const KEY = randomBytes(32);
const cipher = (key = KEY) => new TokenCipher(key);
interface Backend {
  name: string; enabled: boolean;
  open: (tokenCipher?: TokenCipher) => Promise<Store>;
  /** Raaka refresh_token-sarake (testaa levossa olevaa muotoa) ja sen ylikirjoitus. */
  rawGet: (s: Store, userId: string) => Promise<string>;
  rawSet: (s: Store, userId: string, v: string) => Promise<void>;
}
const backends: Backend[] = [
  {
    name: 'SqliteStore', enabled: true, open: async (tokenCipher) => new SqliteStore(':memory:', { tokenCipher }),
    rawGet: async (s, id) => ((s as any).db.prepare('SELECT refresh_token FROM apple_tokens WHERE user_id = ?').get(id) as any).refresh_token,
    rawSet: async (s, id, v) => { (s as any).db.prepare('UPDATE apple_tokens SET refresh_token = ? WHERE user_id = ?').run(v, id); },
  },
  {
    name: 'PgStore', enabled: !!process.env.TEST_DATABASE_URL, open: (tokenCipher) => openTestPg({ tokenCipher }),
    rawGet: async (s, id) => (await (s as any).pool.query('SELECT refresh_token FROM apple_tokens WHERE user_id = $1', [id])).rows[0].refresh_token,
    rawSet: async (s, id, v) => { await (s as any).pool.query('UPDATE apple_tokens SET refresh_token = $1 WHERE user_id = $2', [v, id]); },
  },
];

for (const backend of backends) describe.skipIf(!backend.enabled)(backend.name, () => {
  const opened: Store[] = [];
  const open = async (tokenCipher?: TokenCipher) => { const s = await backend.open(tokenCipher); opened.push(s); return s; };
  afterEach(async () => { await Promise.all(opened.splice(0).map((s) => s.close())); });

  it('findOrCreateExternalUser on idempotentti', async () => {
    const s = await open();
    const c = (id: string, name: string): UserRow => ({ ...user(id), displayName: name, authProvider: 'supabase', externalId: 'sub-1' });
    const a = await s.findOrCreateExternalUser(c('e1', 'Ensimmäinen'));
    const b = await s.findOrCreateExternalUser(c('e2', 'Toinen'));
    expect(a.id).toBe('e1');
    expect(b.id).toBe('e1');
    expect(b.displayName).toBe('Ensimmäinen');
    const other = await s.findOrCreateExternalUser({ ...c('e3', 'X'), authProvider: 'apple' });
    expect(other.id).toBe('e3');
    expect(await s.getUser('e2')).toBeNull();
  });

  it('käyttäjät ja sessiot', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    expect(await s.getUser('u1')).toMatchObject({ displayName: 'Pelaaja u1' });
    expect(await s.getUser('x')).toBeNull();
    expect(await s.getUsers(['u1', 'x'])).toHaveLength(1);
    await s.createSession({ id: 's1', userId: 'u1', createdAt: 'a', expiresAt: 'b' });
    expect(await s.getSession('s1')).toMatchObject({ userId: 'u1' });
    await s.deleteSession('s1');
    expect(await s.getSession('s1')).toBeNull();
  });

  it('pöydät, paikat, pelit, siirrot ja kaskadipoisto', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    await s.insertTable(table('t1', 'u1'), [0, 1, 2].map((i) => ({ tableId: 't1', index: i, userId: i === 0 ? 'u1' : null, isBot: false })));
    await s.setSeat({ tableId: 't1', index: 1, userId: null, isBot: true });
    const seats = await s.getSeats('t1');
    expect(seats.map((x) => [x.userId, x.isBot])).toEqual([['u1', false], [null, true], [null, false]]);
    expect((await s.getTable('t1'))?.variantConfig).toEqual({ a: 1 });

    await s.updateTableStatus('t1', 'playing');
    expect(await s.listTables(['waiting'])).toHaveLength(0);
    expect(await s.listTables(['playing', 'waiting'])).toHaveLength(1);

    await s.createGame({ id: 'g1', tableId: 't1', seed: 'abc', engineVersion: '1', startedAt: 'x', endedAt: null, result: null });
    await s.appendMove({ gameId: 'g1', seq: 0, seatIndex: 0, payload: { type: 'pass' }, createdAt: 'x' });
    await s.appendMove({ gameId: 'g1', seq: 1, seatIndex: 1, payload: { type: 'play', cards: ['7C'] }, createdAt: 'x' });
    await expect(s.appendMove({ gameId: 'g1', seq: 1, seatIndex: 1, payload: {}, createdAt: 'x' })).rejects.toThrow();
    expect((await s.getMoves('g1')).map((m) => m.payload)).toEqual([{ type: 'pass' }, { type: 'play', cards: ['7C'] }]);
    await s.finishGame('g1', 'y', { winners: [0], losers: [], summary: 'ok' });
    expect((await s.getGamesByTable('t1'))[0]).toMatchObject({ endedAt: 'y', result: { summary: 'ok' } });

    await s.addSpectator('t1', 'u1', 'z');
    await s.addSpectator('t1', 'u1', 'z');
    expect(await s.getSpectators('t1')).toEqual(['u1']);

    await s.deleteTable('t1');
    expect(await s.getSeats('t1')).toEqual([]);
    expect(await s.getMoves('g1')).toEqual([]);
  });

  it('push-tokenit ja ilmoitukset', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    await s.upsertPushToken({ userId: 'u1', platform: 'apns', token: 'tok', environment: 'sandbox', createdAt: 'a' });
    await s.upsertPushToken({ userId: 'u1', platform: 'apns', token: 'tok', environment: 'production', createdAt: 'a' });
    expect(await s.getPushTokens('u1')).toHaveLength(1);
    expect((await s.getPushTokens('u1'))[0].environment).toBe('production');
    await s.addNotification({ id: 'n1', userId: 'u1', gameId: null, kind: 'turn', sentAt: 'a' });
    expect(await s.getNotifications('u1')).toHaveLength(1);
  });

  it('järjestys, JSON-arvot ja null-kentät ovat samat', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    await s.createUser(user('u2'));
    await s.insertTable({ ...table('tb', 'u1'), createdAt: '2026-01-02' }, [{ tableId: 'tb', index: 0, userId: 'u1', isBot: false }]);
    await s.insertTable({ ...table('ta', 'u1'), createdAt: '2026-01-02', spectatorDelayMoves: 7, variantConfig: { n: [1, { x: null }], s: 'ä' } }, []);
    await s.insertTable({ ...table('tc', 'u1'), createdAt: '2026-01-01' }, []);
    expect((await s.listTables(['waiting'])).map((t) => t.id)).toEqual(['tc', 'ta', 'tb']);
    expect(await s.getTable('ta')).toEqual({ ...table('ta', 'u1'), createdAt: '2026-01-02', spectatorDelayMoves: 7, variantConfig: { n: [1, { x: null }], s: 'ä' } });
    expect((await s.getTable('tc'))?.spectatorDelayMoves).toBe(0);
    // pileInspect: puuttuva säilyy puuttuvana (pelin oletus), eksplisiittinen true/false säilyy.
    expect((await s.getTable('tc'))?.pileInspect).toBeUndefined();
    await s.insertTable({ ...table('tp', 'u1'), pileInspect: false }, []);
    await s.insertTable({ ...table('tq', 'u1'), pileInspect: true }, []);
    expect((await s.getTable('tp'))?.pileInspect).toBe(false);
    expect((await s.getTable('tq'))?.pileInspect).toBe(true);
    expect(await s.getUsers([])).toEqual([]);
    expect((await s.getUsers(['u2', 'u1'])).map((u) => u.id).sort()).toEqual(['u1', 'u2']);
    expect(await s.listTables([])).toEqual([]);
    await s.createGame({ id: 'g', tableId: 'tb', seed: 's', engineVersion: '1', startedAt: 'x', endedAt: null, result: null });
    expect((await s.getGamesByTable('tb'))[0]).toEqual({ id: 'g', tableId: 'tb', seed: 's', engineVersion: '1', startedAt: 'x', endedAt: null, result: null });
    await s.addSpectator('tb', 'u2', '2'); await s.addSpectator('tb', 'u1', '1');
    expect(await s.getSpectators('tb')).toEqual(['u1', 'u2']);
    await s.clearSpectators();
    expect(await s.getSpectators('tb')).toEqual([]);
  });

  it('insertTable on atominen ja viiteavaimet pitävät', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    await expect(s.insertTable(table('t1', 'u1'), [
      { tableId: 't1', index: 0, userId: null, isBot: false }, { tableId: 't1', index: 0, userId: null, isBot: false },
    ])).rejects.toThrow();
    expect(await s.getTable('t1')).toBeNull();
    await expect(s.insertTable(table('t2', 'nobody'), [])).rejects.toThrow();
    await expect(s.createSession({ id: 's', userId: 'nobody', createdAt: 'a', expiresAt: 'b' })).rejects.toThrow();
  });

  it('rinnakkaiset appendMove samalla seq:llä: täsmälleen yksi onnistuu', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    await s.insertTable(table('t1', 'u1'), []);
    await s.createGame({ id: 'g1', tableId: 't1', seed: 'a', engineVersion: '1', startedAt: 'x', endedAt: null, result: null });
    const results = await Promise.allSettled(Array.from({ length: 8 }, (_, i) =>
      s.appendMove({ gameId: 'g1', seq: 0, seatIndex: i % 3, payload: { i }, createdAt: 'x' })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await s.getMoves('g1')).toHaveLength(1);
  });

  it('purgeExpiredSessions poistaa vain vanhentuneet', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    const iso = (ms: number) => new Date(ms).toISOString();
    await s.createSession({ id: 'old', userId: 'u1', createdAt: iso(0), expiresAt: iso(1000) });
    await s.createSession({ id: 'edge', userId: 'u1', createdAt: iso(0), expiresAt: iso(2000) });
    await s.createSession({ id: 'new', userId: 'u1', createdAt: iso(0), expiresAt: iso(3000) });
    expect(await s.purgeExpiredSessions(2000)).toBe(2);
    expect(await s.getSession('old')).toBeNull();
    expect(await s.getSession('edge')).toBeNull();
    expect(await s.getSession('new')).not.toBeNull();
    expect(await s.purgeExpiredSessions(2000)).toBe(0);
  });

  it('deleteAccount poistaa henkilökohtaiset tiedot, anonymisoi rivin ja säilyttää pelit', async () => {
    const s = await open();
    const ext: UserRow = { ...user('u1'), authProvider: 'apple', externalId: 'sub-1' };
    await s.createUser(ext);
    await s.createUser(user('u2'));
    await s.createSession({ id: 's1', userId: 'u1', createdAt: 'a', expiresAt: 'b' });
    await s.createSession({ id: 's2', userId: 'u1', createdAt: 'a', expiresAt: 'b' });
    await s.createSession({ id: 's3', userId: 'u2', createdAt: 'a', expiresAt: 'b' });
    await s.upsertPushToken({ userId: 'u1', platform: 'apns', token: 't1', environment: null, createdAt: 'a' });
    await s.upsertPushToken({ userId: 'u1', platform: 'webpush', token: 't2', environment: null, createdAt: 'a' });
    await s.upsertPushToken({ userId: 'u2', platform: 'apns', token: 't3', environment: null, createdAt: 'a' });
    await s.addNotification({ id: 'n1', userId: 'u1', gameId: null, kind: 'turn', sentAt: 'a' });
    await s.insertTable({ ...table('t1', 'u1'), status: 'finished' }, [
      { tableId: 't1', index: 0, userId: 'u1', isBot: false }, { tableId: 't1', index: 1, userId: 'u2', isBot: false },
    ]);
    await s.createGame({ id: 'g1', tableId: 't1', seed: 'abc', engineVersion: '1', startedAt: 'x', endedAt: null, result: null });
    await s.appendMove({ gameId: 'g1', seq: 0, seatIndex: 0, payload: { type: 'pass' }, createdAt: 'x' });
    await s.addSpectator('t1', 'u1', 'z');

    await s.deleteAccount('u1', 'Poistettu pelaaja');

    expect(await s.getSession('s1')).toBeNull();
    expect(await s.getSession('s2')).toBeNull();
    expect(await s.getSession('s3')).not.toBeNull();
    expect(await s.getPushTokens('u1')).toEqual([]);
    expect(await s.getPushTokens('u2')).toHaveLength(1);
    expect(await s.getNotifications('u1')).toEqual([]);
    expect(await s.getSpectators('t1')).toEqual([]);
    expect(await s.getUser('u1')).toMatchObject({ displayName: 'Poistettu pelaaja', authProvider: 'deleted', externalId: null });
    expect((await s.getUser('u2'))?.displayName).toBe('Pelaaja u2');
    // pelit, siirrot ja paikat säilyvät (uusinta toimii)
    expect((await s.getSeats('t1')).map((x) => x.userId)).toEqual(['u1', 'u2']);
    expect(await s.getMoves('g1')).toHaveLength(1);
    // sama ulkoinen tunniste luo nyt uuden käyttäjän
    const again = await s.findOrCreateExternalUser({ ...ext, id: 'u9' });
    expect(again.id).toBe('u9');
    // poisto on idempotentti
    await s.deleteAccount('u1', 'Poistettu pelaaja');
  });

  it('deleteAccount anonymisoi chat-ilmoitusten tunnisteet (ilmoittaja ja ilmoitettu), muut ilmoitukset jäävät', async () => {
    const s = await open();
    for (const id of ['u1', 'u2', 'u3']) await s.createUser(user(id));
    const rep = (id: string, reporterId: string, reportedUserId: string) =>
      s.addReport({ id, reporterId, reportedUserId, tableId: 't1', messageText: 'viesti', reason: 'spam', createdAt: '2026-01-01T00:00:00.000Z' });
    await rep('r1', 'u1', 'u2'); // u1 ilmoittajana
    await rep('r2', 'u2', 'u1'); // u1 ilmoitettuna
    await rep('r3', 'u2', 'u3'); // ei koske u1:tä
    await s.deleteAccount('u1', 'Poistettu pelaaja');
    const byId = Object.fromEntries((await s.getReports()).map((r) => [r.id, r]));
    expect(byId.r1).toMatchObject({ reporterId: DELETED_USER_ID, reportedUserId: 'u2', messageText: 'viesti' });
    expect(byId.r2).toMatchObject({ reporterId: 'u2', reportedUserId: DELETED_USER_ID });
    expect(byId.r3).toMatchObject({ reporterId: 'u2', reportedUserId: 'u3' });
    // kiinteä käyttäjärivi on olemassa eikä siihen voi kirjautua
    expect(await s.getUser(DELETED_USER_ID)).toMatchObject({ authProvider: 'deleted', externalId: null, displayName: 'Poistettu pelaaja' });
    // kahden poistetun käyttäjän ilmoitukset eivät törmää, ja poisto on idempotentti
    await s.deleteAccount('u2', 'Poistettu pelaaja');
    await s.deleteAccount('u2', 'Poistettu pelaaja');
    expect((await s.getReports()).filter((r) => r.reporterId === DELETED_USER_ID || r.reportedUserId === DELETED_USER_ID)).toHaveLength(3);
  });

  it('purgeOldReports poistaa vain katkaisuhetkeä vanhemmat ilmoitukset', async () => {
    const s = await open();
    await s.createUser(user('u1')); await s.createUser(user('u2'));
    const rep = (id: string, createdAt: string) =>
      s.addReport({ id, reporterId: 'u1', reportedUserId: 'u2', tableId: 't1', messageText: 'x', reason: 'spam', createdAt });
    await rep('old', '2026-01-01T00:00:00.000Z');
    await rep('edge', '2026-02-01T00:00:00.000Z');
    await rep('new', '2026-03-01T00:00:00.000Z');
    expect(await s.purgeOldReports('2026-02-01T00:00:00.000Z')).toBe(1);
    expect((await s.getReports()).map((r) => r.id).sort()).toEqual(['edge', 'new']);
    expect(await s.purgeOldReports('2026-02-01T00:00:00.000Z')).toBe(0);
  });

  it('paikan bottihahmo tallentuu ja nollautuu kun paikka ei ole botti', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    await s.insertTable(table('t1', 'u1'), [
      { tableId: 't1', index: 0, userId: 'u1', isBot: false },
      { tableId: 't1', index: 1, userId: null, isBot: true, botAvatarId: 'curie' },
      { tableId: 't1', index: 2, userId: null, isBot: false },
    ]);
    expect((await s.getSeats('t1')).map((x) => x.botAvatarId)).toEqual([null, 'curie', null]);
    await s.setSeat({ tableId: 't1', index: 0, userId: null, isBot: true, botAvatarId: 'tesla' });
    await s.setSeat({ tableId: 't1', index: 1, userId: 'u1', isBot: false, botAvatarId: 'curie' });
    expect((await s.getSeats('t1')).map((x) => x.botAvatarId)).toEqual(['tesla', null, null]);
  });

  it('paikan vacated-lippu tallentuu ja nollautuu seuraavassa setSeatissa', async () => {
    const s = await open();
    await s.createUser(user('u1'));
    await s.insertTable(table('t1', 'u1'), [
      { tableId: 't1', index: 0, userId: 'u1', isBot: false },
      { tableId: 't1', index: 1, userId: null, isBot: false },
    ]);
    expect((await s.getSeats('t1')).map((x) => x.vacated)).toEqual([false, false]);
    await s.setSeat({ tableId: 't1', index: 0, userId: null, isBot: true, botAvatarId: 'tesla', vacated: true });
    expect((await s.getSeats('t1')).map((x) => x.vacated)).toEqual([true, false]);
    await s.setSeat({ tableId: 't1', index: 0, userId: null, isBot: false });
    expect((await s.getSeats('t1')).map((x) => x.vacated)).toEqual([false, false]);
  });

  it('estot: idempotentti lisäys, järjestys, poisto ja tilin poisto siivoaa molemmat suunnat', async () => {
    const s = await open();
    for (const id of ['u1', 'u2', 'u3']) await s.createUser(user(id));
    await s.addBlock('u1', 'u3', '2026-01-01T00:00:02.000Z');
    await s.addBlock('u1', 'u2', '2026-01-01T00:00:01.000Z');
    await s.addBlock('u1', 'u2', '2026-01-01T00:00:09.000Z');
    await s.addBlock('u2', 'u1', '2026-01-01T00:00:03.000Z');
    expect(await s.getBlockedIds('u1')).toEqual(['u2', 'u3']);
    expect(await s.getBlockedIds('u3')).toEqual([]);
    await s.removeBlock('u1', 'u2');
    await s.removeBlock('u1', 'u2');
    expect(await s.getBlockedIds('u1')).toEqual(['u3']);
    await s.deleteAccount('u3', 'Poistettu pelaaja');
    expect(await s.getBlockedIds('u1')).toEqual([]);
    expect(await s.getBlockedIds('u2')).toEqual(['u1']);
  });

  it('pöytäbannit: idempotentti lisäys, järjestys, erillisyys pöydittäin ja poistuvat pöydän mukana', async () => {
    const s = await open();
    for (const id of ['u1', 'u2', 'u3']) await s.createUser(user(id));
    await s.insertTable(table('t1', 'u1'), [{ tableId: 't1', index: 0, userId: 'u1', isBot: false }]);
    await s.insertTable(table('t2', 'u1'), [{ tableId: 't2', index: 0, userId: 'u1', isBot: false }]);
    await s.addTableBan('t1', 'u3', 'u1', '2026-01-01T00:00:02.000Z');
    await s.addTableBan('t1', 'u2', 'u1', '2026-01-01T00:00:01.000Z');
    await s.addTableBan('t1', 'u2', 'u1', '2026-01-01T00:00:09.000Z');
    expect(await s.getTableBans('t1')).toEqual(['u2', 'u3']);
    expect(await s.getTableBans('t2')).toEqual([]);
    await s.deleteTable('t1');
    expect(await s.getTableBans('t1')).toEqual([]);
  });

  it('ilmoitukset tallentuvat järjestyksessä ja säilyvät pöydän ja tilin poiston jälkeen', async () => {
    const s = await open();
    await s.createUser(user('u1')); await s.createUser(user('u2'));
    const rep = (id: string, at: string) => ({ id, reporterId: 'u1', reportedUserId: 'u2', tableId: 'gone', messageText: 'ääkköset ✓', reason: 'offensive', createdAt: at });
    await s.addReport(rep('r2', '2026-01-01T00:00:02.000Z'));
    await s.addReport(rep('r1', '2026-01-01T00:00:01.000Z'));
    expect((await s.getReports()).map((r) => r.id)).toEqual(['r1', 'r2']);
    expect((await s.getReports())[0]).toEqual(rep('r1', '2026-01-01T00:00:01.000Z'));
    await s.deleteAccount('u2', 'Poistettu pelaaja');
    expect(await s.getReports()).toHaveLength(2);
  });

  it('setTableCreator vaihtaa pöydän luojan', async () => {
    const s = await open();
    await s.createUser(user('u1')); await s.createUser(user('u2'));
    await s.insertTable(table('t1', 'u1'), [{ tableId: 't1', index: 0, userId: 'u1', isBot: false }]);
    await s.setTableCreator('t1', 'u2');
    expect((await s.getTable('t1'))!.createdBy).toBe('u2');
  });

  it('push-tokenin siirto toiselle käyttäjälle ja poisto', async () => {
    const s = await open();
    await s.createUser(user('u1')); await s.createUser(user('u2'));
    await s.upsertPushToken({ userId: 'u1', platform: 'apns', token: 'tok', environment: null, createdAt: 'a' });
    await s.upsertPushToken({ userId: 'u2', platform: 'webpush', token: 'tok', environment: null, createdAt: 'b' });
    await s.deletePushTokenFromOthers('tok', 'u2');
    expect(await s.getPushTokens('u1')).toEqual([]);
    expect(await s.getPushTokens('u2')).toEqual([{ userId: 'u2', platform: 'webpush', token: 'tok', environment: null, lang: null, createdAt: 'b' }]);
    await s.deletePushToken('u2', 'tok');
    expect(await s.getPushTokens('u2')).toEqual([]);
  });

  it('Apple-refresh token: tallennus, korvaus ja poisto tilin poistossa', async () => {
    const s = await open();
    await s.createUser(user('u1')); await s.createUser(user('u2'));
    expect(await s.getAppleToken('u1')).toBeNull();
    await s.saveAppleToken('u1', 'fi.example.app', 'r1', 'a');
    await s.saveAppleToken('u2', 'fi.example.app', 'r-other', 'a');
    await s.saveAppleToken('u1', 'fi.example.app', 'r2', 'b');
    expect(await s.getAppleToken('u1')).toEqual({ clientId: 'fi.example.app', refreshToken: 'r2' });
    await s.deleteAccount('u1', 'Poistettu pelaaja');
    expect(await s.getAppleToken('u1')).toBeNull();
    expect(await s.getAppleToken('u2')).toEqual({ clientId: 'fi.example.app', refreshToken: 'r-other' });
  });

  describe('Apple-tokenin salaus levossa', () => {
    it('tallennetaan salattuna (v1:) ja luetaan takaisin; sama token salataan eri tavalla joka kerta', async () => {
      const s = await open(cipher());
      await s.createUser(user('u1'));
      await s.saveAppleToken('u1', 'fi.example.app', 'secret-refresh', 'a');
      const raw = await backend.rawGet(s, 'u1');
      expect(raw.startsWith('v1:')).toBe(true);
      expect(raw).not.toContain('secret-refresh');
      expect(await s.getAppleToken('u1')).toEqual({ clientId: 'fi.example.app', refreshToken: 'secret-refresh' });
      await s.saveAppleToken('u1', 'fi.example.app', 'secret-refresh', 'b');
      expect(await backend.rawGet(s, 'u1')).not.toBe(raw);
    });

    it('vanha selväkielinen rivi luetaan ja salataan seuraavalla kirjoituksella', async () => {
      const s = await open(cipher());
      await s.createUser(user('u1'));
      await s.saveAppleToken('u1', 'fi.example.app', 'x', 'a');
      await backend.rawSet(s, 'u1', 'legacy-plain');
      expect(await s.getAppleToken('u1')).toEqual({ clientId: 'fi.example.app', refreshToken: 'legacy-plain' });
      await s.saveAppleToken('u1', 'fi.example.app', 'legacy-plain', 'b');
      expect((await backend.rawGet(s, 'u1')).startsWith('v1:')).toBe(true);
    });

    it('muokattu data ja toiselle käyttäjälle siirretty rivi heittävät; tilin poisto onnistuu silti', async () => {
      const s = await open(cipher());
      await s.createUser(user('u1')); await s.createUser(user('u2'));
      await s.saveAppleToken('u1', 'fi.example.app', 'r1', 'a');
      await s.saveAppleToken('u2', 'fi.example.app', 'r2', 'a');
      const good = await backend.rawGet(s, 'u1');
      // muokattu data
      const buf = Buffer.from(good.slice(3), 'base64'); buf[buf.length - 1] ^= 1;
      await backend.rawSet(s, 'u1', 'v1:' + buf.toString('base64'));
      await expect(s.getAppleToken('u1')).rejects.toThrow();
      // rivi siirretty toiselle käyttäjälle (AAD ei täsmää)
      await backend.rawSet(s, 'u1', await backend.rawGet(s, 'u2'));
      await expect(s.getAppleToken('u1')).rejects.toThrow();
      await s.deleteAccount('u1', 'Poistettu pelaaja');
      expect(await s.getAppleToken('u1')).toBeNull();
      expect(await s.getAppleToken('u2')).toEqual({ clientId: 'fi.example.app', refreshToken: 'r2' });
    });

    it('salattu rivi ilman salainta tai väärällä avaimella heittää', async () => {
      const s = await open(cipher());
      await s.createUser(user('u1'));
      await s.saveAppleToken('u1', 'fi.example.app', 'r1', 'a');
      const enc = await backend.rawGet(s, 'u1');
      const noKey = await open();
      await noKey.createUser(user('u1'));
      await noKey.saveAppleToken('u1', 'fi.example.app', 'x', 'a');
      await backend.rawSet(noKey, 'u1', enc);
      await expect(noKey.getAppleToken('u1')).rejects.toThrow();
      const wrong = await open(cipher(randomBytes(32)));
      await wrong.createUser(user('u1'));
      await wrong.saveAppleToken('u1', 'fi.example.app', 'x', 'a');
      await backend.rawSet(wrong, 'u1', enc);
      await expect(wrong.getAppleToken('u1')).rejects.toThrow();
    });
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('PgStore-migraatio', () => {
  it('on idempotentti ja kestää rinnakkaiset käynnistykset', async () => {
    const schema = `t_mig_${Date.now()}`;
    const url = process.env.TEST_DATABASE_URL!;
    const stores = await Promise.all([1, 2, 3].map(() => PgStore.open(url, { schema })));
    await stores[0].createUser(user('u1'));
    const again = await PgStore.open(url, { schema, dropSchemaOnClose: true });
    expect((await again.getUser('u1'))?.id).toBe('u1');
    await Promise.all(stores.map((s) => s.close()));
    await again.close();
  });
});

describe('SqliteStore: vanhan kannan Apple-tokenit salataan avattaessa', () => {
  it('selväkielinen rivi salataan migraatiossa, salattu jää koskematta, luku toimii', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-tok-'));
    try {
      const path = join(dir, 'a.sqlite');
      const old = new SqliteStore(path); // ei salainta = vanha toimintatapa
      await old.createUser(user('u1'));
      await old.saveAppleToken('u1', 'c', 'plain-1', 'a');
      await old.close();
      const c = cipher();
      const s1 = new SqliteStore(path, { tokenCipher: c });
      const raw1 = ((s1 as any).db.prepare('SELECT refresh_token FROM apple_tokens').get() as any).refresh_token as string;
      expect(raw1.startsWith('v1:')).toBe(true);
      expect(raw1).not.toContain('plain-1');
      expect(await s1.getAppleToken('u1')).toEqual({ clientId: 'c', refreshToken: 'plain-1' });
      await s1.close();
      const s2 = new SqliteStore(path, { tokenCipher: c }); // idempotentti
      expect(((s2 as any).db.prepare('SELECT refresh_token FROM apple_tokens').get() as any).refresh_token).toBe(raw1);
      await s2.close();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('PgStore: vanhan kannan Apple-tokenit salataan avattaessa', () => {
  it('selväkielinen rivi salataan migraatiossa', async () => {
    const schema = `t_tok_${Date.now()}`;
    const url = process.env.TEST_DATABASE_URL!;
    const old = await PgStore.open(url, { schema });
    await old.createUser(user('u1'));
    await old.saveAppleToken('u1', 'c', 'plain-1', 'a');
    await old.close();
    const s = await PgStore.open(url, { schema, dropSchemaOnClose: true, tokenCipher: cipher() });
    const raw = (await (s as any).pool.query('SELECT refresh_token FROM apple_tokens')).rows[0].refresh_token as string;
    expect(raw.startsWith('v1:')).toBe(true);
    expect(await s.getAppleToken('u1')).toEqual({ clientId: 'c', refreshToken: 'plain-1' });
    await s.close();
  });
});

describe('SqliteStore: vanha kanta saa kiinteän poistetun käyttäjän rivin avattaessa', () => {
  it('rivi lisätään migraatiossa, idempotentisti, ja olemassa olevat ilmoitukset säilyvät', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-del-'));
    try {
      const path = join(dir, 'a.sqlite');
      const old = new SqliteStore(path);
      await old.createUser(user('u1')); await old.createUser(user('u2'));
      await old.addReport({ id: 'r1', reporterId: 'u1', reportedUserId: 'u2', tableId: 't', messageText: 'x', reason: 'spam', createdAt: 'a' });
      // simuloi vanhaa kantaa: rivi puuttuu
      (old as any).db.prepare('DELETE FROM users WHERE id = ?').run(DELETED_USER_ID);
      expect(await old.getUser(DELETED_USER_ID)).toBeNull();
      await old.close();
      for (let i = 0; i < 2; i++) {
        const s = new SqliteStore(path);
        expect(await s.getUser(DELETED_USER_ID)).toMatchObject({ authProvider: 'deleted', displayName: 'Poistettu pelaaja' });
        await s.deleteAccount('u1', 'Poistettu pelaaja');
        expect((await s.getReports())[0].reporterId).toBe(DELETED_USER_ID);
        await s.close();
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('PgStore: vanha kanta saa kiinteän poistetun käyttäjän rivin avattaessa', () => {
  it('rivi lisätään migraatiossa', async () => {
    const schema = `t_del_${Date.now()}`;
    const url = process.env.TEST_DATABASE_URL!;
    const old = await PgStore.open(url, { schema });
    await (old as any).pool.query('DELETE FROM users WHERE id = $1', [DELETED_USER_ID]);
    await old.close();
    const s = await PgStore.open(url, { schema, dropSchemaOnClose: true });
    expect(await s.getUser(DELETED_USER_ID)).toMatchObject({ authProvider: 'deleted' });
    await s.close();
  });
});
