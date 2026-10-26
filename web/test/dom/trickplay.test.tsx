// @vitest-environment jsdom
// Tikin ratkaiseva viimeinen lyönti (SPEC §10 "Tikkipinot", 26.10.): lyöty kortti lentää aina ensin pöytään (tikin paikalle)
// ja vasta sen jälkeen alkaa keruu, vaikka lyöjä itse ottaa tikin ja näkymässä tikki on jo tyhjä.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { devCheck } from '../../src/game/devCheck.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const bots = [1, 2, 3].map((index) => ({ index, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }));
const T = table({ id: 't1', number: 1, gameType: 'ristikontra', gameName: 'Ristikontra', status: 'playing', seats: [{ index: 0, user: me, isBot: false, connected: true }, ...bots] });
const turn = (s: number) => ({ activeSeats: [s], deadline: null });
const G = { ...GAME, id: 'ristikontra', name: 'Ristikontra', minPlayers: 4, maxPlayers: 4 };

interface Rec { card: string; frames: Keyframe[]; delay: number }
let recs: Rec[] = [];

/** Sijainnit luokan mukaan (jsdomissa ei asettelua): keskusta (500,300), tikki (500,300), oma käsi alhaalla, paikat reunoilla. */
const SEAT_XY: Record<number, [number, number]> = { 0: [500, 700], 1: [100, 400], 2: [500, 60], 3: [900, 400] };
function stubLayout(): void {
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    const box = (cx: number, cy: number, w: number, h: number): DOMRect => ({ x: cx - w / 2, y: cy - h / 2, left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2, width: w, height: h, toJSON: () => ({}) }) as DOMRect;
    const el = this as HTMLElement;
    if (el.matches('.felt')) return box(500, 400, 1000, 800);
    const seat = el.closest('[data-seat]');
    if (seat && el.matches('.seat-avatar')) { const [x, y] = SEAT_XY[Number(seat.getAttribute('data-seat'))]; return box(x, y, 50, 50); }
    if (el.matches('.hand')) return box(500, 700, 600, 100);
    if (el.matches('.hand [data-card]')) { const i = [...(el.parentElement?.querySelectorAll('[data-card]') ?? [])].indexOf(el); return box(300 + i * 60, 700, 50, 70); }
    if (el.closest('[data-pile="trick"]') && el.matches('[data-pcard]')) { const i = [...(el.parentElement?.children ?? [])].indexOf(el); return box(480 + i * 15, 300, 50, 70); }
    if (el.matches('[data-pile="trick"] .pile-cards')) return box(500, 300, 80, el.classList.contains('empty') ? 20 : 90);
    const pile = el.closest('[data-pile]')?.getAttribute('data-pile');
    if (pile && el.matches('.pile-cards')) return box(pile.startsWith('won') ? 800 : 300, 500, 50, 70);
    return box(0, 0, 0, 0);
  };
}
function stubAnimate(): void {
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    writable: true,
    value(this: HTMLElement, kf: Keyframe[], opts: { delay?: number }) {
      if (this.classList.contains('flying-card')) recs.push({ card: this.dataset.card ?? '?', frames: kf, delay: opts.delay ?? 0 });
      return { cancel() {}, set onfinish(_fn: (() => void) | null) {} };
    },
  });
}
const xy = (kf: Keyframe): [number, number] => {
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(String(kf.transform));
  return [Number(m?.[1]), Number(m?.[2])];
};

const mk = (over: { hand: string[]; trick: string[]; won0: number }) =>
  view({
    game: 'ristikontra',
    numPlayers: 4,
    players: [{ handCount: over.hand.length, hand: over.hand }, { handCount: 5 }, { handCount: 5 }, { handCount: 5 }],
    piles: [
      { id: 'deck', label: 'Pakka', cards: [], count: 0 },
      { id: 'trick', label: 'Tikki', cards: over.trick, count: over.trick.length },
      { id: 'won0', label: 'Otetut', cards: [], count: over.won0 },
      { id: 'won1', label: 'Otetut', cards: [], count: 0 },
    ],
  });

async function open(h: Harness) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [G] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: mk({ hand: ['6H', '7C', '8D'], trick: ['KS', 'AS', 'QS'], won0: 0 }), turn: turn(0) });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  h.skipAnimations();
}

beforeEach(() => { recs = []; stubLayout(); stubAnimate(); devCheck.strict = false; });
afterEach(() => { vi.useRealTimers(); delete (Element.prototype as unknown as { animate?: unknown }).animate; });

describe('tikin viimeinen lyönti, lyöjä ottaa tikin itse', () => {
  it('oma 6H lentää ensin tikin paikalle (pöydän keskelle) ja vasta sitten ottopakkaan', async () => {
    const h = makeHarness();
    await open(h);
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'play', player: 0, cards: ['6H'] }, { type: 'trickWon', player: 0, team: 0, cards: ['KS', 'AS', 'QS', '6H'], points: 14 }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: mk({ hand: ['7C', '8D'], trick: [], won0: 4 }), turn: turn(0) });
    const mine = recs.filter((r) => r.card === '6H').sort((a, b) => a.delay - b.delay);
    expect(mine.length).toBeGreaterThanOrEqual(2);
    const [land, collect] = mine;
    const end = (r: Rec): [number, number] => xy(r.frames[r.frames.length - 1]);
    // Ensimmäinen lento: kädestä (y 700) tikin paikalle (y ~300), ei ottopakkaan (x 800 - 25).
    expect(xy(land.frames[0])[1]).toBeGreaterThan(600);
    expect(Math.abs(end(land)[1] - 265)).toBeLessThan(60);
    expect(Math.abs(end(land)[0] - 500)).toBeLessThan(100);
    expect(collect.delay).toBeGreaterThan(land.delay);
  });

  it('pinojärjestys lentokerroksessa = lyöntijärjestys: viimeksi lyöty kortti on aiempien tikin korttien kopioiden päällä (ei pohjalla)', async () => {
    const h = makeHarness();
    await open(h);
    // Oikeanpuoleinen (paikka 3) lyö viimeisenä ja ottaa tikin; tikissä on jo kolme korttia.
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'play', player: 3, cards: ['6H'] }, { type: 'trickWon', player: 3, team: 1, cards: ['KS', 'AS', 'QS', '6H'], points: 14 }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: mk({ hand: ['6H', '7C', '8D'], trick: [], won0: 0 }), turn: turn(3) });
    const z = (card: string): number[] =>
      [...document.querySelectorAll<HTMLElement>(`[data-testid="flight"][data-card="${card}"]`)].map((e) => Number(e.style.zIndex === '' ? -1 : e.style.zIndex));
    for (const old of ['KS', 'AS', 'QS']) for (const zz of z(old)) for (const last of z('6H')) expect(last, `${old} alla`).toBeGreaterThan(zz);
    expect(z('KS')[0]).toBeLessThan(z('AS')[0]);
    expect(z('AS')[0]).toBeLessThan(z('QS')[0]);
  });
});

describe('pinon korttijärjestys = lyöntijärjestys eri paikoilta lyötäessä', () => {
  const FIRST = ['KS', 'AS', 'QS', '6H'];
  const SEATS = [1, 2, 3, 0];
  const order = (): string[] => [...document.querySelectorAll<HTMLElement>('[data-pile="trick"] [data-pcard]')].map((e) => e.dataset.pcard ?? '');
  it.each([[0], [1], [2], [3]])('4 lyöntiä paikoilta %i alkaen: DOM-järjestys on lyöntijärjestys animaation aikana ja jälkeen', async (startAt) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const h = makeHarness();
    await open(h);
    h.skipAnimations();
    const seats = SEATS.map((_, i) => (startAt + i) % 4);
    const played: string[] = [];
    for (let i = 0; i < 3; i++) {
      played.push(FIRST[i]);
      const seq = 5 + i;
      h.push({ type: 'game.event', tableId: 't1', seq, events: [{ type: 'play', player: seats[i], cards: [FIRST[i]] }] } as never);
      h.push({ type: 'game.view', tableId: 't1', seq, view: mk({ hand: ['6H', '7C', '8D'], trick: [...played], won0: 0 }), turn: turn(seats[i + 1]) });
      act(() => void vi.advanceTimersByTime(200));
      expect(order(), `animaation aikana ${i}`).toEqual(played);
      act(() => void vi.advanceTimersByTime(3000));
      expect(order(), `animaation jälkeen ${i}`).toEqual(played);
    }
  });
});
