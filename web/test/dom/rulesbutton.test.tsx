// @vitest-environment jsdom
// "Säännöt"-nappi pöydässä (SPEC 22.10.): avaa oppaan kesken pelin, korostaa pöydän asetukset, peli jatkuu.
import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameInfo } from '@korttipeli/protocol';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { GAME, makeHarness, table, view } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const GAME_WITH_SCHEMA: GameInfo = {
  ...GAME,
  configSchema: { type: 'object', properties: { redTwoOrdinary: { type: 'boolean', title: 'Punaiset kakkoset tavallisia', default: true } } },
};
const T = table({
  id: 't1', number: 1, status: 'playing', variantConfig: { redTwoOrdinary: false }, pileInspect: true,
  seats: [{ index: 0, user: me, isBot: false, connected: true }, { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }],
});

describe('Säännöt-nappi', () => {
  it('näkyvä nappi avaa oppaan; pöydän asetukset korostettuna; Esc sulkee; peli jatkuu taustalla', async () => {
    const h = makeHarness();
    await h.signIn();
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME_WITH_SCHEMA] });
    h.push({ type: 'lobby.snapshot', tables: [T] });
    h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
    const v = (hand: string[]) => view({ players: [{ handCount: hand.length, hand }, { handCount: 2 }], piles: [{ id: 'pile', label: 'Pino', cards: ['9S'], count: 1 }], legalMoves: [] });
    h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v(['3H', '7S']), turn: { activeSeats: [0], deadline: null } });
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Säännöt' }));
    const dlg = screen.getByRole('dialog', { name: 'Sääntöopas' });
    const settings = within(dlg).getByTestId('rules-settings');
    expect(settings).toHaveTextContent('Punaiset kakkoset tavallisia');
    expect(settings).toHaveTextContent('Lyöntipakan tutkiminen viuhkana: päällä');
    // peli jatkuu: uusi näkymä päivittää käden oppaan ollessa auki
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: v(['3H']), turn: { activeSeats: [0], deadline: null } });
    expect(document.querySelectorAll('.hand [data-card]')).toHaveLength(1);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Sääntöopas' })).toBeNull();
  });
});
