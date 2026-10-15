// Synkronoi moottorin Msg-mallit (eng.*) iOS:n String Catalogiin (KorttipeliUI/Resources/Localizable.xcstrings):
// lisää puuttuvat avaimet ja päivittää muuttuneet tekstit (fi + en); poistaa katalogista avaimet, joita moottorilla ei enää ole.
// Aja repon juuresta: node ios/tools/sync-eng-catalog.ts   (testi: web/test/iosEngineMsgCatalog.test.ts)
import { readFileSync, writeFileSync } from 'node:fs';
import { ENG_EN, ENG_FI } from '../../engine/src/index.ts';

const path = new URL('../KorttipeliKit/Sources/KorttipeliUI/Resources/Localizable.xcstrings', import.meta.url);
const catalog = JSON.parse(readFileSync(path, 'utf8')) as { strings: Record<string, Record<string, unknown>> };
const unit = (value: string) => ({ stringUnit: { state: 'translated', value } });
const known = new Set([...Object.keys(ENG_FI), ...Object.keys(ENG_EN)]);
for (const key of Object.keys(catalog.strings)) if (key.startsWith('eng.') && !known.has(key)) delete catalog.strings[key];
for (const key of known) {
  // Monikoissa vain en-avaimet (.one/.other); kullekin kielelle otetaan mukaan vain ne, joilla avain on.
  const localizations: Record<string, unknown> = {};
  if (key in ENG_FI) localizations.fi = unit(ENG_FI[key]);
  if (key in ENG_EN) localizations.en = unit(ENG_EN[key]);
  catalog.strings[key] = { extractionState: 'manual', localizations };
}
writeFileSync(path, JSON.stringify({ ...catalog, strings: catalog.strings }, null, 2) + '\n');
