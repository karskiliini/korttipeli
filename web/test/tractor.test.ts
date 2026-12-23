// Tractorin web-logiikka: jokerit, käden ryhmät ja rivitys, tikin paikat, valinnan lähetys, tapahtumarivit ja lennot.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GameEvent } from '@korttipeli/engine';
import { faceLetter, jokerName, rankText, suitKey, symbolLabel } from '../src/game/cards.ts';
import { eventLine, tractorBanner } from '../src/game/eventText.ts';
import { deriveFlights } from '../src/game/flights.ts';
import { trickPileSeat } from '../src/game/layout.ts';
import { groupStarts, handColumns, levelText, submitMove, trickSlots, type TractorView } from '../src/game/tractor.ts';
import { takeOwner } from '../src/game/trickPiles.ts';
import { getLocale, setLocale, type Locale } from '../src/i18n/index.ts';

function withLocale(locale: Locale, fn: () => void): void {
  const before = getLocale();
  setLocale(locale, false);
  try {
    fn();
  } finally {
    setLocale(before, false);
  }
}

const name = (i: number): string => ['Aino', 'Botti 1', 'Botti 2', 'Botti 3'][i];
const v = (over: Partial<TractorView> = {}): TractorView => ({
  stage: 'play', handNo: 1, level: 2, trump: 'S', levels: [2, 2], declarerTeam: 0, starter: 0, attackerPoints: 0, declaration: null, trickPlays: [], lastHand: null, ...over,
});

describe('jokerikortit', () => {
  it('nimet ja tunnisteet eivät kaadu maattomaan korttiin', () => {
    withLocale('fi', () => expect([jokerName('XR'), jokerName('XB')]).toEqual(['punainen jokeri', 'musta jokeri']));
    withLocale('en', () => expect([jokerName('XR'), jokerName('XB')]).toEqual(['red joker', 'black joker']));
    for (const c of ['XR', 'XB']) {
      expect(suitKey(c)).toBe('X');
      expect(() => [rankText(c, true), faceLetter(c), symbolLabel(c)]).not.toThrow();
    }
    expect(symbolLabel('XR')).not.toBe(symbolLabel('XB'));
  });

  it('kuva on jokaisessa korttivariantissa', () => {
    for (const d of ['standard', 'finnish', 'standard-4color', 'finnish-4color']) {
      for (const c of ['XR', 'XB']) expect(existsSync(resolve(import.meta.dirname, `../../assets/cards/${d}/${c}.svg`)), `${d}/${c}`).toBe(true);
    }
  });
});

describe('käsi ja tikki', () => {
  it('ryhmät: tasoarvo ja jokerit kuuluvat valtteihin', () => {
    expect(groupStarts(['3C', 'AC', '4H', '3S', '2H', '2S', 'XB', 'XR'], 2, 'S')).toEqual([false, false, true, true, false, false, false, false]);
    expect(levelText(14)).toBe('A');
    expect(levelText(11)).toBe('J');
  });

  it('rivitys: 33 korttia mahtuu kahdelle leveälle ja kolmelle kapealle riville', () => {
    expect(handColumns(33)).toEqual({ wide: 17, narrow: 11 });
    expect(handColumns(25)).toEqual({ wide: 13, narrow: 9 });
    expect(handColumns(0)).toEqual({ wide: 1, narrow: 1 });
  });

  it('tikin samat kortit saavat eri tunnisteen lyöntijärjestyksessä', () => {
    const slots = trickSlots([{ player: 1, cards: ['KH', 'KH'] }, { player: 2, cards: ['3H', 'KH'] }], 4, 0);
    const uids = slots.flatMap((s) => s.cards.map((c) => c.uid));
    expect(new Set(uids).size).toBe(4);
    expect(slots.map((s) => s.slot)).toEqual(['bottom', 'left', 'top', 'right']);
  });

  it('valinta lähetetään listalta tai yrityksenä', () => {
    const known = { move: { type: 'play', cards: ['3H', '4H'] }, label: 'x' };
    expect(submitMove(v(), [known], ['4H', '3H'])).toEqual({ known });
    expect(submitMove(v(), [known], ['3H'])).toEqual({ attempt: { type: 'play', cards: ['3H'] } });
    expect(submitMove(v({ stage: 'bury' }), [], ['3H', '3H'])).toEqual({ attempt: { type: 'bury', cards: ['3H', '3H'] } });
    expect(submitMove(v(), [known], [])).toBeNull();
    expect(submitMove(v({ stage: 'declare' }), [], ['2H'])).toBeNull();
  });

  it('voitetut tikit kuuluvat joukkueen pinoon', () => {
    expect([0, 1].map((t) => trickPileSeat('tractor', `won${t}`, 4, 0))).toEqual([0, 1].map((t) => trickPileSeat('ristikontra', `won${t}`, 4, 0)));
    const ev = { type: 'trickWon', player: 3, team: 1, cards: ['3H'], points: 0 } as GameEvent;
    expect(takeOwner('tractor', ev, ['won0', 'won1'], 4)).toEqual({ pile: 'won1', seat: 3 });
  });
});

describe('tapahtumarivit', () => {
  const events: GameEvent[] = [
    { type: 'declare', player: 1, cards: ['2H', '2H'], trump: 'H' }, { type: 'declare', player: 1, cards: ['XR', 'XR'], trump: 'NT' }, { type: 'pass', player: 2 }, { type: 'redeal' },
    { type: 'kittyReveal', cards: ['9H', 'XB'], trump: 'H' }, { type: 'kittyTaken', player: 1, count: 8 }, { type: 'kittyCards', player: 0, cards: ['XR', '3H'], visibleTo: [0] },
    { type: 'bury', player: 1, count: 8 }, { type: 'throwFailed', player: 1, attempted: ['AH', 'KH'], forced: ['KH'], penalty: 10 }, { type: 'play', player: 1, cards: ['KH'] },
    { type: 'trickWon', player: 1, team: 1, cards: ['KH'], points: 10 },
    { type: 'handResult', attackerPoints: 125, kittyPoints: 10, multiplier: 2, kitty: [], winnerTeam: 1, levelsGained: 1, levels: [2, 3] }, { type: 'newHand', hand: 2, level: 3, starter: 1 },
  ] as GameEvent[];
  for (const locale of ['fi', 'en'] as const) {
    it(`${locale}: jokaisella tapahtumalla on täytetty teksti`, () => withLocale(locale, () => {
      for (const ev of events) {
        const line = eventLine('tractor', ev, name);
        expect(line, ev.type).toBeTruthy();
        expect(line, ev.type).not.toMatch(/[{}]|undefined|ev\.tractor/);
      }
      expect(tractorBanner(events[8], name)).toContain('10');
      expect(tractorBanner(events[2], name)).toBeNull();
    }));
  }
});

describe('lennot', () => {
  it('jokainen parin kortti lentää erikseen ja kerätään voittajalle', () => {
    const cards = ['KH', 'KH', '3H', '4H'];
    const events = [{ type: 'play', player: 1, cards: ['KH', 'KH'] }, { type: 'play', player: 2, cards: ['3H', '4H'] }, { type: 'trickWon', player: 1, team: 1, cards, points: 20 }] as GameEvent[];
    const { flights } = deriveFlights(events, { game: 'tractor', mySeat: 0, numPlayers: 4, prev: null, pileIds: ['trick', 'won0', 'won1', 'kitty'] });
    const plays = flights.filter((f) => !f.flipToBack);
    expect(plays.map((f) => f.card)).toEqual(cards);
    expect(new Set(plays.map((f) => JSON.stringify(f.to))).size).toBe(4);
    expect(flights.filter((f) => f.flipToBack)).toHaveLength(4);
  });

  it('muiden pohjakorttien lento ei paljasta kortteja', () => {
    const { flights } = deriveFlights([{ type: 'kittyTaken', player: 1, count: 8 }, { type: 'bury', player: 1, count: 8 }] as GameEvent[], { game: 'tractor', mySeat: 0, numPlayers: 4, prev: null, pileIds: ['kitty'] });
    expect(flights.length).toBeGreaterThan(0);
    expect(flights.every((f) => !f.card)).toBe(true);
  });
});
