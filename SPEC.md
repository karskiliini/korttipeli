# Korttipelit – tekninen määrittely (luonnos v0.1)

## 1. Tavoite
Verkkomoninpeli suomalaisille korttipeleille. Ensisijaisesti iOS, lisäksi macOS ja selain (PC). Vuoropohjainen: pelaaja tekee siirtonsa vuorollaan ja seuraava saa push-ilmoituksen.
Pelit: paskahousu, ristikontra, kasino, laistokasino, ristiseiska, seiskanvaihto (= Seiska), marjapussi, ramina (ks. rules/).

## 2. Arkkitehtuuri
- **Asiakas:** SwiftUI (iOS 17+ / macOS multiplatform-target). Pöytä SpriteKitillä tai SwiftUI Canvasilla: pyöreä, vihreä huopa (Full Tilt -henkinen), 2–8 paikkaa kehällä, avatarit.
- **Selainasiakas (PC):** myöhemmässä vaiheessa TypeScript + React/PixiJS samaa protokollaa vasten.
- **Palvelin (auktoritatiivinen):** TypeScript/Node (tai Swift Vapor). WebSocket reaaliaikaan + REST tilille/lobbyyn. Palvelin validoi kaikki siirrot; asiakas saa vain oman näkymänsä (piilotettu informaatio ei vuoda).
- **Sääntömoottori:** puhdas, deterministinen kirjasto `engine/` (TypeScript): `init(config, seed) → State`, `legalMoves(state, player)`, `apply(state, move) → State + events`, `view(state, player|spectator)`. Jokainen peli = moduuli + `VariantConfig`-skeema (JSON Schema) → sama skeema rakentaa sääntöeditorin UI:n ja hover-yhteenvedon.
- **Tallennus:** PostgreSQL (Supabase käy) – käyttäjät, pöydät, siirtohistoria (event sourcing: tila = seed + siirrot → replay, uudelleenyhdistys, kiistat). Redis tai Postgres LISTEN/NOTIFY pöytätapahtumille.
- **Push:** APNs (token-pohjainen .p8), ilmoitus "Sinun vuorosi – Paskahousu, pöytä 3". Web Push selaimille. Vuoroaikaraja + muistutus.
- **Hosting:** palvelin esim. Fly.io/Railway (pitkät WebSocket-yhteydet; Vercel serverless ei sovi WS-palvelimeksi, sopii web-asiakkaalle/landing-sivulle). Domain ks. kohta 8.
- **Kirjautuminen:** Sign in with Apple + sähköposti (Supabase Auth).

## 3. Lobby
- Ruudukko pöydistä, ryhmiteltynä tai suodatettuna pelin mukaan. Pöytäkortti: peli, pelaajat/paikat, tila (odottaa / käynnissä), katsojamäärä.
- **Avoin pöytä:** "Liity" (jos paikka vapaana) tai "Seuraa" (katsoja).
- **Hover (Mac/PC) / pitkä painallus (iOS):** popover, jossa sääntöyhteenveto generoituna VariantConfigista ("Kova kakkonen: kyllä, käsi 6 korttia…").
- **Tyhjä pöytä:** aina yksi näkyvissä → "Perusta peli": valitse peli → sääntöeditori (oletukset + esiasetukset kuten "Perinteinen", "Pohjalainen") → paikkamäärä, yksityinen/julkinen, vuoroaikaraja → pöytä avautuu. Kun pöytä täyttyy, uusi tyhjä pöytä ilmestyy.
- **Katsojat:** saavat spectator-näkymän (ei käsikortteja; valinnainen viive). Chat/emojit valinnaisena.

## 4. Hahmot
Humoristiset karikatyyrit historiallisista henkilöistä (esim. Napoleon, Kleopatra, Mannerheim?, Sibelius, Einstein, Da Vinci). Suositus: käytä vanhoja, julkisuusoikeudellisesti turvallisia hahmoja (kuolleet >70 v), vältä eläviä ja arkaluonteisia. Avatarit 2D-kuvituksena, idle- ja reaktioanimaatiot (voitto, "paskahousu", "Porvooseen").

## 5. Tietomalli (ydin)
```
User(id, displayName, avatarId, apnsTokens[], createdAt)
Table(id, gameType, variantConfig JSONB, seats int, visibility, status[waiting|playing|finished], createdBy, turnTimeoutSec)
Seat(tableId, index, userId|null, isBot)
Game(id, tableId, seed, engineVersion, startedAt, endedAt, result JSONB)
Move(gameId, seq, seatIndex, payload JSONB, createdAt)   -- event log
Spectator(tableId, userId, joinedAt)
Notification(userId, gameId, kind, sentAt)
```
Protokolla (WS JSON): `lobby.subscribe`, `table.create/join/leave/spectate`, `game.move {type, cards[], target…}`, palvelimelta `game.view`, `game.event`, `error`.

## 6. VariantConfig-esimerkki
```json
{"game":"paskahousu","handSize":6,"hardTwo":true,"aceIsHigh14":false,"multiCardMaxRank":7,"fourOfKindBurns":false,"bluffMode":"none"}
```
```json
{"game":"laistocasino","removeEightCards":false,"endCondition":"singleRound","loseAtScore":16,"mustCapture":true,"spadesTie":"split1each","cardsTie":"noPoint"}
```
`endCondition`: `singleRound` (eniten pisteitä häviää) | `toScore` (`loseAtScore` saavuttanut häviää).
Jokainen rules/<peli>.md listaa muunnelma-avaimet.

## 7. Vaiheistettu tehtävälista (orkestroija → toteuttajat)
Merkinnät: [O] orkestroija (suunnittelu/katselmointi), [S] keskitason toteuttaja (logiikka, UI), [H] kevyt toteuttaja (boilerplate, testidata, käännökset).

**Vaihe 0 – Perusta**
0.1 [O] Monorepo: `engine/`, `server/`, `ios/`, `web/`, `shared/protocol`. CI (testit + lint).
0.2 [H] Korttityypit, pakka, sekoitus siemenellä, apufunktiot + yksikkötestit.
0.3 [O] Engine-rajapinta + VariantConfig-skeemamalli.

**Vaihe 1 – Sääntömoottori (yksi peli/tehtävä, kukin testeineen)**
1.1 [S] Paskahousu · 1.2 [S] Kasino · 1.3 [H] Laistokasino (kasinon pohjalta) · 1.4 [S] Ristiseiska · 1.5 [S] Seiska/seiskanvaihto · 1.6 [S] Ristikontra · 1.7 [S] Marjapussi · 1.8 [S] Ramina
Jokaiseen: property-testit (korttien säilyvyys, laillisten siirtojen ei-tyhjyys tai ohi-siirto), skriptatut esimerkkipelit sääntödokumentista. [O] katselmoi.

**Vaihe 2 – Palvelin**
2.1 [S] Auth + käyttäjät · 2.2 [S] Lobby/pöydät + WS · 2.3 [S] Pelisessio, event log, uudelleenyhdistys · 2.4 [S] Katsojanäkymä · 2.5 [S] APNs + vuoroaikaraja · 2.6 [H] Yksinkertaiset botit (satunnainen laillinen siirto) testaukseen ja vajaisiin pöytiin.

**Vaihe 3 – iOS/macOS-asiakas**
3.1 [S] Navigaatio, kirjautuminen · 3.2 [S] Lobby-ruudukko + hover/pitkä painallus -sääntöpopover · 3.3 [S] Sääntöeditori skeemasta · 3.4 [S] Pöytänäkymä (pyöreä huopa, paikat, kortit, animaatiot) · 3.5 [H] Pelikohtaiset toimintopainikkeet/lokalisaatio · 3.6 [S] Push-ilmoitukset + deep link pöytään.

**Vaihe 4 – Grafiikka ja hahmot**
4.1 [O] Hahmolista ja tyyliopas · 4.2 [H] Kuvituksen tuotanto/generointi, korttipakan grafiikka (suomalaiset indeksit 1/13/12/11 valinnainen).

**Vaihe 5 – Web-asiakas, julkaisu**
5.1 [S] Web-asiakas · 5.2 [S] Hosting, domain, TLS · 5.3 [O] TestFlight, App Store -tarkistus (ei oikeaa rahaa → ei uhkapeliluokitusta; raminan potti vain pisteinä).

## 10. Käyttöliittymän säännöt (käyttäjän tarkennukset, päivitetään jatkuvasti)
**Yleiset (kaikki pelit, web + iOS + macOS):**
- Kaikki pelitapahtumat animoidaan: jako, lyönnit (omat, vastustajien, bottien), otot ja nostot pakkoihin, tikit, hylätyt siirrot ja vuoronvaihdot. Ilman animaatiota pelaaja ei näe, mitä tapahtuu.
- Botti siirtää, kun edellisen siirron animaatio on valmis, ja sen jälkeen pitää 0,6–1,4 s miettimistauon.
- Kortit riittävän isoja, jotta ne näkee helposti kaikilla näyttökoilla.
- Pöydässä yksi yhteinen chat kaikille (pelaajat ja katsojat), ei rajoitusta pelin aikana.
- Pelaaja voi hiljentää katsojan omasta näkymästään tai poistaa häiritsevän katsojan pöydästä (ei pääse takaisin samaan pöytään).
- Vieraskirjautuminen (pelkkä nimi) riittää pelaamiseen.
- Uusi peli ja Poistu (15.10.): pelin päätyttyä Uusi peli -nappi (`table.rematch`) aloittaa saman pelin samoilla säännöillä ja paikoilla, jakaja vaihtuu. Poistu on aina käytettävissä; kesken pelin botti ottaa paikan ja paikka vapautuu uudelle pelaajalle seuraavaan peliin.

**Kasino ja laistokasino:**
- Oletuksena 2 pelaajaa.
- Kädestä valitaan yksi kortti kerrallaan; toisen kortin klikkaus poistaa aiemman valinnan.
- Oman käsikortin hover (iOS: painallus) näyttää heti sen ottovaihtoehdot. Jokainen ottoyhdistelmä on oma valintanappinsa pöydän päällä. Napin hover korostaa otettavat kortit ja himmentää pöytään jäävät, ja klikkaus animoi kortit ottopakkaan.
- Käsikortin tuplaklikkaus lyö kortin pöytään animoidusti. Ottaminen ei ole koskaan pakollista (paitsi laiston valinnainen `mustCapture`).
- Ottopakka on piilossa koko pelin ajan (vain korttimäärä ja mökit näkyvät).
- Tulosnäkymä: kummankin pelaajan koko ottopakka näkyvissä. Jokainen pistekortti nostetaan hieman esiin pöydän keskustaa kohti. Pisteyhteenveto erittelyineen joka jaon jälkeen: eniten kortteja 1 p, eniten patoja 2 p, ruutukymppi 2 p, ässät 1 p/kpl, patakakkonen 1 p, mökit 1 p/kpl, sekä summa.
- `removeEightCards` (kaksinpeli): syrjään pannut 8 korttia paljastetaan vasta pelin päätyttyä.

**Ristikontra:**
- Ensimmäinen pelattu punainen kurko jää ottajan ottopakkaan piiloon. Jos joku yrittää pelata toisen punaisen kurkon ennen kahta viimeistä tikkiä, peli näyttää animoidusti, ettei siirto ole sallittu: ottopakan punainen kurko käännetään hetkeksi näkyviin, käännetään takaisin piiloon ja yritetty kortti palaa pelaajan käteen.

- Bugikorjaus 14.10.: kortin pöytääminen pitää olla aina sallittu myös silloin, kun kortilla voisi ottaa (engine ja kaikki UI:t).

- Paskahousu, kaadon esitys (kaikki UI:t): kun pakka kaadetaan, kaatokortti jää näkyviin kaatopakan päälle 2 s ajaksi ennen kuin kortit siirtyvät piiloon poistoon. Samalla soi kaatoon sopiva ääniefekti ja näkyy teksti "Kaato!" (lokalisoitu). (käyttäjä 15.10.)

- Pikalyönti, YLEINEN UI-sääntö kaikkiin peleihin (käyttäjä 15.10.): pelaaja voi valita kädestään useita samanarvoisia kortteja ja tuplaklikata (iOS: tuplanapautus) viimeistä, jolloin kaikki valitut lyödään kerralla. Vain samanarvoiset kortit voi valita yhtä aikaa: eriarvoisen kortin valinta poistaa aiemmat valinnat. Koskee vain pelejä ja tilanteita, joissa sääntöjen mukaan saa lyödä useita kortteja kerralla, ja kunkin pelin rajoitukset ovat voimassa (esim. Paskahousussa kaatokortit ja kakkoset yksi kerrallaan, Casinossa ja laistossa aina vain yksi kortti).

- Pinon nosto klikkaamalla (kaikki UI:t, yleinen sääntö peleihin joissa pöydän pinon voi nostaa, esim. Paskahousu): pelaaja voi nostaa pinon myös klikkaamalla/napauttamalla pinoa itseään, ei vain Nosta-napista. Pino korostuu hoverissa, kun nosto on sallittu, ja nosto animoidaan pinosta käteen. (käyttäjä 15.10.)

- Vastustajien kädet (kaikki pelit ja UI:t): muiden pelaajien kortit näytetään viuhkana selkäpuoli ylöspäin, jolloin korttimäärä näkyy viuhkan leveydestä, ei pelkkänä pinona. Viuhka päivittyy animoidusti, kun kortteja lähtee tai tulee. (käyttäjä 15.10.)

- Uusi peli ja Poistu (yleinen sääntö, kaikki pelit ja UI:t, käyttäjä 15.10.): pelin päätyttyä näytetään Uusi peli -nappi, jolla sama peli samoilla säännöillä alkaa uudelleen samalla porukalla samoilla paikoilla (jakaja vaihtuu seuraavalle). Jokainen pelaaja voi poistua pöydästä milloin tahansa Poistu-napilla. Oletus kesken pelin poistuttaessa: botti ottaa paikan ja peli jatkuu, ja paikka vapautuu uudelle pelaajalle seuraavaan peliin.

- Casino/laisto: kaikki pöytäkortit näkyvät aina erillisinä, ei päällekkäin kasana vaikka kortteja olisi paljon (rivitys/skaalaus). (käyttäjä 15.10.)

- Sääntöopas, sääntö-popupit ja Options (yleinen, kaikki pelit ja UI:t, käyttäjä 15.10.): (1) jokaisessa pelipöydässä on sääntöopas, joka näyttää pöydän sen hetken säännöt ja asetukset. (2) Laiton siirto estetään, ja näytölle nousee kauniisti animoitu popup, jossa lukee juuri se sääntö, joka siirron estää (engine palauttaa hylkäyssyyn sääntökoodina, joka lokalisoidaan). Hylkäysanimaatio säilyy. (3) Sääntö-popupit voi kytkeä pois päältä kesken pelin, pelaajakohtaisesti, ja asetus tallentuu. (4) Pöydässä on Options-nappi, joka avaa sivulaatikon (side drawer). Siinä säädetään kaikki pelaajan asetukset, mukaan lukien sääntö-popupien kytkin, ja sieltä avataan sääntöopas.

- Pelaamattomat kortit tummennettuina (yleinen, kaikki pelit ja UI:t, käyttäjä 15.10.): pelaajan omassa kädessä kortit, joita ei sillä hetkellä voi sääntöjen mukaan lyödä, näytetään tummennettuina. Oletuksena päällä, ja pelaaja voi kytkeä sen pois Options-paneelista. Lyötävät kortit näkyvät normaalisti. Tummennus päivittyy aina pöydän tilan ja vuoron mukaan, eikä se paljasta mitään, mitä pelaaja ei saisi tietää (esim. valepaskassa kaikki kortit ovat lyötäviä).

- Ottopakka (yleinen, kaikki pelit ja UI:t, käyttäjä 15.10.): pakka näytetään korttipinona selkäpuoli ylöspäin. Pinon paksuuden pitää näkyä selvästi (kerrostetut kortinreunat), niin että pelaaja voi arvioida silmämääräisesti, onko jäljellä muutama kortti vai enää yksi (esim. paksuus kerroksina 1, 2, 3, 4–5, 6–10, 11+; yksi kortti näkyy selvästi yksittäisenä korttina), mutta korttimäärää ei näytetä numerona tai muuna tarkkana tietona. Kun pakka loppuu, pino katoaa animoidusti.

- Sääntö-popupin sijainti ja kesto (tarkennus, käyttäjä 15.10.): popup ei saa peittää pöytää eikä pelaajan kättä. Se näytetään pöydän reunan ulkopuolella, esimerkiksi ylä- tai sivureunassa toastina, myös mobiilissa. Popup katoaa itsestään animoidusti 5 sekunnin kuluttua, ja sen voi sulkea aiemmin napauttamalla.

- Kokeile pakasta klikkaamalla (käyttäjä 15.10., yleinen, kaikki pelit joissa toiminto on, esim. Paskahousu): pakasta kokeilemisen pitää onnistua myös klikkaamalla tai napauttamalla ottopakkaa, ei vain Kokeile pakasta -napista. Pakka korostuu hoverissa, kun kokeilu on sallittu. Kortti käännetään animoidusti ja lyödään, tai jos se ei käy, se nostetaan pinon kanssa käteen animoidusti.

- Liukuvalinta usean kortin lyöntiin (yleinen UI-sääntö, kaikki pelit joissa usean kortin lyönti on sallittu, käyttäjä 15.10.): pelaaja painaa hiiren napin pohjaan kortin päällä, liu'uttaa viereisten samanarvoisten korttien yli ja päästää irti, jolloin kaikki liukuman aikana valitut kortit lyödään kerralla. Liukuman aikana valitut kortit korostuvat. Eriarvoiset kortit ohitetaan, eikä niitä valita. iOS:llä sama toimii sormella liu'uttamalla. Tämä täydentää monivalintaa ja tuplaklikkausta, eikä korvaa sitä. Pelikohtaiset rajat ovat voimassa.

- Casino/laisto, oma ottopakka (käyttäjä 15.10.): jokaisen pelaajan oma ottopakka (kerätyt kortit) voi sijaita pöydän ulkopuolella, pelaajan avatarin vieressä. Se näytetään selkäpuoli ylöspäin olevana korttipinona, jonka paksuus kasvaa kortteja tullessa, joten määrän voi arvioida silmämääräisesti. Tarkkaa lukumäärää ei näytetä numerona eikä muuten (myös vastustajien pinot). Kortit lentävät pinoon animoidusti.

- Animaatiojärjestys kaadossa (käyttäjä 15.10., KORKEA PRIORITEETTI, web ja iOS): kun pino kaadetaan, kaatoanimaatio ajetaan ensin loppuun (kaatokortti näkyy 2 s, ääni, "Kaato!", kortit siirtyvät poistopakkaan). Vasta sen jälkeen pöytään tulevat kortit, jotka pelaaja lyö kaadon jälkeen. Animaatiot jonotetaan peräkkäin, eivätkä ne saa mennä päällekkäin tai väärään järjestykseen. Sama koskee kaikkia pelejä: tapahtumat animoidaan tapahtumajärjestyksessä.

- Viive ennen yhteenvetoa (käyttäjä 15.10., yleinen, kaikki pelit ja UI:t): kun viimeinen kortti on lyöty, kaikki animaatiot ajetaan ensin loppuun. Sen jälkeen odotetaan noin 3 sekuntia, jolloin lopputilanne näkyy pöydällä, ja vasta sitten pelin yhteenvetoruutu tulee näkyviin.

- Paskahousu, kaatopakan tarkastelu pelin jälkeen (käyttäjä 15.10.): kun peli on loppunut ja pöytää voi katsoa, kaatopakan (poistopakan) voi kääntää näkyviin. Kortit näytetään siinä järjestyksessä, jossa pakka muodostui, kaadoittain ryhmiteltyinä ja kaatokortti merkittynä. Erikseen merkittyinä näytetään myös ne kortit (5 kpl), jotka on laitettu kaatopakkaan jo ennen pelin alkua. Pelin aikana kaatopakka pysyy piilossa. (Engine tallentaa kaatojärjestyksen ja alkuun poistetut kortit, ja ne paljastetaan vasta pelin päätyttyä.)

- Poista valinta -nappi poistetaan (käyttäjä 15.10., yleinen, kaikki pelit ja UI:t): erillistä "Poista valinta" -nappia ei ole. Valinta poistetaan klikkaamalla valittua korttia uudelleen (tai valitsemalla toinen kortti).

- Vastustajan oton animaatio (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS; yleisperiaate kaikkiin peleihin): kun vastustaja tai botti lyö kortin ja ottaa, otto näytetään selkeänä vaiheittaisena animaationa: (1) lyöty kortti lentää kädestä pöytään ja jää hetkeksi korostettuna näkyviin. (2) Jokainen ottoyhdistelmä (ryhmä) korostuu vuorollaan: ryhmän kortit liukuvat yhteen lyödyn kortin viereen, ja ryhmän summa näkyy lyhyesti (esim. "6+4 = 10"), jolloin näkee, että ryhmä muodostaa saman summan kuin lyöty kortti. (3) Lopuksi lyöty kortti ja kaikki ryhmät lentävät yhdessä vastustajan ottopakkaan. Tahti on selkeä mutta ei hidas: noin 0,4–0,6 s per vaihe ja koko otto enintään noin 2–3 s. Reduce Motion lyhentää animaation. Sama vaiheittainen esitys omille otoille, mutta nopeampana.

- BUGI (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS): pöytä 6, 5, J, 7, 4 ja käsi J. Kun pelaaja valitsee tai hoveroi kortin, mitään ei korosteta, vaikka otto vie kaikki kortit (J, 6+5, 7+4). Korjaa: myös silloin, kun vaihtoehtoja on vain yksi (automaattinen otto), otettavat kortit korostetaan aina ja pöytään jäävät himmennetään. Ottovalikossa näkyy silloinkin yksi vaihtoehto, jossa on ryhmät (esim. "J · 6+5 · 7+4"). Mökki: jos otto tyhjentää pöydän ja tuottaa mökin (ja mökki on voimassa), ottovalikon vaihtoehtoon tulee näkyvä erikoismaininta "Mökki!" (merkki/badge). Oton jälkeen "Mökki!" näytetään myös animaationa pöydällä.

- BUGI (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS): (1) Joskus pelaajan tai botin pöytään lyömä kortti ei tule näkyviin pöydälle. Selvitä syy (tilan synkronointi, animaation lopputila, key-/id-törmäys tai renderöintiraja) ja lisää regressiotesti. (2) Kun pöydässä on paljon kortteja, osa piilotetaan, ja se on ehdottomasti kielletty. KAIKKI pöydän kortit näkyvät aina, eivätkä ne mene päällekkäin. Pöydän asettelu skaalautuu: kortit pienenevät ja rivejä lisätään niin, että mikä tahansa korttimäärä (testaa vähintään 20 korttia) mahtuu pöydälle 390 px:n mobiilileveydellä, iPhonella ja työpöydällä. Ei piilotusta, ei '+N'-merkintää, ei vieritystä.

- BUGI (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS): kun vastustaja ottaa pöydästä, oton animaatio lennättää kortit KÄYTTÄJÄN omaan ottopakkaan, vaikka niiden pitää mennä OTTAJAN ottopakkaan. Animaation kohde valitaan ottajan pelaaja-id:n tai istuimen mukaan, ei katsojan mukaan. Lisää testi: vastustajan oton animaation kohde on vastustajan ottopakan sijainti, ja käyttäjän pakka ei kasva. Korjaa samalla vastustajan oton vaiheittaisen animaation tehtävä.

- UI (käyttäjä 16.10., casino ja laisto, web ja iOS): jokaisen pelaajan kääntöpakka eli ottopakka on pelaajan oman paikan vieressä, siis omani oman käteni vieressä ja vastustajan hänen istuimensa vieressä. Se on hieman hajanainen kasa nurinpäin olevia kortteja eikä siisti, kiinteä pakka: jokaisella kortilla on pieni satunnainen kierto (noin ±8°) ja siirtymä (muutama px), ja nämä pysyvät samoina kortin id:n tai siemenen mukaan. Kasa kasvaa korttien lisääntyessä, eikä korttimäärää näytetä.

- YLEISSÄÄNTÖ (käyttäjä 16.10., KORKEA PRIORITEETTI, kaikki pelit): botit ja ihmispelaajat noudattavat täsmälleen samoja sääntöjä, ja kaikki siirrot kulkevat saman rajapinnan läpi. Botti valitsee siirtonsa enginen tuottamasta laillisten siirtojen listasta (legalMoves tai vastaava), ja se lähettää siirron samaa reittiä kuin ihmisen siirto: palvelimen move-käsittely ja enginen validointi. Boteille ei saa olla omaa sääntölogiikkaa tai ohituspolkua, eikä botti saa tehdä tilamuutoksia suoraan. Arkkitehtuurin valvontaan tarvitaan testi: kaikissa peleissä botin jokainen siirto validoidaan enginen apply/validate-funktiolla, ja laiton botin siirto hylätään samalla tavalla kuin ihmisen.

## 8. Verkkotunnus (tarkistettu 13.10.2026 Traficomin RDAP:lla, rdap.fi)
- korttipelit.fi – VARATTU (rek. 2011, voimassa 23.7.2027 asti)
- korttipeli.fi – VARATTU (rek. 2025, voimassa 8.9.2027 asti)
- korttipoyta.fi – vapaa (RDAP 404)
- korttipöytä.fi (xn--korttipyt-32a9q.fi) – vapaa (RDAP 404) 
- pelipoyta.fi – vapaa (RDAP 404)
Ei mitään rekisteröity. Vapaus on hetkellinen; varmista Traficomin palvelusta/rekisteröijältä ennen ostoa.

## 9. Avoimet kysymykset
- (Ratkaistu 13.10.2026: ristikontran tikki- ja tappiosäännöt vahvistettu, ks. rules/ristikontra.md.)

### Animaatioiden alku- ja loppupisteet ja viiveet (käyttäjä 22.10., kaikki pelit)
- Jokainen liukuva kortti lähtee **oikeasta lähtöpisteestä** ja päätyy **oikeaan loppupisteeseen**. Esimerkkejä:
  pakasta käännetty kortti lähtee pakasta ja päätyy pöydän pelipakkaan; pelaajan lyömä kortti lähtee **juuri sen pelaajan**
  kädestä/paikalta (esim. oikealla istuvan) keskelle pöytää; otetut/voitetut kortit menevät **voittajan (tai tiimin)**
  kääntöpakkaan, ei koskaan väärälle pelaajalle.
- Lyöty kortti näkyy pöydän keskellä niin, että on selvää kuka löi mitä (esim. lyöjän paikan päälle näytetään hänen
  lyömänsä kortit hetkeksi suurempina).
- Tikin päättyessä: viimeinen kortti näkyy ensin, **pieni viive**, sitten pöydän kortit kääntyvät nurin ja liukuvat tikin
  voittajan (tai tiimin) kääntöpakalle.
- Viiveet sijoitetaan niihin kohtiin, joissa pelaajan on tärkeää nähdä mitä tapahtui (lyöty kortti, tikin voittaja,
  otto), ei tasaisesti joka vaiheeseen. Animaatiot eivät saa olla turhan hitaita.
- Seuraava tapahtuma ei ala ennen kuin edellinen animaatio on valmis (ei päällekkäisiä tai hyppiviä lentoja).

## 11. Kehitystyökalut ja testaus
- **DEV-skenaario `paskahousu-hidden` (22.10.):** pöydän luontiasetus `devScenario` (`table.create`, valinnainen kenttä; iOS: käynnistysargumentti `-demoScenario <nimi>`, livetesteissä `TEST_RUNNER_KP_DEV_SCENARIO=paskahousu-hidden`) aloittaa Paskahousun (ruotsalainen, `faceDownTableCards`, vähintään 2 paikkaa) vaiheesta, jossa ihmisen (paikka 0) käsi, avoimet pöytäkortit ja pakka ovat lopussa, pino on tyhjä ja hänen ensimmäinen laillinen siirtonsa on piilokortin kääntö (`playHidden`). Botit ovat nostaneet pinon aina kun voivat, joten niillä on kortteja kädessä eivätkä ne voita ennen kääntöä.
- **Ei erillistä pelilogiikkaa:** skenaario on deterministinen siirtosarja (kiinteä siemen + simuloidut siirrot, `server/src/devscenarios.ts`), jonka jokainen siirto kulkee moottorin `legalMoves`/`apply`-validoinnin läpi ja kirjataan event logiin; restore/replay toimii normaalisti. Vain pöydän ensimmäinen peli (uusinnassa ei).
- **Käyttöönotto:** palvelin `KP_DEV_SCENARIOS=1 PORT=18477 node server/src/main.ts` (vain kehitys). Ilman asetusta tai `NODE_ENV=production`-tilassa (estää aina) `devScenario`-pyyntö hylätään virheellä (`bad_request`). Palvelin kirjoittaa käynnistyksessä varoituksen. Yhdistettävissä `KP_DEV_SEEDS`-asetukseen (se ei vaikuta skenaarion siemeneen).
- Muut kehitysasetukset: `KP_DEV_SEEDS=peli:<64 hex>` (kiinteä siemen, `server/src/devseeds.ts`, ei tuotannossa).

### Jakoanimaatio (käyttäjä 22.10., kaikki pelit)
- Jaossa kortit ilmestyvät pelaajan käteen **vasta kun jaettu kortti saapuu** pakasta käteen, yksi kerrallaan sitä mukaa kuin
  jaetaan. Kättä ei saa näyttää valmiiksi täynnä ennen jakoanimaatiota (virhe 22.10.: kortit näkyivät heti kädessä ja lensivät
  pakasta vasta sen jälkeen). Sama koskee vastustajien kortteja/kortinselkiä ja pöytään jaettavia kortteja.

### Tikkipinot (käyttäjä 22.10., tikkipelit, erityisesti joukkuepelit)
- Joukkueen tikit ovat selkeästi **yhden joukkueen pelaajan luona** (yksi pino per joukkue, ei jaettuna tai keskellä).
- Tikkipinojen paikka on **kiinteä**: ne eivät saa siirtyä sen mukaan, kuinka paljon kortteja pöydällä on tai miten pöydän
  asettelu muuttuu.
- Pinot ovat **syrjässä** niin, etteivät ne peitä pöydän kortteja, käsiä tai painikkeita eivätkä muuten haittaa peliä.
- Tikkipinot näytetään **pienempinä kortteina** kuin pelikortit, koska ne eivät ole pelin kannalta merkitseviä.

### Pelipakkaan heitetyt kortit (käyttäjä 22.10., pelit joissa kortit lyödään keskelle pinoon/tikkiin)
- Pelipakkaan pelattu kortti "heitetään": se jää pienellä satunnaiselta näyttävällä (deterministisellä, esim. kortin ja
  siirron mukaan) kiertymällä ja siirtymällä, ei täysin suoraan muun pinon kanssa. Luontevampi vaikutelma.
- Heitetty kortti jää hieman **lyöjän istumapaikan puolelle** pinon keskipisteestä, jotta yhdellä silmäyksellä näkee, kuka
  pelasi minkäkin kortin.
- Kortit ovat aina **hieman päällekkäin** niin, että lyöntijärjestys näkyy (myöhempi kortti aiemman päällä).
- Tämä koskee pelipakkaa/tikkiä. Casinon/Laistocasinon pöytäkortit noudattavat edelleen sääntöä "kaikki näkyvissä, ei päällekkäin".

### Lyöntipakan tutkiminen viuhkana (käyttäjä 22.10.)
- (Tarkennus 22.10.) Selaus pois: pinosta näkyvät päällimmäiset lyödyt kortit hajalleen heitettyinä, jotta ne erottaa toisistaan. Selaus päällä: hoveroimalla (iOS: pitkä painallus) voi tutkia koko pakan.
- Kun hiirellä hoveroi lyöntipakkaa/pelipakkaa, pakka levitetään animoidusti siistiksi viuhkaksi, josta näkyvät kaikki sen
  kortit lyöntijärjestyksessä. Kun hiiri poistuu, viuhka palaa pinoksi. Kosketuslaitteilla (iOS) sama pitkällä painalluksella
  (vapautus sulkee). Viuhka ei muuta pelitilaa eikä estä peliä.
- Ominaisuus on **pöytäasetus** (päälle/pois), koska joissain peleissä pakkaa ei saa tutkia. Asetus koskee kaikkia pöydän
  pelaajia tasapuolisesti, ja palvelin kertoo sen asiakkaille. Oletusarvo määritellään pelikohtaisesti rules/<peli>.md:ssä
  sen mukaan, saako pelin säännöissä pakkaa tutkia (jos epäselvää, kysy käyttäjältä ja käytä siihen asti oletusta pois).
- Kun asetus on pois, hover/pitkä painallus ei tee mitään.

### Käden täydennys heti oman lyönnin jälkeen (käyttäjä 22.10., yleinen sääntö)
- Peleissä, joissa pelaajan kädessä pitää olla tietty määrä kortteja ja pakasta täydennetään (esim. Ristikontra), jokainen
  pelaaja ottaa pakasta seuraavan korttinsa **heti oman lyöntinsä jälkeen**, ei vasta kun koko tikki on pelattu.
  Järjestys: pelaaja lyö kortin, sitten nostaa pakasta, ja vasta sitten seuraava pelaaja lyö.
- Tämä on sekä pelilogiikkaa (moottorin tila ja nostojärjestys) että animaatiota: kortti liukuu pakasta juuri sen pelaajan
  käteen heti hänen lyöntinsä jälkeen ja näkyy kädessä vasta saapuessaan (ks. "Jakoanimaatio").
- Tarkennus (käyttäjä 22.10. klo 14:09): lyöjän paikan päälle näytettävä suurempi kopio lyödystä kortista koskee **vain
  muita pelaajia** (vastustajat, joukkuetoveri). Kun pelaaja lyö itse, näytetään vain yksi kortti, se joka liukuu
  pelipakkaan; omaa korttia ei näytetä toista kertaa suurempana sen alla (bugi 22.10.).
- Tarkennus (käyttäjä 22.10. klo 14:10): sama tuplakorttibugi (lyöty kortti + sen alla isompi kopio samasta kortista) näkyy
  **kaikkien pelaajien** lyönneissä. Lyöty kortti näkyy pöydällä aina vain kerran. Muiden pelaajien lyöntien suurennettu
  korostus saa näkyä vain hetken lyöjän paikan kohdalla, ei pelipakassa lyödyn kortin alla tai päällä.
- **KORVAA edelliset tarkennukset suurennetusta kopiosta (käyttäjä 22.10. klo 14:10):** erillistä suurennettua kopiota ei ole
  lainkaan. Muun pelaajan lyönti animoidaan **yhdellä ja samalla kortilla**: kortti lähtee lyöjän paikalta, kääntyy näkyviin
  ja skaalautuu suuremmaksi (korostuskoko), **pysähtyy hetkeksi** (tässä on viive, jotta kaikki näkevät mitä lyötiin), jatkaa
  sitten matkaa pelipakkaan ja skaalautuu samalla normaaliin pöytäkokoon, ja asettuu "heitetyksi" lyöjän puolelle.
  Oma lyönti: sama yksi kortti liukuu kädestä pakkaan (ei tarvetta kääntöön; ei kopiota).
- Risti-seiska (käyttäjä 22.10.): pöytä on seiskojen vaakarivi, 8 ja suuremmat seiskan yläpuolelle ja 6 ja pienemmät alapuolelle.
  Tarkemmin rules/risti-seiska.md "Pöydän asettelu".

### Käyttäjän vastaukset animaatiotarkastuksen kysymyksiin (22.10. klo 14:15)
- **F22:** Pelaajan karikatyyri/avatar reagoi vasta, kun lyöty kortti on laskeutunut pöytään.
- **F23 (yleinen joukkuesääntö):** Tiimin otto-/tikkipino sijoitetaan sen tiimin pelaajan viereen, joka ottaa tiimille
  **ensimmäisen** oton/tikin, ja pysyy sen jälkeen siinä paikassa koko jaon ajan (ei siirry). Koskee parikasinoa ja kaikkia
  joukkuepelejä.
- **Reduce Motion:** Lennot jätetään pois, mutta lyöty kortti näytetään silti hetken suurena ja pysähdys säilyy, jotta tieto
  siitä kuka löi mitä ei katoa.
- Risti-seiska, TARKENNUS (käyttäjä 22.10. klo 14:23): seiskojen ylä- ja alapuolella on yksi pino kummallakin puolella, josta
  näkyy vain viimeisin lyöty kortti. Poikkeus "kaikki pöydän kortit näkyvissä" -säännöstä. Ks. rules/risti-seiska.md.

### Säännöt-nappi pelipöydässä (käyttäjä 22.10. klo 14:34, kaikki pelit)
- Pelipöydässä on aina näkyvä **"Säännöt"**-nappi. Se avaa kesken pelin (peli ei keskeydy) kyseisen pelin sääntöoppaan
  paneelina/arkkina, josta näkee heti, miten peliä pelataan.
- Opas näyttää **tämän pöydän voimassa olevat asetukset** (esim. Risti-seiskan antopeli/ottopeli ja ässän arvo, Casinon
  kuvat summissa, viuhka päällä/pois) korostettuina, ei vain yleisiä sääntöjä.
- Sisältö tulee samasta sääntöoppaasta kuin muualla sovelluksessa (yksi lähde). Web + iOS + Mac/PC; sulkeutuu napautuksella/Esc.

### Nosto klikkaamalla pakkaa (käyttäjä 22.10. klo 14:37, yleinen sääntö)
- Kun pelaajan pitää tai saa nostaa kortin pakasta (esim. Seiskanvaihto), nosto tehdään **klikkaamalla/napauttamalla pakkaa**.
  Pakka korostuu (hehku/kursori) silloin, kun nosto on sallittu. Erillistä "Ota kortti" -nappia ei tarvita (se voi jäädä
  saavutettavuuden vuoksi vain näppäimistö-/VoiceOver-toiminnoksi, ei näkyväksi pääpainikkeeksi).
- Nosto kulkee saman moottorin siirron ja validoinnin kautta; kun nosto ei ole sallittu, klikkaus ei tee mitään.
- Koskee kaikkia pelejä, joissa nostetaan pakasta.

### Pakkosiirrot automaattisesti (käyttäjä 22.10. klo 14:41, yleinen periaate)
- Kun pelaajan ainoa laillinen siirto on pakkosiirto (esim. Paskahousun pakkonosto), siirto tehdään automaattisesti 1,5 s
  kuluttua edellisen animaation päättymisestä, ellei pelaaja tee sitä itse. Palvelin ajastaa, sama siirtorajapinta.


### Poistetut kortit (käyttäjä 22.10.)
- Kaadetut tai poistetut kortit eivät jää pöydälle pinoksi. Ne kootaan, käännetään selkä ylöspäin ja liu'utetaan pöydän ulkopuolelle, jolloin ne katoavat näkyvistä.


### Animaatiojono ja bottien tahti (käyttäjä 22.10.)
- Kaikki pelitapahtumat animoidaan jonossa yksi kerrallaan. Seuraava animaatio alkaa vasta, kun edellinen on valmis.
- Botti siirtää vasta, kun edellinen animaatio on ehtinyt valmistua, ja sen lisäksi pitää luonnollisen miettimistauon. Pelin pitää näyttää oikealta, kun sitä katsoo, eikä kaikki saa tapahtua kerralla.

- (Tarkennus 22.10.) Kaatava yhdistelmä näkyy 2 sekuntia, ennen kuin se kootaan. Sen jälkeen pino liukuu kohti kaatopakan sijaintia, joka voi olla pöydän ulkopuolella. Paskahousussa neljän samanarvoisen kortin kohdalla nosto pakasta tapahtuu vasta, kun pelaaja on valinnut kaatamisen tai pitämisen.
- Kaatoanimaatio, päätökset 22.10. klo 21:34: (1) Kaatava yhdistelmä on näkyvissä 2 s laskeutumisesta ennen kokoamista (`ANIM.burn.showMs` 1400; Reduce Motion lyhyempi). (2) Kaadettu pino liukuu aina kaatopakkaa kohti. Kaatopakalla on oma määritelty sijaintinsa, nykypäätöksen mukaan pöydän ulkopuolella (offscreen), ja suunta lasketaan kaatopakan sijainnista (ei kaatajasta eikä kiinteästi oikealle). (3) Paskahousun neljän samaan valinnassa (`fourOfKindChoice`) nosto pakasta tehdään vasta valinnan jälkeen: `play` ei nosta, `burnFour` tuottaa `burn` ja sen jälkeen `draw`, `keepFour` tuottaa `draw` (asetus `refillAfterFourChoice`, oletus päällä, vanhoissa peleissä pois). Ks. docs/kaatoanimaatiot.md.


### Risti-seiska: kortin antamisen merkki (käyttäjä 26.10.)
- Kun pelaajan pitää antaa kortti, vastustajan puolelta pöydän reunalta ojentuu käsi, joka heiluu kohti antajan kortteja. Kortit korostuvat ja yläpuolelle tulee ohjeteksti. Annettu kortti lentää vastaanottajalle, ja käsi vetäytyy. Reduce Motion: käsi on paikallaan ilman heilumista.
- Lisäksi kaareva nuoli osoittaa antajan pelattujen korttien päältä sen pelaajan suuntaan, jolle kortti annetaan (käyttäjä 26.10., "kenties"). Nuoli piirtyy animoidusti ja häviää kortin annettua.
- **Toteutus (web `web/src/components/GiveSign.tsx`, `web/src/game/giveSign.ts`; iOS `GiveSign.swift`).** Merkki näkyy antopelissä niin kauan kuin kortin pyytäjä odottaa (`pendingFor` asetettu) ja katoaa, kun anto on käsitelty (jonon näyttämä näkymä), jolloin korttilento hoitaa loppuliikkeen. Antaja on pyytäjää edeltävä pelaaja. Ottopelissä (satunnainen otto) ei ole odotusvaihetta, joten merkkiä ei näytetä.
  - Kaareva nuoli: kultainen, lähtee antajan paikalta pöydän keskustaa kohti ja kaartuu vastaanottajan paikkaa kohti (kärki päässä). Piirtyy ~1,1 s, kärki ilmestyy viimeisenä.
  - Käsi: yksinkertainen SVG/SwiftUI-käsi (avoin kämmen, hiha) vastaanottajan puolella, kierretty osoittamaan antajaa kohti, heiluu hitaasti (~1,3 s).
  - Antajalle (jos voi antaa): omat kortit nousevat kevyesti ja saavat kultaisen kehyksen ja sykkivän hehkun; käden yläpuolella ohjeteksti "Anna kortti – valitse käsistäsi kortti, jonka annat {nimi}" (en: "Give a card – choose a card ..."). Muille selite "{antaja} miettii, minkä kortin antaa sinulle / pelaajalle {nimi}". Valinta tehdään kuten muussakin siirrossa (napautus).
  - Vähennetty liike (järjestelmäasetus tai `prefers-reduced-motion`): nuoli ja käsi ilmestyvät paikalleen ilman piirtoa ja heilumista, korostus on staattinen (ei sykettä).
  - Kapea näyttö (leveys <= 400 px/pt, esim. iPhone SE): käsi jätetään pois, jäljelle jäävät nuoli, korostus ja ohjeteksti.

- (Tarkennus 26.10.) Tikin ratkaiseva viimeinen kortti lentää aina ensin pöytään kuten muutkin tikin kortit. Tikin keruu (viive, kääntö, liuku ottopakkaan) alkaa vasta, kun se on laskeutunut. Ei oikotietä kädestä ottopakkaan, vaikka lyöjä itse ottaa tikin.

- (Tarkennus 26.10.) Lyöntipakassa ja tikissä kortit ovat aina päällekkäin lyöntijärjestyksessä, uusin päällimmäisenä. Yksikään kortti ei saa mennä alle istumapaikan tai heiton suunnan takia.
