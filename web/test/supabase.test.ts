import { describe, expect, it } from 'vitest';
import { sendEmailCode, supabaseConfigFromEnv, verifyEmailCode } from '../src/net/supabase.ts';

const cfg = { url: 'https://x.supabase.co', anonKey: 'anon' };

function mock(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('supabase', () => {
  it('asetukset ympäristöstä; puuttuva -> null; kauttaviiva trimmataan', () => {
    expect(supabaseConfigFromEnv({})).toBeNull();
    expect(supabaseConfigFromEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toBeNull();
    expect(supabaseConfigFromEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co/', VITE_SUPABASE_ANON_KEY: 'k' })).toEqual({ url: 'https://x.supabase.co', anonKey: 'k' });
  });

  it('sendEmailCode kutsuu /auth/v1/otp apikey-otsakkeella', async () => {
    const m = mock(200, {});
    await sendEmailCode(cfg, 'a@b.fi', m.fn);
    expect(m.calls[0]!.url).toBe('https://x.supabase.co/auth/v1/otp');
    expect((m.calls[0]!.init.headers as Record<string, string>).apikey).toBe('anon');
    expect(JSON.parse(String(m.calls[0]!.init.body))).toEqual({ email: 'a@b.fi', create_user: true });
  });

  it('verifyEmailCode palauttaa access_tokenin', async () => {
    const m = mock(200, { access_token: 'jwt' });
    expect(await verifyEmailCode(cfg, 'a@b.fi', '123456', m.fn)).toBe('jwt');
    expect(m.calls[0]!.url).toBe('https://x.supabase.co/auth/v1/verify');
    expect(JSON.parse(String(m.calls[0]!.init.body))).toEqual({ type: 'email', email: 'a@b.fi', token: '123456' });
  });

  it('virheet: väärä koodi, 429, verkkovirhe, puuttuva access_token', async () => {
    await expect(verifyEmailCode(cfg, 'a', '1', mock(403, {}).fn)).rejects.toThrow('virheellinen');
    await expect(sendEmailCode(cfg, 'a', mock(429, {}).fn)).rejects.toThrow('Liian monta');
    await expect(sendEmailCode(cfg, 'a', (async () => { throw new TypeError('x'); }) as unknown as typeof fetch)).rejects.toThrow('yhteyttä');
    await expect(verifyEmailCode(cfg, 'a', '1', mock(200, {}).fn)).rejects.toThrow();
  });
});
