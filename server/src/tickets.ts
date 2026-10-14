// Lyhytikäiset kertakäyttöiset WS-liput selaimille (selaimen WebSocket ei voi asettaa Authorization-otsaketta).
// Lippu vaihdetaan REST-kutsulla (POST /ws-ticket, Authorization: Bearer) ja kulutetaan WS-upgradessa (?ticket=),
// jolloin pitkäikäinen sessiotoken ei päädy URL:iin (proxy-/palvelinlokit, selainhistoria). Vain muistissa.
// Lippu säilyttää sessiotokenin, jolla yhteyttä valvotaan kuten otsakkeella avattua yhteyttä (4401 vanhetessa).

import { randomBytes } from 'node:crypto';
import type { Limits } from './limits.ts';

interface Entry {
  userId: string;
  token: string;
  expiresAt: number;
}

export class TicketStore {
  private tickets = new Map<string, Entry>(); // lisäysjärjestys = vanhin ensin
  private now: () => number;
  private limits: Pick<Limits, 'wsTicketTtlMs' | 'maxWsTicketsPerUser' | 'maxWsTickets'>;

  constructor(now: () => number, limits: Pick<Limits, 'wsTicketTtlMs' | 'maxWsTicketsPerUser' | 'maxWsTickets'>) {
    this.now = now;
    this.limits = limits;
  }

  get size(): number {
    return this.tickets.size;
  }

  private sweep(): void {
    const t = this.now();
    for (const [k, e] of this.tickets) if (e.expiresAt <= t) this.tickets.delete(k);
  }

  /** Palauttaa uuden lipun tai null, jos kokonaisraja täynnä. Käyttäjän rajan ylittyessä vanhin lippu poistetaan. */
  issue(userId: string, token: string): string | null {
    this.sweep();
    const mine = [...this.tickets].filter(([, e]) => e.userId === userId);
    for (const [k] of mine.slice(0, Math.max(0, mine.length - this.limits.maxWsTicketsPerUser + 1))) this.tickets.delete(k);
    if (this.tickets.size >= this.limits.maxWsTickets) return null;
    const ticket = randomBytes(32).toString('base64url');
    this.tickets.set(ticket, { userId, token, expiresAt: this.now() + this.limits.wsTicketTtlMs });
    return ticket;
  }

  /** Kuluttaa lipun (kertakäyttöinen). Palauttaa sessiotokenin tai null. */
  redeem(ticket: string): { userId: string; token: string } | null {
    if (typeof ticket !== 'string' || ticket.length > 64) return null;
    const e = this.tickets.get(ticket);
    if (!e) return null;
    this.tickets.delete(ticket);
    if (e.expiresAt <= this.now()) return null;
    return { userId: e.userId, token: e.token };
  }
}
