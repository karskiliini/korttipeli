// Luo iOS:n testiaineiston palvelimen viesteille (Tests/KorttipeliUITests/Fixtures/server_msgs.json):
// jokaiselle srv.*-avaimelle esimerkkiparametrit ja protokollapaketin renderSrv:n tuottamat fi- ja en-tekstit.
// Aja repon juuresta: node ios/tools/gen-srv-fixture.ts
import { writeFileSync } from 'node:fs';
import { renderSrv, SRV_FI } from '../../shared/protocol/src/index.ts';

const STRINGS = new Set(['game', 'move']);
const rows = Object.keys(SRV_FI).sort().map((key) => {
  const names = [...SRV_FI[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const params = Object.fromEntries(names.map((n, i) => [n, STRINGS.has(n) ? 'Kasino' : i + 3]));
  const msg = names.length > 0 ? { key, params } : { key };
  return { msg, fi: renderSrv(msg, 'fi'), en: renderSrv(msg, 'en') };
});
writeFileSync(new URL('../KorttipeliKit/Tests/KorttipeliUITests/Fixtures/server_msgs.json', import.meta.url), JSON.stringify(rows, null, 1) + '\n');
console.log(rows.length, 'viestiä');
