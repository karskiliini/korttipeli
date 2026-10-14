import { describe, expect, it } from 'vitest';
import type { ClientView } from '@korttipeli/engine';
import type { GameInfo, ServerMessage, TableSummary } from '@korttipeli/protocol';
import { closeTable, groupTables, initialState, openTable, reduceConnection, reduceServerMessage } from '../src/state/reducer.ts';

function table(id: string, over: Partial<TableSummary> = {}): TableSummary {
  return {
    id, gameType: 'paskahousu', gameName: 'Paskahousu', variantConfig: {}, configSummary: [], seats: [], visibility: 'public',
    status: 'waiting', spectatorCount: 0, turnTimeoutSec: 0, createdBy: 'u', createdAt: '2026-01-01T00:00:00Z', ...over,
  };
}
const view = (over: Record<string, unknown> = {}): ClientView =>
  ({ game: 'paskahousu', viewer: 0, numPlayers: 2, phase: 'playing', result: null, activePlayers: [0], players: [], piles: [], legalMoves: [], ...over }) as ClientView;
const apply = (s: ReturnType<typeof initialState>, ...msgs: ServerMessage[]) => msgs.reduce(reduceServerMessage, s);

describe('reducer', () => {
  it('lobby: snapshot, table, tableRemoved', () => {
    let s = apply(initialState(), { type: 'lobby.snapshot', tables: [table('a'), table('b')] });
    expect(Object.keys(s.tables)).toEqual(['a', 'b']);
    s = apply(s, { type: 'lobby.table', table: table('a', { spectatorCount: 3 }) }, { type: 'lobby.tableRemoved', tableId: 'b' });
    expect(s.tables.a.spectatorCount).toBe(3);
    expect(s.tables.b).toBeUndefined();
  });

  it('table.state luo session, game.view tallentaa näkymän ja seq:n', () => {
    const s = apply(
      initialState(),
      { type: 'table.state', table: table('a'), mySeat: 1, spectating: false },
      { type: 'game.view', tableId: 'a', seq: 7, view: view(), turn: { activeSeats: [1], deadline: null } },
    );
    expect(s.sessions.a.mySeat).toBe(1);
    expect(s.sessions.a.seq).toBe(7);
    expect(s.sessions.a.turn.activeSeats).toEqual([1]);
  });

  it('päättynyt näkymä tallentaa tuloksen; game.over myös', () => {
    const result = { winners: [0], losers: [1], summary: 'x' };
    let s = apply(initialState(), { type: 'game.view', tableId: 'a', seq: 1, view: view({ phase: 'finished', result }), turn: { activeSeats: [], deadline: null } });
    expect(s.sessions.a.result).toEqual(result);
    s = apply(initialState(), { type: 'game.over', tableId: 'b', result });
    expect(s.sessions.b.result).toEqual(result);
  });

  it('game.event ja chat kertyvät vain avoimelle pöydälle ja rajautuvat', () => {
    let s = apply(initialState(), { type: 'game.event', tableId: 'a', seq: 1, events: [{ type: 'play' }] });
    expect(s.sessions.a).toBeUndefined();
    s = openTable(s, 'a');
    s = apply(s, { type: 'game.event', tableId: 'a', seq: 2, events: Array.from({ length: 250 }, () => ({ type: 'play' })) });
    expect(s.sessions.a.events).toHaveLength(200);
    s = apply(s, { type: 'chat.message', tableId: 'a', from: { id: 'u', displayName: 'X', avatarId: 'a' }, text: 'moi', at: 't' });
    expect(s.sessions.a.chat[0].text).toBe('moi');
  });

  it('table.notice -> toast, error -> errorMessage', () => {
    let s = apply(initialState(), { type: 'table.notice', tableId: 'a', kind: 'turn_reminder', seat: 0, message: '' });
    expect(s.toast).toMatchObject({ id: 1, tableId: 'a' });
    expect(s.toast?.text).toContain('Vuorosi');
    s = apply(s, { type: 'error', code: 'internal', message: 'rikki' });
    expect(s.errorMessage).toBe('rikki');
  });

  it('lobby.table päivittää avoimen session pöydän; connection ja closeTable', () => {
    let s = openTable(initialState(), 'a');
    expect(s.currentTable).toBe('a');
    s = apply(s, { type: 'lobby.table', table: table('a', { spectatorCount: 2 }) });
    expect(s.sessions.a.table?.spectatorCount).toBe(2);
    expect(reduceConnection(s, 'connected').connection).toBe('connected');
    s = closeTable(s, 'a');
    expect(s.currentTable).toBeNull();
    expect(s.sessions.a).toBeUndefined();
  });

  it('groupTables suodattaa ja järjestää pelilistan mukaan', () => {
    const games = [{ id: 'kasino', name: 'Kasino' }, { id: 'paskahousu', name: 'Paskahousu' }] as GameInfo[];
    const ts = [table('1', { number: 2 }), table('2', { number: 1 }), table('3', { gameType: 'kasino', gameName: 'Kasino', number: 3 })];
    const all = groupTables(ts, games, null);
    expect(all.map((g) => g.gameType)).toEqual(['kasino', 'paskahousu']);
    expect(all[1].tables.map((t) => t.id)).toEqual(['2', '1']);
    expect(groupTables(ts, games, 'kasino')).toHaveLength(1);
  });
});
