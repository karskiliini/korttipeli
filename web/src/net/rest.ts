import type { AuthResponse, GuestAuthRequest, WsTicketResponse } from '@korttipeli/protocol';
import { UnauthorizedError } from './connection.ts';

/** REST-kutsut. `base` on "/api" (dev-proxy poistaa etuliitteen) tai palvelimen osoite. */
export async function guestLogin(
  req: GuestAuthRequest,
  base = '/api',
  fetchFn: typeof fetch = fetch,
): Promise<AuthResponse> {
  let res: Response;
  try {
    res = await fetchFn(`${base}/auth/guest`, {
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
