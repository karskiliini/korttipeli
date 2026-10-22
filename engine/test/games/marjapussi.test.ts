import { describe, expect, it } from 'vitest';
import { IllegalMoveError } from '../../src/core/types.ts';
import { runStandardPlayouts } from '../../src/core/testing.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { marjapussi, marjapussiConfigSchema, rankValue } from '../../src/games/marjapussi.ts';
import type { MarjapussiConfig, MarjapussiMove, MarjapussiState } from '../../src/games/marjapussi.ts';

const cfg = (over: Partial<MarjapussiConfig> = {}): MarjapussiConfig => resolveConfig(marjapussiConfigSchema, over);
const play = (c: string): MarjapussiMove => ({ type: 'play', cards: [c] });

/** Käsin rakennettu tila: oletuksena aloittaja 0 on vuorossa, ei valttia, ei ilmoitusoikeutta. */
function mk(over: Partial<Omit<MarjapussiState, 'config'>> & { n?: number; config?: Partial<MarjapussiConfig> } = {}): MarjapussiState {
  const n = over.n ?? 4;
  const base = marjapussi.init(cfg(over.config ?? {}), n, 1);
  const { n: _n, config: _c, ...rest } = over;
  void _n; void _c;
  return {
    ...base,
    leader: 0,
    turn: 0,
    dealLeader: 0,
    stage: 'lead',
    acted: true,
    plays: [],
    trump: null,
    mustLead: null,
    declared: [],
    taken: Array.from({ length: base.numTeams }, () => []),
    tricksWon: Array(base.numTeams).fill(0),
    lastTrickTeam: null,
    ...rest,
  };
}

const legalPlays = (s: MarjapussiState, p: number) =>
  marjapussi.legalMoves(s, p).filter((m) => m.type === 'play').map((m) => m.cards![0]);
const ok = (s: MarjapussiState, p: number, m: MarjapussiMove) => marjapussi.apply(s, p, m).state;
const bad = (s: MarjapussiState, p: number, m: MarjapussiMove) =>
  expect(() => marjapussi.apply(s, p, m)).toThrow(IllegalMoveError);

describe('tikkitapahtuma', () => {
  it('trick-tapahtuma sisältää voittajan, tiimin ja kortit (4 ja 3 pelaajaa)', () => {
    let s = mk({ hands: [['AD'], ['6D'], ['7D'], ['8D']] });
    let last: ReturnType<typeof marjapussi.apply> | undefined;
    for (const [p, c] of [[0, 'AD'], [1, '6D'], [2, '7D'], [3, '8D']] as const) {
      last = marjapussi.apply(s, p, play(c));
      s = last.state;
    }
    const ev = last!.events.find((e) => e.type === 'trick')!;
    expect(ev.winner).toBe(0);
    expect(ev.team).toBe(0);
    expect(ev.cards).toEqual(['AD', '6D', '7D', '8D']);

    let s3 = mk({ n: 3, hands: [['6D'], ['7D'], ['AD']] });
    let last3: ReturnType<typeof marjapussi.apply> | undefined;
    for (const [p, c] of [[0, '6D'], [1, '7D'], [2, 'AD']] as const) {
      last3 = marjapussi.apply(s3, p, play(c));
      s3 = last3.state;
    }
    const ev3 = last3!.events.find((e) => e.type === 'trick')!;
    expect(ev3.winner).toBe(2);
    expect(ev3.team).toBe(2);
  });
});

describe('satunnaispelit', () => {
  it('oletusasetukset 3 ja 4 pelaajaa', () => {
    runStandardPlayouts(marjapussi, cfg({ maxDeals: 6 }), [3, 4], 8);
  });
  it('ilman jakorajaa päättyy', () => {
    runStandardPlayouts(marjapussi, cfg(), [4], 3, { maxMoves: 100000 });
  });
  it('32 kortin pakka', () => {
    runStandardPlayouts(marjapussi, cfg({ deck: 32, maxDeals: 5 }), [3, 4], 6);
  });
  it('silmäpisteet', () => {
    runStandardPlayouts(marjapussi, cfg({ winBy: 'eyes', maxDeals: 5 }), [3, 4], 6);
  });
  it('valtin ilmoittaja ei pakotettu valttiin', () => {
    runStandardPlayouts(marjapussi, cfg({ mustLeadTrump: false, maxDeals: 5 }), [3, 4], 6);
  });
});

describe('pakka ja jako', () => {
  it('pakan koko ja voimajärjestys', () => {
    expect(marjapussi.fullDeck(cfg(), 4)).toHaveLength(36);
    expect(marjapussi.fullDeck(cfg({ deck: 32 }), 4)).toHaveLength(32);
    expect(marjapussi.fullDeck(cfg(), 4).some((c) => c[0] === '5')).toBe(false);
    const order = ['AC', 'TC', 'KC', 'QC', 'JC', '9C', '8C', '7C', '6C'].map(rankValue);
    expect([...order].sort((a, b) => b - a)).toEqual(order);
  });
  it('kaikki jaetaan tasan, 4 pelaajaa', () => {
    const s = marjapussi.init(cfg(), 4, 5);
    expect(s.hands.map((h) => h.length)).toEqual([9, 9, 9, 9]);
    expect(s.devil).toHaveLength(0);
    expect(marjapussi.init(cfg({ deck: 32 }), 4, 5).hands.map((h) => h.length)).toEqual([8, 8, 8, 8]);
  });
  it('3 pelaajaa: pirunpakka 3 korttia (32 kortilla 2)', () => {
    const s = marjapussi.init(cfg(), 3, 5);
    expect(s.hands.map((h) => h.length)).toEqual([11, 11, 11]);
    expect(s.devil).toHaveLength(3);
    const t = marjapussi.init(cfg({ deck: 32 }), 3, 5);
    expect(t.hands.map((h) => h.length)).toEqual([10, 10, 10]);
    expect(t.devil).toHaveLength(2);
  });
  it('ensimmäisen jaon aloittaa ♣A:n haltija', () => {
    for (let seed = 1; seed < 15; seed++) {
      const s = marjapussi.init(cfg(), 4, seed);
      expect(s.hands[s.leader]).toContain('AC');
      expect(s.turn).toBe(s.leader);
    }
  });
  it('pelaajamäärä 2 tai 5 hylätään', () => {
    expect(() => marjapussi.init(cfg(), 2, 1)).toThrow();
    expect(() => marjapussi.init(cfg(), 5, 1)).toThrow();
  });
  it('seuraavan jaon aloittaja on edellisen aloittajan seuraaja', () => {
    let s = mk({ hands: [['AC'], ['6C'], ['7C'], ['8C']], dealLeader: 2, leader: 2, turn: 2, scores: [0, 0] });
    s = { ...s, hands: [['6C'], ['7C'], ['AC'], ['8C']] };
    for (const [p, c] of [[2, 'AC'], [3, '8C'], [0, '6C'], [1, '7C']] as const) s = ok(s, p, play(c));
    expect(s.phase).toBe('playing');
    expect(s.dealNo).toBe(2);
    expect(s.dealLeader).toBe(3);
    expect(s.turn).toBe(3);
    expect(s.hands.map((h) => h.length)).toEqual([9, 9, 9, 9]);
  });
});

describe('aloituspakot ennen valttia', () => {
  it('ässäpakko', () => {
    const s = mk({ hands: [['AH', 'AS', 'KD', '6S'], ['6C'], ['7C'], ['8C']] });
    expect(new Set(legalPlays(s, 0))).toEqual(new Set(['AH', 'AS']));
    bad(s, 0, play('KD'));
    bad(s, 0, play('6S'));
    ok(s, 0, play('AH'));
  });
  it('patapakko jos ei ässää', () => {
    const s = mk({ hands: [['9S', 'KD', '6S', '7H'], ['6C'], ['7C'], ['8C']] });
    expect(new Set(legalPlays(s, 0))).toEqual(new Set(['9S', '6S']));
    bad(s, 0, play('KD'));
    ok(s, 0, play('6S'));
  });
  it('vapaa aloitus jos ei ässää eikä pataa', () => {
    const s = mk({ hands: [['9D', 'KD', '7H'], ['6C'], ['7C'], ['8C']] });
    expect(legalPlays(s, 0)).toHaveLength(3);
  });
  it('valtin jälkeen ässä- ja patapakko lakkaavat', () => {
    const s = mk({ trump: 'H', hands: [['AD', 'KD', '6S'], ['6C'], ['7C'], ['8C']] });
    expect(legalPlays(s, 0)).toHaveLength(3);
  });
  it('vuorossa vain yksi pelaaja, muilla ei siirtoja', () => {
    const s = mk({ hands: [['AD'], ['6C'], ['7C'], ['8C']] });
    expect(marjapussi.activePlayers(s)).toEqual([0]);
    expect(marjapussi.legalMoves(s, 1)).toEqual([]);
    bad(s, 1, play('6C'));
  });
});

describe('tikkipakot', () => {
  const tr = (hand: string[], plays: [number, string][], trump: 'H' | null = null) =>
    mk({
      trump,
      stage: 'play',
      leader: 0,
      turn: plays.length % 4,
      plays: plays.map(([player, card]) => ({ player, card })),
      hands: [[], hand, hand, hand],
    });
  it('maantunnustus', () => {
    const s = tr(['9D', '7D', 'AH'], [[0, 'KD']]);
    expect(new Set(legalPlays(s, 1))).toEqual(new Set(['7D', '9D']));
    bad(s, 1, play('AH'));
  });
  it('ylimenopakko: korkeampi samaa maata on pakko lyödä', () => {
    const s = tr(['9D', 'TD', '6D', 'AH'], [[0, 'KD']]);
    expect(new Set(legalPlays(s, 1))).toEqual(new Set(['TD']));
    bad(s, 1, play('9D'));
    ok(s, 1, play('TD'));
  });
  it('ylimenopakko: jos ei voi ylittää, mikä tahansa maata', () => {
    const s = tr(['9D', '6D', 'AH'], [[0, 'KD']]);
    expect(new Set(legalPlays(s, 1))).toEqual(new Set(['9D', '6D']));
  });
  it('ylimenopakko koskee myös kun pari johtaa', () => {
    const s = tr(['AD', '6D'], [[0, 'KD'], [1, '7D']]);
    // pelaaja 2 on KD:n parin vastapuoli; ylitettävä KD (ässä ainoa)
    expect(legalPlays(s, 2)).toEqual(['AD']);
  });
  it('valttipakko: ellei maata, on lyötävä valttia', () => {
    const s = tr(['9H', '6H', 'AC'], [[0, 'KD']], 'H');
    expect(new Set(legalPlays(s, 1))).toEqual(new Set(['9H', '6H']));
    bad(s, 1, play('AC'));
  });
  it('ylivaltitus pakollinen jos voi', () => {
    const s = tr(['9H', 'KH', 'AC'], [[0, 'KD'], [1, '7H']].map(([a, b]) => [a, b] as [number, string]), 'H');
    s.turn = 2;
    expect(new Set(legalPlays(s, 2))).toEqual(new Set(['9H', 'KH']));
    const t = tr(['6H', 'AC'], [[0, 'KD'], [1, '7H']], 'H');
    t.turn = 2;
    expect(legalPlays(t, 2)).toEqual(['6H']);
    const u = tr(['6H', '9H'], [[0, 'KD'], [1, '8H']], 'H');
    u.turn = 2;
    expect(legalPlays(u, 2)).toEqual(['9H']);
  });
  it('valtitetussa tikissä maata tunnustava ei joudu ylittämään', () => {
    const s = mk({
      trump: 'H', stage: 'play', turn: 2,
      plays: [{ player: 0, card: 'KD' }, { player: 1, card: '7H' }],
      hands: [[], [], ['AD', '6D', 'AC'], []],
    });
    expect(new Set(legalPlays(s, 2))).toEqual(new Set(['AD', '6D']));
  });
  it('ei maata eikä valttia: mikä tahansa kortti', () => {
    const s = tr(['AC', '6S'], [[0, 'KD']], 'H');
    expect(new Set(legalPlays(s, 1))).toEqual(new Set(['AC', '6S']));
  });
  it('valttia aloitettaessa pätee ylimenopakko valtilla', () => {
    const s = tr(['9H', 'KH', '6H'], [[0, 'QH']], 'H');
    expect(legalPlays(s, 1)).toEqual(['KH']);
  });
  it('ennen valttia ei valttipakkoa', () => {
    const s = tr(['9H', '6S'], [[0, 'KD']]);
    expect(legalPlays(s, 1)).toHaveLength(2);
  });
  it('tikin voittaa korkein aloitusmaan kortti, valtti voittaa kaiken, voittaja aloittaa', () => {
    let s = mk({ hands: [['AD'], ['TD'], ['6D'], ['KD']], trump: null });
    for (const [p, c] of [[0, 'AD'], [1, 'TD'], [2, '6D'], [3, 'KD']] as const) s = ok(s, p, play(c));
    // viimeinen tikki mutta peli jatkuu uudella jaolla: voittaja 0 (ässä > 10), tikki kirjattu
    expect(s.dealNo).toBe(2);
    let t = mk({ trump: 'H', hands: [['AD', '6S'], ['6H', '7C'], ['9D', '7S'], ['KD', '8S']] });
    t = ok(t, 0, play('AD'));
    t = ok(t, 1, play('6H'));
    t = ok(t, 2, play('9D'));
    t = ok(t, 3, play('KD'));
    expect(t.leader).toBe(1);
    expect(t.turn).toBe(1);
    expect(t.stage).toBe('lead');
    expect(t.tricksWon).toEqual([0, 1]);
    expect(t.taken[1]).toHaveLength(4);
  });
});

describe('ilmoitukset', () => {
  const won = (over: Partial<Omit<MarjapussiState, 'config'>> & { config?: Partial<MarjapussiConfig> }) =>
    mk({ acted: false, stage: 'lead', ...over });
  it('ensimmäinen aloittaja ei voi ilmoittaa', () => {
    const s = marjapussi.init(cfg(), 4, 1);
    expect(marjapussi.legalMoves(s, s.turn).every((m) => m.type === 'play')).toBe(true);
    bad({ ...s, hands: [['KH', 'QH', '6C'], [], [], []], turn: 0 }, 0, { type: 'declare', suit: 'H' });
  });
  it('tikin voittaja voi ilmoittaa K+Q-parin valtiksi (2 p)', () => {
    const s = won({ hands: [['KH', 'QH', '6C', '7C'], [], [], []] });
    const m = marjapussi.legalMoves(s, 0).filter((x) => x.type === 'declare');
    expect(m).toEqual([{ type: 'declare', suit: 'H' }]);
    const t = ok(s, 0, { type: 'declare', suit: 'H' });
    expect(t.trump).toBe('H');
    expect(t.declared).toEqual([{ suit: 'H', team: 0, by: 0, kind: 'trump' }]);
    // vain yksi ilmoitus per vuoro
    expect(marjapussi.legalMoves(t, 0).every((x) => x.type === 'play')).toBe(true);
    bad(t, 0, { type: 'declare', suit: 'D' });
  });
  it('ilmoitus vaatii sekä K:n että Q:n', () => {
    const s = won({ hands: [['KH', 'QD', '6C'], [], [], []] });
    bad(s, 0, { type: 'declare', suit: 'H' });
    expect(marjapussi.legalMoves(s, 0).some((x) => x.type === 'declare')).toBe(false);
  });
  it('valtin ilmoittajan on aloitettava valtilla (mustLeadTrump)', () => {
    const s = won({ hands: [['KH', 'QH', '6C', 'AD'], [], [], []] });
    const t = ok(s, 0, { type: 'declare', suit: 'H' });
    expect(new Set(legalPlays(t, 0))).toEqual(new Set(['KH', 'QH']));
    bad(t, 0, play('AD'));
    const u = ok(won({ config: { mustLeadTrump: false }, hands: [['KH', 'QH', '6C', 'AD'], [], [], []] }), 0, { type: 'declare', suit: 'H' });
    expect(legalPlays(u, 0)).toHaveLength(4);
  });
  it('valtin jälkeen ilmoitus on pikkuvaltti (1 p) ja sen maata on ajettava', () => {
    const s = won({ trump: 'H', declared: [{ suit: 'H', team: 1, by: 1, kind: 'trump' }], hands: [['KD', 'QD', '6C', 'AS'], [], [], []] });
    const t = ok(s, 0, { type: 'declare', suit: 'D' });
    expect(t.declared[1]).toEqual({ suit: 'D', team: 0, by: 0, kind: 'small' });
    expect(t.trump).toBe('H');
    expect(new Set(legalPlays(t, 0))).toEqual(new Set(['KD', 'QD']));
    bad(t, 0, play('6C'));
  });
  it('sama maa voidaan ilmoittaa vain kerran', () => {
    const s = won({ trump: 'H', declared: [{ suit: 'D', team: 1, by: 1, kind: 'small' }], hands: [['KD', 'QD', '6C'], [], [], []] });
    bad(s, 0, { type: 'declare', suit: 'D' });
  });
  it('aloituskortin pelaamisen jälkeen ilmoitus ei ole enää mahdollinen', () => {
    const s = won({ trump: 'H', hands: [['KD', 'QD', '6C'], ['6D'], [], []] });
    const t = ok(s, 0, play('6C'));
    expect(t.stage).toBe('play');
    expect(marjapussi.legalMoves(t, 0)).toEqual([]);
  });
});

describe('kysely (4 pelaajaa)', () => {
  const base = (hands: string[][], over: Partial<MarjapussiState> = {}) => mk({ acted: false, hands, ...over });
  it('kokonainen: pari vastaa maalla ja ilmoitus on joukkueen valtti', () => {
    let s = base([['6C', '7C'], ['9D'], ['KS', 'QS', 'AD', '6D'], ['8D']]);
    s = ok(s, 0, { type: 'ask', kind: 'whole' });
    expect(s.stage).toBe('answer');
    expect(marjapussi.activePlayers(s)).toEqual([2]);
    expect(marjapussi.legalMoves(s, 0)).toEqual([]);
    expect(marjapussi.legalMoves(s, 2)).toEqual([{ type: 'answer', suit: 'S' }]);
    bad(s, 2, { type: 'answer', suit: null });
    s = ok(s, 2, { type: 'answer', suit: 'S' });
    expect(s.trump).toBe('S');
    expect(s.declared).toEqual([{ suit: 'S', team: 0, by: 2, kind: 'trump' }]);
    expect(s.stage).toBe('lead');
    expect(s.turn).toBe(0);
    expect(s.acted).toBe(true);
  });
  it('kokonainen: ei-vastaus on ainoa jos ei paria', () => {
    let s = base([['6C', '7C'], ['9D'], ['KS', 'QD', 'AD'], ['8D']]);
    s = ok(s, 0, { type: 'ask', kind: 'whole' });
    expect(marjapussi.legalMoves(s, 2)).toEqual([{ type: 'answer', suit: null }]);
    s = ok(s, 2, { type: 'answer', suit: null });
    expect(s.trump).toBeNull();
    expect(s.declared).toEqual([]);
    expect(s.turn).toBe(0);
  });
  it('puolikas: aloittajalla toinen puoli, pari vahvistaa toisen', () => {
    let s = base([['KH', '7C'], ['9D'], ['QH', 'AD'], ['8D']]);
    const asks = marjapussi.legalMoves(s, 0).filter((m) => m.type === 'ask');
    expect(asks).toContainEqual({ type: 'ask', kind: 'half', suit: 'H' });
    expect(asks).toContainEqual({ type: 'ask', kind: 'whole' });
    s = ok(s, 0, { type: 'ask', kind: 'half', suit: 'H' });
    expect(marjapussi.legalMoves(s, 2)).toEqual([{ type: 'answer', suit: 'H' }]);
    s = ok(s, 2, { type: 'answer', suit: 'H' });
    expect(s.trump).toBe('H');
    expect(s.declared[0].team).toBe(0);
  });
  it('puolikas: kieltävä vastaus; puolikasta ei voi kysyä jos ei toista puolta', () => {
    let s = base([['KH', '7C'], ['9D'], ['AD', '6D'], ['8D']]);
    bad(s, 0, { type: 'ask', kind: 'half', suit: 'D' });
    s = ok(s, 0, { type: 'ask', kind: 'half', suit: 'H' });
    expect(marjapussi.legalMoves(s, 2)).toEqual([{ type: 'answer', suit: null }]);
  });
  it('valtin jälkeen kysely tuottaa pikkuvaltin', () => {
    let s = base([['6C'], ['9D'], ['KS', 'QS'], ['8D']], { trump: 'H' });
    s = ok(ok(s, 0, { type: 'ask', kind: 'whole' }), 2, { type: 'answer', suit: 'S' });
    expect(s.declared[0].kind).toBe('small');
    expect(s.mustLead).toBe('S');
  });
  it('kysely vain kerran vuorossa ja vain nelinpelissä', () => {
    let s = base([['6C', '7C'], ['9D'], ['AD'], ['8D']]);
    s = ok(ok(s, 0, { type: 'ask', kind: 'whole' }), 2, { type: 'answer', suit: null });
    bad(s, 0, { type: 'ask', kind: 'whole' });
    const t = mk({ n: 3, acted: false, hands: [['6C', 'KH'], ['9D'], ['AD']] });
    expect(marjapussi.legalMoves(t, 0).some((m) => m.type === 'ask')).toBe(false);
    bad(t, 0, { type: 'ask', kind: 'whole' });
  });
  it('vastausta ei voi antaa ilman kyselyä', () => {
    const s = base([['6C'], ['9D'], ['KS', 'QS'], ['8D']]);
    bad(s, 2, { type: 'answer', suit: 'S' });
    bad(s, 0, { type: 'answer', suit: null });
  });
});

describe('jaon pisteytys', () => {
  /** Viimeinen tikki: pelaaja 0 (joukkue 0) voittaa ässällä. */
  const finalTrick = (over: Partial<Omit<MarjapussiState, 'config'>> & { config?: Partial<MarjapussiConfig> }) => {
    let s = mk({ hands: [['AD'], ['6D'], ['7D'], ['8D']], scores: [0, 0], ...over });
    const events: { type: string; [k: string]: unknown }[] = [];
    for (const [p, c] of [[0, 'AD'], [1, '6D'], [2, '7D'], [3, '8D']] as const) {
      const r = marjapussi.apply(s, p, play(c));
      s = r.state;
      events.push(...r.events);
    }
    return { s, end: events.find((e) => e.type === 'deal_end') as unknown as { points: number[]; mats: number[]; eyes: number[]; porvoo: number[]; scores: number[] } };
  };
  it('valtti 2 + pikkuvaltit 1 + voitto 1 + viimeinen tikki 1', () => {
    const { s, end } = finalTrick({
      declared: [
        { suit: 'H', team: 0, by: 0, kind: 'trump' },
        { suit: 'D', team: 0, by: 2, kind: 'small' },
        { suit: 'C', team: 1, by: 1, kind: 'small' },
      ],
      trump: 'H',
      tricksWon: [2, 1],
      taken: [['AC', 'TC', '6C', '7C'], ['AS', '6S', '7S', '8S']],
    });
    // joukkue 0: valtti 2 + pikku 1 + voitto (matit 2+ässä viimeisessä = 3 vs 1) 1 + viimeinen 1 = 5
    expect(end.points).toEqual([5, 1]);
    expect(end.mats).toEqual([3, 1]);
    expect(s.scores).toEqual([5, 1]);
  });
  it('matit ratkaisevat vaikka silmät olisivat toisella', () => {
    const { end } = finalTrick({
      tricksWon: [1, 1],
      taken: [['TC', '6C', '7C', '8C'], ['KS', 'QS', 'KH', 'QH']],
    });
    expect(end.mats).toEqual([2, 0]);
    expect(end.points).toEqual([2, 0]); // voitto + viimeinen tikki
  });
  it('matit tasan -> silmät ratkaisevat (K4 Q3 J2 A1)', () => {
    const { end } = finalTrick({
      tricksWon: [1, 1],
      taken: [['TC', '6C', '7C', '8C'], ['TS', 'KS', 'QS', 'JS']],
    });
    // joukkue 0: matit TC + AD = 2, silmät A 1; joukkue 1: matit 1 -> ei tasan; rakennetaan tasan alla
    expect(end.mats).toEqual([2, 1]);
    const t = finalTrick({
      tricksWon: [1, 1],
      taken: [['TC', '6C', '7C', '8C'], ['TS', 'AS', 'KS', 'QS']],
    });
    expect(t.end.mats).toEqual([2, 2]);
    expect(t.end.eyes).toEqual([1, 8]);
    expect(t.end.points).toEqual([1, 1]); // viimeinen tikki 0:lle, voitto silmillä 1:lle
  });
  it('matit ja silmät tasan -> voittopiste pakkaan', () => {
    // 0: AC + AD (viimeinen) = 2 mattia, silmät 1+1 = 2; 1: TS + AS = 2 mattia, silmät 1 -> ei tasan
    // tehdään tasan: 0: AC + AD, 1: TS + TH; silmät 0: 2, 1: 0 -> ei tasan, joten lisätään silmiä
    const { end } = finalTrick({
      tricksWon: [1, 1],
      taken: [['AC', 'KC', '7C', '8C'], ['TS', 'TH', 'QS', '7S']],
    });
    // 0: matit 2 (AC, AD), silmät 1+4+1 = 6; 1: matit 2, silmät 3 -> silmät ratkaisevat
    expect(end.mats).toEqual([2, 2]);
    expect(end.eyes).toEqual([6, 3]);
    expect(end.points).toEqual([2, 0]);
    const t = finalTrick({
      tricksWon: [1, 1],
      taken: [['AC', 'QC', 'JC', '8C'], ['TS', 'TH', 'KS', '7S']],
    });
    // 0: silmät 1+3+2+1 = 7, 1: 4 -> 0 voittaa; muokataan tasaan: 1:lle K+Q
    expect(t.end.eyes).toEqual([7, 4]);
    const u = finalTrick({
      tricksWon: [1, 1],
      taken: [['AC', 'QC', 'JC', '8C'], ['TS', 'TH', 'KS', 'QH']],
    });
    expect(u.end.eyes).toEqual([7, 7]);
    expect(u.end.mats).toEqual([2, 2]);
    expect(u.end.points).toEqual([1, 0]); // vain viimeinen tikki, voittopiste pakkaan
  });
  it('silmät-asetus: eniten silmiä saa pisteen', () => {
    const { end } = finalTrick({
      config: { winBy: 'eyes' },
      tricksWon: [1, 1],
      taken: [['TC', 'AC', '7C', '8C'], ['KS', 'QS', 'KH', 'QH']],
    });
    expect(end.eyes).toEqual([1 + 1, 14]);
    expect(end.points).toEqual([1, 1]);
  });
  it('tasasilmät silmät-asetuksella: ei voittopistettä', () => {
    const { end } = finalTrick({
      config: { winBy: 'eyes' },
      tricksWon: [1, 1],
      taken: [['KC', '6C', '7C', '8C'], ['KS', '6S', '7S', '8S']],
    });
    expect(end.eyes).toEqual([5, 4]);
    const t = finalTrick({
      config: { winBy: 'eyes' },
      tricksWon: [1, 1],
      taken: [['KC', 'QC', '7C', '8C'], ['KS', 'JS', 'QH', 'JH']],
    });
    expect(t.end.eyes).toEqual([1 + 7, 4 + 2 + 3 + 2]);
    const u = finalTrick({
      config: { winBy: 'eyes' },
      tricksWon: [1, 1],
      taken: [['KC', '6C', '7C', '8C'], ['KS', 'AS', '7S', '8S']],
    });
    expect(u.end.eyes).toEqual([5, 5]);
    expect(u.end.points).toEqual([1, 0]); // vain viimeinen tikki
  });
  it('tasan 12 voittaa', () => {
    const { s } = finalTrick({ tricksWon: [1, 1], scores: [10, 3], taken: [['TC', '6C', '7C', '8C'], ['KS', '6S', '7S', '8S']] });
    // 0: voitto 1 + viimeinen 1 = 2 -> 12
    expect(s.phase).toBe('finished');
    expect(s.result?.winners).toEqual([0, 2]);
    expect(s.result?.losers).toEqual([1, 3]);
    expect(s.result?.scores).toEqual([12, 3, 12, 3]);
    expect(marjapussi.activePlayers(s)).toEqual([]);
    expect(marjapussi.legalMoves(s, 0)).toEqual([]);
    bad(s, 0, play('AD'));
  });
  it('yli 12 putoaa 7:ään', () => {
    const { s } = finalTrick({ tricksWon: [1, 1], scores: [11, 3], taken: [['TC', '6C', '7C', '8C'], ['KS', '6S', '7S', '8S']] });
    expect(s.phase).toBe('playing');
    expect(s.scores).toEqual([7, 3]);
  });
  it('ilman tikkejä jäänyt joukkue putoaa Porvooseen (0)', () => {
    const { s, end } = finalTrick({
      tricksWon: [1, 0],
      scores: [3, 9],
      taken: [['TC', '6C', '7C', '8C'], []],
      declared: [{ suit: 'H', team: 1, by: 1, kind: 'trump' }],
      trump: 'H',
    });
    expect(end.porvoo).toEqual([1]);
    expect(s.scores).toEqual([5, 0]);
  });
  it('3 pelaajaa: jokainen yksin, voitto kolmesta', () => {
    let s = mk({ n: 3, hands: [['AD'], ['6D'], ['7D']], scores: [10, 5, 5], tricksWon: [1, 1, 0], taken: [['TC', '6C', '7C'], ['KS', '6S', '7S'], ['QS', 'JS', '9S']] });
    for (const [p, c] of [[0, 'AD'], [1, '6D'], [2, '7D']] as const) s = ok(s, p, play(c));
    expect(s.phase).toBe('finished');
    expect(s.result?.winners).toEqual([0]);
    expect(s.result?.scores).toEqual([12, 5, 0]);
    expect(s.result?.losers).toEqual([1, 2]);
  });
  it('maxDeals: eniten pisteitä saanut voittaa jakorajalla', () => {
    let s = mk({ config: { maxDeals: 1 }, hands: [['AD'], ['6D'], ['7D'], ['8D']], scores: [4, 3], tricksWon: [1, 1], taken: [['TC', '6C', '7C', '8C'], ['KS', '6S', '7S', '8S']], dealNo: 1 });
    for (const [p, c] of [[0, 'AD'], [1, '6D'], [2, '7D'], [3, '8D']] as const) s = ok(s, p, play(c));
    expect(s.phase).toBe('finished');
    expect(s.result?.winners).toEqual([0, 2]);
  });
  it('3 pelaajaa: pirunpakka ei kuulu kenellekään, paljastuu jaon lopussa', () => {
    let s = mk({ n: 3, hands: [['AD'], ['6D'], ['7D']], devil: ['6S', '7S', '8S'], scores: [0, 0, 0], tricksWon: [1, 1, 1], taken: [[], [], []] });
    const evs = [];
    for (const [p, c] of [[0, 'AD'], [1, '6D'], [2, '7D']] as const) {
      const r = marjapussi.apply(s, p, play(c));
      s = r.state;
      evs.push(...r.events);
    }
    expect((evs.find((e) => e.type === 'deal_end') as unknown as { devil: string[] }).devil).toEqual(['6S', '7S', '8S']);
  });
});

describe('näkymä', () => {
  it('piilotieto ei vuoda', () => {
    const s = marjapussi.init(cfg(), 3, 9);
    const v = marjapussi.view(s, 1);
    expect(v.players[1].hand).toEqual(expect.arrayContaining(s.hands[1]));
    expect(v.players[0].hand).toBeUndefined();
    expect(v.players[2].hand).toBeUndefined();
    expect(v.players[0].handCount).toBe(11);
    const devil = v.piles.find((p) => p.id === 'devil')!;
    expect(devil.cards).toEqual([]);
    expect(devil.count).toBe(3);
    expect(JSON.stringify(v)).not.toContain(s.devil[0]);
    expect(JSON.stringify(v)).not.toContain(s.rng.key);
    const sp = marjapussi.view(s, 'spectator');
    expect(sp.players.every((p) => p.hand === undefined)).toBe(true);
  });
  it('pöytä näkyy kaikille ja tapahtumat: kädet vain omistajalle', () => {
    let s = mk({ hands: [['AD'], ['6D'], ['7D'], ['8D']] });
    s = ok(s, 0, play('AD'));
    expect(marjapussi.view(s, 3).piles.find((p) => p.id === 'trick')!.cards).toEqual(['AD']);
    const init = marjapussi.init(cfg(), 4, 3);
    expect(marjapussi.view(init, 0).activePlayers).toEqual([init.turn]);
  });
  it('init-tapahtumat: käsi vain omistajalle (deal-tapahtuma)', () => {
    let s = mk({ hands: [['AD'], ['6D'], ['7D'], ['8D']], scores: [0, 0] });
    const evs = [];
    for (const [p, c] of [[0, 'AD'], [1, '6D'], [2, '7D'], [3, '8D']] as const) {
      const r = marjapussi.apply(s, p, play(c));
      s = r.state;
      evs.push(...r.events);
    }
    const hands = evs.filter((e) => e.type === 'hand');
    expect(hands).toHaveLength(4);
    for (const h of hands) expect(h.visibleTo).toEqual([h.player]);
  });
});
