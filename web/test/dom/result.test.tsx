// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { GAME, makeHarness, table, view } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1',
  status: 'finished',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'kivi' },
    { index: 2, user: { id: 'u3', displayName: 'Pekka', avatarId: 'kivi' }, isBot: false, connected: true },
  ],
});
const result = { winners: [0], losers: [1], scores: [10, 2, 5], summary: 'Paikka 2 on paskahousu' };

describe('Tulosikkuna', () => {
  it('näyttää yhteenvedon, voittajat, häviäjät, pisteet ja sulkeutuu', async () => {
    const h = makeHarness();
    await h.signIn();
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
    h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
    h.push({
      type: 'game.view',
      tableId: 't1',
      seq: 9,
      view: view({ phase: 'finished', result, activePlayers: [], legalMoves: [] }),
      turn: { activeSeats: [], deadline: null },
    });
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);

    const dlg = screen.getByRole('dialog', { name: 'Tulos' });
    expect(within(dlg).getByText('Paikka 2 on paskahousu')).toBeInTheDocument();
    expect(within(dlg).getByText('Voittajat: Minä')).toBeInTheDocument();
    expect(within(dlg).getByText('Häviäjät: Botti')).toBeInTheDocument();
    expect(within(dlg).getByText('Pekka')).toBeInTheDocument();
    expect(within(dlg).getByText('10')).toBeInTheDocument();
    // voittaja- ja häviäjähahmot: botilla on oma avatar
    const faces = dlg.querySelectorAll('.result-face img');
    expect(faces).toHaveLength(2);
    expect(faces[0]).toHaveAttribute('src', '/avatars/curie.svg');
    expect(faces[1].getAttribute('src')).toMatch(/^\/avatars\/[\w-]+\.svg$/);

    await userEvent.setup().click(within(dlg).getByRole('button', { name: 'Katso pöytää' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
