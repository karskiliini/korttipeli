import { describe, expect, it } from 'vitest';
import type { LabeledMove } from '@korttipeli/engine';
import { cardsOf, hasCardMoves, isDimmed, matchingMoves, moveButtons, playableCards, quickMove, sameCards, uniqueIds } from '../src/game/moves.ts';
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
