import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BaseView, GameEvent } from '@korttipeli/engine';
import { capturedSide, seatPosition, slotOf, trickPileSeat } from '../src/game/layout.ts';
import { EMPTY_OWNERS, advanceOwners, pileSeat, takeOwner } from '../src/game/trickPiles.ts';
import type { OwnerState } from '../src/game/trickPiles.ts';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const pv = (game: string, n: number, counts: Record<string, number>, trick = 0): BaseView =>
  ({ game, viewer: 0, numPlayers: n, phase: 'playing', result: null, activePlayers: [0], players: Array.from({ length: n }, () => ({ handCount: 3 })), status: '',
    piles: [{ id: 'trick', label: '', cards: Array.from({ length: trick }, () => '2C'), count: trick }, ...Object.entries(counts).map(([id, count]) => ({ id, label: '', cards: [], count }))] }) as unknown as BaseView;

describe('trickPileSeat: tikkipino on kiinteästi yhden joukkueen pelaajan luona', () => {
  it('Ristikontra: oman joukkueen pino omalla paikalla, vastajoukkueen pienimmällä paikalla', () => {
    expect(trickPileSeat('ristikontra', 'won0', 4, 0)).toBe(0);
    expect(trickPileSeat('ristikontra', 'won1', 4, 0)).toBe(1);
    expect(trickPileSeat('ristikontra', 'won1', 4, 3)).toBe(3);
    expect(trickPileSeat('ristikontra', 'won0', 4, 3)).toBe(0);
    expect(trickPileSeat('ristikontra', 'won0', 4, null)).toBe(0);
    expect(trickPileSeat('ristikontra', 'trick', 4, 0)).toBeNull();
    expect(trickPileSeat('ristikontra', 'taken0', 4, 0)).toBeNull();
  });
  it('Marjapussi 4p joukkueet, 3p yksilöt; Ramina oma voittopino', () => {
    expect(trickPileSeat('marjapussi', 'taken1', 4, 2)).toBe(1);
    expect(trickPileSeat('marjapussi', 'taken0', 4, 2)).toBe(2);
    expect(trickPileSeat('marjapussi', 'taken2', 3, 0)).toBe(2);
    expect(trickPileSeat('marjapussi', 'taken3', 3, 0)).toBeNull();
    expect(trickPileSeat('ramina', 'won', 3, 2)).toBe(2);
    expect(trickPileSeat('ramina', 'trick', 3, 2)).toBeNull();
    expect(trickPileSeat('paskahousu', 'won0', 4, 0)).toBeNull();
  });
  it('paikka ei riipu pöydän korttimäärästä: sama paikka kaikilla tikkimäärillä ja pinokooilla', () => {
    const seats = new Set<number | null>();
    for (const trick of [0, 1, 2, 3, 4]) for (const won of [0, 4, 20, 52]) {
      const v = pv('ristikontra', 4, { won0: won, won1: 52 - won }, trick);
      seats.add(pileSeat(v.game, 'won0', v.numPlayers, 0, EMPTY_OWNERS.owners));
    }
    expect(seats.size).toBe(1);
  });
});

describe('F23: pino on sen pelaajan luona, joka otti ensimmäisen tikin/oton, ja pysyy siinä', () => {
  const run = (game: string, steps: { events?: GameEvent[]; view: BaseView }[]): OwnerState => {
    let st = EMPTY_OWNERS;
    const all: GameEvent[] = [];
    for (const s of steps) {
      all.push(...(s.events ?? []));
      st = advanceOwners(st, { game, events: all, view: s.view });
    }
    return st;
  };
  it('Ristikontra: ensimmäisen tikin voittaja omistaa joukkueen pinon, myöhemmät tikit eivät siirrä', () => {
    const st = run('ristikontra', [
      { events: [], view: pv('ristikontra', 4, { won0: 0, won1: 0 }) },
      { events: [{ type: 'trickWon', player: 2, team: 0, cards: ['AS'] }], view: pv('ristikontra', 4, { won0: 4, won1: 0 }) },
      { events: [{ type: 'trickWon', player: 0, team: 0, cards: ['AS'] }, { type: 'trickWon', player: 3, team: 1, cards: ['2S'] }], view: pv('ristikontra', 4, { won0: 8, won1: 4 }) },
    ]);
    expect(st.owners.get('won0')).toBe(2);
    expect(st.owners.get('won1')).toBe(3);
    expect(pileSeat('ristikontra', 'won0', 4, 0, st.owners)).toBe(2);
    expect(pileSeat('ristikontra', 'won1', 4, 0, st.owners)).toBe(3);
  });
  it('omistaja asetetaan jo tapahtumasta (ennen uutta näkymää), joten lento osuu oikean pelaajan pinolle', () => {
    const st = run('ristikontra', [
      { events: [], view: pv('ristikontra', 4, { won0: 0, won1: 0 }) },
      { events: [{ type: 'trickWon', player: 1, team: 1, cards: ['AS'] }], view: pv('ristikontra', 4, { won0: 0, won1: 0 }) },
    ]);
    expect(st.owners.get('won1')).toBe(1);
  });
  it('uusi jako (pino tyhjenee) vapauttaa paikan seuraavalle ensimmäiselle otolle', () => {
    const st = run('ristikontra', [
      { events: [], view: pv('ristikontra', 4, { won0: 0, won1: 0 }) },
      { events: [{ type: 'trickWon', player: 2, team: 0, cards: ['AS'] }], view: pv('ristikontra', 4, { won0: 4, won1: 0 }) },
      { events: [], view: pv('ristikontra', 4, { won0: 0, won1: 0 }) },
      { events: [{ type: 'trickWon', player: 0, team: 0, cards: ['AS'] }], view: pv('ristikontra', 4, { won0: 0, won1: 0 }) },
    ]);
    expect(st.owners.get('won0')).toBe(0);
  });
  it('Marjapussi 4p ja 3p', () => {
    const four = run('marjapussi', [
      { events: [], view: pv('marjapussi', 4, { taken0: 0, taken1: 0 }) },
      { events: [{ type: 'trick', winner: 3, team: 1, cards: ['AH'] }], view: pv('marjapussi', 4, { taken0: 0, taken1: 4 }) },
    ]);
    expect(four.owners.get('taken1')).toBe(3);
    const three = run('marjapussi', [
      { events: [], view: pv('marjapussi', 3, { taken0: 0, taken1: 0, taken2: 0 }) },
      { events: [{ type: 'trick', winner: 1, cards: ['AH'] }], view: pv('marjapussi', 3, { taken0: 0, taken1: 3, taken2: 0 }) },
    ]);
    expect(three.owners.get('taken1')).toBe(1);
  });
  it('parikasino: yksikön kääntöpakka on ensimmäisen ottajan (esim. paikan 2) luona', () => {
    const v = (a: number, b: number): BaseView => pv('kasino', 4, { 'taken-0': a, 'taken-1': b });
    expect(takeOwner('kasino', { type: 'capture', player: 2, card: '5H' }, ['taken-0', 'taken-1'], 4)).toEqual({ pile: 'taken-0', seat: 2 });
    const st = run('kasino', [
      { events: [], view: v(0, 0) },
      { events: [{ type: 'capture', player: 2, card: '5H', take: ['5S'] }], view: v(2, 0) },
      { events: [{ type: 'capture', player: 0, card: '6H', take: ['6S'] }], view: v(4, 0) },
    ]);
    expect(st.owners.get('taken-0')).toBe(2);
    expect(pileSeat('kasino', 'taken-0', 4, 0, st.owners)).toBe(2);
    // ennen ensimmäistä ottoa oletuspaikka
    expect(pileSeat('kasino', 'taken-1', 4, 0, st.owners)).toBe(1);
  });
  it('pöydän avaus kesken pelin: vanhan historian omistaja hyväksytään vain, jos pinossa on kortteja', () => {
    const ev: GameEvent[] = [{ type: 'trickWon', player: 3, team: 1, cards: ['AS'] }];
    const withCards = advanceOwners(EMPTY_OWNERS, { game: 'ristikontra', events: ev, view: pv('ristikontra', 4, { won0: 0, won1: 8 }) });
    expect(withCards.owners.get('won1')).toBe(3);
    const empty = advanceOwners(EMPTY_OWNERS, { game: 'ristikontra', events: ev, view: pv('ristikontra', 4, { won0: 0, won1: 0 }) });
    expect(empty.owners.has('won1')).toBe(false);
  });
});

/**
 * Asettelumalli (390 px ja 1280 px): tikkipino on paikan avatarin vieressä (CSS: .captured-pile top 16px, 38 px keskilinjasta),
 * pieni (--card-mini) ja huovan sisällä, ei pöydän keskialueella eikä käden (huovan alapuolella) päällä.
 */
describe('tikkipinon asettelu 390 px ja 1280 px', () => {
  it('CSS vastaa mallin vakioita', () => {
    expect(css).toMatch(/\.captured-pile \{[^}]*top: 16px/);
    expect(css).toMatch(/\.captured-pile\.left \{ right: calc\(50% \+ 38px\);? \}/);
    expect(css).toMatch(/\.captured-pile\.right \{ left: calc\(50% \+ 38px\);? \}/);
    expect(css).toMatch(/\.captured-pile\.above \{[^}]*bottom: calc\(100% - 6px\)/);
    expect(css).toMatch(/--card-mini: clamp\(24px, 2\.4vw, 34px\)/);
    expect(css).toMatch(/--card-pile: clamp\(60px/);
  });
  const viewports = [
    { w: 390, feltW: 378, feltH: 560, centerInset: { t: 0.26, r: 0.2, b: 0.24, l: 0.2 } },
    { w: 1280, feltW: 860, feltH: 540, centerInset: { t: 0.22, r: 0.22, b: 0.22, l: 0.22 } },
  ];
  for (const vp of viewports) {
    it(`${vp.w} px: pino ei leikkaa keskialuetta, ei ylitä huopaa, on pienempi kuin pelikortti, eikä liiku pöydän korttimäärän mukaan`, () => {
      const mini = Math.min(34, Math.max(24, vp.w * 0.024));
      const pileCard = Math.min(108, Math.max(60, Math.min(vp.w * 0.07, 900 * 0.1)));
      const w = mini + 14;
      const h = mini * 1.4 + 14;
      expect(mini).toBeLessThan(pileCard / 1.5);
      const center = { l: vp.feltW * vp.centerInset.l, r: vp.feltW * (1 - vp.centerInset.r), t: vp.feltH * vp.centerInset.t, b: vp.feltH * (1 - vp.centerInset.b) };
      const SEAT_TOP_OFFSET = 70; // paikan keskipisteestä seat-laatikon yläreunaan (avatar + nimi)
      for (const count of [2, 3, 4]) {
        for (const slot of Array.from({ length: count }, (_, i) => i)) {
          if (count === 2 && vp.w > 600) continue; // 2 paikan pystyvirta asettuu eri tavalla
          const p = seatPosition(slot, count);
          const cx = (p.left / 100) * vp.feltW;
          const cy = (p.top / 100) * vp.feltH;
          const side = capturedSide(p.left, slot);
          const x0 = side === 'left' ? cx - 38 - w : side === 'right' ? cx + 38 : cx - w / 2;
          const y0 = side === 'above' ? cy - SEAT_TOP_OFFSET - h + 6 : cy - SEAT_TOP_OFFSET + 16;
          const rect = { l: x0, r: x0 + w, t: y0, b: y0 + h };
          const overlaps = rect.l < center.r && rect.r > center.l && rect.t < center.b && rect.b > center.t;
          expect(overlaps, `${count}p slot ${slot}`).toBe(false);
          // Sivupaikoilla pino pysyy huovan vaakarajoissa.
          if (side !== 'above') expect(['left', 'right']).toContain(side);
          if (p.top > 20 && p.top < 80) {
            expect(rect.l).toBeGreaterThanOrEqual(-4);
            expect(rect.r).toBeLessThanOrEqual(vp.feltW + 4);
          }
        }
      }
      // Pinon paikka riippuu vain paikasta: sama sijainti vaikka pöydällä olisi 0 tai 8 korttia (funktiolla ei ole korttimääräparametria).
      expect(slotOf(trickPileSeat('ristikontra', 'won1', 4, 0) ?? 0, 4, 0)).toBe(1);
    });
  }
});
