import { describe, expect, it } from 'vitest';
import type { LabeledMove } from '@korttipeli/engine';
import { DEFAULT_SUIT_ORDER, aceChoiceOf, dropIndex, moveSuit, normalizeOrder, sevensViewOf, sortHandBySuit, suitGroups } from '../src/game/sevens.ts';
import { inDragZone } from '../src/game/useSuitDrag.ts';
import { AUTO_MOVE_DEFAULT_MS, autoMoveTotalMs } from '../src/game/autoMove.ts';
import { reduceServerMessage as reduce, initialState } from '../src/state/reducer.ts';
import type { BaseView } from '@korttipeli/engine';
import { deckMove } from '../src/game/moves.ts';

const mv = (move: Record<string, unknown>): LabeledMove => ({ move: { ...move } as never, label: 'x' });

describe('Risti-seiska: käden järjestys', () => {
  it('maa ensin annetussa maajärjestyksessä, maan sisällä suuruusjärjestys (A=1: ässä ensin)', () => {
    expect(sortHandBySuit(['KC', '3S', 'AS', '9C', '7H'], ['S', 'H', 'C', 'D'], 1)).toEqual(['AS', '3S', '7H', '9C', 'KC']);
  });
  it('A=14: ässä viimeiseksi maansa sisällä', () => {
    expect(sortHandBySuit(['AS', '3S', 'KS'], DEFAULT_SUIT_ORDER, 14)).toEqual(['3S', 'KS', 'AS']);
  });
  it('maaryhmät ja maan siirto säilyttävät muiden järjestyksen', () => {
    expect(suitGroups(['AS', '3S', '7H', '9C']).map((g) => [g.suit, g.indices])).toEqual([['S', [0, 1]], ['H', [2]], ['C', [3]]]);
    expect(moveSuit(['S', 'H', 'C', 'D'], 'S', 2)).toEqual(['H', 'C', 'S', 'D']);
    expect(moveSuit(['S', 'H', 'C', 'D'], 'D', 0)).toEqual(['D', 'S', 'H', 'C']);
    expect(normalizeOrder(['C'])).toEqual(['C', 'S', 'H', 'D']);
  });
  it('vedon kohde: montako muuta ryhmää jää vasemmalle', () => {
    expect(dropIndex([50, 150, 250], 120)).toBe(1);
    expect(dropIndex([50, 150, 250], 10)).toBe(0);
    expect(dropIndex([50, 150, 250], 400)).toBe(3);
  });
  it('veto alkaa vain kortin alalaidasta', () => {
    const r = { top: 100, height: 100 };
    expect(inDragZone(110, r)).toBe(false);
    expect(inDragZone(195, r)).toBe(true);
  });
});

describe('Risti-seiska: näkymä ja ässävalinta', () => {
  it('sevensViewOf tunnistaa uuden näkymän ja hylkää vanhan', () => {
    const row = { open: false, seven: null, lowCards: [], highCards: [], lowClosed: false, highClosed: false };
    const v = { game: 'ristiseiska', rows: { C: row, D: row, H: row, S: row } } as unknown as BaseView;
    expect(sevensViewOf(v)).not.toBeNull();
    expect(sevensViewOf({ game: 'ristiseiska' } as BaseView)).toBeNull();
    expect(sevensViewOf({ game: 'paskahousu', rows: {} } as unknown as BaseView)).toBeNull();
  });
  it('aceChoiceOf: kaksi siirtoa ace low/high samalle kortille', () => {
    const low = mv({ type: 'play', cards: ['KS'], ace: 'low' });
    const high = mv({ type: 'play', cards: ['KS'], ace: 'high' });
    expect(aceChoiceOf([low, high, mv({ type: 'play', cards: ['3H'] })], 'KS')).toEqual({ low, high });
    expect(aceChoiceOf([low, high], '3H')).toBeNull();
    expect(aceChoiceOf([mv({ type: 'play', cards: ['KS'] })], 'KS')).toBeNull();
  });
});

describe('pakkosiirron laskuri', () => {
  it('kesto = autoMoveAt - saapumishetki; puuttuva kenttä -> null; epäuskottava -> oletus', () => {
    const now = Date.parse('2026-10-22T12:00:00Z');
    expect(autoMoveTotalMs('2026-10-22T12:00:01.500Z', now)).toBe(1500);
    expect(autoMoveTotalMs(undefined, now)).toBeNull();
    expect(autoMoveTotalMs(null, now)).toBeNull();
    expect(autoMoveTotalMs('2026-10-22T11:59:00Z', now)).toBe(0);
    expect(autoMoveTotalMs('2026-10-22T12:10:00Z', now)).toBe(AUTO_MOVE_DEFAULT_MS);
  });
  it('reducer: autoMove tulee game.viewistä ja katoaa kun kenttä puuttuu', () => {
    const base = initialState();
    const view = { game: 'paskahousu', phase: 'playing' } as unknown as BaseView;
    const at = new Date(Date.now() + 1500).toISOString();
    const s1 = reduce(base, { type: 'game.view', tableId: 't', seq: 1, view, turn: { activeSeats: [0], deadline: null, autoMoveAt: at } } as never);
    expect(s1.sessions.t.autoMove?.ms).toBeGreaterThan(0);
    const s2 = reduce(s1, { type: 'game.view', tableId: 't', seq: 2, view, turn: { activeSeats: [0], deadline: null } } as never);
    expect(s2.sessions.t.autoMove).toBeNull();
  });
  it('deckMove tunnistaa draw-siirron', () => {
    expect(deckMove([mv({ type: 'draw' }), mv({ type: 'pass' })])?.move.type).toBe('draw');
  });
});
