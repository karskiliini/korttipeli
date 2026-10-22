import { describe, expect, it } from 'vitest';
import { ANIM, estimateStepMs } from '@korttipeli/protocol';
import type { GameEvent } from '@korttipeli/engine';
import { DISCARD_ANCHOR } from '../src/game/tableLayout.ts';
import { planBurn, uidsOf } from '../src/game/burnSequence.ts';
import type { BurnInput, BurnPileCard } from '../src/game/burnSequence.ts';

const pile = (cards: string[]): BurnPileCard[] => uidsOf(cards).map((uid, i) => ({ uid, card: cards[i] }));
const input = (events: GameEvent[], prevPile: BurnPileCard[], over: Partial<BurnInput> = {}): BurnInput => ({
  events, prevPile, playStartMs: 0, playEndMs: 1130, reducedMotion: false, game: 'paskahousu', ...over,
});

describe('planBurn: vaiheet ja järjestys', () => {
  const events: GameEvent[] = [
    { type: 'play', player: 1, cards: ['TD'] },
    { type: 'burn', player: 1, count: 3 },
    { type: 'draw', player: 1, count: 1 },
  ];

  it('kaato alkaa vasta kun lyönti on laskeutunut ja vaiheet ovat tiukasti peräkkäin', () => {
    const p = planBurn(input(events, pile(['4C', '5C'])))!;
    expect(p.showAt).toBe(1130);
    expect(p.gatherAt).toBe(1130 + ANIM.burn.showMs);
    expect(p.flipAt).toBe(p.gatherAt + ANIM.burn.gatherMs);
    expect(p.slideAt).toBe(p.flipAt + ANIM.burn.flipMs);
    expect(p.endAt).toBe(p.slideAt + ANIM.burn.slideMs);
    expect(p.drawNotBefore).toBe(p.endAt);
    expect(p.bannerText).toBe('burn');
    expect(p.sprite.to).toBe('offTable');
  });

  it('liukukohde on kaatopakan ankkuri riippumatta kaatajan paikasta', () => {
    const targets = [0, 1, 2, 3].map((player) => planBurn(input([{ type: 'play', player, cards: ['TD'] }, { type: 'burn', player, count: 3 }], pile(['4C'])))!.sprite.to);
    expect(new Set(targets)).toEqual(new Set(['offTable']));
    expect(DISCARD_ANCHOR).toBe('offTable');
    expect(planBurn(input(events, pile(['4C']), { reducedMotion: true }))!.sprite.to).toBe('offTable');
  });

  it('kaikki pinon kortit lähtevät kokoamisen alussa; lyöty kortti on mukana ja korostettu', () => {
    const p = planBurn(input(events, pile(['4C', '5C'])))!;
    expect(p.departures.map((d) => d.uid)).toEqual(['4C#0', '5C#0', 'TD#0']);
    expect(p.departures.every((d) => d.at === p.gatherAt)).toBe(true);
    expect(p.highlight).toEqual(['TD#0']);
  });

  it('ässä-kaato (bugi 15:50): korostus ässään, kaato vasta lyönnin jälkeen', () => {
    const p = planBurn(input([{ type: 'play', player: 1, cards: ['AS'] }, { type: 'burn', player: 1, count: 2 }], pile(['KC']), { playEndMs: 1130 }))!;
    expect(p.highlight).toEqual(['AS#0']);
    expect(p.showAt).toBeGreaterThanOrEqual(1130);
  });

  it('kaksi samaa pakassa: uid erottaa kortit', () => {
    const p = planBurn(input([{ type: 'play', player: 1, cards: ['TD'] }, { type: 'burn', player: 1, count: 2 }], pile(['TD']), { playEndMs: 500 }))!;
    expect(p.departures.map((d) => d.uid)).toEqual(['TD#0', 'TD#1']);
    expect(p.highlight).toEqual(['TD#1']);
  });

  it('neljä samaa korostaa neljä päällimmäistä samanarvoista korttia (eri lyönneistä)', () => {
    const p = planBurn(input([{ type: 'play', player: 1, cards: ['JD'] }, { type: 'burn', player: 1, count: 5 }], pile(['4C', 'JH', 'JS', 'JC'])))!;
    expect(p.highlight).toEqual(['JH#0', 'JS#0', 'JC#0', 'JD#0']);
  });

  it('usean kortin lyönti, joka täydentää neljän, korostaa kaikki neljä', () => {
    const p = planBurn(input([{ type: 'play', player: 1, cards: ['JC', 'JD'] }, { type: 'burn', player: 1, count: 4 }], pile(['JH', 'JS'])))!;
    expect(p.highlight).toEqual(['JH#0', 'JS#0', 'JC#0', 'JD#0']);
  });

  it('kaikki neljä yhdellä lyönnillä', () => {
    const p = planBurn(input([{ type: 'play', player: 1, cards: ['7C', '7D', '7H', '7S'] }, { type: 'burn', player: 1, count: 4 }], []))!;
    expect(p.highlight).toHaveLength(4);
  });

  it('kaksi kymppiä yhtä aikaa: molemmat korostetaan', () => {
    const p = planBurn(input([{ type: 'play', player: 1, cards: ['TC', 'TD'] }, { type: 'burn', player: 1, count: 3 }], pile(['3C'])))!;
    expect(p.highlight).toEqual(['TC#0', 'TD#0']);
  });

  it('pakasta paljastettu kortti kaataa: reveal+play on yksi kortti', () => {
    const p = planBurn(input([
      { type: 'reveal', player: 1, cards: ['TS'], fromDeck: true },
      { type: 'play', player: 1, cards: ['TS'] },
      { type: 'burn', player: 1, count: 2 },
      { type: 'draw', player: 1, count: 1 },
    ], pile(['5C'])))!;
    expect(p.departures.map((d) => d.uid)).toEqual(['5C#0', 'TS#0']);
    expect(p.highlight).toEqual(['TS#0']);
  });

  it('valepaska: hyväksytty kaato ei korosta kortteja eikä käännä (kortit jo nurin)', () => {
    const backs: BurnPileCard[] = [{ uid: 'back#0', card: null }, { uid: 'back#1', card: null }];
    const p = planBurn(input([{ type: 'accept', player: 2 }, { type: 'burn', player: 1, count: 2 }], backs, { playEndMs: 0 }))!;
    expect(p.highlight).toEqual([]);
    expect(p.sprite.faceDownAtStart).toBe(true);
    expect(p.flipMs).toBe(0);
    expect(p.endAt).toBe(ANIM.burn.showMs + ANIM.burn.gatherMs + ANIM.burn.slideMs);
  });

  it('ei kaatoa: null; Raminan burn on pistetapahtuma: null', () => {
    expect(planBurn(input([{ type: 'play', player: 1, cards: ['3C'] }], []))).toBeNull();
    expect(planBurn(input([{ type: 'burn', player: 1, lostScore: 3 }], [], { game: 'ramina' }))).toBeNull();
  });

  it('Reduce Motion säilyttää järjestyksen: näyttö, häivytys, ei kokoamista eikä kääntöä', () => {
    const p = planBurn(input(events, pile(['4C']), { reducedMotion: true }))!;
    expect(p.showAt).toBe(1130);
    expect(p.gatherAt).toBe(1130 + ANIM.reduced.burnShowMs);
    expect(p.flipAt).toBe(p.gatherAt);
    expect(p.slideAt).toBe(p.gatherAt);
    expect(p.endAt).toBe(p.gatherAt + ANIM.reduced.burnFadeMs);
  });

  it('kesto ei ylitä estimateStepMs-arviota (kaatoketju ilman nostoa)', () => {
    const p = planBurn(input(events.slice(0, 2), pile(['4C']), { playEndMs: 1130 }))!;
    const est = estimateStepMs(events.slice(0, 2), { game: 'paskahousu', numPlayers: 3 });
    expect(p.endAt + ANIM.stepGapMs).toBeLessThanOrEqual(est + 100);
  });
});
