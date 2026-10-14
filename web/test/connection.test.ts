import { describe, expect, it } from 'vitest';
import type { ServerMessage } from '@korttipeli/protocol';
import { GameConnection, ServerError, UnauthorizedError, defaultBackoff, wsUrl } from '../src/net/connection.ts';
import type { SocketLike } from '../src/net/connection.ts';

class MockSocket implements SocketLike {
  onopen: SocketLike['onopen'] = null;
  onmessage: SocketLike['onmessage'] = null;
  onclose: SocketLike['onclose'] = null;
  onerror: SocketLike['onerror'] = null;
  sent: Record<string, unknown>[] = [];
  closed = false;
  send(d: string): void {
    this.sent.push(JSON.parse(d));
  }
  close(): void {
    this.closed = true;
  }
  recv(m: ServerMessage): void {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

const welcome: ServerMessage = { type: 'welcome', protocolVersion: 1, user: { id: 'u', displayName: 'A', avatarId: 'napoleon' }, games: [] };

function setup(url: string | (() => Promise<string>) = 'ws://x/ws?ticket=t') {
  const sockets: MockSocket[] = [];
  const urls: string[] = [];
  const timers: { fn: () => void; ms: number; id: number; live: boolean }[] = [];
  const states: string[] = [];
  const messages: ServerMessage[] = [];
  const closed: string[] = [];
  const conn = new GameConnection(
    {
      url,
      socketFactory: (u) => {
        urls.push(u);
        const s = new MockSocket();
        sockets.push(s);
        return s;
      },
      setTimer: (fn, ms) => {
        timers.push({ fn, ms, id: timers.length, live: true });
        return timers.length - 1;
      },
      clearTimer: (id) => {
        const t = timers[id as number];
        if (t) t.live = false;
      },
    },
    { onState: (s) => states.push(s), onMessage: (m) => messages.push(m), onClosed: (r) => closed.push(r) },
  );
  const fire = (pred: (t: { ms: number }) => boolean): void => {
    const t = timers.find((x) => x.live && pred(x));
    if (!t) throw new Error('ajastinta ei löydy');
    t.live = false;
    t.fn();
  };
  return { conn, urls, sockets, states, messages, closed, fire, timers };
}

describe('GameConnection', () => {
  it('yhdistyy ja muuttuu connected-tilaan welcomesta', () => {
    const h = setup();
    h.conn.start();
    expect(h.states).toEqual(['connecting']);
    h.sockets[0].recv(welcome);
    expect(h.states).toEqual(['connecting', 'connected']);
    expect(h.messages[0].type).toBe('welcome');
  });

  it('yhdistää ok-vastauksen reqId:llä ja palauttaa tableId:n', async () => {
    const h = setup();
    h.conn.start();
    h.sockets[0].recv(welcome);
    const p = h.conn.request({ type: 'table.join', tableId: 't1' });
    const sent = h.sockets[0].sent[0];
    expect(sent.type).toBe('table.join');
    expect(typeof sent.reqId).toBe('string');
    h.sockets[0].recv({ type: 'ok', reqId: sent.reqId as string, tableId: 't1' });
    await expect(p).resolves.toEqual({ tableId: 't1' });
  });

  it('hylkää pyynnön palvelimen virheellä; muut virheet menevät käsittelijälle', async () => {
    const h = setup();
    h.conn.start();
    h.sockets[0].recv(welcome);
    const p = h.conn.request({ type: 'table.join', tableId: 't1' });
    h.sockets[0].recv({ type: 'error', reqId: h.sockets[0].sent[0].reqId as string, code: 'table_full', message: 'Täynnä' });
    await expect(p).rejects.toMatchObject({ code: 'table_full', message: 'Täynnä' });
    await expect(p).rejects.toBeInstanceOf(ServerError);
    h.sockets[0].recv({ type: 'error', code: 'rate_limited', message: 'Hitaasti' });
    expect(h.messages.at(-1)?.type).toBe('error');
  });

  it('aikakatkaisu hylkää pyynnön', async () => {
    const h = setup();
    h.conn.start();
    h.sockets[0].recv(welcome);
    const p = h.conn.request({ type: 'lobby.subscribe' });
    h.fire((t) => t.ms === 10000);
    await expect(p).rejects.toThrow('ajoissa');
  });

  it('ei lähetä ilman yhteyttä', async () => {
    const h = setup();
    await expect(h.conn.request({ type: 'ping' })).rejects.toThrow();
    expect(() => h.conn.send({ type: 'ping' })).toThrow();
  });

  it('yhdistää uudelleen katkon jälkeen ja hylkkää odottavat pyynnöt', async () => {
    const h = setup();
    h.conn.start();
    h.sockets[0].recv(welcome);
    const p = h.conn.request({ type: 'lobby.subscribe' });
    h.sockets[0].onclose?.({ code: 1006 });
    await expect(p).rejects.toThrow('katkesi');
    expect(h.states.at(-1)).toBe('disconnected');
    h.fire((t) => t.ms === defaultBackoff(0));
    expect(h.sockets).toHaveLength(2);
    h.sockets[1].recv(welcome);
    expect(h.states.at(-1)).toBe('connected');
  });

  it('4401 päättää lopullisesti (unauthorized), 4000 = replaced, ei uudelleenyhdistystä', () => {
    for (const [code, reason] of [[4401, 'unauthorized'], [4000, 'replaced']] as const) {
      const h = setup();
      h.conn.start();
      h.sockets[0].recv(welcome);
      h.sockets[0].onclose?.({ code });
      expect(h.closed).toEqual([reason]);
      expect(h.timers.filter((t) => t.live && t.ms === defaultBackoff(0))).toHaveLength(0);
    }
  });

  it('stop() sulkee eikä yhdistä uudelleen; ping lähtee ajastimella', () => {
    const h = setup();
    h.conn.start();
    h.sockets[0].recv(welcome);
    h.fire((t) => t.ms === 25000);
    expect(h.sockets[0].sent.at(-1)).toEqual({ type: 'ping' });
    h.conn.stop();
    expect(h.sockets[0].closed).toBe(true);
    expect(h.conn.connectionState).toBe('disconnected');
  });

  it('hakee tuoreen osoitteen (lipun) jokaiselle yhteydelle ja uudelleenyhdistykselle', async () => {
    let n = 0;
    const h = setup(async () => `ws://x/ws?ticket=k${++n}`);
    h.conn.start();
    expect(h.conn.connectionState).toBe('connecting');
    await flush();
    expect(h.urls).toEqual(['ws://x/ws?ticket=k1']);
    h.sockets[0].recv(welcome);
    h.sockets[0].onclose?.({ code: 1006 });
    h.fire((t) => t.ms === defaultBackoff(0));
    await flush();
    expect(h.urls).toEqual(['ws://x/ws?ticket=k1', 'ws://x/ws?ticket=k2']);
  });

  it('lipun haun 401 päättää lopullisesti (unauthorized) ilman uudelleenyritystä', async () => {
    const h = setup(async () => {
      throw new UnauthorizedError();
    });
    h.conn.start();
    await flush();
    expect(h.closed).toEqual(['unauthorized']);
    expect(h.sockets).toHaveLength(0);
    expect(h.timers.filter((t) => t.live)).toHaveLength(0);
  });

  it('lipun haun verkkovirhe yritetään uudelleen backoffilla', async () => {
    let n = 0;
    const h = setup(async () => {
      if (++n === 1) throw new Error('verkko');
      return 'ws://x/ws?ticket=ok';
    });
    h.conn.start();
    await flush();
    expect(h.sockets).toHaveLength(0);
    expect(h.conn.connectionState).toBe('disconnected');
    h.fire((t) => t.ms === defaultBackoff(0));
    await flush();
    expect(h.urls).toEqual(['ws://x/ws?ticket=ok']);
  });

  it('stop() lipun haun aikana ei avaa pistoketta', async () => {
    let resolve!: (u: string) => void;
    const h = setup(() => new Promise<string>((r) => (resolve = r)));
    h.conn.start();
    h.conn.stop();
    resolve('ws://x/ws?ticket=late');
    await flush();
    expect(h.sockets).toHaveLength(0);
  });

  it('wsUrl käyttää wss:ää https:n yhteydessä ja koodaa lipun', () => {
    expect(wsUrl('a b', { protocol: 'https:', host: 'x.fi' })).toBe('wss://x.fi/ws?ticket=a%20b');
    expect(wsUrl('t', { protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/ws?ticket=t');
  });

  it('backoff kasvaa ja rajautuu', () => {
    expect(defaultBackoff(0)).toBeLessThan(defaultBackoff(2));
    expect(defaultBackoff(20)).toBe(15000);
  });
});
