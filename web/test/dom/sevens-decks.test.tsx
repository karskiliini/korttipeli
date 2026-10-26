// @vitest-environment jsdom
// Risti-seiska: yläpakka (8–K) ja alapakka (A–6) ovat itsenäisiä. Toisen pakan sulkeutuminen / saapuva kortti ei saa
// avata tai uudelleenkaataa toista pakkaa (käyttäjän bugi 26.10.).
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render } from '@testing-library/react';
import { SevensBoard } from '../../src/components/SevensBoard.tsx';
import type { SevensView } from '../../src/game/sevens.ts';

const empty = { open: false, seven: null, lowCards: [] as string[], highCards: [] as string[], lowClosed: false, highClosed: false };
function board(rows: Record<string, unknown>, hidden: Record<string, string[]> = {}, aceValue: 1 | 14 | null = 1) {
  const view = { game: 'ristiseiska', rows: { C: empty, D: empty, H: empty, S: empty, ...rows }, aceValue, aceChoicePending: false, pendingFor: null } as unknown as SevensView;
  const map = new Map(Object.entries(hidden).map(([k, v]) => [k, new Set(v)]));
  return <SevensBoard view={view} hidden={map} finnish={false} fourColor={false} />;
}
const side = (el: HTMLElement, s: 'low' | 'high') => el.querySelector(`[data-suit="C"] .sevens-side.${s}`)!;
const HI = ['8C', '9C', 'TC', 'JC', 'QC', 'KC'];
const LO = ['6C', '5C', '4C', '3C', '2C', 'AC'];

describe('Risti-seiska: pakat ovat itsenäisiä', () => {
  it('K-pakka pysyy nurin, kun A on matkalla alapakkaan (ei kaatoa uudestaan)', () => {
    const closedHigh = { C: { open: true, seven: '7C', lowCards: LO.slice(0, 5), highCards: HI, lowClosed: false, highClosed: true } };
    const { container, rerender } = render(board(closedHigh));
    expect(side(container, 'high')).toHaveAttribute('data-closed');
    // A lyödään: lentävä A on piilossa saapuessaan, alapakka sulkeutuu vasta perillä
    rerender(board({ C: { ...closedHigh.C, lowCards: LO, lowClosed: true } }, { 'row-C': ['AC'] }));
    expect(side(container, 'high')).toHaveAttribute('data-closed');
    expect(side(container, 'low')).not.toHaveAttribute('data-closed');
    rerender(board({ C: { ...closedHigh.C, lowCards: LO, lowClosed: true } }));
    expect(side(container, 'high')).toHaveAttribute('data-closed');
    expect(side(container, 'low')).toHaveAttribute('data-closed');
  });

  it('A-pakka pysyy nurin, kun K on matkalla yläpakkaan', () => {
    const closedLow = { C: { open: true, seven: '7C', lowCards: LO, highCards: HI.slice(0, 5), lowClosed: true, highClosed: false } };
    const { container, rerender } = render(board(closedLow));
    expect(side(container, 'low')).toHaveAttribute('data-closed');
    rerender(board({ C: { ...closedLow.C, highCards: HI, highClosed: true } }, { 'row-C': ['KC'] }));
    expect(side(container, 'low')).toHaveAttribute('data-closed');
    expect(side(container, 'high')).not.toHaveAttribute('data-closed');
  });

  it('A=14: yläpakka (8–A) pysyy nurin, kun 2 on matkalla alapakkaan', () => {
    const rows = { C: { open: true, seven: '7C', lowCards: ['6C', '5C', '4C', '3C', '2C'], highCards: [...HI, 'AC'], lowClosed: true, highClosed: true } };
    const { container, rerender } = render(board({ C: { ...rows.C, lowCards: ['6C', '5C', '4C', '3C'], lowClosed: false } }, {}, 14));
    rerender(board(rows, { 'row-C': ['2C'] }, 14));
    expect(side(container, 'high')).toHaveAttribute('data-closed');
    expect(side(container, 'low')).not.toHaveAttribute('data-closed');
  });
});
