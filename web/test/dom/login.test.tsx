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
});
