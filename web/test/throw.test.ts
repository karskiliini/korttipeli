import { describe, expect, it } from 'vitest';
import { THROW_AREA_EXTRA_H, THROW_AREA_W, THROW_JITTER, THROW_RING_X, THROW_RING_Y, THROW_ROT_MAX, THROW_ROT_MIN, THROW_SIDE_X, THROW_SIDE_Y, THROW_VISIBLE, isThrowPile, pileThrows, playersOfCards, seatDirection, throwFor } from '../src/game/throw.ts';

const CARDS = ['2C', '5D', 'KH', 'AS', 'TD', 'JC', '9S', '3H'];

describe('heitetyt kortit (SPEC §10)', () => {
  it('on deterministinen: sama kortti ja siirto antavat saman heiton, eri siirto tai kortti eri heiton', () => {
    const dir = { x: 0.8, y: 0.5 };
    expect(throwFor('7H', 3, dir)).toEqual(throwFor('7H', 3, dir));
    expect(throwFor('7H', 3, dir)).not.toEqual(throwFor('7H', 4, dir));
    expect(throwFor('7H', 3, dir)).not.toEqual(throwFor('8H', 3, dir));
    const a = pileThrows(['7H', '9S'], 2, () => 1, () => dir);
    const b = pileThrows(['7H', '9S'], 2, () => 1, () => dir);
    expect(a).toEqual(b);
  });

  it('kierto on aina selvä (ei suoraan) mutta rajattu; siirtymä pysyy pinon alueella', () => {
    for (const c of CARDS) {
      for (let n = 0; n < 40; n++) {
        const t = throwFor(c, n, { x: 1, y: 1 });
        expect(Math.abs(t.rot)).toBeGreaterThanOrEqual(THROW_ROT_MIN);
        expect(Math.abs(t.rot)).toBeLessThanOrEqual(THROW_ROT_MAX);
        expect(Math.abs(t.dx)).toBeLessThanOrEqual(THROW_RING_X + THROW_SIDE_X + THROW_JITTER + 1e-9);
        expect(Math.abs(t.dy)).toBeLessThanOrEqual(THROW_RING_Y + THROW_SIDE_Y + THROW_JITTER + 1e-9);
        // Korttialue (kortin keskipiste +- puolikas kortti) mahtuu pinon laatikkoon.
        expect(Math.abs(t.dx) + 0.5).toBeLessThanOrEqual(THROW_AREA_W / 2 + 1e-9);
        expect(Math.abs(t.dy)).toBeLessThanOrEqual(THROW_AREA_EXTRA_H / 2 + 1e-9);
      }
    }
  });

  it('jokaisen näkyvän kortin erottaa: peräkkäisten korttien keskipisteet ovat selvästi erillään (kaikilla lyöjillä ja alkuindekseillä)', () => {
    const dirs = [null, ...Array.from({ length: 8 }, (_, seat) => seatDirection(seat, 8, 0))];
    let min = Infinity;
    for (let first = 0; first < 60; first++) {
      for (const d of dirs) {
        const e = dirs[(first * 3) % dirs.length];
        const placed = Array.from({ length: THROW_VISIBLE }, (_, i) => throwFor(CARDS[(first + i) % CARDS.length], first + i, i % 2 === 0 ? d : e));
        for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) min = Math.min(min, Math.hypot(placed[i].dx - placed[j].dx, placed[i].dy - placed[j].dy));
      }
    }
    // Kortin leveys = 1: keskipisteiden väli vähintään 0,15 korttia, jolloin jokaisen kortin kulma ja arvo erottuu.
    expect(min).toBeGreaterThan(0.15);
    // Hajonta on selvästi suurempi kuin ennen (silloin korkeintaan 0,22): pinon leveys kasvaa vähintään kaksinkertaiseksi kortin leveyteen.
    expect(THROW_AREA_W).toBeGreaterThan(2);
  });

  it('kortit ovat osittain päällekkäin: ei yli korttia erillään toisistaan, ja myöhempi on päällä (z kasvaa)', () => {
    const placed = pileThrows(['3C', '4D', '5H', '6S', '7C'], 12, () => 1, () => seatDirection(1, 3, 0));
    for (let i = 1; i < placed.length; i++) {
      expect(placed[i].z).toBeGreaterThan(placed[i - 1].z);
      expect(Math.abs(placed[i].dx - placed[i - 1].dx)).toBeLessThan(1);
      expect(Math.abs(placed[i].dy - placed[i - 1].dy)).toBeLessThan(1.4);
    }
  });

  it('kortti jää lyöjän istumapaikan puolelle: lyöjän suuntaan siirtymä on suurempi kuin vastakkaiseen', () => {
    for (const count of [3, 4, 5, 6]) {
      for (let mySeat = 0; mySeat < count; mySeat++) {
        for (let seat = 0; seat < count; seat++) {
          const dir = seatDirection(seat, count, mySeat);
          const opp = { x: -dir.x, y: -dir.y };
          for (const card of ['2C', '6D', 'QH', 'AS']) {
            for (let n = 0; n < 12; n++) {
              const toward = throwFor(card, n, dir);
              const away = throwFor(card, n, opp);
              // Sama kortti ja siirto: pelkkä lyöjän suunta muuttaa heittoa, ja suuntaan päin heitto on kauempana lyöjästä päin.
              expect(toward.dx * dir.x + toward.dy * dir.y).toBeGreaterThan(away.dx * dir.x + away.dy * dir.y);
              expect(toward.dx - away.dx).toBeCloseTo(2 * dir.x * THROW_SIDE_X, 9);
              expect(toward.dy - away.dy).toBeCloseTo(2 * dir.y * THROW_SIDE_Y, 9);
            }
          }
        }
      }
    }
  });

  it('oma paikka on alhaalla, vastapäinen ylhäällä', () => {
    expect(seatDirection(0, 4, 0).y).toBeGreaterThan(0.5);
    expect(seatDirection(2, 4, 0).y).toBeLessThan(-0.5);
  });

  it('siirron numero (pinon absoluuttinen indeksi) ei muutu, kun vanhimmat kortit karsiutuvat näkyvistä', () => {
    const all = ['3C', '4D', '5H', '6S', '7C', '8D', '9H', 'TS', 'JC'];
    const dir = () => seatDirection(1, 3, 0);
    const full = pileThrows(all, 0, () => 1, dir);
    const tail = pileThrows(all.slice(-4), 5, () => 1, dir);
    expect(tail).toEqual(full.slice(-4));
  });

  it('tuntematon lyöjä: ei siirtymää lyöjän puolelle, vain rengasasettelu ja satunnaisosa', () => {
    const placed = pileThrows(['3C'], 0, () => null, () => ({ x: 1, y: 1 }));
    expect(Math.abs(placed[0].dx - THROW_RING_X)).toBeLessThanOrEqual(THROW_JITTER);
  });

  it('lyöjä tapahtumista: play, seven ja pakasta/piilosta paljastus; viimeisin voittaa', () => {
    const m = playersOfCards([
      { type: 'play', player: 1, cards: ['3C', '4C'] },
      { type: 'play', player: 2, card: '5D' },
      { type: 'seven', player: 0, cards: ['7H'] },
      { type: 'reveal', player: 2, card: '9S', fromDeck: true },
      { type: 'reveal', player: 1, card: '8S' },
      { type: 'play', player: 0, card: '3C' },
      { type: 'trickWon', player: 0, cards: ['KH'] },
    ]);
    expect(m.get('3C')).toBe(0);
    expect(m.get('4C')).toBe(1);
    expect(m.get('5D')).toBe(2);
    expect(m.get('7H')).toBe(0);
    expect(m.get('9S')).toBe(2);
    expect(m.has('8S')).toBe(false);
    expect(m.has('KH')).toBe(false);
  });

  it('koskee pelipakkaa/tikkiä, ei Casinon/Laistocasinon pöytäkortteja', () => {
    expect(isThrowPile('paskahousu', 'pile')).toBe(true);
    expect(isThrowPile('ristikontra', 'trick')).toBe(true);
    expect(isThrowPile('marjapussi', 'trick')).toBe(true);
    expect(isThrowPile('ramina', 'trick')).toBe(true);
    expect(isThrowPile('seiskanvaihto', 'discard')).toBe(true);
    expect(isThrowPile('kasino', 'table')).toBe(false);
    expect(isThrowPile('laistokasino', 'table')).toBe(false);
    expect(isThrowPile('ristiseiska', 'row-H')).toBe(false);
  });
});
