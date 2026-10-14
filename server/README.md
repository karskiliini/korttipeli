# server – auktoritatiivinen pelipalvelin

Node 24+ ajaa TypeScriptin suoraan (type stripping), ei käännösvaihetta. Riippuvuudet: `ws`;
HTTP on `node:http`, tallennus `node:sqlite` (kehitys) tai PostgreSQL (`pg`, tuotanto).

## Ajo
```
npm install
PORT=8080 DB_PATH=./korttipeli.sqlite AUTH_SECRET=<väh. 16 merkkiä> npm start -w server
```
| Muuttuja | Oletus | Selitys |
|---|---|---|
| `PORT` | 8080 | HTTP/WS-portti |
| `HOST` | 0.0.0.0 | Kuunteluosoite |
| `DB_PATH` | ./korttipeli.sqlite | SQLite-tiedosto (`:memory:` sallittu); käytössä kun `DATABASE_URL` ei ole asetettu |
| `DATABASE_URL` | – | Postgres-yhteysmerkkijono. Jos asetettu, käytetään Postgresia (`PgStore`) eikä SQLiteä. Skeema (`schema.pg.sql`) luodaan/päivitetään idempotentisti käynnistyksessä |
| `DATABASE_SSL` | (pg:n oletus / `sslmode`) | `disable` \| `require` (SSL + sertifikaatin tarkistus) \| `no-verify` (SSL ilman tarkistusta) |
| `APNS_KEY_P8`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID` | – | APNs token-pohjainen push (.p8 PEM-sisältö; `\n` sallittu). Jos jokin puuttuu, käytetään NoopSenderiä ja lokiin tulee rivi |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | – | Web Push (VAPID). Avaimet base64url (julkinen 65 tavua, yksityinen 32 tavua), subject `mailto:`- tai `https:`-osoite. Generoi: `node server/scripts/gen-vapid.ts mailto:sinä@example.com`. Jos jokin puuttuu tai avaimet ovat virheelliset, Web Push on pois (lokirivi) ja `GET /push/vapid-public-key` palauttaa `{publicKey:null}`. Älä vaihda avaimia tuotannossa: kaikki olemassa olevat selaintilaukset kuolevat |
| `TRUST_PROXY` | false | `1`/`true`: vieraskirjautumisen IP-raja käyttää `X-Forwarded-For`-otsakkeen viimeistä osoitetta eli luotetun proxyn lisäämää (yksi hyppy; vain luotetun käänteisproxyn takana; muuten otsake on huijattavissa) |
| `AUTH_SECRET` | satunnainen (varoitus lokiin) | Tokenien HMAC-avain; pakollinen tuotannossa, muuten tokenit mitätöityvät uudelleenkäynnistyksessä |
| `SUPABASE_JWT_SECRET` | – | Supabase-JWT:n HS256-salaisuus (Project Settings > API > JWT Secret). Ilman tätä HS256-tokeneita ei hyväksytä |
| `SUPABASE_URL` | – | Supabase-projektin URL (`https://<ref>.supabase.co`). Ottaa käyttöön ES256/RS256-tarkistuksen JWKS:llä (`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`) ja vaatii `iss` = `${SUPABASE_URL}/auth/v1`. Ilman kumpaakin Supabase-vaihto on pois (400) |
| `SUPABASE_SERVICE_ROLE_KEY` | – | Supabasen service role -avain (vain palvelimelle, ei koskaan asiakkaalle). Yhdessä `SUPABASE_URL`:n kanssa `DELETE /account` poistaa myös Supabase-käyttäjän (`DELETE ${SUPABASE_URL}/auth/v1/admin/users/<sub>`, otsakkeet `apikey` + `Authorization: Bearer`) ennen kuin paikallinen `external_id` nollataan. Epäonnistuminen (verkko, ei-2xx; 404 = jo poissa) kirjataan lokiin mutta ei estä paikallista poistoa. Ilman jompaakumpaa envistä vaihe ohitetaan |
| `APPLE_BUNDLE_IDS` | – | Pilkuilla erotetut sallitut `aud`-arvot (iOS-sovelluksen bundle id, web: Services ID). Tyhjä = Sign in with Apple pois päältä (400) |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SIGNIN_PRIVATE_KEY` / `APPLE_SIGNIN_PRIVATE_KEY_FILE` | – | Sign in with Apple -tunnuksen mitätöinti tilin poistossa (ks. alla). Team ID, "Sign in with Apple" -avaimen Key ID ja avaimen `.p8`-sisältö (PEM; `\n`-escapet kelpaavat) tai polku tiedostoon. Kaikkien pitää olla asetettu, muuten ominaisuus on pois (lokirivi käynnistyksessä) |
| `TOKEN_ENCRYPTION_KEY` / `TOKEN_ENCRYPTION_KEY_FILE` | johdetaan `AUTH_SECRET`istä | Applen refresh tokenien levossa-salauksen avain: base64, 32 tavua (`openssl rand -base64 32`), tai tiedostopolku. Virheellinen arvo kaataa käynnistyksen. Puuttuessa avain johdetaan HKDF:llä `AUTH_SECRET`istä (varoitus lokiin) |

### Postgres / Supabase
```
DATABASE_URL='postgresql://postgres.<ref>:<salasana>@aws-0-<alue>.pooler.supabase.com:5432/postgres' DATABASE_SSL=no-verify AUTH_SECRET=... npm start -w server
```
- Supabase: Project Settings > Database > Connection string. Pitkäikäiselle palvelimelle käytä suoraa yhteyttä (`db.<ref>.supabase.co:5432`) tai Session pooleria (portti 5432); Transaction pooler (6543) toimii myös, koska palvelin ei käytä valmisteltuja lauseita eikä session-tilaa.
- SSL: Supabase vaatii SSL:n. `DATABASE_SSL=require` tarkistaa sertifikaatin (tarvitsee Supabasen CA:n Node-luottamusketjuun); `no-verify` salaa mutta ei tarkista ketjua. Paikalliseen kantaan `disable`.
- Aikaleimat tallennetaan ISO 8601 -`TEXT`:nä (samat arvot kuin SQLitessä), JSON-sarakkeet ovat `JSONB`. Event login `moves` on uniikki `(game_id, seq)`; duplikaatti-seq hylätään tietokannassa. Taulut luodaan oletusskeemaan (`public`); Supabasessa ota tarvittaessa RLS käyttöön ilman policyja (palvelin käyttää suoraa yhteyttä, ei PostgREST-rajapintaa).
- Tallennuskerroksen vaihto ei vaadi migraatiota SQLitestä: tietoa ei siirretä automaattisesti.

Testit ja tyypit: `npx vitest run server --maxWorkers=2`, `npx tsc -p server`.
Postgres-testit (Store-sopimustestit ja migraatio) ajetaan vain kun `TEST_DATABASE_URL` on asetettu; `TEST_STORE=pg` ajaa myös kaikki palvelintestit Postgresia vastaan (jokainen testi saa oman väliaikaisen skeeman):
```
docker run -d --rm --name kp-pg -e POSTGRES_PASSWORD=pg -p 55432:5432 postgres:17
TEST_DATABASE_URL=postgres://postgres:pg@localhost:55432/postgres TEST_STORE=pg npx vitest run server
```

## Rajapinta
- REST: `GET /health`, `GET /games`, `GET /tables[?gameType=]` (julkiset pöydät), `POST /auth/guest {displayName, avatarId?}` → `{token, user}`, `POST /auth/exchange {provider:'supabase'|'apple', token, nonce?}` (Applella `nonce` pakollinen, ks. alla) → `{token, user}` (sama muoto kuin vieraskirjautuminen; virheellinen token 401, provider ei käytössä 400, IP-/globaaliraja `exchangesPerIpPerMin`/`exchangesGlobalPerMin` 30/600, ylitys 429), `POST /push/register` (Bearer-token; tallentaa push-tokenin; `platform` `apns` tai `webpush`), `GET /push/vapid-public-key` → `{publicKey: string|null}`, `POST /ws-ticket` (Bearer-token) → `{ticket, expiresInSec}`, `DELETE /account` (Bearer-token; tilin poisto, App Store 5.1.1(v)) → `{ok:true}`: poistaa sessiot, push-tokenit, ilmoitukset, katsojarivit ja ulkoisen tunnisteen, anonymisoi näyttönimen ("Poistettu pelaaja", `auth_provider='deleted'`), sulkee WS-yhteydet (4401), mitätöi WS-liput ja poistaa käyttäjän pöydistä (kesken pelin paikka → botti, odottavassa paikka vapautuu). Käyttäjärivi, paikat ja event logit jäävät, joten päättyneiden pelien uusinnat toimivat. Vanhentuneet sessiot ja liput siivotaan tunnin välein (`purgeExpired`, main.ts).
- WebSocket: `/ws`, joko otsake `Authorization: Bearer <token>` (natiiviasiakkaat) TAI `/ws?ticket=<lippu>` (selaimet, jotka eivät voi asettaa WS-otsakkeita). `?token=` ei ole tuettu (pitkäikäinen token ei saa päätyä URL:iin / proxy- ja palvelinlokeihin / selainhistoriaan). Palvelin ei lokita request-URL:eja eikä lippuja/tokeneita; käänteisproxyn pääsylokista kannattaa silti poistaa kyselyosa `/ws`-poluilta. Protokolla `shared/protocol/src/index.ts`. Viesti ≤ 16 kB, JSON; virheet `error`-viesteinä (`reqId` kaiutetaan). Pyyntö, jolla on `reqId`, saa `ok`- tai `error`-vastauksen.

## Chat-moderointi (App Store 1.2)
- **Sanasuodatin** (`chatfilter.ts`, sanalista `chat-filter-words.txt`): palvelin korvaa listan sanat tähdillä ennen jakelua (kokonainen sana, isot/pienet kirjaimet eivät merkitse, loppu-`*` sallii taivutukset, esim. `vittu*`). Lista on tarkoituksella pieni; kierrettyjä kirjoitusasuja ei tunnisteta. Lisää sanoja muokkaamalla tiedostoa.
- **Ilmoitus** `POST /reports` (Bearer) `{reportedUserId, tableId, text, reason}` (`reason`: `offensive` | `harassment` | `spam` | `other`) → `{ok:true}`. Tallentuu `reports`-tauluun (ilmoittaja, ilmoitettu, pöytä, viestin teksti max 300 merkkiä, syy, aika; sqlite + pg; uusi taulu `CREATE TABLE IF NOT EXISTS`, joten vanhat kannat migroituvat käynnistyksessä) ja kirjataan stdoutiin riville `CHAT-ILMOITUS {json}`. Operaattori käsittelee ilmoitukset itse (`SELECT * FROM reports ORDER BY created_at`); ei admin-käyttöliittymää. Palvelin varmistaa ilmoituksen: `text` on oltava täsmälleen se (suodatettu) teksti, jonka palvelin on viimeisen tunnin aikana (max 100 viestiä / pöytä, vain muistissa) välittänyt kyseiseltä lähettäjältä kyseisessä pöydässä, ja ilmoittajan on täytynyt olla viestin vastaanottaja (tai lähettäjä); muuten 404 `Viestiä ei löydy` (myös tuntematon pöytä). Tallennettava teksti on palvelimen muistama alkuperäinen, suodattamaton viesti, ei asiakkaan lähettämä. Raja `reportsPerUserPerHour` (10; ylitys 429). Ei voi ilmoittaa itseä; tuntematon käyttäjä 404.
- **Esto**: `GET /blocks` → `{blocked: UserSummary[]}`, `POST /blocks {userId}` (idempotentti; enintään `maxBlocksPerUser` = 200), `DELETE /blocks/<userId>` (kaikki Bearer). Tallennus `blocks`-tauluun (sqlite + pg, muistivälimuisti `blocks.ts`). Estäjälle ei jaeta estetyn lähettäjän `chat.message`-viestejä (esto on yksisuuntainen; lähettäjä näkee omansa). Chatia ei tallenneta eikä historiaa lähetetä liittyessä, joten uudelleenyhdistyksessä ei palaa vanhoja viestejä. Tilin poisto siivoaa estot molempiin suuntiin.
- **Katsojan hiljennys ja bannaus** (WS): `table.mute {tableId,userId}` / `table.unmute` hiljentää katsojan vain pyytäjän omassa näkymässä; `table.ban {tableId,userId}` poistaa katsojan pöydästä pysyvästi. Hiljennys on **palvelinpuolella** kuten esto: palvelin ei jaa hiljennetyn katsojan `chat.message`-viestejä hiljentäjälle (johdonmukaista eston kanssa; ilmoitusten vastaanottajalista pysyy totena eikä viesti voi vuotaa esim. uudelleenyhdistyksessä). Hiljennys on pöytäkohtainen ja vain muistissa (poistuu pöydän mukana ja palvelimen uudelleenkäynnistyksessä, jolloin katsojat poistetaan muutenkin); sallittu kenelle tahansa pöydän osallistujalle, kohteen pitää olla katsoja (`not_found` muuten), itseä ei voi hiljentää. Katsojalista kulkee `table.state.spectators: [{user, muted}]` (`muted` on vastaanottajakohtainen). Bannin saa tehdä vain pöydässä istuva ihmispelaaja (`forbidden` katsojalle/ulkopuoliselle); pelaajaa tai itseä ei voi bannata (`forbidden`), kohteen pitää olla katsoja (`not_found`). Bannattu saa `table.banned {tableId,message}` + `table.state` (mySeat null, spectating false) ja asiakas palaa lobbyyn; `table.spectate`/`table.join` palauttavat hänelle `forbidden`. Bannit tallentuvat `table_bans`-tauluun (sqlite + pg; `CREATE TABLE IF NOT EXISTS` migroi vanhat kannat; poistuvat pöydän mukana) ja ladataan restoressa.
- **Apple-refresh tokenien salaus levossa** (`src/token-crypto.ts`): `apple_tokens.refresh_token` tallennetaan AES-256-GCM:llä (`node:crypto`, ei riippuvuuksia) muodossa `v1:` + base64(iv[12] | tag[16] | ciphertext); user id on GCM:n AAD, joten riviä ei voi siirtää toiselle käyttäjälle. Salauksen tekevät `SqliteStore` ja `PgStore` (valinta `tokenCipher`), kutsujat näkevät selväkielisen tokenin. Avain: `TOKEN_ENCRYPTION_KEY[_FILE]` (sama malli kuin muissa salaisuuksissa) tai, jos sitä ei ole asetettu, HKDF-SHA256 `AUTH_SECRET`istä. Erillinen avain on suositeltava, koska `AUTH_SECRET`in vaihto (esim. sessioiden pakotettu nollaus) tekisi johdetulla avaimella salatuista tokeneista pureamattomia; avaimen vaihdon jälkeen vanhat tokenit eivät pure ja revoke ohitetaan (lokirivi), tilin poisto onnistuu silti. Vanhat selväkieliset rivit (ei `v1:`-etuliitettä) luetaan sellaisenaan ja salataan automaattisesti kannan avauksessa (SQLite ja Postgres) sekä viimeistään seuraavalla kirjoituksella; erillistä migraatioskriptiä ei tarvita.
- **Isännän siirto**: kun odottavan pöydän luoja (`createdBy`) poistuu (`table.leave` tai tilin poisto), isännyys siirtyy pöytään aiemmin istuneelle jäljelle jääneelle ihmiselle (`tables.created_by` päivittyy; `table.state` + `lobby.table` lähetetään). Istumisjärjestys on muistissa; uudelleenkäynnistyksen jälkeen järjestys on paikkajärjestys.

## Rakenne
- `store.ts` + `schema.sql`: `Store`-rajapinta (async) ja `SqliteStore`. `pgstore.ts` + `schema.pg.sql`: `PgStore` (`PgStore.open(url, opts)`, migraatio advisory-lukon sisällä).
- `auth.ts`: vieraskirjautuminen, `TokenAuth` (HMAC-SHA256, sessio tallennettu kantaan → mitätöitävissä), `AuthVerifier`-liitoskohta ja ulkoiset verifierit (ks. alla).
- `tables.ts`: pöydän elinkaari, paikat, katsojat, botit, aloitus, restore käynnistyksessä. `lobby.ts`: lobby-tilaukset ja jakelu. `hub.ts`: yhteysrekisteri.
- `session.ts`: `GameSession` = `init(seed)` + siirrot. Jokainen siirto: seq-tarkistus → `apply` (laillisuus) → tallennus event logiin → lähetys (oma `clientView` per paikka, katsojalle `spectator`, `game.event` suodatettuna `visibleTo`:n mukaan). Koukku `onTurnChanged(turnSeats, lastMover)` (vuoroajat, push ja pakotettu aikakatkaisu vain vuoropaikoille = `turnSeats`; valepaskan vuoron ulkopuolinen epäilijä on vain `activeSeats`issa ja `TurnInfo.turnSeats` erottaa ne) vuoroajalle/pushille/boteille (kutsutaan ennen näkymän lähetystä, jotta `TurnInfo.deadline` on tuore). Katsojalle pidetään historiaa (`spectatorDelayMoves`+1 tilaa).
- `clock.ts`: `Clock` (now/setTimeout/clearTimeout), `systemClock`, `ManualClock` (testit; `createServer({clock})`). `webpush.ts`: Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID, pelkkä `node:crypto`, ei riippuvuuksia), `CompositeSender` (alustan mukaan). `push.ts`: `PushSender`, `ApnsSender` (JWT ES256 `node:crypto`, HTTP/2 `node:http2`), `NoopSender`, `MemoryPushSender`, `pushSenderFromEnv`.
- `tickets.ts`: WS-liput. `ws.ts`: yhteydet, validointi, rate limit (oletus 20 viesti/s, purske 40), ping/pong. `bots.ts`: botti. `app.ts`: `createServer(...)`. `main.ts`: käynnistys.

## Pelin kulku
Paikkamäärä on kiinteä; peli alkaa heti kun kaikki paikat on täytetty (ihminen tai botti). Isäntä voi `table.start`-viestillä täyttää loput paikat boteilla ja aloittaa. Palvelimen käynnistyessä käynnissä olevat pelit toistetaan tietokannasta (siemen + siirrot) ja botit jatkavat. Valmis pöytä poistuu lobbystä `finishedLingerMs` (30 s) kuluttua.

## Katsojat (2.4)
`table.create {spectatorDelayMoves?: 0..100}` (oletus 0): katsojan `game.view`/`game.event` kuvaavat tilaa N siirtoa jäljessä (`seq` = viivästetty seq). Katsoja saa vain `spectator`-näkymän ja `visibleTo`-suodatetut (julkiset) tapahtumat. Pelin päättyessä viiveessä olevat tapahtumat ja lopputila toimitetaan heti ja `game.over` lähetetään. Katsojamäärä (`TableSummary.spectatorCount`) päivittyy lobbyyn liittyessä, poistuessa ja yhteyden katketessa.

## Vuoroaika ja push (2.5)
- `turnTimeoutSec > 0`: `TurnInfo.deadline` (ISO) asetetaan. Puolen välin kohdalla pelaaja saa `table.notice {kind:'turn_reminder'}` (+ push jos offline). Aikarajan umpeuduttua palvelin pelaa siirron `bots.ts`-logiikalla (`turn_timeout`-notice). 3 peräkkäisen aikakatkaisun jälkeen paikka on autopilotilla (`SeatInfo.autopilot`, `autopilot_on`): botti pelaa kunnes pelaaja tekee siirron itse tai yhdistää uudelleen (`autopilot_off`). Deadline on null autopilot-/bottivuoroilla. Restoren jälkeen vuoroajat alkavat alusta (ei pushia).
- `table.leave` kesken pelin: paikka siirtyy botille (`isBot`), poistuja saa `table.notice {kind:'replaced_by_bot'}` + `table.state` (`mySeat:null`), peli jatkuu.
- Push: lähetetään vain jos käyttäjällä ei ole yhtään WS-yhteyttä. Teksti "Sinun vuorosi – <Peli>, pöytä <n>", payloadissa `deepLink: korttipeli://table/<id>`. Enintään yksi `turn`- ja yksi `turn_reminder`-ilmoitus per vuoro; tallennetaan `notifications`-tauluun. APNs 410/BadDeviceToken poistaa tokenin. Web Push lähettää samat ilmoitukset (vuoro, muistutus) selaintilauksille; payload on salattu JSON `{title, body, deepLink, tableId, kind}`, TTL 1 h, urgency high, `Topic` korvaa saman lajin odottavan ilmoituksen. Virhe 404/410 poistaa tilauksen.

## Botit (2.6)
`createBotPicker`: satunnainen laillinen siirto, mutta `pickUp`/`draw`/`pass` vältetään jos muuta on. `table.create {fillWithBots:true}` täyttää kaikki muut paikat boteilla ja aloittaa heti. `test/allgames.test.ts` pelaa kaikki 8 peliä palvelimen kautta (1 ihminen + botit) loppuun.

### Valepaska: automaattinen accept ja botin epäily
- `GameModule.autoMove(state)` on valinnainen, aikariippumaton vihje `{move, seat, delayMs} | null`. Palvelin (`TableManager.scheduleAutoMove`, pöytäkohtainen ajastin injektoitavalla `clock`illa) pelaa vihjeen siirron session jonon ja event login kautta, jos tila ei ole muuttunut (`seq`-tarkistus) `delayMs` kuluessa; mikä tahansa siirto (epäily, manuaalinen accept) mitätöi ajastimen. Paskahousun valepaska: ilmoitettu kaato (`burnPending`) hyväksytään vuorossa olevan puolesta **4 s** kuluttua (`BURN_AUTO_ACCEPT_MS`), ellei kukaan epäile. Viive ylikirjoitetaan `createServer({ autoMoveDelayMs })`. Vuoroaika, autopilot ja botit eivät muutu (botti voi silti itse epäillä/hyväksyä aiemmin).
- Botti epäilee valepaskassa todennäköisyyden mukaan (`lieProbability`/`challengeProbability` `bots.ts`:ssä): varmasti mahdoton ilmoitus aina; muuten arvio valheen todennäköisyydestä omasta kädestä + lyöjän käsikoosta (hypergeometrinen) ja rehellisyysprioristä 0,8, epäilytodennäköisyys ~3–60 % (kaato ja iso pino painavat enemmän). Myös vuoron ulkopuoliset botit harkitsevat epäilyä (`BotPicker` voi palauttaa `null` = ei epäile); satunnaisuus botin omasta siemenellisestä PRNG:stä.

## Rajat (`createServer({ limits })`, oletukset `src/limits.ts`)
| Asetus | Oletus | Selitys |
|---|---|---|
| `maxTablesPerUser` | 5 | Käyttäjän luomat pöydät (waiting + playing, myös `fillWithBots`); ylitys → `conflict`. Paikka varataan synkronisesti ennen ensimmäistä awaitia |
| `maxTables` | 2000 | Pöytiä yhteensä (waiting + playing) |
| `maxConnectionsPerUser` | 5 | WS-yhteyksiä / käyttäjä; uuden tullessa **vanhin suljetaan** (koodi 4000) |
| `maxSpectatorsPerTable` | 50 | Katsojia / pöytä (`table_full`) |
| `maxSpectatedTablesPerUser` | 10 | Yhtä aikaa katsottavia pöytiä / käyttäjä (`conflict`) |
| `maxQueuedMessages` | 100 | Yhden yhteyden käsittelemättömien viestien jono; ylitys → `rate_limited` + yhteys suljetaan (1008) |
| `waitingTableTtlMs` | 30 min | Odottava pöytä poistetaan (`lobby.tableRemoved`), kun yksikään istuva ihminen ei ole ollut yhteydessä näin kauan (injektoitava `clock`) |
| `guestLoginsPerIpPerMin` / `guestLoginsGlobalPerMin` | 20 / 600 | `POST /auth/guest` -rajat; IP-map siivotaan minuutin välein |
| `sessionCheckIntervalMs` | 60 s | Avoimen WS-yhteyden session tarkistus viestin yhteydessä (+ pingin yhteydessä); vanhentunut/mitätöity sessio → yhteys suljetaan (4401) |
| `wsTicketTtlMs` / `maxWsTicketsPerUser` / `maxWsTickets` / `wsTicketIssuesPerUserPerMin` | 30 s / 5 / 10 000 / 30 | WS-lippu (`POST /ws-ticket`), ks. alla |
| `reportsPerUserPerHour` / `maxBlocksPerUser` | 10 / 200 | Chat-ilmoitukset / tunti (429) ja estettyjen määrä / käyttäjä (`conflict`) |
| `trustProxy` | false | Ks. `TRUST_PROXY` |

### WS-lippu (`tickets.ts`)
`POST /ws-ticket` (Bearer-token, vastaus `Cache-Control: no-store`) antaa lipun: 32 tavua CSPRNG:stä (base64url, 43 merkkiä), voimassa `wsTicketTtlMs` (30 s), kertakäyttöinen (kulutetaan upgradessa, myös epäonnistuneessa), sidottu käyttäjään ja sessioon. Vain muistissa (Map; vanhentuneet siivotaan jokaisella luonnilla), eli ei jaeta usean prosessin kesken: lippu pitää lunastaa samalta instanssilta, joka sen antoi (sticky routing tai yksi instanssi). Lipulla avattu yhteys käyttäytyy kuin tokenilla avattu: sessiota valvotaan samoin ja vanhentunut/mitätöity sessio sulkee yhteyden (4401). Rajat (`limits`): `wsTicketTtlMs` 30 s, `maxWsTicketsPerUser` 5 (ylitys poistaa käyttäjän vanhimman lipun), `maxWsTickets` 10 000 (ylitys poistaa kaikkien vanhimman lipun — kokonaisraja ei koskaan estä myöntämistä, joten lippuja keräämällä ei voi estää muiden yhteyksiä), `wsTicketIssuesPerUserPerMin` 30 (ylitys → 429 `rate_limited`).

`POST /push/register` poistaa saman tokenin muilta käyttäjiltä (yksi laite = viimeisin käyttäjä).

## Web Push (VAPID)
- Toteutus `src/webpush.ts` ilman uusia riippuvuuksia: sisältösalaus RFC 8291 (`aes128gcm`, ECDH P-256 + HKDF, yksi tietue, enintään 4096 tavua) ja VAPID-JWT RFC 8292 (ES256, `aud` = push-palvelun origin, voimassa 12 h, välimuistissa origin-kohtaisesti). Salaus on testattu RFC 8291 §5:n esimerkkivektorilla. Syy omaan toteutukseen: protokolla on lyhyt ja vektorilla todennettavissa, eikä `web-push`-paketin (jolla on omat riippuvuutensa) tuonti ole tarpeen.
- Token = `PushSubscription`-JSON `{"endpoint":"https://…","keys":{"p256dh":"…","auth":"…"}}`. `POST /push/register` validoi tiukasti: endpoint https, ≤ 512 merkkiä, ei tunnuksia/fragmenttia, portti 443, isäntä vain `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com` tai `*.notify.windows.com` (SSRF-esto: muita isäntiä ei kutsuta, IP-osoitteet/localhost hylätään); `p256dh` = kelvollinen P-256-piste (65 tavua), `auth` = 16 tavua. Tallennetaan kanonisena JSONina (ylimääräiset kentät pois). Lähetys tarkistaa saman uudelleen (kannan vanhat rivit) eikä seuraa uudelleenohjauksia (`redirect: 'error'`), aikaraja 10 s. Ilman VAPID-asetuksia webpush-rekisteröinti palauttaa 400.
- Testit: `server/test/webpush.test.ts`.

## Ulkoinen kirjautuminen (Supabase, Sign in with Apple)
- `POST /auth/exchange` validoi ulkoisen tokenin ja antaa oman sessiotokenin (`TokenAuth.issue`); WS/REST näkevät vain omia tokeneita, ulkoista JWT:tä ei hyväksytä Bearer-tokenina suoraan.
- `SupabaseJwtVerifier`: HS256 vain `SUPABASE_JWT_SECRET`illä (`timingSafeEqual`), ES256 (raw r||s) / RS256 vain JWKS:llä ja `kid`-täsmäyksellä; alg-whitelist (ei `none`, ei algoritmisekaannusta: kty/crv sidottu algoritmiin). Tarkistaa `exp`, `nbf`, `aud` = `authenticated`, `iss` (kun `SUPABASE_URL` annettu), `sub`.
- `AppleIdentityVerifier`: RS256, JWKS `https://appleid.apple.com/auth/keys`, `iss` `https://appleid.apple.com`, `aud` ∈ `APPLE_BUNDLE_IDS`, `exp`. **Nonce**: asiakas generoi satunnaisen `rawNonce`n, asettaa `request.nonce = sha256hex(rawNonce)` ja lähettää `rawNonce`n `/auth/exchange`-pyynnön kentässä `nonce`; palvelin vaatii sen (puuttuu → 400) ja vertaa `sha256hex(nonce)` tokenin `nonce`-claimiin (ei täsmää/puuttuu → 401). Lisäksi jo käytetty identity token (sha256) muistetaan `exp`-aikaan asti ja toinen käyttökerta hylätään (401); muisti on prosessikohtainen ja rajattu (10 000 tokenia, vanhin pudotetaan).
- `JwksClient`: välimuisti 10 min, uudelleenhaku tuntemattomalla `kid`:llä enintään kerran 30 s, haun epäonnistuessa vanhat avaimet säilyvät; haku `redirect: 'error'`, 5 s aikaraja, ≤ 64 kB. `fetch` ja `now` ovat injektoitavissa (testeissä ei verkkoa).
- Käyttäjä haetaan/luodaan `Store.findOrCreateExternalUser`:lla (`auth_provider` + `external_id` = `sub`; uniikki osittaisindeksi `users_external`, atominen). Näyttönimi on aina `Pelaaja` (myös Supabase): sähköpostista ei johdeta nimeä, koska nimi näkyy muille pelaajille; sähköpostia ei tallenneta. Pelaaja voi vaihtaa nimen asiakkaassa.
- Poistettu tili (`auth_provider='deleted'`): `TokenAuth.issue` ei myönnä sille sessiota (kilpailu rinnakkaisen exchangen kanssa → 401) ja `TokenAuth.verify` hylkää sen tokenit, joten REST ja WS (myös upgrade ja lippu) kieltäytyvät. Sama Supabase/Apple-tunnus luo seuraavalla kirjautumisella uuden tilin, koska `external_id` on nollattu.
- **Apple-tunnuksen mitätöinti tilin poistossa (App Store 5.1.1(v))** (`src/apple-signin.ts`), käytössä vain kun `APPLE_TEAM_ID`, `APPLE_KEY_ID` ja `APPLE_SIGNIN_PRIVATE_KEY[_FILE]` on asetettu:
  - `POST /auth/exchange` (provider `apple`) hyväksyy valinnaisen kentän `authorizationCode` (iOS: `ASAuthorizationAppleIDCredential.authorizationCode` UTF-8-merkkijonona). Kun ominaisuus on päällä ja koodi annettu, palvelin vaihtaa sen `POST https://appleid.apple.com/auth/token` (`grant_type=authorization_code`, form-koodattu) ja tallentaa saadun `refresh_token`in tauluun `apple_tokens` (yksi per käyttäjä; uusi kirjautuminen korvaa vanhan). `client_id` on varmennetun identity tokenin `aud` (bundle id). Koodin vaihdon epäonnistuminen kirjataan lokiin eikä estä kirjautumista. Taulu luodaan `CREATE TABLE IF NOT EXISTS` -skeemassa, joten vanhat SQLite- ja Postgres-kannat päivittyvät käynnistyksessä. Tokenia ei salata levossa (suojaa kanta kuten `AUTH_SECRET`).
  - Client secret on ES256-JWT (`iss` = team id, `sub` = client id, `aud` = `https://appleid.apple.com`, `kid` = key id, voimassa 5 min), allekirjoitettu `node:crypto`lla (`ieee-p1363`).
  - `DELETE /account` mitätöi tallennetun refresh tokenin (`POST https://appleid.apple.com/auth/revoke`: `client_id`, `client_secret`, `token`, `token_type_hint=refresh_token`) ennen paikallista poistoa; virhe kirjataan mutta ei koskaan estä poistoa. Tokenrivi poistetaan tilin mukana.
  - Ilman asetuksia mitään Apple-kutsuja ei tehdä. HTTP-kutsut kulkevat injektoitavan fetchin kautta (`AppleSignInClient`), testit eivät kutsu Applea (`server/test/apple-signin.test.ts`).
- Testit: `server/test/auth-external.test.ts`.

### Kirjautumisen konfigurointi
Vieraskirjautuminen toimii ilman asetuksia. Ulkoiset tavat ovat pois, kunnes sekä palvelin että asiakas on konfiguroitu:

| Kirjautuminen | Palvelin (env) | Web (Vite env, build-aikainen) | iOS/macOS (build-asetus → Info.plist) |
|---|---|---|---|
| Sähköposti (Supabase OTP) | `SUPABASE_URL` (ES256/RS256, JWKS) ja/tai `SUPABASE_JWT_SECRET` (HS256) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `KORTTIPELI_SUPABASE_URL`, `KORTTIPELI_SUPABASE_ANON_KEY` → `KorttipeliSupabaseURL`, `KorttipeliSupabaseAnonKey` |
| Sign in with Apple | `APPLE_BUNDLE_IDS` (esim. `fi.korttipeli.app`); tunnuksen mitätöinti lisäksi `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SIGNIN_PRIVATE_KEY[_FILE]` | – (ei vielä webissä) | `KORTTIPELI_APPLE_SIGNIN=YES` → `KorttipeliAppleSignIn`; entitlement `com.apple.developer.applesignin` (ks. `ios/README.md`) |

Supabasessa: Authentication > Providers > Email päälle, sähköpostipohjaan `{{ .Token }}` (6-numeroinen koodi; oletuspohjan magic link ei riitä koodikirjautumiseen). Asiakkaat kutsuvat `POST /auth/v1/otp` ja `/auth/v1/verify` ja vaihtavat saadun `access_token`in `POST /auth/exchange`lla; anon-avain on julkinen, JWT-salaisuutta ei koskaan anneta asiakkaalle.
