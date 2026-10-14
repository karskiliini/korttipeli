# Korttipeli – iOS / macOS -asiakas (SwiftUI)

Yksi multiplatform-sovellus (iOS 17+ / macOS 14+), jonka koodi on paikallisessa Swift-paketissa. Vaiheet 3.1–3.3
(kirjautuminen, lobby, sääntöeditori); pöytänäkymä on toistaiseksi `TableScreen`-placeholder (3.4 korvaa).

## Rakenne
```
ios/
  project.yml                 XcodeGen-määrittely (target + scheme "Korttipeli", bundle id fi.korttipeli.app)
  App/KorttipeliApp.swift     @main → KorttipeliUI.RootView
  App/Korttipeli.entitlements macOS-sandbox + verkkoasiakas
  KorttipeliKit/              Swift Package
    Sources/KorttipeliCore    protokollan Codable-mallit (JSONValue, ClientMessage/ServerMessage, TableSummary,
                              GameInfo/ConfigSchema, ClientView…), Card-jäsennys, config-yhteenveto ja oletukset, Avatar
    Sources/KorttipeliNet     REST (URLSession), WebSocketClient (reqId-vastaukset, ping, uudelleenyhdistys
                              eksponentiaalisella viiveellä), GameConnection/WebSocketTransport-rajapinnat (mockattavissa)
    Sources/KorttipeliUI      AppModel (@Observable), Keychain-tokenit, näkymät (Login, Lobby, CreateTable, ConfigEditor, TableScreen)
    Tests/                    Swift Testing -testit; Core-fixturet ovat oikean palvelimen JSONia
```
Xcode-projekti (`Korttipeli.xcodeproj`) ja `App/Info.plist` generoidaan eivätkä ole versionhallinnassa.

## Buildaus
```
cd ios/KorttipeliKit && swift build && swift test

cd ios && xcodegen generate
xcodebuild -project Korttipeli.xcodeproj -scheme Korttipeli -destination 'platform=macOS' build CODE_SIGNING_ALLOWED=NO
xcodebuild -project Korttipeli.xcodeproj -scheme Korttipeli -destination 'generic/platform=iOS Simulator' build CODE_SIGNING_ALLOWED=NO
```
Tai avaa `Korttipeli.xcodeproj` Xcodessa ja aja skeema "Korttipeli" (My Mac / simulaattori). Allekirjoitusta ei ole asetettu.

## Ajo paikallista palvelinta vasten
```
PORT=8080 DB_PATH=/tmp/korttipeli.sqlite npm start -w server     # repon juuressa
```
Sovelluksen oletusosoite on `ws://localhost:8080` (vaihdettavissa kirjautumisnäkymän "Palvelin"-osiosta tai asetuksista;
hyväksyy myös `http(s)://`). Kehitystä varten Info.plist sallii salaamattoman paikallisverkkoyhteyden
(`NSAllowsLocalNetworking`); tuotannossa käytetään `wss://`.
Fyysinen iPhone tarvitsee koneen LAN-osoitteen (esim. `ws://192.168.1.10:8080`).

Kirjaudu vieraana (nimi + hahmo), paina "Perusta peli", valitse peli ja säännöt, pidä "Täytä boteilla" päällä → pöytä avautuu
ja siirrot tehdään lailliset siirrot -painikkeilla.

### Integraatiotesti
```
PORT=18931 DB_PATH=/tmp/kp.sqlite node server/src/main.ts &
KORTTIPELI_SERVER=http://127.0.0.1:18931 swift test --package-path ios/KorttipeliKit --filter IntegrationTests
```
Ilman `KORTTIPELI_SERVER`-muuttujaa testi ohitetaan.

## Ulkoinen kirjautuminen (oletuksena pois)
Kirjautumisnäkymä näyttää vaihtoehdot vain kun ne on otettu käyttöön `project.yml`:n build-asetuksilla (päätyvät Info.plistiin):
| Build-asetus | Info.plist-avain | Vaikutus |
|---|---|---|
| `KORTTIPELI_APPLE_SIGNIN` (`YES`/`NO`) | `KorttipeliAppleSignIn` | Sign in with Apple -painike |
| `KORTTIPELI_SUPABASE_URL`, `KORTTIPELI_SUPABASE_ANON_KEY` | `KorttipeliSupabaseURL`, `KorttipeliSupabaseAnonKey` | sähköpostikoodikirjautuminen (Supabase Auth REST) |

Sign in with Apple -käyttöönotto (vaatii Developer-tiimin allekirjoituksen): 1) lisää `com.apple.developer.applesignin` = `["Default"]`
entitlements-tiedostoihin (`App/Korttipeli*.entitlements`; kommentoitu ohje `project.yml`:ssä), 2) ota capability käyttöön App ID:lle,
3) aseta `KORTTIPELI_APPLE_SIGNIN: "YES"`, 4) palvelimelle `APPLE_BUNDLE_IDS=fi.korttipeli.app`. Sovellus lähettää `identityToken`in
`POST /auth/exchange {provider:'apple'}`-kutsulla (`AppModel.signInWithApple`); sähköposti: `AppModel.sendEmailCode` / `signInWithEmailCode`
(`KorttipeliNet/ExternalAuth.swift`).

## Deep link
`korttipeli://table/<tableId>` avaa pöydän (push-ilmoituksen `deepLink`). Käsittely: `AppModel.handle(url:)`; jos käyttäjä ei ole
vielä yhteydessä, linkki muistetaan ja avataan yhteyden muodostuttua (`game.resync`, ei paikkaa → `table.spectate`).
Testaus macOSissa: `open korttipeli://table/abc`; simulaattorissa `xcrun simctl openurl booted korttipeli://table/abc`.

## Push-ilmoitukset (SPEC 3.6)
- Ilmoituslupa (`UNUserNotificationCenter`) kysytään vasta, kun käyttäjä liittyy tai perustaa ensimmäisen pöydän (`AppModel.requestPushPermissionIfNeeded`,
  UserDefaults-avain `pushPrompted`). Luvan jälkeen `registerForRemoteNotifications()`; AppDelegate-adapteri (`App/AppDelegate.swift`, iOS ja macOS)
  välittää laitetokenin `PushRouter`ille → heksa → `POST /push/register {platform:'apns', token, environment}` (Bearer-sessiotoken;
  DEBUG → `sandbox`, muuten `production`). Token rekisteröidään uudelleen jokaisen yhteyden muodostuessa. Rekisteröintivirhe vain lokitetaan.
- Ilmoituksen napautus → `userInfo["deepLink"]` (tai `tableId`) → `AppModel.handle(url:)`. Etualalla saapuva ilmoitus samasta pöydästä, jota katsotaan, ei näytä bannerta.
- `table.notice` (turn_reminder, turn_timeout, autopilot_on/off, replaced_by_bot) → lyhyt toast (`NoticeToast.swift`).
- Entitlements: `App/Korttipeli.entitlements` (macOS: sandbox + `com.apple.developer.aps-environment`), `App/Korttipeli-iOS.entitlements` (`aps-environment`);
  arvo `development`, julkaisussa `production`.
- **Oikeaan käyttöön tarvitaan:** maksullinen Apple Developer -tiimi (Team ID, allekirjoitus, Push Notifications -capability app-id:lle `fi.korttipeli.app`)
  ja APNs-autentikointiavain (.p8, Key ID) palvelimen ympäristömuuttujiin `APNS_KEY_P8`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID=fi.korttipeli.app`
  (ks. server/README.md). Ilman allekirjoitusta `registerForRemoteNotifications` epäonnistuu (lokiin "APNs-rekisteröinti epäonnistui"), muu sovellus toimii. iOS-simulaattori ei saa oikeaa tokenia.

## Istunnon vanheneminen ja yhteyskoodit
REST 401, WS-kättelyn 401 tai WS-sulku 4401 → token poistetaan Keychainista, palataan kirjautumiseen viestillä "Istunto vanheni, kirjaudu uudelleen"
(ei uudelleenyhdistämistä; `ConnectionEvent.closed(.unauthorized)`). WS-sulku 4000 (liian monta yhteyttä) → ei automaattista uudelleenyhdistystä,
näytetään viesti; käyttäjä yhdistää asetuksista ("Yhdistä uudelleen"). Muut katkot yhdistetään uudelleen eksponentiaalisella viiveellä.

## Huomioita
- Skeemakenttien järjestys: Codablen sanakirja ei säilytä JSON-avainten järjestystä, joten `ProtocolCoding` poimii sen raakadatasta
  (`ConfigSchema.order`). Dekoodaus on suvaitsevaa: tuntemattomat kentät ohitetaan, tuntemattomat viestityypit → `.unknown`.
- "Kirjaudu Apple-tunnuksella" on paikallaan mutta ei käytössä (TODO).
- Avatarit ovat paikkamerkkejä (SF Symbol värillisessä pallossa); oikea kuvitus vaiheessa 4.
