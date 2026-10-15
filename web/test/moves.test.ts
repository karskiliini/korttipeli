import { describe, expect, it } from 'vitest';
import type { LabeledMove } from '@korttipeli/engine';
import { cardsOf, casinoQuickMove, hasCardMoves, isDimmed, matchingMoves, moveButtons, playableCards, quickMove, quickPlayMove, pickUpMove, sameCards, tableCardsOf, toggleHandSelection, trailMove, uniqueIds } from '../src/game/moves.ts';
import { configFor, currentPreset, CUSTOM_PRESET, DEFAULT_PRESET } from '../src/game/config.ts';
import { GAMES } from '@korttipeli/engine';

const mv = (type: string, label: string, cards?: string[]): LabeledMove => ({ move: cards ? { type, cards } : { type }, label });
const moves = [mv('play', 'Pelaa 7♥', ['7H']), mv('play', 'Pelaa 7♥7♠', ['7H', '7S']), mv('play', 'Pelaa 9♣', ['9C']), mv('pickUp', 'Nosta pino')];

describe('siirtopainikkeet', () => {
  it('ilman valintaa vain kortittomat siirrot', () => {
    expect(moveButtons(moves, []).map((m) => m.label)).toEqual(['Nosta pino']);
  });
  it('valinta -> täsmälleen vastaava siirto (järjestyksestä riippumatta)', () => {
    expect(moveButtons(moves, ['7S', '7H']).map((m) => m.label)).toEqual(['Pelaa 7♥7♠']);
    expect(moveButtons(moves, ['9C'])).toHaveLength(1);
    expect(moveButtons(moves, ['2C'])).toHaveLength(0);
  });
  it('apufunktiot', () => {
    expect(cardsOf(moves[3])).toEqual([]);
    expect(sameCards(['A', 'B'], ['B', 'A'])).toBe(true);
    expect(sameCards(['A'], ['A', 'A'])).toBe(false);
    expect(hasCardMoves(moves)).toBe(true);
    expect(hasCardMoves([moves[3]])).toBe(false);
    expect([...playableCards(moves)].sort()).toEqual(['7H', '7S', '9C']);
    expect(matchingMoves(moves, ['9C'])).toHaveLength(1);
  });
  it('himmennys vain omalla vuorolla', () => {
    expect(isDimmed('2C', moves, true)).toBe(true);
    expect(isDimmed('9C', moves, true)).toBe(false);
    expect(isDimmed('2C', moves, false)).toBe(false);
    expect(isDimmed('2C', [], true)).toBe(false);
  });
  it('pikasiirto vain kun yksiselitteinen', () => {
    expect(quickMove('9C', moves)?.label).toBe('Pelaa 9♣');
    expect(quickMove('7H', moves)?.label).toBe('Pelaa 7♥');
    expect(quickMove('2C', moves)).toBeNull();
    expect(quickMove('9C', [...moves, mv('play', 'Toinen', ['9C'])])).toBeNull();
  });
  it('toistuville korteille omat tunnisteet', () => {
    expect(uniqueIds(['7H', '7H', '2C'])).toEqual(['7H#0', '7H#1', '2C#0']);
  });
});

describe('pöytäkorttisiirrot', () => {
  const t1 = { move: { type: 'playTable', card: '9H' }, label: 'a' } as never;
  const t2 = { move: { type: 'playTable', tableCards: ['9H', '9S'] }, label: 'b' } as never;
  const ch = { move: { type: 'challenge' }, label: 'c' } as never;
  it('valinta vastaa tableCards- ja card-muotoa', () => {
    const moves = [t1, t2, ch];
    expect(tableCardsOf(t1)).toEqual(['9H']);
    expect(tableCardsOf(t2)).toEqual(['9H', '9S']);
    expect(matchingMoves(moves, [], [])).toEqual([ch]);
    expect(matchingMoves(moves, [], ['9H'])).toEqual([t1]);
    expect(matchingMoves(moves, [], ['9S', '9H'])).toEqual([t2]);
    expect(hasCardMoves([t1])).toBe(true);
  });
});

describe('sääntöeditorin esiasetukset', () => {
  it('oletukset, esiasetus ja mukautettu tunnistetaan', () => {
    const g = GAMES.find((x) => x.presets.length > 0)!;
    const info = { id: g.id, name: g.name, minPlayers: g.minPlayers, maxPlayers: g.maxPlayers, configSchema: g.configSchema, presets: g.presets } as never;
    expect(currentPreset(info, configFor(info, null))).toBe(DEFAULT_PRESET);
    const p = g.presets.find((x) => currentPreset(info, configFor(info, x.id)) === x.id);
    if (p) expect(currentPreset(info, configFor(info, p.id))).toBe(p.id);
    const key = Object.keys(g.configSchema.properties).find((k) => g.configSchema.properties[k].type === 'boolean' && !g.configSchema.properties[k].readOnly)!;
    expect(currentPreset(info, { ...configFor(info, null), [key]: !g.configSchema.properties[key].default })).not.toBe(DEFAULT_PRESET);
    expect(CUSTOM_PRESET).toBeTruthy();
  });
});

describe('käsikortin valinta', () => {
  it('kasino/laisto: yksi kortti kerrallaan, toinen korvaa aiemman', () => {
    expect(toggleHandSelection([], 2, true)).toEqual([2]);
    expect(toggleHandSelection([2], 0, true)).toEqual([0]);
    expect(toggleHandSelection([0], 0, true)).toEqual([]);
  });
  it('muut pelit: monivalinta', () => {
    expect(toggleHandSelection([2], 0, false)).toEqual([0, 2]);
    expect(toggleHandSelection([0, 2], 0, false)).toEqual([2]);
  });
  it('laillisten siirtojen perusteella: samanarvoiset lisätään, eriarvoinen korvaa', () => {
    const hand = ['7H', '7S', '9C'];
    expect(toggleHandSelection([0], 1, false, hand, moves)).toEqual([0, 1]);
    expect(toggleHandSelection([0, 1], 2, false, hand, moves)).toEqual([2]);
    // punainen ja musta kakkonen: ei yhteistä siirtoa -> korvaa
    const twos = [mv('play', 'a', ['2H']), mv('play', 'b', ['2S'])];
    expect(toggleHandSelection([0], 1, false, ['2H', '2S'], twos)).toEqual([1]);
    // ei siirtoja (ei oma vuoro): vapaa monivalinta
    expect(toggleHandSelection([0], 2, false, hand, [])).toEqual([0, 2]);
  });
  it('pikalyönti: yksi täsmäävä siirto monelle kortille', () => {
    expect(quickPlayMove(['7S', '7H'], moves)?.label).toBe('Pelaa 7♥7♠');
    expect(quickPlayMove(['7H', '9C'], moves)).toBeNull();
    expect(quickPlayMove(['9C'], moves)?.label).toBe('Pelaa 9♣');
    expect(quickPlayMove([], moves)).toBeNull();
  });
  it('pickUpMove löytää noston', () => {
    expect(pickUpMove(moves)?.label).toBe('Nosta pino');
    expect(pickUpMove([moves[0]])).toBeNull();
  });
  it('trailMove löytyy kortille, jolla on otto', () => {
    const mv = (move: object): LabeledMove => ({ move, label: '' }) as LabeledMove;
    const moves = [mv({ type: 'capture', cards: ['8H'], take: ['8C'] }), mv({ type: 'trail', cards: ['8H'] })];
    expect(trailMove('8H', moves)?.move).toEqual({ type: 'trail', cards: ['8H'] });
  });
  it('casinoQuickMove pöytää casinossa mutta ottaa laiston ainoan pakollisen vaihtoehdon', () => {
    const labeled = (move: object): LabeledMove => ({ move, label: '' }) as LabeledMove;
    const capture = labeled({ type: 'capture', cards: ['AH'], take: ['6D', '8H'] });
    const trail = labeled({ type: 'trail', cards: ['AH'] });
    expect(casinoQuickMove('AH', [capture, trail])).toBe(trail);
    expect(casinoQuickMove('AH', [capture])).toBe(capture);
    expect(casinoQuickMove('AH', [capture, labeled({ type: 'capture', cards: ['AH'], take: ['5S', '9H'] })])).toBeNull();
  });
});
