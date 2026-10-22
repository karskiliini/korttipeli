// Lobby: tilaajat ja lobby.snapshot / lobby.table / lobby.tableRemoved -jakelu.
// Vain julkiset pöydät näkyvät lobbyssa; yksityiseen pöytään liitytään id:llä.

import type { ServerMessage, TableSummary } from '@korttipeli/protocol';
import type { Client } from './hub.ts';

interface Subscription {
  client: Client;
  gameType: string | null;
}

export class Lobby {
  private subs = new Map<string, Subscription>();

  subscribe(client: Client, gameType: string | null, tables: TableSummary[]): void {
    this.subs.set(client.id, { client, gameType });
    client.send({ type: 'lobby.snapshot', tables: tables.filter((t) => this.matches(gameType, t)) });
  }

  unsubscribe(clientId: string): void {
    this.subs.delete(clientId);
  }

  private matches(gameType: string | null, t: TableSummary): boolean {
    return t.visibility === 'public' && (gameType === null || t.gameType === gameType);
  }

  publishTable(table: TableSummary): void {
    for (const s of this.subs.values()) {
      if (this.matches(s.gameType, table)) s.client.send({ type: 'lobby.table', table });
    }
  }

  /** Poisto lähetetään kaikille tilaajille (asiakas ohittaa tuntemattoman id:n). */
  publishRemoved(tableId: string): void {
    const msg: ServerMessage = { type: 'lobby.tableRemoved', tableId };
    for (const s of this.subs.values()) s.client.send(msg);
  }
}

import { GAMES } from '@korttipeli/engine';
import { pileInspectDefault } from '@korttipeli/protocol';
import type { GameInfo } from '@korttipeli/protocol';

export function gameInfos(): GameInfo[] {
  return GAMES.map((g) => ({
    id: g.id,
    name: g.name,
    nameEn: g.nameEn,
    minPlayers: g.minPlayers,
    maxPlayers: g.maxPlayers,
    ...(g.defaultPlayers !== undefined ? { defaultPlayers: g.defaultPlayers } : {}),
    pileInspectDefault: pileInspectDefault(g.id),
    configSchema: g.configSchema,
    presets: g.presets as GameInfo['presets'],
  }));
}
