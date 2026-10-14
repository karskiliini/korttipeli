// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameInfo } from '@korttipeli/protocol';
import { CreateTable } from '../../src/components/CreateTable.tsx';
import { makeHarness } from './helpers.tsx';

const KASINO: GameInfo = {
  id: 'kasino',
  name: 'Kasino',
  minPlayers: 2,
  maxPlayers: 4,
  configSchema: { type: 'object', properties: { removeEightCards: { type: 'boolean', title: 'Poista 8 korttia', default: false } } },
  presets: [],
};

describe('CreateTable', () => {
  it('kasinon 8 syrjään lukitsee paikat kahteen ja vapauttaa kun asetus poistetaan', async () => {
    const h = makeHarness();
    await h.signIn();
    h.push({ type: 'welcome', protocolVersion: 1, user: { id: 'me', displayName: 'Minä', avatarId: 'curie' }, games: [KASINO] });
    h.renderWith(<CreateTable initialGame="kasino" onClose={() => {}} />);
    const user = userEvent.setup();
    const seats = screen.getByLabelText('Paikkoja');
    expect(seats).toBeEnabled();
    await user.click(screen.getByLabelText('Poista 8 korttia'));
    expect(seats).toBeDisabled();
    expect(seats).toHaveValue('2');
    await user.click(screen.getByLabelText('Poista 8 korttia'));
    expect(seats).toBeEnabled();
    expect(seats).toHaveValue('2');
  });
});
