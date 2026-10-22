// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { eventLine } from '../../src/game/eventText.ts';
import { parseRedKingRejected } from '../../src/game/redking.ts';
import { moveButtons, tryRedKingMove } from '../../src/game/moves.ts';
import { setLocale } from '../../src/i18n/index.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1',
  number: 7,
  gameType: 'ristikontra',
  gameName: 'Ristikontra',
  status: 'playing',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: { id: 'u2', displayName: 'Olli', avatarId: 'tesla' }, isBot: false, connected: true },
    { index: 2, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
    { index: 3, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
  ],
});

const TRY = { move: { type: 'tryRedKing', cards: ['KD'] }, label: 'Yritä pelata ruutu-kuningas' };
const PLAY = { move: { type: 'play', cards: ['7H'] }, label: 'Pelaa 7H' };

function rkView() {
  return view({
    game: 'ristikontra',
    numPlayers: 4,
    players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 5 }, { handCount: 5 }, { handCount: 5 }],
    piles: [
      { id: 'deck', label: 'Pakka', cards: [], count: 10 },
      { id: 'trick', label: 'Tikki', cards: [], count: 0 },
      { id: 'won0', label: 'Joukkueen 1 tikit', cards: [], count: 4 },
      { id: 'won1', label: 'Joukkueen 2 tikit', cards: [], count: 4 },
    ],
    legalMoves: [PLAY, TRY],
  });
}

async function open(h: Harness) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: rkView(), turn: { activeSeats: [0], deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}
function sendRejected(h: Harness, ev: Record<string, unknown>, seq = 5) {
  h.push({ type: 'game.event', tableId: 't1', seq, events: [ev] } as never);
  h.push({ type: 'game.view', tableId: 't1', seq, view: rkView(), turn: { activeSeats: [0], deadline: null } });
}
const REJ = { type: 'redKingRejected', player: 1, card: 'KD', revealed: { card: 'KH', seat: 3, team: 1 } };
const handCard = (c: string): HTMLElement => document.querySelector(`.hand [data-card="${c}"]`) as HTMLElement;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setLocale('fi');
});

describe('moves: tryRedKing', () => {
  it('tryRedKing ei näy siirtopainikkeena; kortin ainoa siirto tunnistetaan', () => {
    expect(moveButtons([PLAY, TRY], ['KD'])).toEqual([]);
    expect(tryRedKingMove('KD', [PLAY, TRY])).toBe(TRY);
    expect(tryRedKingMove('7H', [PLAY, TRY])).toBeNull();
    expect(tryRedKingMove('KD', [PLAY, { move: { type: 'play', cards: ['KD'] }, label: 'x' }, TRY])).toBeNull();
  });
  it('parseRedKingRejected', () => {
    expect(parseRedKingRejected(REJ)).toEqual({ player: 1, card: 'KD', revealedCard: 'KH', revealedSeat: 3, revealedTeam: 1 });
    expect(parseRedKingRejected({ ...REJ, revealed: { card: 'KH', seat: null, team: null } })?.revealedTeam).toBeNull();
    expect(parseRedKingRejected({ type: 'play' })).toBeNull();
  });
});

describe('Ristikontra: punaisen kurkon hylkäys', () => {
  it('kortin napsautus lähettää tryRedKing eikä näytä erillistä yritä-painiketta', async () => {
    const h = makeHarness();
    await open(h);
    expect(screen.queryByRole('button', { name: /Yritä pelata/ })).toBeNull();
    await userEvent.setup().click(handCard('KD'));
    expect(h.requests).toContainEqual({ type: 'game.move', tableId: 't1', move: { type: 'tryRedKing', cards: ['KD'] }, seq: 4 });
  });

  it('tavallinen kortti valitaan edelleen napsautuksella', async () => {
    const h = makeHarness();
    await open(h);
    await userEvent.setup().click(handCard('7H'));
    expect(handCard('7H')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Pelaa 7H' })).toBeInTheDocument();
  });

  it('tapahtuma näyttää hylkäyksen, paljastaa ottopakan kurkon hetkeksi ja palauttaa piiloon', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const h = makeHarness();
    await open(h);
    expect(screen.queryByTestId('rk-revealed')).toBeNull();
    sendRejected(h, REJ);
    const seat = document.querySelector('[data-seat="1"]') as HTMLElement;
    expect(seat.querySelector('.rk-reject')).toHaveTextContent('Ei sallittu');
    expect(seat.querySelector('.rk-ghost')).not.toBeNull();
    expect(screen.queryByTestId('rk-revealed')).toBeNull(); // vielä hylkäysvaihe
    act(() => void vi.advanceTimersByTime(950));
    const revealed = screen.getByTestId('rk-revealed');
    expect(document.querySelector('[data-pile="won1"]')).toContainElement(revealed);
    expect(revealed.querySelector('img')).toHaveAttribute('src', expect.stringContaining('/KH.svg'));
    expect(seat.querySelector('.rk-reject')).toBeNull();
    act(() => void vi.advanceTimersByTime(1850));
    expect(revealed.className).toContain('rk-hide'); // kääntyy takaisin
    act(() => void vi.advanceTimersByTime(600));
    expect(screen.queryByTestId('rk-revealed')).toBeNull();
    // loki
    expect(screen.getByText('Olli yritti pelata ♦K – ei sallittu: ♥K on jo pelattu')).toBeInTheDocument();
  });

  it('oma yritys: oma kortti nousee kädessä ja palaa (kortti pysyy kädessä)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const h = makeHarness();
    await open(h);
    sendRejected(h, { ...REJ, player: 0 });
    expect(handCard('KD').closest('.hand-card')).toHaveClass('rk-try');
    expect(document.querySelector('[data-seat="0"] .rk-ghost')).toBeNull();
    act(() => void vi.advanceTimersByTime(950));
    expect(handCard('KD').closest('.hand-card')).not.toHaveClass('rk-try');
    expect(handCard('KD')).toBeInTheDocument();
  });

  it('revealed.team null: ei käännettävää korttia, tikki korostuu', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const h = makeHarness();
    await open(h);
    sendRejected(h, { ...REJ, revealed: { card: 'KH', seat: null, team: null } });
    act(() => void vi.advanceTimersByTime(950));
    expect(screen.queryByTestId('rk-revealed')).toBeNull();
    expect(document.querySelector('[data-pile="trick"]')).toHaveClass('rk-glow');
    act(() => void vi.advanceTimersByTime(1850));
    act(() => void vi.advanceTimersByTime(600));
    expect(document.querySelector('[data-pile="trick"]')).not.toHaveClass('rk-glow');
  });

  it('prefers-reduced-motion: paljastus näkyy staattisena ilman kääntövaihetta ja poistuu', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const h = makeHarness();
    await open(h);
    sendRejected(h, REJ);
    act(() => void vi.advanceTimersByTime(950));
    expect(screen.getByTestId('rk-revealed').className).toContain('rk-reveal');
    act(() => void vi.advanceTimersByTime(1850));
    expect(screen.queryByTestId('rk-revealed')).toBeNull(); // ei hide-vaihetta
  });

  it('historiaa ei toisteta pöydän avautuessa', async () => {
    const h = makeHarness();
    await open(h);
    expect(document.querySelector('.rk-reject')).toBeNull();
  });
});

describe('redKingRejected i18n', () => {
  const name = (i: number) => `P${i + 1}`;
  it('fi ja en', () => {
    expect(eventLine('ristikontra', REJ, name)).toBe('P2 yritti pelata ♦K – ei sallittu: ♥K on jo pelattu');
    setLocale('en');
    expect(eventLine('ristikontra', REJ, name)).toBe('P2 tried to play ♦K – not allowed: ♥K has already been played');
  });
});
