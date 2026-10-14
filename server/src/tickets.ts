// Lyhytikäiset kertakäyttöiset WS-liput selaimille (selaimen WebSocket ei voi asettaa Authorization-otsaketta).
// Lippu vaihdetaan REST-kutsulla (POST /ws-ticket, Authorization: Bearer) ja kulutetaan WS-upgradessa (?ticket=),
// jolloin pitkäikäinen sessiotoken ei päädy URL:iin (proxy-/palvelinlokit, selainhistoria). Vain muistissa.
// Lippu säilyttää sessiotokenin, jolla yhteyttä valvotaan kuten otsakkeella avattua yhteyttä (4401 vanhetessa).
//
// DoS: kokonaisraja ei koskaan estä myöntämistä (vanhin lippu häädetään), joten lippuja keräämällä ei voi
// estää muiden kirjautumista; lippu lunastetaan heti haun jälkeen, joten häätö osuu käytännössä vain
// hylättyihin lippuihin. Käyttäjäkohtainen myöntötahti rajoittaa yksittäisen session kuormaa.

import { randomBytes } from 'node:crypto';
import type { Limits } from './limits.ts';

interface Entry {
  userId: string;
  token: string;
  expiresAt: number;
}

type TicketLimits = Pick<Limits, 'wsTicketTtlMs' | 'maxWsTicketsPerUser' | 'maxWsTickets' | 'wsTicketIssuesPerUserPerMin'>;

export class TicketStore {
  /** Lisäysjärjestys = vanhenemisjärjestys (TTL vakio), joten vanhin on aina ensimmäinen. */
  private tickets = new Map<string, Entry>();
  private byUser = new Map<string, string[]>();
  /** Käyttäjän myöntöhetket viimeisen minuutin ajalta. */
  private issued = new Map<string, number[]>();
  private now: () => number;
  private limits: TicketLimits;

  constructor(now: () => number, limits: TicketLimits) {
    this.now = now;
    this.limits = limits;
  }

  get size(): number {
    return this.tickets.size;
  }

  private remove(ticket: string): void {
    const e = this.tickets.get(ticket);
    if (!e) return;
    this.tickets.delete(ticket);
    const list = this.byUser.get(e.userId);
    if (!list) return;
    const i = list.indexOf(ticket);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) this.byUser.delete(e.userId);
  }

  private sweep(t: number): void {
    for (const [k, e] of this.tickets) {
      if (e.expiresAt > t) break;
      this.remove(k);
    }
    for (const [u, times] of this.issued) {
      while (times.length > 0 && times[0] <= t - 60_000) times.shift();
      if (times.length === 0) this.issued.delete(u);
    }
  }

  /** Poistaa käyttäjän kaikki liput (tilin poisto). */
  revokeUser(userId: string): void {
    for (const t of [...(this.byUser.get(userId) ?? [])]) this.remove(t);
    this.issued.delete(userId);
  }

  /** Siivoaa vanhentuneet liput ja myöntölaskurit (ajastettu; muuten siivous tapahtuu vasta myönnön yhteydessä). Palauttaa poistettujen lippujen määrän. */
  purgeExpired(): number {
    const before = this.tickets.size;
    this.sweep(this.now());
    return before - this.tickets.size;
  }

  /** Palauttaa uuden lipun tai null, jos käyttäjän myöntötahti ylittyy. Rajojen ylittyessä vanhin lippu poistetaan. */
  issue(userId: string, token: string): string | null {
    const t = this.now();
    this.sweep(t);
    const times = this.issued.get(userId) ?? [];
    if (times.length >= this.limits.wsTicketIssuesPerUserPerMin) return null;
    times.push(t);
    this.issued.set(userId, times);

    const mine = this.byUser.get(userId) ?? [];
    while (mine.length >= this.limits.maxWsTicketsPerUser && mine.length > 0) this.remove(mine[0]);
    while (this.tickets.size >= this.limits.maxWsTickets) {
      const oldest = this.tickets.keys().next();
      if (oldest.done) break;
      this.remove(oldest.value);
    }
    const ticket = randomBytes(32).toString('base64url');
    this.tickets.set(ticket, { userId, token, expiresAt: t + this.limits.wsTicketTtlMs });
    const list = this.byUser.get(userId) ?? [];
    list.push(ticket);
    this.byUser.set(userId, list);
    return ticket;
  }

  /** Kuluttaa lipun (kertakäyttöinen). Palauttaa sessiotokenin tai null. */
  redeem(ticket: string): { userId: string; token: string } | null {
    if (typeof ticket !== 'string' || ticket.length > 64) return null;
    const e = this.tickets.get(ticket);
    if (!e) return null;
    this.remove(ticket);
    if (e.expiresAt <= this.now()) return null;
    return { userId: e.userId, token: e.token };
  }
}
