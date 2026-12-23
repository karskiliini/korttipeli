import { describe, expect, it } from 'vitest';
import { PILE_INSPECT_DEFAULTS, pileInspectDefault } from '../src/index.ts';
import { GAMES } from '@korttipeli/engine';

describe('pileInspect-oletus', () => {
  it('jokaiselle pelille on eksplisiittinen oletus', () => {
    for (const g of GAMES) expect(typeof PILE_INSPECT_DEFAULTS[g.id], g.id).toBe('boolean');
  });
  it('tikkipelit päällä, epäselvät ja tuntematon pois', () => {
    expect(pileInspectDefault('ristikontra')).toBe(true);
    expect(pileInspectDefault('marjapussi')).toBe(true);
    expect(pileInspectDefault('tractor')).toBe(true);
    expect(pileInspectDefault('paskahousu')).toBe(false);
    expect(pileInspectDefault('olematon')).toBe(false);
  });
});
