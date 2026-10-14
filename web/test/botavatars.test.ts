import { describe, expect, it } from 'vitest';
import { AVATARS, assignBotAvatars } from '../src/game/avatars.ts';
import { makeSeatDisplays } from '../src/game/layout.ts';

const seats = (n: number, botFrom = 1) =>
  Array.from({ length: n }, (_, i) => ({ index: i, isBot: i >= botFrom, avatarId: i < botFrom ? 'curie' : null }));

describe('assignBotAvatars', () => {
  it('on deterministinen ja tuntee vain hahmolistan hahmoja', () => {
    const a = assignBotAvatars('table-x', seats(4));
    expect(assignBotAvatars('table-x', seats(4))).toEqual(a);
    expect(a.size).toBe(3);
    for (const id of a.values()) expect(AVATARS.some((x) => x.id === id)).toBe(true);
  });
  it('botit eroavat toisistaan ja pöydän ihmisistä', () => {
    for (const id of ['a', 'b', 'c', 'pöytä-42', '']) {
      const a = [...assignBotAvatars(id, seats(5)).values()];
      expect(new Set(a).size).toBe(a.length);
      expect(a).not.toContain('curie');
    }
  });
  it('eri pöydät saavat vaihtelevia hahmoja', () => {
    const firsts = new Set(Array.from({ length: 30 }, (_, i) => assignBotAvatars(`t${i}`, seats(2)).get(1)));
    expect(firsts.size).toBeGreaterThan(3);
  });
  it('ei-bottipaikoille ei anneta mitään; toisto sallitaan vain jos hahmot loppuvat', () => {
    expect(assignBotAvatars('t', seats(1)).size).toBe(0);
    const many = Array.from({ length: 14 }, (_, i) => ({ index: i, isBot: true, avatarId: null }));
    expect(assignBotAvatars('t', many).size).toBe(14);
  });
  it('makeSeatDisplays antaa botille avatarin', () => {
    const table = {
      id: 'tt', seats: [
        { index: 0, user: { id: 'u', displayName: 'A', avatarId: 'curie' }, isBot: false, connected: true },
        { index: 1, user: null, isBot: true, connected: true },
      ],
    } as never;
    const s = makeSeatDisplays({ table, base: null, activeSeats: [], mySeat: 0 });
    expect(s[1].avatarId).toBe(assignBotAvatars('tt', seats(2)).get(1));
    expect(s[1].avatarId).not.toBe('curie');
    expect(s[0].avatarId).toBe('curie');
  });
});
