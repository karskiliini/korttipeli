// Kirjautuminen: vieraskäyttäjät + HMAC-allekirjoitetut sessiotokenit.
// `AuthVerifier` on liitoskohta: Supabase-JWT ja Sign in with Apple lisätään myöhemmin
// uusina verifiereinä (ks. stubit alla), ilman muutoksia WS-/REST-koodiin.

import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { UserSummary } from '@korttipeli/protocol';
import type { Store, UserRow } from './store.ts';

export class AuthError extends Error {
  override name = 'AuthError';
}

export interface AuthVerifier {
  /** Palauttaa käyttäjän, jos token on kelvollinen; muuten null. Ei heitä. */
  verify(token: string): Promise<UserRow | null>;
}

export const DISPLAY_NAME_MAX = 24;
const AVATAR_RE = /^[A-Za-z0-9_-]{1,32}$/;
export const DEFAULT_AVATAR = 'default';
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export function validateDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') throw new AuthError('Nimi puuttuu');
  const name = raw.trim();
  const len = [...name].length;
  if (len < 1 || len > DISPLAY_NAME_MAX) throw new AuthError(`Nimen pituus pitää olla 1–${DISPLAY_NAME_MAX} merkkiä`);
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name)) throw new AuthError('Nimi sisältää kiellettyjä merkkejä');
  return name;
}

export function validateAvatarId(raw: unknown): string {
  if (raw === undefined || raw === null) return DEFAULT_AVATAR;
  if (typeof raw !== 'string' || !AVATAR_RE.test(raw)) throw new AuthError('Virheellinen avatarId');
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
      return await this.store.getUser(p.uid);
    } catch {
      return null;
    }
  }
}

/**
 * TODO (Supabase): tarkista Supabase-JWT (JWKS/HS256 SUPABASE_JWT_SECRET), hae/luo käyttäjä
 * auth_provider='supabase', external_id=sub. Nyt stubi: hylkää kaiken. Ei ulkoisia kutsuja.
 */
export class SupabaseJwtVerifier implements AuthVerifier {
  async verify(_token: string): Promise<UserRow | null> {
    return null;
  }
}

/** TODO (Sign in with Apple): validoi Applen identity token (JWKS appleid.apple.com). Stubi. */
export class AppleIdentityVerifier implements AuthVerifier {
  async verify(_token: string): Promise<UserRow | null> {
    return null;
  }
}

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
