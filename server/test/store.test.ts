import { afterEach, describe, expect, it } from 'vitest';
import { SqliteStore, type Store, type TableRow, type UserRow } from '../src/store.ts';
import { PgStore } from '../src/pgstore.ts';
import { openTestPg } from './helpers.ts';

const user = (id: string): UserRow => ({
  id, displayName: `Pelaaja ${id}`, avatarId: 'default', authProvider: 'guest', externalId: null, createdAt: '2026-01-01T00:00:00.000Z',
});
const table = (id: string, by: string): TableRow => ({
  id, gameType: 'ristiseiska', variantConfig: { a: 1 }, seats: 3, visibility: 'public', status: 'waiting',
  createdBy: by, turnTimeoutSec: 0, createdAt: '2026-01-01T00:00:00.000Z',
});

// Sama sopimustestisarja SQLitea ja (jos TEST_DATABASE_URL on asetettu) Postgresia vastaan.
const backends: { name: string; open: () => Promise<Store>; enabled: boolean }[] = [
  { name: 'SqliteStore', open: async () => new SqliteStore(':memory:'), enabled: true },
  { name: 'PgStore', open: openTestPg, enabled: !!process.env.TEST_DATABASE_URL },
];

for (const backend of backends) describe.skipIf(!backend.enabled)(backend.name, () => {
  const opened: Store[] = [];
  const open = async () => { const s = await backend.open(); opened.push(s); return s; };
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
    expect(await s.getPushTokens('u2')).toEqual([{ userId: 'u2', platform: 'webpush', token: 'tok', environment: null, createdAt: 'b' }]);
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
