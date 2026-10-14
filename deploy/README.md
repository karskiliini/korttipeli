# Hosting (SPEC 5.2) - valmistelu

Tässä on vain valmisteet: mitään ei ole julkaistu, verkkotunnusta ei ole rekisteröity eikä pilviresursseja luotu.

## Rakenne
- `Dockerfile` (repon juuressa), kaksi kohdetta:
  - `server` (oletus): Node 24 (alpine) ajaa `server/src/main.ts` suoraan (type stripping), `node:sqlite` mukana. Vain tuotantoriippuvuudet (`npm ci --omit=dev -w server`), ei-root-käyttäjä (`node`), `HEALTHCHECK` kutsuu `GET /health`. SQLite-tiedosto on `/data`-volyymissa.
  - `caddy`: Caddy 2 + `web/dist` (`/srv`) + `deploy/Caddyfile`.
- `deploy/Caddyfile`: tarjoilee web:n (SPA-fallback), `/api/*` -> palvelin etuliite poistaen (`handle_path`), `/ws` -> palvelin (WebSocket). Pääsylokista poistetaan kyselyosan `ticket`/`token`-parametrit; `Authorization` on Caddyn oletuksena `REDACTED`. Palvelimen ajo `TRUST_PROXY=1` (Caddy asettaa `X-Forwarded-For`).
- `deploy/docker-compose.yml`: `server` + `caddy`, valinnainen `postgres`-profiili. Palvelimen porttia ei julkaista.

## Paikallinen ajo
Repon juuresta:
```
export AUTH_SECRET=$(openssl rand -hex 32)
docker compose -f deploy/docker-compose.yml up --build        # SQLite-volyymi, http://localhost:8080
```
Portti: `HTTP_PORT=18080`. Tarkistus:
```
curl -i localhost:8080/                         # web
curl -i localhost:8080/api/health               # {"ok":true}
curl -X POST -H 'content-type: application/json' -d '{"displayName":"Testi"}' localhost:8080/api/auth/guest
```
Postgres:
```
export POSTGRES_PASSWORD=salasana DATABASE_URL=postgres://korttipeli:salasana@postgres:5432/korttipeli
docker compose -f deploy/docker-compose.yml --profile postgres up --build
```
Purku: `docker compose -f deploy/docker-compose.yml down -v` (`-v` poistaa myös datavolyymit). Mallitiedosto muuttujille: `deploy/env.example` (kopioi `deploy/.env`, gitignorattu).

## Ympäristömuuttujat (palvelin; täysi lista `server/README.md`)
| Muuttuja | Selitys |
|---|---|
| `AUTH_SECRET` | Pakollinen tuotannossa (väh. 16 merkkiä), compose vaatii. Vaihto mitätöi tokenit |
| `DATABASE_URL`, `DATABASE_SSL` | Tyhjä = SQLite (`DB_PATH=/data/korttipeli.sqlite`). Postgresissa skeema luodaan käynnistyksessä. Hallitussa kannassa tyypillisesti `DATABASE_SSL=require` tai `no-verify` |
| `TRUST_PROXY` | `1` proxyn takana (compose asettaa) |
| `APNS_KEY_P8`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID` | iOS-push; puuttuessa pois käytöstä |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push; puuttuessa pois käytöstä |
| `SITE_ADDRESS` (Caddy) | Verkkotunnus, esim. `pelit.example.fi` -> automaattinen TLS. Oletus `:80` |
| `HTTP_PORT` (compose) | Paikallinen isäntäportti, oletus 8080 |

## TLS
Kun `SITE_ADDRESS` on verkkotunnus, Caddy hakee ja uusii Let's Encrypt -sertifikaatin itse (portit 80 ja 443 auki, DNS A/AAAA osoittaa koneeseen). Sertifikaatit säilyvät `caddy-data`-volyymissa; älä poista sitä turhaan (tiheät uudet haut osuvat Let's Encryptin rajoihin). Paikallisesti TLS ei ole käytössä.

## Fly.io (vain ohje)
Palvelin yksin Flyssä, TLS Flyn reunalla. Esimerkkiasetukset: `deploy/fly.toml.example` (kopioi juureen `fly.toml`).
1. `fly launch --no-deploy --copy-config` (luo appin), `fly volumes create korttipeli_data --size 1 --region arn`.
2. `fly secrets set AUTH_SECRET=... [DATABASE_URL=... DATABASE_SSL=require APNS_*=... VAPID_*=...]`.
3. `fly deploy`. Yksi kone (SQLite + muistissa olevat WS-yhteydet/ajastimet eivät skaalaudu vaakasuunnassa).
4. Verkkotunnus: `fly certs add <domain>` + DNS-tietueet.
Web erikseen: `npm run build -w web`, tarjoile `web/dist` esim. staattisena sivustona; sen pitää olla samassa originissa kuin `/api` ja `/ws` (tai lisää Flyssä Caddy-kohde toiseksi appiksi, `UPSTREAM=<palvelin-app>.internal:8080`).

## Railway (vain ohje)
1. Uusi projekti GitHub-repon pohjalta; palvelun Dockerfile on `Dockerfile`, `server` on Dockerfilen viimeinen vaihe eli oletuskohde, joten target-valintaa ei tarvita. Railway ei välttämättä salli `VOLUME`-käskyä Dockerfilessä — jos build kaatuu siihen, poista rivi ja liitä Railwayn volyymi polkuun `/data` (tarkistamatta, ei verkkoyhteyttä dokumentaatioon).
2. Muuttujat: `AUTH_SECRET`, `TRUST_PROXY=1`, `PORT=8080`. Lisää Postgres-plugin ja aseta `DATABASE_URL` sen viitteestä (Railwayn sisäverkossa `DATABASE_SSL=disable`), tai liitä volyymi polkuun `/data` SQLiteä varten.
3. Healthcheck-polku `/health`. Railway tarjoaa TLS:n ja `*.up.railway.app`-osoitteen; oma verkkotunnus Settings > Networking.
4. Web: toinen palvelin `caddy`-targetilla (`UPSTREAM=<palvelin>.railway.internal:8080`, `SITE_ADDRESS=:80`) tai staattinen web muualla samaan originiin reititettynä.

## Verkkotunnus (SPEC §8, tarkistettu 13.10.2026, ei varattu)
Vapaita RDAP:n mukaan: `korttipoyta.fi`, `korttipöytä.fi` (`xn--korttipyt-32a9q.fi`), `pelipoyta.fi`. Varattuja: `korttipelit.fi`, `korttipeli.fi`. Vapaus on hetkellinen; varmista rekisteröijältä ennen ostoa.

## CI
`.github/workflows/ci.yml` job `docker` ajaa `docker build` molemmille kohteille (ei pushia).
