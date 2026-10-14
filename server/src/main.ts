// Käynnistys: PORT, HOST, DB_PATH, AUTH_SECRET, TRUST_PROXY.
import { createServer } from './app.ts';
import { generateDevSecret } from './auth.ts';
import { consoleLogger } from './errors.ts';
import { pushSenderFromEnv } from './push.ts';
import { SqliteStore } from './store.ts';

const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? '0.0.0.0';
const dbPath = process.env.DB_PATH ?? './korttipeli.sqlite';
let authSecret = process.env.AUTH_SECRET;
if (!authSecret) {
  authSecret = generateDevSecret();
  console.warn('VAROITUS: AUTH_SECRET puuttuu, käytetään satunnaista kehitysavainta. Tokenit mitätöityvät uudelleenkäynnistyksessä.');
}

const store = new SqliteStore(dbPath);
const pushSender = pushSenderFromEnv(process.env, consoleLogger);
const server = await createServer({ store, port, host, authSecret, pushSender, limits: { trustProxy: /^(1|true)$/i.test(process.env.TRUST_PROXY ?? '') } });
console.log(`Korttipelipalvelin kuuntelee ${server.address.host}:${server.address.port} (DB: ${dbPath})`);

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
