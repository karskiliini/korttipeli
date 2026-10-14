// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Lobby } from '../../src/components/Lobby.tsx';
import { GAME, GAME2, makeHarness, table } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const other = { id: 'u2', displayName: 'Olli', avatarId: 'tesla' };

async function lobby() {
  const h = makeHarness();
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME, GAME2] });
  h.push({
    type: 'lobby.snapshot',
    tables: [
      table({ id: 't1', number: 1, seats: [{ index: 0, user: other, isBot: false, connected: true }, { index: 1, user: null, isBot: false, connected: true }] }),
      table({ id: 't2', number: 2, gameType: 'kasino', gameName: 'Kasino', seats: [{ index: 0, user: me, isBot: false, connected: true }, { index: 1, user: null, isBot: true, connected: true }] }),
      table({ id: 't3', number: 3, status: 'playing', seats: [{ index: 0, user: other, isBot: false, connected: true }, { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }], configSummary: ['Kova kakkonen: kyllä'] }),
    ],
  });
  h.renderWith(<Lobby />);
  return h;
}
const card = (id: string): HTMLElement => document.querySelector(`[data-table-id="${id}"]`) as HTMLElement;

describe('Lobby', () => {
  it('ryhmittelee pöydät peleittäin ja näyttää pöytäkortit', async () => {
    await lobby();
    expect(screen.getByRole('heading', { level: 2, name: 'Paskahousu' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Kasino' })).toBeInTheDocument();
    expect(card('t1')).toHaveTextContent('Pöytä 1');
    expect(card('t1')).toHaveTextContent('Odottaa');
    expect(card('t3')).toHaveTextContent('Käynnissä');
  });

  it('Liity vain vapaalla paikalla odottavassa pöydässä, Avaa omassa, Seuraa muissa', async () => {
    await lobby();
    expect(within(card('t1')).getByRole('button', { name: 'Liity' })).toBeInTheDocument();
    expect(within(card('t1')).getByRole('button', { name: 'Seuraa' })).toBeInTheDocument();
    expect(within(card('t2')).getByRole('button', { name: 'Avaa' })).toBeInTheDocument();
    expect(within(card('t2')).queryByRole('button', { name: 'Seuraa' })).toBeNull();
    expect(within(card('t3')).queryByRole('button', { name: 'Liity' })).toBeNull(); // käynnissä
    expect(within(card('t3')).getByRole('button', { name: 'Seuraa' })).toBeInTheDocument();
  });

  it('Liity ja Seuraa lähettävät pyynnön ja avaavat pöydän', async () => {
    const h = await lobby();
    const user = userEvent.setup();
    await user.click(within(card('t1')).getByRole('button', { name: 'Liity' }));
    expect(h.requests).toContainEqual({ type: 'table.join', tableId: 't1' });
    expect(h.app.getState().currentTable).toBe('t1');
    await user.click(within(card('t3')).getByRole('button', { name: 'Seuraa' }));
    expect(h.requests).toContainEqual({ type: 'table.spectate', tableId: 't3' });
    expect(h.app.getState().currentTable).toBe('t3');
  });

  it('suodatin rajaa pelin mukaan', async () => {
    await lobby();
    const user = userEvent.setup();
    const nav = screen.getByRole('navigation', { name: 'Pelisuodatin' });
    await user.click(within(nav).getByRole('button', { name: 'Kasino' }));
    expect(card('t2')).toBeInTheDocument();
    expect(card('t1')).toBeNull();
    await user.click(within(nav).getByRole('button', { name: 'Kaikki' }));
    expect(card('t1')).toBeInTheDocument();
  });

  it('hover näyttää sääntöyhteenvedon', async () => {
    await lobby();
    const user = userEvent.setup();
    await user.hover(card('t3'));
    expect(within(card('t3')).getByRole('tooltip')).toHaveTextContent('Kova kakkonen: kyllä');
  });

  it('bottipaikalla on palvelimen antama hahmo', async () => {
    await lobby();
    const imgs = [...card('t3').querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(imgs).toHaveLength(2);
    expect(imgs[0]).toBe('/avatars/tesla.svg');
    expect(imgs[1]).toBe('/avatars/mozart.svg');
  });
});
