import { describe, expect, it } from 'vitest';
import type { BaseView, GameEvent } from '@korttipeli/engine';
import { CARD_FLIGHT_MS, SHOW_HOLD_MS, TRICK_PAUSE_MS, deriveFlights, handGrowthFlights, initialDealFlights } from '../src/game/flights.ts';
import type { Flight, FlightCtx } from '../src/game/flights.ts';
import { lookup } from '../src/game/flightDom.ts';
import { automaticCapture, takeOf, takeOptions } from '../src/game/moves.ts';

const ctx = (game: string, over: Partial<FlightCtx> = {}): FlightCtx => ({ game, mySeat: 0, numPlayers: 3, prev: null, pileIds: [], ...over });
const derive = (game: string, events: GameEvent[], over: Partial<FlightCtx> = {}) => deriveFlights(events, ctx(game, over));
const view = (players: number[], piles: BaseView['piles'] = []): BaseView =>
  ({ game: 'x', viewer: 0, numPlayers: players.length, phase: 'playing', result: null, activePlayers: [0], players: players.map((handCount) => ({ handCount })), piles, status: '' }) as BaseView;

/** Lennot ilman lyöjän paikan päällä näytettävää suurennusvaihetta. */
const lands = (d: { flights: Flight[] }): Flight[] => d.flights;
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
    expect(d.flights).toHaveLength(1);
    expect(d.flights[0]).toMatchObject({ card: '9C', from: { k: 'seat', seat: 2 }, to: cardAt('9C', 'table', 0), via: { at: { k: 'seatShow', seat: 2 } } });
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
    // Kaato ei tuota korttilentoja (poistopinoa ei näytetä): kaatosarja on burnSequence.ts:n suunnitelma.
    const burn = derive('paskahousu', [{ type: 'burn', player: 1, count: 2 }], { prev });
    expect(burn.flights).toHaveLength(0);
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
    expect(d.flights.map((f) => f.card)).toEqual(['TH']); // kaadosta ei lentoja
    expect(d.flights[0].via).toBeUndefined();
  });
  it('paskahousu: kaadon jälkeinen oma nostokortti odottaa kaadon loppuun piilossa (latent, selkä ylöspäin pakalla) ja kääntyy käteen', () => {
    const d = derive('paskahousu', [
      { type: 'play', player: 0, cards: ['TH'] },
      { type: 'burn', player: 0, count: 2 },
      { type: 'draw', player: 0, count: 1 },
      { type: 'drawn', player: 0, cards: ['4H'], visibleTo: [0] },
    ]);
    const draw = d.flights.find((f) => f.card === '4H')!;
    expect(draw.from).toEqual({ k: 'deck' });
    expect(draw.latent).toBe(true);
    expect(draw.flip).toBe(true);
    expect(draw.afterBurn).toBe(true); // buildTimeline siirtää noston kaatosarjan jälkeen
  });
  it('jonottaa lyönnin, kaadon ja seuraavan lyönnin tapahtumajärjestykseen', () => {
    const d = derive('paskahousu', [
      { type: 'play', player: 0, cards: ['TH'] },
      { type: 'burn', player: 0, count: 2 },
      { type: 'play', player: 0, cards: ['4H'] },
    ]);
    const first = d.flights.find((f) => f.card === 'TH')!;
    const after = d.flights.find((f) => f.card === '4H')!;
    expect(after.delay).toBeGreaterThanOrEqual(first.delay + CARD_FLIGHT_MS);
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
    expect(d.flights.map((f) => f.to)).toEqual([cardAt('QS', 'trick', 0), { k: 'pile', id: 'won1' }, { k: 'pile', id: 'won1' }, { k: 'seat', seat: 2 }]);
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

const endOf = (f: Flight): number => f.delay + (f.defer ?? 0) + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0);

/** Viimeisen lyöntilennon luonnollinen loppu (ilman keräystä odottavaa lisälingeriä). */
const lastLanding = (fs: Flight[]): number => Math.max(...fs.filter((f) => !f.flipToBack).map((f) => f.delay + (f.duration ?? CARD_FLIGHT_MS) ));

describe('F1: tikin keräys (tauko + käännös nurin)', () => {
  const piles = ['deck', 'trick', 'won0', 'won1'];
  const events: GameEvent[] = [
    { type: 'play', player: 3, card: 'KS' },
    { type: 'trickWon', player: 3, team: 1, cards: ['QS', 'JS', 'TS', 'KS'], points: 5 },
  ];
  it('ristikontra: keräyslennot alkavat vasta viimeisen lyönnin lopun + TRICK_PAUSE_MS jälkeen, kääntyvät nurin ja menevät won1:een', () => {
    const d = derive('ristikontra', events, { pileIds: piles });
    const collect = d.flights.filter((f) => f.flipToBack);
    expect(collect).toHaveLength(4);
    const playEnd = lastLanding(d.flights);
    expect(collect.every((f) => f.delay >= playEnd + TRICK_PAUSE_MS)).toBe(true);
    expect(collect.every((f) => f.to.k === 'pile' && f.to.id === 'won1')).toBe(true);
  });
  it('tämän erän tikkiin lyödyt kortit pysyvät näkyvissä keräykseen asti ja keräyskopio on latent', () => {
    const d = derive('ristikontra', events, { pileIds: piles });
    const land = d.flights.find((f) => f.card === 'KS' && !f.flipToBack)!;
    const col = d.flights.find((f) => f.card === 'KS' && f.flipToBack)!;
    expect(endOf(land)).toBeGreaterThanOrEqual(col.delay);
    expect(col.latent).toBe(true);
  });
  it('vanha edellisen näkymän tikin kortti (ei lyöty tässä erässä) ei ole latent', () => {
    const d = derive('ristikontra', [{ type: 'trickWon', player: 1, team: 0, cards: ['QS'] }], { pileIds: piles });
    expect(d.flights[0]).toMatchObject({ flipToBack: true, to: { k: 'pile', id: 'won0' }, delay: TRICK_PAUSE_MS });
    expect(d.flights[0].latent).toBeUndefined();
  });
  it('marjapussi: tikki 4p -> taken{w%2}, 3p -> taken{w}, team-kenttä ensisijainen; tauko ja käännös', () => {
    const four = derive('marjapussi', [{ type: 'trick', winner: 3, cards: ['AH', '9H'] }], { numPlayers: 4, pileIds: ['trick', 'taken0', 'taken1'] });
    expect(four.flights.every((f) => f.flipToBack === true && f.delay >= TRICK_PAUSE_MS && f.to.k === 'pile' && f.to.id === 'taken1')).toBe(true);
    const three = derive('marjapussi', [{ type: 'trick', winner: 2, cards: ['AH', '9H'] }], { numPlayers: 3, pileIds: ['trick', 'taken0', 'taken1', 'taken2'] });
    expect(three.flights.map((f) => f.to)).toEqual([{ k: 'pile', id: 'taken2' }, { k: 'pile', id: 'taken2' }]);
    const withTeam = derive('marjapussi', [{ type: 'trick', winner: 2, team: 1, cards: ['AH'] }], { numPlayers: 4, pileIds: ['trick', 'taken0', 'taken1'] });
    expect(withTeam.flights[0].to).toEqual({ k: 'pile', id: 'taken1' });
  });
});

describe('F2: lyöjän paikan suurennus samalla kortilla (ei erillistä kopiota)', () => {
  it('muun pelaajan lyönti: yksi ja sama lento paikalta pinoon, väliasemana paikan päällä suurena ja pysähdys, kääntyy näkyviin', () => {
    const d = derive('ristikontra', [{ type: 'play', player: 1, card: 'QS' }]);
    expect(d.flights).toHaveLength(1);
    const f = d.flights[0];
    expect(f).toMatchObject({ card: 'QS', from: { k: 'seat', seat: 1 }, to: cardAt('QS', 'trick', 0), flip: true });
    expect(f.via).toMatchObject({ at: { k: 'seatShow', seat: 1 }, holdMs: SHOW_HOLD_MS });
    expect(f.via!.scale).toBeGreaterThan(1);
    // Koko lento = sisäänlento + pysähdys + jatko pinoon.
    expect(f.duration).toBeGreaterThan(f.via!.inMs + f.via!.holdMs);
    expect(d.flights.some((x) => x.to.k === 'seatShow')).toBe(false);
  });
  it('oma lyönti: vain yksi lento käsikortista suoraan pinoon, ei suurennettua kopiota', () => {
    for (const [game, pile] of [['ristikontra', 'trick'], ['paskahousu', 'pile'], ['seiskanvaihto', 'discard'], ['marjapussi', 'trick'], ['ramina', 'trick'], ['kasino', 'table']] as const) {
      const ev: GameEvent = game === 'kasino' ? { type: 'trail', player: 0, card: 'QS' } : { type: 'play', player: 0, card: 'QS' };
      const d = derive(game, [ev]);
      expect(d.flights, game).toHaveLength(1);
      expect(d.flights[0].from).toMatchObject({ k: 'card', card: 'QS' });
      expect(d.flights[0].to).toMatchObject({ k: 'card', card: 'QS', fallback: { k: 'pile', id: pile } });
      expect(d.flights.some((f) => f.via || f.to.k === 'seatShow'), game).toBe(false);
    }
  });
  it('oma monikorttilyönti: jokainen kortti vain kerran', () => {
    const d = derive('paskahousu', [{ type: 'play', player: 0, cards: ['7H', '7S'] }]);
    expect(d.flights.map((f) => f.card)).toEqual(['7H', '7S']);
    expect(d.flights.some((f) => f.via)).toBe(false);
  });
  it('seuraava tapahtuma alkaa vasta edellisen suurennuksen ja pinolennon jälkeen', () => {
    const d = derive('ristikontra', [{ type: 'play', player: 1, card: 'QS' }, { type: 'play', player: 2, card: 'KS' }]);
    const first = d.flights.filter((f) => f.card === 'QS');
    const second = d.flights.filter((f) => f.card === 'KS');
    expect(second[0].delay).toBeGreaterThanOrEqual(Math.max(...first.map(endOf)));
  });
  it('paskahousu: useampi kortti saman lyöjän paikalla rinnakkain, porrastettuna', () => {
    const d = derive('paskahousu', [{ type: 'play', player: 1, cards: ['7H', '7S'] }]);
    expect(d.flights).toHaveLength(2);
    expect(d.flights.every((f) => f.via !== undefined)).toBe(true);
    expect(d.flights[0].via!.offset.x).toBeLessThan(d.flights[1].via!.offset.x);
    expect(d.flights[1].delay).toBeGreaterThan(d.flights[0].delay);
  });
});

describe('F5: Ramina tikin keräys', () => {
  const trick = ['AS', '9S', 'KS', '2S'];
  it('trickWon.cards: kaikki 4 korttia voittajan paikalle, flipToBack', () => {
    const d = derive('ramina', [{ type: 'play', player: 2, cards: ['2S'] }, { type: 'trickWon', player: 0, card: 'AS', cards: trick }], { mySeat: 1 });
    const col = d.flights.filter((f) => f.flipToBack);
    expect(col.map((f) => f.card)).toEqual(trick);
    expect(col.every((f) => f.to.k === 'seat' && f.to.seat === 0)).toBe(true);
    expect(Math.min(...col.map((f) => f.delay))).toBeGreaterThanOrEqual(lastLanding(d.flights) + TRICK_PAUSE_MS);
  });
  it('oma voitto: oma voittopino jos näkymässä, muuten oma paikka', () => {
    const ev: GameEvent[] = [{ type: 'trickWon', player: 0, card: 'AS', cards: trick }];
    expect(derive('ramina', ev, { mySeat: 0, pileIds: ['trick', 'won'] }).flights.every((f) => f.to.k === 'pile' && f.to.id === 'won')).toBe(true);
    expect(derive('ramina', ev, { mySeat: 0, pileIds: ['trick'] }).flights.every((f) => f.to.k === 'seat' && f.to.seat === 0)).toBe(true);
  });
  it('vanha loki ilman cards-kenttää: edellisen näkymän tikki + tämän erän lyönti, ei kaksoiskappaleita', () => {
    const prev = view([3, 3, 3], [{ id: 'trick', label: '', cards: ['AS', '9S', 'KS'], count: 3 }]);
    const d = derive('ramina', [{ type: 'play', player: 2, cards: ['2S'] }, { type: 'trickWon', player: 0, card: 'AS' }], { prev, mySeat: 1 });
    expect(d.flights.filter((f) => f.flipToBack).map((f) => f.card)).toEqual(['AS', '9S', 'KS', '2S']);
  });
});

describe('F8: paskahousu, lyönti avoimesta pöytäkortista', () => {
  const prev = view([3, 3, 3], [{ id: 'table-1', label: '', cards: ['9H', '4C'], count: 2 }]);
  it('vastustajan lyönti lähtee hänen table-pinostaan, ei avatarista', () => {
    const d = derive('paskahousu', [{ type: 'play', player: 1, cards: ['9H'] }], { prev, mySeat: 0 });
    expect(d.flights[0].from).toEqual(cardAt('9H', 'table-1'));
    expect(d.flights[0].to).toEqual(cardAt('9H', 'pile', 0));
  });
  it('korttia, joka ei ole pöytäpinossa, ei oteta pinosta (avatar)', () => {
    const d = derive('paskahousu', [{ type: 'play', player: 1, cards: ['2D'] }], { prev, mySeat: 0 });
    expect(d.flights[0].from).toEqual({ k: 'seat', seat: 1 });
  });
});

describe('F11: kasino buildIncrease', () => {
  it('korotettavaan rakennelmaan (onto), vaikka lyöjän omaa build-pinoa ei ole', () => {
    const d = derive('kasino', [{ type: 'buildIncrease', player: 0, card: '5H', onto: 1 }], { pileIds: ['table', 'build-1'] });
    expect(d.flights).toHaveLength(1);
    expect(d.flights[0].to).toEqual({ k: 'pile', id: 'build-1' });
  });
  it('ilman onto-kenttää käytetään lyöjän rakennelmaa', () => {
    const d = derive('kasino', [{ type: 'buildIncrease', player: 0, card: '5H' }], { pileIds: ['table', 'build-0'] });
    expect(d.flights[0].to).toEqual({ k: 'pile', id: 'build-0' });
  });
});

describe('F12: Ramina vaihto + julkinen drawCount', () => {
  it('vaihto: n korttia seat -> discards ja n selkäkorttia pakasta vaihtajalle, ei omaa nostoa muille', () => {
    const d = derive('ramina', [{ type: 'exchange', player: 1, count: 3 }, { type: 'drawCount', player: 1, count: 3 }], { mySeat: 0 });
    const out = d.flights.filter((f) => f.to.k === 'pile' && f.to.id === 'discards');
    const inn = d.flights.filter((f) => f.to.k === 'seat' && f.to.seat === 1);
    expect(out).toHaveLength(3);
    expect(out.every((f) => f.from.k === 'seat' && f.from.seat === 1 && f.card === null)).toBe(true);
    expect(inn).toHaveLength(3);
    expect(inn.every((f) => f.from.k === 'deck' && f.card === null)).toBe(true);
    expect(Math.min(...inn.map((f) => f.delay))).toBeGreaterThanOrEqual(Math.max(...out.map(endOf)));
    expect(d.intoSeat).toEqual({ 1: 3 });
  });
  it('oma vaihto: oma drawCount ei tuota lentoa (yksityinen draw tuo kuvat)', () => {
    const d = derive('ramina', [{ type: 'exchange', player: 0, count: 2 }, { type: 'drawCount', player: 0, count: 2 }, { type: 'draw', player: 0, cards: ['5H', '6H'], visibleTo: [0] }], { mySeat: 0 });
    expect(d.flights.filter((f) => f.to.k === 'seat').map((f) => f.card)).toEqual(['5H', '6H']);
  });
  it('vanha loki ilman drawCount-tapahtumaa: ei nostolentoja muille (ei kaatumista)', () => {
    const d = derive('ramina', [{ type: 'exchange', player: 1, count: 2 }], { mySeat: 0 });
    expect(d.flights).toHaveLength(2);
  });
});

describe('F13: paskahousu, suuri nosto', () => {
  it('pickUp count 20: intoSeat kattaa koko määrän, handGrowth ei täydennä', () => {
    const pile = Array.from({ length: 20 }, (_, i) => `${'23456789'[i % 8]}${'CDHS'[Math.floor(i / 8) % 4]}`);
    const prev = view([3, 3, 3], [{ id: 'pile', label: '', cards: pile, count: 20 }]);
    const d = derive('paskahousu', [{ type: 'pickUp', player: 2, count: 20 }], { prev });
    expect(d.intoSeat[2]).toBe(20);
    expect(d.flights.length).toBeLessThan(20);
    const next = view([3, 3, 23], []);
    expect(handGrowthFlights(prev, next, 0, d.intoSeat)).toEqual([]);
  });
});

describe('F14: ristikontra, pakasta lyöty kortti', () => {
  it('lähtee pakasta ja kääntyy', () => {
    const d = derive('ristikontra', [{ type: 'play', player: 1, card: 'QS', fromDeck: true }]);
    expect(d.flights).toHaveLength(1);
    expect(d.flights[0]).toMatchObject({ card: 'QS', from: { k: 'deck' }, flip: true });
    expect(d.flights[0].via).toBeUndefined();
  });
});

describe('F10: valepaskan paljastus', () => {
  it('kuvalennot pinosta pinoon (linger), nosto/kaato lykkääntyy niiden loppuun', () => {
    const prev = view([3, 3, 3], [{ id: 'pile', label: '', cards: ['2C'], count: 1 }]);
    const d = derive('paskahousu', [{ type: 'reveal', player: 1, cards: ['7H', '7S'], claim: '7', lie: true }, { type: 'burn', player: 1, count: 1 }], { prev });
    const shown = d.flights.filter((f) => f.card === '7H' || f.card === '7S');
    expect(shown).toHaveLength(2);
    expect(shown.every((f) => f.from.k === 'pile' && f.to.k === 'pile' && f.flip === true && f.noArrival === true && (f.linger ?? 0) > 0)).toBe(true);
    expect(d.flights.some((f) => f.to.k === 'pile' && f.to.id === 'removed')).toBe(false);
  });
});

describe('F16: kortin lopullinen paikka', () => {
  it('trail: kohde on kortti-ankkuri pöydän pinossa, indeksi kasvaa kortti kortilta', () => {
    const d = derive('kasino', [{ type: 'trail', player: 1, cards: ['2C', '3C'] }]);
    const lands2 = lands(d);
    expect(lands2.map((f) => f.to)).toEqual([cardAt('2C', 'table', 0), cardAt('3C', 'table', 1)]);
  });
  it('lookup: näkymättömän kortin kohde = pinon seuraava paikka + slot * askel', () => {
    const m = new Map([
      ['next:table', { cx: 100, cy: 50, w: 10, h: 14 }],
      ['step:table', { cx: 20, cy: 0, w: 0, h: 0 }],
      ['pile:table', { cx: 0, cy: 0, w: 1, h: 1 }],
    ]);
    expect(lookup({ k: 'card', card: '2C', fallback: { k: 'pile', id: 'table' }, slot: 2 }, 0, m)).toMatchObject({ cx: 140, cy: 50 });
    expect(lookup({ k: 'card', card: '2C', fallback: { k: 'pile', id: 'table' } }, 0, m)).toMatchObject({ cx: 100, cy: 50 });
  });
  it('lookup: seatShow on paikan ja keskustan välissä', () => {
    const m = new Map([['seat:1', { cx: 0, cy: 0, w: 1, h: 1 }], ['center', { cx: 100, cy: 100, w: 1, h: 1 }]]);
    const r = lookup({ k: 'seatShow', seat: 1 }, 0, m)!;
    expect(r.cx).toBeGreaterThan(0);
    expect(r.cx).toBeLessThan(100);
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
  it('viisi poistettua korttia kootaan nipuksi pinon paikalle, nippu liukuu ulos ja vasta sitten jaetaan (ei suoraan pois)', () => {
    const initial = view([5, 5, 5], [
      { id: 'deck', label: '', cards: [], count: 32 },
      { id: 'removed', label: '', cards: [], count: 5 },
    ]);
    initial.game = 'paskahousu';
    const flights = initialDealFlights(initial, 'paskahousu');
    const dealt = flights.filter((f) => f.to.k === 'seat');
    const staged = flights.filter((f) => f.from.k === 'deck' && f.to.k === 'pile' && f.to.id === 'pile');
    const slid = flights.filter((f) => f.from.k === 'pile' && f.to.k === 'offTable');
    expect(staged).toHaveLength(5);
    expect(slid).toHaveLength(5);
    expect(dealt).toHaveLength(15);
    // Mikään lento ei mene suoraan pakasta pois pöydältä / poistopinoon.
    expect(flights.some((f) => f.from.k === 'deck' && (f.to.k === 'offTable' || (f.to.k === 'pile' && f.to.id === 'removed')))).toBe(false);
    // Nippu on koossa (kaikki saapuneet, ja pysyvät näkyvissä) ennen liukua; liuku päättyy ennen ensimmäistä jakolentoa.
    const slideStart = Math.min(...slid.map((f) => f.delay));
    for (const f of staged) expect(f.delay + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0)).toBe(slideStart);
    expect(slideStart).toBeGreaterThan(Math.max(...staged.map((f) => f.delay + (f.duration ?? CARD_FLIGHT_MS))) - 1);
    expect(slid.every((f) => f.latent === true)).toBe(true);
    expect(Math.min(...dealt.map((f) => f.delay))).toBeGreaterThanOrEqual(Math.max(...slid.map((f) => f.delay + (f.duration ?? CARD_FLIGHT_MS))));
  });

  it('käsien jako lentää pakasta paikalle yksi kerrallaan kierroksittain', () => {
    const initial = view([3, 3, 3], [{ id: 'deck', label: '', cards: [], count: 32 }, { id: 'removed', label: '', cards: [], count: 0 }]);
    initial.game = 'paskahousu';
    const dealt = initialDealFlights(initial, 'paskahousu').filter((f) => f.to.k === 'seat');
    expect(dealt).toHaveLength(9);
    expect(dealt.every((f) => f.from.k === 'deck')).toBe(true);
    const delays = dealt.map((f) => f.delay);
    expect(new Set(delays).size).toBe(9); // ei kahta samalla hetkellä
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(dealt.slice(0, 3).map((f) => (f.to.k === 'seat' ? f.to.seat : -1))).toEqual([0, 1, 2]);
  });
});

describe('initialDealFlights: yleinen jako (F6/F24)', () => {
  const casino = (): BaseView => {
    const v = view([4, 4], [{ id: 'table', label: '', cards: ['2C', '3C', '4C', '5C'], count: 4 }, { id: 'deck', label: '', cards: [], count: 36 }]);
    (v.players[0] as { hand?: string[] }).hand = ['AH', 'KH', 'QH', 'JH'];
    return v;
  };
  it('kasino 2p: pöydän 4 korttia pakasta pinoon, sitten 8 korttia kierroksittain paikoille', () => {
    const f = initialDealFlights(casino(), 'kasino', 0);
    const table = f.filter((x) => x.to.k === 'card');
    const seats = f.filter((x) => x.to.k === 'seat');
    expect(table).toHaveLength(4);
    expect(table.every((x) => x.from.k === 'deck' && x.flip === true && x.to.k === 'card' && x.to.fallback.k === 'pile' && x.to.fallback.id === 'table')).toBe(true);
    expect(seats).toHaveLength(8);
    expect(seats.map((x) => (x.to as { seat: number }).seat)).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
    expect(seats.every((x) => x.from.k === 'deck')).toBe(true);
    // oma käsi kuvapuoli ylöspäin (käännös), vastustajan selkä
    expect(seats.filter((x) => (x.to as { seat: number }).seat === 0).map((x) => x.card)).toEqual(['AH', 'KH', 'QH', 'JH']);
    expect(seats.filter((x) => (x.to as { seat: number }).seat === 1).every((x) => x.card === null && !x.flip)).toBe(true);
    expect(Math.min(...seats.map((x) => x.delay))).toBeGreaterThan(Math.max(...table.map((x) => x.delay)));
    expect(seats.map((x) => x.delay)).toEqual([...seats.map((x) => x.delay)].sort((a, b) => a - b));
  });
  it('pöytää ilman avokortteja (ramina/marjapussi): vain kädet paikoille', () => {
    const v = view([3, 3, 3], []);
    const f = initialDealFlights(v, 'ramina', 0);
    expect(f).toHaveLength(9);
    expect(f.every((x) => x.to.k === 'seat')).toBe(true);
  });
  it('päättynyt peli ei jaa', () => {
    expect(initialDealFlights({ ...casino(), phase: 'finished' }, 'kasino', 0)).toEqual([]);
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

describe('Ristikontra: nosto heti oman lyönnin jälkeen (engine 79e5fef)', () => {
  const piles = ['deck', 'trick', 'won0', 'won1'];
  it('draw/drawCount animoidaan pakasta lyöjän käteen heti play-tapahtuman jälkeen, ennen trickWonia', () => {
    const d = derive('ristikontra', [
      { type: 'play', player: 1, card: 'QS' },
      { type: 'drawCount', player: 1, count: 1 },
      { type: 'play', player: 0, card: '5H' },
      { type: 'draw', player: 0, cards: ['AD'], visibleTo: [0] },
      { type: 'play', player: 2, card: 'KS' },
      { type: 'drawCount', player: 2, count: 1 },
      { type: 'trickWon', player: 2, team: 0, cards: ['QS', '5H', 'KS'] },
    ], { pileIds: piles });
    const end = (f: Flight) => f.delay + (f.defer ?? 0) + (f.duration ?? CARD_FLIGHT_MS) + (f.linger ?? 0);
    const drawOf = (seat: number) => d.flights.filter((f) => f.from.k === 'deck' && f.to.k === 'seat' && f.to.seat === seat);
    expect(drawOf(1)).toHaveLength(1);
    expect(drawOf(0)).toHaveLength(1);
    expect(drawOf(0)[0].card).toBe('AD');
    expect(drawOf(2)).toHaveLength(1);
    const collect = d.flights.filter((f) => f.flipToBack);
    expect(collect).toHaveLength(3);
    // Jokainen nosto alkaa vasta oman lyönnin jälkeen ja ennen tikin keräystä.
    const playEnd = (card: string) => { const f = d.flights.find((x) => x.card === card && x.to.k === 'card' && !x.flipToBack)!; return f.delay + (f.duration ?? CARD_FLIGHT_MS); };
    expect(drawOf(1)[0].delay).toBeGreaterThanOrEqual(playEnd('QS'));
    expect(drawOf(0)[0].delay).toBeGreaterThanOrEqual(playEnd('5H'));
    expect(drawOf(2)[0].delay).toBeGreaterThanOrEqual(playEnd('KS'));
    for (const f of collect) expect(f.delay).toBeGreaterThan(Math.max(...[1, 0, 2].map((s) => drawOf(s)[0].delay)));
    // Järjestys tapahtumajärjestyksessä: seuraava lyönti alkaa vasta edellisen noston jälkeen.
    expect(d.flights.find((f) => f.card === '5H' && f.from.k === 'card')!.delay).toBeGreaterThanOrEqual(end(drawOf(1)[0]));
    expect(d.intoSeat).toEqual({ 1: 1, 2: 1 });
  });
});

describe('initialDealFlights: paskahousun pöytäkortit ja isot kädet', () => {
  it('piilokortit, avoimet pöytäkortit ja kädet jaetaan paikoille; oma käsi kuvapuoli ylöspäin players[mySeat].hand:stä', () => {
    const v = view([3, 3], [
      { id: 'deck', label: '', cards: [], count: 30 },
      { id: 'pile', label: '', cards: [], count: 0 },
      { id: 'removed', label: '', cards: [], count: 0 },
      { id: 'table-0', label: '', cards: ['3H', '6S', 'TD'], count: 3 },
      { id: 'hidden-0', label: '', cards: [], count: 3 },
      { id: 'table-1', label: '', cards: [], count: 3 },
      { id: 'hidden-1', label: '', cards: [], count: 3 },
    ]);
    (v.players[0] as { hand?: string[] }).hand = ['4C', '8D', 'QS'];
    const f = initialDealFlights(v, 'paskahousu', 0);
    expect(f.filter((x) => x.to.k === 'pile' && x.to.id === 'hidden-0')).toHaveLength(3);
    expect(f.filter((x) => x.to.k === 'pile' && x.to.id === 'hidden-1')).toHaveLength(3);
    expect(f.filter((x) => x.to.k === 'card' && x.to.fallback.k === 'pile' && x.to.fallback.id === 'table-0').map((x) => x.card)).toEqual(['3H', '6S', 'TD']);
    expect(f.filter((x) => x.to.k === 'seat' && x.to.seat === 0).map((x) => x.card)).toEqual(['4C', '8D', 'QS']);
    expect(f.filter((x) => x.to.k === 'seat' && x.to.seat === 1).every((x) => x.card === null)).toBe(true);
    expect(f.every((x) => x.from.k === 'deck')).toBe(true);
    const delays = f.map((x) => x.delay);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
  });
  it('kesken pelin avattu paskahousu (pino ei tyhjä tai kädet eri kokoiset) ei jaa uudelleen', () => {
    const mid = view([3, 2], [{ id: 'pile', label: '', cards: ['5C'], count: 1 }]);
    expect(initialDealFlights(mid, 'paskahousu', 0)).toEqual([]);
  });
  it('yli kahdeksan kortin käsi: jokainen kortti lentää (ei valmiiksi kädessä)', () => {
    const v = view([11, 11]);
    (v.players[0] as { hand?: string[] }).hand = ['2C', '3C', '4C', '5C', '6C', '7C', '8C', '9C', 'TC', 'JC', 'QC'];
    const f = initialDealFlights(v, 'ramina', 0);
    expect(f.filter((x) => x.to.k === 'seat' && x.to.seat === 0)).toHaveLength(11);
    expect(f.filter((x) => x.to.k === 'seat' && x.to.seat === 1)).toHaveLength(11);
  });
});
