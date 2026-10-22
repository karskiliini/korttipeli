import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { kasino } from '../../src/games/kasino.ts';
import type { KasinoConfig, KasinoMove, KasinoState } from '../../src/games/kasino.ts';
import { laistokasino } from '../../src/games/laistokasino.ts';
import type { LaistokasinoConfig, LaistokasinoMove, LaistokasinoState } from '../../src/games/laistokasino.ts';
import { resolveConfig } from '../../src/core/config.ts';
import { canonicalJson } from '../../src/core/moves.ts';
import { playRandomGame } from '../../src/core/testing.ts';
import { casinoDefaultInputFromState, casinoDefaultMove } from '../../src/index.ts';
import type { CasinoDefaultGame, CasinoDefaultInput, CasinoDefaultMove } from '../../src/index.ts';

const FIXTURE = fileURLToPath(new URL('../fixtures/casino-default-capture.json', import.meta.url));

const cap = (card: string, take: string[]): CasinoDefaultMove => ({ type: 'capture', cards: [card], take });
const trail = (card: string): CasinoDefaultMove => ({ type: 'trail', cards: [card] });

interface Case {
  id: string;
  game: CasinoDefaultGame;
  why: string;
  config: CasinoDefaultInput['config'];
  table: string[];
  hand: string[];
  card: string;
  mokit: number[];
  unit: number;
  nextUnit: number;
  deckCount: number;
  moves: CasinoDefaultMove[];
  /** Indeksi `moves`-listaan tai null. */
  expected: number | null;
}

const CFG = { mokkiMode: 'normal', mokkiInLastDeal: false, faceCardsNumeric: false } as const;

function mk(
  id: string,
  game: CasinoDefaultGame,
  why: string,
  p: Partial<Case> & Pick<Case, 'table' | 'hand' | 'card' | 'moves' | 'expected'>,
): Case {
  return {
    id,
    game,
    why,
    config: { ...CFG },
    mokit: [0, 0],
    unit: 0,
    nextUnit: 1,
    deckCount: 20,
    ...p,
  };
}

// Pöytä A (pisteet): kolme kakkosta, 2S mukana toisessa vaihtoehdossa.
const A = { table: ['2S', '2H', '2C', '5D', '9D'], hand: ['9H', 'KC', 'QC', 'JC'], card: '9H' };
const A_MOVES = [cap('9H', ['2H', '2C', '5D', '9D']), cap('9H', ['2S', '2H', '5D', '9D'])];
// Pöytä B (padat): kolme nelosta, pata-nelonen mukana kahdessa vaihtoehdossa; pisteet 0.
const B = { table: ['4S', '4H', '4C', 'KD'], hand: ['8H', 'KC', 'QC', 'JC'], card: '8H' };
const B_MOVES = [cap('8H', ['4H', '4C']), cap('8H', ['4S', '4C']), cap('8H', ['4S', '4H'])];
// Pöytä C (mökkimahdollisuus, synteettinen siirtolista): kaikki yhdeksiköt ovat omassa kädessä.
const C = { table: ['4H', '5C', '4D', '5D'], hand: ['9H', '9C', '9D', '9S'], card: '9H' };
const C_MOVES = [cap('9H', ['4H', '5C']), cap('9H', ['4H', '4D'])]; // jäljelle 4D,5D (ei voi tyhjentää) / 5C,5D (viitonen tyhjentää)
// Pöytä D (kortit): pisteet ja padat samat, jäljelle jäävä pöytä sama mahdollisuus.
const D = { table: ['AC', '5C', '2D', '4D', '3H'], hand: ['6H', 'KC', 'QC', 'JC'], card: '6H' };
const D_MOVES = [cap('6H', ['AC', '5C', '2D', '4D']), cap('6H', ['AC', '2D', '3H'])];
// Pöytä E (tasapeli): täysin samanarvoiset vaihtoehdot.
const E = { table: ['4H', '4C', '4D', 'KD'], hand: ['8H', 'KC', 'QC', 'JC'], card: '8H' };
const E_MOVES = [cap('8H', ['4H', '4D']), cap('8H', ['4H', '4C']), cap('8H', ['4C', '4D'])];

function engineMoves(table: string[], hand: string[]): CasinoDefaultMove[] {
  const base = kasino.init(resolveConfig<KasinoConfig>(kasino.configSchema, {}), 2, 1);
  const s: KasinoState = { ...base, hands: [hand, ['3C']], table, deck: [], current: 0, phase: 'playing' };
  return kasino.legalMoves(s, 0);
}

const CASES: Case[] = [
  mk('k-points', 'kasino', 'Casino 1: pata-2 antaa pisteen -> otto pata-2:lla', { ...A, moves: A_MOVES, expected: 1 }),
  mk('l-points', 'laistokasino', 'Laisto 1: vähiten pisteitä -> otto ilman pata-2:ta', { ...A, moves: A_MOVES, expected: 0 }),
  mk('k-spades', 'kasino', 'Casino 2: pisteet 0, eniten patoja (tasapelin ratkaisee ensimmäinen kanoninen)', { ...B, moves: B_MOVES, expected: 1 }),
  mk('l-spades', 'laistokasino', 'Laisto 2: vähiten patoja', { ...B, moves: B_MOVES, expected: 0 }),
  mk('k-chance', 'kasino', 'Casino 3: ei jätä mökkimahdollisuutta (4D,5D; kaikki 9:t omassa kädessä)', { ...C, moves: C_MOVES, expected: 0 }),
  mk('l-chance', 'laistokasino', 'Laisto 3: jättää mökkimahdollisuuden (5C,5D tyhjenee viitosella)', { ...C, moves: C_MOVES, expected: 1 }),
  mk('k-chance-none', 'kasino', 'mokkiMode none: ei mahdollisuutta, ratkaisee tasapeli (kanoninen: 4D,4H < 4H,5C)', { ...C, config: { ...CFG, mokkiMode: 'none' }, moves: C_MOVES, expected: 1 }),
  mk('l-chance-none', 'laistokasino', 'mokkiMode none: sama tasapeli myös Laistossa', { ...C, config: { ...CFG, mokkiMode: 'none' }, moves: C_MOVES, expected: 1 }),
  mk('k-chance-onlyone', 'kasino', 'onlyOne: seuraavalla on jo mökki -> ei mahdollisuutta, tasapeli', { ...C, config: { ...CFG, mokkiMode: 'onlyOne' }, mokit: [0, 1], moves: C_MOVES, expected: 1 }),
  mk('l-chance-lastdeal', 'laistokasino', 'Viimeinen jako ilman mokkiInLastDeal: ei mahdollisuutta, tasapeli', { ...C, deckCount: 0, moves: C_MOVES, expected: 1 }),
  mk('k-cards', 'kasino', 'Casino 4: pisteet, padat ja mahdollisuus samat -> eniten kortteja', { ...D, moves: D_MOVES, expected: 0 }),
  mk('l-cards', 'laistokasino', 'Laisto 4: vähiten kortteja', { ...D, moves: D_MOVES, expected: 1 }),
  mk('k-tie', 'kasino', 'Täystasapeli: kanoninen pienin otto riippumatta järjestyksestä', { ...E, moves: E_MOVES, expected: 2 }),
  mk('l-tie-reversed', 'laistokasino', 'Täystasapeli, siirrot käänteisessä järjestyksessä: sama otto', { ...E, moves: [...E_MOVES].reverse(), expected: 0 }),
  mk('k-sweep-point', 'kasino', 'Mökki on piste: pöydän tyhjentävä otto voittaa muuten samanarvoisen oton', {
    table: ['3H', '4H', '7C'], hand: ['7H', 'KC', 'QC', 'JC'], card: '7H',
    moves: [cap('7H', ['7C']), cap('7H', ['3H', '4H', '7C'])], expected: 1,
  }),
  mk('l-sweep-point', 'laistokasino', 'Laisto: mökki on haitta -> vähiten pisteitä, ei tyhjennystä', {
    table: ['3H', '4H', '7C'], hand: ['7H', 'KC', 'QC', 'JC'], card: '7H',
    moves: [cap('7H', ['7C']), cap('7H', ['3H', '4H', '7C'])], expected: 0,
  }),
  mk('k-no-capture', 'kasino', 'Ei ottoa -> pöytään laitto', {
    table: ['KD'], hand: ['3H'], card: '3H', moves: [trail('3H'), trail('9C')], expected: 0,
  }),
  mk('l-no-moves', 'laistokasino', 'Kortilla ei laillisia siirtoja -> null', {
    table: ['KD'], hand: ['3H'], card: '3H', moves: [trail('9C')], expected: null,
  }),
  mk('k-prefers-capture', 'kasino', 'Otto voittaa pöytään laiton (rakennuskasinon trail ei häiritse)', {
    table: ['3H', '4H'], hand: ['7H'], card: '7H', moves: [trail('7H'), cap('7H', ['3H', '4H'])], expected: 1,
  }),
  (() => {
    const hand = ['9H', 'KC', 'QC', 'JC'];
    const table = ['2H', '2C', '2S', '5D', '9D'];
    const moves = engineMoves(table, hand);
    const exp = moves.findIndex((m) => m.type === 'capture' && m.cards[0] === '9H' && (m.take ?? []).includes('2S'));
    return mk('k-engine-rule-example', 'kasino', 'Moottorin legalMoves (sääntöesimerkki 2,2,2,5,9): pata-2 mukaan', { table, hand, card: '9H', moves, expected: exp });
  })(),
  (() => {
    const hand = ['9H', 'KC', 'QC', 'JC'];
    const table = ['2H', '2C', '2S', '5D', '9D'];
    const moves = engineMoves(table, hand);
    const exp = moves.findIndex((m) => m.type === 'capture' && m.cards[0] === '9H' && !(m.take ?? []).includes('2S'));
    return mk('l-engine-rule-example', 'laistokasino', 'Moottorin legalMoves: ilman pata-2:ta', { table, hand, card: '9H', moves, expected: exp });
  })(),
];

// UPDATE_FIXTURE=1 kirjoittaa testivektoritiedoston testin tapauksista (odotetut arvot on kirjattu tähän tiedostoon käsin).
if (process.env.UPDATE_FIXTURE === '1') writeFileSync(FIXTURE, JSON.stringify({ version: 1, cases: CASES }, null, 2) + '\n');

function run(c: Case): CasinoDefaultMove | null {
  return casinoDefaultMove({
    game: c.game,
    card: c.card,
    hand: c.hand,
    table: c.table,
    moves: c.moves,
    config: c.config,
    mokit: c.mokit,
    unit: c.unit,
    nextUnit: c.nextUnit,
    deckCount: c.deckCount,
  });
}

describe('casinoDefaultMove: kriteerit ja testivektorit', () => {
  it('testivektoreita vähintään 15', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(15);
  });

  it('fixture-tiedosto vastaa testin tapauksia', () => {
    const file = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { cases: Case[] };
    expect(file.cases).toEqual(CASES);
  });

  const fixture = (JSON.parse(readFileSync(FIXTURE, 'utf8')) as { cases: Case[] }).cases;
  for (const c of fixture) {
    it(`${c.id}: ${c.why}`, () => {
      const got = run(c);
      expect(got === null ? null : c.moves.indexOf(got)).toBe(c.expected);
    });
  }

  it('täystasapeli on sama kaikissa siirtojärjestyksissä', () => {
    const c = CASES.find((x) => x.id === 'k-tie') as Case;
    const picks = new Set<string>();
    for (const order of [E_MOVES, [...E_MOVES].reverse(), [E_MOVES[1], E_MOVES[2], E_MOVES[0]]]) {
      const got = run({ ...c, moves: order }) as CasinoDefaultMove;
      picks.add(canonicalJson(got));
    }
    expect(picks.size).toBe(1);
  });

  it('syöte ei muutu ja tulos on moves-listan alkio', () => {
    const c = CASES[0];
    const before = canonicalJson(c);
    const got = run(c);
    expect(c.moves).toContain(got);
    expect(canonicalJson(c)).toBe(before);
  });
});

// ---------- Satunnaispelit: jokaisen vuoron jokaiselle kortille palautettu siirto on legalMoves-joukossa ----------

function checkTurns<S extends KasinoState | LaistokasinoState, M extends CasinoDefaultMove>(
  game: CasinoDefaultGame,
  mod: { legalMoves: (s: S, p: number) => M[] },
  counters: { turns: number; captures: number; trails: number },
): (s: S, p: number) => M[] {
  return (s, p) => {
    const moves = mod.legalMoves(s, p);
    if (moves.length > 0 && s.phase === 'playing' && p === s.current) {
      for (const card of new Set(s.hands[p])) {
        const input = casinoDefaultInputFromState(game, s as never, p, card, moves);
        const got = casinoDefaultMove(input);
        const mine = moves.filter((m) => m.cards[0] === card);
        counters.turns++;
        if (mine.length === 0) {
          expect(got).toBeNull();
          continue;
        }
        const hasCapture = mine.some((m) => m.type === 'capture');
        const hasTrail = mine.some((m) => m.type === 'trail');
        if (hasCapture) {
          expect(got?.type).toBe('capture');
          counters.captures++;
        } else if (hasTrail) {
          expect(got?.type).toBe('trail');
          counters.trails++;
        } else expect(got).toBeNull();
        if (got) expect(moves).toContain(got);
        // Käänteinen siirtojärjestys antaa saman oton.
        const rev = casinoDefaultMove(casinoDefaultInputFromState(game, s as never, p, card, [...moves].reverse()));
        expect(canonicalJson(rev)).toBe(canonicalJson(got));
      }
    }
    return moves;
  };
}

describe('casinoDefaultMove: satunnaispelit', () => {
  const kasinoCfgs: [string, Partial<KasinoConfig>, number][] = [
    ['oletus 2p', {}, 2],
    ['pareittain 4p', { partnership: true }, 4],
    ['mokkiMode onlyOne', { mokkiMode: 'onlyOne', faceCardsNumeric: true }, 3],
    ['noMokkiAfter10', { noMokkiAfter10: true }, 2],
  ];
  for (const [name, over, n] of kasinoCfgs) {
    it(`kasino ${name}`, () => {
      const cfg = resolveConfig<KasinoConfig>(kasino.configSchema, over);
      const counters = { turns: 0, captures: 0, trails: 0 };
      for (let seed = 1; seed <= 12; seed++) {
        const wrapped = { ...kasino, legalMoves: checkTurns<KasinoState, KasinoMove>('kasino', kasino, counters) };
        playRandomGame(wrapped, cfg, n, seed);
      }
      expect(counters.captures).toBeGreaterThan(0);
      expect(counters.trails).toBeGreaterThan(0);
    }, 120000);
  }
  const laistoCfgs: [string, Partial<LaistokasinoConfig>, number][] = [
    ['oletus 2p', {}, 2],
    ['pareittain 4p', { partnership: true }, 4],
    ['mokkiMode onlyOne', { mokkiMode: 'onlyOne' }, 3],
  ];
  for (const [name, over, n] of laistoCfgs) {
    it(`laistokasino ${name}`, () => {
      const cfg = resolveConfig<LaistokasinoConfig>(laistokasino.configSchema, over);
      const counters = { turns: 0, captures: 0, trails: 0 };
      for (let seed = 1; seed <= 12; seed++) {
        const wrapped = { ...laistokasino, legalMoves: checkTurns<LaistokasinoState, LaistokasinoMove>('laistokasino', laistokasino, counters) };
        playRandomGame(wrapped, cfg, n, seed);
      }
      expect(counters.captures).toBeGreaterThan(0);
      expect(counters.trails).toBeGreaterThan(0);
    }, 120000);
  }
});
