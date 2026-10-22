// @vitest-environment jsdom
// Poistopino ei ole pöydällä: kaatolento päättyy huovan oikean reunan ulkopuolelle. Heitetyn kortin mitattu paikka säilyttää kierron.
import { describe, expect, it } from 'vitest';
import { lookup, snapshotRects } from '../../src/game/flightDom.ts';

const rectAt = (el: Element, r: { left: number; top: number; width: number; height: number }): void => {
  (el as HTMLElement).getBoundingClientRect = () => ({ ...r, right: r.left + r.width, bottom: r.top + r.height, x: r.left, y: r.top, toJSON: () => ({}) });
};

describe('snapshotRects: poistopino huovan ulkopuolella', () => {
  it('pile:removed on huovan oikean reunan oikealla puolella vaikka DOMissa ei ole poistopinoa', () => {
    document.body.innerHTML = '<div class="felt"></div>';
    rectAt(document.querySelector('.felt')!, { left: 100, top: 100, width: 800, height: 400 });
    const m = snapshotRects(document.body);
    const r = lookup({ k: 'pile', id: 'removed' }, 0, m)!;
    expect(r.cx).toBeGreaterThan(900);
    expect(r.cy).toBe(300);
  });

  it('heitetyn kortin mitattu suorakulmio säilyttää kierron ja keskipisteen (lento päättyy täsmälleen samaan kohtaan)', () => {
    document.body.innerHTML = '<div class="felt"></div><div data-pile="pile"><div class="pile-cards"><span data-pcard="4H" data-rot="12.00"></span></div></div>';
    rectAt(document.querySelector('.felt')!, { left: 0, top: 0, width: 800, height: 400 });
    rectAt(document.querySelector('[data-pcard]')!, { left: 300, top: 150, width: 60, height: 84 });
    const m = snapshotRects(document.body);
    const r = m.get('card:4H')!;
    expect(r.rot).toBe(12);
    expect(r.cx).toBe(330);
    expect(r.cy).toBe(192);
  });
});
