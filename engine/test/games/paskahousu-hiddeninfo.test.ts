import { describe, it, expect } from 'vitest';
import type { Card } from '../../src/core/cards.ts';
import { standardDeck } from '../../src/core/cards.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { clientView, turnSeats } from '../../src/core/moves.ts';
import type { GameEvent } from '../../src/core/types.ts';
import { configSchema, paskahousu } from '../../src/games/paskahousu.ts';
import type { PaskahousuConfig, PaskahousuMove, PaskahousuState } from '../../src/games/paskahousu.ts';

// Piilotietotarkastus (tietoturva): kuvapuoli alas -pino (valepaska) ja piilokortit (ruotsalainen) eivät saa
// näkyä näkymissä, lailliset siirrot -listoissa, vuorotiedoissa eivätkä julkisissa tapahtumissa ennen paljastusta.
// Tarkistus tehdään yhden pakan peleillä, joissa korttitunnus on yksilöivä; kahden pakan peleissä tarkistetaan rakenne.

const cfg = (o: Partial<PaskahousuConfig>): PaskahousuConfig => resolveConfig<PaskahousuConfig>(configSchema, o);

function lcg(seed: number): (n: number) => number {
  let x = seed * 7919 + 1;
  return (n) => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 8) % n;
  };
}

/** Sisältääkö serialisoitu viesti kortin tunnuksen JSON-merkkijonona. */
const mentions = (v: unknown, c: Card): boolean => JSON.stringify(v).includes(`"${c}"`);

function liveHidden(s: PaskahousuState): Card[] {
  return s.hidden.flat().filter((c): c is Card => c !== null);
}

function viewers(s: PaskahousuState): (number | 'spectator')[] {
  return [...Array.from({ length: s.numPlayers }, (_, i) => i), 'spectator'];
}

/** Valitsee siirron: vuorossa olevan satunnainen siirto, vältetään tarpeetonta nostoa; valepaskassa epäillään välillä. */
function choose(s: PaskahousuState, pick: (n: number) => number): { seat: number; move: PaskahousuMove } {
  if (s.config.bluffMode === 'valepaska' && s.lastPlay !== null && pick(4) === 0) {
    const ch = paskahousu.activePlayers(s).find((p) => paskahousu.legalMoves(s, p).some((m) => m.type === 'challenge'));
    if (ch !== undefined) return { seat: ch, move: { type: 'challenge' } };
  }
  const moves = paskahousu.legalMoves(s, s.current);
  const nonPick = moves.filter((m) => m.type !== 'pickUp' && m.type !== 'ready');
  const pool = nonPick.length > 0 && pick(5) !== 0 ? nonPick : moves;
  return { seat: s.current, move: pool[pick(pool.length)] };
}

describe('paskahousu piilotieto: ruotsalainen (piilokortit)', () => {
  it('piilokortin tunnus ei näy kenenkään näkymässä, siirtolistassa, vuorotiedoissa eikä julkisissa tapahtumissa ennen lyöntiä', () => {
    let leaks = 0;
    let hiddenPlays = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let s = paskahousu.init(cfg({ faceDownTableCards: true }), 3, seed);
      const pick = lcg(seed);
      for (let guard = 0; s.phase !== 'finished' && guard < 3000; guard++) {
        const hidden = liveHidden(s);
        for (const viewer of viewers(s)) {
          const cv = clientView(paskahousu, s, viewer);
          for (const c of hidden) if (mentions(cv, c)) leaks++;
          // kädet vain omistajalle
          cv.players.forEach((p, i) => {
            if (viewer !== i && p.hand !== undefined) leaks++;
          });
        }
        for (const c of hidden) {
          if (mentions({ a: paskahousu.activePlayers(s), t: turnSeats(paskahousu, s) }, c)) leaks++;
          for (let p = 0; p < s.numPlayers; p++) if (mentions(paskahousu.legalMoves(s, p), c)) leaks++;
        }
        const { seat, move } = choose(s, pick);
        if (move.type === 'playHidden') hiddenPlays++;
        const r = paskahousu.apply(s, seat, move);
        const target = move.type === 'playHidden' ? s.hidden[seat][move.slot] : null;
        for (const e of r.events as GameEvent[]) {
          for (const c of hidden) {
            if (c === target) continue; // juuri käännetty piilokortti paljastetaan (reveal) säännön mukaan
            if (mentions(e, c)) leaks++;
          }
        }
        s = r.state;
      }
    }
    expect(hiddenPlays).toBeGreaterThan(0); // testi ylsi piilokorttivaiheeseen
    expect(leaks).toBe(0);
  }, 120_000);

  it('playHidden-siirto kertoo vain paikan, ei korttia; kääntö paljastaa vain käännetyn kortin', () => {
    let s = paskahousu.init(cfg({ faceDownTableCards: true, tableCardSwap: false }), 2, 3);
    const c0 = s.hidden[0][0]!;
    s = { ...s, current: 0, hands: [[], s.hands[1]], tableUp: [[null, null, null], s.tableUp[1]], deck: [], pile: [] };
    const moves = paskahousu.legalMoves(s, 0);
    expect(moves.filter((m) => m.type === 'playHidden')).toHaveLength(3);
    expect(JSON.stringify(moves)).not.toContain(c0);
    const r = paskahousu.apply(s, 0, { type: 'playHidden', slot: 0 });
    const reveals = r.events.filter((e) => e.type === 'reveal');
    expect(reveals).toHaveLength(1);
    expect(reveals[0]).toMatchObject({ player: 0, card: c0, hidden: true });
    for (const other of [s.hidden[0][1]!, s.hidden[0][2]!]) expect(JSON.stringify(r.events)).not.toContain(other);
  });
});

describe('paskahousu piilotieto: valepaska (kuvapuoli alas -pino)', () => {
  for (const [name, extra, players] of [
    ['yksi pakka', {}, 3],
    ['kaksi pakkaa', { twoDecks: true }, 4],
  ] as const) {
    it(`pino ja poistetut eivät vuoda (${name}): näkymät, siirrot, vuorotiedot, tapahtumat`, () => {
      const single = !('twoDecks' in extra);
      let leaks = 0;
      let reveals = 0;
      for (let seed = 1; seed <= 10; seed++) {
        let s = paskahousu.init(cfg({ bluffMode: 'valepaska', ...extra }), players, seed);
        const pick = lcg(seed + 100);
        for (let guard = 0; s.phase !== 'finished' && guard < 3000; guard++) {
          // Aloituskortti on tahallaan julkinen (starter), joten se ei ole vuoto.
          const faceDown = [...s.pile, ...s.removed].filter((c) => c !== s.starter?.card);
          for (const viewer of viewers(s)) {
            const cv = clientView(paskahousu, s, viewer);
            // Pinojen cards on aina tyhjä; count kertoo määrän.
            for (const id of ['pile', 'removed']) if (cv.piles.find((p) => p.id === id)!.cards.length !== 0) leaks++;
            if (single) for (const c of faceDown) if (mentions(cv, c)) leaks++;
            // Epäilijälle vain challenge-siirto (ei kortteja eikä pinon sisältöä); katsojalle ei siirtoja.
            if (viewer !== s.current && viewer !== 'spectator') {
              for (const m of cv.legalMoves) if (m.move.type !== 'challenge') leaks++;
            }
            if (viewer === 'spectator' && cv.legalMoves.length > 0) leaks++;
          }
          if (single) {
            const turn = { a: paskahousu.activePlayers(s), t: turnSeats(paskahousu, s), auto: paskahousu.autoMove?.(s) ?? null };
            for (const c of faceDown) if (mentions(turn, c)) leaks++;
          }
          const { seat, move } = choose(s, pick);
          const lp = s.lastPlay;
          const r = paskahousu.apply(s, seat, move);
          for (const e of r.events as GameEvent[]) {
            if (e.type === 'starter') continue;
            if (e.type === 'reveal') {
              reveals++;
              // Paljastuu vain viimeisin lyönti, ei koko pinoa.
              if ((e.cards as Card[]).length !== lp!.count) leaks++;
              continue;
            }
            if (e.visibleTo !== undefined) continue; // henkilökohtaiset (drawn: pakasta nostetut)
            if (e.cards !== undefined || e.card !== undefined) leaks++;
            if (single) for (const c of faceDown) if (mentions(e, c)) leaks++;
          }
          s = r.state;
        }
      }
      expect(reveals).toBeGreaterThan(0);
      expect(leaks).toBe(0);
    }, 120_000);
  }

  it('nosto kertoo muille vain määrän; kortit päätyvät vain nostajan käteen', () => {
    let s = paskahousu.init(cfg({ bluffMode: 'valepaska' }), 3, 7);
    const p0 = s.current;
    const first = paskahousu.legalMoves(s, p0).find((m) => m.type === 'play' && m.cards[0] !== s.starter?.card)! as Extract<PaskahousuMove, { type: 'play' }>;
    const c = first.cards[0];
    s = paskahousu.apply(s, p0, first).state;
    const p1 = s.current;
    const r = paskahousu.apply(s, p1, { type: 'pickUp' });
    expect(r.events.find((e) => e.type === 'pickUp')).toMatchObject({ player: p1, count: 1 });
    expect(JSON.stringify(r.events)).not.toContain(c);
    expect(mentions(clientView(paskahousu, r.state, (p1 + 1) % 3), c)).toBe(false);
    expect(mentions(clientView(paskahousu, r.state, 'spectator'), c)).toBe(false);
    expect(mentions(clientView(paskahousu, r.state, p1), c)).toBe(true); // nostaja näkee kortin omassa kädessään
  });
});

describe('paskahousu piilotieto: poistopakka (kaadetut kortit kuvapuoli alas)', () => {
  for (const [name, extra, players] of [
    ['perus', {}, 3],
    ['ässä ylin + neljä samaa', { aceIsHigh14: true, fourOfKindBurns: true }, 4],
    ['ruotsalainen', { faceDownTableCards: true }, 3],
    ['kaksi pakkaa', { twoDecks: true }, 4],
  ] as const) {
    it(`poistetut eivät näy missään näkymässä eikä tapahtumassa, vain määrä (${name})`, () => {
      const single = !('twoDecks' in extra);
      let leaks = 0;
      let burns = 0;
      for (let seed = 1; seed <= 12; seed++) {
        let s = paskahousu.init(cfg({ ...extra }), players, seed);
        const pick = lcg(seed + 300);
        for (let guard = 0; s.phase !== 'finished' && guard < 6000; guard++) {
          // Aloituskortti on tahallaan julkinen (starter), joten se ei ole vuoto.
          const removed = s.removed.filter((c) => c !== s.starter?.card);
          for (const viewer of viewers(s)) {
            const cv = clientView(paskahousu, s, viewer);
            const rp = cv.piles.find((p) => p.id === 'removed')!;
            if (rp.cards.length !== 0 || rp.count !== s.removed.length) leaks++;
            if (single) for (const c of removed) if (mentions(cv, c)) leaks++;
          }
          const { seat, move } = choose(s, pick);
          const r = paskahousu.apply(s, seat, move);
          for (const e of r.events as GameEvent[]) {
            if (e.type === 'burn') {
              burns++;
              if (e.cards !== undefined || e.card !== undefined) leaks++;
            }
          }
          s = r.state;
        }
      }
      expect(burns).toBeGreaterThan(0);
      expect(leaks).toBe(0);
    }, 120_000);
  }

  it('kaadon jälkeen poistopakan määrä kasvaa, pino on tyhjä ja kaadetut kortit eivät ole kenenkään näkymässä', () => {
    let s = paskahousu.init(cfg({}), 2, 1);
    const used = ['TH', '9C', '5C', '6C', '7C', '3C', '3D', '4C', '4D', '8C', '5H'];
    s = {
      ...s,
      starter: null,
      starterAnnounced: true,
      hands: [['TH', '9C', '5C', '6C', '7C'], ['3C', '3D', '4C', '4D', '8C']],
      pile: ['5H'],
      deck: standardDeck().filter((c) => !used.includes(c)),
      removed: [],
      current: 0,
    };
    const r = paskahousu.apply(s, 0, { type: 'play', cards: ['TH'] });
    expect(r.events.find((e) => e.type === 'burn')).toMatchObject({ player: 0, count: 2 });
    expect(r.state.removed).toEqual(['5H', 'TH']);
    for (const viewer of viewers(r.state)) {
      const cv = clientView(paskahousu, r.state, viewer);
      expect(cv.piles.find((p) => p.id === 'removed')).toMatchObject({ cards: [], count: 2 });
      expect(cv.piles.find((p) => p.id === 'pile')).toMatchObject({ cards: [], count: 0 });
      expect(mentions(cv, '5H')).toBe(false);
    }
  });
});
