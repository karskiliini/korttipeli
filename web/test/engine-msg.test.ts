// Moottorin Msg-viestit webin käännöksillä: fi-renderöinti == moottorin suomenkielinen teksti, en ei sisällä suomea,
// jokainen käytetty eng.*-avain löytyy webin sanakirjoista (DICTIONARIES) kummallakin kielellä.
import { describe, expect, it } from 'vitest';
import { GAMES, clientView, defaultConfig } from '@korttipeli/engine';
import type { Msg, PlayerView } from '@korttipeli/engine';
import { randomInt, seedRng } from '../../engine/src/core/rng.ts';
import { DICTIONARIES, hasMessage, translateKey, translateMsg } from '../src/i18n/index.ts';
import { statusLine } from '../src/game/layout.ts';
import { getLocale, resetLocale, setLocale } from '../src/i18n/index.ts';

const FINNISH = /[äöÄÖ]/;
const hasKey = (dict: Readonly<Record<string, string>>, key: string): boolean => key in dict || `${key}.other` in dict;

interface Seen {
  texts: [string, Msg][];
}

function collect(game: (typeof GAMES)[number], config: object, n: number, seed: number, seen: Seen): void {
  let state;
  try {
    state = game.init(config, n, seed);
  } catch {
    return;
  }
  let rng = seedRng(seed * 31 + 7);
  const pick = (len: number): number => {
    const r = randomInt(rng, len);
    rng = r.state;
    return r.value;
  };
  const take = (text: string | undefined, m: Msg | undefined, what: string): void => {
    if (text === undefined) return;
    expect(m, `${game.id}: ${what} "${text}" ilman Msg:tä`).toBeDefined();
    seen.texts.push([text, m!]);
  };
  for (let i = 0; i < 400 && state.phase !== 'finished'; i++) {
    for (const v of [0, 'spectator'] as const) {
      const cv = clientView(game, state, v);
      for (const p of cv.piles) take(p.label, p.labelMsg, `pino ${p.id}`);
      take(cv.status, cv.statusMsg, 'status');
      cv.players.forEach((pv: PlayerView) => {
        for (const [k, val] of Object.entries(pv.info ?? {})) {
          take(k, pv.infoMsg?.[k], `info ${k}`);
          if (pv.infoValueMsg?.[k]) take(String(val), pv.infoValueMsg[k], `info-arvo ${k}`);
        }
      });
      for (const lm of cv.legalMoves.slice(0, 20)) take(lm.label, lm.labelMsg, 'siirto');
    }
    const turn = game.turnPlayers ? game.turnPlayers(state) : game.activePlayers(state);
    const player = turn[pick(turn.length)];
    const legal = game.legalMoves(state, player);
    const res = game.apply(state, player, legal[pick(legal.length)]);
    state = res.state;
    for (const e of res.events) {
      if (e.reasonMsg) take(String(e.reason), e.reasonMsg as Msg, 'reason');
      if (e.summaryMsg) take(String(e.summary), e.summaryMsg as Msg, 'event summary');
    }
  }
  const cv = clientView(game, state, 'spectator');
  if (cv.result) take(cv.result.summary, cv.result.summaryMsg, 'tulos');
  take(cv.status, cv.statusMsg, 'loppustatus');
}

describe('moottorin Msg webin käännöksillä', () => {
  it('fi-käännös == moottorin teksti, en ilman suomea, avaimet sanakirjoissa (kaikki pelit ja esiasetukset)', () => {
    const seen: Seen = { texts: [] };
    for (const g of GAMES) {
      const configs = [defaultConfig<object>(g.configSchema), ...g.presets.map((p) => ({ ...defaultConfig<object>(g.configSchema), ...p.config }))];
      for (const cfg of configs) for (const n of new Set([g.minPlayers, Math.min(g.maxPlayers, 4)])) for (let s = 1; s <= 2; s++) collect(g, cfg, n, s, seen);
    }
    expect(seen.texts.length).toBeGreaterThan(5000);
    const keys = new Set<string>();
    for (const [text, m] of seen.texts) {
      keys.add(m.key);
      expect(translateMsg('fi', m), m.key).toBe(text);
      const en = translateMsg('en', m);
      expect(en, m.key).not.toMatch(FINNISH);
      expect(en, m.key).not.toMatch(/[{}]|eng\./);
    }
    expect(keys.size).toBeGreaterThan(60);
    for (const k of keys) {
      expect(hasKey(DICTIONARIES.fi, k), `fi: ${k}`).toBe(true);
      expect(hasKey(DICTIONARIES.en, k), `en: ${k}`).toBe(true);
    }
  }, 120_000);

  it('eng.*-avainjoukot ovat samat fi/en (monikkojen kantaosat)', () => {
    const base = (k: string): string => k.replace(/\.(one|other)$/, '');
    const f = new Set(Object.keys(DICTIONARIES.fi).filter((k) => k.startsWith('eng.')).map(base));
    const e = new Set(Object.keys(DICTIONARIES.en).filter((k) => k.startsWith('eng.')).map(base));
    expect(f.size).toBeGreaterThan(100);
    expect([...f].filter((k) => !e.has(k))).toEqual([]);
    expect([...e].filter((k) => !f.has(k))).toEqual([]);
  });

  it('eng.*-avaimet eivät törmää webin omiin avaimiin', () => {
    expect(hasMessage('eng.common.pile.table')).toBe(false); // hasMessage koskee vain web-omia (fi.ts) avaimia
    expect(translateKey('en', 'eng.common.pile.table')).toBe('Table');
    expect(translateKey('fi', 'eng.common.pile.table')).toBe('Pöytä');
  });
});

describe('statusLine', () => {
  const names = (s: number): string | null => (s === 1 ? 'Ann' : null);
  const msg: Msg = { key: 'eng.paskahousu.status.onTop', params: { turn: 2, topCard: '7H' } };
  it('oma vuoro, toisen vuoro nimellä, tuntematon nimi ja ilman Msg:tä', () => {
    setLocale('en', false);
    expect(statusLine({ status: 'x', statusMsg: msg }, 1, names)).toBe('Your turn: on top: 7 of hearts');
    expect(statusLine({ status: 'x', statusMsg: msg }, 0, names)).toBe('Ann’s turn: on top: 7 of hearts');
    expect(statusLine({ status: 'x', statusMsg: msg }, 0, () => null)).toBe('Seat 2’s turn: on top: 7 of hearts');
    expect(statusLine({ status: 'Paikan 1 vuoro: foo' }, 0, names)).toBe('Your turn: foo');
    expect(statusLine({}, 0, names)).toBeNull();
    setLocale('fi', false);
    expect(statusLine({ status: 'x', statusMsg: msg }, 0, names)).toBe('Vuorossa Ann: päällä hertta-7');
    const end: Msg = { key: 'eng.seiskanvaihto.result.win', params: { seat: 2 } };
    expect(statusLine({ status: 'x', statusMsg: end }, 0, names)).toBe('Ann voitti');
    expect(statusLine({ status: 'x', statusMsg: end }, 0, () => null)).toBe('Paikka 2 voitti');
    expect(getLocale()).toBe('fi');
    resetLocale();
  });
});
