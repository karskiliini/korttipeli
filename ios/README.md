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

## Deep link
`korttipeli://table/<tableId>` avaa pöydän (push-ilmoituksen `deepLink`). Käsittely: `AppModel.handle(url:)`; jos käyttäjä ei ole
vielä yhteydessä, linkki muistetaan ja avataan yhteyden muodostuttua (`game.resync`, ei paikkaa → `table.spectate`).
Testaus macOSissa: `open korttipeli://table/abc`; simulaattorissa `xcrun simctl openurl booted korttipeli://table/abc`.

## Huomioita
- Skeemakenttien järjestys: Codablen sanakirja ei säilytä JSON-avainten järjestystä, joten `ProtocolCoding` poimii sen raakadatasta
  (`ConfigSchema.order`). Dekoodaus on suvaitsevaa: tuntemattomat kentät ohitetaan, tuntemattomat viestityypit → `.unknown`.
- "Kirjaudu Apple-tunnuksella" on paikallaan mutta ei käytössä (TODO).
- Avatarit ovat paikkamerkkejä (SF Symbol värillisessä pallossa); oikea kuvitus vaiheessa 4.
