// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { GAME2, makeHarness, table, view } from './helpers.tsx';
import type { DealSummary, UnitSummary } from '../../../engine/src/games/kasino.ts';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1',
  gameType: 'kasino',
  gameName: 'Kasino',
  status: 'finished',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'kivi' },
  ],
});

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
const ALL = SUITS.flatMap((s) => RANKS.map((r) => `${r}${s}`));

function unit(u: number, pile: string[], total: number, cumulative: number): UnitSummary {
  const pointCards = pile.filter((c) => c === 'TD' || c === '2S' || c[0] === 'A');
  return {
    unit: u,
    seats: [u],
    pile,
    pointCards,
    breakdown: [
      { key: 'cards', count: pile.length, points: u === 0 ? 1 : 0 },
      { key: 'spades', count: pile.filter((c) => c[1] === 'S').length, points: u === 0 ? 2 : 0 },
      { key: 'tenOfDiamonds', count: pile.includes('TD') ? 1 : 0, points: pile.includes('TD') ? 2 : 0 },
      { key: 'twoOfSpades', count: pile.includes('2S') ? 1 : 0, points: pile.includes('2S') ? 1 : 0 },
      { key: 'aces', count: pile.filter((c) => c[0] === 'A').length, points: pile.filter((c) => c[0] === 'A').length },
      { key: 'mokit', count: 0, points: 0 },
    ],
    total,
    cumulative,
  };
}

function deal(dealNo: number): DealSummary {
  const a = ALL.filter((_, i) => i < 30); // 30 korttia: 13 patoa, ässät, pata-2, mutta ei ruutukymppiä
  const b = ALL.filter((_, i) => i >= 30); // 22 korttia: sisältää ruutukympin
  return { dealNo, units: [unit(0, a, 7, 7 * dealNo), unit(1, b, 3, 3 * dealNo)], removed: [], dead: [], complete: true };
}

function open(opts: { details?: unknown; game?: string; events?: unknown[]; phase?: 'finished' | 'playing'; piles?: unknown[] }) {
  const h = makeHarness();
  return (async () => {
    await h.signIn();
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME2] });
    h.push({ type: 'table.state', table: opts.phase === 'playing' ? { ...T, status: 'playing' } : T, mySeat: 0, spectating: false });
    const finished = opts.phase !== 'playing';
    const viewMsg = {
      type: 'game.view' as const,
      tableId: 't1',
      seq: 9,
      view: view({
        game: opts.game ?? 'kasino',
        numPlayers: 2,
        players: [{ handCount: 0, hand: [] }, { handCount: 0 }],
        phase: finished ? 'finished' : 'playing',
        activePlayers: finished ? [] : [0],
        legalMoves: [],
        piles: (opts.piles ?? []) as never,
        ...(finished ? { result: { winners: [0], losers: [1], scores: [14, 6], summary: 'Paikka 1 voitti', ...(opts.details ? { details: opts.details as Record<string, unknown> } : {}) } } : {}),
      }),
      turn: { activeSeats: [], deadline: null },
    };
    h.push(viewMsg);
    if (opts.events) {
      h.push({ type: 'game.event', tableId: 't1', seq: 10, events: opts.events } as never);
      h.push({ ...viewMsg, seq: 10 });
    }
    h.skipAnimations();
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);
  })();
}

describe('Kasino: pistekortit ja koko kääntöpakka tuloksessa', () => {
  it('renderöi kaikki pile-kortit (30 + 22), pistekortit nostettuina ja padat korostettuina', async () => {
    await open({ details: { lowerIsBetter: false, deals: [deal(1)] } });
    const dlg = screen.getByRole('dialog', { name: 'Tulos' });
    const mine = within(dlg).getByRole('list', { name: 'Kääntöpakka: Minä' });
    const bot = dlg.querySelectorAll('.cs-unit')[1];
    expect(mine.querySelectorAll('[data-card]')).toHaveLength(30);
    expect(bot.querySelectorAll('[data-card]')).toHaveLength(22);
    // pistekortit: ässät AS, AH, AD + pata-2; botilla AC ja ruutukymppi
    const pts = [...mine.querySelectorAll('[data-point="true"]')].map((e) => e.getAttribute('data-card')).sort();
    expect(pts).toEqual(['2S', 'AD', 'AH', 'AS']);
    for (const el of mine.querySelectorAll('[data-point="true"]')) expect((el as HTMLElement).style.transform).toMatch(/translateY\(-?10px\)/);
    expect(mine.querySelectorAll('[data-card]:not([data-point]) ')).toHaveLength(26);
    // padat korostettu erikseen
    expect(mine.querySelectorAll('.spade')).toHaveLength(13);
    expect(bot.querySelectorAll('.spade')).toHaveLength(0);
    expect(bot.querySelector('[data-card="TD"]')).toHaveAttribute('data-point', 'true');
    // pistekortin siirtosuunta: ylempi yksikkö alas, alempi ylös
    expect((mine.querySelector('[data-point="true"]') as HTMLElement).style.transform).toBe('translateY(10px)');
    expect((bot.querySelector('[data-point="true"]') as HTMLElement).style.transform).toBe('translateY(-10px)');
  });

  it('laistokasino 44 + 8: syrjään pantu pino näytetään, jotta kortit täsmäävät 52:een', async () => {
    const a = ALL.filter((_, i) => i < 30);
    const b = ALL.filter((_, i) => i >= 30 && i < 44);
    const removed = ALL.filter((_, i) => i >= 44);
    const d = { ...deal(1), units: [unit(0, a, 7, 7), unit(1, b, 3, 3)], removed };
    await open({ details: { lowerIsBetter: true, deals: [d] } });
    const dlg = screen.getByRole('dialog', { name: 'Tulos' });
    const extra = within(dlg).getByRole('list', { name: 'Syrjään pantu' });
    expect(extra.querySelectorAll('[data-card]')).toHaveLength(8);
    expect(dlg.querySelectorAll('[data-card]')).toHaveLength(52);
    expect(dlg.querySelector('[data-extra="dead"]')).toBeNull();
  });

  it('erittely, summa ja kumulatiivinen oikein; ei laiston tekstiä kasinossa', async () => {
    await open({ details: { lowerIsBetter: false, deals: [deal(1)] } });
    const dlg = screen.getByRole('dialog', { name: 'Tulos' });
    const row = (k: string) => dlg.querySelector(`tr[data-row="${k}"]`) as HTMLElement;
    expect(within(row('cards')).getByText('30 ×')).toBeInTheDocument();
    expect(row('cards').textContent).toContain('Eniten kortteja');
    expect(row('spades').textContent).toContain('Eniten patoja');
    expect(row('tenOfDiamonds').textContent).toContain('Ruutukymppi');
    expect(row('twoOfSpades').textContent).toContain('Patakakkonen');
    expect(row('aces').textContent).toContain('Ässät');
    expect(row('mokit').textContent).toContain('Mökit');
    expect(row('total').textContent).toBe('Yhteensä73');
    expect(row('cumulative').textContent).toBe('Kokonaispisteet73');
    expect(within(dlg).queryByText(/pienin pistemäärä voittaa/)).toBeNull();
  });

  it('laistokasino: huomio pienin voittaa; useampi jako: viimeinen oletuksena, välilehdet vaihtavat', async () => {
    await open({ game: 'laistokasino', details: { lowerIsBetter: true, deals: [deal(1), deal(2), deal(3)] } });
    const dlg = screen.getByRole('dialog', { name: 'Tulos' });
    expect(within(dlg).getByText(/pienin pistemäärä voittaa/)).toBeInTheDocument();
    const tabs = within(dlg).getAllByRole('tab');
    expect(tabs.map((x) => x.textContent)).toEqual(['Kierros 1', 'Kierros 2', 'Kierros 3']);
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    expect(dlg.querySelector('.cs-deal')).toHaveAttribute('data-deal', '3');
    expect(dlg.querySelector('tr[data-row="cumulative"]')!.textContent).toBe('Kokonaispisteet219');
    await userEvent.setup().click(tabs[0]);
    expect(dlg.querySelector('.cs-deal')).toHaveAttribute('data-deal', '1');
    expect(dlg.querySelector('tr[data-row="cumulative"]')!.textContent).toBe('Kokonaispisteet73');
  });

  it('jaon lopun yhteenveto dealScore-tapahtumasta, suljettavissa', async () => {
    await open({ phase: 'playing', events: [{ type: 'dealScore', points: [7, 3], scores: [7, 3], summary: deal(1) }, { type: 'newDeal', dealNo: 2, table: [], deckCount: 40 }] });
    const panel = screen.getByRole('dialog', { name: 'Jaon yhteenveto' });
    expect(within(panel).getByText('Jako 1 päättyi')).toBeInTheDocument();
    expect(panel.querySelectorAll('[data-card]')).toHaveLength(52);
    await userEvent.setup().click(within(panel).getByRole('button', { name: 'Sulje' }));
    expect(screen.queryByRole('dialog', { name: 'Jaon yhteenveto' })).toBeNull();
  });

  it('390 px -mobiiliasettelu näyttää kaikki 20 pöytäkorttia ja siirtää kääntöpakat pelaajien viereen', async () => {
    const cards = ALL.slice(0, 20);
    await open({ phase: 'playing', piles: [
      { id: 'table', label: 'Pöytä', cards, count: 20 },
      { id: 'taken-0', label: 'Kääntöpakka', cards: [], count: 14 },
      { id: 'taken-1', label: 'Kääntöpakka', cards: [], count: 9 },
    ] });
    const tablePile = document.querySelector('[data-pile="table"]') as HTMLElement;
    expect(tablePile.querySelectorAll('[data-pcard]')).toHaveLength(20);
    expect(tablePile.querySelector('.pile-cards')).toHaveClass('spread');
    expect(tablePile.textContent).not.toMatch(/\+\d+/);

    const mine = document.querySelector('[data-seat="0"] [data-pile="taken-0"]') as HTMLElement;
    const opponent = document.querySelector('[data-seat="1"] [data-pile="taken-1"]') as HTMLElement;
    expect(mine).not.toBeNull();
    expect(opponent).not.toBeNull();
    expect(mine.querySelectorAll('.captured-card')).toHaveLength(12);
    expect(opponent.querySelectorAll('.captured-card')).toHaveLength(9);
    expect(mine).not.toHaveTextContent('14');
    expect(opponent).not.toHaveTextContent('9');
    expect(document.querySelector('.felt-center [data-pile="taken-0"]')).toBeNull();
  });

  it('pelin päätyttyä myös pinot näytetään kokonaan', async () => {
    const cards = ALL.slice(0, 20);
    await open({ piles: [{ id: 'taken-0', label: 'Otetut', cards, count: 20 }] });
    expect(document.querySelectorAll('[data-pile="taken-0"] [data-pcard]')).toHaveLength(20);
  });
});
