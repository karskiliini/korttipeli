// @vitest-environment jsdom
// Poistopino ei ole pöydällä: kaatolento päättyy huovan oikean reunan ulkopuolelle. Heitetyn kortin mitattu paikka säilyttää kierron.
import { describe, expect, it } from 'vitest';
import { lookup, snapshotRects } from '../../src/game/flightDom.ts';
import { slideVector } from '../../src/game/tableLayout.ts';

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

describe('kaatopakan ankkuri (tableLayout)', () => {
  const setup = (feltW: number, pileLeft: number, pileTop: number) => {
    document.body.innerHTML = '<div class="felt"></div><div data-pile="pile"><div class="pile-cards"><span data-pcard="4H"></span></div></div>';
    rectAt(document.querySelector('.felt')!, { left: 0, top: 0, width: feltW, height: 400 });
    rectAt(document.querySelector('.pile-cards')!, { left: pileLeft, top: pileTop, width: 60, height: 84 });
    rectAt(document.querySelector('[data-pcard]')!, { left: pileLeft, top: pileTop, width: 60, height: 84 });
    return snapshotRects(document.body);
  };

  it.each([1280, 390])('ankkuri on huovan oikean reunan ulkopuolella ja sama kaikille nipuille (%ipx)', (w) => {
    const a = setup(w, w / 2 - 30, 150);
    const b = setup(w, w / 2 - 30, 230);
    expect(a.get('offTable')!.cx).toBeGreaterThan(w);
    expect(a.get('offTable')).toEqual(b.get('offTable'));
    expect(a.get('pile:removed')).toEqual(a.get('offTable'));
  });

  it('liukuvektori osoittaa pinon keskipisteestä ankkuriin', () => {
    const m = setup(1280, 610, 150);
    const c = m.get('pile:pile')!;
    const t = m.get('offTable')!;
    expect(slideVector(c, t)).toEqual({ dx: t.cx - c.cx, dy: t.cy - c.cy });
    expect(slideVector(c, null)).toEqual({ dx: 0, dy: 0 });
  });
});
