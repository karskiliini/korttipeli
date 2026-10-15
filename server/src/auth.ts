// Kirjautuminen: vieraskäyttäjät + HMAC-allekirjoitetut sessiotokenit.
// `AuthVerifier` on liitoskohta. Supabase-JWT ja Sign in with Apple vaihdetaan omaksi sessiotokeniksi
// `POST /auth/exchange`:ssa, joten WS-/REST-koodi näkee vain omat tokenit.

import type { JsonWebKey } from 'node:crypto';
import { createHash, createHmac, createPublicKey, randomBytes, randomUUID, timingSafeEqual, verify as cryptoVerify } from 'node:crypto';
import { renderSrv, srv, type Msg, type UserSummary } from '@korttipeli/protocol';
import type { Store, UserRow } from './store.ts';
import { ServerError, type Logger } from './errors.ts';

export class AuthError extends Error {
  override name = 'AuthError';
  /** Rakenteinen viesti (asiakas kääntää); `message` on sen suomenkielinen teksti. */
  msg?: Msg;
  constructor(message: Msg | string) {
    super(typeof message === 'string' ? message : renderSrv(message, 'fi'));
    if (typeof message !== 'string') this.msg = message;
  }
}

/** Verifier täyttää tähän lisätietoa onnistuneesta tarkistuksesta (Apple: tokenin `aud` = client id). */
export interface VerifyInfo {
  aud?: string;
  sub?: string;
}

export interface AuthVerifier {
  /** Palauttaa käyttäjän, jos token on kelvollinen; muuten null. Ei heitä. */
  verify(token: string, opts?: { nonce?: string; info?: VerifyInfo }): Promise<UserRow | null>;
}

/** Tilin poiston jälkeen rivi jää kantaan merkinnällä `auth_provider='deleted'`; sellaiselle ei myönnetä sessioita eikä tokeneita hyväksytä. */
export const DELETED_PROVIDER = 'deleted';

export const DISPLAY_NAME_MAX = 24;
const AVATAR_RE = /^[A-Za-z0-9_-]{1,32}$/;
export const DEFAULT_AVATAR = 'default';
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export function validateDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') throw new AuthError(srv('auth.nameMissing'));
  const name = raw.trim();
  const len = [...name].length;
  if (len < 1 || len > DISPLAY_NAME_MAX) throw new AuthError(srv('auth.nameLength', { max: DISPLAY_NAME_MAX }));
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name)) throw new AuthError(srv('auth.nameChars'));
  return name;
}

export function validateAvatarId(raw: unknown): string {
  if (raw === undefined || raw === null) return DEFAULT_AVATAR;
  if (typeof raw !== 'string' || !AVATAR_RE.test(raw)) throw new AuthError(srv('auth.badAvatar'));
  return raw;
}

export function toSummary(u: UserRow): UserSummary {
  return { id: u.id, displayName: u.displayName, avatarId: u.avatarId };
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

interface TokenPayload {
  sid: string;
  uid: string;
  exp: number;
}

/** Token: `v1.<payload>.<hmac>`. Palvelin tarkistaa lisäksi, että sessio on yhä tietokannassa. */
export class TokenAuth implements AuthVerifier {
  private secret: Buffer;
  private store: Store;
  private now: () => number;

  constructor(store: Store, secret: string, now: () => number = Date.now) {
    if (!secret || secret.length < 16) throw new Error('AUTH_SECRET puuttuu tai on liian lyhyt (väh. 16 merkkiä)');
    this.secret = Buffer.from(secret);
    this.store = store;
    this.now = now;
  }

  private sign(body: string): string {
    return b64(createHmac('sha256', this.secret).update(body).digest());
  }

  async createGuest(displayName: unknown, avatarId?: unknown): Promise<{ token: string; user: UserRow }> {
    const user: UserRow = {
      id: randomUUID(),
      displayName: validateDisplayName(displayName),
      avatarId: validateAvatarId(avatarId),
      authProvider: 'guest',
      externalId: null,
      createdAt: new Date(this.now()).toISOString(),
    };
    await this.store.createUser(user);
    return { token: await this.issue(user.id), user };
  }

  async issue(userId: string): Promise<string> {
    // Kilpailu `DELETE /account`:n kanssa: poistettu (tai poistuva) käyttäjä ei saa uutta sessiota.
    const u = await this.store.getUser(userId);
    if (!u || u.authProvider === DELETED_PROVIDER) throw new ServerError('unauthorized', srv('auth.accountDeleted'));
    const created = this.now();
    const sid = randomUUID();
    const exp = created + SESSION_TTL_MS;
    await this.store.createSession({
      id: sid, userId, createdAt: new Date(created).toISOString(), expiresAt: new Date(exp).toISOString(),
    });
    const body = b64(JSON.stringify({ sid, uid: userId, exp } satisfies TokenPayload));
    const head = `v1.${body}`;
    return `${head}.${this.sign(head)}`;
  }

  async verify(token: string): Promise<UserRow | null> {
    try {
      if (typeof token !== 'string' || token.length > 1024) return null;
      const parts = token.split('.');
      if (parts.length !== 3 || parts[0] !== 'v1') return null;
      const head = `${parts[0]}.${parts[1]}`;
      const given = Buffer.from(parts[2], 'base64url');
      const want = Buffer.from(this.sign(head), 'base64url');
      if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
      const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as TokenPayload;
      if (typeof p.sid !== 'string' || typeof p.uid !== 'string' || typeof p.exp !== 'number') return null;
      if (p.exp <= this.now()) return null;
      const session = await this.store.getSession(p.sid);
      if (!session || session.userId !== p.uid) return null;
      const user = await this.store.getUser(p.uid);
      // Myös silloin kun sessiorivi ehti syntyä poiston jälkeen (rinnakkainen exchange).
      return user && user.authProvider !== DELETED_PROVIDER ? user : null;
    } catch {
      return null;
    }
  }
}

// ---------------------------------------------------------------------------
// Ulkoiset tunnistajat (Supabase JWT, Sign in with Apple). Vain node:crypto, ei riippuvuuksia.
// Verifier validoi tokenin ja hakee/luo käyttäjän; oma sessiotoken annetaan `POST /auth/exchange`:ssa.
// ---------------------------------------------------------------------------

/** JWKS:n haku: palauttaa jäsennellyn JSON:n tai heittää. Injektoitavissa (testit, ei verkkoa). */
export type JwksFetch = (url: string) => Promise<unknown>;

const JWKS_TIMEOUT_MS = 5000;
const JWKS_MAX_BYTES = 64 * 1024;
const JWT_MAX_LENGTH = 4096;

export const defaultJwksFetch: JwksFetch = async (url) => {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(JWKS_TIMEOUT_MS), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`JWKS-haku epäonnistui: ${res.status}`);
  const text = await res.text();
  if (text.length > JWKS_MAX_BYTES) throw new Error('JWKS liian suuri');
  return JSON.parse(text);
};

export interface JwksClientOptions {
  fetch?: JwksFetch;
  now?: () => number;
  /** Avainjoukon voimassaolo välimuistissa (ms). Oletus 10 min. */
  ttlMs?: number;
  /** Vähimmäisväli hakuyritysten välillä (ms); rajoittaa uudelleenhaut tuntemattomalla kid:llä. Oletus 30 s. */
  minRefetchMs?: number;
}

/** JWKS-välimuisti: haku vanhentuessa tai tuntemattomalla kid:llä (taajuusrajoitettuna). Vanhat avaimet säilyvät haun epäonnistuessa. */
export class JwksClient {
  private keys = new Map<string, JsonWebKey>();
  private fetchedAt = -Infinity;
  private lastAttempt = -Infinity;
  private inflight: Promise<void> | null = null;
  private fetchFn: JwksFetch;
  private now: () => number;
  private ttlMs: number;
  private minRefetchMs: number;

  readonly url: string;

  constructor(url: string, opts: JwksClientOptions = {}) {
    this.url = url;
    this.fetchFn = opts.fetch ?? defaultJwksFetch;
    this.now = opts.now ?? Date.now;
    this.ttlMs = opts.ttlMs ?? 10 * 60_000;
    this.minRefetchMs = opts.minRefetchMs ?? 30_000;
  }

  async getKey(kid: string): Promise<JsonWebKey | null> {
    const t = this.now();
    const stale = t - this.fetchedAt >= this.ttlMs;
    if ((stale || !this.keys.has(kid)) && t - this.lastAttempt >= this.minRefetchMs) {
      this.inflight ??= this.refresh().finally(() => { this.inflight = null; });
    }
    if (this.inflight) await this.inflight;
    return this.keys.get(kid) ?? null;
  }

  private async refresh(): Promise<void> {
    this.lastAttempt = this.now();
    try {
      const body = (await this.fetchFn(this.url)) as { keys?: unknown } | null;
      if (!body || !Array.isArray(body.keys)) return;
      const next = new Map<string, JsonWebKey>();
      for (const k of body.keys.slice(0, 50)) {
        if (k && typeof k === 'object' && typeof (k as { kid?: unknown }).kid === 'string') next.set((k as { kid: string }).kid, k as JsonWebKey);
      }
      this.keys = next;
      this.fetchedAt = this.now();
    } catch {
      // Säilytä vanhat avaimet; seuraava yritys aikaisintaan minRefetchMs:n päästä.
    }
  }
}

interface ParsedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signingInput: string;
  signature: Buffer;
}

const B64URL_RE = /^[A-Za-z0-9_-]+$/;

function parseJwt(token: unknown): ParsedJwt | null {
  if (typeof token !== 'string' || token.length === 0 || token.length > JWT_MAX_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts.every((p) => B64URL_RE.test(p))) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const isObj = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x);
    if (!isObj(header) || !isObj(payload)) return null;
    return { header, payload, signingInput: `${parts[0]}.${parts[1]}`, signature: Buffer.from(parts[2], 'base64url') };
  } catch {
    return null;
  }
}

/** Epäsymmetrinen allekirjoitus JWK:lla. kty/crv on sidottava algoritmiin (ei algoritmisekaannusta). */
function verifyAsymmetric(alg: 'ES256' | 'RS256', jwk: JsonWebKey, jwt: ParsedJwt): boolean {
  try {
    if (alg === 'ES256' && !(jwk.kty === 'EC' && jwk.crv === 'P-256')) return false;
    if (alg === 'RS256' && jwk.kty !== 'RSA') return false;
    if (typeof jwk.alg === 'string' && jwk.alg !== alg) return false;
    if (typeof jwk.use === 'string' && jwk.use !== 'sig') return false;
    const key = createPublicKey({ key: jwk, format: 'jwk' });
    const data = Buffer.from(jwt.signingInput);
    if (alg === 'ES256') {
      if (jwt.signature.length !== 64) return false;
      return cryptoVerify('sha256', data, { key, dsaEncoding: 'ieee-p1363' }, jwt.signature);
    }
    return cryptoVerify('sha256', data, key, jwt.signature);
  } catch {
    return false;
  }
}

function verifyHs256(secret: Buffer, jwt: ParsedJwt): boolean {
  const want = createHmac('sha256', secret).update(jwt.signingInput).digest();
  return jwt.signature.length === want.length && timingSafeEqual(jwt.signature, want);
}

/** exp (pakollinen), nbf (valinnainen), iss, aud. Aika sekunteina. */
function claimsValid(p: Record<string, unknown>, nowMs: number, iss: string | null, audOk: (aud: string[]) => boolean): boolean {
  const nowS = nowMs / 1000;
  if (typeof p.exp !== 'number' || !Number.isFinite(p.exp) || p.exp <= nowS) return false;
  if (p.nbf !== undefined && (typeof p.nbf !== 'number' || p.nbf > nowS)) return false;
  if (iss !== null && p.iss !== iss) return false;
  const aud = typeof p.aud === 'string' ? [p.aud] : Array.isArray(p.aud) && p.aud.every((a) => typeof a === 'string') ? (p.aud as string[]) : null;
  if (!aud || !audOk(aud)) return false;
  return typeof p.sub === 'string' && p.sub.length > 0 && p.sub.length <= 128;
}

/** Ulkoisen tilin oletusnimi. Sähköpostista ei johdeta nimeä (näkyisi muille pelaajille = yksityisyysvuoto). */
export const DEFAULT_EXTERNAL_NAME = 'Pelaaja';

async function findOrCreateExternal(store: Store, provider: string, sub: string, displayName: string, nowMs: number): Promise<UserRow> {
  return store.findOrCreateExternalUser({
    id: randomUUID(), displayName: validateDisplayName(displayName), avatarId: DEFAULT_AVATAR,
    authProvider: provider, externalId: sub, createdAt: new Date(nowMs).toISOString(),
  });
}

export interface SupabaseVerifierOptions {
  /** HS256-salaisuus (SUPABASE_JWT_SECRET). */
  jwtSecret?: string;
  /** Projektin URL (SUPABASE_URL): antaa issuerin `${url}/auth/v1` ja JWKS-osoitteen. */
  url?: string;
  fetch?: JwksFetch;
  now?: () => number;
  jwksTtlMs?: number;
  jwksMinRefetchMs?: number;
}

/**
 * Supabase-JWT: HS256 vain SUPABASE_JWT_SECRETillä, ES256/RS256 vain JWKS:llä (kid täsmättävä).
 * Ilman kumpaakaan asetusta hylkää kaiken. Käyttäjä: auth_provider='supabase', external_id=sub.
 */
export class SupabaseJwtVerifier implements AuthVerifier {
  private secret: Buffer | null;
  private issuer: string | null;
  private jwks: JwksClient | null;
  private now: () => number;
  private store: Store;

  constructor(store: Store, opts: SupabaseVerifierOptions = {}) {
    this.store = store;
    this.now = opts.now ?? Date.now;
    this.secret = opts.jwtSecret ? Buffer.from(opts.jwtSecret) : null;
    const base = opts.url ? opts.url.replace(/\/+$/, '') : null;
    this.issuer = base ? `${base}/auth/v1` : null;
    this.jwks = base
      ? new JwksClient(`${base}/auth/v1/.well-known/jwks.json`, { fetch: opts.fetch, now: this.now, ttlMs: opts.jwksTtlMs, minRefetchMs: opts.jwksMinRefetchMs })
      : null;
  }

  get enabled(): boolean {
    return this.secret !== null || this.jwks !== null;
  }

  async verify(token: string): Promise<UserRow | null> {
    try {
      const jwt = parseJwt(token);
      if (!jwt) return null;
      const alg = jwt.header.alg;
      let ok = false;
      if (alg === 'HS256') {
        ok = this.secret !== null && verifyHs256(this.secret, jwt);
      } else if (alg === 'ES256' || alg === 'RS256') {
        const kid = jwt.header.kid;
        if (this.jwks && typeof kid === 'string' && kid.length > 0 && kid.length <= 128) {
          const jwk = await this.jwks.getKey(kid);
          ok = jwk !== null && verifyAsymmetric(alg, jwk, jwt);
        }
      }
      if (!ok) return null;
      if (!claimsValid(jwt.payload, this.now(), this.issuer, (aud) => aud.includes('authenticated'))) return null;
      return await findOrCreateExternal(this.store, 'supabase', jwt.payload.sub as string, DEFAULT_EXTERNAL_NAME, this.now());
    } catch {
      return null;
    }
  }
}

export const APPLE_ISSUER = 'https://appleid.apple.com';
export const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';

export interface AppleVerifierOptions {
  /** Sallitut aud-arvot (sovelluksen bundle id / Services ID). Tyhjä = verifier pois päältä. */
  bundleIds: string[];
  fetch?: JwksFetch;
  now?: () => number;
  jwksTtlMs?: number;
  jwksMinRefetchMs?: number;
  /** Muistissa pidettävien käytettyjen tokenien enimmäismäärä (oletus 10 000; vanhin pudotetaan). */
  maxUsedTokens?: number;
}

const sha256Hex = (s: string) => createHash('sha256').update(s).digest('hex');

/** Sign in with Apple -identity token: RS256, iss appleid.apple.com, aud ∈ bundleIds. Käyttäjä: auth_provider='apple'. */
export class AppleIdentityVerifier implements AuthVerifier {
  private bundleIds: Set<string>;
  private jwks: JwksClient;
  private now: () => number;
  private store: Store;
  /** Käytetyt identity tokenit (sha256) -> exp (ms); estää saman tokenin uudelleenkäytön exp-aikaan asti. Vain muistissa. */
  private used = new Map<string, number>();
  private maxUsed: number;

  constructor(store: Store, opts: AppleVerifierOptions) {
    this.store = store;
    this.maxUsed = opts.maxUsedTokens ?? 10_000;
    this.now = opts.now ?? Date.now;
    this.bundleIds = new Set(opts.bundleIds.map((b) => b.trim()).filter(Boolean));
    this.jwks = new JwksClient(APPLE_JWKS_URL, { fetch: opts.fetch, now: this.now, ttlMs: opts.jwksTtlMs, minRefetchMs: opts.jwksMinRefetchMs });
  }

  get enabled(): boolean {
    return this.bundleIds.size > 0;
  }

  /** Merkitsee tokenin käytetyksi; false jos se oli jo käytetty. Synkroninen, joten rinnakkaiset pyynnöt eivät molemmat läpäise. */
  private markUsed(token: string, expMs: number): boolean {
    const t = this.now();
    const key = sha256Hex(token);
    if (this.used.has(key)) return false;
    if (this.used.size >= this.maxUsed) {
      for (const [k, exp] of this.used) if (exp <= t) this.used.delete(k);
      while (this.used.size >= this.maxUsed) this.used.delete(this.used.keys().next().value as string);
    }
    this.used.set(key, expMs);
    return true;
  }

  async verify(token: string, opts?: { nonce?: string; info?: VerifyInfo }): Promise<UserRow | null> {
    try {
      if (!this.enabled) return null;
      // Nonce on pakollinen: tokenin `nonce`-claim = sha256hex(rawNonce), jonka asiakas lähettää tokenin mukana.
      const raw = opts?.nonce;
      if (typeof raw !== 'string' || raw.length === 0 || raw.length > 256) return null;
      const jwt = parseJwt(token);
      if (!jwt || jwt.header.alg !== 'RS256') return null;
      const kid = jwt.header.kid;
      if (typeof kid !== 'string' || kid.length === 0 || kid.length > 128) return null;
      const jwk = await this.jwks.getKey(kid);
      if (!jwk || !verifyAsymmetric('RS256', jwk, jwt)) return null;
      if (!claimsValid(jwt.payload, this.now(), APPLE_ISSUER, (aud) => aud.some((a) => this.bundleIds.has(a)))) return null;
      const claim = jwt.payload.nonce;
      if (typeof claim !== 'string') return null;
      const want = Buffer.from(sha256Hex(raw));
      const given = Buffer.from(claim.toLowerCase());
      if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
      if (!this.markUsed(token, (jwt.payload.exp as number) * 1000)) return null;
      if (opts?.info) {
        const aud = typeof jwt.payload.aud === 'string' ? [jwt.payload.aud] : (jwt.payload.aud as string[]);
        opts.info.aud = aud.find((a) => this.bundleIds.has(a));
        opts.info.sub = jwt.payload.sub as string;
      }
      return await findOrCreateExternal(this.store, 'apple', jwt.payload.sub as string, DEFAULT_EXTERNAL_NAME, this.now());
    } catch {
      return null;
    }
  }
}

/** Rakentaa ulkoiset verifierit ympäristömuuttujista; pois päältä olevat jätetään pois. Ei verkkokutsuja rakentaessa. */
export function externalVerifiersFromEnv(store: Store, env: Record<string, string | undefined>): Partial<Record<ExternalProvider, AuthVerifier>> {
  const out: Partial<Record<ExternalProvider, AuthVerifier>> = {};
  const supabase = new SupabaseJwtVerifier(store, { jwtSecret: env.SUPABASE_JWT_SECRET || undefined, url: env.SUPABASE_URL || undefined });
  if (supabase.enabled) out.supabase = supabase;
  const apple = new AppleIdentityVerifier(store, { bundleIds: (env.APPLE_BUNDLE_IDS ?? '').split(',') });
  if (apple.enabled) out.apple = apple;
  return out;
}

export interface SupabaseAdminOptions {
  url: string;
  serviceRoleKey: string;
  fetch?: typeof fetch;
}

/** Env `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` -> admin-asetukset (tilin poisto Supabasesta); muuten null. */
export function supabaseAdminFromEnv(env: Record<string, string | undefined>): SupabaseAdminOptions | null {
  const url = env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, serviceRoleKey: key } : null;
}

/** Poistaa käyttäjän Supabase Authista (`DELETE /auth/v1/admin/users/{sub}`). Epäonnistuminen kirjataan, ei heitetä; 404 = jo poissa. Palauttaa true jos poisto onnistui. */
export async function deleteSupabaseUser(admin: SupabaseAdminOptions, sub: string, logger: Logger): Promise<boolean> {
  try {
    const f = admin.fetch ?? fetch;
    const res = await f(`${admin.url.replace(/\/+$/, '')}/auth/v1/admin/users/${encodeURIComponent(sub)}`, {
      method: 'DELETE',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: { apikey: admin.serviceRoleKey, authorization: `Bearer ${admin.serviceRoleKey}` },
    });
    if (res.ok || res.status === 404) return true;
    logger.error(`Supabase-käyttäjän poisto epäonnistui: HTTP ${res.status}`);
  } catch (e) {
    logger.error('Supabase-käyttäjän poisto epäonnistui', e);
  }
  return false;
}

export type ExternalProvider = 'supabase' | 'apple';

/** Kokeilee verifiereitä järjestyksessä. */
export class CompositeVerifier implements AuthVerifier {
  private verifiers: AuthVerifier[];
  constructor(verifiers: AuthVerifier[]) {
    this.verifiers = verifiers;
  }
  async verify(token: string): Promise<UserRow | null> {
    for (const v of this.verifiers) {
      const u = await v.verify(token);
      if (u) return u;
    }
    return null;
  }
}

/** Kehitysavain, kun AUTH_SECRET puuttuu. */
export function generateDevSecret(): string {
  return randomBytes(32).toString('hex');
}
