// Sign in with Apple: tunnuksen mitätöinti tilin poistossa (App Store 5.1.1(v)).
// Kirjautumisessa vaihdetaan `authorizationCode` refresh tokeniksi (POST /auth/token) ja tallennetaan se; tilin poistossa
// refresh token mitätöidään (POST /auth/revoke). Pois päältä, ellei APPLE_TEAM_ID + APPLE_KEY_ID + .p8-avain ole asetettu.
// Vain node:crypto; HTTP-kutsut kulkevat injektoitavan fetchin kautta (testit eivät kutsu Applea).

import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Logger } from './errors.ts';

export const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
export const APPLE_REVOKE_URL = 'https://appleid.apple.com/auth/revoke';
const CLIENT_SECRET_TTL_SEC = 5 * 60; // Apple sallii enintään 6 kk
const TIMEOUT_MS = 5000;

export type AppleFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; redirect: 'error'; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export interface AppleSignInConfig {
  teamId: string;
  keyId: string;
  /** .p8-avaimen PEM (myös `\n`-escapeilla). */
  privateKey: string;
}

const b64url = (b: Buffer | string): string => Buffer.from(b).toString('base64url');

function jwtClaims(jwt: string): { sub?: unknown; aud?: unknown } | null {
  try {
    const p = JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return p && typeof p === 'object' ? p : null;
  } catch {
    return null;
  }
}

export class AppleSignInClient {
  private key: KeyObject;
  private cfg: AppleSignInConfig;
  private fetchFn: AppleFetch;
  private now: () => number;
  private logger: Logger;

  constructor(cfg: AppleSignInConfig, opts: { fetch?: AppleFetch; now?: () => number; logger: Logger }) {
    this.cfg = cfg;
    this.key = createPrivateKey(cfg.privateKey.includes('\\n') ? cfg.privateKey.replace(/\\n/g, '\n') : cfg.privateKey);
    this.fetchFn = opts.fetch ?? (fetch as unknown as AppleFetch);
    this.now = opts.now ?? Date.now;
    this.logger = opts.logger;
  }

  /** ES256-JWT (raaka r||s): iss = team id, sub = client id, aud = appleid.apple.com. */
  clientSecret(clientId: string): string {
    const iat = Math.floor(this.now() / 1000);
    const header = b64url(JSON.stringify({ alg: 'ES256', kid: this.cfg.keyId }));
    const payload = b64url(JSON.stringify({ iss: this.cfg.teamId, iat, exp: iat + CLIENT_SECRET_TTL_SEC, aud: 'https://appleid.apple.com', sub: clientId }));
    const sig = sign('sha256', Buffer.from(`${header}.${payload}`), { key: this.key, dsaEncoding: 'ieee-p1363' });
    return `${header}.${payload}.${b64url(sig)}`;
  }

  private async post(url: string, form: Record<string, string>): Promise<{ ok: boolean; status: number; text: string }> {
    const res = await this.fetchFn(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams(form).toString(),
    });
    return { ok: res.ok, status: res.status, text: (await res.text()).slice(0, 4096) };
  }

  /**
   * Vaihtaa authorizationCoden refresh tokeniksi; null jos epäonnistuu (kirjataan, ei heitetä).
   * `expectedSub`: varmennetun identity tokenin sub; vastauksen id_tokenin (suoraan Applelta TLS:llä) sub:n ja aud:n pitää täsmätä,
   * ettei toisen käyttäjän koodilla tallenneta tokenia väärälle tilille.
   */
  async exchangeCode(code: string, clientId: string, expectedSub?: string): Promise<string | null> {
    try {
      const r = await this.post(APPLE_TOKEN_URL, { grant_type: 'authorization_code', code, client_id: clientId, client_secret: this.clientSecret(clientId) });
      if (!r.ok) {
        this.logger.warn(`Apple-koodin vaihto epäonnistui: HTTP ${r.status}`);
        return null;
      }
      const body = JSON.parse(r.text) as { refresh_token?: unknown; id_token?: unknown };
      if (expectedSub !== undefined) {
        const claims = typeof body.id_token === 'string' ? jwtClaims(body.id_token) : null;
        if (!claims || claims.sub !== expectedSub || (claims.aud !== clientId && !(Array.isArray(claims.aud) && claims.aud.includes(clientId)))) {
          this.logger.warn('Apple-koodin vaihto: id_token ei vastaa kirjautunutta käyttäjää; refresh token hylätty');
          return null;
        }
      }
      const t = body.refresh_token;
      if (typeof t !== 'string' || t.length === 0 || t.length > 2048) {
        this.logger.warn('Apple-koodin vaihto: vastauksessa ei refresh_tokenia');
        return null;
      }
      return t;
    } catch (e) {
      this.logger.warn('Apple-koodin vaihto epäonnistui', e);
      return null;
    }
  }

  /** Mitätöi refresh tokenin; true jos Apple hyväksyi. Ei heitä. */
  async revoke(refreshToken: string, clientId: string): Promise<boolean> {
    try {
      const r = await this.post(APPLE_REVOKE_URL, { client_id: clientId, client_secret: this.clientSecret(clientId), token: refreshToken, token_type_hint: 'refresh_token' });
      if (r.ok) return true;
      this.logger.warn(`Apple-tunnuksen mitätöinti epäonnistui: HTTP ${r.status}`);
    } catch (e) {
      this.logger.warn('Apple-tunnuksen mitätöinti epäonnistui', e);
    }
    return false;
  }
}

/** Env: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_SIGNIN_PRIVATE_KEY (PEM) tai APPLE_SIGNIN_PRIVATE_KEY_FILE. Puuttuessa tai virheellisenä null + lokirivi. */
export function appleSignInFromEnv(env: Record<string, string | undefined>, logger: Logger, opts: { fetch?: AppleFetch; now?: () => number } = {}): AppleSignInClient | null {
  const teamId = env.APPLE_TEAM_ID;
  const keyId = env.APPLE_KEY_ID;
  let privateKey = env.APPLE_SIGNIN_PRIVATE_KEY;
  try {
    if (!privateKey && env.APPLE_SIGNIN_PRIVATE_KEY_FILE) privateKey = readFileSync(env.APPLE_SIGNIN_PRIVATE_KEY_FILE, 'utf8');
    if (!teamId || !keyId || !privateKey) {
      logger.info('Sign in with Apple -tunnuksen mitätöinti pois käytöstä (APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_SIGNIN_PRIVATE_KEY[_FILE] puuttuu).');
      return null;
    }
    return new AppleSignInClient({ teamId, keyId, privateKey }, { ...opts, logger });
  } catch (e) {
    logger.error('Sign in with Apple -avaimen luku epäonnistui; tunnuksen mitätöinti pois käytöstä', e);
    return null;
  }
}
