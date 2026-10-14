# App Store / TestFlight -tarkistuslista (vaihe 5.3)

Tila: valmistelu. Ei julkaisua, ei muutoksia App Store Connectiin. Päivitetty 2026-10-14.
Merkinnät: **[OK]** toteutettu repossa · **[TODO]** koodi puuttuu · **[KÄYTTÄJÄ]** vaatii käyttäjän päätöksen tai tilin.

## 1. Käyttäjän tekemät asiat (ennen mitään)
- [KÄYTTÄJÄ] Apple Developer -ohjelman jäsenyys ja tiimi (99 USD/v). Allekirjoitus: Automatic signing, team ID project.yml:ään tai Xcodeen.
- [KÄYTTÄJÄ] Bundle ID `fi.korttipeli.app` rekisteröitynä Apple Developer -portaaliin (App ID, Sign in with Apple -capability, Push Notifications).
- [KÄYTTÄJÄ] App Store Connect -sovistus (nimi "Korttipeli" saattaa olla varattu, tarkista).
- [KÄYTTÄJÄ] APNs-avain (.p8) tuotantopalvelimelle; entitlements-arvo `aps-environment` vaihdetaan `production`iksi archive-allekirjoituksessa (nyt `development` molemmissa entitlements-tiedostoissa).
- [KÄYTTÄJÄ] Tukisivun URL (Support URL, pakollinen) ja tietosuojaselosteen URL (pakollinen; ks. `docs/privacy-policy.md`).
- [KÄYTTÄJÄ] Verkkotunnus ja TLS: palvelin on oltava `wss://`-osoitteessa, koska ATS sallii salaamattoman yhteyden vain paikallisverkossa (`NSAllowsLocalNetworking`). Ks. SPEC §8 ja SPEC §9 — verkkotunnusta ei ole vielä varattu.
- [KÄYTTÄJÄ] Hosting (Fly.io / Railway) käynnissä ja arvioijan käytössä review-ajan (ks. §7).
- [KÄYTTÄJÄ] Yhteystiedot App Review -kenttiin (nimi, puhelin, sähköposti) ja tarvittaessa demo-tilin tiedot.

## 2. Ikäluokitus (Age Rating)
- Sovelluksessa on korttipelejä (paskahousu, kasino, ramina…; rakennuskasino on piilotettu käyttäjiltä, `hidden: true` `engine/src/games/kasino.ts`). Ei oikeaa rahaa, ei rahalla ostettavia pelimerkkejä, ei in-app-ostoksia, ei arpajaisia.
- Kysymys **"Simulated Gambling"** (simuloitu uhkapeli): suositus **None**, koska pelit pelataan pisteillä eikä mikään ole rahaa. Raminan potti on pelkkiä pisteitä (ks. `engine/src/games/ramina.ts`). Lopullinen tulkinta on Applen: jos Apple katsoo pisteillä pelatun kasinon simuloiduksi uhkapeliksi, vastaus on "Infrequent/Mild" ja ikäraja nousee. **Varmista ennen lähetystä** ja kirjaa päätös tähän.
- Kysymys "User-Generated Content": **Kyllä** (chat). Kysymys "Unrestricted Web Access": Ei (ei selainta). "Messaging and Chat": Kyllä (chat pöydässä).
- Ikäluokitus tulee tämän perusteella (arvio 12+ chatin takia, tarkista kyselystä).

## 3. Chat ja käyttäjien sisältö — App Review Guideline 1.2
Sovelluksessa on pöytächat (`chat.send` → `chat.message`, vain pöydässä istuville/katselijoille). Guideline 1.2 vaatii:

| Vaatimus | Tila |
|---|---|
| Keino suodattaa loukkaava sisältö | [OK] Palvelin suodattaa chat-viestit sanalistalla ennen jakelua (`server/src/chatfilter.ts`, lista `chat-filter-words.txt`; kokonaiset sanat, fi + en, korvaus tähdillä) + pituus- ja kontrollimerkkirajat. Lista on pieni: laajenna tarvittaessa. |
| Ilmoitusmekanismi loukkaavasta sisällöstä ja nopea reagointi | [OK, ylläpidon prosessi KÄYTTÄJÄLLE] Chat-viestissä "Ilmianna" (web + iOS) → `POST /reports` → `reports`-taulu (ilmoittaja, ilmoitettu, pöytä, viestin teksti, syy, aika) + rivi `CHAT-ILMOITUS {json}` palvelimen stdoutiin. Rate limit 10/h/käyttäjä. Ei admin-käyttöliittymää: operaattorin pitää seurata lokia/taulua ja reagoida 24 h sisällä (Applen odotus) — käytännössä esto/tilin poisto kannasta. Päätettävä, kuka seuraa ja miten (esim. lokihälytys sanalle `CHAT-ILMOITUS`). |
| Käyttäjän esto (block) | [OK] "Estä" viestin valikossa (web + iOS) → `POST /blocks`; palvelin ei jaa estetyn viestejä estäjälle; estettyjen lista + "Poista esto" asetuksissa (`GET /blocks`, `DELETE /blocks/<id>`). Esto tallentuu kantaan (sqlite + pg). Chatia ei tallenneta eikä historiaa lähetetä liittyessä. |
| Julkaistu yhteystieto | [KÄYTTÄJÄ] Tukisähköpostia ei ole julkaistu missään: `docs/privacy-policy.md` sisältää vain paikkamerkit `[SÄHKÖPOSTI]`, eikä asetuksissa ole yhteystietoa. Käyttäjän pitää antaa osoite; sen jälkeen lisätään seloste + asetusnäkymä. |

Huomio: chat ei tallennu tietokantaan (relay vain live), mikä helpottaa moderointia mutta ei poista vaatimusta. Ilmoitus tallentaa viestin tekstin ilmoitushetkellä (asiakkaan lähettämänä) kantaan ylläpidon käsiteltäväksi.

## 4. Tilin poisto — Guideline 5.1.1(v)
Sovelluksessa on tilit (vieras, Apple, sähköpostikoodi/Supabase), joten tilin poisto pitää olla **sovelluksen sisällä**, ei vain verkossa.
- [OK, tallennuskerros] `Store.deleteAccount` (sqlite + pg, `server/src/pgstore.ts`): poistaa sessiot, push-tokenit, ilmoitukset ja katseluoikeudet; anonymisoi käyttäjärivin (nimi korvataan, `auth_provider = 'deleted'`, `external_id = NULL`).
- [OK] `DELETE /account` (`server/src/app.ts`) + web "Poista tili" -painike vahvistusdialogilla (`web/src/components/DeleteAccount.tsx`) + iOS/macOS Asetukset → "Poista tili" (EN: "Delete account") → vahvistus "Poistetaanko tili?" / "Delete account permanently" (`SettingsView.swift`). Committoitu. Supabase-käyttäjä poistetaan admin-API:lla.
- [OK] Pelihistorian (`moves`, `games`) säilyminen anonyymina mainitaan `docs/privacy-policy.md`:ssä (kohta 6). Huom: selosteessa on yhä vanhentuneita kohtia ("toteutus kesken", "[TARKISTA: täysi poisto vai anonymisointi?]", "sähköpostia ei tallenneta") ja paikkamerkkejä — päivitettävä ennen julkaisua.
- [OK, ei verifioitu Applea vasten] Tilin poisto + Apple-tokenin mitätöinti: `server/src/apple-signin.ts` vaihtaa kirjautumisen `authorizationCode`n refresh tokeniksi ja kutsuu `/auth/revoke` tilin poistossa. Päällä kun `APPLE_TEAM_ID`, `APPLE_KEY_ID` ja `APPLE_SIGNIN_PRIVATE_KEY[_FILE]` on asetettu — pakollinen ennen kuin Sign in with Apple otetaan tuotannossa käyttöön.

## 5. Sign in with Apple — Guideline 4.8
- [OK, koodi] Sign in with Apple on toteutettu iOS/macOS-asiakkaassa (`KorttipeliNet/ExternalAuth.swift`, `AppModel.signInWithApple`) Apple-noncella; palvelin vahvistaa tunnuksen (`AppleIdentityVerifier`) ja vaihtaa sen omaksi sessiotokeniksi (`POST /auth/exchange`). Tilin poistossa Apple-token mitätöidään (`server/src/apple-signin.ts`, refresh token salattuna levossa).
- Lisäksi sähköpostikoodikirjautuminen Supabasella (`AppModel.sendEmailCode` / `signInWithEmailCode`). Se ei ole sosiaalinen kirjautuminen, joten se ei yksin laukaise 4.8:aa; Apple-kirjautuminen on silti toteutettu rinnalle.
- Oletuksena **piilossa**: painike näkyy vain kun `KORTTIPELI_APPLE_SIGNIN: "YES"` (`ios/project.yml`, nyt `"NO"`); sähköpostikirjautuminen vaatii `KORTTIPELI_SUPABASE_URL` ja `KORTTIPELI_SUPABASE_ANON_KEY`. Entitlement `com.apple.developer.applesignin` on dokumentoitu `project.yml`:ssä ja `ios/README.md`:ssä mutta **ei päällä** entitlements-tiedostoissa.
- [KÄYTTÄJÄ] Käyttöönotto: 1) Sign in with Apple -capability App ID:lle Developer-portaalissa, 2) lisää `com.apple.developer.applesignin = ["Default"]` molempiin entitlements-tiedostoihin (`ios/App/Korttipeli*.entitlements`) ja allekirjoita tiimillä, 3) `KORTTIPELI_APPLE_SIGNIN: "YES"`, 4) palvelimelle `APPLE_BUNDLE_IDS=fi.korttipeli.app` sekä `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SIGNIN_PRIVATE_KEY[_FILE]` (token-mitätöinti) ja Supabasea varten `SUPABASE_URL`/`SUPABASE_JWT_SECRET`.
- Jos Apple-kirjautuminen jätetään pois ja tarjolla on vain vieras + sähköposti, 4.8 ei päde. Jos lisätään Google/Facebook tms., Apple-kirjautuminen on pakollinen.

## 6. Tietosuojamanifesti ja Privacy Nutrition Label
- [OK] `ios/App/PrivacyInfo.xcprivacy` (NSPrivacyTracking false, ei seurantadomaineja). Bundlessa mukana (buildattu macOS-kohteena).
  - Kerätyt tiedot (kaikki linkitetty käyttäjään, vain sovelluksen toiminnallisuus, ei seurantaa): nimi (Name), käyttäjä-ID (UserID), muu käyttäjän sisältö (chat: OtherUserContent), pelisisältö (GameplayContent: siirrot ja pelilogit).
  - Sähköposti (EmailAddress): [OK] lisätty manifestiin 14.10. (linked, ei seurantaa, AppFunctionality), koska Supabase-sähköpostikoodikirjautuminen tallentaa osoitteen Supabasen käyttäjätiliin. Oma palvelin ei tallenna sähköpostia (`grep` server/src, nimeä ei johdeta sähköpostista). Nutrition Labelissa ilmoitettava sama; `docs/privacy-policy.md` sanoo yhä "sähköpostia ei tallenneta" — korjattava.
  - Laitetunnus / push-token: ei listattavaksi manifestissa (ohje). Silti App Store Connectin kysely voi vaatia ilmoittamaan — tarkista.
  - Käytetyt required-reason-API:t: `UserDefaults`/`@AppStorage` (CA92.1; `AppModel`, `SettingsView`, `TableView` jne.). Kaikki muut (tiedostojen aikaleimat, systemUptime/bootTime, levytila) eivät esiinny lähdekoodissa — tarkistettu uudelleen `grep`:llä 14.10.2026. Päivitä manifesti, jos näitä lisätään.
- [KÄYTTÄJÄ] Privacy Nutrition Label App Store Connectissa pitää vastata manifestia; sama tieto selosteessa.
- Kolmannet osapuolet: ei SDK:ita (KorttipeliKit ei käytä riippuvuuksia). Palvelimen tietokanta ja Supabase (jos käytössä) ovat palveluntarjoajia — kirjattava selosteeseen.

## 7. Vientivalvonta (Export Compliance)
- [OK] `ITSAppUsesNonExemptEncryption = false` lisätty `ios/project.yml` → `info.properties` (Info.plist generoidaan XcodeGenillä, joten muutos tehtiin YAMLiin).
- Sovellus käyttää vain HTTPS/TLS:ää (ja Applen standardikryptausta). Ei omaa salausta → vapautettu. Jos lisätään oma salaus, päivitä arvo ja hae vientiluvat tarvittaessa.

## 8. Kuvakaappaukset (screenshots)
Tarkista App Store Connectin ajankohtaiset hyväksytyt koot ennen lähetystä — ne muuttuvat. Suuntaa-antava lista (2026):
- iPhone 6.9" (pakollinen): 1320×2868 tai 1290×2796 px (muoto: pysty).
- iPhone 6.5" (vain jos 6.9" puuttuu): 1284×2778 tai 1242×2688 px.
- iPad 13" (pakollinen, koska TARGETED_DEVICE_FAMILY sisältää iPadin): 2064×2752 tai 2048×2732 px.
- Mac: 1280×800, 1440×900, 2560×1600 tai 2880×1800 px.
- Suositus: 3–5 kuvaa/laite. Näytä pöytänäkymä bottiavatarit (hahmot), lobby ja tulosikkuna. Älä näytä oikeita käyttäjien chat-viestejä tai nimiä.
- Käyttäjän tekemä: 1024×1024 px App Store -ikoni (ilman läpinäkyvyyttä ja kulmia).

## 9. Review-muistiinpanot (App Review Information → Notes)
Teksti valmiina käännettäväksi (englanniksi App Store Connectiin):
> Korttipeli is a multiplayer card game app (Finnish card games, simulated — no real money, no purchases).
> No account needed: on the login screen enter the server address (prefilled: wss://[HOST]), a display name and pick a character, then tap "Continue as guest" (Finnish UI: "Kirjaudu vieraana"). A guest account is created instantly; no password or email.
> To test a table alone: in the lobby tap "Create game" ("Perusta peli"), choose any game, then "Add bot" ("Lisää botti") for the empty seats. Bots play automatically, so a single reviewer can play a full game.
> Chat is available at the table. Reporting and blocking: long-press (iOS, context menu) or open the message actions menu (web) on another player's chat message and choose Report or Block; blocked users can be unblocked in Settings → Blocked users. Offensive words are filtered server-side.
> Account deletion: Settings → Delete account (bottom of the settings screen) → confirm "Delete account permanently". Also available on web.
> The server runs at [wss://HOST] and must be online during review.

Huom: kirjautumisnäkymän teksti on tarkistettu String Catalogista (fi + en); Apple-/sähköpostikirjautuminen ovat piilossa ilman build-asetuksia, joten arvioija näkee vain vierasnapin. Jos ne otetaan käyttöön, lisää muistiinpanoihin demotili tai ohje.

Huom: arvioija tarvitsee toimivan palvelimen review-aikana. Tarkista ettei vuoroaikaraja ja ikkunat jätä pöytää jumiin.

## 10. Hahmot ja oikeudet — Guideline 5.2 (immateriaalioikeudet)
Lähde: `docs/characters.md`.
- Hahmot ovat karikatyyrejä historiallisista henkilöistä, ei valokuvia eikä lainattuja teoksia. Kuolleet yli 70 vuotta: Napoleon, Kleopatra, Da Vinci, Mozart, Curie, Canth, Kivi, Shakespeare, Tesla, Elisabet I — ei oikeusongelmia kuvan/nimen osalta.
- **Sibelius** (k. 1957), **Einstein** (k. 1955*) ja **Mannerheim** (k. 1951): 70 vuoden raja (laskennallisesti: Mannerheimin suoja-aika päättyi 2021, Einsteinin 2025 lopussa, Sibeliuksen päättyy 2027 lopussa — vahvista). Lisäksi Einsteinin nimen kaupalliset oikeudet (GreenLight) — kaupallinen käyttö kannattaa tarkistaa ennen julkaisua (avoin kysymys PROGRESSissa).
- **Mannerheim** on MUKANA 13. hahmona käyttäjän päätöksellä 14.10. (`docs/characters.md`), kunnioittavana karikatyyrinä. Poliittisesti jakava hahmo: [KÄYTTÄJÄ] tarkista sävy ennen julkaisua (ei pilkkaa, ei sotahistorian käsittelyä).
- [KÄYTTÄJÄ] Päätös: poistetaanko Sibelius ja Einstein ennen julkaisua, vai hankitaanko lausunto. Review-muistiinpanoihin ei tarvitse mainita.

## 11. Muut tarkistukset ennen lähetystä
- Sovelluksen nimi, kuvaus (fi + en), avainsanat, kategoria (Card Games / Games).
- Lokalisointi: `LSApplicationCategoryType` on asetettu. Englanti on nyt täysi: iOS String Catalog (fi + en), `EventText` (fi + en) ja web i18n (fi/en). App Store -kuvaus voidaan antaa molemmilla kielillä.
- Mac-kohteen sandbox: `com.apple.security.network.client` on asetettu (`ios/App/Korttipeli.entitlements`).
- [OK] Crash-/debug-tulosteet: `print(`-kutsuja on 5 kpl, kaikki `ios/UITests/LiveUITests.swift`:ssä (UI-testikohde, ei sovelluksen binäärissä). Sovelluslähteissä (`ios/App`, `KorttipeliKit/Sources`) ei yhtään; tarkistettu 14.10.2026. Ei tarvitse DEBUG-ehtoa.
- Push-lupa: pyydetään vasta ensimmäisen pöydän yhteydessä (ei heti käynnistyksessä). Ok 4.5.4.
- TestFlight: sisäinen testaus ilman Beta Reviewia; ulkoiselle testaajalle Beta App Review (noin 1 päivä).
- Version numero: `MARKETING_VERSION` 0.1.0, build `CURRENT_PROJECT_VERSION` 1 — nosta jokaisessa TestFlight-buildissa.

## 12. Yhteenveto: estää lähetyksen
Koodipuolella ei ole jäljellä estäjiä (chat-moderointi, tilin poisto, Apple-kirjautuminen ja manifesti ovat valmiit). Jäljellä käyttäjän tehtäviä:
1. [KÄYTTÄJÄ] Julkaistu yhteystieto: tukisähköposti seloste + asetukset, Support URL — Guideline 1.2. Lisäksi ilmoitusten (`CHAT-ILMOITUS`) käsittelyprosessi (24 h).
2. [KÄYTTÄJÄ] Tietosuojaseloste julkaistuna URL:nä ja ajan tasalle (paikkamerkit, sähköposti/Supabase, tilin poisto valmis, täysi poisto vs. anonymisointi) — pakollinen.
3. [KÄYTTÄJÄ] Developer-jäsenyys, App ID, allekirjoitus, APNs-avain (`aps-environment` → `production`).
4. [KÄYTTÄJÄ] Tuotantopalvelin `wss:`-osoitteessa (verkkotunnus + TLS) ja review-aikana käynnissä.
5. [KÄYTTÄJÄ] Ikäluokituksen "Simulated Gambling" -päätös.
6. [KÄYTTÄJÄ] Hahmot: Mannerheimin sävyn tarkistus, Sibelius/Einstein-päätös (Einsteinin nimioikeudet).
7. [KÄYTTÄJÄ, vain jos Apple-/sähköpostikirjautuminen halutaan julkaisuun] ks. §5 (capability, entitlement, env-muuttujat).
