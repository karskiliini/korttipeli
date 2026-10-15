// Luo iOS:n Msg-renderöijän testiaineiston (Tests/KorttipeliUITests/Fixtures/engine_msgs.json) enginen omalla
// renderöijällä: jokaisesta Msg:stä (satunnaispelit, kaikki pelit ja esiasetukset) odotettu fi- ja en-teksti.
// Aja repon juuresta: node ios/tools/gen-msg-fixture.ts
import { writeFileSync } from 'node:fs';
import { ENG_FI, GAMES, clientView, defaultConfig, renderMsg } from '../../engine/src/index.ts';
import type { Msg } from '../../engine/src/index.ts';
import { randomInt, seedRng } from '../../engine/src/core/rng.ts';

const out = new Map<string, { msg: Msg; fi: string; en: string }>();
const perKey = new Map<string, number>();
const take = (m: Msg | undefined): void => {
  if (!m) return;
  const id = JSON.stringify(m);
  if (out.has(id)) return;
  const n = perKey.get(m.key) ?? 0;
  if (n >= 4) return;
  perKey.set(m.key, n + 1);
  out.set(id, { msg: m, fi: renderMsg(m, 'fi'), en: renderMsg(m, 'en') });
};

for (const g of GAMES) {
  const configs = [defaultConfig<object>(g.configSchema), ...g.presets.map((p) => ({ ...defaultConfig<object>(g.configSchema), ...p.config }))];
  for (const cfg of configs) {
    for (const n of new Set([g.minPlayers, Math.min(g.maxPlayers, 4)])) {
      for (let seed = 1; seed <= 3; seed++) {
        let state;
        try { state = g.init(cfg, n, seed); } catch { continue; }
        let rng = seedRng(seed * 31 + 7);
        const pick = (len: number): number => { const r = randomInt(rng, len); rng = r.state; return r.value; };
        for (let i = 0; i < 400 && state.phase !== 'finished'; i++) {
          for (const v of [0, 'spectator'] as const) {
            const cv = clientView(g, state, v);
            cv.piles.forEach((p) => take(p.labelMsg));
            take(cv.statusMsg);
            cv.players.forEach((pv) => { Object.values(pv.infoMsg ?? {}).forEach(take); Object.values(pv.infoValueMsg ?? {}).forEach(take); });
            cv.legalMoves.slice(0, 20).forEach((lm) => take(lm.labelMsg));
          }
          const turn = g.turnPlayers ? g.turnPlayers(state) : g.activePlayers(state);
          const player = turn[pick(turn.length)];
          const legal = g.legalMoves(state, player);
          const res = g.apply(state, player, legal[pick(legal.length)]);
          state = res.state;
          for (const e of res.events) { take(e.reasonMsg as Msg | undefined); take(e.summaryMsg as Msg | undefined); }
        }
        const cv = clientView(g, state, 'spectator');
        take(cv.result?.summaryMsg);
        take(cv.statusMsg);
      }
    }
  }
}
// Sääntökoodit (eng.rule.*) ja sääntöoppaat (eng.guide.*): kaikki avaimet, parametrit paikkamerkeistä (arvo K, maa H, muut 3).
for (const key of Object.keys(ENG_FI).filter((k) => k.startsWith('eng.rule.') || k.startsWith('eng.guide.'))) {
  const params: Record<string, string | number> = {};
  for (const m of ENG_FI[key].matchAll(/\{(\w+)\}/g)) params[m[1]] = m[1].endsWith('Rank') ? 'K' : m[1].endsWith('Suit') ? 'H' : 3;
  take({ key, ...(Object.keys(params).length > 0 ? { params } : {}) });
}
const rows = [...out.values()].sort((a, b) => a.msg.key.localeCompare(b.msg.key) || JSON.stringify(a.msg).localeCompare(JSON.stringify(b.msg)));
writeFileSync(new URL('../KorttipeliKit/Tests/KorttipeliUITests/Fixtures/engine_msgs.json', import.meta.url), JSON.stringify(rows, null, 1) + '\n');
console.log(rows.length, 'viestiä,', new Set(rows.map((r) => r.msg.key)).size, 'avainta');
