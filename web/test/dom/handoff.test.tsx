// @vitest-environment jsdom
// Lentokopion luovutus pinon korttiin (docs/animaatiojono.md 3.4, 6 kohta 4): kohde tulee näkyviin samassa commitissa kuin
// lento merkitään perille, kopio on vielä DOMissa seuraavassa framessa, ja pinon kortit säilyvät samoina DOM-solmuina.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { TableScreen } from '../../src/components/TableScreen.tsx';
import { devCheck } from '../../src/game/devCheck.ts';
import { THROW_VISIBLE } from '../../src/game/throw.ts';
import { GAME, makeHarness, table, view } from './helpers.tsx';
import type { Harness } from './helpers.tsx';

const me = { id: 'me', displayName: 'Minä', avatarId: 'curie' };
const bots = [1, 2].map((index) => ({ index, user: null, isBot: true, connected: true, botAvatarId: 'mozart' }));
const T = table({ id: 't1', number: 1, status: 'playing', seats: [{ index: 0, user: me, isBot: false, connected: true }, ...bots] });
const turn = (s: number) => ({ activeSeats: [s], deadline: null });
const PILE = ['3C', '4D', '5H', '6S', '7C', '8D'];

const mk = (pile: string[], opp1: number) =>
  view({
    players: [{ handCount: 3, hand: ['3H', '8S', 'KD'] }, { handCount: opp1 }, { handCount: 4 }],
    piles: [
      { id: 'deck', label: 'Pakka', cards: [], count: 20 },
      { id: 'pile', label: 'Pino', cards: pile, count: pile.length },
      { id: 'removed', label: 'Poistetut', cards: [], count: 0 },
    ],
  });

/** Element.animate -tynkä: jokaisen lennon pääanimaation `onfinish` otetaan talteen ja laukaistaan käsin. */
const finishers: (() => void)[] = [];
function stubAnimate(): void {
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: () => {
      const anim = { cancel() {}, set onfinish(fn: (() => void) | null) { if (fn) finishers.push(fn); } };
      return anim;
    },
  });
}

async function open(h: Harness) {
  await h.signIn();
  h.push({ type: 'welcome', protocolVersion: 1, user: me, games: [GAME] });
  h.push({ type: 'lobby.snapshot', tables: [T] });
  h.push({ type: 'table.state', table: T, mySeat: 0, spectating: false });
  h.push({ type: 'game.view', tableId: 't1', seq: 4, view: mk(PILE.slice(0, 5), 5), turn: turn(1) });
  act(() => h.app.openTable('t1'));
  h.renderWith(<TableScreen tableId="t1" />);
  h.skipAnimations();
}
const pcards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-pile="pile"] [data-pcard]')];

beforeEach(() => {
  finishers.length = 0;
  stubAnimate();
  devCheck.strict = true;
  devCheck.violations.length = 0;
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  devCheck.strict = true;
  vi.useRealTimers();
});

describe('lentokopion luovutus', () => {
  it('lennon valmistuminen näyttää kohteen samassa commitissa; kopio poistuu vasta kahden kuvan päästä; pinon solmut säilyvät', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const h = makeHarness();
    await open(h);
    expect(THROW_VISIBLE).toBeLessThan(6);
    const before = pcards();
    expect(before).toHaveLength(THROW_VISIBLE);
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'play', player: 1, cards: ['8D'] }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: mk(PILE, 4), turn: turn(2) });
    // Kuudes kortti lyödään: kohde on piilossa lennon ajan, ja vanhat näkyvät kortit ovat samat DOM-solmut (avain = uid).
    const after = pcards();
    const target = after.find((e) => e.dataset.pcard === '8D')!;
    expect(target.style.visibility).toBe('hidden');
    for (const old of before.slice(1)) expect(after).toContain(old);
    const copy = document.querySelector('[data-testid="flight"][data-card="8D"]');
    expect(copy).not.toBeNull();
    // Lento valmistuu: kohde näkyviin heti, kopio yhä päällä.
    expect(finishers.length).toBeGreaterThan(0);
    act(() => { for (const f of finishers.splice(0)) f(); });
    expect(pcards().find((e) => e.dataset.pcard === '8D')).toBe(target);
    expect(target.style.visibility).toBe('');
    expect(document.querySelector('[data-testid="flight"][data-card="8D"]')).toBe(copy);
    // Kahden kuvan jälkeen kopio poistuu.
    act(() => void vi.advanceTimersByTime(40));
    expect(document.querySelector('[data-testid="flight"][data-card="8D"]')).toBeNull();
    expect(devCheck.violations).toEqual([]);
  });

  it('lennon loppukehys pysyy täysin näkyvänä kohdekortin kohdalla (ei häivytystä ennen luovutusta)', async () => {
    const frames: Keyframe[][] = [];
    Object.defineProperty(Element.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: (kf: Keyframe[]) => { frames.push(kf); return { cancel() {}, set onfinish(_fn: (() => void) | null) {} }; },
    });
    const h = makeHarness();
    await open(h);
    h.push({ type: 'game.event', tableId: 't1', seq: 5, events: [{ type: 'play', player: 1, cards: ['8D'] }] } as never);
    h.push({ type: 'game.view', tableId: 't1', seq: 5, view: mk(PILE, 4), turn: turn(2) });
    const main = frames.find((kf) => kf.length >= 3 && kf.some((f) => typeof f.transform === 'string' && f.transform.includes('translate')));
    expect(main).toBeDefined();
    expect(main![main!.length - 1].opacity).toBe(1);
  });
});
