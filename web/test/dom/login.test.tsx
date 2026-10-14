// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Login } from '../../src/components/Login.tsx';
import { AVATARS } from '../../src/game/avatars.ts';
import { makeHarness } from './helpers.tsx';

describe('Login', () => {
  it('kirjautuminen on estetty tyhjällä nimellä ja avatarit näkyvät', () => {
    const h = makeHarness();
    h.renderWith(<Login />);
    expect(screen.getByRole('button', { name: 'Kirjaudu vieraana' })).toBeDisabled();
    expect(screen.getAllByRole('radio')).toHaveLength(AVATARS.length);
    expect(screen.getAllByRole('radio')[0]).toHaveAttribute('aria-checked', 'true');
  });

  it('nimi + valittu hahmo -> kirjautuminen ja tila signedIn', async () => {
    const h = makeHarness();
    h.renderWith(<Login />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Nimi'), 'Maija');
    await user.click(screen.getByRole('radio', { name: /Mozart/ }));
    expect(screen.getByRole('radio', { name: /Mozart/ })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('button', { name: 'Kirjaudu vieraana' }));
    await act(async () => {});
    expect(h.app.getState().phase).toBe('signedIn');
    expect(h.app.getState().user).toMatchObject({ displayName: 'Maija', avatarId: 'mozart' });
  });

  it('virheilmoitus näytetään', async () => {
    const h = makeHarness();
    h.renderWith(<Login />);
    h.app.signOut('Istunto vanheni, kirjaudu uudelleen');
    expect(await screen.findByRole('alert')).toHaveTextContent('Istunto vanheni');
  });

  it('sähköpostikirjautuminen on piilossa ilman Supabase-asetuksia', () => {
    const h = makeHarness();
    h.renderWith(<Login supabase={null} />);
    expect(screen.queryByLabelText('Sähköposti')).toBeNull();
  });

  it('sähköposti -> koodi -> exchange -> signedIn', async () => {
    const calls: { url: string; body: any }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(url.endsWith('/verify') ? JSON.stringify({ access_token: 'sb-jwt' }) : '{}', { status: 200 });
    }) as unknown as typeof fetch;
    const exchanged: unknown[] = [];
    const h = makeHarness({
      exchange: async (req) => {
        exchanged.push(req);
        return { token: 'own', user: { id: 'u1', displayName: 'maija', avatarId: 'curie' } };
      },
    });
    h.renderWith(<Login supabase={{ url: 'https://x.supabase.co', anonKey: 'anon' }} fetchFn={fetchFn} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Sähköposti'), 'maija@example.com');
    await user.click(screen.getByRole('button', { name: 'Lähetä koodi' }));
    await user.type(await screen.findByLabelText('Koodi sähköpostista'), '123456');
    await user.click(screen.getByRole('button', { name: 'Kirjaudu koodilla' }));
    await act(async () => {});
    expect(calls.map((c) => c.url)).toEqual(['https://x.supabase.co/auth/v1/otp', 'https://x.supabase.co/auth/v1/verify']);
    expect(exchanged).toEqual([{ provider: 'supabase', token: 'sb-jwt' }]);
    expect(h.app.getState().phase).toBe('signedIn');
    expect(h.app.getState().user).toMatchObject({ displayName: 'maija' });
  });

  it('väärä koodi näyttää virheen eikä kirjaa sisään', async () => {
    const fetchFn = (async (url: string) => new Response('{}', { status: url.endsWith('/verify') ? 403 : 200 })) as unknown as typeof fetch;
    const h = makeHarness();
    h.renderWith(<Login supabase={{ url: 'https://x.supabase.co', anonKey: 'anon' }} fetchFn={fetchFn} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Sähköposti'), 'a@b.fi');
    await user.click(screen.getByRole('button', { name: 'Lähetä koodi' }));
    await user.type(await screen.findByLabelText('Koodi sähköpostista'), '000000');
    await user.click(screen.getByRole('button', { name: 'Kirjaudu koodilla' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Koodi on virheellinen');
    expect(h.app.getState().phase).not.toBe('signedIn');
  });
});
