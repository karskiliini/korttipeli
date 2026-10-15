// @vitest-environment jsdom
// Sääntöapu: laiton yritys -> sääntö-popup (lokalisoitu), kytkin tallentuu, Options-laatikko ja sääntöopas.
import { describe, expect, it } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { ServerError } from '../../src/net/connection.ts';
import { setLocale } from '../../src/i18n/index.ts';
import { RULE_POPUPS_OFF_KEY, attemptMove } from '../../src/game/ruleHints.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1',
  number: 7,
  status: 'playing',
  variantConfig: { redTwoOrdinary: true },
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
  ],
});
const MOVES = [{ move: { type: 'play', cards: ['7H'] }, label: 'Pelaa 7H' }];
const RULE = { key: 'eng.rule.paskahousu.lowerRank', params: { topRank: '9', cardRank: 'K' } };

async function open(h: Harness) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  const v = view({ legalMoves: MOVES });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: [0], deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}
const reject = async (): Promise<never> => {
  throw new ServerError('illegal_move', 'x', RULE);
};
const handCard = (c: string): HTMLElement => document.querySelector(`.hand [data-card="${c}"]`) as HTMLElement;

describe('attemptMove', () => {
  it('muodostaa korttisiirron, ei jo laillista eikä tyhjää', () => {
    expect(attemptMove(MOVES, ['KD'])).toEqual({ type: 'play', cards: ['KD'] });
    expect(attemptMove(MOVES, ['7H'])).toBeNull();
    expect(attemptMove(MOVES, [])).toBeNull();
    expect(attemptMove([{ move: { type: 'take' }, label: '' }], ['KD'])).toBeNull();
  });
  it('kun vain pinon nosto on laillinen, yritys tehdään pelin oletussiirtotyypillä (liian pieni kortti selitetään)', () => {
    const onlyPickUp = [{ move: { type: 'pickUp' }, label: 'Nosta' }];
    expect(attemptMove(onlyPickUp, ['4D'], 'paskahousu')).toEqual({ type: 'play', cards: ['4D'] });
    expect(attemptMove(onlyPickUp, ['4D'], 'ramina')).toEqual({ type: 'card', cards: ['4D'] });
    expect(attemptMove(onlyPickUp, ['4D'])).toBeNull();
  });
});

describe('sääntö-popup', () => {
  it('himmennetyn kortin napautus yrittää siirtoa ja näyttää estävän säännön (fi ja en)', async () => {
    setLocale('fi', false);
    const h = makeHarness({ request: reject });
    await open(h);
    const user = userEvent.setup();
    await user.click(handCard('KD'));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: { type: 'play', cards: ['KD'] }, seq: 4 });
    const popup = await screen.findByTestId('rule-popup');
    expect(popup).toHaveTextContent('pienempää korttia (kuningas) ei saa lyödä');
    expect(handCard('KD').closest('.hand-card')?.className).toContain('rule-try');
    await user.click(within(popup).getByRole('button', { name: 'Sulje' }));
    await waitFor(() => expect(screen.queryByTestId('rule-popup')).toBeNull());
    setLocale('en', false);
    await user.click(handCard('KD'));
    expect(await screen.findByTestId('rule-popup')).toHaveTextContent('Move not allowed');
    setLocale('fi', false);
  });

  it('"Älä näytä näitä" tallentaa kytkimen; Options-laatikon valinta palauttaa popupit', async () => {
    setLocale('fi', false);
    const h = makeHarness({ request: reject });
    await open(h);
    const user = userEvent.setup();
    await user.click(handCard('KD'));
    await user.click(await screen.findByRole('button', { name: 'Älä näytä näitä' }));
    expect(localStorage.getItem(RULE_POPUPS_OFF_KEY)).toBe('1');
    await user.click(handCard('KD'));
    await act(async () => {});
    expect(screen.queryByTestId('rule-popup')).toBeNull();
    // hylkäysanimaatio säilyy ilman popupia
    expect(handCard('KD').closest('.hand-card')?.className).toContain('rule-try');
    await user.click(screen.getByRole('button', { name: 'Valinnat' }));
    const drawer = screen.getByRole('dialog', { name: 'Valinnat' });
    const toggle = within(drawer).getByLabelText(/sääntöviestit/);
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(localStorage.getItem(RULE_POPUPS_OFF_KEY)).toBe('0');
  });
});

describe('Options ja sääntöopas', () => {
  it('Options -> Sääntöopas näyttää pelin säännöt ja pöydän asetukset', async () => {
    setLocale('fi', false);
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Valinnat' }));
    await user.click(screen.getByRole('button', { name: 'Sääntöopas' }));
    const guide = screen.getByRole('dialog', { name: 'Sääntöopas' });
    expect(guide).toHaveTextContent('päästä korteista eroon');
    expect(within(guide).getByText('Tämän pöydän asetukset')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Valinnat' })).toBeNull();
    await user.click(within(guide).getByRole('button', { name: 'Sulje' }));
    expect(screen.queryByRole('dialog', { name: 'Sääntöopas' })).toBeNull();
  });
  it('Esc sulkee sääntöoppaan', async () => {
    setLocale('fi', false);
    const h = makeHarness();
    await open(h);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Valinnat' }));
    await user.click(screen.getByRole('button', { name: 'Sääntöopas' }));
    expect(screen.getByRole('dialog', { name: 'Sääntöopas' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Sääntöopas' })).toBeNull();
  });
});
