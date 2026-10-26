import { describe, expect, it } from 'vitest';
import { msg, namedResultMsg } from '@korttipeli/engine';
import { translateMsg } from '../src/i18n/index.ts';

const names = ['Minä', 'Pekka', 'Liisa', 'Botti 1'];
const name = (i: number) => names[i];
const show = (locale: 'fi' | 'en', key: string, params?: Record<string, string | number>) => {
  const m = msg(key, params);
  return translateMsg(locale, namedResultMsg(m, name) ?? m);
};

describe('namedResultMsg: tulosotsikko pelaajien nimillä', () => {
  const cases: [string, string, Record<string, string | number> | undefined, string, string][] = [
    ['paskahousu', 'eng.paskahousu.result.loser', { seat: 2 }, 'Pekka on paskahousu', 'Pekka is the paskahousu (loser)'],
    ['ramina', 'eng.ramina.result.win', { seat: 1, score: 100 }, 'Minä sai 100 pistettä ja voitti pelin', 'Minä reached 100 points and won the game'],
    ['ramina potti', 'eng.ramina.result.winPot', { seat: 3, score: 100, pot: 8 }, 'Liisa sai 100 pistettä ja voitti pelin (potti 8)', 'Liisa reached 100 points and won the game (pot 8)'],
    ['ristiseiska', 'eng.ristiseiska.result.win', { seat: 4 }, 'Botti 1 pääsi korteistaan eroon ensimmäisenä', 'Botti 1 got rid of their cards first'],
    ['ristiseiska pisteet+ässä', 'eng.ristiseiska.result.winScored.ace', { seat: 2, totals: '1, 2', aceKey: 'eng.ristiseiska.ace.low' }, 'Pekka pääsi korteistaan eroon ensimmäisenä. Pisteet: 1, 2. Ässä: A = 1', 'Pekka got rid of their cards first. Scores: 1, 2. Ace: A = 1'],
    ['seiskanvaihto', 'eng.seiskanvaihto.result.win', { seat: 2 }, 'Pekka voitti', 'Pekka won'],
    ['seiskanvaihto pysähtyi yksi', 'eng.seiskanvaihto.result.stalled', { winnerSeats: '2', fewest: 3 }, 'Peli pysähtyi: vähiten kortteja (3) oli pelaajalla Pekka', 'The game stalled: Pekka had the fewest cards (3)'],
    ['seiskanvaihto pysähtyi monta', 'eng.seiskanvaihto.result.stalled', { winnerSeats: '1,3', fewest: 3 }, 'Peli pysähtyi: vähiten kortteja (3) oli pelaajalla Minä, Liisa', 'The game stalled: Minä, Liisa had the fewest cards (3)'],
    ['marjapussi paikka 1', 'eng.marjapussi.result.seat.1', { a: 2, points: 90 }, 'Pekka voitti pisteillä 90', 'Pekka won with 90 points'],
    ['marjapussi paikka 3', 'eng.marjapussi.result.seat.3', { a: 1, b: 2, c: 3, points: 90 }, 'Minä, Pekka ja Liisa voittivat pisteillä 90', 'Minä, Pekka and Liisa won with 90 points'],
    ['marjapussi pari', 'eng.marjapussi.result.pair.1', { a: '1+3', points: 120 }, 'Minä + Liisa voitti pisteillä 120', 'Minä + Liisa won with 120 points'],
    ['marjapussi parit', 'eng.marjapussi.result.pair.2', { a: '1+3', b: '2+4', points: 120 }, 'Minä + Liisa ja Pekka + Botti 1 voittivat pisteillä 120', 'Minä + Liisa and Pekka + Botti 1 won with 120 points'],
    ['ristikontra', 'eng.ristikontra.result.lost', { w: 1, w1: 1, w2: 3, l: 2, l1: 2, l2: 4, wp: 10, lp: 5, kusi: 0 }, 'Minä ja Liisa voittivat 10–5. Pekka ja Botti 1 hävisivät.', 'Minä and Liisa won 10–5. Pekka and Botti 1 lost.'],
    ['ristikontra kusilappi', 'eng.ristikontra.result.kusilappi', { w: 2, w1: 2, w2: 4, l: 1, l1: 1, l2: 3, wp: 10, lp: 0, kusi: 2 }, 'Pekka ja Botti 1 voittivat 10–0. Minä ja Liisa: kusilappi (2 kusta).', 'Pekka and Botti 1 won 10–0. Minä and Liisa: kusilappi (2 kus).'],
    ['ristiseiska antaminen', 'eng.ristiseiska.status.pending', { from: 1, to: 4 }, 'Minä antaa kortin pelaajalle Botti 1', 'Minä gives a card to Botti 1'],
    ['ristiseiska antaminen+ässä', 'eng.ristiseiska.status.pending.ace', { from: 2, to: 3, aceKey: 'eng.ristiseiska.ace.low' }, 'Pekka antaa kortin pelaajalle Liisa. Ässä: A = 1', 'Pekka gives a card to Liisa. Ace: A = 1'],
    ['ristiseiska aloitus', 'eng.ristiseiska.status.start', { seat: 3 }, 'Liisa aloittaa risti-seiskalla', 'Liisa starts with the seven of clubs'],
    ['ristiseiska vuoro', 'eng.ristiseiska.status.turn', { seat: 2 }, 'Vuorossa Pekka', 'Pekka to play'],
  ];
  for (const [label, key, params, fi, en] of cases) {
    it(label, () => {
      expect(show('fi', key, params)).toBe(fi);
      expect(show('en', key, params)).toBe(en);
    });
  }

  it('ei nimettyä muotoa (kasino, tasapeli, tuntematon avain, puuttuva viesti): undefined eli varateksti', () => {
    expect(namedResultMsg(msg('eng.kasino.result.winSeat', { seats: '1', points: 5 }), name)).toBeUndefined();
    expect(namedResultMsg(msg('eng.ristikontra.result.draw', { p0: 1, p1: 1 }), name)).toBeUndefined();
    expect(namedResultMsg(msg('eng.ramina.result.capped', { deals: 9, best: 80 }), name)).toBeUndefined();
    expect(namedResultMsg(msg('eng.tuntematon'), name)).toBeUndefined();
    expect(namedResultMsg(undefined, name)).toBeUndefined();
    expect(namedResultMsg(msg('eng.ramina.result.win', { score: 100 }), name)).toBeUndefined();
  });
});
