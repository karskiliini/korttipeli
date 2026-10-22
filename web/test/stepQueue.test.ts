import { describe, expect, it } from 'vitest';
import type { ClientView, GameEvent } from '@korttipeli/engine';
import { backlogMode, classify, emptyQueue, fastForward, finish, isIdle, onEvent, onView, startNext } from '../src/game/stepQueue.ts';
import type { QueueState } from '../src/game/stepQueue.ts';

const turn = { activeSeats: [0], deadline: null };
const v = (n: number, over: Record<string, unknown> = {}): ClientView =>
  ({
    game: 'paskahousu', viewer: 0, numPlayers: 3, phase: 'playing', result: null, activePlayers: [0],
    players: [{ handCount: 3, hand: ['7H', '7S', 'KD'] }, { handCount: 5 }, { handCount: 4 }],
    piles: [{ id: 'pile', label: 'Pino', cards: Array.from({ length: n }, () => '3C'), count: n }, { id: 'deck', label: 'Pakka', cards: [], count: 20 }],
    legalMoves: [],
    ...over,
  }) as ClientView;
const play = (player: number): GameEvent => ({ type: 'play', player, cards: ['3C'] });

function feed(q: QueueState, seq: number, events: GameEvent[] = [play(1)]): QueueState {
  return onView(onEvent(q, seq, events), { seq, view: v(seq), turn });
}
const opened = (): QueueState => onView(emptyQueue(), { seq: 4, view: v(4), turn });

describe('classify', () => {
  it('luokittelee seq-tilanteet', () => {
    const q = opened();
    expect(classify(emptyQueue(), 3)).toBe('first');
    expect(classify(q, 5)).toBe('append');
    expect(classify(q, 4)).toBe('replace');
    expect(classify(q, 7)).toBe('gap');
    expect(classify(q, 2)).toBe('gap');
    expect(classify(q, 0)).toBe('rematch');
  });
});

describe('jonon eteneminen', () => {
  it('ensimmäinen näkymä näytetään heti ilman animaatiota', () => {
    const q = opened();
    expect(q.displayed?.seq).toBe(4);
    expect(q.latest?.seq).toBe(4);
    expect(isIdle(q)).toBe(true);
  });

  it('kolme event+view-paria peräkkäin tuottaa kolme vaihetta oikeassa järjestyksessä; näytetty tila ei hyppää', () => {
    let q = opened();
    q = feed(q, 5);
    q = feed(q, 6);
    q = feed(q, 7);
    expect(q.latest?.seq).toBe(7);
    expect(q.displayed?.seq).toBe(4);
    expect(q.current?.seq).toBe(5);
    expect(q.inbox.map((s) => s.seq)).toEqual([6, 7]);
    expect(q.current?.events).toEqual([play(1)]);
    q = finish(q);
    expect(q.displayed?.seq).toBe(5);
    expect(q.current?.seq).toBe(6);
    q = finish(finish(q));
    expect(q.displayed?.seq).toBe(7);
    expect(isIdle(q)).toBe(true);
  });

  it('tapahtumaton vaihe näytetään heti, kun jono on levossa, mutta jonottaa muuten', () => {
    let q = opened();
    q = onView(q, { seq: 5, view: v(5), turn });
    expect(q.displayed?.seq).toBe(5);
    q = feed(q, 6);
    q = onView(q, { seq: 7, view: v(7), turn });
    expect(q.displayed?.seq).toBe(5);
    expect(q.inbox.map((s) => s.seq)).toEqual([7]);
    q = finish(q);
    expect(q.displayed?.seq).toBe(7);
  });

  it('sama seq korvaa uusimman eikä animoi', () => {
    let q = opened();
    q = onView(q, { seq: 4, view: v(9), turn: { activeSeats: [1], deadline: null } });
    expect(q.latest?.view.piles[0].count).toBe(9);
    expect(q.displayed?.view.piles[0].count).toBe(9);
    expect(q.displayed?.turn.activeSeats).toEqual([1]);
    expect(q.epoch).toBe(opened().epoch);
  });

  it('korvaus kesken vaiheen päivittää jonossa olevan vaiheen mutta säilyttää tapahtumat', () => {
    let q = opened();
    q = feed(q, 5);
    q = feed(q, 6);
    q = onView(q, { seq: 6, view: v(8), turn });
    expect(q.inbox[0].view.piles[0].count).toBe(8);
    expect(q.inbox[0].events).toEqual([play(1)]);
    expect(q.latest?.events).toEqual([play(1)]);
  });

  it('seq-aukko johtaa pikakelaukseen ja tyhjentää jonon', () => {
    let q = opened();
    q = feed(q, 5);
    q = feed(q, 6);
    const epoch = q.epoch;
    q = feed(q, 9);
    expect(q.displayed?.seq).toBe(9);
    expect(q.current).toBeNull();
    expect(q.inbox).toEqual([]);
    expect(q.epoch).toBeGreaterThan(epoch);
  });

  it('seq 0 rematchissa pikakelaa ja aloittaa aloitusjakovaiheen', () => {
    let q = opened();
    q = feed(q, 5);
    const fresh = v(0, {
      players: [{ handCount: 3, hand: ['7H', '7S', 'KD'] }, { handCount: 3 }, { handCount: 3 }],
      piles: [{ id: 'pile', label: 'Pino', cards: [], count: 0 }, { id: 'removed', label: 'Poisto', cards: [], count: 0 }, { id: 'deck', label: 'Pakka', cards: [], count: 40 }],
    });
    q = onView(onEvent(q, 0, []), { seq: 0, view: fresh, turn });
    expect(q.current?.kind).toBe('initial');
    expect(q.current?.seq).toBe(0);
    expect(q.displayed?.view.players[0].handCount).toBe(0);
    expect(q.displayed?.view.players[0].hand).toEqual([]);
    expect(q.inbox).toEqual([]);
    q = finish(q);
    expect(q.displayed?.view.players[0].handCount).toBe(3);
  });

  it('muiden kädenkoon kasvu ilman tapahtumia on animoitava vaihe', () => {
    let q = opened();
    const grown = v(4, { players: [{ handCount: 3, hand: ['7H', '7S', 'KD'] }, { handCount: 8 }, { handCount: 4 }] });
    q = onView(q, { seq: 5, view: grown, turn });
    expect(q.current?.seq).toBe(5);
  });

  it('saman seq:n tapahtumat kuuluvat vaiheeseen vain kerran', () => {
    let q = opened();
    q = onEvent(q, 5, [play(1)]);
    q = onEvent(q, 5, [play(2)]);
    q = onView(q, { seq: 5, view: v(5), turn });
    expect(q.current?.events).toEqual([play(1), play(2)]);
    expect(q.pendingEvents[5]).toBeUndefined();
    expect(q.current?.eventEnd).toBe(q.eventTotal);
  });
});

describe('ruuhka', () => {
  const burst = (n: number): QueueState => {
    let q = opened();
    for (let i = 1; i <= n; i++) q = feed(q, 4 + i);
    return q;
  };
  it('kiritila alkaa kun jonossa on 3 vaihetta ja päättyy kun enintään 1', () => {
    let q = burst(4); // current + 3 inboxissa
    expect(q.inbox).toHaveLength(3);
    q = startNext(finish(q)); // vaihe 6 käynnistyy kun jonossa on 3
    expect(backlogMode(q)).toBe('catchUp');
    q = finish(q); // vaihe 7: jonossa 2, kiritila jatkuu
    expect(backlogMode(q)).toBe('catchUp');
    q = finish(q); // vaihe 8: jonossa 1, kiritila päättyy
    expect(q.inbox.length).toBe(0);
    expect(backlogMode(q)).toBe('normal');
    expect(backlogMode(burst(1))).toBe('normal');
    expect(backlogMode(burst(3))).toBe('normal');
  });
  it('12 vaihetta jonossa pikakelaa', () => {
    const q = burst(13);
    expect(q.inbox).toEqual([]);
    expect(q.displayed?.seq).toBe(17);
    expect(q.current).toBeNull();
  });
  it('pikakelaus säilyttää uusimman', () => {
    const q = fastForward(burst(3));
    expect(q.displayed?.seq).toBe(7);
  });
});
