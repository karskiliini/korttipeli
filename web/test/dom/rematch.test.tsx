// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { GAME, makeHarness, table, view } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const seats = [
  { index: 0, user: me, isBot: false, connected: true },
  { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'kivi' },
  { index: 2, user: { id: 'u3', displayName: 'Pekka', avatarId: 'kivi' }, isBot: false, connected: true },
];
const result = { winners: [0], losers: [1], scores: [10, 2, 5], summary: 'Paikka 2 on paskahousu' };

async function open(status: 'playing' | 'finished' | 'waiting', mySeat: number | null = 0) {
  const h = makeHarness();
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'table.state', table: table({ id: 't1', status, seats }), mySeat, spectating: mySeat === null });
  const finished = status === 'finished';
  h.push({
    type: 'game.view',
    tableId: 't1',
    seq: 9,
    view: view(finished ? { phase: 'finished', result, activePlayers: [], legalMoves: [] } : { viewer: mySeat ?? 'spectator' }),
    turn: { activeSeats: finished ? [] : [0], deadline: null },
  });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  return h;
}

describe('Uusi peli -nappi', () => {
  it('tulosikkunassa Uusi peli lähettää table.rematch; pöydällä nappi säilyy ikkunan sulkemisen jälkeen', async () => {
    const h = await open('finished');
    const dlg = screen.getByRole('dialog', { name: 'Tulos' });
    const user = userEvent.setup();
    await user.click(within(dlg).getByRole('button', { name: 'Uusi peli' }));
    expect(h.requests).toContainEqual({ type: 'table.rematch', tableId: 't1' });
    await user.click(within(dlg).getByRole('button', { name: 'Katso pöytää' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    h.requests.length = 0;
    await user.click(screen.getByRole('button', { name: 'Uusi peli' }));
    expect(h.requests).toContainEqual({ type: 'table.rematch', tableId: 't1' });
  });

  it('katsoja ei näe Uusi peli -nappia', async () => {
    await open('finished', null);
    expect(screen.queryByRole('button', { name: 'Uusi peli' })).toBeNull();
  });

  it('odotustilaan palannut pöytä: tulosikkuna ja Uusi peli häviävät; uusi peli nollaa edellisen tuloksen', async () => {
    const h = await open('finished');
    expect(screen.getByRole('dialog', { name: 'Tulos' })).toBeInTheDocument();
    h.push({
      type: 'table.state',
      table: table({ id: 't1', status: 'waiting', seats: [seats[0], { index: 1, user: null, isBot: false, connected: false }, seats[2]] }),
      mySeat: 0,
      spectating: false,
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Uusi peli' })).toBeNull();
    expect(screen.getByText(/Odotetaan pelaajia/)).toBeInTheDocument();
    h.push({ type: 'table.state', table: table({ id: 't1', status: 'playing', seats }), mySeat: 0, spectating: false });
    h.push({ type: 'game.view', tableId: 't1', seq: 0, view: view(), turn: { activeSeats: [0], deadline: null } });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Poistu-nappi', () => {
  it('kesken pelin: vahvistus; Peruuta ei poistu, Poistu lähettää table.leave', async () => {
    const h = await open('playing');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Poistu pöydästä' }));
    const dlg = screen.getByRole('alertdialog');
    expect(within(dlg).getByText(/botti ottaa paikkasi/)).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: 'Peruuta' }));
    expect(h.requests.some((r) => r.type === 'table.leave')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Poistu pöydästä' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Poistu' }));
    expect(h.requests).toContainEqual({ type: 'table.leave', tableId: 't1' });
  });

  it('odottavassa pöydässä poistutaan ilman vahvistusta', async () => {
    const h = await open('waiting');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Poistu pöydästä' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(h.requests).toContainEqual({ type: 'table.leave', tableId: 't1' });
  });

  it('tulosikkunassa on Poistu-nappi (ei vahvistusta)', async () => {
    const h = await open('finished');
    const dlg = screen.getByRole('dialog', { name: 'Tulos' });
    await userEvent.setup().click(within(dlg).getByRole('button', { name: 'Poistu pöydästä' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(h.requests).toContainEqual({ type: 'table.leave', tableId: 't1' });
  });
});
