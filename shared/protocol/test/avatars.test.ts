import { describe, expect, it } from 'vitest';
import { AVATAR_IDS, pickBotAvatar } from '../src/index.ts';

describe('pickBotAvatar', () => {
  it('on deterministinen ja palauttaa tunnetun hahmon', () => {
    const a = pickBotAvatar('t1', 2, new Set());
    expect(pickBotAvatar('t1', 2, new Set())).toBe(a);
    expect(AVATAR_IDS).toContain(a);
  });
  it('ohittaa varatut hahmot', () => {
    for (let i = 0; i < 20; i++) {
      const taken = new Set([pickBotAvatar(`t${i}`, 1, new Set())]);
      expect(taken.has(pickBotAvatar(`t${i}`, 1, taken))).toBe(false);
    }
  });
  it('eri pöydät vaihtelevat; kaikki varattu -> toisto sallitaan', () => {
    expect(new Set(Array.from({ length: 30 }, (_, i) => pickBotAvatar(`t${i}`, 0, new Set()))).size).toBeGreaterThan(3);
    expect(AVATAR_IDS).toContain(pickBotAvatar('t', 0, new Set(AVATAR_IDS)));
  });
  it('hahmolistassa ei kaksoiskappaleita', () => {
    expect(new Set(AVATAR_IDS).size).toBe(AVATAR_IDS.length);
  });
});
