// Sovelluksen tila ja sen redusointi palvelinviesteistä (puhdas, testattava). Peilaa iOS:n AppModel.handle.

import { autoMoveTotalMs } from '../game/autoMove.ts';
import type { ClientView, GameEvent, GameResult } from '@korttipeli/engine';
import type { GameInfo, ServerMessage, SpectatorInfo, TableSummary, TurnInfo, UserSummary } from '@korttipeli/protocol';
import type { ConnectionState } from '../net/connection.ts';
import { noticeText } from '../game/eventText.ts';
import { emptyQueue, fastForward, finish, onEvent, onView, shownEventCount } from '../game/stepQueue.ts';
import type { QueueState, Step } from '../game/stepQueue.ts';
import { t, tMsg } from '../i18n/index.ts';

export interface ChatLine {
  from: UserSummary;
  text: string;
  at: string;
}

export interface TableSession {
  tableId: string;
  table: TableSummary | null;
  mySeat: number | null;
  spectating: boolean;
  /** Pöydän katsojat (hiljennystila oman näkymän mukaan). */
  spectators: SpectatorInfo[];
  view: ClientView | null;
  /** Viimeisimmän game.view'n seq; seuraava game.move lähetetään tällä. */
  seq: number;
  turn: TurnInfo;
  /** Pakkosiirron laskuri (turn.autoMoveAt): kesto laskettu viestin saapuessa; null = ei laskuria. */
  autoMove?: { ms: number; n: number } | null;
  result: GameResult | null;
  events: GameEvent[];
  /**
   * Animaatiojono (docs/animaatiojono.md 3): palvelimen siirrot vaiheina. `view`/`seq`/`turn`/`events` ovat uusin tila
   * (siirron lähetykseen); pöytä renderöidään jonon näyttämästä vaiheesta (`shownOf`).
   */
  queue: QueueState;
  chat: ChatLine[];
  /** Siirron lähetysvirhe tms. näytettäväksi pöytänäkymässä. */
  message: string | null;
}

export interface Toast {
  id: number;
  tableId: string;
  text: string;
}

export interface AppState {
  phase: 'signedOut' | 'signedIn';
  user: UserSummary | null;
  games: GameInfo[];
  tables: Record<string, TableSummary>;
  sessions: Record<string, TableSession>;
  /** Avoin pöytä (null = lobby). */
  currentTable: string | null;
  connection: ConnectionState;
  errorMessage: string | null;
  toast: Toast | null;
  toastCounter: number;
  /** Estämäni käyttäjät (ladataan GET /blocks yhteyden muodostuttua). */
  blocked: UserSummary[];
}

export const MAX_EVENTS = 200;
export const MAX_CHAT = 200;

export function initialState(): AppState {
  return {
    phase: 'signedOut',
    user: null,
    games: [],
    tables: {},
    sessions: {},
    currentTable: null,
    connection: 'disconnected',
    errorMessage: null,
    toast: null,
    toastCounter: 0,
    blocked: [],
  };
}

export function newSession(tableId: string): TableSession {
  return {
    tableId,
    table: null,
    mySeat: null,
    spectating: false,
    spectators: [],
    view: null,
    seq: 0,
    turn: { activeSeats: [], deadline: null },
    result: null,
    events: [],
    queue: emptyQueue(),
    chat: [],
    message: null,
  };
}

/** Pöydän näytettävä tila: jonon käynnissä oleva vaihe, muuten viimeksi valmistunut (levossa uusin). */
export interface Shown {
  step: Step | null;
  view: ClientView | null;
  turn: TurnInfo;
  events: GameEvent[];
  seq: number;
  /** Jono on levossa ja näytetty tila on uusin (siirrot sallittu, 3.5). */
  idle: boolean;
}

export function shownOf(s: TableSession): Shown {
  const q = s.queue;
  const step = q.current ?? q.displayed;
  if (!step) return { step: null, view: s.view, turn: s.turn, events: s.events, seq: s.seq, idle: true };
  const n = shownEventCount(q.eventTotal, s.events.length, step.eventEnd);
  const idle = q.current === null && q.inbox.length === 0 && step.seq === (q.latest?.seq ?? step.seq);
  return { step, view: step.view, turn: step.turn, events: n === s.events.length ? s.events : s.events.slice(0, n), seq: step.seq, idle };
}

/** Käynnissä oleva vaihe on valmis (ajaja kutsuu). `seq`/`epoch` suojaavat vanhentuneelta kutsulta. */
export function finishStep(state: AppState, tableId: string, seq: number, epoch: number): AppState {
  const s = state.sessions[tableId];
  if (!s || s.queue.current?.seq !== seq || s.queue.epoch !== epoch) return state;
  return withSession(state, tableId, (x) => ({ ...x, queue: finish(x.queue) }));
}

/** Pikakelaus (3.7): jono tyhjennetään ja näytetään uusin. */
export function fastForwardTable(state: AppState, tableId: string): AppState {
  const s = state.sessions[tableId];
  if (!s || (s.queue.current === null && s.queue.inbox.length === 0)) return state;
  return withSession(state, tableId, (x) => ({ ...x, queue: fastForward(x.queue) }));
}

function withSession(state: AppState, id: string, patch: (s: TableSession) => TableSession): AppState {
  const cur = state.sessions[id] ?? newSession(id);
  return { ...state, sessions: { ...state.sessions, [id]: patch(cur) } };
}

export function reduceServerMessage(state: AppState, msg: ServerMessage): AppState {
  switch (msg.type) {
    case 'welcome':
      return { ...state, user: msg.user, games: msg.games };
    case 'lobby.snapshot': {
      const tables = Object.fromEntries(msg.tables.map((t) => [t.id, t]));
      const sessions = { ...state.sessions };
      for (const t of msg.tables) if (sessions[t.id]) sessions[t.id] = { ...sessions[t.id], table: t };
      return { ...state, tables, sessions };
    }
    case 'lobby.table': {
      const next: AppState = { ...state, tables: { ...state.tables, [msg.table.id]: msg.table } };
      return state.sessions[msg.table.id] ? withSession(next, msg.table.id, (s) => ({ ...s, table: msg.table })) : next;
    }
    case 'lobby.tableRemoved': {
      const { [msg.tableId]: _gone, ...rest } = state.tables;
      return { ...state, tables: rest };
    }
    case 'table.state': {
      const next = withSession(state, msg.table.id, (s) => ({
        ...s,
        table: msg.table,
        mySeat: msg.mySeat,
        spectating: msg.spectating,
        spectators: msg.spectators ?? [],
      }));
      return state.tables[msg.table.id] ? { ...next, tables: { ...next.tables, [msg.table.id]: msg.table } } : next;
    }
    case 'game.view':
      return withSession(state, msg.tableId, (s) => {
        // Uusi peli samassa pöydässä (table.rematch): seq alkaa alusta, edellisen pelin tapahtumat ja tulos pois.
        const restarted = msg.seq === 0 && s.seq > 0;
        return {
          ...s,
          view: msg.view,
          seq: msg.seq,
          turn: msg.turn,
          autoMove: ((ms) => (ms === null ? null : { ms, n: (s.autoMove?.n ?? 0) + 1 }))(autoMoveTotalMs(msg.turn.autoMoveAt, Date.now())),
          events: restarted ? [] : s.events,
          queue: onView(s.queue, { seq: msg.seq, view: msg.view, turn: msg.turn }),
          result: msg.view.phase === 'finished' && msg.view.result ? msg.view.result : restarted ? null : s.result,
          message: null,
        };
      });
    case 'game.event': {
      if (!state.sessions[msg.tableId]) return state;
      return withSession(state, msg.tableId, (s) => ({ ...s, events: [...s.events, ...msg.events].slice(-MAX_EVENTS), queue: onEvent(s.queue, msg.seq, msg.events) }));
    }
    case 'game.over':
      return withSession(state, msg.tableId, (s) => ({ ...s, result: msg.result }));
    case 'chat.message': {
      if (!state.sessions[msg.tableId]) return state;
      if (state.blocked.some((u) => u.id === msg.from.id)) return state;
      return withSession(state, msg.tableId, (s) => ({
        ...s,
        chat: [...s.chat, { from: msg.from, text: msg.text, at: msg.at }].slice(-MAX_CHAT),
      }));
    }
    case 'table.notice': {
      const text = noticeText(msg.kind, tMsg(msg.msg, msg.message));
      if (!text) return state;
      const id = state.toastCounter + 1;
      return { ...state, toastCounter: id, toast: { id, tableId: msg.tableId, text } };
    }
    case 'table.banned':
      // Bannattu: poistu pöydästä (lobbyyn) ja kerro syy.
      return { ...closeTable(state, msg.tableId), errorMessage: t('table.bannedNotice') };
    case 'error':
      return { ...state, errorMessage: tMsg(msg.msg, msg.message) || t('err.server') };
    case 'ok':
    case 'pong':
      return state;
    default:
      return state;
  }
}

/** Yhteyden tilan vaihtuminen. */
export function reduceConnection(state: AppState, connection: ConnectionState): AppState {
  return { ...state, connection };
}

export function openTable(state: AppState, id: string): AppState {
  const s = state.sessions[id] ? state : withSession(state, id, (x) => x);
  return { ...s, currentTable: id };
}

export function closeTable(state: AppState, id: string): AppState {
  const { [id]: _gone, ...sessions } = state.sessions;
  return { ...state, sessions, currentTable: state.currentTable === id ? null : state.currentTable };
}

/** Lobbyn ryhmittely pelin mukaan (peilaa iOS:n LobbyLayout.group). */
export interface TableGroup {
  gameType: string;
  gameName: string;
  tables: TableSummary[];
}

export function groupTables(tables: readonly TableSummary[], games: readonly GameInfo[], filter: string | null): TableGroup[] {
  const sorted = tables
    .filter((t) => filter === null || t.gameType === filter)
    .sort((a, b) => {
      const x = a.number ?? Number.MAX_SAFE_INTEGER;
      const y = b.number ?? Number.MAX_SAFE_INTEGER;
      return x !== y ? x - y : a.createdAt.localeCompare(b.createdAt);
    });
  const order = games.map((g) => g.id);
  for (const t of sorted) if (!order.includes(t.gameType)) order.push(t.gameType);
  return order.flatMap((gid) => {
    const ts = sorted.filter((t) => t.gameType === gid);
    if (ts.length === 0) return [];
    return [{ gameType: gid, gameName: games.find((g) => g.id === gid)?.name ?? ts[0].gameName, tables: ts }];
  });
}

/** Asettaa estolistan ja poistaa estettyjen käyttäjien viestit kaikkien pöytien chatista. */
export function setBlocked(state: AppState, blocked: UserSummary[]): AppState {
  const ids = new Set(blocked.map((u) => u.id));
  const sessions: Record<string, TableSession> = {};
  for (const [id, s] of Object.entries(state.sessions)) {
    sessions[id] = s.chat.some((m) => ids.has(m.from.id)) ? { ...s, chat: s.chat.filter((m) => !ids.has(m.from.id)) } : s;
  }
  return { ...state, blocked, sessions };
}
