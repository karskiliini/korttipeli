// Supabase Auth REST ilman supabase-js:ää: sähköpostikoodi (OTP) -kirjautuminen. Tuloksena Supabasen access_token,
// jonka asiakas vaihtaa omaksi sessiotokeniksi (`POST /auth/exchange`, provider 'supabase').

import { t } from '../i18n/index.ts';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/** Lukee asetukset Vite-ympäristöstä (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Puuttuva/tyhjä = null (sähköpostikirjautuminen piilossa). */
export function supabaseConfigFromEnv(env: Record<string, unknown> = import.meta.env as Record<string, unknown>): SupabaseConfig | null {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim().replace(/\/+$/, '') : '';
  const anonKey = typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';
  return url && anonKey ? { url, anonKey } : null;
}

async function call(cfg: SupabaseConfig, path: string, body: unknown, fetchFn: typeof fetch, failMsg: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetchFn(`${cfg.url}/auth/v1${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: cfg.anonKey },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(t('err.authUnreachable'));
  }
  if (res.ok) return res;
  if (res.status === 429) throw new Error(t('err.tooManyAttempts'));
  throw new Error(failMsg);
}

/** Lähettää sähköpostiin kertakäyttökoodin (luo käyttäjän tarvittaessa). */
export async function sendEmailCode(cfg: SupabaseConfig, email: string, fetchFn: typeof fetch = fetch): Promise<void> {
  await call(cfg, '/otp', { email, create_user: true }, fetchFn, t('err.sendCodeFailed'));
}

/** Tarkistaa sähköpostikoodin ja palauttaa Supabasen access_tokenin. */
export async function verifyEmailCode(cfg: SupabaseConfig, email: string, token: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const res = await call(cfg, '/verify', { type: 'email', email, token }, fetchFn, t('err.codeInvalid'));
  const body = (await res.json().catch(() => ({}))) as { access_token?: unknown };
  if (typeof body.access_token !== 'string' || !body.access_token) throw new Error(t('err.loginFailed'));
  return body.access_token;
}
