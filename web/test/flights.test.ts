import { describe, expect, it } from 'vitest';
import type { BaseView, GameEvent } from '@korttipeli/engine';
import { CARD_FLIGHT_MS, deriveFlights, handGrowthFlights, initialDealFlights } from '../src/game/flights.ts';
import type { Flight, FlightCtx } from '../src/game/flights.ts';
import { lookup } from '../src/game/flightDom.ts';
import { automaticCapture, takeOf, takeOptions } from '../src/game/moves.ts';

const ctx = (game: string, over: Partial<FlightCtx> = {}): FlightCtx => ({ game, mySeat: 0, numPlayers: 3, prev: null, pileIds: [], ...over });
const derive = (game: string, events: GameEvent[], over: Partial<FlightCtx> = {}) => deriveFlights(events, ctx(game, over));
const view = (players: number[], piles: BaseView['piles'] = []): BaseView =>
  ({ game: 'x', viewer: 0, numPlayers: players.length, phase: 'playing', result: null, activePlayers: [0], players: players.map((handCount) => ({ handCount })), piles, status: '' }) as BaseView;

/** Lennot ilman lyöjän paikan päällä näytettävää suurennusvaihetta. */
const lands = (d: { flights: Flight[] }): Flight[] => d.flights.filter((f) => !f.showcase);
const cardAt = (card: string, pile: string, slot?: number) => ({ k: 'card', card, fallback: { k: 'pile', id: pile }, ...(slot !== undefined ? { slot } : {}) });

describe('deriveFlights: kasino', () => {
  const piles = ['table', 'deck', 'taken-0', 'taken-1', 'taken-2'];
  it('otto etenee pelatusta kortista ottoryhmiin ja lopuksi ottopakkaan', () => {
    const d = derive('kasino', [{
      type: 'capture', player: 1, card: '9H', take: ['4S', '5D', '9D'],
      captureGroups: [['4S', '5D'], ['9D']], captureValue: 9,
    }], { pileIds: piles });
    expect(d.flights.map((f) => f.capturePhase)).toEqual([
      'played', 'group', 'group', 'group', 'collect', 'collect', 'collect', 'collect',
    ]);
    expect(d.flights[0].to).toEqual({ k: 'center' });
    expect(d.flights[0].from).toEqual({ k: 'seat', seat: 1 });
    expect(d.flights[1].from).toMatchObject({ k: 'card', card: '4S', fallback: { k: 'pile', id: 'table' } });
    expect(d.flights[1].cue).toBe('4+5 = 9');
    expect(d.flights[3].cue).toBe('9 = 9');
    expect(d.flights.slice(-4).every((f) => f.to.k === 'pile' && f.to.id === 'taken-1')).toBe(true);
    expect(new Set(d.flights.filter((f) => f.capturePhase === 'collect').map((f) => f.delay)).size).toBe(1);
    expect(Math.max(...d.flights.map((f) => f.delay + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0)))).toBeLessThanOrEqual(3000);
  });
  it('oma otto: käsikortti lähtee kortin omasta paikasta', () => {
    const d = derive('kasino', [{ type: 'capture', player: 0, card: '5H', take: ['5S'], captureGroups: [['5S']], captureValue: 5 }], { pileIds: piles });
    expect(d.flights[0].from).toMatchObject({ k: 'card', card: '5H' });
    const opponent = derive('kasino', [{ type: 'capture', player: 1, card: '5H', take: ['5S'], captureGroups: [['5S']], captureValue: 5 }], { pileIds: piles });
    expect(d.flights[0].duration).toBeLessThan(opponent.flights[0].duration!);
  });
  it('pariotto: kääntöpakka on yksikön pino', () => {
    const d = derive('kasino', [{ type: 'capture', player: 2, card: '5H', take: ['5S'], captureGroups: [['5S']], captureValue: 5 }], { pileIds: ['table', 'taken-0', 'taken-1'] });
    expect(d.flights.at(-1)?.to).toEqual({ k: 'pile', id: 'taken-0' });
  });
  it('vanha capture-tapahtuma ilman ryhmämetadataa käyttää yhtä turvallista ryhmää', () => {
    const d = derive('kasino', [{ type: 'capture', player: 1, card: '5H', take: ['2S', '3D'] }], { pileIds: piles });
    expect(d.flights.filter((f) => f.capturePhase === 'group').map((f) => f.card)).toEqual(['2S', '3D']);
    expect(d.flights.find((f) => f.capturePhase === 'group')?.cue).toBe('2+3 = 5');
  });
  it('lyönti pöytään', () => {
    const d = derive('laistokasino', [{ type: 'trail', player: 2, card: '9C' }]);
    expect(d.flights).toHaveLength(2);
    expect(d.flights[0]).toMatchObject({ card: '9C', from: { k: 'seat', seat: 2 }, to: { k: 'seatShow', seat: 2 }, showcase: true });
    expect(d.flights[1]).toMatchObject({ card: '9C', from: { k: 'seatShow', seat: 2 }, to: cardAt('9C', 'table', 0) });
  });
  it('pakasta nosto ja uusi jako', () => {
    const d = derive('kasino', [
      { type: 'draw', player: 0, card: '4C', visibleTo: [0] },
      { type: 'newDeal', table: ['2C', '3C'], deckCount: 40 },
    ]);
    expect(d.flights.map((f) => [f.card, f.from.k, f.to.k])).toEqual([['4C', 'deck', 'seat'], ['2C', 'deck', 'card'], ['3C', 'deck', 'card']]);
    expect(d.flights[2].delay).toBeGreaterThan(d.flights[0].delay);
  });
  it('mökki ilman korttiliikettä korostaa paikan', () => {
    expect(derive('kasino', [{ type: 'mokki', player: 1, mokit: [0, 1] }]).pulses).toEqual([1]);
  });
});

describe('deriveFlights: muut pelit', () => {
  it('paskahousu: pelatut kortit pinoon, piilopeli selkä ylöspäin, otto ja kaato', () => {
    const play = derive('paskahousu', [{ type: 'play', player: 1, cards: ['7H', '7S'] }]);
    expect(lands(play).map((f) => f.card)).toEqual(['7H', '7S']);
    expect(lands(play)[0].to).toEqual(cardAt('7H', 'pile', 0));
    expect(lands(play)[1].to).toEqual(cardAt('7S', 'pile', 1));
    const bluff = derive('paskahousu', [{ type: 'play', player: 1, count: 2, claim: '7', faceDown: true }]);
    expect(lands(bluff).map((f) => f.card)).toEqual([null, null]);
    expect(lands(bluff)[0].to).toEqual({ k: 'pile', id: 'pile' });
    const prev = view([3, 3, 3], [{ id: 'pile', label: '', cards: ['2C', '3C', '4C'], count: 3 }]);
    const pick = derive('paskahousu', [{ type: 'pickUp', player: 2, count: 3 }], { prev });
    expect(pick.flights.map((f) => f.card)).toEqual(['2C', '3C', '4C']);
    expect(pick.flights[0].to).toEqual({ k: 'seat', seat: 2 });
    expect(pick.intoSeat).toEqual({ 2: 3 });
    const burn = derive('paskahousu', [{ type: 'burn', player: 1, count: 2 }], { prev });
    expect(burn.flights).toHaveLength(2);
    expect(burn.flights.map((f) => f.card)).toEqual([null, null]); // poistopakka piilossa: selkäpuoli ylöspäin
    expect(burn.flights[0].from).toEqual({ k: 'pile', id: 'pile' });
    expect(burn.flights[0].to).toEqual({ k: 'pile', id: 'removed' });
  });
  it('paskahousu: pakkakortti reveal -> play: yksi käännettävä lento pakasta, play ei tuplaa', () => {
    const d = derive('paskahousu', [{ type: 'reveal', player: 1, card: '9H', fromDeck: true }, { type: 'play', player: 1, cards: ['9H'] }]);
    expect(d.flights).toHaveLength(1);
    expect(d.flights[0]).toMatchObject({ card: '9H', from: { k: 'deck' }, to: cardAt('9H', 'pile', 0), flip: true });
  });
  it('paskahousu: pakkakortti reveal -> pickUp: kortti pinoon ja pinon mukana käteen', () => {
    const prev = view([3, 3, 3], [{ id: 'pile', label: '', cards: ['2C', '3C', '4C'], count: 3 }]);
    const d = derive('paskahousu', [{ type: 'reveal', player: 2, card: '5D', fromDeck: true }, { type: 'pickUp', player: 2, count: 4 }], { prev });
    expect(d.flights.map((f) => f.card)).toEqual(['5D', '2C', '3C', '4C', '5D']);
    expect(d.flights[0]).toMatchObject({ from: { k: 'deck' }, to: cardAt('5D', 'pile', 0), flip: true });
    // paljastettu kortti lähtee noston mukana juuri siitä paikasta, johon se laskeutui
    expect(d.flights[4].from).toEqual(cardAt('5D', 'pile', 0));
    expect(d.flights.slice(1).every((f) => f.to.k === 'seat' && f.to.seat === 2 && !f.flip)).toBe(true);
    expect(d.flights[4].delay).toBeGreaterThan(d.flights[0].delay);
    expect(d.intoSeat).toEqual({ 2: 4 });
  });
  it('paskahousu: reveal -> play -> burn: kaato säilyy', () => {
    const d = derive('paskahousu', [{ type: 'reveal', player: 1, card: 'TH', fromDeck: true }, { type: 'play', player: 1, cards: ['TH'] }, { type: 'burn', player: 1, count: 2 }]);
    expect(d.flights.map((f) => f.card)).toEqual(['TH', null, null]);
    expect(d.flights[0].showcase).toBeUndefined();
  });
  it('jonottaa lyönnin, kaadon ja seuraavan lyönnin tapahtumajärjestykseen', () => {
    const d = derive('paskahousu', [
      { type: 'play', player: 0, cards: ['TH'] },
      { type: 'burn', player: 0, count: 2 },
      { type: 'play', player: 0, cards: ['4H'] },
    ]);
    const first = d.flights.find((f) => f.card === 'TH')!;
    const burn = d.flights.find((f) => f.to.k === 'pile' && f.to.id === 'removed')!;
    const after = d.flights.find((f) => f.card === '4H')!;
    expect(burn.delay + (burn.defer ?? 0)).toBeGreaterThanOrEqual(first.delay + CARD_FLIGHT_MS);
    expect(after.delay).toBeGreaterThanOrEqual(burn.delay + (burn.defer ?? 0) + CARD_FLIGHT_MS);
  });
  it('paskahousu: piilokortin reveal lähtee piilokorttipaikasta tai paikalta', () => {
    const a = derive('paskahousu', [{ type: 'reveal', player: 1, card: '4S', hidden: true }, { type: 'play', player: 1, cards: ['4S'] }], { pileIds: ['pile', 'hidden-1'] });
    expect(a.flights).toHaveLength(1);
    expect(a.flights[0]).toMatchObject({ card: '4S', from: { k: 'pile', id: 'hidden-1' }, flip: true });
    const b = derive('paskahousu', [{ type: 'reveal', player: 1, card: '4S', hidden: true }, { type: 'play', player: 1, cards: ['4S'] }]);
    expect(b.flights[0].from).toEqual({ k: 'seat', seat: 1 });
  });
  it('paskahousu: epäilyn reveal (cards) näyttää paljastetut kortit hetken ennen noston alkua (F10)', () => {
    const prev = view([3, 3, 3], [{ id: 'pile', label: '', cards: ['2C', '3C', '4C'], count: 3 }]);
    const d = derive('paskahousu', [
      { type: 'challenge', player: 2 },
      { type: 'reveal', player: 1, cards: ['7H', '7S'], claim: '7', lie: false },
      { type: 'pickUp', player: 2, count: 3 },
    ], { prev });
    const shown = d.flights.filter((f) => f.flip && f.from.k === 'pile' && f.to.k === 'pile');
    expect(shown.map((f) => f.card)).toEqual(['7H', '7S']);
    expect(shown.every((f) => (f.linger ?? 0) > 0)).toBe(true);
    const shownEnd = Math.max(...shown.map((f) => f.delay + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0)));
    const pick = d.flights.filter((f) => f.to.k === 'seat');
    expect(pick.length).toBe(3);
    expect(pick.every((f) => f.delay >= shownEnd)).toBe(true);
  });
  it('paskahousu: vastustajan nosto selkäkorttina, oma nosto kasvoilla (ei kahdesti)', () => {
    const evs: GameEvent[] = [{ type: 'draw', player: 1, count: 2 }];
    expect(derive('paskahousu', evs).flights.map((f) => f.card)).toEqual([null, null]);
    const mine = derive('paskahousu', [{ type: 'draw', player: 0, count: 1 }, { type: 'drawn', player: 0, cards: ['KD'], visibleTo: [0] }]);
    expect(mine.flights.map((f) => f.card)).toEqual(['KD']);
  });
  it('paskahousu: ohitus-tyyppiset tapahtumat korostavat paikan', () => {
    expect(derive('paskahousu', [{ type: 'accept', player: 2 }]).pulses).toEqual([2]);
  });
  it('ristikontra: tikki lentää joukkueen pinoon, nosto pakasta', () => {
    const d = derive('ristikontra', [
      { type: 'play', player: 1, card: 'QS', fromDeck: false },
      { type: 'trickWon', player: 1, team: 1, cards: ['QS', 'KS'], points: 5 },
      { type: 'drawCount', player: 2, count: 1 },
    ], { pileIds: ['deck', 'trick', 'won0', 'won1'] });
    expect(d.flights.map((f) => f.to)).toEqual([{ k: 'seatShow', seat: 1 }, cardAt('QS', 'trick', 0), { k: 'pile', id: 'won1' }, { k: 'pile', id: 'won1' }, { k: 'seat', seat: 2 }]);
  });
  it('ristiseiska: kortti suitin riville; give/giveCard ei kahdesti', () => {
    const d = derive('ristiseiska', [{ type: 'play', player: 1, card: '7C' }]);
    expect(lands(d)[0].to).toEqual(cardAt('7C', 'row-C', 0));
    const g = derive('ristiseiska', [{ type: 'give', player: 0, to: 1 }, { type: 'giveCard', player: 0, to: 1, card: '3D', visibleTo: [0, 1] }]);
    expect(g.flights.map((f) => f.card)).toEqual(['3D']);
    const spectator = derive('ristiseiska', [{ type: 'give', player: 0, to: 1 }]);
    expect(spectator.flights.map((f) => f.card)).toEqual([null]);
  });
  it('seiskanvaihto: pelaus, nosto, sakkonosto', () => {
    const d = derive('seiskanvaihto', [
      { type: 'play', player: 1, cards: ['8D'] },
      { type: 'seven', player: 2, cards: ['7S'], suit: 'H' },
      { type: 'lappuPenalty', player: 1, count: 2 },
    ]);
    expect(lands(d).map((f) => [f.card, f.to.k === 'card' ? f.to.fallback.k === 'pile' ? f.to.fallback.id : '?' : 'seat'])).toEqual([['8D', 'discard'], ['7S', 'discard'], [null, 'seat'], [null, 'seat']]);
  });
  it('marjapussi: tikki voittajan joukkueelle', () => {
    const d = derive('marjapussi', [{ type: 'trick', winner: 3, cards: ['AH', '9H'] }], { numPlayers: 4, pileIds: ['trick', 'taken0', 'taken1'] });
    expect(d.flights.map((f) => f.to)).toEqual([{ k: 'pile', id: 'taken1' }, { k: 'pile', id: 'taken1' }]);
  });
  it('ramina: pelaus, tikin voitto edellisen tikin kortit voittajalle, vaihto hylättyihin', () => {
    const prev = view([3, 3, 3], [{ id: 'trick', label: '', cards: ['AS', '9S'], count: 2 }]);
    const d = derive('ramina', [{ type: 'trickWon', player: 2, card: 'AS' }, { type: 'exchange', player: 1, count: 2 }], { prev });
    expect(d.flights.map((f) => f.card)).toEqual(['AS', '9S', null, null]);
    expect(d.flights[2].to).toEqual({ k: 'pile', id: 'discards' });
  });
  it('ei vuoda piilotietoa: yksityinen tapahtuma ei tuota korostusta eikä lentoa muille', () => {
    expect(derive('kasino', [{ type: 'dealHand', player: 1, cards: ['2C'], visibleTo: [1] }], { mySeat: 0 }).pulses).toEqual([]);
  });
});

describe('handGrowthFlights', () => {
  it('kasvu ilman selittäviä tapahtumia -> selkäkortit pakasta; selitetty kasvu ei tuota lentoa', () => {
    const prev = view([0, 0, 0]);
    const next = view([4, 4, 4]);
    const f = handGrowthFlights(prev, next, 0, {});
    expect(f.filter((x) => x.to.k === 'seat' && x.to.seat === 1)).toHaveLength(4);
    expect(f.some((x) => x.to.k === 'seat' && x.to.seat === 0)).toBe(false); // oma kasvu tulee tapahtumasta
    expect(handGrowthFlights(prev, next, 0, { 1: 4, 2: 4 })).toHaveLength(0);
    expect(handGrowthFlights(null, next, 0, {})).toHaveLength(0);
  });
});

describe('initialDealFlights', () => {
  it('siirtää viisi korttia poistoon ennen käsien jakoa', () => {
    const initial = view([5, 5, 5], [
      { id: 'deck', label: '', cards: [], count: 32 },
      { id: 'removed', label: '', cards: [], count: 5 },
    ]);
    initial.game = 'paskahousu';
    const flights = initialDealFlights(initial, 'paskahousu');
    const removed = flights.filter((f) => f.to.k === 'pile' && f.to.id === 'removed');
    const dealt = flights.filter((f) => f.to.k === 'seat');
    expect(removed).toHaveLength(5);
    expect(dealt).toHaveLength(15);
    expect(Math.min(...dealt.map((f) => f.delay))).toBeGreaterThan(Math.max(...removed.map((f) => f.delay + CARD_FLIGHT_MS)));
  });
});

describe('ankkurien haku', () => {
  it('kortti -> varapino -> keskusta; oma paikka = käsi', () => {
    const m = new Map([['pile:table', { cx: 1, cy: 2, w: 3, h: 4 }], ['hand', { cx: 9, cy: 9, w: 1, h: 1 }]]);
    expect(lookup({ k: 'card', card: '2S', fallback: { k: 'pile', id: 'table' } }, 0, m)).toEqual({ cx: 1, cy: 2, w: 3, h: 4 });
    expect(lookup({ k: 'seat', seat: 0 }, 0, m)).toEqual({ cx: 9, cy: 9, w: 1, h: 1 });
    expect(lookup({ k: 'seat', seat: 1 }, 0, m)).toBeNull();
  });
});

describe('takeOptions', () => {
  const cap = (take: string[]) => ({ move: { type: 'capture', cards: ['5H'], take }, label: 'Ota' });
  it('vähintään kaksi kombinaatiota + lyönti', () => {
    const trail = { move: { type: 'trail', cards: ['5H'] }, label: 'Lyö' };
    const o = takeOptions([cap(['5S']), cap(['2S', '3D']), trail]);
    expect(o?.captures).toHaveLength(2);
    expect(o?.trail).toBe(trail);
    expect(takeOf(cap(['2S', '3D']))).toEqual(['2S', '3D']);
    expect(takeOptions([trail])).toBeNull();
  });
  it('yksittäinen summaotto (6+4=10) tarjotaan valintana pöytäyksen rinnalla', () => {
    const trail = { move: { type: 'trail', cards: ['TS'] }, label: 'Lyö' };
    const sum = { move: { type: 'capture', cards: ['TS'], take: ['4H', '6S'] }, label: 'Ota' };
    const o = takeOptions([sum, trail]);
    expect(o?.captures).toEqual([sum]);
    expect(o?.trail).toBe(trail);
  });
  it('laiston ainoa pakollinen otto näytetään valintanappina', () => {
    const forced = cap(['4H', '6S']);
    expect(takeOptions([forced])?.captures).toEqual([forced]);
    expect(automaticCapture([forced])).toBe(forced);
  });
});
