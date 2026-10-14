# Tietosuojaseloste: Korttipeli

> **LUONNOS** (2026-10-14). Ei lakineuvontaa. Ennen julkaisua täytä kaikki [hakasulkeissa] olevat kohdat
> ja ratkaise `[KÄYTTÄJÄ: ...]`-merkityt päätökset. Sisältö vastaa palvelimen ja sovelluksen koodia 14.10.2026.
> Tämä dokumentti on tarkoitettu julkaistavaksi URL:nä (App Store Connect -pakollinen kenttä) ja
> linkitettäväksi sovelluksen asetuksista.

**Päivitetty:** [PÄIVÄMÄÄRÄ]

## 1. Rekisterinpitäjä ja yhteystiedot
- Rekisterinpitäjä: [NIMI tai YHDISTYS, Y-TUNNUS, OSOITE]
- Yhteystiedot tietosuoja-asioihin: [SÄHKÖPOSTI]
- Palvelu: Korttipeli-korttipelisovellus (iOS, macOS, selain). Sovelluksen verkkosivu: [URL]

## 2. Mitä tietoja käsittelemme

Voit pelata vieraana (nimi ja hahmo) tai kirjautua Sign in with Applella (iOS/macOS) tai sähköpostikoodilla.

| Tieto | Kuvaus | Käyttötarkoitus | Säilytys |
|---|---|---|---|
| Käyttäjätunnus | satunnainen tunniste (UUID) | tilin tunnistaminen, pelit ja pöydät | Tilin olemassaolon ajan |
| Näyttönimi ja hahmo | itse valitsemasi nimi ja avatar | näkyy pöydässä, lobbyssa ja chatissa | Tilin olemassaolon ajan; nimi anonymisoidaan tilin poistossa |
| Tilin tyyppi ja ulkoinen tunniste | vieras, Apple tai sähköposti (Supabase); Apple-kirjautumisessa Applen antama pysyvä käyttäjätunniste (`sub`), sähköpostikirjautumisessa Supabase-käyttäjän tunniste | kirjautumisen tunnistaminen | Tilin olemassaolon ajan; tunniste tyhjennetään tilin poistossa |
| Applen refresh token | vain Sign in with Apple -käyttäjät; tallennetaan salattuna (AES-256-GCM) | Applen vaatima kirjautumisen mitätöinti tilin poistossa | Tilin poistoon asti; poistetaan ja mitätöidään Applella tilin poistossa |
| Sähköpostiosoite | vain sähköpostikirjautuminen; **tallentuu Supabase Auth -palveluun, ei omaan tietokantaamme** | kertakäyttöisen kirjautumiskoodin lähetys ja tilin tunnistus | Siihen asti kunnes tili poistetaan (Supabase-käyttäjä poistetaan tilin poistossa) |
| Istunto | kirjautumisen tunniste ja voimassaoloaika | pitää sinut kirjautuneena | Voimassa 30 päivää; vanhentuneet siivotaan automaattisesti tunnin välein; poistetaan tilin poistossa |
| Pelitapahtumat | pöydät, paikat, siirrot, pelin siemen ja lopputulos | pelin toteutus, uudelleenyhdistys, pelihistoria | Säilyvät anonymisoituna tilin poiston jälkeen (kohta 6) |
| Push-tunnus | Apple Push -laitetunnus tai selaimen Web Push -tilaus (osoite ja avaimet) | oman vuoron ja kutsujen ilmoitukset | Tilin poistoon asti, tai kunnes palvelu ilmoittaa tunnuksen virheelliseksi |
| Ilmoitusloki | tieto siitä, että ilmoitus on lähetetty | ei lähetetä samaa ilmoitusta kahdesti | Tilin poistoon asti |
| Estolista | ketä olet estänyt | chat-moderointi | Tilin poistoon asti |
| Chat-ilmoitus | ilmoittamasi viestin **alkuperäinen suodattamaton teksti**, ilmoittajan ja ilmoitetun tunnisteet, pöytä, syy ja aika | väärinkäytösten käsittely (App Store 1.2) | 6 kk ilmoituksesta, minkä jälkeen palvelin poistaa sen automaattisesti; tilin poistossa tunnisteet anonymisoidaan heti |

**Chat-viestit:** pöydän chat-viestejä ei tallenneta tietokantaan. Viesti välitetään pöydän osallistujille
reaaliajassa. Ilmiantoja varten palvelin pitää muistissaan (ei levyllä) enintään 100 viimeisintä viestiä
pöytää kohden enintään tunnin ajan; muisti tyhjenee viimeistään palvelimen uudelleenkäynnistyksessä tai pöydän
poistuessa. Jos ilmoitat viestin, sen teksti tallennetaan chat-ilmoituksena (yllä) ja kirjataan myös palvelimen
lokiin operaattoria varten.

**IP-osoite:** palvelin käyttää IP-osoitetta vain kirjautumisyritysten määrän rajoittamiseen ja pitää sen
ainoastaan muistissa noin minuutin ajan. Oma palvelinsovelluksemme ei kirjoita pääsylokia, eikä IP-osoitetta
tallenneta tietokantaan. [KÄYTTÄJÄ: hosting-palvelu voi pitää omaa pyyntölokiaan (IP, aika, polku); tarkista
palveluntarjoajan käytäntö ja säilytysaika ja kirjaa se tähän.]

**Emme kerää:** sijaintia, osoitekirjaa, valokuvia, terveystietoja, maksutietoja, laitteen mainostunnusta (IDFA),
analytiikkaa tai seurantaevästeitä. Sovelluksessa ei ole kolmannen osapuolen analytiikka- tai mainonta-SDK:ita.
**Emme seuraa sinua** muiden sovellusten tai verkkosivujen yli emmekä näytä mainoksia.

Laitteellasi sovellus tallentaa istuntotunnisteen Keychainiin ja asetuksesi laitteen paikalliseen
tallennustilaan (UserDefaults). Nämä eivät lähde laitteelta muuten kuin istuntotunnisteena palvelimelle.

## 3. Käyttötarkoitus ja oikeusperuste
- Pelin tarjoaminen, tilin ylläpito, kirjautuminen ja pelihistoria: sopimuksen täyttäminen
  (EU:n yleinen tietosuoja-asetus, GDPR, 6 art. 1 b kohta).
- Palvelun turvallisuus, kirjautumisyritysten rajoitus, chat-moderointi ja ilmiantojen käsittely
  sekä anonymisoidun pelihistorian säilyttäminen muiden pelaajien hyväksi: oikeutettu etu (6 art. 1 f kohta).
- Push-ilmoitukset: suostumus (6 art. 1 a kohta), jonka annat sallimalla ilmoitukset laitteessa ja jonka voit
  perua milloin tahansa laitteen asetuksista.
- Sähköpostiosoite: sopimuksen täyttäminen (kirjautumiskoodin lähetys).

## 4. Mistä tiedot tulevat
Nimen, hahmon ja sähköpostiosoitteen annat itse; pelitapahtumat syntyvät pelatessa. Sign in with Applesta
saamme vain Applen pysyvän käyttäjätunnisteen ja kirjautumisen mitätöintiin tarvittavan tokenin; emme tallenna
Applen kautta jaettua nimeä tai sähköpostia omaan tietokantaamme (nimi on oletuksena "Pelaaja", kunnes valitset
oman).

## 5. Vastaanottajat ja palveluntarjoajat
Emme myy tietoja emmekä käytä niitä markkinointiin. Käytämme seuraavia palveluntarjoajia (henkilötietojen
käsittelijöitä):
- **Palvelimen hosting:** [HOSTING-PALVELU, sijainti: ALUE]
- **Tietokanta:** [PostgreSQL-palvelu, esim. Supabase, sijainti: ALUE]
- **Supabase Auth** (vain sähköpostikirjautuminen): lähettää kirjautumiskoodin ja säilyttää sähköpostiosoitteen.
- **Apple:** Sign in with Apple (kirjautuminen, tokenin mitätöinti) ja Apple Push Notification service (APNs).
- **Selainten push-palvelut** (esim. Mozilla, Google, Apple), jos sallit selainilmoitukset: ilmoitus kulkee
  selaimesi valitseman palvelun kautta.

**Siirrot EU/ETA:n ulkopuolelle:** [KÄYTTÄJÄ: riippuu hostingista ja tietokannan sijainnista. Jos tietoja
siirtyy EU/ETA:n ulkopuolelle (esim. Yhdysvallat), kuvaa siirtoperuste, esim. vakiolausekkeet tai EU–USA Data
Privacy Framework.] Apple ja selainten push-palvelut ovat omia rekisterinpitäjiään omien ehtojensa mukaan.

## 6. Tilin poisto
Voit poistaa tilisi sovelluksessa (Asetukset, Poista tili). Poistossa:
- aktiiviset istunnot ja yhteydet lopetetaan välittömästi,
- Sign in with Apple -tunnus mitätöidään Applella ja tallennettu refresh token poistetaan,
- sähköpostikirjautuneen käyttäjän Supabase Auth -tili (sähköpostiosoite) poistetaan,
- push-tunnukset, ilmoitusloki, estolista (omat ja sinut asettaneiden estot) ja katseluoikeudet poistetaan,
- nimesi korvataan anonyymillä nimellä, ulkoinen tunniste tyhjennetään ja tilin tyypiksi merkitään "poistettu", jolloin
  tiliäsi ei voi enää tunnistaa tai kirjautua siihen,
- pelitapahtumat (pöydät, paikat, siirrot, lopputulokset) säilyvät anonymisoituina tilitunnisteeseen sidottuina,
  jotta muiden pelaajien pelihistoria ei katoa.
- Chat-ilmoitukset (jos olet ilmoittanut tai sinut on ilmoitettu) säilyvät väärinkäytösten selvittämistä varten
  6 kuukautta ilmoituksen tekemisestä ja poistetaan sen jälkeen automaattisesti. Tilin poistossa tunnisteesi
  korvataan ilmoituksissa kiinteällä "poistettu käyttäjä" -tunnisteella, joten ilmoitusta ei voi enää yhdistää
  tiliisi tai pelihistoriaasi.

Jos haluat pelitapahtumasi poistettavan kokonaan, ota yhteyttä: [SÄHKÖPOSTI].
Varmuuskopiot ja hosting-palvelun lokit poistuvat [KÄYTTÄJÄ: säilytysaika, esim. 30 pv] kuluessa.

## 7. Oikeutesi
Sinulla on oikeus tarkastaa tietosi, oikaista niitä, pyytää poistoa, rajoittaa tai vastustaa käsittelyä ja siirtää
tietosi järjestelmästä toiseen. Voit perua suostumuksen (push-ilmoitukset) milloin tahansa. Voit tehdä pyynnön
osoitteeseen [SÄHKÖPOSTI]; vastaamme kuukauden kuluessa. Sinulla on oikeus tehdä valitus valvontaviranomaiselle,
Suomessa tietosuojavaltuutetun toimistolle (tietosuoja.fi).

## 8. Lapset
Sovellus on tarkoitettu [KÄYTTÄJÄ: ikäraja, esim. 13 vuotta täyttäneille]. Emme tietoisesti kerää alle
13-vuotiaiden tietoja. Jos huomaat, että lapsi on luonut tilin, ota yhteyttä, niin poistamme tilin.

## 9. Turvallisuus
Yhteys palvelimeen on salattu (HTTPS/WSS). Istuntotunniste tallennetaan laitteella Keychainiin (iOS/macOS).
Applen refresh token on salattu tietokannassa (AES-256-GCM). Palvelin rajoittaa kirjautumis- ja ilmoituspyyntöjen
määrää ja vanhentaa istunnot.

## 10. Muutokset
Päivitämme tätä selostetta tarvittaessa. Olennaisista muutoksista ilmoitamme sovelluksessa.

---

# Privacy policy (English summary)

**Controller:** [NAME, ADDRESS, CONTACT EMAIL]

**What we process:** a random user ID, the display name and avatar you choose, the sign-in type (guest, Sign in
with Apple, or email code) with the provider's user identifier, session tokens (valid 30 days), game events
(tables, seats, moves, results), push notification tokens (APNs device token or Web Push subscription), a log of
sent notifications, your block list, and chat reports you file (original message text). For Sign in with Apple we
store an encrypted refresh token solely to revoke it on account deletion. For email sign-in, your email address is
held by Supabase Auth, not in our own database. Table chat is relayed live and **not stored**; the server keeps up
to 100 messages per table in memory for at most one hour so that abuse reports can be verified. IP addresses are
used only in memory (about a minute) for rate limiting and are not stored in our database; [hosting provider logs:
TO BE CONFIRMED]. We use no analytics, advertising or tracking, and have no third-party SDKs. We do not collect
location, contacts, photos or advertising IDs.

**Why / legal bases:** to run the game, keep you signed in and keep the service safe: contract (GDPR Art. 6(1)(b))
and legitimate interest (Art. 6(1)(f)); push notifications are based on your consent (Art. 6(1)(a)).

**Recipients:** hosting provider [NAME, REGION], database provider [NAME, REGION], Supabase Auth (email sign-in
only), Apple (Sign in with Apple, APNs), and browser push services if you enable web notifications. Transfers
outside the EU/EEA: [TO BE CONFIRMED, depends on hosting].

**Deletion:** you can delete your account in the app. This ends sessions, revokes the Apple sign-in token, deletes
the Supabase Auth user (email), removes push tokens, notification log, blocks and spectator rights, and anonymizes
your name and clears the external identifier. Game history remains in anonymized form. Chat reports are kept for
6 months from filing and then deleted automatically; on account deletion your identifier in them is replaced with
a fixed "deleted user" identifier, so they can no longer be linked to your account or game history. Backups expire within [PERIOD].

**Your rights:** access, rectification, erasure, restriction, objection, portability, withdrawal of consent;
contact [EMAIL]. You may complain to your supervisory authority, in Finland the Data Protection Ombudsman
(tietosuoja.fi).

**Children:** the service is intended for users aged [AGE]. Contact us to remove an account created by a child.
