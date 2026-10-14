import { describe, expect, it } from 'vitest';
import { devSeedsFromEnv } from '../src/devseeds.ts';
import { guest, startServer, TestClient } from './helpers.ts';

const SEED = '0000000000000000000000000000000000000000000000000000000000000045';

describe('KP_DEV_SEEDS (vain kehitys)', () => {
  it('oletuksena pois päältä, tuotannossa aina', () => {
    expect(devSeedsFromEnv({})).toBeUndefined();
    expect(devSeedsFromEnv({ KP_DEV_SEEDS: `ristikontra:${SEED}`, NODE_ENV: 'production' })).toBeUndefined();
  });
  it('jäsentää ja hylkää virheellisen siemenen', () => {
    expect(devSeedsFromEnv({ KP_DEV_SEEDS: `ristikontra:${SEED}, paskahousu:xyz` })).toEqual({ ristikontra: SEED });
    expect(devSeedsFromEnv({ KP_DEV_SEEDS: 'ristikontra:xyz' })).toBeUndefined();
  });
});

describe('ristikontran punaisen kurkon demosiemen palvelimella', () => {
  it('paikka 0 saa ♦K+♥K', async () => {
    const { server } = await startServer({ devSeeds: { ristikontra: SEED } });
    try {
      const c = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await c.request({
        type: 'table.create', gameType: 'ristikontra', variantConfig: {}, seats: 4, visibility: 'private', turnTimeoutSec: 0, fillWithBots: true,
      });
      expect(created.type).toBe('ok');
      const v = await c.waitFor((m) => m.type === 'game.view' && m.tableId === created.tableId);
      expect(c.mySeat.get(created.tableId as string)).toBe(0);
      expect(v.view.players[0].hand).toEqual(expect.arrayContaining(['KD', 'KH']));
    } finally {
      await server.close();
    }
  });
});
