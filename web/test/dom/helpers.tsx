// DOM-testien apuri: oikea AppController, mockattu yhteys (ei verkkoa), tilan syöttö palvelinviesteillä.
import '@testing-library/jest-dom/vitest';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach } from 'vitest';
import type { AuthResponse, ExchangeAuthRequest, ClientMessage, ReportRequest, UserSummary, GameInfo, ServerMessage, TableSummary } from '@korttipeli/protocol';
import type { ClientView } from '@korttipeli/engine';
import { AppController } from '../../src/state/controller.ts';
import type { StorageLike } from '../../src/state/controller.ts';
import { ControllerContext } from '../../src/state/useApp.ts';

// Node 22+ tuo globaalin (tiedostottoman) localStorage-getterin, joka peittää jsdomin; korvataan muistinvaraisella.
if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
  const data = new Map<string, string>();
  const ls = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, String(v)), removeItem: (k: string) => void data.delete(k), clear: () => data.clear() };
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
  Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
}

// jsdom ei toteuta Element.scrollTo:ta.
if (typeof Element.prototype.scrollTo !== 'function') Element.prototype.scrollTo = () => {};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

export function memStorage(): StorageLike {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

export interface HarnessOptions {
  exchange?: (req: ExchangeAuthRequest) => Promise<AuthResponse>;
  deleteAccount?: (token: string) => Promise<void>;
  reportUser?: (token: string, req: ReportRequest) => Promise<void>;
  fetchBlocks?: (token: string) => Promise<UserSummary[]>;
  blockUser?: (token: string, userId: string) => Promise<void>;
  unblockUser?: (token: string, userId: string) => Promise<void>;
  /** Korvaa yhteyden request-vastauksen (esim. heittää ServerErrorin). */
  request?: (m: ClientMessage) => Promise<{ tableId?: string }>;
}

export interface Harness {
  app: AppController;
  /** Ohittaa animaatiojonon (pikakelaus uusimpaan tilaan): testit, jotka eivät tutki animaatioita, näkevät uusimman tilan heti. */
  skipAnimations(tableId?: string): void;
  /** game.move / table.* -pyynnöt, joita asiakas lähetti mockatulle yhteydelle. */
  requests: ClientMessage[];
  push(msg: ServerMessage): void;
  signIn(name?: string, avatarId?: string): Promise<void>;
  renderWith(ui: ReactElement): ReturnType<typeof render>;
}

export function makeHarness(opts: HarnessOptions = {}): Harness {
  const requests: ClientMessage[] = [];
  let onMessage: (m: ServerMessage) => void = () => {};
  const app = new AppController({
    storage: memStorage(),
    location: { protocol: 'http:', host: 'localhost' },
    fetchTicket: async () => 't',
    ...(opts.deleteAccount ? { deleteAccount: opts.deleteAccount } : {}),
    // Oletuksena ei verkkoa: tyhjä estolista ja onnistuvat kutsut.
    reportUser: opts.reportUser ?? (async () => {}),
    fetchBlocks: opts.fetchBlocks ?? (async () => []),
    blockUser: opts.blockUser ?? (async () => {}),
    unblockUser: opts.unblockUser ?? (async () => {}),
    ...(opts.exchange ? { exchange: opts.exchange } : {}),
    login: async (r) => ({ token: 'tok', user: { id: 'me', displayName: r.displayName, avatarId: r.avatarId ?? 'curie' } }),
    makeConnection: (_o, h) => {
      onMessage = h.onMessage;
      return {
        start: () => h.onState('connected'),
        stop: () => {},
        send: (m) => void requests.push(m),
        request: async (m) => {
          requests.push(m);
          return opts.request ? opts.request(m) : {};
        },
      };
    },
  });
  const push = (msg: ServerMessage): void => {
    act(() => onMessage(msg));
  };
  return {
    app,
    requests,
    push,
    skipAnimations: (tableId = 't1') => act(() => app.fastForward(tableId)),
    async signIn(name = 'Minä', avatarId = 'curie') {
      await act(async () => {
        await app.signInAsGuest(name, avatarId);
      });
    },
    renderWith: (ui) => render(<ControllerContext.Provider value={app}>{ui}</ControllerContext.Provider>),
  };
}

export const GAME: GameInfo = {
  id: 'paskahousu',
  name: 'Paskahousu',
  minPlayers: 2,
  maxPlayers: 5,
  configSchema: { type: 'object', properties: {} },
  presets: [],
};
export const GAME2: GameInfo = { ...GAME, id: 'kasino', name: 'Kasino' };

export function table(over: Partial<TableSummary> & { id: string }): TableSummary {
  return {
    gameType: 'paskahousu',
    gameName: 'Paskahousu',
    variantConfig: {},
    configSummary: [],
    seats: [],
    visibility: 'public',
    status: 'waiting',
    spectatorCount: 0,
    turnTimeoutSec: 0,
    createdBy: 'other',
    createdAt: '2026-01-01T00:00:00Z',
    ...over,
  };
}

export function view(over: Partial<ClientView> = {}): ClientView {
  return {
    game: 'paskahousu',
    viewer: 0,
    numPlayers: 3,
    phase: 'playing',
    result: null,
    activePlayers: [0],
    players: [{ handCount: 3, hand: ['7H', '7S', 'KD'] }, { handCount: 5 }, { handCount: 4 }],
    piles: [{ id: 'deck', label: 'Pakka', cards: [], count: 20 }],
    status: 'Paikan 1 vuoro: pelaa kortti',
    legalMoves: [],
    ...over,
  } as ClientView;
}
