import { describe, expect, it } from 'vitest';
import { OPP_FAN_MAX, opponentFan, showAutoAcceptHint, displayOrder, fanAngles, makeSeatDisplays, playerName, remainingMs, seatPosition, timerProgress, timerText, turnStatusText } from '../src/game/layout.ts';
import { eventLine, eventLines } from '../src/game/eventText.ts';

describe('pöytäasettelu', () => {
  it('oma paikka alhaalla, myötäpäivään', () => {
    expect(displayOrder(4, 2)).toEqual([2, 3, 0, 1]);
    expect(displayOrder(3, null)).toEqual([0, 1, 2]);
    expect(displayOrder(0, 0)).toEqual([]);
    const bottom = seatPosition(0, 4);
    expect(bottom.left).toBeCloseTo(50);
    expect(bottom.top).toBeGreaterThan(80);
    expect(seatPosition(2, 4).top).toBeLessThan(20);
    expect(seatPosition(1, 4).left).toBeLessThan(50);
  });
  it('viuhka on symmetrinen', () => {
    expect(fanAngles(1)).toEqual([0]);
    const a = fanAngles(5);
    expect(a[0]).toBeCloseTo(-a[4]);
    expect(a[2]).toBeCloseTo(0);
  });
  it('vuoroajastin', () => {
    expect(remainingMs(null, 0)).toBeNull();
    expect(remainingMs('2026-01-01T00:00:10Z', Date.parse('2026-01-01T00:00:04Z'))).toBe(6000);
    expect(timerProgress(15000, 30000)).toBe(0.5);
    expect(timerText(6000)).toBe('6 s');
    expect(timerText(125000)).toBe('2:05');
  });
  it('paikkojen näyttötiedot', () => {
    const seats = makeSeatDisplays({
      table: { seats: [
        { index: 0, user: { id: 'u', displayName: 'Ann', avatarId: 'curie' }, isBot: false, connected: true },
        { index: 1, user: null, isBot: true, connected: true },
        { index: 2, user: null, isBot: false, connected: false },
      ] } as never,
      base: { numPlayers: 3, players: [{ handCount: 5, score: 3, info: { mökit: 2, flag: true, off: false } }] } as never,
      activeSeats: [1], mySeat: 0,
    });
    expect(seats[0]).toMatchObject({ name: 'Ann', isMe: true, handCount: 5, scoreText: '3', infoLines: ['flag', 'mökit: 2'] });
    expect(seats[1]).toMatchObject({ name: 'Botti', isBot: true, isActive: true });
    expect(seats[2]).toMatchObject({ name: 'Vapaa', isFree: true });
  });
});

describe('bottien nimet', () => {
  it('useampi botti numeroidaan paikkajärjestyksessä, yksittäinen ei', () => {
    const mk = (bots: number[]) => makeSeatDisplays({
      table: { seats: [0, 1, 2, 3].map((index) => bots.includes(index)
        ? { index, user: null, isBot: true, connected: true }
        : { index, user: { id: `u${index}`, displayName: `P${index}`, avatarId: 'curie' }, isBot: false, connected: true }) } as never,
      base: { numPlayers: 4, players: [] } as never,
      activeSeats: [], mySeat: 0,
    }).map((s) => s.name);
    expect(mk([1, 3])).toEqual(['P0', 'Botti 1', 'P2', 'Botti 2']);
    expect(mk([2])).toEqual(['P0', 'P1', 'Botti', 'P3']);
  });
});

describe('pelin tilarivi', () => {
  const seats = makeSeatDisplays({
    table: { seats: [
      { index: 0, user: { id: 'u', displayName: 'Ann', avatarId: 'curie' }, isBot: false, connected: true },
      { index: 1, user: null, isBot: true, connected: true },
      { index: 2, user: null, isBot: false, connected: false },
    ] } as never,
    base: { numPlayers: 3, players: [] } as never,
    activeSeats: [], mySeat: 0,
  });
  const nameOf = (i: number): string | null => playerName(seats, i);

  it('nimi paikalta; vapaa paikka ja tuntematon paikka eivät anna nimeä', () => {
    expect(playerName(seats, 0)).toBe('Ann');
    expect(playerName(seats, 1)).toBe('Botti');
    expect(playerName(seats, 2)).toBeNull();
    expect(playerName(seats, 7)).toBeNull();
  });
  it('oma vuoro: "Sinun vuorosi"', () => {
    expect(turnStatusText('Paikan 1 vuoro: pöytä tyhjä', 0, nameOf)).toBe('Sinun vuorosi: pöytä tyhjä');
  });
  it('toisen paikan vuoro: pelaajan nimi, muuten alkuperäinen teksti', () => {
    expect(turnStatusText('Paikan 2 vuoro: päällä ♥7', 0, nameOf)).toBe('Vuorossa Botti: päällä ♥7');
    expect(turnStatusText('Paikan 3 vuoro: pöytä tyhjä', 0, nameOf)).toBe('Paikan 3 vuoro: pöytä tyhjä');
  });
  it('automaattisen hyväksynnän vihje vain kun challenge ja accept ovat molemmat laillisia', () => {
    const m = (type: string) => ({ move: { type } });
    expect(showAutoAcceptHint([m('challenge'), m('accept')])).toBe(true);
    expect(showAutoAcceptHint([m('challenge')])).toBe(false);
    expect(showAutoAcceptHint([m('accept')])).toBe(false);
    expect(showAutoAcceptHint([])).toBe(false);
  });
  it('katsojalle (mySeat null) kaikki muut paikat nimettyinä; muu teksti ennallaan', () => {
    expect(turnStatusText('Paikan 1 vuoro: x', null, nameOf)).toBe('Vuorossa Ann: x');
    expect(turnStatusText('Kierros 2, pisteet 3 – 4', 0, nameOf)).toBe('Kierros 2, pisteet 3 – 4');
  });
});

describe('tapahtumatekstit', () => {
  const name = (i: number): string => `P${i + 1}`;
  it('pelikohtaiset tekstit', () => {
    expect(eventLine('paskahousu', { type: 'burn' }, name)).toBe('Pino kaatui!');
    expect(eventLine('ramina', { type: 'burn', player: 1, lostScore: 4 }, name)).toBe('P2 paloi ja menetti 4 pistettä');
    expect(eventLine('paskahousu', { type: 'play', player: 0, cards: ['7H'] }, name)).toBe('P1 pelasi ♥7');
    expect(eventLine('paskahousu', { type: 'swap', player: 0, cards: ['7H', 'KS'] }, name)).toBe('P1 vaihtoi ♥7 ↔ ♠K');
    expect(eventLine('paskahousu', { type: 'ready', player: 1 }, name)).toBe('P2 on valmis');
    expect(eventLine('paskahousu', { type: 'play', player: 0, count: 1, claim: 'K', faceDown: true }, name)).toBe('P1 löi kortin kuvapuoli alas: K');
    expect(eventLine('paskahousu', { type: 'play', player: 0, count: 2, claim: 'T', faceDown: true }, name)).toBe('P1 löi 2 korttia kuvapuoli alas: 10');
    expect(eventLine('paskahousu', { type: 'challenge', player: 1, target: 0 }, name)).toBe('P2 epäili pelaajan P1 ilmoitusta: Valetta!');
    expect(eventLine('paskahousu', { type: 'challenge', player: 2, target: 0, outOfTurn: true }, name)).toBe('P3 epäili vuoron ulkopuolelta pelaajan P1 ilmoitusta: Valetta!');
    expect(eventLine('paskahousu', { type: 'reveal', player: 0, cards: ['7H'], claim: 'K', lie: true }, name)).toBe('P1 jäi kiinni valheesta: ♥7');
    expect(eventLine('paskahousu', { type: 'reveal', player: 0, cards: ['7H', '7D'], claim: '7', lie: false }, name)).toBe('P1 puhui totta: ♥7 ♦7');
    expect(eventLine('paskahousu', { type: 'accept', player: 1 }, name)).toBe('P2 ei epäillyt');
    expect(eventLine('kasino', { type: 'build', player: 0, card: '4H', value: 9, multi: false }, name)).toBe('P1 teki rakennuksen 9 ♥4');
    expect(eventLine('kasino', { type: 'buildIncrease', player: 1, card: '2C', value: 11 }, name)).toBe('P2 korotti rakennuksen arvoon 11 ♣2');
  });
  it('yksityisiä kortteja ei näytetä', () => {
    expect(eventLine('paskahousu', { type: 'play', player: 0, cards: ['7H'], visibleTo: [0] }, name)).toBe('P1 pelasi');
  });
  it('tuntematon peli/tyyppi käyttää yleistä muotoa; lines rajaa', () => {
    expect(eventLine('x', { type: 'draw', player: 0, count: 2 }, name)).toBe('P1 nosti ×2');
    expect(eventLines('x', Array.from({ length: 9 }, () => ({ type: 'pass', player: 0 })), name, 3)).toHaveLength(3);
  });
});

describe('oletuspaikkamäärä', () => {
  const g = { id: 'x', name: 'x', minPlayers: 2, maxPlayers: 4, defaultPlayers: 2, configSchema: { type: 'object', properties: {} }, presets: [{ id: 'p', name: 'p', config: {}, players: 4 }] } as unknown as import('@korttipeli/protocol').GameInfo;
  it('pelin oletus, esiasetus ja vanha käytäntö', async () => {
    const { defaultSeats } = await import('../src/game/config.ts');
    expect(defaultSeats(g, null)).toBe(2);
    expect(defaultSeats(g, 'p')).toBe(4);
    expect(defaultSeats({ ...g, defaultPlayers: undefined, maxPlayers: 8 }, null)).toBe(4);
  });
});

describe('vastustajan käsiviuhka', () => {
  it('leveys kasvaa korttimäärän mukana ja tiivistyy OPP_FAN_MAX:in jälkeen samaan leveyteen', () => {
    expect(opponentFan(0).width).toBe(0);
    expect(opponentFan(1).width).toBe(1);
    expect(opponentFan(5).width).toBeGreaterThan(opponentFan(3).width);
    expect(opponentFan(OPP_FAN_MAX).width).toBeGreaterThan(opponentFan(OPP_FAN_MAX - 1).width);
    expect(opponentFan(20).width).toBeCloseTo(opponentFan(OPP_FAN_MAX).width, 6);
    expect(opponentFan(20).lefts).toHaveLength(20);
    expect(opponentFan(52).width).toBeCloseTo(opponentFan(OPP_FAN_MAX).width, 6);
  });
  it('kortit järjestyksessä ja kulmat symmetriset', () => {
    const f = opponentFan(5);
    expect([...f.lefts].sort((a, b) => a - b)).toEqual(f.lefts);
    expect(f.angles[0]).toBeCloseTo(-f.angles[4], 6);
  });
});
