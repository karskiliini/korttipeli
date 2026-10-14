import { describe, expect, it } from 'vitest';
import { AVATAR_IDS } from '@korttipeli/protocol';
import { AVATARS } from '../src/game/avatars.ts';
import { makeSeatDisplays } from '../src/game/layout.ts';

describe('bottien avatarit', () => {
  it('web-hahmolista vastaa protokollan listaa', () => {
    expect([...AVATARS.map((a) => a.id)].sort()).toEqual([...AVATAR_IDS].sort());
  });
  it('makeSeatDisplays käyttää palvelimen botAvatarId:tä', () => {
    const table = {
      id: 'tt', seats: [
        { index: 0, user: { id: 'u', displayName: 'A', avatarId: 'curie' }, isBot: false, connected: true },
        { index: 1, user: null, isBot: true, connected: true, botAvatarId: 'tesla' },
        { index: 2, user: null, isBot: true, connected: true },
      ],
    } as never;
    const s = makeSeatDisplays({ table, base: null, activeSeats: [], mySeat: 0 });
    expect(s[0].avatarId).toBe('curie');
    expect(s[1].avatarId).toBe('tesla');
    expect(s[2].avatarId).toBeNull();
  });
});
