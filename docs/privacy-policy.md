# Tietosuojaseloste: Korttipeli

> **LUONNOS** (2026-10-14). Ei lakineuvontaa. Ennen julkaisua täytä kaikki [hakasulkeissa] olevat kohdat
> ja tarkista vastaavuus palvelimen todelliseen toimintaan. Tämä dokumentti on tarkoitettu julkaistavaksi
> URL:nä (App Store Connect -pakollinen kenttä) ja linkitettäväksi sovelluksen asetuksista.

**Päivitetty:** [PÄIVÄMÄÄRÄ]

## 1. Rekisterinpitäjä ja yhteystiedot
- Rekisterinpitäjä: [NIMI tai YHDISTYS, Y-TUNNUS, OSOITE]
- Yhteystiedot tietosuoja-asioihin: [SÄHKÖPOSTIOSOITE]
- Palvelu: Korttipeli-korttipelisovellus (iOS, macOS, selain). Sovelluksen verkkosivu: [URL]

## 2. Mitä tietoja käsittelemme

| Tieto | Esimerkki | Miksi | Säilytysaika |
|---|---|---|---|
| Käyttäjätunnus | satunnainen tunniste (UUID) | tilin tunnistaminen, pelit ja pöydät | Tilin olemassaolon ajan |
| Näyttönimi | "Maija" (valitset itse) | näkyy pöydässä, lobbyssa ja chatissa | Tilin olemassaolon ajan |
| Hahmo | valittu avatar (esim. "Einstein") | näkyy pöydässä | Tilin olemassaolon ajan |
| Tilin tyyppi | vieras, myöhemmin Apple tai sähköposti | kirjautumisen tunnistaminen | Tilin olemassaolon ajan |
| Istunto | kirjautumisen tunniste ja voimassaoloaika | pidetään kirjautuneena | Vanhenee automaattisesti; poistetaan tilin poistossa |
| Pelitapahtumat | siirrot, kortit pelaajittain, pelin lopputulos | pelin toteutus, uudelleenyhdistys, pelihistoria | Pelihistoria säilyy tilin poiston jälkeen anonyymina (ks. kohta 6) |
| Chat-viestit | pöydän chat-viesti ja lähettäjän nimi | pöytäkeskustelu | **Ei tallenneta.** Viesti välitetään pöydän osallistujille reaaliajassa ja unohtuu |
| Push-tunnus | Apple Push- tai selaimen ilmoitustunnus | lähettää ilmoitus, kun oma vuoro tulee tai pöytään kutsutaan | Tilin poistoon tai tunnuksen vanhenemiseen asti |
| Ilmoitusloki | tieto siitä, että ilmoitus on lähetetty | ei lähetetä samaa ilmoitusta kahdesti | Tilin poistoon asti |
| Pääsyloki | IP-osoite, aika, pyydetty polku (kyselyosa poistettu) | palvelun ylläpito, väärinkäytösten estäminen | [SÄILYTYSAIKA, esim. 14 pv] |

**Sähköpostiosoitetta ei tallenneta** nykyisessä versiossa. Jos sähköpostikirjautuminen otetaan käyttöön,
päivitetään tämä kohta.

**Emme kerää:** sijaintia, yhteystietoja (osoitekirja), kuvia tai valokuvia, terveystietoja, maksutietoja,
laitteen mainostunnusta (IDFA), analytiikkaa tai seurantaevästeitä. Sovellus ei seuraa sinua muiden
sovellusten tai verkkosivujen yli.

## 3. Oikeusperuste
Käsittelemme tietoja sopimuksen täyttämiseen (pelin tarjoaminen, EU:n yleinen tietosuoja-asetus 6 art. 1 b kohta)
ja oikeutettuun etuun (palvelun turvallisuus ja väärinkäytösten esto, 6 art. 1 f kohta). Push-ilmoitukset
edellyttävät suostumustasi (laitteen lupa), jonka voit perua milloin tahansa laitteen asetuksista.

## 4. Mistä tiedot tulevat
Tiedot saat itse sovellukseen (nimi, hahmo) ja pelaamalla. Pääsyloki syntyy palvelimella automaattisesti.
Jos kirjaudut ulkoisen palvelun kautta (esim. Sign in with Apple), saamme vain palvelun antaman tunnisteen
ja, jos sitä jaat, nimen tai sähköpostiosoitteen.

## 5. Kenelle tietoja luovutetaan
Emme myy tietoja emmekä luovuta niitä markkinointiin. Käytämme seuraavia palveluntarjoajia tietojen käsittelyyn:
- **Palvelimen hosting:** [HOSTING-PALVELU, esim. Fly.io tai Railway, sijainti: ALUE]
- **Tietokanta:** [Supabase tai muu PostgreSQL-palvelu, sijainti: ALUE]
- **Push-ilmoitukset:** Apple (APNs) ja selaimen ilmoituspalvelu (esim. Mozilla, Google), kun olet sallinut ilmoitukset.
- **Kirjautuminen (jos käytössä):** Apple ja/tai Supabase.

Siirrot EU/ETA:n ulkopuolelle: [KYLLÄ/EI — jos kyllä, kuvaa siirtoperuste, esim. vakiolausekkeet].

## 6. Tilin poisto
Voit poistaa tilisi sovelluksessa [Asetukset → Poista tili] (toteutus kesken). Poistossa:
- kirjautumisesi ja aktiiviset istunnot lopetetaan välittömästi,
- push-tunnukset ja ilmoitushistoria poistetaan,
- pöytä- ja katseluoikeutesi poistetaan,
- käyttäjätunnuksesi nimi korvataan anonyymillä nimellä, eikä tiliäsi enää voi tunnistaa,
- pelitapahtumat (siirrot, lopputulokset) säilyvät anonyymina, jotta muiden pelaajien pelihistoria ei katoa.
  Jos haluat täyden poiston myös pelihistorialle, ota yhteyttä: [SÄHKÖPOSTI]. [TARKISTA: täysi poisto vai anonymisointi?]

Varmuuskopiot poistuvat [SÄILYTYSAIKA, esim. 30 pv] kuluessa.

## 7. Oikeutesi
Sinulla on oikeus: tarkastaa tietosi, oikaista niitä, pyytää poistoa, rajoittaa käsittelyä, vastustaa käsittelyä
ja siirtää tietosi. Voit tehdä pyynnön osoitteeseen [SÄHKÖPOSTI]. Vastaamme kuukauden kuluessa. Sinulla on
oikeus tehdä valitus Tietosuojavaltuutetun toimistolle (tietosuoja.fi).

## 8. Lapset
Sovellus on tarkoitettu [IKÄRAJA, esim. 13 vuotta täyttäneille]. Emme tietoisesti kerää alle 13-vuotiaiden
tietoja. Jos huomaat, että lapsi on luonut tilin, ota yhteyttä ja poistamme tilin.

## 9. Turvallisuus
Yhteys palvelimeen on salattu (HTTPS/WSS). Kirjautumisen tunnisteet tallennetaan laitteella Keychainiin (iOS/macOS).
Palvelin rajoittaa pyyntöjen määrää ja vanhentaa istunnot.

## 10. Muutokset
Päivitämme tätä selostetta tarvittaessa. Olennaisista muutoksista ilmoitamme sovelluksessa.

---

# Privacy policy (English summary)

**Controller:** [NAME, ADDRESS, CONTACT EMAIL]

**What we process:** a random user ID, the display name and avatar you choose, the account type (guest or
later Apple/email sign-in), session tokens, game events (moves and results), push notification tokens, and
server access logs (IP address, time, path; query strings removed). Table chat is relayed live and is **not stored**.
We do not collect location, contacts, photos, device advertising IDs, analytics or tracking data.

**Why:** to run the game, keep you signed in, deliver turn notifications you opted into, and keep the service secure.
Legal bases: contract (GDPR Art. 6(1)(b)) and legitimate interest (Art. 6(1)(f)); notifications require your consent.

**Processors:** hosting provider [NAME, REGION], database [NAME, REGION], Apple (APNs), browser push services,
and Apple/Supabase for sign-in if enabled.

**Deletion:** you can delete your account in the app [STATUS: in development]. Deletion ends sessions, removes push
tokens and notification history, and anonymizes your name. Game history remains in anonymized form.

**Your rights:** access, rectification, erasure, restriction, objection, portability; contact [EMAIL]. You may
complain to the Finnish Data Protection Ombudsman (tietosuoja.fi).

**Children:** the service is intended for users aged [AGE]. Contact us to remove an account created by a child.
