// @vitest-environment jsdom
// DEV-tarkistukset (animaatiojono.md 3.11 kohta 4): orpopiilotus, rajat. Tiukka tila heittää poikkeaman.
import { afterEach, describe, expect, it } from 'vitest';
import { checkOrphanHidden, checkPileBounds, outOfViewport } from '../src/game/devCheck.ts';
import { devCheck } from '../src/game/devCheck.ts';
import { checkFlightBounds, clampRectX, reportMissingEnd } from '../src/game/useFlights.ts';

afterEach(() => {
  devCheck.violations.length = 0;
  devCheck.strict = true;
  document.body.innerHTML = '';
});

const dom = (html: string): HTMLElement => {
  const el = document.createElement('div');
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
};

describe('checkOrphanHidden', () => {
  it('piilotettu pinon kortti ilman lentokopiota on orpo', () => {
    devCheck.strict = false;
    const root = dom('<div data-pile="pile"><span data-pcard="7H" data-uid="7H#0" style="visibility:hidden"></span></div>');
    checkOrphanHidden(root, 't1');
    expect(devCheck.violations).toEqual([{ kind: 'orphan-hidden', payload: { tableId: 't1', cards: ['7H#0'] } }]);
  });
  it('piilotettu kortti, jolla on lentokopio, ei ole orpo', () => {
    const root = dom('<span data-pcard="7H" data-uid="7H#0" style="visibility:hidden"></span><div class="flying-card" data-card="7H"></div>');
    expect(() => checkOrphanHidden(root, 't1')).not.toThrow();
    expect(devCheck.violations).toEqual([]);
  });
  it('piilotettu käsikortti ilman kopiota on orpo; näkyvä ei', () => {
    devCheck.strict = false;
    const root = dom('<div class="hand-card" data-card-id="KD#1" style="visibility:hidden"></div><div class="hand-card" data-card-id="3H#0"></div>');
    checkOrphanHidden(root, 't1');
    expect(devCheck.violations.map((v) => v.payload)).toEqual([{ tableId: 't1', cards: ['KD#1'] }]);
  });
  it('sama poikkeama raportoidaan vain kerran peräkkäin, uudestaan puhtaan tarkistuksen jälkeen', () => {
    devCheck.strict = false;
    const bad = dom('<span data-pcard="2C" data-uid="2C#0" style="visibility:hidden"></span>');
    checkOrphanHidden(bad, 'tx');
    checkOrphanHidden(bad, 'tx');
    expect(devCheck.violations).toHaveLength(1);
    checkOrphanHidden(dom(''), 'tx');
    checkOrphanHidden(bad, 'tx');
    expect(devCheck.violations).toHaveLength(2);
  });
  it('strict-tilassa heittää', () => {
    const root = dom('<span data-pcard="9S" data-uid="9S#0" style="visibility:hidden"></span>');
    expect(() => checkOrphanHidden(root, 'ts')).toThrow(/orphan-hidden/);
  });
});

describe('outOfViewport / checkPileBounds', () => {
  it('keskipiste yli marginaalin ruudun ulkopuolella', () => {
    const vp = { w: 400, h: 300 };
    expect(outOfViewport({ cx: 200, cy: 150 }, vp, 20)).toBe(false);
    expect(outOfViewport({ cx: -10, cy: 150 }, vp, 20)).toBe(false);
    expect(outOfViewport({ cx: -21, cy: 150 }, vp, 20)).toBe(true);
    expect(outOfViewport({ cx: 200, cy: 321 }, vp, 20)).toBe(true);
  });
  it('pinon kortti ruudun ulkopuolella raportoidaan; asettelematon (0x0) ohitetaan', () => {
    devCheck.strict = false;
    const root = dom('<span data-pcard="5D" data-uid="5D#0"></span><span data-pcard="6D" data-uid="6D#0"></span>');
    const [a, b] = [...root.querySelectorAll<HTMLElement>('[data-pcard]')];
    a.getBoundingClientRect = () => ({ left: 900, top: 10, width: 40, height: 60 }) as DOMRect;
    b.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 }) as DOMRect;
    checkPileBounds(root, { w: 400, h: 300 }, 'tb');
    expect(devCheck.violations).toEqual([{ kind: 'out-of-bounds', payload: { tableId: 'tb', where: 'pile', cards: ['5D#0'] } }]);
  });
});

describe('lentojen DEV-tarkistukset', () => {
  const pile = { k: 'pile', id: 'pile' } as never;
  it('puuttuva kohde raportoidaan missing-targetina', () => {
    devCheck.strict = false;
    reportMissingEnd('paskahousu', { card: '7H', from: pile, to: pile }, 'to');
    expect(devCheck.violations.map((v) => [v.kind, (v.payload as { missing: string }).missing])).toEqual([['missing-target', 'to']]);
  });
  it('lennon pää ruudun ulkopuolella raportoidaan, ruudulla oleva ei; pöydältä ulos liukuminen sallitaan', () => {
    devCheck.strict = false;
    const rect = (cx: number, cy: number) => ({ cx, cy, w: 40, h: 60, rot: 0 }) as never;
    const w = window as unknown as { innerWidth: number; innerHeight: number };
    w.innerWidth = 400; w.innerHeight = 300;
    checkFlightBounds({ card: '7H', from: pile, to: pile } as never, rect(100, 100), rect(200, 150), 40);
    expect(devCheck.violations).toEqual([]);
    checkFlightBounds({ card: '7H', from: pile, to: pile } as never, rect(100, 100), rect(900, 150), 40);
    expect(devCheck.violations.map((v) => v.kind)).toEqual(['out-of-bounds']);
    devCheck.violations.length = 0;
    checkFlightBounds({ card: '7H', from: pile, to: { k: 'offTable' } } as never, rect(100, 100), rect(900, 150), 40);
    expect(devCheck.violations).toEqual([]);
  });
});

describe('clampRectX (vierittyvän käden ruudun ulkopuolinen kortti)', () => {
  it('rajaa vaakasuunnassa ruudun reunaan marginaalilla ja jättää muut ennalleen', () => {
    expect(clampRectX({ cx: 497, cy: 775 }, 390, 20)).toEqual({ cx: 410, cy: 775 });
    expect(clampRectX({ cx: -80, cy: 5 }, 390, 20)).toEqual({ cx: -20, cy: 5 });
    const r = { cx: 100, cy: 5 };
    expect(clampRectX(r, 390, 20)).toBe(r);
    expect(clampRectX(r, 0, 20)).toBe(r);
  });
});
