// Käynnistys: PORT, HOST, DATABASE_URL (Postgres) tai DB_PATH (SQLite), AUTH_SECRET, TRUST_PROXY.
import { createServer } from './app.ts';
import { appleSignInFromEnv } from './apple-signin.ts';
import { externalVerifiersFromEnv, generateDevSecret, supabaseAdminFromEnv } from './auth.ts';
import { devSeedsFromEnv } from './devseeds.ts';
import { devChecksFromEnv, devScenariosFromEnv } from './devscenarios.ts';
import { consoleLogger } from './errors.ts';
import { pushSenderFromEnv } from './push.ts';
import { PgStore } from './pgstore.ts';
import { SqliteStore, type Store } from './store.ts';
import { tokenCipherFromEnv } from './token-crypto.ts';

const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? '0.0.0.0';
const dbPath = process.env.DB_PATH ?? './korttipeli.sqlite';
let authSecret = process.env.AUTH_SECRET;
if (!authSecret) {
  authSecret = generateDevSecret();
  console.warn('VAROITUS: AUTH_SECRET puuttuu, käytetään satunnaista kehitysavainta. Tokenit mitätöityvät uudelleenkäynnistyksessä.');
}

const databaseUrl = process.env.DATABASE_URL;
const sslEnv = process.env.DATABASE_SSL as 'disable' | 'require' | 'no-verify' | undefined;
if (sslEnv && !['disable', 'require', 'no-verify'].includes(sslEnv)) throw new Error('DATABASE_SSL: disable | require | no-verify');
const tokenCipher = tokenCipherFromEnv(process.env, authSecret);
if (!process.env.TOKEN_ENCRYPTION_KEY && !process.env.TOKEN_ENCRYPTION_KEY_FILE) console.warn('TOKEN_ENCRYPTION_KEY puuttuu: Apple-tokenien salausavain johdetaan AUTH_SECRETistä (AUTH_SECRETin vaihto tekee tallennetuista tokeneista pureamattomia).');
const store: Store = databaseUrl ? await PgStore.open(databaseUrl, { ssl: sslEnv, tokenCipher }) : new SqliteStore(dbPath, { tokenCipher });
const dbLabel = databaseUrl ? 'postgres' : dbPath;
const pushSender = pushSenderFromEnv(process.env, consoleLogger);
const exchangeVerifiers = externalVerifiersFromEnv(store, process.env);
console.log(`Ulkoinen kirjautuminen: ${Object.keys(exchangeVerifiers).join(', ') || 'ei käytössä'}`);
const devSeeds = devSeedsFromEnv(process.env);
if (devSeeds) console.warn(`KEHITYSTILA: kiinteät siemenet käytössä (${Object.keys(devSeeds).join(', ')}) - älä käytä tuotannossa.`);
const devScenarios = devScenariosFromEnv(process.env);
if (devScenarios) console.warn('KEHITYSTILA: devScenario-pöydät sallittu (KP_DEV_SCENARIOS) - älä käytä tuotannossa.');
if (devChecksFromEnv(process.env)) console.warn('KEHITYSTILA: dev.check sallittu (KP_DEV_CHECKS) - älä käytä tuotannossa.');
const server = await createServer({ store, devSeeds, devScenarios, devChecks: devChecksFromEnv(process.env), port, host, authSecret, pushSender, exchangeVerifiers, supabaseAdmin: supabaseAdminFromEnv(process.env), appleSignIn: appleSignInFromEnv(process.env, consoleLogger), limits: { trustProxy: /^(1|true)$/i.test(process.env.TRUST_PROXY ?? '') } });
console.log(`Korttipelipalvelin kuuntelee ${server.address.host}:${server.address.port} (DB: ${dbLabel})`);

// Vanhentuneiden sessioiden ja WS-lippujen siivous (kerran tunnissa; ajastin ei pidä prosessia hengissä).
const PURGE_INTERVAL_MS = 60 * 60 * 1000;
const purge = async () => {
  try {
    const r = await server.purgeExpired();
    if (r.sessions > 0) console.log(`Siivottu ${r.sessions} vanhentunutta sessiota`);
    if (r.reports > 0) console.log(`Poistettu ${r.reports} yli 6 kk vanhaa chat-ilmoitusta`);
  } catch (e) {
    console.error('Sessioiden siivous epäonnistui', e);
  }
};
void purge();
setInterval(() => void purge(), PURGE_INTERVAL_MS).unref();

let stopping = false;
async function shutdown(): Promise<void> {
  if (stopping) return;
  stopping = true;
  await server.close();
  await pushSender.close?.();
  await store.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
