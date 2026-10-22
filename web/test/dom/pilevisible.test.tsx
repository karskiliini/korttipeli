// @vitest-environment jsdom
// Pelipakan näkyvyys ja järjestys (SPEC 22.10.): useita päällimmäisiä korttia hajalleen heitettyinä, koko pakka selauksella,
// poistopino nostopakan vieressä, ja kaato/nosto alkaa vasta kun lyöty kortti on laskeutunut.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GameInfo } from '@korttipeli/protocol';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { THROW_VISIBLE } from '../../src/game/throw.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const bots = [1, 2].map((index) => ({ index, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }));
const SEATS = [{ index: 0, user: me, isBot: false, connected: true }, ...bots];
const SEIS: GameInfo = { ...GAME, id: 'seiskanvaihto', name: 'Seiskanvaihto' };

const CARDS = ['3C', '4D', '5H', '6S', '7C', '8D', '9H', 'TS', 'JC', 'QD', 'KH', 'AS'];

async function open(h: Harness, game: GameInfo, v: ReturnType<typeof view>, pileInspect?: boolean, seq = 4) {
  const tbl = table({ id: 't1', number: 1, gameType: game.id, gameName: game.name, status: 'playing', seats: SEATS, ...(pileInspect !== undefined ? { pileInspect } : {}) });
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [game] });
  h.push({ type: 'lobby.snapshot', tables: [tbl] });
  h.push({ type: 'table.state', table: tbl, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq, view: v, turn: { activeSeats: v.activePlayers, deadline: null } });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
}
const shownCards = (pile: string): string[] => [...document.querySelectorAll(`[data-pile="${pile}"] [data-pcard]`)].map((e) => e.getAttribute('data-pcard') ?? '');
const transforms = (pile: string): string[] => [...document.querySelectorAll<HTMLElement>(`[data-pile="${pile}"] [data-pcard]`)].map((e) => e.style.transform);

afterEach(() => {
  vi.useRealTimers();
});

describe('Paskahousu: pelipakassa näkyy useita päällimmäisiä kortteja hajalleen heitettyinä', () => {
  const v = (cards: string[]) =>
    view({
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards, count: cards.length },
        { id: 'removed', label: 'Poistetut', cards: [], count: 0 },
      ],
    });

  it('selaus pois: päällimmäiset THROW_VISIBLE korttia, jokaisella oma kierto ja siirtymä (ei siististi päällekkäin)', async () => {
    const h = makeHarness();
    await open(h, GAME, v(CARDS), false);
    expect(THROW_VISIBLE).toBeGreaterThanOrEqual(4);
    expect(THROW_VISIBLE).toBeLessThanOrEqual(6);
    expect(shownCards('pile')).toEqual(CARDS.slice(-THROW_VISIBLE));
    const tf = transforms('pile');
    expect(new Set(tf).size).toBe(tf.length);
    for (const e of document.querySelectorAll<HTMLElement>('[data-pile="pile"] [data-pcard]')) {
      expect(Math.abs(Number(e.getAttribute('data-rot')))).toBeGreaterThanOrEqual(4);
      expect(e.style.transform).toMatch(/translate\(/);
    }
    // Hover ei tee mitään, kun selaus on pois.
    await userEvent.setup().hover(document.querySelector('[data-pile="pile"] .pile-cards') as HTMLElement);
    expect(document.querySelector('[data-testid="pile-fan"]')).toBeNull();
  });

  it('vähemmän kortteja kuin näkyviä: kaikki näkyvät', async () => {
    const h = makeHarness();
    await open(h, GAME, v(CARDS.slice(0, 3)), false);
    expect(shownCards('pile')).toEqual(CARDS.slice(0, 3));
  });

  it('selaus päällä: hover avaa viuhkan, jossa koko pakka lyöntijärjestyksessä', async () => {
    const h = makeHarness();
    await open(h, GAME, v(CARDS), true);
    await userEvent.setup().hover(document.querySelector('[data-pile="pile"] .pile-cards') as HTMLElement);
    const fan = document.querySelector('[data-testid="pile-fan"]') as HTMLElement;
    expect([...fan.querySelectorAll('[data-fan-card]')].map((e) => e.getAttribute('data-fan-card'))).toEqual(CARDS);
  });
});

describe('Seiskanvaihto: lyöntipakassa aiemmat kortit jäävät näkyviin heitettyinä', () => {
  const sv = (cards: string[], pileInspect = false) => {
    void pileInspect;
    return view({
      game: 'seiskanvaihto',
      piles: [
        { id: 'stock', label: 'Pakka', cards: [], count: 20 },
        { id: 'discard', label: 'Pöytä', cards, count: cards.length },
      ],
    });
  };

  it('ei vain päällimmäinen: viimeiset THROW_VISIBLE korttia, eri siirtymillä ja kierroilla', async () => {
    const h = makeHarness();
    await open(h, SEIS, sv(CARDS), false);
    expect(shownCards('discard')).toEqual(CARDS.slice(-THROW_VISIBLE));
    expect(new Set(transforms('discard')).size).toBe(THROW_VISIBLE);
  });

  it('kaksi kortti: molemmat näkyvät', async () => {
    const h = makeHarness();
    await open(h, SEIS, sv(['4H', '9H']), false);
    expect(shownCards('discard')).toEqual(['4H', '9H']);
  });

  it('selaus päällä: hover levittää koko pakan', async () => {
    const h = makeHarness();
    await open(h, SEIS, sv(CARDS), true);
    await userEvent.setup().hover(document.querySelector('[data-pile="discard"] .pile-cards') as HTMLElement);
    const fan = document.querySelector('[data-testid="pile-fan"]') as HTMLElement;
    expect(fan.querySelectorAll('[data-fan-card]')).toHaveLength(CARDS.length);
  });
});

describe('Paskahousu: poistopino on pieni pino nostopakan vieressä keskialueella', () => {
  it.each([2, 3, 5, 8])('%i paikkaa: poisto on pöydän keskialueella nostopakan vieressä, ei minkään paikan sisällä', async (n) => {
    const h = makeHarness();
    const seats = Array.from({ length: n }, (_, i) => (i === 0 ? { index: 0, user: me, isBot: false, connected: true } : { index: i, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }));
    const tbl = table({ id: 't1', number: 1, status: 'playing', seats });
    await h.signIn();
    h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
    h.push({ type: 'lobby.snapshot', tables: [tbl] });
    h.push({ type: 'table.state', table: tbl, mySeat: 0, spectating: false });
    const v = view({
      numPlayers: n,
      players: Array.from({ length: n }, (_, i) => (i === 0 ? { handCount: 1, hand: ['7H'] } : { handCount: 3 })),
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: ['4H', '6H'], count: 2 },
        { id: 'removed', label: 'Poistetut', cards: [], count: 9 },
      ],
    });
    h.push({ type: 'game.view', tableId: 't1', seq: 4, view: v, turn: { activeSeats: [0], deadline: null } });
    act(() => h.app.openTable('t1'));
    h.renderWith(<TableScreen tableId="t1" />);
    const removed = document.querySelector('[data-pile="removed"]') as HTMLElement;
    expect(removed.closest('.felt-center .piles .pile-pair')).not.toBeNull();
    expect(removed.previousElementSibling?.getAttribute('data-pile')).toBe('deck');
    expect(removed.closest('.seat, .hand, .removed-side')).toBeNull();
    expect(document.querySelectorAll('[data-pile="removed"]')).toHaveLength(1);
  });
});

describe('kaato ja nosto alkavat vasta kun lyöty kortti on laskeutunut pinoon', () => {
  const pre = () =>
    view({
      players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: ['4H', '6H'], count: 2 },
        { id: 'removed', label: 'Poistetut', cards: [], count: 5 },
      ],
    });
  const post = (removed: number) =>
    view({
      players: [{ handCount: 2, hand: ['7H', 'KD'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [
        { id: 'deck', label: 'Pakka', cards: [], count: 20 },
        { id: 'pile', label: 'Pino', cards: [], count: 0 },
        { id: 'removed', label: 'Poistetut', cards: [], count: removed },
      ],
    });
  const removedBackCount = (): number => document.querySelectorAll('[data-pile="removed"] .pile-cards > *').length;

  // Ässä ja kymppi (kaatokortit); kaatajana vastustaja (suurennus + lento) ja oma pelaaja (suora lento).
  it.each([
    ['AS', 1],
    ['TH', 1],
    ['AS', 0],
    ['TH', 0],
  ] as const)('%s pelaajalta %i: pino pysyy koossa ja "Kaato!" alkaa vasta laskeutumisen jälkeen', async (card, player) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const h = makeHarness();
    await open(h, GAME, pre());
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'play', player, cards: [card] }, { type: 'burn', player, count: 3 }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: post(8), turn: { activeSeats: [2], deadline: null } });
    const burnAt = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    const banner = () => document.querySelector('[data-testid="burn-banner"]');
    // Heti lyönnin jälkeen (lento kesken): vanha pino (4H, 6H) edelleen näkyvissä, ei kaatotekstiä, poistopino ei ole kasvanut.
    burnAt(200);
    expect(banner()).toBeNull();
    expect(shownCards('pile')).toEqual(expect.arrayContaining(['4H', '6H']));
    expect(shownCards('pile')).toContain(card);
    expect(document.querySelector<HTMLElement>(`[data-pile="pile"] [data-pcard="${card}"]`)?.style.visibility).toBe('hidden'); // lyöty kortti on vielä lennossa
    expect(removedBackCount()).toBe(1); // 5 poistettua = yksi selkäkortti/kerros (muuttumaton)
    // Lento kestää opponentilla ~1,1 s, omalla ~0,5 s: ennen sen loppua kaato ei ala.
    burnAt(player === 0 ? 150 : 700);
    expect(banner()).toBeNull();
    expect(shownCards('pile')).toContain(card);
    // Laskeutumisen jälkeen kaato alkaa: teksti näkyy, kaatokortti on pinon päällä näkyvissä.
    burnAt(900);
    expect(banner()).not.toBeNull();
    expect(document.querySelector<HTMLElement>(`[data-pile="pile"] [data-pcard="${card}"]`)?.style.visibility).not.toBe('hidden');
    expect(shownCards('pile')).toEqual(['4H', '6H', card]);
    burnAt(2200);
    expect(banner()).toBeNull();
  });

  it('pinon nosto lyönnin jälkeen: pino pysyy näkyvissä lyödyn kortin laskeutumiseen asti', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const h = makeHarness();
    await open(h, GAME, pre());
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'play', player: 1, cards: ['KD'] }, { type: 'pickUp', player: 2, count: 3 }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: post(5), turn: { activeSeats: [0], deadline: null } });
    act(() => void vi.advanceTimersByTime(300));
    expect(shownCards('pile')).toEqual(['4H', '6H', 'KD']);
    act(() => void vi.advanceTimersByTime(1800));
    expect(shownCards('pile')).toEqual([]);
  });
});
