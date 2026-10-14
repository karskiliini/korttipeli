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
- Sovelluksessa on korttipelejä (paskahousu, kasino, rakennuskasino, ramina…). Ei oikeaa rahaa, ei rahalla ostettavia pelimerkkejä, ei in-app-ostoksia, ei arpajaisia.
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
| Julkaistu yhteystieto | [TODO] — tietosuojaselosteeseen ja sovelluksen asetuksiin tukisähköposti. |

Huomio: chat ei tallennu tietokantaan (relay vain live), mikä helpottaa moderointia mutta ei poista vaatimusta. Ilmoitus tallentaa viestin tekstin ilmoitushetkellä (asiakkaan lähettämänä) kantaan ylläpidon käsiteltäväksi.

## 4. Tilin poisto — Guideline 5.1.1(v)
Sovelluksessa on tilit (vieras, myöhemmin Apple/Supabase), joten tilin poisto pitää olla **sovelluksen sisällä**, ei vain verkossa.
- [OK, tallennuskerros] `Store.deleteAccount` (sqlite + pg, `server/src/pgstore.ts`): poistaa sessiot, push-tokenit, ilmoitukset ja katseluoikeudet; anonymisoi käyttäjärivin (nimi korvataan, `auth_provider = 'deleted'`, `external_id = NULL`).
- [KESKEN] `DELETE /account` HTTP-reitti on työtreessä (`server/src/app.ts`, ei committoitu 14.10.). iOS/web-painike ja vahvistuskysely puuttuvat vielä.
- [TODO] Pelihistoria (`moves`, `games`) jää anonymisoidulle käyttäjälle: kerro tietosuojaselosteessa. Jos halutaan täysi poisto, päätettävä.
- [OK, ei verifioitu Applea vasten] Tilin poisto + Apple-tokenin mitätöinti: `server/src/apple-signin.ts` vaihtaa kirjautumisen `authorizationCode`n refresh tokeniksi ja kutsuu `/auth/revoke` tilin poistossa. Päällä kun `APPLE_TEAM_ID`, `APPLE_KEY_ID` ja `APPLE_SIGNIN_PRIVATE_KEY[_FILE]` on asetettu — pakollinen ennen kuin Sign in with Apple otetaan tuotannossa käyttöön.

## 5. Sign in with Apple — Guideline 4.8
- Sovellus tarjoaa tällä hetkellä vain vieraskirjautumisen. Kirjautumisnäkymässä on Apple-painike, joka on **tulossa** (`LoginView.swift`, TODO). Nykyisessä tilassa 4.8 ei päde (ei kolmannen osapuolen kirjautumista).
- **Jos** lisätään Google/Facebook/muu sosiaalinen kirjautuminen → Sign in with Apple on pakollinen rinnalla.
- Supabase-sähköpostikirjautuminen (salasana tai magic link) ei ole sosiaalinen kirjautuminen, joten se ei yksin laukaise 4.8:aa.
- Jos Apple-kirjautuminen toteutetaan: entitlements `com.apple.developer.applesignin` (iOS + macOS).

## 6. Tietosuojamanifesti ja Privacy Nutrition Label
- [OK] `ios/App/PrivacyInfo.xcprivacy` (NSPrivacyTracking false, ei seurantadomaineja). Bundlessa mukana (buildattu macOS-kohteena).
  - Kerätyt tiedot (kaikki linkitetty käyttäjään, vain sovelluksen toiminnallisuus, ei seurantaa): nimi (Name), käyttäjä-ID (UserID), muu käyttäjän sisältö (chat: OtherUserContent), pelisisältö (GameplayContent: siirrot ja pelilogit).
  - Sähköposti (Email) **ei** ole mukana: sitä ei tallenneta eikä käytetä nyt. Lisättävä, kun Supabase-sähköpostikirjautuminen tulee käyttöön.
  - Laitetunnus / push-token: ei listattavaksi manifestissa (ohje). Silti App Store Connectin kysely voi vaatia ilmoittamaan — tarkista.
  - Käytetyt required-reason-API:t: `UserDefaults` (CA92.1). Kaikki muut (tiedostojen aikaleimat, systemBootTime, levytila) eivät esiinny lähdekoodissa — tarkistettu `grep`:llä 14.10.2026. Päivitä manifesti, jos näitä lisätään.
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
> No account needed: on the login screen enter the server address (prefilled: wss://[HOST]), a display name and pick a character, then tap "Kirjaudu vieraana" (Sign in as guest). A guest account is created instantly; no password or email.
> To test a table alone: in the lobby tap "Perusta peli" (Create game), choose any game, then "Lisää botti" (Add bot) for the empty seats. Bots play automatically, so a single reviewer can play a full game.
> Chat is available at the table. Reporting and blocking: long-press (iOS) or open the "..." menu (web) on another player's chat message and choose Report or Block; blocked users can be managed in Settings. Offensive words are filtered server-side.
> Account deletion: Settings → Delete account [TODO — fill in once implemented].
> The server runs at [wss://HOST] and must be online during review.

Huom: arvioija tarvitsee toimivan palvelimen review-aikana. Tarkista ettei vuoroaikaraja ja ikkunat jätä pöytää jumiin.

## 10. Hahmot ja oikeudet — Guideline 5.2 (immateriaalioikeudet)
Lähde: `docs/characters.md`.
- Hahmot ovat karikatyyrejä historiallisista henkilöistä, ei valokuvia eikä lainattuja teoksia. Kuolleet yli 70 vuotta: Napoleon, Kleopatra, Da Vinci, Mozart, Curie, Canth, Kivi, Shakespeare, Tesla, Elisabet I — ei oikeusongelmia kuvan/nimen osalta.
- **Sibelius** (k. 1957) ja **Einstein** (k. 1955*): 70 vuoden raja. Lisäksi Einsteinin nimen kaupalliset oikeudet (GreenLight) — kaupallinen käyttö kannattaa tarkistaa ennen julkaisua (avoin kysymys PROGRESSissa).
- **Mannerheim** on jätetty pois oletuksena.
- [KÄYTTÄJÄ] Päätös: poistetaanko Sibelius ja Einstein ennen julkaisua, vai hankitaanko lausunto. Review-muistiinpanoihin ei tarvitse mainita.

## 11. Muut tarkistukset ennen lähetystä
- Sovelluksen nimi, kuvaus (fi + en), avainsanat, kategoria (Card Games / Games).
- Lokalisointi: `LSApplicationCategoryType` on jo asetettu. Kieli fi; englanti osittainen (ks. PROGRESS: `EventText.swift` vain suomeksi) — lisää App Store -kuvauksen kieli vain siltä osin kuin sovellus on.
- Mac-kohteen sandbox: `com.apple.security.network.client` on asetettu (`ios/App/Korttipeli.entitlements`).
- Crash-/debug-tulosteet: ei `print`-tulosteita julkaisussa (tarkista).
- Push-lupa: pyydetään vasta ensimmäisen pöydän yhteydessä (ei heti käynnistyksessä). Ok 4.5.4.
- TestFlight: sisäinen testaus ilman Beta Reviewia; ulkoiselle testaajalle Beta App Review (noin 1 päivä).
- Version numero: `MARKETING_VERSION` 0.1.0, build `CURRENT_PROJECT_VERSION` 1 — nosta jokaisessa TestFlight-buildissa.

## 12. Yhteenveto: estää lähetyksen
1. Chat-moderointi: toteutettu (suodatus, ilmoitus, esto); jäljellä julkaistu yhteystieto (tukisähköposti seloste + asetukset) ja ilmoitusten käsittelyprosessi — Guideline 1.2.
2. Tilin poisto sovelluksessa (`DELETE /account` + UI) — 5.1.1(v).
3. Tietosuojaseloste julkaistuna URL:nä — pakollinen.
4. Tuotantopalvelin wss:llä ja review-tili/botit toimivina.
5. Ikäluokituksen "Simulated Gambling" -kysymyksen päätös.
