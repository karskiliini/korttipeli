// Sovelluksen ohjain: yhteys, tila ja toiminnot (peilaa iOS:n AppModel). Riippuvuudet ovat
// injektoitavissa, jotta logiikka on testattavissa ilman selainta.

import type { LabeledMove, Msg } from '@korttipeli/engine';
import { subscribeLocale, t } from '../i18n/index.ts';
import type { AuthResponse, ClientMessage, ExchangeAuthRequest, GuestAuthRequest, ReportRequest, ServerMessage, UserSummary, Visibility } from '@korttipeli/protocol';
import { GameConnection, ServerError, UnauthorizedError, wsUrl } from '../net/connection.ts';
import type { CloseReason, ConnectionOptions, ConnectionState } from '../net/connection.ts';
import { blockUser, deleteAccount, exchangeLogin, fetchBlocks, fetchWsTicket, guestLogin, reportUser, unblockUser } from '../net/rest.ts';
import type { PushOutcome } from '../net/push.ts';
import { closeTable, fastForwardTable, finishStep, initialState, openTable, reduceConnection, reduceServerMessage, setBlocked } from './reducer.ts';
import type { AppState } from './reducer.ts';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ControllerDeps {
  storage: StorageLike;
  location: { protocol: string; host: string };
  /** Hakee kertakäyttöisen WS-lipun tokenilla (oletus: POST /api/ws-ticket). 401 → UnauthorizedError. */
  fetchTicket?: (token: string) => Promise<string>;
  login?: (req: GuestAuthRequest) => Promise<AuthResponse>;
  /** Ulkoinen kirjautuminen (oletus: POST /api/auth/exchange). */
  exchange?: (req: ExchangeAuthRequest) => Promise<AuthResponse>;
  /** Poistaa tilin palvelimelta tokenilla (oletus: DELETE /api/account). */
  deleteAccount?: (token: string) => Promise<void>;
  /** Moderointi-REST (oletus: /api/reports, /api/blocks). */
  reportUser?: (token: string, req: ReportRequest) => Promise<void>;
  fetchBlocks?: (token: string) => Promise<UserSummary[]>;
  blockUser?: (token: string, userId: string) => Promise<void>;
  unblockUser?: (token: string, userId: string) => Promise<void>;
  /** Luo yhteyden; testeissä korvataan mockilla. */
  makeConnection?: (
    options: ConnectionOptions,
    handlers: ConstructorParameters<typeof GameConnection>[1],
  ) => Pick<GameConnection, 'start' | 'stop' | 'send' | 'request'>;
  connectionOptions?: Partial<ConnectionOptions>;
  /** Web Push -tilaus (oletus: ei mitään). `prompt` = saa kysyä lupaa. Testeissä mock. */
  enablePush?: (token: string, opts: { prompt: boolean }) => Promise<PushOutcome>;
  /** Peruu Web Push -tilauksen selaimessa (oletus: ei mitään). */
  disablePush?: () => Promise<unknown>;
}

export const TOKEN_KEY = 'korttipeli.token';
export const NAME_KEY = 'korttipeli.displayName';
export const AVATAR_KEY = 'korttipeli.avatarId';
export const FINNISH_INDEX_KEY = 'korttipeli.finnishIndex';
export const FOUR_COLOR_KEY = 'korttipeli.fourColor';
export const PUSH_ASKED_KEY = 'korttipeli.pushAsked';
/** '1' = käyttäjä on kytkenyt ilmoitukset pois. */
export const PUSH_OFF_KEY = 'korttipeli.pushOff';

export interface CreateTableOptions {
  gameType: string;
  variantConfig: Record<string, unknown>;
  seats: number;
  visibility: Visibility;
  turnTimeoutSec: number;
  fillWithBots: boolean;
  /** Lyöntipakan tutkiminen viuhkana (pöytäasetus, SPEC §10); puuttuessa pelin oletus. */
  pileInspect?: boolean;
  /** VAIN KEHITYS: palvelimen KP_DEV_SCENARIOS=1 -tilan skenaario (`?devScenario=`). */
  devScenario?: string;
}

export class AppController {
  private state: AppState = initialState();
  private listeners = new Set<() => void>();
  private conn: Pick<GameConnection, 'start' | 'stop' | 'send' | 'request'> | null = null;

  private readonly deps: ControllerDeps;

  constructor(deps: ControllerDeps) {
    this.deps = deps;
    // Kielen vaihtuessa päivitetään push-ilmoitusten kieli palvelimella (hiljainen uudelleenrekisteröinti).
    subscribeLocale(() => this.syncPushLanguage());
  }

  private syncPushLanguage(): void {
    const token = this.deps.storage.getItem(TOKEN_KEY);
    if (!this.deps.enablePush || !token || this.state.phase !== 'signedIn' || !this.pushEnabled()) return;
    void this.deps.enablePush(token, { prompt: false }).catch(() => {});
  }

  getState = (): AppState => this.state;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(next: AppState): void {
    if (next === this.state) return;
    this.state = next;
    for (const l of [...this.listeners]) l();
  }

  private update(fn: (s: AppState) => AppState): void {
    this.set(fn(this.state));
  }

  // ---------- Kirjautuminen ----------

  /** Palauttaa tallennetun session (token localStoragessa) ja yhdistää. */
  restoreSession(): boolean {
    const token = this.deps.storage.getItem(TOKEN_KEY);
    if (!token) return false;
    this.update((s) => ({ ...s, phase: 'signedIn' }));
    this.connect(token);
    return true;
  }

  async signInAsGuest(displayName: string, avatarId: string): Promise<void> {
    const name = displayName.trim();
    if (!name) {
      this.update((s) => ({ ...s, errorMessage: t('err.enterName') }));
      return;
    }
    try {
      const auth = await (this.deps.login ?? ((r) => guestLogin(r)))({ displayName: name, avatarId });
      this.deps.storage.setItem(TOKEN_KEY, auth.token);
      this.deps.storage.setItem(NAME_KEY, name);
      this.deps.storage.setItem(AVATAR_KEY, avatarId);
      this.update((s) => ({ ...s, phase: 'signedIn', user: auth.user, errorMessage: null }));
      this.connect(auth.token);
    } catch (e) {
      this.update((s) => ({ ...s, errorMessage: e instanceof Error ? e.message : t('err.loginFailed') }));
    }
  }

  /** Ulkoinen kirjautuminen (esim. Supabase-sähköposti): vaihtaa tokenin omaksi sessioksi ja jatkaa kuten vieraskirjautuminen. */
  async signInExternal(req: ExchangeAuthRequest): Promise<boolean> {
    try {
      const auth = await (this.deps.exchange ?? ((r) => exchangeLogin(r)))(req);
      this.deps.storage.setItem(TOKEN_KEY, auth.token);
      this.deps.storage.setItem(NAME_KEY, auth.user.displayName);
      this.deps.storage.setItem(AVATAR_KEY, auth.user.avatarId);
      this.update((s) => ({ ...s, phase: 'signedIn', user: auth.user, errorMessage: null }));
      this.connect(auth.token);
      return true;
    } catch (e) {
      this.update((s) => ({ ...s, errorMessage: e instanceof Error ? e.message : t('err.loginFailed') }));
      return false;
    }
  }

  signOut(message: string | null = null): void {
    this.conn?.stop();
    this.conn = null;
    this.deps.storage.removeItem(TOKEN_KEY);
    this.set({ ...initialState(), errorMessage: message });
  }

  /** Poistaa tilin palvelimelta ja kirjaa ulos. Epäonnistuessa jäädään kirjautuneeksi ja näytetään virhe. Palauttaa true, kun tili poistui. */
  async deleteAccount(): Promise<boolean> {
    const token = this.deps.storage.getItem(TOKEN_KEY);
    if (!token) return false;
    try {
      await (this.deps.deleteAccount ?? ((t) => deleteAccount(t)))(token);
    } catch (e) {
      // 401: sessio on jo mitätöity → tili on käytännössä poissa tai vanhentunut; kirjaudutaan ulos.
      if (!(e instanceof UnauthorizedError)) {
        this.update((s) => ({ ...s, errorMessage: e instanceof Error ? e.message : t('err.deleteAccountFailed') }));
        return false;
      }
    }
    await this.deps.disablePush?.().catch(() => {});
    for (const k of [NAME_KEY, AVATAR_KEY, PUSH_ASKED_KEY, PUSH_OFF_KEY]) this.deps.storage.removeItem(k);
    this.signOut(t('err.accountDeleted'));
    return true;
  }

  /** Ajaa moderointikutsun tokenilla. Palauttaa virheviestin tai null onnistuessa; 401 kirjaa ulos. */
  private async moderate(fn: (token: string) => Promise<void>): Promise<string | null> {
    const token = this.deps.storage.getItem(TOKEN_KEY);
    if (!token) return t('err.signInFirst');
    try {
      await fn(token);
      return null;
    } catch (e) {
      if (e instanceof UnauthorizedError) {
        this.signOut(t('err.sessionExpired'));
        return t('err.sessionExpired');
      }
      return e instanceof Error ? e.message : t('err.actionFailed');
    }
  }

  /** Ilmoittaa chat-viestin (App Store 1.2). Palauttaa virheviestin tai null. */
  reportUser(req: ReportRequest): Promise<string | null> {
    return this.moderate((t) => (this.deps.reportUser ?? ((tok, r) => reportUser(tok, r)))(t, req));
  }

  /** Estää käyttäjän ja piilottaa heti hänen viestinsä. Palauttaa virheviestin tai null. */
  async blockUser(user: UserSummary): Promise<string | null> {
    const err = await this.moderate((t) => (this.deps.blockUser ?? ((tok, id) => blockUser(tok, id)))(t, user.id));
    if (err === null) {
      this.update((s) => setBlocked(s, s.blocked.some((u) => u.id === user.id) ? s.blocked : [...s.blocked, user]));
    }
    return err;
  }

  /** Poistaa eston. Palauttaa virheviestin tai null. */
  async unblockUser(userId: string): Promise<string | null> {
    const err = await this.moderate((t) => (this.deps.unblockUser ?? ((tok, id) => unblockUser(tok, id)))(t, userId));
    if (err === null) this.update((s) => ({ ...s, blocked: s.blocked.filter((u) => u.id !== userId) }));
    return err;
  }

  /** Lataa estolistan palvelimelta (yhteyden muodostuttua tai estolistaa avattaessa). Palauttaa virheviestin tai null. */
  async loadBlocks(): Promise<string | null> {
    let list: UserSummary[] = [];
    const err = await this.moderate(async (t) => {
      list = await (this.deps.fetchBlocks ?? ((tok) => fetchBlocks(tok)))(t);
    });
    if (err === null) this.update((s) => setBlocked(s, list));
    return err;
  }

  private connect(token: string): void {
    this.conn?.stop();
    const options: ConnectionOptions = {
      url: async () => wsUrl(await (this.deps.fetchTicket ?? ((t) => fetchWsTicket(t)))(token), this.deps.location),
      ...this.deps.connectionOptions };
    const handlers = {
      onState: (c: ConnectionState) => {
        this.update((s) => reduceConnection(s, c));
        if (c === 'connected') this.onConnected();
      },
      onMessage: (m: ServerMessage) => this.update((s) => reduceServerMessage(s, m)),
      onClosed: (r: CloseReason) => {
        if (r === 'unauthorized') this.signOut(t('err.sessionExpired'));
        else
          this.update((s) => ({
            ...s,
            errorMessage: t('err.tooManyConnections'),
          }));
      },
    };
    this.conn = this.deps.makeConnection ? this.deps.makeConnection(options, handlers) : new GameConnection(options, handlers);
    this.conn.start();
  }

  /**
   * Web Push: lupaa kysytään vain kerran, ensimmäisen pöytään liittymisen/perustamisen yhteydessä
   * (kutsutaan synkronisesti käyttäjän klikkauksesta, jotta selain sallii kyselyn). Jo annettu lupa
   * uusitaan hiljaa yhteyden muodostuessa.
   */
  private pushDone = false;
  private pushPromptedThisSession = false;
  private maybeEnablePush(prompt: boolean): void {
    const enable = this.deps.enablePush;
    const token = this.deps.storage.getItem(TOKEN_KEY);
    if (!enable || !token || this.pushEnabled() === false) return;
    if (prompt) {
      // Kysely vain kerran per sessio; pysyvä merkintä vasta kun käyttäjä todella vastasi
      // (kyselyn sulkeminen valitsematta → kysytään uudelleen seuraavan session ensimmäisellä pöydällä).
      if (this.deps.storage.getItem(PUSH_ASKED_KEY) || this.pushPromptedThisSession) return;
      this.pushPromptedThisSession = true;
      this.pushDone = true;
      void enable(token, { prompt }).then((o) => this.markAsked(o), () => {});
      return;
    }
    if (this.pushDone) return;
    this.pushDone = true;
    void enable(token, { prompt }).catch(() => {});
  }

  private markAsked(outcome: PushOutcome): void {
    if (outcome !== 'dismissed') this.deps.storage.setItem(PUSH_ASKED_KEY, '1');
  }

  /** Onko ilmoitukset käyttäjän puolesta päällä (ei tarkoita että lupa on annettu). */
  pushEnabled(): boolean {
    return this.deps.storage.getItem(PUSH_OFF_KEY) !== '1';
  }

  /** Asetuskytkin: päälle (kysyy luvan tarvittaessa; kutsu käyttäjän klikkauksesta) tai pois (peruu tilauksen). */
  async setPushEnabled(on: boolean): Promise<PushOutcome | null> {
    if (!on) {
      this.deps.storage.setItem(PUSH_OFF_KEY, '1');
      await this.deps.disablePush?.().catch(() => {});
      return null;
    }
    this.deps.storage.removeItem(PUSH_OFF_KEY);
    const token = this.deps.storage.getItem(TOKEN_KEY);
    if (!this.deps.enablePush || !token) return null;
    const outcome = await this.deps.enablePush(token, { prompt: true }).catch((): PushOutcome => 'error');
    this.markAsked(outcome);
    return outcome;
  }

  private onConnected(): void {
    const conn = this.conn;
    if (!conn) return;
    this.maybeEnablePush(false);
    void this.loadBlocks();
    void conn.request({ type: 'lobby.subscribe' }).catch(() => {});
    for (const id of Object.keys(this.state.sessions)) this.resync(id);
  }

  /** Hakee pöydän tilan; jos ei ole paikalla, seurataan katsojana. */
  private resync(tableId: string): void {
    const conn = this.conn;
    if (!conn) return;
    conn.request({ type: 'game.resync', tableId }).catch(async (e: unknown) => {
      if (e instanceof ServerError && (e.code === 'not_seated' || e.code === 'not_found')) {
        try {
          await conn.request({ type: 'table.spectate', tableId });
        } catch {
          /* pöytä poistunut */
        }
      }
    });
  }

  // ---------- Toiminnot ----------

  private async run(msg: ClientMessage, failure: string): Promise<{ tableId?: string } | null> {
    if (!this.conn) {
      this.update((s) => ({ ...s, errorMessage: t('err.noConnection') }));
      return null;
    }
    try {
      return await this.conn.request(msg);
    } catch (e) {
      this.update((s) => ({ ...s, errorMessage: e instanceof Error && e.message ? e.message : failure }));
      return null;
    }
  }

  /** Avaa pöydän näkymän (resync = hae tila palvelimelta, esim. osoitteesta avattaessa). */
  openTable(id: string, resync = false): void {
    this.update((s) => openTable(s, id));
    if (resync) this.resync(id);
  }

  closeTable(id: string): void {
    this.update((s) => closeTable(s, id));
  }

  async createTable(opts: CreateTableOptions): Promise<string | null> {
    this.maybeEnablePush(true);
    const reply = await this.run({ type: 'table.create', ...opts }, t('err.createFailed'));
    if (!reply?.tableId) return null;
    this.openTable(reply.tableId);
    return reply.tableId;
  }

  async join(tableId: string, seat?: number): Promise<void> {
    this.maybeEnablePush(true);
    const r = await this.run({ type: 'table.join', tableId, ...(seat !== undefined ? { seat } : {}) }, t('err.joinFailed'));
    if (r) this.openTable(tableId);
  }

  async spectate(tableId: string): Promise<void> {
    const r = await this.run({ type: 'table.spectate', tableId }, t('err.spectateFailed'));
    if (r) this.openTable(tableId);
  }

  async leave(tableId: string): Promise<void> {
    const r = await this.run({ type: 'table.leave', tableId }, t('err.leaveFailed'));
    if (r) this.closeTable(tableId);
  }

  /** Uusi peli samalla porukalla ja säännöillä (pelin päätyttyä; kuka tahansa istuva pelaaja). */
  async rematch(tableId: string): Promise<void> {
    await this.run({ type: 'table.rematch', tableId }, t('err.rematchFailed'));
  }

  async startTable(tableId: string): Promise<void> {
    await this.run({ type: 'table.start', tableId }, t('err.startFailed'));
  }

  async addBot(tableId: string): Promise<void> {
    await this.run({ type: 'table.addBot', tableId }, t('err.addBotFailed'));
  }

  /** Hiljentää (tai poistaa hiljennyksen) katsojalta vain omassa näkymässä; palvelin ei jaa hänen viestejään. */
  async muteSpectator(tableId: string, userId: string, muted: boolean): Promise<void> {
    await this.run({ type: muted ? 'table.mute' : 'table.unmute', tableId, userId }, t('err.muteFailed'));
  }

  /** Bannaa katsojan pöydästä (vain pöydässä istuva pelaaja). Palauttaa true jos onnistui. */
  async banSpectator(tableId: string, userId: string): Promise<boolean> {
    return (await this.run({ type: 'table.ban', tableId, userId }, t('err.banFailed'))) !== null;
  }

  async sendChat(tableId: string, text: string): Promise<void> {
    const trimmed = text.trim();
    if (trimmed) await this.run({ type: 'chat.send', tableId, text: trimmed }, t('err.chatFailed'));
  }

  /** Animaatiojono: käynnissä oleva vaihe on valmis (useStepPlayer). */
  finishStep(tableId: string, seq: number, epoch: number): void {
    this.update((s) => finishStep(s, tableId, seq, epoch));
  }

  /** Animaatiojono: pikakelaus uusimpaan tilaan (taustalta paluu, 3.7). */
  fastForward(tableId: string): void {
    this.update((s) => fastForwardTable(s, tableId));
  }

  /** VAIN KEHITYS (animaatiojono.md 3.11): lähettää näytetyn käden palvelimen vertailtavaksi. Hiljainen, jos ei yhteyttä. */
  devCheck(tableId: string, seq: number, hand: string[]): void {
    try {
      this.conn?.send({ type: 'dev.check', tableId, seq, hand });
    } catch {
      /* ei yhteyttä */
    }
  }

  /** Lähettää siirron pöydän viimeisimmällä seq:llä. */
  async sendMove(move: LabeledMove, tableId: string): Promise<void> {
    const session = this.state.sessions[tableId];
    if (!session || !this.conn) return;
    try {
      await this.conn.request({ type: 'game.move', tableId, move: move.move, seq: session.seq });
    } catch (e) {
      this.moveFailed(e, tableId);
    }
  }

  private moveFailed(e: unknown, tableId: string): void {
    const message = e instanceof Error && e.message ? e.message : t('err.moveFailed');
    this.update((s) => (s.sessions[tableId] ? { ...s, sessions: { ...s.sessions, [tableId]: { ...s.sessions[tableId], message } } } : s));
    if (e instanceof ServerError && e.code === 'stale_move') {
      try {
        this.conn?.send({ type: 'game.resync', tableId });
      } catch {
        /* ei yhteyttä */
      }
    }
  }

  /**
   * Lähettää siirron, jota ei ole legalMoves-listassa (Tractor: lista on otos). Palvelin ratkaisee laillisuuden: laittomasta
   * siirrosta palautetaan sääntöviesti, muut virheet näytetään kuten tavallisessa siirrossa. Null = siirto meni läpi tai virhe näytettiin.
   */
  async tryMove(move: LabeledMove['move'], tableId: string): Promise<Msg | null> {
    const session = this.state.sessions[tableId];
    if (!session || !this.conn) return null;
    try {
      await this.conn.request({ type: 'game.move', tableId, move, seq: session.seq });
    } catch (e) {
      if (e instanceof ServerError && e.code === 'illegal_move' && e.msg) return e.msg;
      this.moveFailed(e, tableId);
    }
    return null;
  }

  /**
   * Yrittää laitonta siirtoa palvelimella (ei vaikuta tilaan): palauttaa estävän säännön viestin (`eng.rule.*`) tai null,
   * jos selitystä ei saatu. Kutsutaan vain siirrolle, jonka asiakas tietää laittomaksi.
   */
  async explainIllegal(move: LabeledMove['move'], tableId: string): Promise<Msg | null> {
    const session = this.state.sessions[tableId];
    if (!session || !this.conn) return null;
    try {
      await this.conn.request({ type: 'game.move', tableId, move, seq: session.seq });
    } catch (e) {
      if (e instanceof ServerError && e.code === 'illegal_move' && e.msg) return e.msg;
    }
    return null;
  }

  dismissToast(id?: number): void {
    this.update((s) => (id === undefined || s.toast?.id === id ? { ...s, toast: null } : s));
  }

  clearError(): void {
    this.update((s) => (s.errorMessage ? { ...s, errorMessage: null } : s));
  }
}
