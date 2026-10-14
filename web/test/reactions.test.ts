import { describe, expect, it } from 'vitest';
import { AVATAR_IDS } from '@korttipeli/protocol';
import { CHARACTER_REACTIONS, characterReaction, eventsAfter, genericReaction, reactionClass, reactionForEvent, reactionsForEvents, reactionsForResult } from '../src/game/reactions.ts';

describe('reactionForEvent', () => {
  it('pinon nosto → häviöreaktio, pelistä pääsy → voitto', () => {
    expect(reactionForEvent({ type: 'pickUp', player: 2, count: 5 })).toEqual({ seat: 2, kind: 'lose' });
    expect(reactionForEvent({ type: 'out', player: 1 })).toEqual({ seat: 1, kind: 'win' });
  });
  it('muut tai pelaajattomat tapahtumat → null', () => {
    expect(reactionForEvent({ type: 'play', player: 0, cards: [] })).toBeNull();
    expect(reactionForEvent({ type: 'pickUp' })).toBeNull();
    expect(reactionForEvent({ type: 'out', player: 1.5 })).toBeNull();
  });
});

describe('reactionsForResult', () => {
  it('voittajat win, häviäjät lose (paskahousu)', () => {
    expect(reactionsForResult({ winners: [0, 2], losers: [1] })).toEqual([
      { seat: 0, kind: 'win' }, { seat: 2, kind: 'win' }, { seat: 1, kind: 'lose' },
    ]);
    expect(reactionsForResult({ winners: [], losers: [] })).toEqual([]);
  });
});

describe('eventsAfter / reactionsForEvents', () => {
  const a = { type: 'play', player: 0 }, b = { type: 'pickUp', player: 1 }, c = { type: 'out', player: 1 };
  it('palauttaa vain uudet tapahtumat identiteetillä', () => {
    expect(eventsAfter([a, b, c], b)).toEqual([c]);
    expect(eventsAfter([a, b, c], c)).toEqual([]);
    expect(eventsAfter([a, b], null)).toEqual([a, b]);
    expect(eventsAfter([b, c], a)).toEqual([b, c]); // pudonnut listasta
  });
  it('yksi reaktio per paikka, viimeisin voittaa', () => {
    expect(reactionsForEvents([a, b, c])).toEqual([{ seat: 1, kind: 'win' }]);
  });
  it('reactionClass', () => {
    expect(reactionClass('win')).toBe('react-win');
    expect(reactionClass(undefined)).toBe('');
  });
});

describe('hahmokohtaiset reaktiot', () => {
  it('jokaisella AVATAR_IDS-hahmolla on oma voitto- ja häviöreaktio rekvisiitalla', () => {
    for (const id of AVATAR_IDS) {
      for (const kind of ['win', 'lose'] as const) {
        const r = characterReaction(id, kind);
        expect(r.emoji ?? r.text, `${id} ${kind}`).toBeTruthy();
        expect(r).not.toEqual(genericReaction(kind));
        expect(reactionClass(kind, id)).toBe(`react-${kind} m-${r.motion}`);
      }
      expect(characterReaction(id, 'win')).not.toEqual(characterReaction(id, 'lose'));
    }
    expect(Object.keys(CHARACTER_REACTIONS).sort()).toEqual([...AVATAR_IDS].sort());
  });
  it('tuntematon tai puuttuva avatarId → yleinen reaktio', () => {
    for (const id of ['tuntematon', '', null, undefined, 'toString', '__proto__']) {
      expect(characterReaction(id, 'win')).toEqual(genericReaction('win'));
      expect(characterReaction(id, 'lose')).toEqual(genericReaction('lose'));
      expect(reactionClass('win', id)).toBe('react-win');
      expect(reactionClass('lose', id)).toBe('react-lose');
    }
    expect(genericReaction('win')).toEqual({ motion: 'spin' });
    expect(genericReaction('lose')).toEqual({ motion: 'shake' });
  });
  it('esimerkit', () => {
    expect(characterReaction('einstein', 'win').text).toBe('E=mc²');
    expect(characterReaction('tesla', 'win').emoji).toBe('⚡');
    expect(characterReaction('kivi', 'lose').text).toBe('Ei, ei, ei!');
    expect(characterReaction('mozart', 'lose').motion).toBe('rise');
  });
});
