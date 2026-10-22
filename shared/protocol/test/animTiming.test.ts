import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { GameEvent } from '@korttipeli/engine';
import { ANIM, ZERO_EVENT_TYPES, TIMED_EVENT_TYPES, estimateStepMs } from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, 'fixtures', 'anim-timing.json');
const iosFixturePath = join(here, '..', '..', '..', 'ios', 'KorttipeliKit', 'Tests', 'KorttipeliCoreTests', 'Fixtures', 'anim-timing.json');

interface Case { id: string; game: string; numPlayers: number; events: GameEvent[]; expectedMs: number }
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as { anim: unknown; cases: Case[] };

describe('animTiming: yhteiset testivektorit', () => {
  it('ANIM vastaa vektoritiedoston anim-osiota', () => {
    expect(JSON.parse(JSON.stringify(ANIM))).toEqual(fixture.anim);
  });

  it('jokainen vektori antaa odotetun keston', () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(20);
    for (const c of fixture.cases) {
      expect(estimateStepMs(c.events, { game: c.game, numPlayers: c.numPlayers }), c.id).toBe(c.expectedMs);
    }
  });

  it('iOS-kopio on identtinen', () => {
    expect(readFileSync(iosFixturePath, 'utf8')).toBe(readFileSync(fixturePath, 'utf8'));
  });

  it('kaatoketju (vastustajan 10 + kaato + 1 nosto) kestää vähintään 3500 ms', () => {
    const ms = estimateStepMs(
      [{ type: 'play', player: 1, cards: ['TH'] }, { type: 'burn', player: 1, count: 4 }, { type: 'draw', player: 1, count: 1 }],
      { game: 'paskahousu', numPlayers: 2 },
    );
    expect(ms).toBeGreaterThanOrEqual(3500);
  });

  it('kesto ei ylitä maxStepMs-ylärajaa eikä ole alle stepGapMs', () => {
    for (const c of fixture.cases) {
      const ms = estimateStepMs(c.events, { game: c.game, numPlayers: c.numPlayers });
      expect(ms).toBeLessThanOrEqual(ANIM.maxStepMs);
      expect(ms).toBeGreaterThanOrEqual(ANIM.stepGapMs);
    }
  });
});

describe('animTiming: kattavuus', () => {
  it('jokainen engine-pelien tuottama tapahtumatyyppi on taulussa tai eksplisiittisessä nollalistassa', () => {
    const dir = join(here, '..', '..', '..', 'engine', 'src', 'games');
    const re = /(?:events\.push\(|events: \[|GameEvent\[\] = \[|\bev\.push\(|\bout\.push\()\s*\{\s*type: '([A-Za-z]+)'/g;
    const found = new Set<string>();
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      for (const m of src.matchAll(re)) found.add(m[1]);
    }
    expect(found.size).toBeGreaterThan(20);
    const known = new Set<string>([...TIMED_EVENT_TYPES, ...ZERO_EVENT_TYPES]);
    const missing = [...found].filter((t) => !known.has(t));
    expect(missing, 'uusi tapahtumatyyppi: lisää se animTiming.ts:n taulukkoon').toEqual([]);
  });

  it('listat eivät mene päällekkäin', () => {
    const zero = new Set<string>(ZERO_EVENT_TYPES);
    expect(TIMED_EVENT_TYPES.filter((t) => zero.has(t))).toEqual([]);
  });
});
