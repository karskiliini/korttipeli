# web – selainasiakas (PC)

Vite + React + TypeScript (strict). Puhuu samaa WS/REST-protokollaa kuin iOS-asiakas (`shared/protocol`);
sääntöeditori ja hover-yhteenveto käyttävät enginen `defaultConfig`/`summarizeConfig`-funktioita (ei kopioitua logiikkaa).

## Ajo
```
npm install                 # juuressa
npm start -w server         # palvelin, oletus :8080
npm run dev -w web          # http://localhost:5173
```
Dev-proxy (`vite.config.ts`): `/api/*` -> palvelin (etuliite poistetaan; REST on palvelimella juuressa), `/ws` -> palvelin (WebSocket).
Palvelimen osoite: `KORTTIPELI_SERVER=http://host:port npm run dev -w web`. Tuotannossa sama origin: käänteisproxyn pitää
välittää `/ws` palvelimelle ja `/api/*` palvelimelle etuliite poistaen.

`npm run build -w web` -> `web/dist` (kopioi myös `assets/avatars` ja `assets/cards` polkuihin `/avatars/<id>.svg`, `/cards/<variantti>/<kortti>.svg`;
devissä sama middlewarella). Ei julkaisua/deployausta.

Savutesti (oikea AppController + GameConnection Nodessa, vaatii käynnissä palvelimen ja dev-proxyn):
`node web/scripts/smoke.ts http://localhost:5173` – vieras kirjautuu, luo pöydän boteilla, näkee pelinäkymän, tekee siirron, poistuu.

## Sähköpostikirjautuminen (valinnainen)
`VITE_SUPABASE_URL` ja `VITE_SUPABASE_ANON_KEY` (ks. `env.example`, kopioi nimellä `.env.local`, luetaan buildin aikana) ottavat käyttöön sähköpostikoodikirjautumisen:
`src/net/supabase.ts` kutsuu Supabase Authin REST-rajapintaa suoraan (`/auth/v1/otp`, `/auth/v1/verify`; ei supabase-js:ää) ja
`controller.signInExternal` vaihtaa `access_token`in omaksi sessioksi (`POST /auth/exchange`). Ilman asetuksia vaihtoehto on piilossa. Palvelimen puolen asetukset: `server/README.md` "Kirjautumisen konfigurointi".

## Rakenne
- `src/net/connection.ts` – WS-asiakas: `url` voi olla funktio, joka hakee kertakäyttölipun (`/ws?ticket=`) ennen jokaista yhteyttä ja uudelleenyhdistystä (401 → kuten 4401, verkkovirhe → backoff), reqId-vastaukset (`request()`), ping, uudelleenyhdistys (backoff), sulkukoodit 4401 (sessio vanhentui) / 4000 (korvattu). Socket ja ajastimet injektoitavissa.
- `src/net/rest.ts` – `POST /auth/guest`, `POST /auth/exchange` ja `fetchWsTicket` (`POST /api/ws-ticket`, Authorization: Bearer; palvelin antaa 30 s kertakäyttölipun). Sessiotoken ei koskaan mene WS-osoitteeseen.
- `src/state/reducer.ts` – puhdas tila + palvelinviestien redusointi, lobbyn ryhmittely. `controller.ts` – toiminnot (liity, seuraa, siirto, chat, resync, token localStoragessa). `useApp.ts` – React-hookit.
- `src/game/` – `cards.ts` (indeksit, suomalaiset 1/11/12/13), `moves.ts` (valinta -> siirtopainikkeet, himmennys, pikasiirto), `layout.ts` (paikkageometria, vuoroajastin, paikkojen tiedot), `eventText.ts` (pelikohtaiset lokirivit), `config.ts` (esiasetukset), `avatars.ts`.
- `src/components/` – Login, Lobby (+hover-sääntöpopover), CreateTable + RuleEditor (skeemasta), TableScreen (soikea huopa, paikat kehällä, pinot, käsi viuhkana, loki/chat, tulosikkuna, katsojatila), CardView (valmis SVG `assets/cards`-hakemistosta; jos puuttuu, piirretään itse), Avatar (`/avatars/<id>.svg`, varalla nimikirjaimet).
- Pöytälinkki: `#/table/<id>`. "Suomalaiset indeksit" -valinta pöydän yläpalkissa (localStorage) vaihtaa myös kortti-SVG-variantin (`finnish`).

## Web Push
- `public/sw.js` (service worker, rekisteröidään osoitteeseen `/sw.js`): `push` näyttää ilmoituksen (payload `{title, body, tableId, kind}`), `notificationclick` fokusoi olemassa olevan välilehden ja avaa `#/table/<id>` tai avaa uuden ikkunan.
- `src/net/push.ts`: `enableWebPush` – hakee `GET /api/push/vapid-public-key` (palvelin ilman VAPIDia: ei lupakyselyä), pyytää luvan, tilaa `PushManager.subscribe` ja rekisteröi `POST /api/push/register`. Selainriippuvuudet (`PushEnv`) ovat injektoitavissa.
- Lupa pyydetään vasta ensimmäisellä pöytään liittymisellä/perustamisella (kerran, `korttipeli.pushAsked` localStoragessa; kutsutaan klikkauksen yhteydessä, jotta Safari sallii kyselyn), ei latauksessa. Jo annettu lupa uusitaan hiljaa yhteyden muodostuessa. Safari/iOS: Web Push toimii vain kun sivu on lisätty Koti-valikkoon (PWA); manifestia ei ole vielä.
- Kehityksessä service worker toimii `localhost`issa; tuotannossa tarvitaan HTTPS.

## Testit
`npm test` juuressa (`web/test/*`, vitest, node-ympäristö): protokolla-asiakas (mock WS), tilan redusointi, ohjain, korttiesitys (SSR), siirtopainikkeet, asettelu, tapahtumatekstit, Web Push -rekisteröinti (mock) ja lupakyselyn ajoitus.

## Puutteet
- Ei komponenttitason (DOM) testejä eikä selainautomaatiota; UI on tarkistettu vain buildilla ja Node-savutestillä.
- Ei animaatioita, ei emojeja/chat-reaktioita, ei Sign in with Applea.
- Korttigrafiikan neliväri-varianttia ei ole kytketty asetukseen.
