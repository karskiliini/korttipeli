import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '../src/net/connection.ts';
import { deleteAccount, fetchWsTicket } from '../src/net/rest.ts';

const resp = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

describe('fetchWsTicket', () => {
  it('POSTaa Authorization-otsakkeella ja palauttaa lipun', async () => {
    let seen: { url: string; init?: RequestInit } | null = null;
    const f = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return resp(200, { ticket: 'abc', expiresInSec: 30 });
    }) as unknown as typeof fetch;
    expect(await fetchWsTicket('tok', '/api', f)).toBe('abc');
    expect(seen!.url).toBe('/api/ws-ticket');
    expect(seen!.init?.method).toBe('POST');
    expect(seen!.init?.headers).toEqual({ authorization: 'Bearer tok' });
  });

  it('401 → UnauthorizedError', async () => {
    await expect(fetchWsTicket('t', '/api', (async () => resp(401)) as unknown as typeof fetch)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('muut virheet ovat tavallisia virheitä (yritetään uudelleen)', async () => {
    const err = await fetchWsTicket('t', '/api', (async () => resp(429)) as unknown as typeof fetch).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(UnauthorizedError);
    const net = await fetchWsTicket('t', '/api', (async () => { throw new TypeError('x'); }) as unknown as typeof fetch).catch((e) => e);
    expect(net).not.toBeInstanceOf(UnauthorizedError);
  });
});

describe('deleteAccount', () => {
  it('lähettää DELETE /account Bearer-tokenilla', async () => {
    let seen: { url: string; init?: RequestInit } | null = null;
    const f = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return resp(200, { ok: true });
    }) as unknown as typeof fetch;
    await deleteAccount('tok', '/api', f);
    expect(seen!.url).toBe('/api/account');
    expect(seen!.init?.method).toBe('DELETE');
    expect(seen!.init?.headers).toEqual({ authorization: 'Bearer tok' });
  });

  it('401 → UnauthorizedError, muu virhe → Error, verkkovirhe → Error', async () => {
    await expect(deleteAccount('t', '/api', (async () => resp(401)) as unknown as typeof fetch)).rejects.toBeInstanceOf(UnauthorizedError);
    const e = await deleteAccount('t', '/api', (async () => resp(500)) as unknown as typeof fetch).catch((x) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(UnauthorizedError);
    await expect(deleteAccount('t', '/api', (async () => { throw new TypeError('x'); }) as unknown as typeof fetch)).rejects.toThrow('yhteyttä');
  });
});
