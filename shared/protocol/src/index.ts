// Asiakas–palvelin-protokolla (WebSocket, JSON). Sama määrittely Swift- ja web-asiakkaille:
// jokainen viesti on { type, ...kentät }. Asiakkaan pyynnöissä on valinnainen `reqId`, jonka
// palvelin kaiuttaa vastaukseen (`ok` tai `error`), jotta asiakas voi yhdistää vastaukset.
//
// Yhteys: wss://<host>/ws, otsake Authorization: Bearer <sessiotoken> (selaimet: kertakäyttöinen ?ticket=, jonka saa POST /ws-ticket). Token saadaan REST-kutsulla POST /auth/guest
// (kehitys) tai POST /auth/apple / Supabase-JWT (tuotanto).

import type { Msg } from '@korttipeli/engine';
import type { BaseMove, ClientView, ConfigPreset, ConfigSchema, GameEvent, GameResult, PlayerIndex } from '@korttipeli/engine';

export * from './srv.ts';
export * from './animTiming.ts';

export const PROTOCOL_VERSION = 1;

// ---------- Yhteiset tietotyypit ----------

export type TableStatus = 'waiting' | 'playing' | 'finished';
export type Visibility = 'public' | 'private';

export interface UserSummary {
  id: string;
  displayName: string;
  avatarId: string;
}

/** Hahmojen id:t (docs/characters.md); ainoa lähde, asiakkaiden listat testataan tätä vasten. */
export const AVATAR_IDS: readonly string[] = [
  'napoleon', 'kleopatra', 'sibelius', 'einstein', 'da-vinci', 'mozart',
  'canth', 'curie', 'elisabet', 'kivi', 'shakespeare', 'tesla', 'mannerheim',
];

function hashString(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/**
 * Bottipaikan hahmo: deterministinen (pöydän id + paikka). Aloituskohta = hash(tableId) + paikka,
 * sitten edetään listassa ohittaen `taken`-joukon hahmot (pöydän ihmiset ja muut botit) niin kauan
 * kuin vapaita riittää; muuten sallitaan toisto.
 */
/**
 * Pelikohtainen oletus pöytäasetukselle `pileInspect` (lyöntipakan tutkiminen viuhkana), perusteluineen
 * rules/<peli>.md:ssä. Tikkipeleissä tikin kortit ovat julkisia, joten viuhka ei paljasta mitään; kerätyt
 * tikit/ottopakat ovat silti aina nurin. Epäselvissä peleissä pois päältä. Tuntematon peli -> false.
 */
export const PILE_INSPECT_DEFAULTS: Readonly<Record<string, boolean>> = {
  kasino: false,
  laistokasino: false,
  marjapussi: true,
  paskahousu: false,
  ramina: true,
  ristikontra: true,
  ristiseiska: false,
  seiskanvaihto: false,
  tractor: true,
};

export function pileInspectDefault(gameType: string): boolean {
  return PILE_INSPECT_DEFAULTS[gameType] ?? false;
}

export function pickBotAvatar(tableId: string, seatIndex: number, taken: ReadonlySet<string>): string {
  const n = AVATAR_IDS.length;
  const start = (hashString(tableId) + seatIndex) % n;
  for (let k = 0; k < n; k++) {
    const cand = AVATAR_IDS[(start + k) % n];
    if (!taken.has(cand)) return cand;
  }
  return AVATAR_IDS[start];
}

export interface SeatInfo {
  index: number;
  user: UserSummary | null;
  isBot: boolean;
  /**
   * (valinnainen) Bottipaikan hahmo (AVATAR_IDS); palvelin valitsee, joten kaikki asiakkaat näyttävät
   * saman. Puuttuu ihmis- ja vapailta paikoilta.
   */
  botAvatarId?: string;
  /** Onko pelaaja nyt yhteydessä (bottien osalta aina true). */
  connected: boolean;
  /**
   * (2.5, valinnainen) true = paikkaa pelaa väliaikaisesti botti, koska pelaaja ohitti kolme
   * vuoroaikarajaa peräkkäin. Palaa falseksi kun pelaaja tekee siirron itse tai yhdistää uudelleen.
   */
  autopilot?: boolean;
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
  /** (2.4, valinnainen; puuttuu = 0) Katsojien viive siirtoina. */
  spectatorDelayMoves?: number;
  /**
   * (valinnainen; puuttuu = vanha palvelin, käsittele pelin oletuksena `pileInspectDefault`/false) Pöytäasetus:
   * saako lyöntipakan tutkia viuhkana (SPEC §10). true = hover/pitkä painallus levittää pakan viuhkaksi; false =
   * ei tee mitään. Koskee kaikkia pöydän pelaajia ja katsojia tasapuolisesti; ei muutu pöydän elinaikana
   * (säilyy uusintapelissä ja palvelimen uudelleenkäynnistyksessä).
   */
  pileInspect?: boolean;
  /** (2.5, valinnainen) Pöydän järjestysnumero palvelimen sisällä ("pöytä 3"); ei pysy samana uudelleenkäynnistyksessä. */
  number?: number;
  createdBy: string;
  createdAt: string;
}

/** Katsoja pöydän katsojalistassa (table.state.spectators). */
export interface SpectatorInfo {
  user: UserSummary;
  /** Vastaanottaja on hiljentänyt tämän katsojan (palvelin ei jaa hänen viestejään vastaanottajalle). */
  muted: boolean;
}

export interface GameInfo {
  id: string;
  name: string;
  /** Englanninkielinen näyttönimi (puuttuessa name). */
  nameEn?: string;
  minPlayers: number;
  maxPlayers: number;
  /** (valinnainen) Uuden pöydän oletuspaikkamäärä. */
  defaultPlayers?: number;
  /** (valinnainen) Pelin oletus pöytäasetukselle `pileInspect` (käytetään, kun table.create ei sitä anna). */
  pileInspectDefault?: boolean;
  configSchema: ConfigSchema;
  presets: ConfigPreset<Record<string, unknown>>[];
}

export interface TurnInfo {
  /**
   * Paikat, jotka voivat tehdä siirron nyt (= GameModule.activePlayers). Valepaskassa mukana myös
   * vuoron ulkopuoliset epäilijät.
   */
  activeSeats: PlayerIndex[];
  /**
   * Paikat, joiden vuoroa peli odottaa (vuorokorostus, vuoroaikarengas). Valinnainen ja yhteensopiva:
   * puuttuessa kaikki activeSeats ovat vuoropaikkoja.
   */
  turnSeats?: PlayerIndex[];
  /**
   * ISO-aikaleima, jolloin vuoroaika umpeutuu (null = ei rajaa, vuoro on botilla/autopilotilla
   * tai viewer on katsoja). Usean aktiivisen paikan pelissä aikaisin määräaika. Umpeutuessa
   * palvelin pelaa siirron pelaajan puolesta bottilogiikalla.
   */
  deadline: string | null;
  /**
   * Valinnainen, taaksepäin yhteensopiva: ISO-aikaleima, jolloin palvelin tekee pelaajan puolesta pakkosiirron
   * (esim. paskahousun pakkonosto) ellei tämä ehdi siirtää itse. Asetettu vain kun vuorossa olevan ihmispaikan
   * ainoa laillinen siirto on pakkosiirto; puuttuu / null = ei ajastinta. Vain pakkosiirron tekijälle (ei vastustajille eikä katsojille: paljastaisi, ettei kädessä ole lyötävää).
   * Peruuntuu (kenttä pois seuraavasta game.view'stä) kun tila muuttuu. Laskuri = autoMoveAt - nyt.
   */
  autoMoveAt?: string | null;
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
      /**
       * (2.4, valinnainen, oletus 0, 0..100) Katsojat näkevät pelin N siirtoa jäljessä: heidän
       * game.view/game.event-viestinsä (seq mukaan lukien) kuvaavat tilaa seq-N. Katsojat saavat
       * vain 'spectator'-näkymän ja julkiset tapahtumat. Pelin päättyessä katsojille lähetetään
       * loput tapahtumat ja game.over heti.
       */
      spectatorDelayMoves?: number;
      /**
       * (valinnainen) Saako lyöntipakan tutkia viuhkana (pöytäasetus, SPEC §10). Puuttuessa pelin oletus
       * (`GameInfo.pileInspectDefault`, ks. PILE_INSPECT_DEFAULTS). Muu kuin boolean -> bad_request.
       */
      pileInspect?: boolean;
      /** VAIN KEHITYS (valinnainen): palvelimen KP_DEV_SCENARIOS=1 -tilassa aloittaa pelin valmiiksi pelatusta skenaariosta (esim. "paskahousu-hidden"). Muuten virhe. */
      devScenario?: string;
    }
  | { type: 'table.join'; reqId?: string; tableId: string; seat?: number }
  | { type: 'table.leave'; reqId?: string; tableId: string }
  | { type: 'table.spectate'; reqId?: string; tableId: string }
  | { type: 'table.addBot'; reqId?: string; tableId: string; seat?: number }
  /** Isäntä täyttää tyhjät paikat boteilla ja aloittaa heti. Muuten peli alkaa kun kaikki paikat ovat täynnä. */
  | { type: 'table.start'; reqId?: string; tableId: string }
  /**
   * Uusi peli: pelin päätyttyä kuka tahansa pöydässä istuva ihminen aloittaa saman pelin samoilla säännöillä ja samoilla
   * paikoilla uudelleen (uusi siemen, jakaja siirtyy seuraavalle myötäpäivään). Kesken pelin poistuneiden paikat
   * vapautuvat: jos kaikki paikat ovat täynnä peli alkaa heti, muuten pöytä palaa odotustilaan (`status: 'waiting'`).
   */
  | { type: 'table.rematch'; reqId?: string; tableId: string }
  | { type: 'game.move'; reqId?: string; tableId: string; move: BaseMove; /** Asiakkaan näkemä siirtonumero (vanhentuneen siirron torjunta). */ seq: number }
  | { type: 'game.resync'; reqId?: string; tableId: string }
  | { type: 'chat.send'; reqId?: string; tableId: string; text: string }
  /** (valinnainen, uusi) Hiljennä katsoja omassa näkymässäsi: palvelin ei jaa hänen chat-viestejään sinulle. Pöytäkohtainen; kuka tahansa pöydän osallistuja. */
  | { type: 'table.mute'; reqId?: string; tableId: string; userId: string }
  | { type: 'table.unmute'; reqId?: string; tableId: string; userId: string }
  /** (valinnainen, uusi) Bannaa katsoja pöydästä (vain pöydässä istuva ihmispelaaja; pelaajaa ei voi bannata). Pysyvä: katsoja ei voi liittyä tähän pöytään uudelleen katsojana eikä pelaajana. */
  | { type: 'table.ban'; reqId?: string; tableId: string; userId: string }
  | { type: 'ping'; reqId?: string }
  /**
   * VAIN KEHITYS (animaatiojono.md 3.11): asiakas kertoo jonon levätessä näyttämänsä käden (`seq` = näytetty vaihe).
   * Palvelin vertaa sitä `state.hands[seat]`iin, jos `seq` on pöydän nykyinen, ja vastaa `dev.checkResult`illa.
   * Tuotannossa hylätään.
   */
  | { type: 'dev.check'; reqId?: string; tableId: string; seq: number; hand: string[] };

// ---------- Palvelin → asiakas ----------

export type ServerMessage =
  | { type: 'welcome'; protocolVersion: number; user: UserSummary; games: GameInfo[] }
  | { type: 'ok'; reqId: string; tableId?: string }
  /** VAIN KEHITYS: vastaus `dev.check`iin. `match` = asiakkaan käsi vastaa palvelimen kättä (tai `seq` oli vanhentunut: `stale`). */
  | { type: 'dev.checkResult'; reqId?: string; tableId: string; seq: number; match: boolean; stale?: boolean; server?: string[] }
  /** `message` = suomenkielinen teksti (varalle); `msg` (valinnainen) = rakenteinen viesti (`srv.*`), jonka asiakas kääntää omalla kielellään. */
  | { type: 'error'; reqId?: string; code: ErrorCode; message: string; msg?: Msg }
  | { type: 'lobby.snapshot'; tables: TableSummary[] }
  | { type: 'lobby.table'; table: TableSummary }
  | { type: 'lobby.tableRemoved'; tableId: string }
  | {
      type: 'table.state';
      table: TableSummary;
      mySeat: number | null;
      /** true = käyttäjä seuraa pöytää katsojana. */
      spectating: boolean;
      /** (valinnainen) Pöydän katsojat; `muted` = vastaanottaja on hiljentänyt tämän katsojan. Puuttuu vanhoilta palvelimilta. */
      spectators?: SpectatorInfo[];
    }
  /** (valinnainen, uusi) Sinut on bannattu pöydästä: katsojana olo päättyi eikä pöytään voi liittyä uudelleen. Asiakas palaa lobbyyn ilmoituksella. */
  | { type: 'table.banned'; tableId: string; message: string; msg?: Msg }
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
  /**
   * (2.5, uusi) Tiedotus pelaajalle omasta paikasta. Vanhat asiakkaat voivat ohittaa tuntemattoman tyypin.
   * kind: 'turn_reminder' (puolet vuoroajasta kulunut; seat = oma paikka),
   * 'turn_timeout' (aikakatkaisu, botti pelasi puolestasi),
   * 'autopilot_on' (3 peräkkäistä aikakatkaisua, botti pelaa kunnes teet siirron tai yhdistät uudelleen),
   * 'autopilot_off', 'replaced_by_bot' (table.leave kesken pelin: paikka siirtyi botille, peli jatkuu).
   */
  | { type: 'table.notice'; tableId: string; kind: TableNoticeKind; seat: number; message: string; msg?: Msg }
  | { type: 'pong' };

export type TableNoticeKind = 'turn_reminder' | 'turn_timeout' | 'autopilot_on' | 'autopilot_off' | 'replaced_by_bot';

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

/** POST /auth/exchange: ulkoinen identiteettitoken (Supabase access_token / Apple identityToken) → oma sessiotoken (`AuthResponse`). */
export interface ExchangeAuthRequest {
  provider: 'supabase' | 'apple';
  token: string;
  /** Pakollinen Applella: pyynnössä (`request.nonce`) käytetyn arvon alkuperäinen muoto (rawNonce); tokenin `nonce`-claim = sha256hex(nonce). */
  nonce?: string;
  /** Vain Apple, valinnainen: `ASAuthorizationAppleIDCredential.authorizationCode` (UTF-8). Palvelin vaihtaa sen refresh tokeniksi ja mitätöi tilin poistossa (jos konfiguroitu). */
  authorizationCode?: string;
}

export interface AuthResponse {
  token: string;
  user: UserSummary;
}

/** POST /ws-ticket (Authorization: Bearer) → lyhytikäinen kertakäyttöinen lippu WS-yhteyden avaamiseen: /ws?ticket=<ticket>. */
export interface WsTicketResponse {
  ticket: string;
  expiresInSec: number;
}

/** DELETE /account (Authorization: Bearer) → tili poistettu: sessiot, push-tokenit ja ulkoiset linkit pois, näyttönimi anonymisoitu
 *  (`DELETED_USER_NAME`), WS-yhteydet suljettu, paikat pöydissä vapautettu/botille. Token ei ole sen jälkeen voimassa. */
export interface DeleteAccountResponse {
  ok: true;
}

/** Ilmoituksen syy (POST /reports). */
export const REPORT_REASONS = ['offensive', 'harassment', 'spam', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** POST /reports (Authorization: Bearer): ilmoita pöytächatin viesti/käyttäjä. `text` on asiakkaan näkemä (suodatettu) viesti sellaisenaan. Palvelin varmistaa, että se välitettiin ilmoittajalle kyseisessä pöydässä viimeisen tunnin aikana (muuten 404); tallennettava teksti on palvelimen muistama alkuperäinen, max 300 merkkiä. */
export interface ReportRequest {
  reportedUserId: string;
  tableId: string;
  text: string;
  reason: ReportReason;
}
export interface ReportResponse {
  ok: true;
}

/** GET /blocks → estetyt käyttäjät (nimi anonymisoitu, jos tili poistettu). POST /blocks {userId} → estä; DELETE /blocks/<userId> → poista esto. */
export interface BlocksResponse {
  blocked: UserSummary[];
}
export interface BlockRequest {
  userId: string;
}

/** Poistetun käyttäjän näyttönimi (uusinnoissa ja päättyneissä pöydissä). */
export const DELETED_USER_NAME = 'Poistettu pelaaja';

export interface GuestAuthRequest {
  displayName: string;
  avatarId?: string;
}

export interface RegisterPushRequest {
  platform: 'apns' | 'webpush';
  token: string;
  /** APNs: 'sandbox' | 'production'. */
  environment?: string;
  /** (valinnainen) Laitteen/selaimen kieli: push-ilmoitukset lähetetään tällä kielellä (oletus fi). Päivitetään uudelleenrekisteröinnillä. */
  lang?: 'fi' | 'en';
}

/**
 * Web Push: `token` on PushSubscription.toJSON() merkkijonona: {"endpoint":"https://…","keys":{"p256dh":"…","auth":"…"}}
 * (endpoint vain tunnetuilta push-palveluilta). Julkinen VAPID-avain haetaan GET /push/vapid-public-key.
 * Payload (JSON, salattu): {title, body, deepLink, tableId, kind}.
 */
export interface WebPushSubscriptionJson {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** GET /push/vapid-public-key → julkinen avain (base64url, 65 tavua) tai null jos Web Push ei ole käytössä. */
export interface VapidPublicKeyResponse {
  publicKey: string | null;
}

/**
 * Push-ilmoituksen payload (APNs): aps.alert.body = "Sinun vuorosi – <Peli>, pöytä <n>",
 * lisäksi mukana kentät `deepLink` ("korttipeli://table/<tableId>"), `tableId` ja `kind`
 * ('turn' | 'turn_reminder'). Asiakas avaa pöydän deepLinkistä ja tekee yhteyden WS:llä.
 * Push lähetetään vain jos käyttäjällä ei ole WS-yhteyttä.
 */
export interface PushPayloadFields {
  deepLink: string;
  tableId: string;
  kind: 'turn' | 'turn_reminder';
}
