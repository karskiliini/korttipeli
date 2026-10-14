import { describe, expect, it } from 'vitest';
import type { ClientMessage, ServerMessage } from '@korttipeli/protocol';
import { AppController, TOKEN_KEY } from '../src/state/controller.ts';
import type { StorageLike } from '../src/state/controller.ts';
import { ServerError } from '../src/net/connection.ts';

function memStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

function setup(replies: (m: ClientMessage) => { tableId?: string } | Error = () => ({})) {
  const storage = memStorage();
  const requests: ClientMessage[] = [];
  const sent: ClientMessage[] = [];
  let handlers!: { onState(s: 'connected' | 'connecting' | 'disconnected'): void; onMessage(m: ServerMessage): void; onClosed(r: 'unauthorized' | 'replaced'): void };
  let urlFn: () => Promise<string> = async () => '';
  const tickets: string[] = [];
  const app = new AppController({
    storage,
    location: { protocol: 'http:', host: 'localhost:5173' },
    fetchTicket: async (tok) => {
      tickets.push(tok);
      return `tkt${tickets.length}`;
    },
    login: async (r) => ({ token: 'tok', user: { id: 'u1', displayName: r.displayName, avatarId: r.avatarId ?? 'napoleon' } }),
    makeConnection: (opts, h) => {
      handlers = h as typeof handlers;
      urlFn = opts.url as () => Promise<string>;
      return {
        start: () => h.onState('connecting'),
        stop: () => {},
        send: (m) => void sent.push(m),
        request: async (m) => {
          requests.push(m);
          const r = replies(m);
          if (r instanceof Error) throw r;
          return r;
        },
      };
    },
  });
  return { app, storage, requests, sent, h: () => handlers, url: () => urlFn(), tickets };
}

describe('AppController', () => {
  it('vieraskirjautuminen tallentaa tokenin ja yhdistää kertakäyttölipulla (ei tokenia URL:ssa)', async () => {
    const t = setup();
    await t.app.signInAsGuest(' Maija ', 'curie');
    expect(t.storage.getItem(TOKEN_KEY)).toBe('tok');
    expect(t.app.getState().phase).toBe('signedIn');
    expect(t.app.getState().user?.displayName).toBe('Maija');
    expect(await t.url()).toBe('ws://localhost:5173/ws?ticket=tkt1');
    expect(await t.url()).toBe('ws://localhost:5173/ws?ticket=tkt2'); // jokaiselle yhteydelle uusi lippu
    expect(t.tickets).toEqual(['tok', 'tok']);
  });

  it('tyhjä nimi ei kirjaudu', async () => {
    const t = setup();
    await t.app.signInAsGuest('  ', 'x');
    expect(t.app.getState().phase).toBe('signedOut');
    expect(t.app.getState().errorMessage).toBe('Anna nimi.');
  });

  it('yhdistettäessä tilataan lobby ja haetaan avointen pöytien tila', async () => {
    const t = setup();
    await t.app.signInAsGuest('A', 'x');
    t.app.openTable('tbl');
    t.h().onState('connected');
    expect(t.requests.map((r) => r.type)).toEqual(['lobby.subscribe', 'game.resync']);
  });

  it('resync ei-paikalla -> seuraa katsojana', async () => {
    const t = setup((m) => (m.type === 'game.resync' ? new ServerError('not_seated', 'ei') : {}));
    await t.app.signInAsGuest('A', 'x');
    t.app.openTable('tbl', true);
    await new Promise((r) => setTimeout(r, 0));
    expect(t.requests.map((r) => r.type)).toContain('table.spectate');
  });

  it('siirto lähetetään session seq:llä; stale_move -> resync + viesti', async () => {
    const t = setup((m) => (m.type === 'game.move' ? new ServerError('stale_move', 'vanhentunut') : {}));
    await t.app.signInAsGuest('A', 'x');
    t.app.openTable('tbl');
    t.h().onMessage({ type: 'game.view', tableId: 'tbl', seq: 5, view: { game: 'g', viewer: 0, numPlayers: 2, phase: 'playing', result: null, activePlayers: [0], players: [], piles: [], legalMoves: [] } as never, turn: { activeSeats: [0], deadline: null } });
    await t.app.sendMove({ move: { type: 'pass' }, label: 'Ohita' }, 'tbl');
    expect(t.requests.at(-1)).toMatchObject({ type: 'game.move', tableId: 'tbl', seq: 5, move: { type: 'pass' } });
    expect(t.sent).toEqual([{ type: 'game.resync', tableId: 'tbl' }]);
    expect(t.app.getState().sessions.tbl.message).toBe('vanhentunut');
  });

  it('createTable avaa palvelimen palauttaman pöydän', async () => {
    const t = setup((m) => (m.type === 'table.create' ? { tableId: 'new' } : {}));
    await t.app.signInAsGuest('A', 'x');
    const id = await t.app.createTable({ gameType: 'kasino', variantConfig: {}, seats: 2, visibility: 'public', turnTimeoutSec: 0, fillWithBots: true });
    expect(id).toBe('new');
    expect(t.app.getState().currentTable).toBe('new');
  });

  it('virhe näkyy errorMessagena; unauthorized-sulku kirjaa ulos', async () => {
    const t = setup((m) => (m.type === 'table.join' ? new ServerError('table_full', 'Pöytä on täynnä') : {}));
    await t.app.signInAsGuest('A', 'x');
    await t.app.join('tbl');
    expect(t.app.getState().errorMessage).toBe('Pöytä on täynnä');
    expect(t.app.getState().currentTable).toBeNull();
    t.h().onClosed('unauthorized');
    expect(t.app.getState().phase).toBe('signedOut');
    expect(t.storage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('restoreSession käyttää tallennettua tokenia', async () => {
    const t = setup();
    t.storage.setItem(TOKEN_KEY, 'old');
    expect(t.app.restoreSession()).toBe(true);
    expect(await t.url()).toBe('ws://localhost:5173/ws?ticket=tkt1');
    expect(t.tickets).toEqual(['old']);
  });
});
