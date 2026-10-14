// Asiakas–palvelin-protokolla (WebSocket, JSON). Sama määrittely Swift- ja web-asiakkaille:
// jokainen viesti on { type, ...kentät }. Asiakkaan pyynnöissä on valinnainen `reqId`, jonka
// palvelin kaiuttaa vastaukseen (`ok` tai `error`), jotta asiakas voi yhdistää vastaukset.
//
// Yhteys: wss://<host>/ws?token=<sessiotoken>. Token saadaan REST-kutsulla POST /auth/guest
// (kehitys) tai POST /auth/apple / Supabase-JWT (tuotanto).

import type { BaseMove, ClientView, ConfigPreset, ConfigSchema, GameEvent, GameResult, PlayerIndex } from '@korttipeli/engine';

export const PROTOCOL_VERSION = 1;

// ---------- Yhteiset tietotyypit ----------

export type TableStatus = 'waiting' | 'playing' | 'finished';
export type Visibility = 'public' | 'private';

export interface UserSummary {
  id: string;
  displayName: string;
  avatarId: string;
}

export interface SeatInfo {
  index: number;
  user: UserSummary | null;
  isBot: boolean;
  /** Onko pelaaja nyt yhteydessä (bottien osalta aina true). */
  connected: boolean;
}

export interface TableSummary {
  id: string;
  gameType: string;
  gameName: string;
  /** Täydellinen (oletuksilla täydennetty) sääntöasetus. */
  variantConfig: Record<string, unknown>;
  /** Hover-/pitkäpainallusyhteenveto, esim. ["Kova kakkonen: kyllä", …]. */
  configSummary: string[];
  seats: SeatInfo[];
  visibility: Visibility;
  status: TableStatus;
  spectatorCount: number;
  turnTimeoutSec: number;
  createdBy: string;
  createdAt: string;
}

export interface GameInfo {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  configSchema: ConfigSchema;
  presets: ConfigPreset<Record<string, unknown>>[];
}

export interface TurnInfo {
  /** Paikat, joiden vuoro on. */
  activeSeats: PlayerIndex[];
  /** ISO-aikaleima, jolloin vuoroaika umpeutuu (null = ei rajaa). */
  deadline: string | null;
}

// ---------- Asiakas → palvelin ----------

export type ClientMessage =
  | { type: 'hello'; reqId?: string; protocolVersion: number }
  | { type: 'lobby.subscribe'; reqId?: string; gameType?: string }
  | { type: 'lobby.unsubscribe'; reqId?: string }
  | {
      type: 'table.create';
      reqId?: string;
      gameType: string;
      variantConfig: Record<string, unknown>;
      seats: number;
      visibility: Visibility;
      turnTimeoutSec: number;
      /** Täytä tyhjät paikat boteilla heti. */
      fillWithBots?: boolean;
    }
  | { type: 'table.join'; reqId?: string; tableId: string; seat?: number }
  | { type: 'table.leave'; reqId?: string; tableId: string }
  | { type: 'table.spectate'; reqId?: string; tableId: string }
  | { type: 'table.addBot'; reqId?: string; tableId: string; seat?: number }
  /** Isäntä täyttää tyhjät paikat boteilla ja aloittaa heti. Muuten peli alkaa kun kaikki paikat ovat täynnä. */
  | { type: 'table.start'; reqId?: string; tableId: string }
  | { type: 'game.move'; reqId?: string; tableId: string; move: BaseMove; /** Asiakkaan näkemä siirtonumero (vanhentuneen siirron torjunta). */ seq: number }
  | { type: 'game.resync'; reqId?: string; tableId: string }
  | { type: 'chat.send'; reqId?: string; tableId: string; text: string }
  | { type: 'ping'; reqId?: string };

// ---------- Palvelin → asiakas ----------

export type ServerMessage =
  | { type: 'welcome'; protocolVersion: number; user: UserSummary; games: GameInfo[] }
  | { type: 'ok'; reqId: string; tableId?: string }
  | { type: 'error'; reqId?: string; code: ErrorCode; message: string }
  | { type: 'lobby.snapshot'; tables: TableSummary[] }
  | { type: 'lobby.table'; table: TableSummary }
  | { type: 'lobby.tableRemoved'; tableId: string }
  | { type: 'table.state'; table: TableSummary; mySeat: number | null; /** true = käyttäjä seuraa pöytää katsojana. */ spectating: boolean }
  | {
      type: 'game.view';
      tableId: string;
      /** Montako siirtoa pelissä on tehty; seuraava game.move lähetetään tällä seq:llä. */
      seq: number;
      view: ClientView;
      turn: TurnInfo;
    }
  | { type: 'game.event'; tableId: string; seq: number; events: GameEvent[] }
  | { type: 'game.over'; tableId: string; result: GameResult }
  | { type: 'chat.message'; tableId: string; from: UserSummary; text: string; at: string }
  | { type: 'pong' };

export type ErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'not_found'
  | 'table_full'
  | 'not_seated'
  | 'illegal_move'
  | 'stale_move'
  | 'config_error'
  | 'rate_limited'
  | 'forbidden'
  | 'conflict'
  | 'internal';

// ---------- REST ----------

export interface AuthResponse {
  token: string;
  user: UserSummary;
}

export interface GuestAuthRequest {
  displayName: string;
  avatarId?: string;
}

export interface RegisterPushRequest {
  platform: 'apns' | 'webpush';
  token: string;
  /** APNs: 'sandbox' | 'production'. */
  environment?: string;
}
