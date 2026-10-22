// @vitest-environment jsdom
// 15.10. UI-säännöt: tummennus + kytkin, ottopakan kerrospino, sääntö-toast, kokeile pakasta, käden lajittelu, neljä samaa.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { ServerError } from '../../src/net/connection.ts';
import { setLocale } from '../../src/i18n/index.ts';
import { DIM_OFF_KEY, RULE_POPUP_MS } from '../../src/game/ruleHints.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const seats = [
  { index: 0, user: me, isBot: false, connected: true },
  { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
];
const T = table({ id: 't1', number: 7, status: 'playing', seats });

const pl = (cards: string[]) => ({ move: { type: 'play', cards }, label: `Pelaa ${cards.join(' ')}` });
const handCard = (c: string): HTMLElement => document.querySelector(`.hand [data-card="${c}"]`) as HTMLElement;
const handOrder = (): string[] => Array.from(document.querySelectorAll('.hand [data-card]')).map((e) => e.getAttribute('data-card')!);
const moveReq = (h: Harness) => h.requests.filter((r) => r.type === 'game.move');

async function open(h: Harness, v: ReturnType<typeof view>, opts: { active?: number[]; tbl?: typeof T } = {}) {
  const tbl = opts.tbl ?? T;
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [tbl] });
  h.push({ type: 'table.state', table: tbl, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: opts.active ?? v.activePlayers, deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}

const v2 = (hand: string[], legalMoves: unknown[], extra: Record<string, unknown> = {}) =>
  view({
    activePlayers: [0],
    players: [{ handCount: hand.length, hand }, { handCount: 3 }],
    piles: [
      { id: 'deck', label: 'Pakka', cards: [], count: 20 },
      { id: 'pile', label: 'Pino', cards: ['9S'], count: 1 },
    ],
    legalMoves: legalMoves as never,
    ...extra,
  });

afterEach(() => {
  vi.useRealTimers();
  setLocale('fi', false);
});

describe('pelaamattomien korttien tummennus', () => {
  it('omalla vuorolla ei-lyötävät kortit tummennetaan, lyötävät eivät', async () => {
    await open(makeHarness(), v2(['7H', 'KD'], [pl(['KD'])]));
    expect(handCard('7H').className).toContain('dimmed');
    expect(handCard('KD').className).not.toContain('dimmed');
  });

  it('ei vuoroa: ei tummennusta', async () => {
    await open(makeHarness(), v2(['7H', 'KD'], [pl(['KD'])], { activePlayers: [1] }), { active: [1] });
    expect(handCard('7H').className).not.toContain('dimmed');
  });

  it('kaikki kortit lyötävissä (valepaska): ei tummennusta', async () => {
    await open(makeHarness(), v2(['7H', 'KD'], [pl(['7H']), pl(['KD']), pl(['7H', 'KD'])]));
    expect(document.querySelectorAll('.hand .dimmed')).toHaveLength(0);
  });

  it('Options-kytkin poistaa tummennuksen ja tallentuu localStorageen; oletus päällä', async () => {
    await open(makeHarness(), v2(['7H', 'KD'], [pl(['KD'])]));
    const user = userEvent.setup();
    expect(localStorage.getItem(DIM_OFF_KEY)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Valinnat' }));
    const toggle = within(screen.getByRole('dialog', { name: 'Valinnat' })).getByLabelText('Tummenna kortit, joita ei voi lyödä');
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(localStorage.getItem(DIM_OFF_KEY)).toBe('1');
    expect(handCard('7H').className).not.toContain('dimmed');
    await user.click(toggle);
    expect(localStorage.getItem(DIM_OFF_KEY)).toBe('0');
    expect(handCard('7H').className).toContain('dimmed');
  });
});

describe('ottopakka korttipinona', () => {
  const deckOf = (count: number) => v2(['7H'], [pl(['7H'])], { piles: [{ id: 'deck', label: 'Pakka', cards: [], count }, { id: 'pile', label: 'Pino', cards: ['9S'], count: 1 }] });

  it.each([
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
    [5, 4],
    [6, 5],
    [10, 5],
    [11, 6],
    [52, 6],
  ])('%i korttia -> %i kerrosta, ei numeroa', async (count, layers) => {
    await open(makeHarness(), deckOf(count));
    const deck = document.querySelector('[data-pile="deck"]') as HTMLElement;
    expect(deck.querySelector('.deck-stack')).toHaveAttribute('data-layers', String(layers));
    // ei tarkkaa korttimäärää tekstinä, nimikkeissä eikä ruudunlukijateksteissä
    expect(deck.textContent).toBe('Pakka');
    expect(deck.querySelector('.pile-label')?.textContent).toBe('Pakka');
    for (const el of Array.from(deck.querySelectorAll('[aria-label], [title], img'))) {
      expect(`${el.getAttribute('aria-label') ?? ''}${el.getAttribute('title') ?? ''}${el.getAttribute('alt') ?? ''}`).not.toMatch(/\d/);
    }
  });

  it('muiden pinojen määrä näkyy edelleen', async () => {
    await open(makeHarness(), deckOf(8));
    expect(document.querySelector('[data-pile="pile"] .pile-label')?.textContent).toBe('Pino · 1');
  });

  it('kun pakka loppuu, pino häipyy animoidusti ja poistuu', async () => {
    const h = makeHarness();
    await open(h, deckOf(2));
    expect(document.querySelector('.deck-stack')).toHaveAttribute('data-layers', '2');
    vi.useFakeTimers({ shouldAdvanceTime: true });
    act(() => h.push({ type: 'game.view', tableId: 't1', seq: 5, view: deckOf(0), turn: { activeSeats: [0], deadline: null } }));
    expect(document.querySelector('.deck-stack.leaving')).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(document.querySelector('.deck-stack.leaving')).toBeNull();
    expect(document.querySelector('[data-pile="deck"] .deck-edge')).toBeNull();
    expect(document.querySelector('[data-pile="deck"] .pile-empty')).not.toBeNull();
  });
});

describe('kokeile pakasta klikkaamalla', () => {
  const TRY = { move: { type: 'tryDeck' }, label: 'Kokeile pakasta' };
  const deckEl = (): HTMLElement | null => document.querySelector('[data-pile="deck"] .deck-stack');

  it('tryDeck laillinen: pakka on painike (aria-label, deck-try) ja klikkaus lähettää siirron', async () => {
    const h = makeHarness();
    await open(h, v2(['3H'], [TRY, { move: { type: 'pickUp' }, label: 'Nosta pino' }]));
    const deck = deckEl()!;
    expect(deck).toHaveAttribute('role', 'button');
    expect(deck).toHaveAttribute('aria-label', 'Kokeile pakasta');
    expect(deck.className).toContain('deck-try');
    await userEvent.setup().click(deck);
    expect(moveReq(h).map((r) => (r as { move: unknown }).move)).toEqual([{ type: 'tryDeck' }]);
  });

  it('Enter-näppäin toimii; englanniksi aria-label vaihtuu', async () => {
    setLocale('en', false);
    const h = makeHarness();
    await open(h, v2(['3H'], [TRY]));
    const deck = deckEl()!;
    expect(deck).toHaveAttribute('aria-label', 'Try the deck');
    deck.focus();
    await userEvent.setup().keyboard('{Enter}');
    expect(moveReq(h)).toHaveLength(1);
  });

  it('nostopeli (draw): pakan klikkaus nostaa, "Ota kortti" -nappi ei ole näkyvissä, pakka korostuu', async () => {
    const h = makeHarness();
    const DRAW = { move: { type: 'draw' }, label: 'Ota kortti' };
    await open(h, v2(['3H'], [pl(['3H']), DRAW, { move: { type: 'pass' }, label: 'Ohi' }]));
    const deck = deckEl()!;
    expect(deck).toHaveAttribute('role', 'button');
    expect(deck.className).toContain('deck-try');
    expect(screen.queryByRole('button', { name: 'Ota kortti' })).toBeNull();
    expect(deck).toHaveAttribute('aria-label', 'Nosta kortti pakasta');
    await userEvent.setup().click(deck);
    expect(moveReq(h).map((r) => (r as { move: unknown }).move)).toEqual([{ type: 'draw' }]);
  });

  it('ei painike, kun tryDeck ei ole laillinen tai ei ole oma vuoro', async () => {
    await open(makeHarness(), v2(['3H'], [pl(['3H'])]));
    expect(deckEl()).not.toHaveAttribute('role');
    expect(document.querySelector('.deck-try')).toBeNull();
  });

  it('ei painike toisen vuorolla', async () => {
    await open(makeHarness(), v2(['3H'], [TRY], { activePlayers: [1] }), { active: [1] });
    expect(document.querySelector('.deck-try')).toBeNull();
  });
});

describe('paskahousun käden lajittelu', () => {
  const engineOrder = ['3C', '9D', 'AS', '2D', '2H', '2S'];
  const mkTable = (cfg: Record<string, unknown>) => table({ id: 't1', number: 7, status: 'playing', seats, variantConfig: cfg });

  it('redTwoOrdinary päällä: punaiset kakkoset vasempaan laitaan ennen kolmosia, mustat kakkoset oikealle', async () => {
    await open(makeHarness(), v2(engineOrder, []), { tbl: mkTable({ redTwoOrdinary: true }) });
    expect(handOrder()).toEqual(['2D', '2H', '3C', '9D', 'AS', '2S']);
  });

  it('oletus (ei asetusta) = päällä', async () => {
    await open(makeHarness(), v2(engineOrder, []));
    expect(handOrder()[0]).toBe('2D');
  });

  it('redTwoOrdinary pois: vanha järjestys', async () => {
    await open(makeHarness(), v2(engineOrder, []), { tbl: mkTable({ redTwoOrdinary: false }) });
    expect(handOrder()).toEqual(engineOrder);
  });

  it('muissa peleissä ei lajittelumuutosta', async () => {
    const t = table({ id: 't1', number: 7, status: 'playing', seats, gameType: 'kasino' });
    await open(makeHarness(), v2(engineOrder, [], { game: 'kasino' }), { tbl: t });
    expect(handOrder()).toEqual(engineOrder);
  });
});

describe('neljä samaa: Kaada / Älä kaada', () => {
  const BURN = { move: { type: 'burnFour' }, label: 'Kaada' };
  const KEEP = { move: { type: 'keepFour' }, label: 'Älä kaada' };

  it('burnFour ja keepFour laillisia: kaksi nappia, kumpikin lähettää oman siirtonsa', async () => {
    const h = makeHarness();
    await open(h, v2(['7H', '7S'], [BURN, KEEP]));
    const group = screen.getByRole('group', { name: 'Neljä samaa' });
    const burn = within(group).getByRole('button', { name: 'Kaada' });
    const keep = within(group).getByRole('button', { name: 'Älä kaada' });
    // ei kaksoiskappaleita siirtopalkissa
    expect(screen.getAllByRole('button', { name: /kaada/i })).toHaveLength(2);
    const user = userEvent.setup();
    await user.click(burn);
    await user.click(keep);
    expect(moveReq(h).map((r) => (r as { move: unknown }).move)).toEqual([{ type: 'burnFour' }, { type: 'keepFour' }]);
  });

  it('englanniksi Burn / Don\'t burn', async () => {
    setLocale('en', false);
    await open(makeHarness(), v2(['7H'], [BURN, KEEP]));
    expect(screen.getByRole('button', { name: 'Burn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Don't burn" })).toBeInTheDocument();
  });

  it('ei nappeja, kun siirrot eivät ole laillisia', async () => {
    await open(makeHarness(), v2(['7H'], [pl(['7H'])]));
    expect(screen.queryByRole('group', { name: 'Neljä samaa' })).toBeNull();
  });
});

describe('sääntö-toast', () => {
  const rejectErr = async (): Promise<never> => {
    throw new ServerError('illegal_move', 'x', { key: 'eng.rule.paskahousu.lowerRank', params: { topRank: '9', cardRank: 'K' } });
  };

  it('toast on omana yläkerroksenaan (ei pöydän tai käden sisällä), napautus sulkee animoidusti, ravistus säilyy', async () => {
    const h = makeHarness({ request: rejectErr });
    await open(h, v2(['7H', 'KD'], [pl(['7H'])]));
    const user = userEvent.setup();
    await user.click(handCard('KD'));
    const popup = await screen.findByTestId('rule-popup');
    expect(popup.closest('.felt')).toBeNull();
    expect(popup.closest('.hand')).toBeNull();
    expect(handCard('KD').closest('.hand-card')?.className).toContain('rule-try');
    await user.click(popup);
    expect(popup.className).toContain('leaving');
    await waitFor(() => expect(screen.queryByTestId('rule-popup')).toBeNull());
  });

  it('katoaa itsestään 5 s kuluttua (häipyminen ensin)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const h = makeHarness({ request: rejectErr });
    await open(h, v2(['7H', 'KD'], [pl(['7H'])]));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(handCard('KD'));
    await screen.findByTestId('rule-popup');
    await act(async () => { await vi.advanceTimersByTimeAsync(RULE_POPUP_MS - 300); });
    expect(screen.getByTestId('rule-popup').className).not.toContain('leaving');
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(screen.getByTestId('rule-popup').className).toContain('leaving');
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(screen.queryByTestId('rule-popup')).toBeNull();
  });
});
