// @vitest-environment jsdom
// Lyöntipakan tutkiminen viuhkana (SPEC 22.10.): hover / pitkä painallus, pöytäasetus, luontidialogin valinta.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameInfo } from '@korttipeli/protocol';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { CreateTable } from '../../src/components/CreateTable.tsx';
import { fanLayout, isInspectablePile, pileInspectEnabled } from '../../src/game/pileFan.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const seats = [
  { index: 0, user: me, isBot: false, connected: true },
  { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
];
const KONTRA: GameInfo = { ...GAME, id: 'ristikontra', name: 'Ristikontra' };

async function open(pileInspect: boolean | undefined) {
  const h = makeHarness();
  const tbl = table({ id: 't1', number: 1, gameType: 'ristikontra', gameName: 'Ristikontra', status: 'playing', seats, ...(pileInspect !== undefined ? { pileInspect } : {}) });
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [KONTRA] });
  h.push({ type: 'lobby.snapshot', tables: [tbl] });
  h.push({ type: 'table.state', table: tbl, mySeat: 0, spectating: false });
  h.push({
    type: 'game.view', tableId: 't1', seq: 4, turn: { activeSeats: [1], deadline: null },
    view: view({ game: 'ristikontra', activePlayers: [1], players: [{ handCount: 1, hand: ['3H'] }, { handCount: 3 }], piles: [{ id: 'trick', label: 'Tikki', cards: ['2C', 'KC', '9C'], count: 3 }] }),
  });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  return h;
}

afterEach(() => vi.useRealTimers());

describe('pileFan: puhdas logiikka', () => {
  it('pöytäasetus: table.pileInspect ohittaa pelin oletuksen; puuttuessa GameInfo / PILE_INSPECT_DEFAULTS / false', () => {
    expect(pileInspectEnabled({ gameType: 'ristikontra', pileInspect: false }, undefined, 'ristikontra')).toBe(false);
    expect(pileInspectEnabled({ gameType: 'paskahousu', pileInspect: true }, undefined, 'paskahousu')).toBe(true);
    expect(pileInspectEnabled({ gameType: 'paskahousu' }, { pileInspectDefault: true }, 'paskahousu')).toBe(true);
    expect(pileInspectEnabled({ gameType: 'ristikontra' }, undefined, 'ristikontra')).toBe(true);
    expect(pileInspectEnabled({ gameType: 'paskahousu' }, undefined, 'paskahousu')).toBe(false);
    expect(pileInspectEnabled(null, undefined, 'tuntematon')).toBe(false);
  });
  it('tutkittava pino: vain lyöntipinot ja vähintään 2 korttia', () => {
    expect(isInspectablePile('ristikontra', 'trick', 3)).toBe(true);
    expect(isInspectablePile('ristikontra', 'trick', 1)).toBe(false);
    expect(isInspectablePile('ristikontra', 'won0', 5)).toBe(false);
    expect(isInspectablePile('paskahousu', 'pile', 20)).toBe(true);
  });
  it('fanLayout: lyöntijärjestys vasemmalta oikealle, mahtuu näkymään', () => {
    const l = fanLayout(30, { w: 60, h: 84 }, { w: 390, h: 800 }, { x: 40, y: 400 });
    expect(l.cards[0].x).toBeLessThan(l.cards[29].x);
    const span = l.cards[29].x - l.cards[0].x + 60;
    expect(l.cx - span / 2).toBeGreaterThanOrEqual(0);
    expect(l.cx + span / 2).toBeLessThanOrEqual(390);
    expect(l.cards[0].rot).toBeLessThan(0);
    expect(l.cards[29].rot).toBeGreaterThan(0);
  });
});

describe('lyöntipakan viuhka pöydässä', () => {
  const pile = () => document.querySelector('[data-pile="trick"] .pile-cards') as HTMLElement;

  it('asetus päällä: hover levittää viuhkan lyöntijärjestyksessä, poistuminen sulkee', async () => {
    await open(true);
    const user = userEvent.setup();
    expect(screen.queryByTestId('pile-fan')).toBeNull();
    await user.hover(pile());
    const fan = await screen.findByTestId('pile-fan');
    expect(Array.from(fan.querySelectorAll('[data-fan-card]')).map((e) => e.getAttribute('data-fan-card'))).toEqual(['2C', 'KC', '9C']);
    await user.unhover(pile());
    await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
    expect(screen.queryByTestId('pile-fan')).toBeNull();
  });

  it('asetus pois: hover ei tee mitään', async () => {
    await open(false);
    await userEvent.setup().hover(pile());
    expect(screen.queryByTestId('pile-fan')).toBeNull();
    expect(pile().hasAttribute('data-inspect')).toBe(false);
  });

  it('puuttuva table.pileInspect: pelin oletus (ristikontra = päällä)', async () => {
    await open(undefined);
    await userEvent.setup().hover(pile());
    expect(await screen.findByTestId('pile-fan')).toBeInTheDocument();
  });

  it('kosketus: pitkä painallus avaa, vapautus sulkee; lyhyt painallus ei avaa', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open(true);
    fireEvent.pointerDown(pile(), { pointerType: 'touch' });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(screen.queryByTestId('pile-fan')).toBeNull();
    fireEvent.pointerUp(pile(), { pointerType: 'touch' });
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(screen.queryByTestId('pile-fan')).toBeNull();
    fireEvent.pointerDown(pile(), { pointerType: 'touch' });
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(screen.getByTestId('pile-fan')).toBeInTheDocument();
    fireEvent.pointerUp(pile(), { pointerType: 'touch' });
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(screen.queryByTestId('pile-fan')).toBeNull();
  });
});

describe('luontidialogi: pileInspect', () => {
  const create = async (game: GameInfo) => {
    const h = makeHarness();
    await h.signIn();
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [game] });
    h.renderWith(<CreateTable initialGame={game.id} onClose={() => {}} />);
    return h;
  };
  it('esivalittuna pelin oletus (ristikontra päällä) ja valinta lähtee table.create-viestissä', async () => {
    const h = await create(KONTRA);
    const box = screen.getByLabelText('Lyöntipakan tutkiminen viuhkana');
    expect(box).toBeChecked();
    await userEvent.setup().click(box);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Perusta pöytä' }));
    const req = h.requests.find((r) => r.type === 'table.create') as { pileInspect?: boolean } | undefined;
    expect(req?.pileInspect).toBe(false);
  });
  it('paskahousun oletus on pois', async () => {
    await create(GAME);
    expect(screen.getByLabelText('Lyöntipakan tutkiminen viuhkana')).not.toBeChecked();
  });
});
