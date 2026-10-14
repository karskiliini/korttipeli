import type { AuthResponse, BlockRequest, BlocksResponse, ExchangeAuthRequest, GuestAuthRequest, ReportRequest, UserSummary, WsTicketResponse } from '@korttipeli/protocol';
import { UnauthorizedError } from './connection.ts';

/** REST-kutsut. `base` on "/api" (dev-proxy poistaa etuliitteen) tai palvelimen osoite. */
async function postAuth(
  path: string,
  req: GuestAuthRequest | ExchangeAuthRequest,
  base = '/api',
  fetchFn: typeof fetch = fetch,
): Promise<AuthResponse> {
  let res: Response;
  try {
    res = await fetchFn(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(req),
    });
  } catch {
    throw new Error('Palvelimeen ei saatu yhteyttä.');
  }
  if (!res.ok) {
    let msg = '';
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      msg = body.error?.message ?? '';
    } catch {
      /* ei JSONia */
    }
    throw new Error(msg || (res.status === 429 ? 'Liian monta kirjautumista, yritä hetken kuluttua.' : 'Kirjautuminen epäonnistui.'));
  }
  return (await res.json()) as AuthResponse;
}

export function guestLogin(req: GuestAuthRequest, base = '/api', fetchFn: typeof fetch = fetch): Promise<AuthResponse> {
  return postAuth('/auth/guest', req, base, fetchFn);
}

/** Ulkoinen kirjautuminen (POST /auth/exchange): Supabase access_token tai Apple identityToken → oma sessiotoken. */
export function exchangeLogin(req: ExchangeAuthRequest, base = '/api', fetchFn: typeof fetch = fetch): Promise<AuthResponse> {
  return postAuth('/auth/exchange', req, base, fetchFn);
}

/** Hakee lyhytikäisen kertakäyttöisen WS-lipun. 401 → UnauthorizedError; muu virhe tavallinen Error (yritetään uudelleen). */
export async function fetchWsTicket(token: string, base = '/api', fetchFn: typeof fetch = fetch): Promise<string> {
  let res: Response;
  try {
    res = await fetchFn(`${base}/ws-ticket`, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
  } catch {
    throw new Error('Palvelimeen ei saatu yhteyttä.');
  }
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) throw new Error(`WS-lipun haku epäonnistui (${res.status})`);
  const body = (await res.json()) as Partial<WsTicketResponse>;
  if (typeof body.ticket !== 'string' || !body.ticket) throw new Error('Virheellinen WS-lippu');
  return body.ticket;
}

/** Poistaa tilin (DELETE /account, App Store 5.1.1(v)). 401 = tili/sessio on jo poissa → UnauthorizedError. */
export async function deleteAccount(token: string, base = '/api', fetchFn: typeof fetch = fetch): Promise<void> {
  let res: Response;
  try {
    res = await fetchFn(`${base}/account`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  } catch {
    throw new Error('Palvelimeen ei saatu yhteyttä.');
  }
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) throw new Error('Tilin poisto epäonnistui, yritä uudelleen.');
}

/** Yhteinen kutsu moderointi-REST:lle (Bearer). 401 → UnauthorizedError; muu !ok → Error(virheviesti). */
async function authed(
  token: string,
  base: string,
  fetchFn: typeof fetch,
  path: string,
  method: string,
  body: unknown,
  failMsg: string,
  tooMany?: string,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetchFn(`${base}${path}`, {
      method,
      headers: body === undefined ? { authorization: `Bearer ${token}` } : { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error('Palvelimeen ei saatu yhteyttä.');
  }
  if (res.status === 401) throw new UnauthorizedError();
  if (res.status === 429 && tooMany) throw new Error(tooMany);
  if (!res.ok) throw new Error(failMsg);
  return res;
}

/** Ilmoittaa chat-viestin (POST /reports, App Store 1.2). 429 = liian monta ilmoitusta. */
export async function reportUser(token: string, req: ReportRequest, base = '/api', fetchFn: typeof fetch = fetch): Promise<void> {
  await authed(token, base, fetchFn, '/reports', 'POST', req, 'Ilmoituksen lähetys epäonnistui, yritä uudelleen.', 'Olet tehnyt liian monta ilmoitusta, yritä myöhemmin uudelleen.');
}

/** Estetyt käyttäjät (GET /blocks). */
export async function fetchBlocks(token: string, base = '/api', fetchFn: typeof fetch = fetch): Promise<UserSummary[]> {
  const res = await authed(token, base, fetchFn, '/blocks', 'GET', undefined, 'Estettyjen käyttäjien haku epäonnistui.');
  const body = (await res.json().catch(() => ({}))) as Partial<BlocksResponse>;
  return Array.isArray(body.blocked) ? body.blocked : [];
}

/** Estää käyttäjän (POST /blocks). */
export async function blockUser(token: string, userId: string, base = '/api', fetchFn: typeof fetch = fetch): Promise<void> {
  const req: BlockRequest = { userId };
  await authed(token, base, fetchFn, '/blocks', 'POST', req, 'Estäminen epäonnistui, yritä uudelleen.');
}

/** Poistaa eston (DELETE /blocks/<userId>). */
export async function unblockUser(token: string, userId: string, base = '/api', fetchFn: typeof fetch = fetch): Promise<void> {
  await authed(token, base, fetchFn, `/blocks/${encodeURIComponent(userId)}`, 'DELETE', undefined, 'Eston poisto epäonnistui, yritä uudelleen.');
}
