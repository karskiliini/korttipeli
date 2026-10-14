// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Lobby } from '../../src/components/Lobby.tsx';
import { TOKEN_KEY } from '../../src/state/controller.ts';
import { GAME, makeHarness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };

async function setup(deleteAccount: (token: string) => Promise<void>) {
  const h = makeHarness({ deleteAccount });
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [] });
  h.renderWith(<Lobby />);
  return h;
}

describe('Poista tili', () => {
  it('vahvistusdialogin Peruuta ei kutsu palvelinta', async () => {
    const calls: string[] = [];
    const h = await setup(async (t) => void calls.push(t));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Poista tili' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Poistetaanko tili?');
    await user.click(screen.getByRole('button', { name: 'Peruuta' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls).toEqual([]);
    expect(h.app.getState().phase).toBe('signedIn');
  });

  it('vahvistus kutsuu DELETE /account -toimintoa tokenilla ja kirjaa ulos', async () => {
    const calls: string[] = [];
    const h = await setup(async (t) => void calls.push(t));
    const stored = (h.app as unknown as { deps: { storage: { getItem(k: string): string | null } } }).deps.storage;
    expect(stored.getItem(TOKEN_KEY)).toBe('tok');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Poista tili' }));
    await user.click(screen.getByRole('button', { name: 'Poista tili pysyvästi' }));
    await act(async () => {});
    expect(calls).toEqual(['tok']);
    expect(h.app.getState().phase).toBe('signedOut');
    expect(h.app.getState().errorMessage).toBe('Tili poistettu.');
    expect(stored.getItem(TOKEN_KEY)).toBeNull();
  });

  it('epäonnistunut poisto jättää kirjautuneeksi ja näyttää virheen', async () => {
    const h = await setup(async () => { throw new Error('Tilin poisto epäonnistui, yritä uudelleen.'); });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Poista tili' }));
    await user.click(screen.getByRole('button', { name: 'Poista tili pysyvästi' }));
    await act(async () => {});
    expect(h.app.getState().phase).toBe('signedIn');
    expect(h.app.getState().errorMessage).toContain('Tilin poisto epäonnistui');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
