import { describe, it, expect } from 'vitest';
import { kasino, mokkiAfterSweep, mokkiChange } from '../../src/games/kasino.ts';
import type { KasinoConfig, KasinoState } from '../../src/games/kasino.ts';
import { laistokasino } from '../../src/games/laistokasino.ts';
import type { LaistokasinoConfig, LaistokasinoState } from '../../src/games/laistokasino.ts';
import { resolveConfig } from '../../src/core/config.ts';

const kcfg = (o: Partial<KasinoConfig> = {}): KasinoConfig => resolveConfig<KasinoConfig>(kasino.configSchema, o);

function kstate(hand: string[], table: string[], o: Partial<KasinoState> = {}): KasinoState {
  const base = kasino.init(kcfg(), 2, 1);
  return {
    ...base, hands: [hand, ['3C', '4C']], table, deck: ['5C', '6C'], current: 0, phase: 'playing',
    captured: base.captured.map(() => []), mokit: [0, 0], ...o,
  };
}

const takes = (s: KasinoState, card: string): string[][] =>
  kasino.legalMoves(s, 0).filter((m) => m.type === 'capture' && m.cards[0] === card).map((m) => m.take as string[]);

describe('Casino: kuvat summissa oletuksena', () => {
  it('oletus faceCardsNumeric on true', () => {
    expect(kcfg().faceCardsNumeric).toBe(true);
  });
  it('A (14) ottaa K+A (pöytä 10C 10H JD KS AS)', () => {
    const t = takes(kstate(['AH'], ['TC', 'TH', 'JD', 'KS', 'AS']), 'AH');
    expect(t).toHaveLength(1);
    expect([...t[0]].sort()).toEqual(['AS', 'KS'].sort());
  });
  it('K ottaa J+A+A tai 9+3+A (pöytä J A A 9 3), kaksi vaihtoehtoa', () => {
    const t = takes(kstate(['KH'], ['JD', 'AC', 'AD', '9C', '3C']), 'KH').map((x) => [...x].sort().join(','));
    expect(t).toContain(['AC', 'AD', 'JD'].sort().join(','));
    expect(t.some((x) => x.includes('9C') && x.includes('3C'))).toBe(true);
    expect(t.length).toBeGreaterThanOrEqual(2);
  });
  it('faceCardsNumeric=false säilyy asetuksena: K+A ei ole otto', () => {
    const base = kstate(['AH'], ['TC', 'JD', 'KS', 'AS']);
    const s = { ...base, config: kcfg({ faceCardsNumeric: false }) };
    expect(takes(s, 'AH').flat()).not.toContain('KS');
  });
});

const opts = { mode: 'normal', blocked: false } as const;

describe('mokkiAfterSweep: mökit kumoavat toisensa', () => {
  it('ei vastustajan mökkiä: tekijä saa +1', () => {
    expect(mokkiAfterSweep([0, 0], 0, opts)).toEqual([1, 0]);
  });
  it('vastustajalla mökki: purkautuu, tekijä ei saa uutta', () => {
    expect(mokkiAfterSweep([0, 1], 0, opts)).toEqual([0, 0]);
    expect(mokkiAfterSweep([1, 2], 0, opts)).toEqual([1, 1]);
  });
  it('3 yksikköä: purku vain jos kaikilla muilla on mökki', () => {
    expect(mokkiAfterSweep([0, 1, 0], 0, opts)).toEqual([1, 1, 0]);
    expect(mokkiAfterSweep([0, 1, 1], 0, opts)).toEqual([0, 0, 0]);
  });
  it('none, blocked ja onlyOne ennallaan', () => {
    expect(mokkiAfterSweep([0, 1], 0, { mode: 'none', blocked: false })).toEqual([0, 1]);
    expect(mokkiAfterSweep([0, 1], 0, { mode: 'normal', blocked: true })).toEqual([0, 1]);
    expect(mokkiAfterSweep([1, 0], 0, { mode: 'onlyOne', blocked: false })).toEqual([1, 0]);
  });
  it('mokkiChange erottaa syntymisen ja purkautumisen', () => {
    expect(mokkiChange([0, 0], [1, 0], 0)).toEqual({ made: true, cancelled: [] });
    expect(mokkiChange([0, 1], [0, 0], 0)).toEqual({ made: false, cancelled: [1] });
  });
});

describe('mökki-tapahtuma moottorissa', () => {
  it('Casino: tyhjennys uusi mökki -> made true; vastustajan mökin kumoaminen -> cancelled [1]', () => {
    const made = kasino.apply(kstate(['7H', 'KC'], ['3D', '4D']), 0, { type: 'capture', cards: ['7H'], take: ['3D', '4D'] });
    const ev = made.events.find((e) => e.type === 'mokki');
    expect(ev).toMatchObject({ mokit: [1, 0], made: true, cancelled: [] });
    const cancel = kasino.apply(kstate(['7H', 'KC'], ['3D', '4D'], { mokit: [0, 1] }), 0, { type: 'capture', cards: ['7H'], take: ['3D', '4D'] });
    expect(cancel.state.mokit).toEqual([0, 0]);
    expect(cancel.events.find((e) => e.type === 'mokki')).toMatchObject({ mokit: [0, 0], made: false, cancelled: [1] });
  });
  it('Laisto: sama käytös', () => {
    const cfg = resolveConfig<LaistokasinoConfig>(laistokasino.configSchema, {});
    const base = laistokasino.init(cfg, 2, 1);
    const s: LaistokasinoState = {
      ...base, hands: [['7H', 'KC'], ['3C']], table: ['3D', '4D'], deck: ['5C'], current: 0, phase: 'playing',
      captured: base.captured.map(() => []), mokit: [0, 1],
    };
    const r = laistokasino.apply(s, 0, { type: 'capture', cards: ['7H'], take: ['3D', '4D'] });
    expect(r.state.mokit).toEqual([0, 0]);
    expect(r.events.find((e) => e.type === 'mokki')).toMatchObject({ made: false, cancelled: [1] });
  });
});
