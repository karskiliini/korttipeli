// @vitest-environment jsdom
// Risti-seiska: pöytäasettelu, käden järjestys, ässävalinta, suljetut puolet; pakkosiirron laskuri.
import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameInfo } from '@korttipeli/protocol';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { GAME, makeHarness, table, view } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const seats = [
  { index: 0, user: me, isBot: false, connected: true },
  { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
];
const SEVENS: GameInfo = { ...GAME, id: 'ristiseiska', name: 'Ristiseiska' };
const emptyRow = { open: false, seven: null, lowCards: [] as string[], highCards: [] as string[], lowClosed: false, highClosed: false };

function sevensView(hand: string[], rows: Record<string, unknown>, extra: Record<string, unknown> = {}, legalMoves: unknown[] = []) {
  return view({
    game: 'ristiseiska',
    activePlayers: [0],
    players: [{ handCount: hand.length, hand }, { handCount: 5 }],
    piles: [],
    legalMoves: legalMoves as never,
    ...({ rows: { C: emptyRow, D: emptyRow, H: emptyRow, S: emptyRow, ...rows }, aceEnd: null, aceValue: null, aceChoicePending: false, pendingFor: null, pledges: [0, 0] } as object),
    ...extra,
  });
}

async function open(v: ReturnType<typeof view>, events: unknown[] = []) {
  const h = makeHarness();
  const tbl = table({ id: 't1', number: 1, gameType: 'ristiseiska', gameName: 'Ristiseiska', status: 'playing', seats });
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [SEVENS] });
  h.push({ type: 'lobby.snapshot', tables: [tbl] });
  h.push({ type: 'table.state', table: tbl, mySeat: 0, spectating: false });
  if (events.length > 0) h.push({ type: 'game.event', tableId: 't1', seq: 4, events } as never);
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: [0], deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  return h;
}
const handOrder = (): string[] => Array.from(document.querySelectorAll('.hand [data-card]')).map((e) => e.getAttribute('data-card')!);
const moveReq = (h: Awaited<ReturnType<typeof open>>) => h.requests.filter((r) => r.type === 'game.move').map((r) => (r as { move: unknown }).move);

describe('Risti-seiska: pöytä', () => {
  const rows = {
    C: { open: true, seven: '7C', lowCards: ['6C', '5C'], highCards: ['8C', '9C', 'TC'], lowClosed: false, highClosed: false },
    H: { open: true, seven: '7H', lowCards: ['6H', '5H', '4H', '3H', '2H', 'AH'], highCards: ['8H'], lowClosed: true, highClosed: false },
  };

  it('neljä saraketta: yläpino seiskan yläpuolella, alapino alapuolella, vain päällimmäinen kortti', async () => {
    await open(sevensView(['3S'], rows));
    const board = screen.getByTestId('sevens-board');
    const cols = board.querySelectorAll('.sevens-col');
    expect(cols).toHaveLength(4);
    const clubs = board.querySelector('[data-suit="C"]')!;
    // DOM-järjestys ylhäältä alas: yläpino, seiska, alapino
    expect(Array.from(clubs.children).map((c) => c.className)).toEqual([expect.stringContaining('sevens-side high'), 'sevens-seven', expect.stringContaining('sevens-side low')]);
    expect(clubs.querySelector('.sevens-side.high .top')?.getAttribute('data-pcard')).toBe('TC');
    expect(clubs.querySelector('.sevens-side.low .top')?.getAttribute('data-pcard')).toBe('5C');
    expect(clubs.querySelector('.sevens-seven [data-pcard]')?.getAttribute('data-pcard')).toBe('7C');
    expect(clubs.querySelectorAll('.sevens-side.high [data-pcard]')).toHaveLength(1);
    // lentoankkuri: sarake on pinon (row-X) mittauskohde
    expect(clubs.getAttribute('data-pile')).toBe('row-C');
  });

  it('suljettu puoli on nurin (data-closed), avoin ei; ässän arvon merkintä pöydällä', async () => {
    await open(sevensView(['3S'], rows, { aceValue: 1, aceEnd: 'low' }));
    const hearts = screen.getByTestId('sevens-board').querySelector('[data-suit="H"]')!;
    expect(hearts.querySelector('.sevens-side.low')).toHaveAttribute('data-closed');
    expect(hearts.querySelector('.sevens-side.high')).not.toHaveAttribute('data-closed');
    expect(screen.getByTestId('ace-marker')).toHaveTextContent('A = 1');
  });

  it('ässän arvo avoin: merkintä kertoo valinnasta', async () => {
    await open(sevensView(['3S'], rows, { aceChoicePending: true }));
    expect(screen.getByTestId('ace-marker')).toHaveTextContent('valitaan');
  });

  it('käsi maittain ja suuruusjärjestyksessä', async () => {
    await open(sevensView(['KC', '3S', 'AS', '9C', '7H', '2H'], rows, { aceValue: 1 }));
    expect(handOrder()).toEqual(['AS', '3S', '2H', '7H', '9C', 'KC']);
  });

  it('A=14: ässä viimeisenä maansa sisällä', async () => {
    await open(sevensView(['AS', '3S', 'KS'], rows, { aceValue: 14 }));
    expect(handOrder()).toEqual(['3S', 'KS', 'AS']);
  });
});

describe('Risti-seiska: ässävalinta', () => {
  const lo = { move: { type: 'play', cards: ['KS'], ace: 'low' }, label: 'Pelaa K, ässä = 1' };
  const hi = { move: { type: 'play', cards: ['KS'], ace: 'high' }, label: 'Pelaa K, ässä = 14' };

  it('valitun kortin kaksi vaihtoehtoa -> yksi nappi ja valintadialogi, valinta lähettää ace-kentän', async () => {
    const h = await open(sevensView(['KS', '3H'], {}, { aceChoicePending: true }, [lo, hi]));
    const user = userEvent.setup();
    await user.click(document.querySelector('.hand [data-card="KS"]')!);
    expect(screen.queryByRole('button', { name: 'Pelaa K, ässä = 1' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /valitse ässän arvo/i }));
    const dlg = screen.getByRole('dialog', { name: 'Valitse ässän arvo' });
    await user.click(within(dlg).getByRole('button', { name: 'A = 14' }));
    expect(moveReq(h)).toEqual([{ type: 'play', cards: ['KS'], ace: 'high' }]);
  });

  it('tuplaklikkaus avaa dialogin, peruutus ei lähetä mitään', async () => {
    const h = await open(sevensView(['KS'], {}, { aceChoicePending: true }, [lo, hi]));
    const user = userEvent.setup();
    await user.dblClick(document.querySelector('.hand [data-card="KS"]')!);
    const dlg = screen.getByRole('dialog', { name: 'Valitse ässän arvo' });
    await user.click(within(dlg).getByRole('button', { name: 'Peruuta' }));
    expect(screen.queryByRole('dialog', { name: 'Valitse ässän arvo' })).toBeNull();
    expect(moveReq(h)).toEqual([]);
  });

  it('aceEnd-tapahtuma: ilmoitus kaikille', async () => {
    const h = await open(sevensView(['3H'], {}, { aceValue: 14, aceEnd: 'high' }));
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'aceEnd', player: 1, end: 'high', value: 14 }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: sevensView(['3H'], {}, { aceValue: 14, aceEnd: 'high' }), turn: { activeSeats: [0], deadline: null } });
    expect(await screen.findByTestId('ace-banner')).toHaveTextContent('valitsi: A = 14');
  });
});

describe('Antopeli', () => {
  it('give-siirto kortille: valinta + nappi lähettää give {cards:[c]}', async () => {
    const give = { move: { type: 'give', cards: ['3H'] }, label: 'Anna 3H' };
    const h = await open(sevensView(['3H', '9C'], {}, { pendingFor: 1 }, [give, { move: { type: 'give', cards: ['9C'] }, label: 'Anna 9C' }]));
    const user = userEvent.setup();
    await user.click(document.querySelector('.hand [data-card="3H"]')!);
    await user.click(screen.getByRole('button', { name: 'Anna 3H' }));
    expect(moveReq(h)).toEqual([{ type: 'give', cards: ['3H'] }]);
  });
});

describe('Ottopeli ja kysyminen', () => {
  it('ask- ja take-siirrot ovat nappeja ja lähettävät siirron sellaisenaan', async () => {
    const h = await open(sevensView(['3H'], {}, {}, [{ move: { type: 'ask' }, label: 'Pyydä kortti' }, { move: { type: 'take' }, label: 'Ota kortti edelliseltä' }]));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Pyydä kortti' }));
    await user.click(screen.getByRole('button', { name: 'Ota kortti edelliseltä' }));
    expect(moveReq(h)).toEqual([{ type: 'ask' }, { type: 'take' }]);
  });
  it('390 px: neljä saraketta mahtuu leveyteen (korttileveys 14vw, väli 2,4vw)', () => {
    const w = 390;
    const card = Math.min(84, Math.max(40, 0.14 * w));
    const gap = Math.min(22, Math.max(6, 0.024 * w));
    expect(4 * card + 3 * gap).toBeLessThan(w);
  });
});

describe('pakkosiirron laskuri pöydässä', () => {
  async function openPaska(turn: Record<string, unknown>) {
    const h = makeHarness();
    const tbl = table({ id: 't1', number: 1, status: 'playing', seats });
    await h.signIn();
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
    h.push({ type: 'lobby.snapshot', tables: [tbl] });
    h.push({ type: 'table.state', table: tbl, mySeat: 0, spectating: false });
    const v = view({ players: [{ handCount: 1, hand: ['3H'] }, { handCount: 2 }], piles: [{ id: 'pile', label: 'Pino', cards: ['9S', 'KS'], count: 2 }], legalMoves: [{ move: { type: 'pickUp' }, label: 'Nosta pino' }] });
    h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: [0], deadline: null, ...turn } } as never);
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);
    return h;
  }
  it('autoMoveAt: edistymispalkki pinon alla; pelaaja voi nostaa itse; kenttä pois -> palkki pois', async () => {
    const h = await openPaska({ autoMoveAt: new Date(Date.now() + 1500).toISOString() });
    const bar = screen.getByTestId('auto-move');
    expect(bar).toHaveAttribute('role', 'progressbar');
    await userEvent.setup().click(document.querySelector('[data-pile="pile"] .pile-cards')!);
    expect(h.requests.filter((r) => r.type === 'game.move')).toHaveLength(1);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: view({ players: [{ handCount: 1, hand: ['3H'] }, { handCount: 2 }] }), turn: { activeSeats: [0], deadline: null } } as never);
    expect(screen.queryByTestId('auto-move')).toBeNull();
  });
  it('ei autoMoveAt-kenttää: ei palkkia', async () => {
    await openPaska({});
    expect(screen.queryByTestId('auto-move')).toBeNull();
  });
});
