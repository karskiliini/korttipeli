import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '../src/net/connection.ts';
import { blockUser, deleteAccount, fetchBlocks, fetchWsTicket, reportUser, unblockUser } from '../src/net/rest.ts';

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

describe('moderointi-REST', () => {
  const rec = (status = 200, body: unknown = { ok: true }) => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      seen.push({ url, init });
      return resp(status, body);
    }) as unknown as typeof fetch;
    return { seen, f };
  };

  it('reportUser POSTaa /reports JSON-rungolla ja Bearerilla', async () => {
    const { seen, f } = rec();
    const req = { reportedUserId: 'u2', tableId: 't1', text: 'moi', reason: 'spam' as const };
    await reportUser('tok', req, '/api', f);
    expect(seen[0]!.url).toBe('/api/reports');
    expect(seen[0]!.init?.method).toBe('POST');
    expect(seen[0]!.init?.headers).toEqual({ authorization: 'Bearer tok', 'content-type': 'application/json' });
    expect(JSON.parse(seen[0]!.init!.body as string)).toEqual(req);
  });

  it('reportUser: 429 → ystävällinen viesti, 401 → UnauthorizedError, 500/verkko → Error', async () => {
    const req = { reportedUserId: 'u2', tableId: 't1', text: 'x', reason: 'other' as const };
    await expect(reportUser('t', req, '/api', rec(429).f)).rejects.toThrow('liian monta');
    await expect(reportUser('t', req, '/api', rec(401).f)).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(reportUser('t', req, '/api', rec(500).f)).rejects.toThrow('epäonnistui');
    await expect(reportUser('t', req, '/api', (async () => { throw new TypeError('x'); }) as unknown as typeof fetch)).rejects.toThrow('yhteyttä');
  });

  it('fetchBlocks GET /blocks palauttaa listan', async () => {
    const u = { id: 'u2', displayName: 'Olli', avatarId: 'tesla' };
    const { seen, f } = rec(200, { blocked: [u] });
    expect(await fetchBlocks('tok', '/api', f)).toEqual([u]);
    expect(seen[0]!.url).toBe('/api/blocks');
    expect(seen[0]!.init?.method).toBe('GET');
    expect(seen[0]!.init?.headers).toEqual({ authorization: 'Bearer tok' });
    expect(await fetchBlocks('tok', '/api', rec(200, {}).f)).toEqual([]);
    await expect(fetchBlocks('t', '/api', rec(401).f)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('blockUser POST /blocks {userId}, unblockUser DELETE /blocks/<id>', async () => {
    const a = rec();
    await blockUser('tok', 'u2', '/api', a.f);
    expect(a.seen[0]!.url).toBe('/api/blocks');
    expect(a.seen[0]!.init?.method).toBe('POST');
    expect(JSON.parse(a.seen[0]!.init!.body as string)).toEqual({ userId: 'u2' });
    const b = rec();
    await unblockUser('tok', 'u 2', '/api', b.f);
    expect(b.seen[0]!.url).toBe('/api/blocks/u%202');
    expect(b.seen[0]!.init?.method).toBe('DELETE');
    await expect(unblockUser('t', 'u2', '/api', rec(401).f)).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(blockUser('t', 'u2', '/api', rec(500).f)).rejects.toThrow('epäonnistui');
  });
});

describe('exchangeLogin', () => {
  it('POST /auth/exchange {provider, token}', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ token: 't', user: { id: 'u', displayName: 'x', avatarId: 'curie' } }), { status: 200 });
    }) as unknown as typeof fetch;
    const { exchangeLogin } = await import('../src/net/rest.ts');
    const res = await exchangeLogin({ provider: 'supabase', token: 'jwt' }, '/api', fetchFn);
    expect(res.token).toBe('t');
    expect(calls[0]!.url).toBe('/api/auth/exchange');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ provider: 'supabase', token: 'jwt' });
  });
});
