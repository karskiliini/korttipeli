import { describe, it, expect } from 'vitest';
import { ristikontra as G } from '../../src/games/ristikontra.ts';
import type { RistikontraConfig, RistikontraState, RistikontraMove, WonTrick } from '../../src/games/ristikontra.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { canonicalJson } from '../../src/core/moves.ts';
import { playRandomGame } from '../../src/core/testing.ts';
import { IllegalMoveError } from '../../src/core/types.ts';
import type { Card } from '../../src/core/cards.ts';

const cfg = resolveConfig<RistikontraConfig>(G.configSchema, {});

function build(o: {
  hands: Card[][];
  deck?: Card[];
  trick?: { player: number; card: Card }[];
  turn: number;
  tricks?: WonTrick[];
}): RistikontraState {
  const s = G.init(cfg, 4, 1);
  return {
    ...s,
    hands: o.hands,
    deck: o.deck ?? [],
    trick: (o.trick ?? []).map((p) => ({ ...p, fromDeck: false })),
    turn: o.turn,
    tricks: o.tricks ?? [],
    streak: { rank: 0, count: 0 },
    redKingTried: false,
  };
}

const plays = (s: RistikontraState, p: number): Card[] =>
  G.legalMoves(s, p).flatMap((m) => (m.type === 'play' ? m.cards : []));
const tries = (s: RistikontraState, p: number): Card[] =>
  G.legalMoves(s, p).flatMap((m) => (m.type === 'tryRedKing' ? m.cards : []));

// Ensimmäinen punainen kurko (KH) on joukkueen 2 (paikka 1) ottopakassa.
const takenKH: WonTrick[] = [{ winner: 1, cards: ['KH', '2C', '3C', '4C'] }];
// Pakka tyhjä, jokaisella 3 korttia -> jäljellä 3 tikkiä (> 2): toinen punainen kurko kielletty.
const hands3 = (): Card[][] => [['5S', '6S', '7S'], ['KD', '8S', '9S'], ['5D', '6D', '7D'], ['8D', '9D', 'TD']];
// Jokaisella 2 korttia -> viimeiset kaksi tikkiä: sallittu.
const hands2 = (): Card[][] => [['5S', '6S'], ['KD', '8S'], ['5D', '6D'], ['8D', '9D']];

describe('ristikontra: toinen punainen kurko', () => {
  it('kielletty ennen kahta viimeistä tikkiä: ei play-siirtoa, mutta tryRedKing', () => {
    const s = build({ hands: hands3(), turn: 1, tricks: takenKH, trick: [{ player: 0, card: '5S' }] });
    expect(plays(s, 1)).toEqual(['8S', '9S']);
    expect(tries(s, 1)).toEqual(['KD']);
    expect(G.legalMoves(s, 1)).toContainEqual({ type: 'tryRedKing', cards: ['KD'] });
  });

  it('sallittu kahdella viimeisellä tikillä (ei tryRedKing-siirtoa)', () => {
    const s = build({ hands: hands2(), turn: 1, tricks: takenKH });
    expect(plays(s, 1)).toContain('KD');
    expect(tries(s, 1)).toEqual([]);
  });

  it('viimeinen tikki: sallittu', () => {
    const s = build({ hands: [['5S'], ['KD'], ['5D'], ['8D']], turn: 1, tricks: takenKH, trick: [{ player: 0, card: '5S' }] });
    expect(plays(s, 1)).toEqual(['KD']);
    expect(tries(s, 1)).toEqual([]);
  });

  it('kesken tikin: jo pelannut lasketaan vielä jäljellä olevaksi tikiksi', () => {
    // Kolmella pelaamattomalla 2 korttia, pelanneella 2 jäljellä (+1 käynnissä) -> 3 tikkiä > 2.
    const s = build({
      hands: [['5S', '6S'], ['KD', '8S'], ['5D', '6D'], ['8D', '9D']],
      turn: 1, tricks: takenKH, trick: [{ player: 0, card: '2D' }],
    });
    expect(plays(s, 1)).toEqual(['8S']);
    expect(tries(s, 1)).toEqual(['KD']);
  });

  it('kielletty myös kun pakkaa on jäljellä', () => {
    const s = build({
      hands: [['5S', '6S', '7S', '8S', '9S', 'TS'], ['KD', '8C', '9C', 'TC', 'JC', 'QC'], ['5D', '6D', '7D', '8D', '9D', 'TD'], ['2S', '3S', '4S', '5H', '6H', '7H']],
      deck: ['2H', '3H'], turn: 1, tricks: takenKH,
    });
    expect(plays(s, 1)).not.toContain('KD');
    expect(tries(s, 1)).toEqual(['KD']);
  });

  it('ensimmäinen punainen kurko on aina sallittu', () => {
    const s = build({ hands: hands3(), turn: 1 });
    expect(plays(s, 1)).toContain('KD');
    expect(tries(s, 1)).toEqual([]);
  });

  it('ensimmäinen punainen kurko käynnissä olevassa tikissä lasketaan pelatuksi', () => {
    const s = build({ hands: hands3(), turn: 1, trick: [{ player: 0, card: 'KH' }] });
    expect(plays(s, 1)).not.toContain('KD');
    expect(tries(s, 1)).toEqual(['KD']);
  });

  it('jos kielletty kurko on ainoa kortti eikä pakkaa, se pelataan (ei jumiudu)', () => {
    const s = build({ hands: [['5S', '6S', '7S'], ['KD'], ['5D', '6D', '7D'], ['8D', '9D', 'TD']], turn: 1, tricks: takenKH });
    expect(plays(s, 1)).toEqual(['KD']);
    expect(tries(s, 1)).toEqual([]);
  });

  it('ainoa kielletty kurko + pakka: pelaa pakasta -siirto säilyy, vuorossa on aina siirto', () => {
    const s = build({ hands: [['5S'], ['KD'], ['5D'], ['8D']], deck: ['2H'], turn: 1, tricks: takenKH });
    expect(plays(s, 1)).toEqual([]);
    expect(G.legalMoves(s, 1).map((m) => m.type).sort()).toEqual(['playFromDeck', 'tryRedKing']);
  });

  it('pakasta sokkona tuleva toinen punainen kurko sallitaan', () => {
    const s = build({ hands: hands3(), deck: ['KD'], turn: 1, tricks: takenKH });
    const r = G.apply(s, 1, { type: 'playFromDeck' });
    expect(r.state.trick[0].card).toBe('KD');
  });

  it('vuoron ulkopuolisella ei ole tryRedKing-siirtoa', () => {
    const s = build({ hands: hands3(), turn: 0, tricks: takenKH });
    expect(G.legalMoves(s, 1)).toEqual([]);
  });
});

describe('ristikontra: tryRedKing', () => {
  const base = (): RistikontraState => build({ hands: hands3(), turn: 1, tricks: takenKH, trick: [{ player: 0, card: '5S' }] });
  const mv: RistikontraMove = { type: 'tryRedKing', cards: ['KD'] };

  it('ei muuta pelitilaa (vain spämmiesto-lippu) ja vuoro pysyy', () => {
    const s = base();
    const r = G.apply(s, 1, mv);
    expect({ ...r.state, redKingTried: false }).toEqual(s);
    expect(r.state.redKingTried).toBe(true);
    expect(r.state.hands).toEqual(s.hands);
    expect(r.state.turn).toBe(1);
    expect(r.state.rng).toEqual(s.rng);
  });

  it('tuottaa julkisen redKingRejected-tapahtuman: paljastaa oikean kortin ja ottajan', () => {
    const r = G.apply(base(), 1, mv);
    expect(r.events).toEqual([
      { type: 'redKingRejected', player: 1, card: 'KD', revealed: { card: 'KH', seat: 1, team: 1 } },
    ]);
    expect(r.events[0].visibleTo).toBeUndefined();
  });

  it('paljastaa ottajan oikein myös ♦K:n ollessa pakassa ja ♥K kädessä', () => {
    const s = build({
      hands: [['5S', '6S', '7S'], ['KH', '8S', '9S'], ['5D', '6D', '7D'], ['8D', '9D', 'TD']],
      turn: 1, trick: [{ player: 0, card: '5S' }],
      tricks: [{ winner: 2, cards: ['2C', 'KD', '3C', '4C'] }],
    });
    const r = G.apply(s, 1, { type: 'tryRedKing', cards: ['KH'] });
    expect(r.events[0]).toMatchObject({ revealed: { card: 'KD', seat: 2, team: 0 } });
  });

  it('ottaja tuntematon, jos ensimmäinen kurko on vielä käynnissä olevassa tikissä', () => {
    const s = build({ hands: hands3(), turn: 1, trick: [{ player: 0, card: 'KH' }] });
    const r = G.apply(s, 1, mv);
    expect(r.events[0]).toMatchObject({ revealed: { card: 'KH', seat: null, team: null } });
  });

  it('kerran per vuoro: toinen yritys on laiton, eikä siirtoa tarjota', () => {
    const s1 = G.apply(base(), 1, mv).state;
    expect(tries(s1, 1)).toEqual([]);
    expect(() => G.apply(s1, 1, mv)).toThrow(IllegalMoveError);
    expect(plays(s1, 1)).toEqual(['8S', '9S']);
  });

  it('lippu nollautuu kun vuoro vaihtuu: seuraavalla kierroksella yritys on taas mahdollinen', () => {
    const s1 = G.apply(base(), 1, mv).state;
    const s2 = G.apply(s1, 1, { type: 'play', cards: ['8S'] }).state;
    expect(s2.redKingTried).toBe(false);
    expect(s2.turn).toBe(2);
    // Seuraava vuoro 1:lle vasta tikin jälkeen; rakenna tila uudelleen lipun kanssa ja pelaa tikki loppuun.
    let s = G.apply(s2, 2, { type: 'play', cards: ['5D'] }).state;
    s = G.apply(s, 3, { type: 'play', cards: ['8D'] }).state;
    expect(s.redKingTried).toBe(false);
  });

  it('laiton yritys: ei-kielletty kortti tai kortti ei kädessä', () => {
    const s = base();
    expect(() => G.apply(s, 1, { type: 'tryRedKing', cards: ['8S'] })).toThrow(IllegalMoveError);
    expect(() => G.apply(s, 1, { type: 'tryRedKing', cards: ['KH'] })).toThrow(IllegalMoveError);
    expect(() => G.apply(s, 0, mv)).toThrow(IllegalMoveError);
    expect(() => G.apply(s, 1, { type: 'play', cards: ['KD'] })).toThrow(IllegalMoveError);
  });

  it('replay on deterministinen (sama siirtolista, sama tila)', () => {
    const a = G.apply(G.apply(base(), 1, mv).state, 1, { type: 'play', cards: ['8S'] }).state;
    const b = G.apply(G.apply(base(), 1, mv).state, 1, { type: 'play', cards: ['8S'] }).state;
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });

  it('moveLabel suomeksi', () => {
    expect(G.moveLabel(mv)).toBe('Yritä pelata ruutu-kuningas');
  });

  it('ei piilotietovuotoa: näkymä ei näytä ottopakkaa eikä toisten käsiä', () => {
    const s = G.apply(base(), 1, mv).state;
    for (const viewer of [0, 1, 2, 3, 'spectator'] as const) {
      const v = G.view(s, viewer);
      for (const pile of v.piles.filter((p) => p.id.startsWith('won'))) expect(pile.cards).toEqual([]);
      expect(JSON.stringify(v)).not.toContain('KH');
      if (viewer !== 1) expect(JSON.stringify(v.players[1])).not.toContain('KD');
    }
    expect(G.view(s, 1).players[1].hand).toContain('KD');
  });
});

describe('ristikontra: satunnaispelit punaisella kurkolla', () => {
  it('yritysten suosiminen ei aiheuta silmukkaa ja invariantit pitävät; kielletty kurko ei tule tikkiin kädestä', () => {
    let attempts = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const r = playRandomGame(G, cfg, 4, seed, {
        choose: (moves, pick) => {
          const t = moves.find((m) => m.type === 'tryRedKing');
          if (t) {
            attempts++;
            return t;
          }
          return moves[pick(moves.length)];
        },
      });
      expect(r.state.phase).toBe('finished');
      // Vain kerran per vuoro: peräkkäisiä yrityksiä samalta pelaajalta ei ole.
      const ms = r.moves;
      for (let i = 1; i < ms.length; i++) {
        if (ms[i].move.type === 'tryRedKing') expect(ms[i - 1].move.type).not.toBe('tryRedKing');
      }
      // Replay-determinismi.
      let st = G.init(cfg, 4, seed);
      for (const { player, move } of ms) st = G.apply(st, player, move as RistikontraMove).state;
      expect(canonicalJson(st)).toBe(canonicalJson(r.state));
    }
    expect(attempts).toBeGreaterThan(0);
  });

  it('lailliset play-siirrot eivät koskaan tuota kahta punaista kurkoa ennen loppuikkunaa', () => {
    for (let seed = 1; seed <= 200; seed++) {
      let st = G.init(cfg, 4, seed);
      while (st.phase === 'playing') {
        const p = st.turn as number;
        const moves = G.legalMoves(st, p).filter((m) => m.type !== 'tryRedKing');
        const m = moves[(seed * 7 + st.tricks.length * 3 + st.trick.length) % moves.length];
        const before = st.tricks.length;
        const redBefore = [...st.tricks.flatMap((t) => t.cards), ...st.trick.map((t) => t.card)].filter((c) => c === 'KH' || c === 'KD').length;
        const next = G.apply(st, p, m).state;
        if (m.type === 'play' && redBefore >= 1 && (m.cards[0] === 'KH' || m.cards[0] === 'KD')) {
          // sallittu vain loppuikkunassa
          expect(st.deck.length).toBe(0);
          expect(Math.max(...st.hands.map((h, i) => h.length + (st.trick.some((t) => t.player === i) ? 1 : 0)))).toBeLessThanOrEqual(2);
        }
        void before;
        st = next;
      }
    }
  });
});
