-- Korttipelipalvelimen skeema (SPEC §5). Kirjoitettu SQLite-murteella, mutta pidetty
-- Postgres-yhteensopivana: Postgresissa TEXT-sarakkeet JSON:lle -> JSONB, aikaleimat
-- TEXT (ISO 8601) -> TIMESTAMPTZ, is_bot INTEGER -> BOOLEAN.
-- Skeema on idempotentti (IF NOT EXISTS); schema_version-taulu kirjaa version.

CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL,
  avatar_id     TEXT NOT NULL,
  auth_provider TEXT NOT NULL DEFAULT 'guest',   -- guest | apple | supabase
  external_id   TEXT,                            -- ulkoisen tunnistajan sub
  created_at    TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS users_external ON users(auth_provider, external_id) WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS tables (
  id               TEXT PRIMARY KEY,
  game_type        TEXT NOT NULL,
  variant_config   TEXT NOT NULL,                -- JSONB
  seats            INTEGER NOT NULL,
  visibility       TEXT NOT NULL,                -- public | private
  status           TEXT NOT NULL,                -- waiting | playing | finished
  created_by       TEXT NOT NULL REFERENCES users(id),
  turn_timeout_sec INTEGER NOT NULL DEFAULT 0,
  spectator_delay_moves INTEGER NOT NULL DEFAULT 0,
  pile_inspect     INTEGER,                        -- NULL = pelin oletus
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tables_status ON tables(status);

CREATE TABLE IF NOT EXISTS seats (
  table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  idx      INTEGER NOT NULL,
  user_id  TEXT REFERENCES users(id),
  is_bot   INTEGER NOT NULL DEFAULT 0,           -- BOOLEAN
  bot_avatar TEXT,                                -- bottipaikan hahmo (pysyvä)
  vacated  INTEGER NOT NULL DEFAULT 0,           -- BOOLEAN; ihmisen kesken pelin jättämä paikka (vapautuu uusinnassa)
  PRIMARY KEY (table_id, idx)
);

CREATE TABLE IF NOT EXISTS games (
  id             TEXT PRIMARY KEY,
  table_id       TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  seed           TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  started_at     TEXT NOT NULL,
  ended_at       TEXT,
  result         TEXT,                           -- JSONB
  dealer         INTEGER                         -- uusinnan jakaja (paikka); NULL = pelin oletus
);
CREATE INDEX IF NOT EXISTS games_table ON games(table_id);

-- Event log: tila = init(seed) + siirrot järjestyksessä.
CREATE TABLE IF NOT EXISTS moves (
  game_id    TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  seat_index INTEGER NOT NULL,
  payload    TEXT NOT NULL,                      -- JSONB
  created_at TEXT NOT NULL,
  PRIMARY KEY (game_id, seq)
);

CREATE TABLE IF NOT EXISTS spectators (
  table_id  TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (table_id, user_id)
);

CREATE TABLE IF NOT EXISTS apple_tokens (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  client_id     TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_tokens (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform    TEXT NOT NULL,                     -- apns | webpush
  token       TEXT NOT NULL,
  environment TEXT,
  lang        TEXT,                              -- fi | en (push-ilmoitusten kieli; NULL = fi)
  created_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, token)
);

CREATE TABLE IF NOT EXISTS notifications (
  id      TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
  kind    TEXT NOT NULL,
  sent_at TEXT NOT NULL
);

-- Chat-moderointi (App Store 1.2): käyttäjän estot ja ilmoitukset. Uudet taulut -> IF NOT EXISTS riittää vanhoille kannoille.
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);

-- Pöytäkohtaiset bannit (katsojan poisto pöydästä). Uusi taulu -> IF NOT EXISTS riittää vanhoille kannoille.
CREATE TABLE IF NOT EXISTS table_bans (
  table_id  TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  banned_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (table_id, user_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id               TEXT PRIMARY KEY,
  reporter_id      TEXT NOT NULL REFERENCES users(id),
  reported_user_id TEXT NOT NULL REFERENCES users(id),
  table_id         TEXT NOT NULL,                -- ei viiteavainta: pöytä voi poistua, ilmoitus säilyy
  message_text     TEXT NOT NULL,
  reason           TEXT NOT NULL,
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_created ON reports(created_at);

-- Tilin poistossa chat-ilmoitusten (reports) käyttäjätunnisteet vaihdetaan tähän kiinteään käyttäjään, jotta
-- ilmoitusta ei voi enää yhdistää poistettuun käyttäjään eikä hänen pelihistoriaansa (viiteavain vaatii rivin).
-- auth_provider 'deleted' -> ei koskaan sessiota eikä tokenia (ks. auth.ts). Idempotentti: vanhat kannat saavat rivin käynnistyksessä.
INSERT INTO users (id, display_name, avatar_id, auth_provider, external_id, created_at)
  VALUES ('deleted', 'Poistettu pelaaja', 'default', 'deleted', NULL, '1970-01-01T00:00:00.000Z')
  ON CONFLICT DO NOTHING;

INSERT INTO schema_version (version) SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM schema_version);
