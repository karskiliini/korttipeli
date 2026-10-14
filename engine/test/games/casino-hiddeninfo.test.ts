import { describe, it, expect } from 'vitest';
import type { Card } from '../../src/core/cards.ts';
import { clientView } from '../../src/core/moves.ts';
import type { BaseMove, BaseView, GameEvent, GameModule } from '../../src/core/types.ts';
import { kasino } from '../../src/games/kasino.ts';
import { laistokasino } from '../../src/games/laistokasino.ts';

// Piilotietotarkastus (tietoturva): otetut kortit ovat pelaajan kääntöpakassa kuvapuoli alas eikä niitä saa
// katsoa pelin aikana. Näkymät (pelaajat, vastustajat, katsoja), siirtolistat ja tapahtumat eivät saa
// paljastaa niiden identiteettejä eivätkä johdettuja tietoja (padat, otettujen korttien määrä jne.).
// Yhden pakan peli: korttitunnus on yksilöivä.

function lcg(seed: number): (n: number) => number {
  let x = seed * 7919 + 1;
  return (n) => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 8) % n;
  };
}

const mentions = (v: unknown, c: Card): boolean => JSON.stringify(v).includes(`"${c}"`);

interface Probe {
  numPlayers: number;
  phase: string;
  hands: Card[][];
  removed?: Card[];
  captured: Card[][];
  scores: number[];
}

type Mod = GameModule;

const cases: { name: string; mod: Mod; config: Record<string, unknown>; players?: number[] }[] = [
  { name: 'kasino', mod: kasino as Mod, config: {} },
  { name: 'kasino pareittain', mod: kasino as Mod, config: { partnership: true } },
  { name: 'laistokasino', mod: laistokasino as Mod, config: {} },
  { name: 'laistokasino toScore', mod: laistokasino as Mod, config: { endCondition: 'toScore', loseAtScore: 6 } },
  { name: 'laistokasino pareittain', mod: laistokasino as Mod, config: { partnership: true } },
  { name: 'kasino 8 syrjään', mod: kasino as Mod, config: { removeEightCards: true }, players: [2] },
  { name: 'laistokasino 8 syrjään', mod: laistokasino as Mod, config: { removeEightCards: true }, players: [2, 3] },
  { name: 'laistokasino toScore 8 syrjään', mod: laistokasino as Mod, config: { removeEightCards: true, endCondition: 'toScore', loseAtScore: 6 }, players: [2] },
];

for (const { name, mod, config, players } of cases) {
  const counts = players ?? (config.partnership ? [4] : [2, 3, 4]);
  const hasRemoved = config.removeEightCards === true;
  describe(`${name}: kääntöpakan piilotieto`, () => {
    for (const n of counts) {
      it(`${n} pelaajaa: otetut kortit eivät näy näkymissä, siirroissa eikä tapahtumissa pelin aikana`, () => {
        let leaks = 0;
        let sawTaken = 0;
        for (let seed = 1; seed <= 6; seed++) {
          let s = mod.init(config, n, seed) as Probe & { current: number };
          const pick = lcg(seed);
          for (let guard = 0; s.phase !== 'finished' && guard < 3000; guard++) {
            const removed = s.removed ?? [];
            if (hasRemoved && removed.length !== 8) leaks++;
            const taken = [...s.captured.flat(), ...removed];
            sawTaken += taken.length;
            const viewers = [...Array.from({ length: s.numPlayers }, (_, i) => i), 'spectator' as const];
            for (const v of viewers) {
              const cv = clientView(mod, s as never, v) as unknown as BaseView;
              for (const c of taken) if (mentions(cv, c)) leaks++;
              // johdetut tiedot: info vain mökit; kääntöpakoissa ei kortteja mutta koko näkyy
              for (const p of cv.players) {
                if (p.info && Object.keys(p.info).some((k) => k !== 'Mökit')) leaks++;
              }
              s.captured.forEach((cs, u) => {
                const pile = cv.piles.find((p) => p.id === `taken-${u}`);
                if (!pile || pile.cards.length !== 0 || pile.count !== cs.length) leaks++;
              });
              // syrjään pantu pino: vain korttimäärä
              const rp = cv.piles.find((p) => p.id === 'removed');
              if (hasRemoved ? !rp || rp.cards.length !== 0 || rp.count !== 8 : rp !== undefined) leaks++;
              cv.players.forEach((p, i) => {
                if (v !== i && p.hand !== undefined) leaks++;
              });
            }
            for (let p = 0; p < s.numPlayers; p++) {
              for (const c of taken) if (mentions(mod.legalMoves(s as never, p), c)) leaks++;
            }
            const moves = mod.legalMoves(s as never, s.current) as BaseMove[];
            const move = moves[pick(moves.length)];
            const before = new Set(taken); // pelaajien pakat ja syrjään pantu pino
            const r = mod.apply(s as never, s.current, move);
            // Uusi jako/kierros sekoittaa kaikki kortit uudelleen: vanhan jaon pakka on silloin purettu.
            const reshuffled = (r.events as GameEvent[]).some((e) => e.type === 'newDeal' || e.type === 'newRound');
            // dealScore/roundScore on jaon lopun pisteyhteenveto (koko pakka paljastetaan tarkoituksella);
            // se saa esiintyä vain kun jako on päättynyt (uusi sekoitus tai peli ohi).
            const ended = (r.events as GameEvent[]).some((e) => e.type === 'dealScore' || e.type === 'roundScore');
            if (ended && !reshuffled && (r.state as { phase: string }).phase !== 'finished') leaks++;
            if (!reshuffled) {
              for (const e of r.events as GameEvent[]) {
                if (e.type === 'dealScore' || e.type === 'roundScore') continue;
                for (const c of before) if (mentions(e, c)) leaks++;
              }
            }
            s = r.state as typeof s;
          }
          expect(s.phase).toBe('finished');
        }
        expect(sawTaken).toBeGreaterThan(0);
        expect(leaks).toBe(0);
      });

      it(`${n} pelaajaa: pelin päätyttyä kääntöpakat paljastetaan ja tulos näkyy`, () => {
        let s = mod.init(config, n, 3) as Probe & { current: number };
        const pick = lcg(3);
        let lastEvents: GameEvent[] = [];
        for (let guard = 0; s.phase !== 'finished' && guard < 3000; guard++) {
          const moves = mod.legalMoves(s as never, s.current) as BaseMove[];
          const r = mod.apply(s as never, s.current, moves[pick(moves.length)]);
          s = r.state as typeof s;
          lastEvents = r.events as GameEvent[];
        }
        const cv = clientView(mod, s as never, 'spectator') as unknown as BaseView;
        expect(cv.phase).toBe('finished');
        expect(cv.result).not.toBeNull();
        s.captured.forEach((cs, u) => {
          const pile = cv.piles.find((p) => p.id === `taken-${u}`);
          expect(pile?.cards).toEqual(cs);
          expect(pile?.count).toBe(cs.length);
        });
        const rp = cv.piles.find((p) => p.id === 'removed');
        if (hasRemoved) {
          // paljastus lopussa: syrjään pannut kortit näkyvät kaikille
          expect(rp?.cards).toEqual(s.removed);
          expect(rp?.count).toBe(8);
        } else {
          expect(rp).toBeUndefined();
        }
        expect(lastEvents.some((e) => e.type === 'dealScore' || e.type === 'roundScore')).toBe(true);
        expect(lastEvents.some((e) => e.type === 'gameEnd')).toBe(true);
      });
    }
  });
}
