import { describe, expect, it } from 'vitest';
import { SqliteStore, type TableRow, type UserRow } from '../src/store.ts';

const user = (id: string): UserRow => ({
  id, displayName: `Pelaaja ${id}`, avatarId: 'default', authProvider: 'guest', externalId: null, createdAt: '2026-01-01T00:00:00.000Z',
});
const table = (id: string, by: string): TableRow => ({
  id, gameType: 'ristiseiska', variantConfig: { a: 1 }, seats: 3, visibility: 'public', status: 'waiting',
  createdBy: by, turnTimeoutSec: 0, createdAt: '2026-01-01T00:00:00.000Z',
});

describe('SqliteStore', () => {
  it('käyttäjät ja sessiot', async () => {
    const s = new SqliteStore(':memory:');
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
    const s = new SqliteStore(':memory:');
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
    const s = new SqliteStore(':memory:');
    await s.createUser(user('u1'));
    await s.upsertPushToken({ userId: 'u1', platform: 'apns', token: 'tok', environment: 'sandbox', createdAt: 'a' });
    await s.upsertPushToken({ userId: 'u1', platform: 'apns', token: 'tok', environment: 'production', createdAt: 'a' });
    expect(await s.getPushTokens('u1')).toHaveLength(1);
    expect((await s.getPushTokens('u1'))[0].environment).toBe('production');
    await s.addNotification({ id: 'n1', userId: 'u1', gameId: null, kind: 'turn', sentAt: 'a' });
    expect(await s.getNotifications('u1')).toHaveLength(1);
  });
});
