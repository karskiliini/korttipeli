# server – auktoritatiivinen pelipalvelin

Node 24+ ajaa TypeScriptin suoraan (type stripping), ei käännösvaihetta. Riippuvuudet: `ws`;
HTTP on `node:http`, tallennus `node:sqlite`.

## Ajo
```
npm install
PORT=8080 DB_PATH=./korttipeli.sqlite AUTH_SECRET=<väh. 16 merkkiä> npm start -w server
```
| Muuttuja | Oletus | Selitys |
|---|---|---|
| `PORT` | 8080 | HTTP/WS-portti |
| `HOST` | 0.0.0.0 | Kuunteluosoite |
| `DB_PATH` | ./korttipeli.sqlite | SQLite-tiedosto (`:memory:` sallittu) |
| `AUTH_SECRET` | satunnainen (varoitus lokiin) | Tokenien HMAC-avain; pakollinen tuotannossa, muuten tokenit mitätöityvät uudelleenkäynnistyksessä |

Testit ja tyypit: `npx vitest run server --maxWorkers=2`, `npx tsc -p server`.

## Rajapinta
- REST: `GET /health`, `GET /games`, `GET /tables[?gameType=]` (julkiset pöydät), `POST /auth/guest {displayName, avatarId?}` → `{token, user}`, `POST /push/register` (Bearer-token; tallentaa push-tokenin, lähetys tulee vaiheessa 2.5).
- WebSocket: `/ws?token=…`, protokolla `shared/protocol/src/index.ts`. Viesti ≤ 16 kB, JSON; virheet `error`-viesteinä (`reqId` kaiutetaan). Pyyntö, jolla on `reqId`, saa `ok`- tai `error`-vastauksen.

## Rakenne
- `store.ts` + `schema.sql`: `Store`-rajapinta (async, jotta Postgres/Supabase-toteutus on mahdollinen) ja `SqliteStore`.
- `auth.ts`: vieraskirjautuminen, `TokenAuth` (HMAC-SHA256, sessio tallennettu kantaan → mitätöitävissä), `AuthVerifier`-liitoskohta (Supabase/Apple-stubit, TODO).
- `tables.ts`: pöydän elinkaari, paikat, katsojat, botit, aloitus, restore käynnistyksessä. `lobby.ts`: lobby-tilaukset ja jakelu. `hub.ts`: yhteysrekisteri.
- `session.ts`: `GameSession` = `init(seed)` + siirrot. Jokainen siirto: seq-tarkistus → `apply` (laillisuus) → tallennus event logiin → lähetys (oma `clientView` per paikka, katsojalle `spectator`, `game.event` suodatettuna `visibleTo`:n mukaan). Koukku `onTurnChanged(activeSeats)` vuoroajalle/pushille (2.5).
- `ws.ts`: yhteydet, validointi, rate limit (oletus 20 viesti/s, purske 40), ping/pong. `bots.ts`: botti. `app.ts`: `createServer(...)`. `main.ts`: käynnistys.

## Pelin kulku
Paikkamäärä on kiinteä; peli alkaa heti kun kaikki paikat on täytetty (ihminen tai botti). Isäntä voi `table.start`-viestillä täyttää loput paikat boteilla ja aloittaa. Palvelimen käynnistyessä käynnissä olevat pelit toistetaan tietokannasta (siemen + siirrot) ja botit jatkavat. Valmis pöytä poistuu lobbystä `finishedLingerMs` (30 s) kuluttua.
