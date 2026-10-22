import { describe, expect, it } from 'vitest';
import { THROW_JITTER, THROW_ROT_MAX, THROW_SIDE_X, isThrowPile, pileThrows, playersOfCards, seatDirection, throwFor } from '../src/game/throw.ts';

const CARD_W = 1; // yksikkö: kortin leveys
const STEP = 0.36; // pinon korttiväli (--pile-step / --card-pile)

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

  it('kierto ja satunnaisosa pysyvät pieninä', () => {
    for (const c of ['2C', '5D', 'KH', 'AS', 'TD', 'JC']) {
      for (let n = 0; n < 30; n++) {
        const t = throwFor(c, n, null);
        expect(Math.abs(t.rot)).toBeLessThanOrEqual(THROW_ROT_MAX);
        expect(Math.abs(t.dx)).toBeLessThanOrEqual(THROW_JITTER);
        expect(Math.abs(t.dy)).toBeLessThanOrEqual(THROW_JITTER);
      }
    }
  });

  it('kortti jää lyöjän istumapaikan puolelle pinon keskipisteestä (jokaisella paikalla ja pelaajamäärällä)', () => {
    for (const count of [3, 4, 5, 6]) {
      for (let mySeat = 0; mySeat < count; mySeat++) {
        for (let seat = 0; seat < count; seat++) {
          const dir = seatDirection(seat, count, mySeat);
          for (const card of ['2C', '6D', 'QH', 'AS']) {
            for (let n = 0; n < 12; n++) {
              const t = throwFor(card, n, dir);
              // Vaakasuunta: jos paikka on selvästi sivulla, siirtymä on samalle puolelle.
              if (Math.abs(dir.x) > THROW_JITTER / THROW_SIDE_X + 0.05) expect(Math.sign(t.dx)).toBe(Math.sign(dir.x));
              // Kokonaisuutena siirtymä osoittaa kohti paikkaa (pistetulo > 0), kun suunta on selvä.
              if (Math.hypot(dir.x, dir.y) > 0.6) expect(t.dx * dir.x + t.dy * dir.y).toBeGreaterThan(0);
            }
          }
        }
      }
    }
  });

  it('oma paikka on alhaalla, vastapäinen ylhäällä', () => {
    expect(seatDirection(0, 4, 0).y).toBeGreaterThan(0.5);
    expect(seatDirection(2, 4, 0).y).toBeLessThan(-0.5);
    expect(seatDirection(1, 4, 0).x).toBeLessThan(-0.5);
    expect(seatDirection(3, 4, 0).x).toBeGreaterThan(0.5);
  });

  it('kortit ovat aina päällekkäin ja myöhempi on päällä (z kasvaa lyöntijärjestyksessä)', () => {
    const cards = ['3C', '4D', '5H', '6S', '7C', '8D', '9H', 'TS'];
    for (const seats of [[0, 0, 0, 0, 0, 0, 0, 0], [1, 3, 1, 3, 1, 3, 1, 3], [0, 2, 0, 2, 3, 1, 3, 1]]) {
      const placed = pileThrows(cards, 5, (c) => seats[cards.indexOf(c)], (s) => seatDirection(s, 4, 0));
      expect(placed.map((p) => p.z)).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
      for (let i = 1; i < placed.length; i++) {
        const gapX = Math.abs(STEP + placed[i].dx - placed[i - 1].dx);
        const gapY = Math.abs(placed[i].dy - placed[i - 1].dy);
        expect(gapX).toBeLessThan(CARD_W * 0.9);
        expect(gapY).toBeLessThan(1.4 * 0.5);
      }
    }
  });

  it('siirron numero (pinon absoluuttinen indeksi) ei muutu, kun vanhimmat kortit karsiutuvat näkyvistä', () => {
    const all = ['3C', '4D', '5H', '6S', '7C', '8D', '9H', 'TS', 'JC'];
    const dir = () => seatDirection(1, 3, 0);
    const full = pileThrows(all, 0, () => 1, dir);
    const tail = pileThrows(all.slice(-4), 5, () => 1, dir);
    expect(tail).toEqual(full.slice(-4));
  });

  it('tuntematon lyöjä: ei siirtymää sivulle, vain pieni satunnaisosa ja kierto', () => {
    const placed = pileThrows(['3C'], 0, () => null, () => ({ x: 1, y: 1 }));
    expect(Math.abs(placed[0].dx)).toBeLessThanOrEqual(THROW_JITTER);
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
