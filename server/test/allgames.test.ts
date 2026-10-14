import { describe, expect, it } from 'vitest';
import { GAMES } from '@korttipeli/engine';
import { guest, startServer, TestClient } from './helpers.ts';

describe('botit palvelimen kautta kaikissa peleissä', () => {
  for (const game of GAMES) {
    it(`${game.id}: fillWithBots + yksi bottilogiikalla pelaava ihminen pelaa loppuun`, async () => {
      const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
      try {
        const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
        const seats = Math.min(Math.max(game.minPlayers, 3), game.maxPlayers);
        const created = await ca.request({
          type: 'table.create', gameType: game.id, variantConfig: {}, seats, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
        });
        expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
        const tableId = created.tableId as string;
        const state = await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
        expect(state.table.seats.filter((s: { isBot: boolean }) => s.isBot)).toHaveLength(seats - 1);
        ca.autoplay = true;
        ca.kick(tableId);
        const over = await ca.waitFor((m) => m.type === 'game.over', 30000);
        expect(over.result.summary).toBeTruthy();
      } finally {
        await server.close();
      }
    }, 40000);
  }

  it('paskahousu ruotsalaisella muunnelmalla (pöytä- ja piilokortit): botit pelaavat loppuun', async () => {
    const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await ca.request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { faceDownTableCards: true }, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
      ca.autoplay = true;
      ca.kick(created.tableId as string);
      const over = await ca.waitFor((m) => m.type === 'game.over', 30000);
      expect(over.result.summary).toBeTruthy();
    } finally {
      await server.close();
    }
  }, 40000);

  it('paskahousu ruotsalainen 6 botilla ja kahdella pakalla (twoDecks): botit pelaavat loppuun', async () => {
    const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await ca.request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { faceDownTableCards: true, twoDecks: true }, seats: 6, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
      ca.autoplay = true;
      ca.kick(created.tableId as string);
      const over = await ca.waitFor((m) => m.type === 'game.over', 30000);
      expect(over.result.summary).toBeTruthy();
    } finally {
      await server.close();
    }
  }, 40000);

  it('paskahousu valepaska-muunnelmalla (bluffMode): botit pelaavat loppuun', async () => {
    const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await ca.request({
        type: 'table.create', gameType: 'paskahousu', variantConfig: { bluffMode: 'valepaska' }, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
      ca.autoplay = true;
      ca.kick(created.tableId as string);
      const over = await ca.waitFor((m) => m.type === 'game.over', 30000);
      expect(over.result.summary).toBeTruthy();
    } finally {
      await server.close();
    }
  }, 40000);

  it('kasino rakennuskasino-muunnelmalla: botit pelaavat loppuun', async () => {
    const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await ca.request({
        type: 'table.create', gameType: 'kasino', variantConfig: { buildingCasino: true, targetScore: 21 }, seats: 3, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
      ca.autoplay = true;
      ca.kick(created.tableId as string);
      const over = await ca.waitFor((m) => m.type === 'game.over', 30000);
      expect(over.result.summary).toBeTruthy();
    } finally {
      await server.close();
    }
  }, 40000);

  it('laistokasino pareittain (4 pelaajaa, pisteisiin asti, mökkimuunnelma): botit pelaavat loppuun', async () => {
    const { server } = await startServer({ rateLimitPerSec: 100000, rateBurst: 100000 });
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const created = await ca.request({
        type: 'table.create', gameType: 'laistokasino',
        variantConfig: { partnership: true, endCondition: 'toScore', loseAtScore: 10, mokkiMode: 'onlyOne' },
        seats: 4, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true,
      });
      expect(created, JSON.stringify(created)).toMatchObject({ type: 'ok' });
      await ca.waitFor((m) => m.type === 'table.state' && m.table.status === 'playing');
      ca.autoplay = true;
      ca.kick(created.tableId as string);
      const over = await ca.waitFor((m) => m.type === 'game.over', 30000);
      expect(over.result.summary).toBeTruthy();
      expect(over.result.losers).toHaveLength(2);
    } finally {
      await server.close();
    }
  }, 40000);
});
