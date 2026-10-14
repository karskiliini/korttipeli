// Palvelimen käyttö- ja suojarajat. Kaikki ovat ohitettavissa `createServer({ limits })`-optiolla.

export interface Limits {
  /** Käyttäjän luomia pöytiä (waiting + playing) enintään. */
  maxTablesPerUser: number;
  /** Pöytiä (waiting + playing) yhteensä. */
  maxTables: number;
  /** Samanaikaisia WS-yhteyksiä per käyttäjä; ylitys sulkee vanhimman yhteyden. */
  maxConnectionsPerUser: number;
  /** Katsojia per pöytä. */
  maxSpectatorsPerTable: number;
  /** Pöytiä, joita käyttäjä voi katsoa yhtä aikaa. */
  maxSpectatedTablesPerUser: number;
  /** Yhden yhteyden käsittelemättömien viestien jonon enimmäispituus; ylitys → rate_limited + sulku. */
  maxQueuedMessages: number;
  /** Odottava pöytä poistetaan, kun yksikään istuva ihminen ei ole ollut yhteydessä näin kauan (ms). */
  waitingTableTtlMs: number;
  /** Vieraskirjautumisia per IP / min. */
  guestLoginsPerIpPerMin: number;
  /** Vieraskirjautumisia yhteensä / min. */
  guestLoginsGlobalPerMin: number;
  /** `POST /auth/exchange` -yrityksiä per IP / min. */
  exchangesPerIpPerMin: number;
  /** `POST /auth/exchange` -yrityksiä yhteensä / min. */
  exchangesGlobalPerMin: number;
  /** Kuinka usein (ms) avoimen WS-yhteyden sessio tarkistetaan viestin yhteydessä. */
  sessionCheckIntervalMs: number;
  /** WS-lipun voimassaoloaika (ms). */
  wsTicketTtlMs: number;
  /** Lunastamattomia WS-lippuja per käyttäjä; ylitys poistaa vanhimman. */
  maxWsTicketsPerUser: number;
  /** Lunastamattomia WS-lippuja yhteensä; ylitys poistaa vanhimman (ei koskaan estä myöntämistä). */
  maxWsTickets: number;
  /** WS-lippujen myöntöjä per käyttäjä / min; ylitys → 429. */
  wsTicketIssuesPerUserPerMin: number;
  /** Chat-ilmoituksia (`POST /reports`) per käyttäjä / tunti; ylitys → 429. */
  reportsPerUserPerHour: number;
  /** Estettyjä käyttäjiä per käyttäjä enintään. */
  maxBlocksPerUser: number;
  /** Luota X-Forwarded-For-otsakkeeseen (vain luotetun käänteisproxyn takana). */
  trustProxy: boolean;
}

export const DEFAULT_LIMITS: Limits = {
  maxTablesPerUser: 5,
  maxTables: 2000,
  maxConnectionsPerUser: 5,
  maxSpectatorsPerTable: 50,
  maxSpectatedTablesPerUser: 10,
  maxQueuedMessages: 100,
  waitingTableTtlMs: 30 * 60_000,
  guestLoginsPerIpPerMin: 20,
  guestLoginsGlobalPerMin: 600,
  exchangesPerIpPerMin: 30,
  exchangesGlobalPerMin: 600,
  sessionCheckIntervalMs: 60_000,
  wsTicketTtlMs: 30_000,
  maxWsTicketsPerUser: 5,
  maxWsTickets: 10_000,
  wsTicketIssuesPerUserPerMin: 30,
  reportsPerUserPerHour: 10,
  maxBlocksPerUser: 200,
  trustProxy: false,
};

export function resolveLimits(l?: Partial<Limits>): Limits {
  return { ...DEFAULT_LIMITS, ...(l ?? {}) };
}
