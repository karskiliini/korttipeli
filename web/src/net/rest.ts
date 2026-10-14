import type { AuthResponse, GuestAuthRequest } from '@korttipeli/protocol';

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
