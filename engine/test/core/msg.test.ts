import { describe, expect, it } from 'vitest';
import { defaultConfig, summarizeConfig } from '../../src/core/config.ts';
import { renderMsg, renderMsgWith } from '../../src/core/msg.ts';
import { playRandomGame, seenMsgKeys } from '../../src/core/testing.ts';
import { ENG_EN } from '../../src/i18n/msg-en.ts';
import { ENG_FI } from '../../src/i18n/msg-fi.ts';
import { GAMES } from '../../src/registry.ts';

const FINNISH = /[äöå]/i;

function hasKey(dict: Readonly<Record<string, string>>, key: string): boolean {
  return key in dict || `${key}.other` in dict;
}

describe('Msg: katalogit', () => {
  it('fi- ja en-katalogeilla on sama avainjoukko (monikot .one/.other sallittu enissä)', () => {
    const base = (k: string): string => k.replace(/\.(one|other)$/, '');
    const fiKeys = new Set(Object.keys(ENG_FI));
    const enBases = new Set(Object.keys(ENG_EN).map(base));
    for (const k of fiKeys) expect(enBases.has(k), `en puuttuu: ${k}`).toBe(true);
    for (const k of enBases) expect(fiKeys.has(k), `fi puuttuu: ${k}`).toBe(true);
  });

  it('englanninkielisissä malleissa ei ole suomea', () => {
    for (const [k, v] of Object.entries(ENG_EN)) expect(FINNISH.test(v), `${k}: ${v}`).toBe(false);
  });

  it('fi- ja en-mallin paikkamerkit täsmäävät (myös käyttämättömät avaimet)', () => {
    const names = (t: string): string[] => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const [k, fi] of Object.entries(ENG_FI)) {
      const en = ENG_EN[k] ?? ENG_EN[`${k}.other`];
      expect(en, k).toBeDefined();
      // Englannin monikkomallissa count saa olla mukana vaikka suomessa ei (yksikkö/monikko)
      const strip = (a: string[]): string[] => a.filter((n) => n !== 'count');
      expect(strip(names(en)), k).toEqual(strip(names(fi)));
    }
  });

  it('monikon .one ja .other tulevat pareittain', () => {
    for (const k of Object.keys(ENG_EN)) {
      if (k.endsWith('.one')) expect(`${k.slice(0, -4)}.other` in ENG_EN, k).toBe(true);
    }
  });

  it('renderöi turn-, kortti-, maa-, arvo-, avain- ja paikkalistaparametrit', () => {
    expect(renderMsg({ key: 'eng.paskahousu.status.onTop', params: { turn: 2, topCard: 'QH' } }, 'fi')).toBe(
      'Paikan 2 vuoro: päällä hertta-rouva',
    );
    expect(renderMsg({ key: 'eng.paskahousu.status.onTop', params: { turn: 2, topCard: 'QH' } }, 'en')).toBe(
      'Seat 2’s turn: on top: queen of hearts',
    );
    expect(renderMsg({ key: 'eng.ramina.status.trick', params: { trumpSuit: 'S', seat: 1 } }, 'en')).toBe(
      'Trump: spades. Seat 1 is playing to the trick',
    );
    expect(renderMsg({ key: 'eng.paskahousu.status.claimed', params: { turn: 1, claimRank: 'T', count: 1 } }, 'en')).toBe(
      'Seat 1’s turn: 10 claimed (1 card face down, anyone else may call bluff)',
    );
    expect(renderMsg({ key: 'eng.ristiseiska.status.turn.ace', params: { seat: 3, aceKey: 'eng.ristiseiska.ace.low' } }, 'fi')).toBe(
      'Vuorossa paikka 3. Ässä: alimmaisena',
    );
    expect(renderMsg({ key: 'eng.seiskanvaihto.result.stalled', params: { winnerSeats: '1,3', fewest: 2 } }, 'en')).toBe(
      'The game stalled: seat 1, seat 3 won with the fewest cards (2)',
    );
  });

  it('renderMsgWith käyttää annettua kääntäjää (asiakas)', () => {
    const out = renderMsgWith({ key: 'x', params: { turn: 1 } }, (k, p) => `${k}:${JSON.stringify(p)}`);
    expect(out).toContain('eng.common.turn');
  });
});

describe('Msg: kaikkien pelien näkymät', () => {
  // checkInvariants (core/testing.ts) tarkistaa joka tilassa: jokaisella pinolla labelMsg, statusMsg, infoMsg,
  // tuloksen summaryMsg, fi-renderöinti == vanha teksti ja englanninkielinen malli (ei suomea, ei paikkamerkkejä).
  it('satunnaispelit: Msg-kentät täsmäävät kaikissa 8 pelissä, kaikilla esiasetuksilla', () => {
    for (const game of GAMES) {
      const configs = [defaultConfig<object>(game.configSchema), ...game.presets.map((p) => ({ ...defaultConfig<object>(game.configSchema), ...p.config }))];
      for (const config of configs) {
        const counts = new Set([game.minPlayers, game.defaultPlayers ?? Math.min(4, game.maxPlayers), game.maxPlayers >= 4 && game.minPlayers <= 4 ? 4 : game.maxPlayers]);
        for (const n of counts) {
          for (let seed = 1; seed <= 3; seed++) {
            try {
              playRandomGame(game, config, n, seed, { maxMoves: 1500 });
            } catch (e) {
              if ((e as Error).name === 'ConfigError') continue; // esim. yhdistelmä ei sovi tälle pelaajamäärälle
              // Satunnaispeli ei aina pääty (esim. valepaska 2 p.): näkymät on tarkistettu siihen asti.
              if ((e as Error).message.includes('ei päättynyt')) continue;
              throw new Error(`${game.id} ${n} p. siemen ${seed}: ${(e as Error).message}`, { cause: e });
            }
          }
        }
      }
    }
    expect(seenMsgKeys.size).toBeGreaterThan(40);
    for (const k of seenMsgKeys) {
      expect(hasKey(ENG_FI, k), `fi-malli puuttuu: ${k}`).toBe(true);
      expect(hasKey(ENG_EN, k), `en-malli puuttuu: ${k}`).toBe(true);
    }
  }, 120_000);
});

describe('configSchema: englanninkieliset tekstit', () => {
  for (const game of GAMES) {
    it(`${game.id}: nameEn, titleEn, descriptionEn, enumTitlesEn, esiasetusten nameEn`, () => {
      expect(game.nameEn).toBeTruthy();
      for (const [key, prop] of Object.entries(game.configSchema.properties)) {
        expect(prop.titleEn, `${key}.titleEn`).toBeTruthy();
        expect(FINNISH.test(prop.titleEn ?? ''), `${key}.titleEn`).toBe(false);
        if (prop.description) {
          expect(prop.descriptionEn, `${key}.descriptionEn`).toBeTruthy();
          expect(FINNISH.test(prop.descriptionEn ?? ''), `${key}.descriptionEn`).toBe(false);
        } else expect(prop.descriptionEn, `${key}.descriptionEn ilman descriptionia`).toBeUndefined();
        if (prop.enumTitles) {
          expect(prop.enumTitlesEn?.length, `${key}.enumTitlesEn`).toBe(prop.enumTitles.length);
          for (const t of prop.enumTitlesEn ?? []) expect(FINNISH.test(t), `${key}: ${t}`).toBe(false);
        }
      }
      for (const p of game.presets) {
        expect(p.nameEn, `esiasetus ${p.id}`).toBeTruthy();
        expect(FINNISH.test(p.nameEn), `esiasetus ${p.id}`).toBe(false);
      }
    });

    it(`${game.id}: summarizeConfig(en) ei sisällä suomea, fi säilyy ennallaan`, () => {
      const cfg = defaultConfig<object>(game.configSchema);
      for (const line of summarizeConfig(game.configSchema, cfg, 'en')) expect(FINNISH.test(line), line).toBe(false);
      const fi = summarizeConfig(game.configSchema, cfg);
      expect(fi).toEqual(summarizeConfig(game.configSchema, cfg, 'fi'));
      for (const [i, line] of fi.entries()) expect(line.startsWith(Object.values(game.configSchema.properties).filter((p) => !p.hidden)[i].title)).toBe(true);
    });
  }
});
