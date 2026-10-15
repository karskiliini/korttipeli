import { describe, expect, it } from 'vitest';
import { ManualClock } from '../src/clock.ts';
import { MemoryPushSender } from '../src/push.ts';
import { guest, startServer, TestClient, until, type Msg } from './helpers.ts';

const CREATE = {
  type: 'table.create', gameType: 'ristiseiska', variantConfig: {}, seats: 3, visibility: 'public', turnTimeoutSec: 60, fillWithBots: true,
};

const notices = (c: TestClient, kind: string) => c.messages.filter((m) => m.type === 'table.notice' && m.kind === kind);
const humanTurnViews = (c: TestClient) => c.messages.filter((m) => m.type === 'game.view' && m.turn.deadline !== null);

describe('vuoroaikaraja', () => {
  it('asettaa deadlinen, muistuttaa puolivälissä ja pelaa aikarajan umpeuduttua bottilogiikalla', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock });
    try {
      const a = await guest(server, 'Aino');
      const ca = await TestClient.connect(server, a.token);
      const created = await ca.request(CREATE);
      expect(created.type).toBe('ok');
      await until(() => humanTurnViews(ca).length > 0, 5000, 'ihmisen vuoro');
      const v = humanTurnViews(ca).at(-1)!;
      expect(v.turn.activeSeats).toContain(0);
      expect(Date.parse(v.turn.deadline)).toBe(clock.now() + 60_000);

      clock.advance(30_000);
      await until(() => notices(ca, 'turn_reminder').length === 1, 3000, 'muistutus');
      expect(notices(ca, 'turn_timeout')).toHaveLength(0);

      clock.advance(30_000);
      await until(() => notices(ca, 'turn_timeout').length === 1, 3000, 'aikakatkaisu');
      // botti pelasi A:n puolesta -> seq kasvoi
      await until(() => (ca.lastView(created.tableId)?.seq ?? 0) > v.seq, 3000, 'siirto tehty');
      const siirto = ca.messages.filter((m) => m.type === 'game.event').length;
      expect(siirto).toBeGreaterThan(0);
    } finally {
      await server.close();
    }
  }, 30_000);

  it('3 peräkkäistä aikakatkaisua -> autopilot; uudelleenyhdistys palauttaa paikan', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, botDelayMs: 25 });
    try {
      const a = await guest(server, 'Aino');
      let ca = await TestClient.connect(server, a.token);
      const tableId = (await ca.request(CREATE)).tableId as string;
      let handled = 0;
      for (let i = 1; i <= 3; i++) {
        await until(() => humanTurnViews(ca).filter((m) => m.seq >= handled).length > 0 && ca.lastView(tableId)!.turn.deadline !== null && ca.lastView(tableId)!.seq >= handled, 5000, `vuoro ${i}`);
        const seq = ca.lastView(tableId)!.seq;
        clock.advance(60_000);
        await until(() => notices(ca, 'turn_timeout').length === i, 3000, `timeout ${i}`);
        await until(() => ca.lastView(tableId)!.seq > seq, 3000, 'botti siirsi');
        handled = ca.lastView(tableId)!.seq;
      }
      await until(() => notices(ca, 'autopilot_on').length === 1, 3000, 'autopilot');
      const st = ca.messages.filter((m) => m.type === 'table.state').at(-1)!;
      expect(st.table.seats[0].autopilot).toBe(true);

      // uudelleenyhdistys
      await ca.close();
      ca = await TestClient.connect(server, a.token);
      await until(() => notices(ca, 'autopilot_off').length === 1, 3000, 'autopilot pois');
      const st2 = ca.messages.filter((m) => m.type === 'table.state').at(-1)!;
      expect(st2.table.seats[0].autopilot).toBeUndefined();
    } finally {
      await server.close();
    }
  }, 30_000);

  it('oma siirto autopilotilla palauttaa pelaajan ja nollaa laskurin', async () => {
    const clock = new ManualClock();
    const { server } = await startServer({ clock, botDelayMs: 40 });
    try {
      const a = await guest(server, 'Aino');
      const ca = await TestClient.connect(server, a.token);
      const tableId = (await ca.request(CREATE)).tableId as string;
      let handled = 0;
      for (let i = 1; i <= 3; i++) {
        await until(() => ca.lastView(tableId)!.turn.deadline !== null && ca.lastView(tableId)!.seq >= handled, 5000, `vuoro ${i}`);
        const seq = ca.lastView(tableId)!.seq;
        clock.advance(60_000);
        await until(() => notices(ca, 'turn_timeout').length === i && ca.lastView(tableId)!.seq > seq, 3000, `timeout ${i}`);
        handled = ca.lastView(tableId)!.seq;
      }
      expect(notices(ca, 'autopilot_on')).toHaveLength(1);
      // Autopilotilla ei aseteta deadlinea; yritetään siirtoa kun on A:n vuoro.
      let off = false;
      for (let i = 0; i < 200 && !off; i++) {
        const v = ca.lastView(tableId)!;
        if (v.turn.activeSeats.includes(0) && v.view.legalMoves.length > 0) {
          const r = await ca.request({ type: 'game.move', tableId, move: v.view.legalMoves[0].move, seq: v.seq });
          if (r.type === 'ok') off = true;
        }
        await new Promise((r) => setTimeout(r, 2));
        if (ca.messages.some((m) => m.type === 'game.over')) break;
      }
      if (off) await until(() => notices(ca, 'autopilot_off').length === 1, 3000, 'autopilot_off');
      else expect(ca.messages.some((m) => m.type === 'game.over')).toBe(true); // peli ehti loppua ennen A:n vuoroa
    } finally {
      await server.close();
    }
  }, 30_000);
});

describe('poistuminen kesken pelin', () => {
  it('paikka siirtyy botille, pelaaja saa tiedon, peli jatkuu loppuun', async () => {
    const { server } = await startServer();
    try {
      const ca = await TestClient.connect(server, (await guest(server, 'Aino')).token);
      const cb = await TestClient.connect(server, (await guest(server, 'Beda')).token);
      const tableId = (await ca.request({ ...CREATE, turnTimeoutSec: 0, fillWithBots: false })).tableId as string;
      expect((await cb.request({ type: 'table.join', tableId })).type).toBe('ok');
      expect((await ca.request({ type: 'table.addBot', tableId })).type).toBe('ok');
      await cb.waitFor((m) => m.type === 'game.view');
      const left = await ca.request({ type: 'table.leave', tableId });
      expect(left.type).toBe('ok');
      expect(notices(ca, 'replaced_by_bot')).toHaveLength(1);
      const st = ca.messages.filter((m) => m.type === 'table.state').at(-1)!;
      expect(st.mySeat).toBeNull();
      const stB = (await cb.waitFor((m) => m.type === 'table.state' && m.table.seats[0].isBot === true)).table;
      expect(stB.seats[0].user).toBeNull();
      cb.autoplay = true;
      cb.kick(tableId);
      const over = await cb.waitFor((m) => m.type === 'game.over', 15000);
      expect(over.result.summary).toBeTruthy();
      // A ei saa enää pelinäkymiä poistuttuaan
      const viewsAfter = ca.messages.slice(ca.messages.indexOf(st) + 1).filter((m) => m.type === 'game.view');
      expect(viewsAfter).toHaveLength(0);
    } finally {
      await server.close();
    }
  }, 30_000);
});

describe('push', () => {
  async function offlineSetup(push: MemoryPushSender, clock: ManualClock) {
    const { server, store } = await startServer({ clock, pushSender: push });
    const a = await guest(server, 'Aino');
    const b = await guest(server, 'Beda');
    const reg = await fetch(`http://127.0.0.1:${server.address.port}/push/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${a.token}` },
      body: JSON.stringify({ platform: 'apns', token: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', environment: 'sandbox' }),
    });
    expect(reg.status).toBe(200);
    return { server, store, a, b };
  }

  it('lähettää vuoropushin vain offline-pelaajalle, max 1 / vuoro, ja tallentaa Notification-rivin', async () => {
    const push = new MemoryPushSender();
    const clock = new ManualClock();
    const { server, store, a, b } = await offlineSetup(push, clock);
    try {
      const ca = await TestClient.connect(server, a.token);
      const cb = await TestClient.connect(server, b.token);
      // B luo pöydän, A liittyy ja katkaisee yhteyden; B lisää botin -> peli alkaa kun A on offline
      const tableId = (await cb.request({ ...CREATE, seats: 3, fillWithBots: false, turnTimeoutSec: 60 })).tableId as string;
      await ca.request({ type: 'table.join', tableId });
      await ca.close(); // A pois verkosta ennen pelin alkua
      await cb.request({ type: 'table.addBot', tableId }); // täynnä -> peli alkaa
      cb.autoplay = true;
      cb.kick(tableId);
      await until(() => push.sent.length >= 1, 5000, 'push');
      // A:lla on vuoro eikä hän ole yhteydessä
      expect(push.sent).toHaveLength(1);
      const p = push.sent[0];
      expect(p.token.token).toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
      expect(p.message.body).toMatch(/^Sinun vuorosi – Ristiseiska, pöytä \d+$/);
      expect(p.message.deepLink).toBe(`korttipeli://table/${tableId}`);
      expect(p.message.kind).toBe('turn');
      const notes = await store.getNotifications(a.user.id);
      expect(notes.map((n) => n.kind)).toEqual(['turn']);

      // puolen välin muistutus -> toinen push (eri laji), ei kaksoisvuoropushia
      clock.advance(30_000);
      await until(() => push.sent.length === 2, 3000, 'muistutuspush');
      expect(push.sent[1].message.kind).toBe('turn_reminder');
      expect((await store.getNotifications(a.user.id)).map((n) => n.kind).sort()).toEqual(['turn', 'turn_reminder']);
      await cb.close();
    } finally {
      await server.close();
    }
  });

  it('ei pushia kun pelaaja on yhteydessä; virheellinen token poistetaan', async () => {
    const push = new MemoryPushSender();
    const clock = new ManualClock();
    const { server, store, a } = await offlineSetup(push, clock);
    try {
      const ca = await TestClient.connect(server, a.token);
      await ca.request(CREATE);
      await until(() => humanTurnViews(ca).length > 0, 5000);
      clock.advance(30_000);
      await until(() => notices(ca, 'turn_reminder').length === 1, 3000);
      expect(push.sent).toHaveLength(0);
      expect(await store.getNotifications(a.user.id)).toHaveLength(0);
      await ca.close();
    } finally {
      await server.close();
    }

  });

  it('virheellinen token poistetaan', async () => {
    const push2 = new MemoryPushSender();
    push2.result = 'invalid';
    const clock2 = new ManualClock();
    const { server: s2, store: st2, a: a2, b: b2 } = await offlineSetup(push2, clock2);
    try {
      const ca = await TestClient.connect(s2, a2.token);
      const cb = await TestClient.connect(s2, b2.token);
      const tableId = (await cb.request({ ...CREATE, seats: 3, fillWithBots: false, turnTimeoutSec: 0 })).tableId as string;
      await ca.request({ type: 'table.join', tableId });
      await ca.close();
      await cb.request({ type: 'table.addBot', tableId });
      cb.autoplay = true;
      cb.kick(tableId);
      await until(() => push2.sent.length >= 1, 5000);
      await new Promise((r) => setTimeout(r, 30));
      expect(await st2.getPushTokens(a2.user.id)).toHaveLength(0);
      await cb.close();
    } finally {
      await s2.close();
    }
  });
});

export type { Msg };
