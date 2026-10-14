# PROGRESS

Päivitetty: 2026-10-14

## Tehty
- **0.1 Monorepo:** npm workspaces (`engine/`, `shared/protocol/`, `server/`; `ios/` ja `web/` varattu),
  TypeScript strict + vitest, CI (`.github/workflows/ci.yml`: typecheck + testit). TS ajetaan Nodella
  suoraan (type stripping), ei käännösvaihetta.
- **0.2 Kortit ja RNG:** `engine/src/core/cards.ts`, `rng.ts` (ChaCha20-avainvirta, tila = avain + laskuri; tuotannossa 256-bittinen CSPRNG-siemen) + testit.
- **0.3 Engine-rajapinta:** `GameModule` (`types.ts`), VariantConfig-skeema + `resolveConfig` /
  `summarizeConfig` (`config.ts`), `requireLegal` / `clientView` (`moves.ts`), invarianttivaljastus
  satunnaispeleille (`testing.ts`). Ohje toteuttajille: `engine/README.md`.
- **Vaihe 1 (engine), rekisteröity `registry.ts`:ään, kukin testeineen (`engine/test/games/`):**
  1.1 paskahousu · 1.2 kasino · 1.3 laistokasino · 1.4 ristiseiska · 1.5 seiskanvaihto · 1.6 ristikontra · 1.7 marjapussi (3–4 p.) · 1.8 ramina.
  Pelikohtaiset tulkinnat on kirjattu kunkin `engine/src/games/<peli>.ts`:n alkuun ("Tulkinnat:").
- **[O] Katselmointi vaihe 1:** ei vakavia sääntövirheitä; korjattu paskahousun 10/2-säännöt, config-täydennys
  initissä, 1-pohjaiset paikkanumerot, laistokasinon vajaa jako; `engine/test/core/registry.test.ts` (kaikki pelit).
- **2.1–2.2 Palvelin (`server/`):** vieraskirjautuminen (HMAC-token + sessio kannassa), `Store`-rajapinta + node:sqlite,
  lobby + WS (`/ws` (token `Authorization: Bearer` -otsakkeessa)), pelisessio (siirrot jonossa, event log ennen lähetystä, replay käynnistyksessä),
  uudelleenyhdistys, chat, botit. Ks. `server/README.md`.
- **2.4–2.6 Palvelin:** katsojaviive (`spectatorDelayMoves`), vuoroaikaraja + muistutus + aikakatkaisun bottisiirto,
  autopilot 3 aikakatkaisun jälkeen, kesken pelin poistuminen → botti, APNs-push (.p8 JWT, HTTP/2; NoopSender ilman
  env-muuttujia), botit pelaavat kaikki 8 peliä loppuun palvelimen kautta.
- **[O] Tietoturvakatselmointi palvelin:** ei piilotietovuotoja tai auth-ohituksia; korjattu DoS-rajat
  (`server/src/limits.ts`), APNs-tokenin validointi, `TRUST_PROXY`, session vanheneminen sulkee WS:n.
- **3.1–3.3 iOS/macOS (`ios/`):** Swift-paketti KorttipeliKit (Core: protokollamallit, kortit, config-yhteenveto;
  Net: REST + WS reqId:llä ja uudelleenyhdistyksellä; UI: AppModel, kirjautuminen, lobby-ruudukko + sääntöpopover,
  sääntöeditori skeemasta), XcodeGen-projekti (multiplatform iOS 17 / macOS 14). 51 Swift-testiä.
- **3.4 Pöytänäkymä:** yksi geneerinen näkymä kaikille 8 pelille BaseView:n pohjalta: soikea huopapöytä, 2–8 paikkaa
  (oma alhaalla), avatarit + vuoroaikarengas + botti/autopilot/offline-merkit, pinot ja pöytärivit, oma käsi viuhkana,
  korttien valinta → lailliset siirrot painikkeina (pikasiirto kaksoisnapautuksella), himmennys, loki/chat, tulosikkuna,
  katsojatila, suomalaiset indeksit (asetus).
- **3.5:** pelikohtaiset tapahtumatekstit (`EventText.swift`), String Catalog fi (lähde) + en.
- **3.6:** push-lupa ensimmäisen pöydän yhteydessä, APNs-rekisteröinti → `POST /push/register`, deep link
  `korttipeli://table/<id>`, `table.notice`-toastit, istunnon vanheneminen (4401) → kirjautumisnäkymä, 4000 → ei uudelleenyhdistystä.
- **Testit yhteensä:** TS 590 (engine + palvelin + protokolla), Swift 94 (Core 21, Net 18, UI 55). Swift-integraatiotesti
  ajettu oikeaa palvelinta vasten (`KORTTIPELI_SERVER`). macOS- ja iOS Simulator -buildit onnistuvat (`CODE_SIGNING_ALLOWED=NO`).
  CI: Node-testit + Swift-pakettitestit (macOS-ajuri).
- **Protokolla:** `shared/protocol/src/index.ts` (WS-viestit, lobby/pöytä/vuoro-tyypit, REST-tyypit).

## Seuraavaksi
- Vaihe 4: 4.1 hahmolista + tyyliopas (avatarit nyt paikkamerkkejä: SF Symbol väripallossa), 4.2 kuvitus ja korttigrafiikka.
- Vaihe 5.1: web-asiakas (TypeScript + React/PixiJS) samaa protokollaa vasten.
- Palvelin: Postgres/Supabase-toteutus `Store`-rajapinnalle; Supabase Auth / Sign in with Apple -verifier (stubit valmiina);
  Web Push (VAPID).
- iOS: livetestaus simulaattorissa/laitteella (tässä ympäristössä CoreSimulator on vanhentunut → vain buildit), Sign in with Apple,
  oikeat avatarit, animaatioiden hienosäätö, loput kiinteät tekstit String Catalogiin.
- Vaatii käyttäjän: Apple Developer -tiimi (allekirjoitus, APNs .p8 -avain, TestFlight), hosting (Fly.io/Railway), verkkotunnus.
  Näitä ei ole tehty (ohje: ei varauksia eikä julkaisuja).

## Pois jätetyt muunnelmat (myöhemmin)
- Paskahousu: `faceDownTableCards`, `bluffMode`.
- Kasino: `buildingCasino`.
- Laistokasino: kasinon muunnelmat (`mokkiMode`, `partnership`, `exactTarget` ym.) — käyttää kasinon oletuksia.
- Marjapussi: 2 pelaajaa (avomarjapussi), `strongLeadForTrump`, `strongAceRule`, `askingBreaksPairs`, `winBy=matsAsPoints`, `laistoAt12`, `huutopussi`.

## Avoimet kysymykset
- Ristikontra: "akka" toteutettu pata-rouvana (♠Q). Vahvista, tarkoitetaanko vain ♠Q:ta vai mitä tahansa rouvaa.
- Marjapussi: mitä `strongLeadForTrump`, `strongAceRule` ja `askingBreaksPairs` tarkoittavat täsmälleen?
- Paskahousu: täysin satunnainen pelaaja ei saa peliä päättymään (vapaaehtoinen pinon nosto) → botit suosivat
  muita siirtoja. Tarvitaanko sääntöön rajoitus (esim. pinon saa nostaa vapaaehtoisesti vain jos ei voi lyödä)?
- Hahmot (vaihe 4.1): otetaanko Mannerheim mukaan (SPEC §4 "?")? Nykyiset paikkamerkit: Napoleon, Kleopatra, Sibelius,
  Einstein, Da Vinci, Mozart.
- (Ratkaistu 13.10.) Ristikontran tikki- ja tappiosäännöt, ks. rules/ristikontra.md.

## Huomiot
- CI:n Node 24 vs. paikallinen Node 26: palvelin käyttää `node:sqlite`a (vakaa Node 24:ssä); CI:tä ei ole ajettu GitHubissa.
- Swift-paketti on tehty Swift 6.4 / Xcode 27:llä; GitHubin `macos-latest`-ajurin Xcode voi olla vanhempi.
- Lint = `tsc --noEmit` toistaiseksi (ei ESLintiä).
- Ei verkkotunnusvarauksia, ei julkaisuja.
