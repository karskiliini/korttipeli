// Yhteysrekisteri: käyttäjä -> avoimet WS-yhteydet. Viestien lähetys käyttäjälle.

import type { ServerMessage } from '@korttipeli/protocol';
import type { UserRow } from './store.ts';

export interface Client {
  id: string;
  user: UserRow;
  send(msg: ServerMessage): void;
  /** Sulkee yhteyden (WS-close-koodi + syy). */
  close?(code: number, reason: string): void;
}

export class Hub {
  private byUser = new Map<string, Set<Client>>();

  /** Palauttaa true, jos tämä on käyttäjän ensimmäinen yhteys. */
  add(c: Client): boolean {
    let set = this.byUser.get(c.user.id);
    if (!set) this.byUser.set(c.user.id, (set = new Set()));
    set.add(c);
    return set.size === 1;
  }

  /** Palauttaa true, jos käyttäjällä ei ole enää yhteyksiä. */
  remove(c: Client): boolean {
    const set = this.byUser.get(c.user.id);
    if (!set) return false;
    set.delete(c);
    if (set.size === 0) {
      this.byUser.delete(c.user.id);
      return true;
    }
    return false;
  }

  /** Käyttäjän yhteydet vanhimmasta uusimpaan (lisäysjärjestys). */
  connectionsOf(userId: string): Client[] {
    return [...(this.byUser.get(userId) ?? [])];
  }

  isConnected(userId: string): boolean {
    return this.byUser.has(userId);
  }

  sendToUser(userId: string, msg: ServerMessage): void {
    for (const c of this.byUser.get(userId) ?? []) c.send(msg);
  }

  all(): Client[] {
    return [...this.byUser.values()].flatMap((s) => [...s]);
  }
}
