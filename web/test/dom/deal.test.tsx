// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { setLocale } from '../../src/i18n/index.ts';
import { GAME2, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const T = table({
  id: 't1',
  number: 3,
  gameType: 'ristikontra',
  gameName: 'Ristikontra',
  status: 'playing',
  seats: [
    { index: 0, user: me, isBot: false, connected: true },
    { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
    { index: 2, user: null, isBot: true, connected: true, botAvatarId: 'mozart' },
  ],
});
const HAND = ['2H', '5C', '7D', '9S', 'JH', 'KC'];

async function open(h: Harness, game: string, v: ReturnType<typeof view>, seq: number) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME2] });
  h.push({ type: 'lobby.snapshot', tables: [{ ...T, gameType: game }] });
  h.push({ type: 'table.state', table: { ...T, gameType: game }, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq, view: v, turn: { activeSeats: [0], deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}
const visibleHand = (): number => [...document.querySelectorAll('.hand .hand-card')].filter((e) => (e as HTMLElement).style.visibility !== 'hidden').length;
const oppCount = (seat: number): number => document.querySelectorAll(`[data-seat="${seat}"] .seat-hand .fan-card`).length;
const tick = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setLocale('fi');
});

describe('jakoanimaatio: kortti ilmestyy käteen vasta kun sen lento saapuu (SPEC 22.10.)', () => {
  it('oma käsi ja vastustajien kortit kasvavat saapumisten myötä, eivät ole valmiiksi täynnä', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const h = makeHarness();
    await open(h, 'ristikontra', view({
      game: 'ristikontra',
      players: [{ handCount: 6, hand: HAND }, { handCount: 6 }, { handCount: 6 }],
      piles: [{ id: 'deck', label: 'Pakka', cards: [], count: 20 }, { id: 'trick', label: 'Tikki', cards: [], count: 0 }],
    }), 0);
    // Heti avauksen jälkeen kortit ovat vielä pakassa: kädessä ei ole näkyviä kortteja.
    expect(document.querySelectorAll('.hand .hand-card')).toHaveLength(6);
    expect(visibleHand()).toBe(0);
    expect(oppCount(1)).toBe(0);
    expect(oppCount(2)).toBe(0);
    const series: number[] = [];
    const total: number[] = [];
    for (let i = 0; i < 40; i++) {
      tick(50);
      series.push(visibleHand());
      total.push(visibleHand() + oppCount(1) + oppCount(2));
    }
    // Kasvaa vain ylöspäin, yksi kerrallaan: ei hyppyä 0 -> 6, ja loppuun mennessä kaikki ovat perillä.
    expect(series).toEqual([...series].sort((a, b) => a - b));
    expect(series.some((n) => n > 0 && n < 6)).toBe(true);
    expect(total.every((n, i) => i === 0 || n - total[i - 1] <= 3)).toBe(true);
    expect(series.at(-1)).toBe(6);
    expect(oppCount(1)).toBe(6);
    expect(oppCount(2)).toBe(6);
    // Lentokopio poistuu kahden kuvan päästä luovutuksesta (saumaton vaihto kohdekorttiin).
    await act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); });
    expect(document.querySelectorAll('[data-testid="flight"]')).toHaveLength(0);
  });

  it('paskahousu: piilokortit, avoimet pöytäkortit ja kädet ilmestyvät saapuessaan', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const h = makeHarness();
    await open(h, 'paskahousu', view({
      game: 'paskahousu',
      players: [{ handCount: 3, hand: ['4C', '8D', 'QS'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: [], count: 0 },
        { id: 'removed', label: 'Poistettu', cards: [], count: 0 },
        { id: 'table-0', label: 'Pöytä 1', cards: ['3H', '6S', 'TD'], count: 3 },
        { id: 'hidden-0', label: 'Piilo 1', cards: [], count: 3 },
      ],
    }), 0);
    const tableShown = (): number => [...document.querySelectorAll('[data-pile="table-0"] [data-pcard]')].filter((e) => (e as HTMLElement).style.visibility !== 'hidden').length;
    expect(visibleHand()).toBe(0);
    expect(tableShown()).toBe(0);
    let sawPartial = false;
    for (let i = 0; i < 60; i++) {
      tick(50);
      if (tableShown() > 0 && tableShown() < 3) sawPartial = true;
    }
    expect(sawPartial).toBe(true);
    expect(tableShown()).toBe(3);
    expect(visibleHand()).toBe(3);
  });
});

describe('F22: avatar reagoi vasta kun lyöty kortti on laskeutunut', () => {
  it('trickWon-reaktio odottaa jonossa olevien lentojen loppua', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const h = makeHarness();
    const base = view({
      game: 'ristikontra',
      players: [{ handCount: 3, hand: ['4C', '8D', 'QS'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [{ id: 'deck', label: 'Pakka', cards: [], count: 5 }, { id: 'trick', label: 'Tikki', cards: [], count: 0 }, { id: 'won0', label: 'T1', cards: [], count: 0 }, { id: 'won1', label: 'T2', cards: [], count: 0 }],
    });
    await open(h, 'ristikontra', base, 7);
    h.push({ type: 'game.event', tableId: 't1', seq: 8, events: [
      { type: 'play', player: 1, card: 'KS' },
      { type: 'trickWon', player: 1, team: 1, cards: ['KS'], points: 3 },
    ] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 8, view: view({ ...base, piles: base.piles.map((p) => (p.id === 'won1' ? { ...p, count: 1 } : p)) }), turn: { activeSeats: [0], deadline: null } } as never);
    const react = (): boolean => document.querySelector('[data-seat="1"] .seat-avatar')?.className.includes('react-win') === true;
    expect(document.querySelectorAll('[data-testid="flight"]').length).toBeGreaterThan(0);
    expect(react()).toBe(false);
    tick(400); // lyöty kortti on vasta lentämässä / pysähdyksessä
    expect(react()).toBe(false);
    tick(2500);
    expect(react()).toBe(true);
  });
});
