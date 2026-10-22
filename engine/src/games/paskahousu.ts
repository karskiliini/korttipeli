// Paskahousu – suomalainen häviäjäpeli: kortit pitää päästä eroon, viimeinen kortillinen häviää.
// Pelaajia 2–8 (suositus 3–6), 52 kortin pakka. Sääntödokumentti: rules/paskahousu.md.
//
// Tulkinnat:
// - Arvojärjestys 3 < … < K < A; kakkonen on erikoinen. Pinoon lyödään vähintään yhtä suuri kortti.
// - Aloittaja (käyttäjä 14.10.): peli alkaa pelaajalta, jolla on punainen kakkonen (hertta/ruutu 2). Jos
//   useammalla, voittaa ensimmäinen jakajasta myötäpäivään laskien. Jos kenelläkään ei ole punaista kakkosta,
//   sama punaisella kolmosella, sitten nelosella jne. (arvojärjestys 2, 3 … K, A). TULKINNAT: "kädessä" =
//   pelaajan käsikortit jaon jälkeen (ruotsalaisessa tilassa vain käsi, ei pöytä- eikä piilokortteja; jos
//   vaihtovaihe on käytössä, vaihdon jälkeinen käsi). Moottorilla ei ole jakajaa: jakaja on viimeinen paikka
//   (jako alkaa paikasta 1), joten "jakajasta myötäpäivään" = paikkajärjestys 1, 2, … Jos kädessä ei ole yhtään
//   punaista korttia (vain 2 pelaajaa, harvinaista), käytetään samaa arvojärjestystä mustilla korteilla
//   (risti ennen pataa). Kahdella pakalla sama sääntö; samalla paikalla ruutu ja hertta: hertta kelpaa
//   ensin (ei merkitystä, kortti vain ilmoitetaan). Aloittajan valintaperuste on julkinen tapahtuma
//   starter { player, card } (aloituskortti paljastetaan kaikille, myös valepaskassa), joka lähetetään
//   pelin ensimmäisen siirron tapahtumien kärjessä (vaihtovaiheessa viimeisen ready-siirron yhteydessä);
//   näkymän starter-kenttä kertoo saman. Sääntö ei vaadi aloituskortin lyömistä, joten aloittaja saa
//   lyödä minkä tahansa kortin (ei vaadita).
// - Poistopakka (käyttäjä 14.10.): kaadetut kortit menevät kuvapuoli alas poistoon, jota ei voi katsoa
//   pelin aikana: näkymä näyttää poistosta vain korttimäärän (cards [] kaikille ja katsojalle).
//   burn-tapahtuma kertoo vain määrän; pinon kortit olivat jo julkisia (paitsi valepaskassa, jossa pino on
//   kuvapuoli alas eikä niitä paljasteta). allCards sisältää poistetut (korttien säilyvyys).
// - Siirrot: play (yksi tai useampi samanarvoinen kortti), tryDeck (pakan päällimmäinen paljastetaan;
//   käy -> lyödään, muuten kortti ja pino nostetaan käteen) ja pickUp (nosta pino).
//   tryDeck (tryDeckAlways, oletus päällä; käyttäjä 15.10.): sallittu aina kun pakkaa on jäljellä ja pelaaja saa
//   tavallisesti lyödä (oma vuoro, normaali lyöntitilanne): myös mustan kakkosen jälkeen, tyhjällä pöydällä ja
//   vaikka kädessä olisi lyötävää. Ei sallittu: kuollut pino (tyhjään pöytään lyöty 10/A, seuraavan on pakko
//   nostaa), vaihtovaihe, neljä samaa -valinta (fourPending), valepaska (ei tryDeckiä), pakan loputtua. Ruotsalaisen
//   piilo-/pöytäkorttivaiheessa pakka on jo tyhjä. Käännetty kortti lyödään jos se käy (myös uusi
//   kuvakorttisääntö; tyhjään pöytään käännetty J/Q/K ei käy kun pakkaa on vielä jäljellä käännön jälkeen),
//   muuten nostetaan se ja pino (tyhjällä pöydällä vain se kortti). Botit eivät kokeile pakkaa jos niillä on
//   lyötävää (server/src/bots.ts). Legacy: tryDeckAlways=false = vanha sääntö (vain jos ei lyötävää ja pino ei tyhjä).
//   pickUp on aina sallittu, kun pinossa on kortteja (myös vapaaehtoisesti).
// - Käsi täydennetään handSize:en jokaisen pelatun kortin/kaadon jälkeen, kunnes pakka loppuu.
// - 10 kaataa, kun päällä on 3–9 (hardTwo=false: myös kakkonen, koska se on tällöin pienin kortti,
//   eli 10 kaataa 2–9; aceIsHigh14: 10 kaataa minkä tahansa kortin). Ässä kaataa, kun
//   päällä on kuvakortti J/Q/K (aceIsHigh14: ässä on tavallinen ylin kortti, arvo 14). Ässä ja 10
//   eivät ole laillisia muille korteille.
//   Kaadossa pino ja kaataja poistetaan ("Poistetut") ja kaataja jatkaa.
// - 10 (ja ässä, jos ei aceIsHigh14) tyhjään pöytään ei kaada: se jää pinoon ja seuraavan pelaajan
//   ainoa siirto on nostaa se (hän menettää vuoronsa, nosto päättää vuoron).
// - hardTwo (oletus): kakkonen käy minkä tahansa päälle paitsi elävän 10:n tai ässän (sääntödokumentin
//   "paitsi 10/A"; kaatajakorttien päälle ei lyödä kakkosta) ja sen päälle voi lyödä vain toisen kakkosen.
//   anyOnTwo: kakkosen päälle saa lyödä mitä tahansa (kakkonen on "nollaaja"). Ilman hardTwo:ta
//   kakkonen on tavallinen pienin kortti (arvo 2) eikä sillä ole erityisvoimia.
// - multiCardMaxRank: useita samanarvoisia kortteja saa lyödä kerralla, jos kortin arvo (3–13, ässä 14,
//   kakkonen 15) on enintään tämä; 15 = ei rajaa. Kaikki suitit-yhdistelmät ovat erillisiä siirtoja.
//   TULKINTA (käyttäjä 15.10.): avain multiCardMaxRank on käyttäjän "multiPlayMaxRank" (nimi säilytetään,
//   tallennetut configit käyttävät sitä); oletus 13 (K). kaatoSingle (oletus päällä): 10 ja kaatokortti-ässä
//   (ei aceIsHigh14; sen kanssa ässä on tavallinen kortti, jota koskee vain multiCardMaxRank ≥ 14) lyödään
//   aina yksitellen kaikista lähteistä (käsi, pöytä, valepaskan ilmoitettu arvo). Pois päältä: entinen
//   käytös (ruotsalaisessa tilassa vain kaatava/kuollut kaatokortti yksin, burnerSingleOnly). twoSingle
//   (oletus päällä): kova (hardTwo) tai nollaava (anyOnTwo) kakkonen yksitellen kaikista lähteistä. Pois
//   päältä: kädestä/ilmoituksesta kakkosia vain multiCardMaxRank-rajalla (15 = ei rajaa), mutta pöytäkortti-
//   kakkoset ovat silti yksitellen (14.10. ruotsalainen sääntö). Ilman hardTwo/anyOnTwo kakkonen on tavallinen.
//   Vanhoille tallennetuille peleille (ei näitä avaimia) palvelin täyttää restoressa kaatoSingle/twoSingle
//   = false (GameModule.legacyConfigDefaults), jolloin replay on entisellään.
// - redTwoOrdinary (oletus päällä; käyttäjä 15.10., BUGIKORJAUS): vain MUSTAT kakkoset (pata, risti) ovat
//   kovia/nollaavia kakkosia (hardTwo, anyOnTwo, twoSingle). Punainen kakkonen (hertta, ruutu) on tavallinen
//   pienin kortti (pseudoarvo 0, effRank): käy vain tyhjään pöytään tai toisen punaisen kakkosen päälle
//   (sen päälle käy mikä tahansa, myös musta kakkonen) eikä esim. K:n päälle. TULKINNAT: punaisia kakkosia
//   saa lyödä useita multiCardMaxRank-rajan mukaan; 10 kaataa punaisen kakkosen päällä kuten 3–9 (ei hard);
//   (15.10. korjattu: kuvakortin vähimmäispohja estää kuvakortin punaisen kakkosen päälle, ks. minRankForFaceCards); neljä samaa
//   -kaato käyttää efektiivistä arvoa (effRank), joten punaiset ja mustat kakkoset eivät muodosta neljää samaa.
//   Aloittajasääntö (punainen 2, 3 …) ei muutu. Valepaskassa ilmoitus
//   on pelkkä arvo ilman maata, joten ilmoitus "2" tarkoittaa aina kovaa kakkosta (punaisen kakkosen saa
//   ilmoittaa kakkoseksi, kuten mitä tahansa korttia). Ilman hardTwo:ta kaikki kakkoset ovat tavallisia.
//   Legacy: vanhoille tallennetuille peleille redTwoOrdinary = false (kaikki kakkoset kovia).
// - noFaceOnEmptyWhileDeck (oletus päällä; käyttäjä 15.10.): kuvakorttia (J, Q, K) ei saa lyödä tyhjään
//   pöytään (tyhjä pino, esim. alussa tai kaadon jälkeen) niin kauan kuin nostopakassa on kortteja; pakan
//   loputtua ei rajoitusta. Koskee käsilyöntejä, pöytäkortteja ja valepaskan ilmoituksia. TULKINTA (ettei
//   siirtolista tyhjene, sillä tyhjällä pöydällä ei voi nostaa eikä kokeilla pakkaa): jos kädessä ei ole
//   yhtään muuta lyötävää kuin kuvakortteja, ne saa silti lyödä (varasääntö); muuten ne kielletään.
//   Legacy: vanhoille tallennetuille peleille false.
// - minRankForFaceCards (oletus 7; käyttäjä 15.10., BUGI + sääntö): kuvakortin (J/Q/K) saa lyödä vain päälle,
//   jonka arvo on vähintään tämä, eli 7, 8, 9 tai kuvakortti; EI punaisen kakkosen (pienin kortti) eikä 3–6:n
//   päälle. Tyhjään pöytään sääntö ei koske (noFaceOnEmptyWhileDeck on erillinen). Koskee käsilyöntejä,
//   pöytäkortteja, pakasta käännettyä korttia, botteja (legalMoves) ja valepaskan ilmoituksia (ilmoitettu arvo,
//   ilmoitettu "2" = kova kakkonen, jonka päälle vain kakkonen, joten estyy muutenkin; ilmoitus kuvakortista
//   vain ilmoitetun 7+ päälle). 3 = ei rajoitusta (silloin punainenkaan 2 ei estä). Aiemmin koodi käsitteli
//   punaisen kakkosen arvona 3, joten pohjalla > 3 se esti jo, mutta oletus 3 ei rajoittanut mitään. Legacy:
//   vanhoille tallennetuille peleille minRankForFaceCards = 3 (GameModule.legacyConfigDefaults), replay ennallaan.
// - Kaatokorttien perussääntö (käyttäjä 15.10.): ässän saa lyödä VAIN kuvakortin (J/Q/K) päälle (kaataa)
//   ja 10:n VAIN päälle 2–9 (punainen 2 mukaan lukien, redTwoOrdinary; kaataa). Ässä 3–9:n, 10:n, ässän tai
//   punaisen kakkosen päälle ja 10 kuvakortin, ässän tai 10:n päälle on laiton (koodit paskahousu.aceOnlyOnFace /
//   tenOnlyOnLow). Mustan kovan kakkosen päälle edelleen vain kakkonen (onTwoOnlyTwo ensin). Tyhjään pöytään
//   lyöty 10/A ja kuollut pino ennallaan. TULKINTA: aceIsHigh14-tilassa sääntö ei koske ässää (tavallinen ylin
//   kortti) eikä 10:tä (kaataa kaiken). Valepaskassa sama sääntö koskee ilmoitettuja arvoja
//   (legalClaims käyttää canPlayRank:ia). Sääntö ei ole asetuksella pois kytkettävissä.
// - fourOfKindBurns (oletus nyt päällä): jos pinon neljä päällimmäistä korttia ovat samanarvoiset (usealla
//   lyönnillä, kenen tahansa lyöminä; viides+ samaa keepFourin jälkeen tarjoaa valinnan uudelleen), pino saa
//   kaataa. fourOfKindChoice (oletus päällä): lyöjä valitsee siirrolla burnFour (pino poistetaan, sama burn-
//   tapahtuma kuin muissa kaadoissa, lyöjä jatkaa) tai keepFour (pino jää, vuoro seuraavalle); odotus on tilassa
//   fourPending ja lyöjällä ovat silloin ainoat lailliset siirrot [burnFour, keepFour], muille ei siirtoja;
//   näkymän fourChoice-lippu kertoo tilan. Botit/autopilot/aikakatkaisu valitsevat aina burnFour (server/src/
//   bots.ts). TULKINTA: jos lyöjä pääsi neljännellä kortilla ulos, pino kaatuu automaattisesti (ei valintaa).
//   Valepaskassa valintaa ei ole: neljän samaa ilmoitettu kaato odottaa epäilyä/hyväksyntää kuten muutkin
//   ilmoitetut kaadot (burnPending; accept = kaato), joten epäilyikkuna säilyy ennallaan. fourOfKindChoice=false:
//   vanha automaattikaato. Legacy: vanhoille peleille fourOfKindBurns false ja fourOfKindChoice false.
// - Käden järjestys (redTwoOrdinary): punaiset kakkoset vasemmassa laidassa ennen kolmosia, mustat oikealla
//   ässän jälkeen (sortHand); legacyssä kaikki kakkoset oikealla kuten ennen.
// - Peli päättyy, kun vain yksi pelaaja on vielä kortillinen: hän on paskahousu (losers), muut voittajia
//   (winners = tyhjäksi pääsyn järjestys). Tyhjäksi päässeet ohitetaan vuorossa.
// - faceDownTableCards (oletus pois, ruotsalainen "Shithead"): jaossa kullekin 3 piilokorttia (kuvapuoli
//   alas), niiden "päälle" 3 pöytäkorttia (kuvapuoli ylös, näkyvät kaikille) ja käsi (handSize).
//   Kun nostopakka ja käsi ovat tyhjät, pelataan pöytäkortit (siirto playTable { card }), ja kun ne
//   on pelattu, piilokortit sokkona (siirto playHidden { slot } – vain indeksi 0–2, kortti ei paljastu
//   ennen lyöntiä). Sopimaton piilokortti paljastetaan ja nostetaan käteen yhdessä pinon kanssa.
//   Pinon nosto (pickUp) tuo kortit käteen, jolloin käsi pelataan tyhjäksi ennen pöytä-/piilokortteja.
//   Pelaaja on "ulkona" vasta kun käsi, pakka, pöytä- ja piilokortit ovat kaikki loppu.
//   Käyttäjän säännöt 14.10. (ruotsalainen = espanjalainen):
//   1) Piilokortit pelataan aina yksitellen (playHidden { slot }).
//   2) Avoimia pöytäkortteja saa lyödä useita samanarvoisia kerralla kuten kädestä (multiCardMaxRank-raja).
//      Moniliike on playTable { tableCards: [..] } (k >= 2, sortCards-järjestyksessä); yhden kortin
//      muoto playTable { card } säilyy ennallaan (tallennetut pelit toistuvat). Kovat kakkoset (hardTwo)
//      ja nollaavat kakkoset (anyOnTwo) lyödään pöydältä vain yksi kerrallaan. Ilman hardTwo/anyOnTwo
//      kakkonen on tavallinen kortti eikä rajoitusta ole. Kädestä kakkosia koskee vain multiCardMaxRank.
//   3) Kaatokortit lyödään yksi kerrallaan. TULKINTA: koskee ruotsalaisessa tilassa sekä kättä että
//      pöytäkortteja. "Kaatokortti" = 10 tai ässä SILLÄ HETKELLÄ kun se kaataa pinon (burnKind 'burn':
//      10 päällä 3–9 [hardTwo: ei 2:n päällä], aceIsHigh14: 10 kaikkea; ässä päällä J/Q/K) tai kun se on
//      tyhjään pöytään lyötynä kuollut kaatokortti (burnKind 'dead', ks. 4). 10 tavallisena lyöntinä
//      (esim. 10:n päälle, tai ässä 3–9:n päälle jossa ässä ei kaada) ei ole kaato, joten niitä saa
//      lyödä useita multiCardMaxRank-rajan mukaan. Peruspelissä (ei faceDownTableCards) rajoitusta ei ole.
//      Neljän samaa -kaato (fourOfKindBurns) ei ole "kaatokortti" tässä mielessä.
//   4) Tyhjään pöytään lyöty kaatokortti on kuollut pino (state.dead): seuraava pelaaja nostaa sen
//      (ainoa siirto pickUp) ja menettää vuoronsa. Pätee kaikille lähteille: käsi, pöytäkortti ja
//      sokkona käännetty piilokortti (reveal + deadPile).
//   Muut rajaukset: piilokortit ovat pelattavissa vasta kun kaikki pöytäkortit on pelattu (ei
//   paikkakohtaista peittoa); pöytäkorttien aloittaja valitaan vain jaetuista käsikorteista (ilman
//   vaihtovaihetta) tai vaihdon jälkeisistä käsistä.
//   Jako vie 6+handSize korttia/pelaaja, joten pelaajia saa olla enintään 4 (52 kortin pakka).
// - tableCardSwap (oletus päällä, vaikuttaa vain faceDownTableCards-tilassa): jaon jälkeen on vaihtovaihe
//   ennen pelin alkua. Engine tukee vain yhtä vuorossa olevaa pelaajaa, joten vaihtovaihe on vuorotellen:
//   paikasta 1 alkaen kukin pelaaja vaihtaa vuorollaan 0..n kertaa (siirto swap { cards: [käsikortti],
//   table: pöytäkortti } – cards-kenttä on käsikortti, jotta asiakkaat valitsevat sen kuten pelattavan kortin – käsikortti ja avoin pöytäkortti vaihtavat paikkaa, pöytäkortin paikka säilyy) ja
//   päättää vuoronsa siirrolla ready, jonka jälkeen hän ei enää vaihda. Kun kaikki ovat ready, peli
//   alkaa normaalisti; aloittaja lasketaan vaihdon jälkeisistä käsistä (pienin kortti kuten ennenkin).
//   Vaihdot ovat julkisia tapahtumia (swap): vaihtoon laitettu käsikortti päätyy avoimeksi pöytäkortiksi
//   ja pöytäkortti oli jo avoin, joten muuta piilotietoa ei paljastu; view ei näytä muiden käsiä.
// - bluffMode = "valepaska" (oletus "none"; ei yhdistettävissä faceDownTableCards-tilaan): kortit lyödään
//   pinoon kuvapuoli alaspäin ja lyöjä ilmoittaa arvon (siirto play { cards, claim }, claim = arvomerkki
//   A,2..9,T,J,Q,K). Lyötävät kortit ovat aina samanarvoisia (todellinen arvo), ilmoitus voi poiketa siitä;
//   kaikki kortit ilmoitetaan samaksi arvoksi. Ilmoituksen pitää olla laillinen normaalisääntöjen mukaan
//   suhteessa pinon edelliseen ilmoitettuun arvoon (pino pitää kirjaa ilmoituksista, state.claims), ja
//   useita kortteja saa lyödä multiCardMaxRank-rajan mukaan ILMOITETUN arvon perusteella.
//   Jokainen hyväksytty muu sääntö (kova kakkonen, kuvakorttien pohja, 10/A:n kaato ja kuollut pino,
//   neljä samaa) lasketaan ilmoitetuista arvoista. tryDeck-siirtoa ei ole (ilmoituksella saa aina lyödä
//   minkä tahansa kortin, joten "kokeile pakasta" on tarpeeton); pickUp säilyy.
//   Epäily (käyttäjän sääntö 14.10.: KAIKKI pelaajat voivat epäillä, ei vain seuraava). MALLI "vuoron
//   ulkopuolinen epäily": kun kuvapuoli alas -lyönti on tehty, epäilyikkuna on auki (state.lastPlay !== null)
//   kunnes seuraava pelaaja tekee oman siirtonsa (lyönti, nosto tai kaatoilmoituksen hyväksyntä). Ikkunan
//   aikana jokainen muu kortillinen pelaaja (ei ulkona olevat, ei lyöjä itse) voi tehdä challenge-siirron
//   ("Valetta!"); ensimmäinen epäily ratkaisee. activePlayers = [vuorossa oleva, ...muut epäilyoikeutetut]
//   (vuorossa oleva ensin, sitten paikkajärjestyksessä); turnPlayers = [vuorossa oleva] (vuoroaika, push ja
//   pakotettu aikakatkaisusiirto koskevat vain häntä). Vuoron ulkopuolisen pelaajan ainoa siirto on
//   challenge (epäilemättä jättäminen = ei tee mitään; accept ja pickUp ovat vain vuorossa olevan siirtoja).
//   Rinnakkaiset siirrot sarjallistaa palvelimen jono: myöhässä tullut epäily kohtaa jo muuttuneen tilan
//   (seq vanhentunut / ikkuna sulkeutunut) ja hylätään laittomana siirtona. Valinnan perustelu: engine ja
//   palvelin tukivat jo useaa aktiivista paikkaa (GameModule.activePlayers on lista, requireLegal ja
//   clientView tarkistavat jäsenyyden listassa, jono sarjallistaa), joten varamallia (epäilykierros) ei tarvittu.
//   Viimeisin lyönti paljastetaan (julkinen tapahtuma reveal { cards, claim, lie }, challenge-tapahtuman
//   outOfTurn kertoo, epäilikö vuoron ulkopuolinen): jos jokin kortti poikkeaa ilmoitetusta arvosta,
//   valehtelija nostaa koko pinon ja EPÄILIJÄ (kuka tahansa) aloittaa tyhjään pöytään. Muuten epäilijä nostaa
//   pinon; jos epäilijä oli vuorossa oleva, vuoro siirtyy hänen jälkeensä (kuten pickUp), mutta jos hän
//   epäili vuoron ulkopuolelta, vuoro säilyy alkuperäisellä seuraavalla pelaajalla (väärä epäily ei kuluta
//   hänen vuoroaan). Epäilemättä jättäminen = seuraava tekee mikä tahansa muu siirto (lyönti tai nosto),
//   jolloin edellisen lyönnin ilmoitus jää voimaan eikä sitä voi enää epäillä (kenelläkään).
//   Kaato ja epäily: ilmoitettu kaataja (10, ässä, neljä samaa) ei kaada heti, koska kaatajan jatkaessa
//   kukaan ei ehtisi epäillä. Pino jää paikalleen (state.burnPending) ja seuraavalla pelaajalla on vain kaksi
//   siirtoa: challenge tai accept. accept: pino poistetaan ("Poistetut", edelleen kuvapuoli alaspäin ja
//   piilossa) ja kaataja jatkaa; challenge: epäily ratkeaa kuten yllä (kaato ei toteudu, pino nostetaan).
//   Kaatoilmoituksen voi epäillä myös vuoron ulkopuolelta, mutta accept on vain seuraavan pelaajan siirto.
//   Automaattinen accept: jos kukaan ei epäile BURN_AUTO_ACCEPT_MS (4 s) kuluessa, palvelin pelaa accept-siirron
//   vuorossa olevan puolesta (GameModule.autoMove-vihje; moottori itse on aikaton). Aikaraja ei ole tilassa:
//   accept kulkee palvelimen jonon ja event login kautta tavallisena siirtona, joten replay on identtinen.
//   Aiempi epäily tai manuaalinen accept mitätöi ajastimen (tila muuttuu). Käsin tehtävä accept säilyy.
//   Tyhjään pöytään ilmoitettu 10/ässä on edelleen kuollut pino (julkinen ilmoitus), jonka kuka tahansa
//   muu (ikkunan aikana) voi epäillä. Viimeisen kortin lyönti ei vielä vie ulos (state.pendingOut): pelaaja merkitään ulos vasta kun
//   seuraava pelaaja ei epäile (tai epäily epäonnistuu); näin ulospääsy ei paljasta lyönnin todenperäisyyttä.
//   Jos lyöjä jää kiinni valheesta, hän nostaa pinon ja jatkaa pelaajana.
//   Piilotieto: view ei näytä pinon eikä poistettujen kortteja (cards [] ja count); play-tapahtuma kertoo vain
//   määrän ja ilmoitetun arvon. Kortit paljastuvat vain epäilyssä (reveal).
// - twoDecks (oletus pois): pakka on kaksi tavallista 52 kortin pakkaa (104 korttia), joten samat
//   kortit (esim. kaksi pata-seiskaa) voivat esiintyä useaan kertaan. Korttien käsittely on monijoukkomaista:
//   käsistä/pöydältä poistetaan lyödessä vain yksi kappale per valittu kortti, ja identtiset siirrot
//   (esim. kaksi samaa korttia, joista valitaan yksi) esiintyvät siirtolistassa vain kerran. Pöytäkortin
//   vaihto/lyönti koskee vain yhtä kahdesta samasta pöytäkortista. Neljän samanarvoisen kortin kaato
//   (fourOfKindBurns) tulkitaan "pinon neljä päällimmäistä korttia ovat samanarvoiset" (maalla ei ole
//   väliä), joten kaato tulee heti kun neljäs samanarvoinen on pinon päällä, vaikka samanarvoisia
//   olisi kahdella pakalla yhteensä 8; useamman kortin lyönti voi ohittaa rajan (esim. 3 + 2 samaa
//   = viisi päällimmäistä samaa) ja silloinkin pino kaatuu. Pääasiallinen käyttö: ruotsalainen muunnelma
//   yli 4 pelaajalla (jako vie 6+handSize korttia/pelaaja; kaksi pakkaa riittää 8 pelaajalle, kun
//   handSize on 5: 8*11 = 88 <= 104). Valepaskassa epäilyn mahdottomuusraja on 8 (ei 4) kahdella pakalla.
// - Pois jätetty: Paha Risti (kusihousun/valepaskan erikoissääntö, avoin kysymys).

import type { Card } from '../core/cards.ts';
import { RANK_CHARS, groupByRank, rankOf, removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import type { Msg } from '../core/msg.ts';
import { finishedStatus, labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
import { requireLegal } from '../core/moves.ts';
import { ConfigError } from '../core/types.ts';
import type { Seed } from '../core/rng.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  PileView,
  PlayerIndex,
  PlayerView,
  RuleCode,
  Viewer,
} from '../core/types.ts';

export interface PaskahousuConfig {
  handSize: number;
  burnFiveBeforeDeal: boolean;
  aceIsHigh14: boolean;
  hardTwo: boolean;
  anyOnTwo: boolean;
  multiCardMaxRank: number;
  kaatoSingle: boolean;
  twoSingle: boolean;
  redTwoOrdinary: boolean;
  noFaceOnEmptyWhileDeck: boolean;
  minRankForFaceCards: number;
  tryDeckAlways: boolean;
  fourOfKindBurns: boolean;
  fourOfKindChoice: boolean;
  refillAfterFourChoice: boolean;
  faceDownTableCards: boolean;
  tableCardSwap: boolean;
  bluffMode: 'none' | 'valepaska';
  twoDecks: boolean;
}

export interface PaskahousuState extends BaseState<PaskahousuConfig> {
  hands: Card[][];
  /** Nostopakka, päällimmäinen = viimeinen. */
  deck: Card[];
  /** Pelipino, päällimmäinen = viimeinen. */
  pile: Card[];
  /** Kaadetut kortit. */
  removed: Card[];
  /** Kortit, jotka poistettiin ennen jakoa (osa removed-pakkaa). Puuttuu vanhoista tiloista. */
  removedBeforeDeal?: Card[];
  /** Toteutuneet kaadot muodostumisjärjestyksessä. Puuttuu vanhoista tiloista. */
  burnHistory?: { cards: Card[]; burnCard: Card | null }[];
  current: PlayerIndex;
  /** Tyhjäksi päässeet. */
  out: boolean[];
  /** Tyhjäksi pääsyn järjestys. */
  finishOrder: PlayerIndex[];
  /** Pinon päällä on tyhjään pöytään lyöty 10/ässä: seuraavan on nostettava pino. */
  dead: boolean;
  /** Pöytäkortit (kuvapuoli ylös) paikoittain, 3 paikkaa/pelaaja; null = pelattu. Tyhjä lista ilman muunnelmaa. */
  tableUp: (Card | null)[][];
  /** Piilokortit (kuvapuoli alas) paikoittain; null = pelattu/nostettu. Tyhjä lista ilman muunnelmaa. */
  hidden: (Card | null)[][];
  /** Vaihtovaihe käynnissä (ennen pelin alkua); current = vaihtovuorossa oleva. */
  swapping: boolean;
  /** Pelaaja on ilmoittanut valmiiksi vaihtovaiheessa. */
  swapReady: boolean[];
  /** bluffMode: pinon korttien ilmoitetut arvot (1–13), rinnakkain pile-listan kanssa. Tyhjä ilman muunnelmaa. */
  claims: number[];
  /** bluffMode: viimeisin kuvapuoli alas lyönti (epäiltävissä): lyöjä ja korttien määrä pinon päällä. */
  lastPlay: { player: PlayerIndex; count: number } | null;
  /** bluffMode: ilmoitettu kaataja odottaa epäilyä (current = epäilijä; siirrot challenge/accept). */
  burnPending: boolean;
  /** Neljä samaa pinon päällä: lyöjä valitsee burnFour/keepFour (current = lyöjä). Puuttuu vanhoista tiloista = false. */
  fourPending?: boolean;
  /** bluffMode: käden tyhjentänyt pelaaja, joka merkitään ulos vasta kun epäilyn mahdollisuus on ohi. */
  pendingOut: PlayerIndex | null;
  /** Aloittaja ja aloituskortti (julkinen); null ennen vaihtovaiheen päättymistä. */
  starter: { player: PlayerIndex; card: Card } | null;
  /** Starter-tapahtuma on jo lähetetty. */
  starterAnnounced: boolean;
  /** Jakaja (paikka); tasatilanteessa aloittaja on ensimmäinen jakajasta myötäpäivään. Puuttuu vanhoista tiloista = viimeinen paikka. */
  dealer?: PlayerIndex;
}

export type PaskahousuMove =
  | { type: 'play'; cards: Card[]; claim?: string }
  | { type: 'playTable'; card: Card }
  | { type: 'playTable'; tableCards: Card[] }
  | { type: 'playHidden'; slot: number }
  | { type: 'swap'; cards: [Card]; table: Card }
  | { type: 'ready' }
  | { type: 'tryDeck' }
  | { type: 'pickUp' }
  | { type: 'challenge' }
  | { type: 'accept' }
  | { type: 'burnFour' }
  | { type: 'keepFour' };

export interface PaskahousuView extends BaseView {
  current: PlayerIndex;
  /** Pinon päällä on kaatamaton 10/ässä, joka pitää nostaa. */
  dead: boolean;
  /** Pöytäkorttien vaihtovaihe käynnissä. */
  swapping: boolean;
  /** Neljä samaa pinon päällä: lyöjä valitsee kaadon (burnFour) tai jättämisen (keepFour). */
  fourChoice: boolean;
  /** bluffMode: valepaska käytössä. */
  bluff: boolean;
  /** bluffMode: pinon päällimmäinen ilmoitettu arvo (A,2..9,T,J,Q,K) tai null. */
  claimed: string | null;
  /** bluffMode: viimeksi lyötyjen (kuvapuoli alas) korttien määrä. */
  claimedCount: number;
  /** Aloittaja ja aloituskortti (paljastettu kaikille) tai null, jos aloittajaa ei ole vielä valittu. */
  starter: { player: PlayerIndex; card: Card } | null;
}

export const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    handSize: {
      type: 'integer',
      title: 'Kädessä kortteja',
      titleEn: 'Cards in hand',
      description: 'Käsi täydennetään tähän määrään niin kauan kuin pakkaa riittää.',
      descriptionEn: 'The hand is refilled to this number as long as the deck lasts.',
      default: 5,
      enum: [5, 6],
      enumTitles: ['5 korttia', '6 korttia'],
      enumTitlesEn: ['5 cards', '6 cards'],
    },
    burnFiveBeforeDeal: {
      type: 'boolean',
      title: 'Viisi korttia poistoon ennen jakoa',
      titleEn: 'Remove five cards before the deal',
      description: 'Sekoitetusta pakasta siirretään viisi korttia kuvapuoli alaspäin poistopakkaan ennen jakoa. Kortit paljastetaan vasta pelin päätyttyä.',
      descriptionEn: 'Five cards are moved face down from the shuffled deck to the discard pile before the deal. They are revealed only after the game ends.',
      default: true,
    },
    aceIsHigh14: {
      type: 'boolean',
      title: 'Ässä ylin (ei kaada)',
      titleEn: 'Ace high (does not burn)',
      description: 'Ässä on tavallinen ylin kortti; 10 kaataa minkä tahansa kortin.',
      descriptionEn: 'The ace is an ordinary top card; a 10 burns any card.',
      default: false,
    },
    hardTwo: {
      type: 'boolean',
      title: 'Kova kakkonen',
      titleEn: 'Hard two',
      description: 'Kakkonen käy minkä päälle tahansa; sen päälle vain toinen kakkonen. Muuten kakkonen on pienin kortti.',
      descriptionEn: 'A two can be played on anything; only another two goes on top of it. Otherwise the two is the lowest card.',
      default: true,
    },
    anyOnTwo: {
      type: 'boolean',
      title: 'Kakkosen päälle mikä tahansa',
      titleEn: 'Anything on a two',
      description: 'Kova kakkonen ei estä muita kortteja: sen päälle saa lyödä mitä tahansa.',
      descriptionEn: 'The hard two does not block other cards: anything can be played on it.',
      default: false,
    },
    multiCardMaxRank: {
      type: 'integer',
      title: 'Useat kortit enintään arvoon',
      titleEn: 'Multiple cards up to rank',
      description: 'Samanarvoisia kortteja saa lyödä kerralla, jos arvo on enintään tämä (J=11, Q=12, K=13, A=14, 15 = ei rajaa).',
      descriptionEn: 'Cards of equal rank can be played together if the rank is at most this (J=11, Q=12, K=13, A=14, 15 = no limit).',
      default: 13,
      minimum: 3,
      maximum: 15,
    },
    kaatoSingle: {
      type: 'boolean',
      title: 'Kaatokortit yksitellen',
      titleEn: 'Burning cards one at a time',
      description: '10 lyödään aina yksi kerrallaan; samoin ässä, kun se on kaatokortti (ei "Ässä ylin"). Ilman tätä ruotsalaisessa tavassa vain kaatava tai kuollut kaatokortti on yksittäin.',
      descriptionEn: 'A 10 is always played one at a time; so is the ace when it is a burning card (not "Ace high"). Without this, in the Swedish style only a burning or dead burning card is played singly.',
      default: true,
    },
    twoSingle: {
      type: 'boolean',
      title: 'Kovat kakkoset yksitellen',
      titleEn: 'Hard twos one at a time',
      description: 'Kova tai nollaava kakkonen lyödään aina yksi kerrallaan (käsi, pöytäkortit ja valepaskan ilmoitus). Ilman tätä kädestä saa lyödä useita; pöytäkortit lyödään silti yksitellen.',
      descriptionEn: 'A hard or zeroing two is always played one at a time (hand, table cards and bluff claims). Without this several may be played from the hand; table cards are still played singly.',
      default: true,
    },
    redTwoOrdinary: {
      type: 'boolean',
      title: 'Punaiset kakkoset tavallisia',
      titleEn: 'Red twos are ordinary',
      description: 'Vain mustat kakkoset (pata, risti) ovat kovia kakkosia. Punainen kakkonen (hertta, ruutu) on tavallinen pienin kortti: sen saa lyödä vain tyhjään pöytään tai toisen punaisen kakkosen päälle.',
      descriptionEn: 'Only black twos (spades, clubs) are hard twos. A red two (hearts, diamonds) is an ordinary lowest card: it can only be played on an empty table or on another red two.',
      default: true,
    },
    noFaceOnEmptyWhileDeck: {
      type: 'boolean',
      title: 'Ei kuvakorttia tyhjään pöytään',
      titleEn: 'No face card on an empty table',
      description: 'Kuvakorttia (J, Q, K) ei saa lyödä tyhjään pöytään, kun nostopakassa on vielä kortteja. Jos kädessä on vain kuvakortteja, rajoitus ei koske niitä.',
      descriptionEn: 'A face card (J, Q, K) cannot be played on an empty table while the draw pile still has cards. If the hand holds only face cards, the restriction does not apply to them.',
      default: true,
    },
    minRankForFaceCards: {
      type: 'integer',
      title: 'Kuvakortin vähimmäispohja',
      titleEn: 'Minimum base for face cards',
      description: 'Kuvakortin saa lyödä vain vähintään tämänarvoisen kortin päälle (3 = ei rajoitusta).',
      descriptionEn: 'A face card can only be played on a card of at least this rank (3 = no restriction).',
      default: 7,
      minimum: 3,
      maximum: 10,
    },
    tryDeckAlways: {
      type: 'boolean',
      title: 'Pakasta saa aina kokeilla',
      titleEn: 'Deck may always be tried',
      description: 'Aina kun saa lyödä kortin, saa lyödä myös pakasta (jos pakkaa on): myös tyhjällä pöydällä ja vaikka kädessä olisi lyötävää. Ilman tätä pakasta saa kokeilla vain, kun kädessä ei ole lyötävää ja pino ei ole tyhjä.',
      descriptionEn: 'Whenever you may play a card you may also play from the deck (if any is left): also on an empty table and even when you hold a playable card. Without this the deck may only be tried when you have no playable card and the pile is not empty.',
      default: true,
    },
    fourOfKindBurns: {
      type: 'boolean',
      title: 'Neljä samaa kaataa',
      titleEn: 'Four of a kind burns',
      description: 'Neljä samanarvoista korttia peräkkäin pinon päällä saa kaataa pinon.',
      descriptionEn: 'Four cards of the same rank in a row on top of the pile may burn the pile.',
      default: true,
    },
    fourOfKindChoice: {
      type: 'boolean',
      title: 'Neljän samaan kaato valinnaisena',
      titleEn: 'Four of a kind is optional',
      description: 'Lyöjä valitsee, kaadetaanko pino (jatkaa itse) vai jääkö se (vuoro seuraavalle). Ilman tätä pino kaatuu aina automaattisesti. Vaikuttaa vain, kun neljä samaa kaataa.',
      descriptionEn: 'The player chooses whether to burn the pile (and continue) or leave it (turn passes on). Without this the pile always burns automatically. Only matters when four of a kind burns.',
      default: true,
    },
    refillAfterFourChoice: {
      type: 'boolean',
      title: 'Täydennys neljän valinnan jälkeen',
      titleEn: 'Refill after four-of-a-kind choice',
      description: 'Neljän samaan valinnassa pakasta nostaminen tapahtuu vasta valinnan (kaato tai jättö) jälkeen. Ilman tätä nosto tehdään heti lyönnin jälkeen. Vaikuttaa vain, kun neljän samaan kaato on valinnaista.',
      descriptionEn: 'With the four-of-a-kind choice, the refill from the deck happens after the choice (burn or keep). Without this the refill happens right after the play. Only matters when the four-of-a-kind choice is on.',
      default: true,
    },
    faceDownTableCards: {
      type: 'boolean',
      title: 'Pöytä- ja piilokortit',
      titleEn: 'Table and hidden cards',
      description: 'Ruotsalainen tapa: jaossa kolme piilokorttia ja kolme avointa pöytäkorttia; ne pelataan käden ja pakan jälkeen (piilokortit sokkona yksitellen; avoimia pöytäkortteja saa lyödä useita samanarvoisia, kaatokortit ja kakkoset yksitellen). Enintään 4 pelaajaa, yli sen tarvitaan kaksi pakkaa.',
      descriptionEn: 'Swedish style: each player is dealt three hidden cards and three face-up table cards; they are played after the hand and the deck (hidden cards blind, one at a time; several face-up table cards of equal rank may be played together, burning cards and twos one at a time). Up to 4 players; more requires two decks.',
      default: false,
    },
    tableCardSwap: {
      type: 'boolean',
      title: 'Pöytäkorttien vaihto ennen alkua',
      titleEn: 'Swap table cards before start',
      description: 'Ruotsalaisen tavan vakiosääntö: jaon jälkeen kukin pelaaja saa vaihtaa käsikortteja avoimiin pöytäkortteihinsa ennen kuin peli alkaa. Vaikuttaa vain, kun pöytä- ja piilokortit ovat päällä.',
      descriptionEn: 'Standard rule of the Swedish style: after the deal each player may swap hand cards with their face-up table cards before the game starts. Only applies when table and hidden cards are on.',
      default: true,
    },
    bluffMode: {
      type: 'string',
      title: 'Valepaska',
      titleEn: 'Bluff mode',
      description: 'Kortit lyödään kuvapuoli alas ja arvo ilmoitetaan; kuka tahansa muu pelaaja saa epäillä ("Valetta!") kunnes seuraava on siirtänyt. Valehtelija tai väärin epäillyt nostaa pinon. Ei yhdisty pöytä- ja piilokortteihin.',
      descriptionEn: 'Cards are played face down and the rank is announced; any other player may call bluff ("Bluff!") until the next player has moved. The liar or a wrongly accused player picks up the pile. Cannot be combined with table and hidden cards.',
      default: 'none',
      enum: ['none', 'valepaska'],
      enumTitles: ['Ei', 'Valepaska'],
      enumTitlesEn: ['No', 'Bluff'],
    },
    twoDecks: {
      type: 'boolean',
      title: 'Kaksi pakkaa',
      titleEn: 'Two decks',
      description: 'Kaksi korttipakkaa (104 korttia); tarvitaan ruotsalaiseen tapaan yli 4 pelaajalla.',
      descriptionEn: 'Two decks (104 cards); needed for the Swedish style with more than 4 players.',
      default: false,
    },
  },
};

export const presets: ConfigPreset<PaskahousuConfig>[] = [
  { id: 'perinteinen', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
  { id: 'kuusi-korttia', name: 'Kuusi korttia, ässä ylin', nameEn: 'Six cards, ace high', config: { handSize: 6, aceIsHigh14: true } },
  { id: 'neloset', name: 'Neljä samaa kaataa', nameEn: 'Four of a kind burns', config: { fourOfKindBurns: true, multiCardMaxRank: 15 } },
  { id: 'ruotsalainen', name: 'Ruotsalainen', nameEn: 'Swedish', config: { faceDownTableCards: true } },
  { id: 'ruotsalainen-2-pakkaa', name: 'Ruotsalainen (2 pakkaa)', nameEn: 'Swedish (2 decks)', config: { faceDownTableCards: true, twoDecks: true } },
  { id: 'valepaska', name: 'Valepaska', nameEn: 'Bluff', config: { bluffMode: 'valepaska' } },
];

// ---------- Apufunktiot ----------

/** Käden/aloituksen järjestys: 3 … K, A, 2. */
function rankHandValue(r: number): number {
  return r === 1 ? 14 : r === 2 ? 15 : r;
}

function handValue(cfg: PaskahousuConfig, c: Card): number {
  // Punaiset kakkoset (redTwoOrdinary) ovat pienimpiä: vasemmassa laidassa ennen kolmosia; mustat kakkoset oikealla (15).
  return effRank(cfg, c) === 0 ? 2 : rankHandValue(rankOf(c));
}

/** Käden järjestys: [punaiset 2], 3 … K, A, [mustat 2]. */
function sortHand(cfg: PaskahousuConfig, cards: readonly Card[]): Card[] {
  return sortCards(cards, (c) => handValue(cfg, c));
}

/**
 * Pelisääntöjen mukainen arvo: punainen kakkonen (hertta/ruutu 2) on tavallinen pienin kortti, jonka
 * pseudoarvo on 0 (redTwoOrdinary ja hardTwo); muuten rankOf. Vain musta kakkonen on "kakkonen" (2).
 */
function effRank(cfg: PaskahousuConfig, c: Card): number {
  const r = rankOf(c);
  if (r === 2 && cfg.redTwoOrdinary && cfg.hardTwo) {
    const su = suitOf(c);
    if (su === 'H' || su === 'D') return 0;
  }
  return r;
}

function groupByEff(cfg: PaskahousuConfig, cards: readonly Card[]): Map<number, Card[]> {
  const m = new Map<number, Card[]>();
  for (const c of cards) {
    const r = effRank(cfg, c);
    const g = m.get(r);
    if (g) g.push(c);
    else m.set(r, [c]);
  }
  return m;
}

/** Pinon päällimmäinen (bluffModessa ilmoitettu) arvo 1–13 tai null, jos pino on tyhjä. */
function topRank(s: Pick<PaskahousuState, 'config' | 'pile' | 'claims'>): number | null {
  if (s.config.bluffMode === 'valepaska') return s.claims.length === 0 ? null : s.claims[s.claims.length - 1];
  return s.pile.length === 0 ? null : effRank(s.config, s.pile[s.pile.length - 1]);
}

/** Voiko tämän arvoisen kortin (tai ilmoituksen) lyödä pinon päälle, kun päällimmäinen arvo on `top`. */
function canPlayRank(cfg: PaskahousuConfig, top: number | null, dead: boolean, rank: number): boolean {
  if (dead) return false;
  if (top === null) return true;
  const topR = top;
  if (topR === 2 && cfg.hardTwo) return rank === 2 || cfg.anyOnTwo;
  // Kova kakkonen käy kaiken päälle paitsi 10:n ja ässän (kaatajakortit).
  if (rank === 2) return cfg.hardTwo ? topR !== 10 && topR !== 1 : topR === 2;
  if (rank === 10 && cfg.aceIsHigh14) return true;
  if (!cfg.aceIsHigh14) {
    // Ässä vain kuvakortin päälle, 10 vain 2–9:n (myös punainen 2, pseudoarvo 0) päälle.
    if (rank === 1 && !(topR >= 11 && topR <= 13)) return false;
    if (rank === 10 && !(topR === 0 || (topR >= 2 && topR <= 9))) return false;
  }
  const v = rank === 1 ? 14 : rank;
  const tv = topR === 1 ? 14 : topR;
  if (v < tv) return false;
  // Punainen kakkonen (topR 0) on pienin kortti, joten se estää kuvakortin kun pohja > 3 (3 = ei rajoitusta).
  if (rank >= 11 && rank <= 13 && cfg.minRankForFaceCards > 3 && tv < cfg.minRankForFaceCards) return false;
  return true;
}

/**
 * noFaceOnEmptyWhileDeck: kuvakortti (J/Q/K) tyhjään pöytään kielletty, kun nostopakkaa on jäljellä.
 * Kutsuja huolehtii varasäännöstä (pelkkiä kuvakortteja kädessä).
 */
function faceBlocked(s: Pick<PaskahousuState, 'config' | 'deck' | 'pile' | 'claims'>, rank: number): boolean {
  return s.config.noFaceOnEmptyWhileDeck && s.deck.length > 0 && topRank(s) === null && rank >= 11 && rank <= 13;
}

/** Kaataako `rank` tämän päälle (burn), onko se kuollut pino (tyhjään pöytään kaataja) vai ei kumpaakaan. */
function burnKind(cfg: PaskahousuConfig, topBefore: number | null, rank: number): 'dead' | 'burn' | null {
  const burnerAce = rank === 1 && !cfg.aceIsHigh14;
  if (topBefore === null) return rank === 10 || burnerAce ? 'dead' : null;
  const tv = topBefore === 1 ? 14 : topBefore;
  if (rank === 10 && (cfg.aceIsHigh14 || (cfg.hardTwo ? topBefore === 0 || (topBefore !== 2 && tv >= 3 && tv <= 9) : tv >= 2 && tv <= 9))) return 'burn';
  if (burnerAce && topBefore >= 11 && topBefore <= 13) return 'burn';
  return null;
}

/**
 * Saako tämän arvon (tai valepaskassa ilmoituksen) lyödä useita kerralla: arvoraja multiCardMaxRank
 * ja asetusten kaatokortti-/kakkosrajoitukset (kaatoSingle, twoSingle) kaikissa lähteissä.
 */
function multiAllowed(cfg: PaskahousuConfig, rank: number): boolean {
  const v = rank === 1 ? 14 : rank === 2 ? 15 : rank;
  if (v > cfg.multiCardMaxRank) return false;
  if (cfg.kaatoSingle && (rank === 10 || (rank === 1 && !cfg.aceIsHigh14))) return false;
  if (cfg.twoSingle && rank === 2 && (cfg.hardTwo || cfg.anyOnTwo)) return false;
  return true;
}

/** Kaikki k-kokoiset osajoukot (järjestys säilyy); identtiset osajoukot (kaksi pakkaa) vain kerran. */
function combinations(items: readonly Card[], k: number): Card[][] {
  const out: Card[][] = [];
  const seen = new Set<string>();
  const walk = (start: number, acc: Card[]): void => {
    if (acc.length === k) {
      const key = acc.join(',');
      if (!seen.has(key)) {
        seen.add(key);
        out.push([...acc]);
      }
      return;
    }
    for (let i = start; i < items.length; i++) {
      acc.push(items[i]);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

/**
 * Aloittaja: punaisen kakkosen haltija (paikkajärjestys), muuten punainen kolmonen, nelonen jne.
 * (arvojärjestys 2, 3 … K, A). Ilman punaisia kortteja samalla tavalla mustilla.
 */
export function findStarter(hands: readonly (readonly Card[])[], dealer: PlayerIndex = hands.length - 1): { player: PlayerIndex; card: Card } {
  const order = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1];
  for (const suits of [['H', 'D'], ['C', 'S']]) {
    for (const rank of order) {
      for (let i = 1; i <= hands.length; i++) {
        const p = (dealer + i) % hands.length;
        for (const suit of suits) {
          const card = hands[p].find((c) => rankOf(c) === rank && suitOf(c) === suit);
          if (card !== undefined) return { player: p, card };
        }
      }
    }
  }
  return { player: 0, card: hands[0][0] };
}

function nextActive(s: PaskahousuState, from: PlayerIndex): PlayerIndex {
  for (let i = 1; i <= s.numPlayers; i++) {
    const p = (from + i) % s.numPlayers;
    if (!s.out[p]) return p;
  }
  return from;
}

const TABLE_SLOTS = 3;

/** Poistaa taulukosta (paikat) vain yhden kappaleen korttia; `replacement` tilalle (null = pelattu). */
function replaceSlot(slots: (Card | null)[], card: Card, replacement: Card | null): (Card | null)[] {
  const i = slots.indexOf(card);
  return slots.map((c, j) => (j === i ? replacement : c));
}

function uniqueCards(cards: readonly Card[]): Card[] {
  return [...new Set(cards)];
}

function liveCards(slots: readonly (Card | null)[] | undefined): Card[] {
  return (slots ?? []).filter((c): c is Card => c !== null);
}

/** Kaikki pelaajan kortit (käsi, pöytä, piilo) – pakkaa lukuun ottamatta. */
function cardsLeft(s: PaskahousuState, player: PlayerIndex): number {
  return s.hands[player].length + liveCards(s.tableUp[player]).length + liveCards(s.hidden[player]).length;
}

/** Pöytäkortit lyödään vasta kun käsi ja pakka ovat tyhjät. */
function tablePhase(s: PaskahousuState, player: PlayerIndex): boolean {
  return s.hands[player].length === 0 && s.deck.length === 0;
}

function playableFromHand(s: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
  const moves: PaskahousuMove[] = [];
  const groups = groupByEff(s.config, s.hands[player]);
  const ranks = [...groups.keys()].sort((a, b) => rankHandValue(a) - rankHandValue(b));
  // Varasääntö: jos kädessä on vain kuvakortteja (ei muuta lyötävää tyhjään pöytään), ne saa silti lyödä.
  const onlyFaces = ranks.every((r) => r >= 11 && r <= 13);
  for (const rank of ranks) {
    if (!canPlayRank(s.config, topRank(s), s.dead, rank)) continue;
    if (!onlyFaces && faceBlocked(s, rank)) continue;
    const cards = sortCards(groups.get(rank)!);
    const maxK = multiAllowed(s.config, rank) && !burnerSingleOnly(s, rank) ? cards.length : 1;
    for (let k = 1; k <= maxK; k++) {
      for (const combo of combinations(cards, k)) moves.push({ type: 'play', cards: combo });
    }
  }
  return moves;
}

/**
 * Ruotsalainen tila (faceDownTableCards): kaatokortti (10/ässä, kun se kaataa tai on tyhjään pöytään
 * lyötynä kuollut kaatokortti) lyödään aina yksin. Peruspelissä rajoitusta ei ole.
 */
function burnerSingleOnly(s: Pick<PaskahousuState, 'config' | 'pile' | 'claims' | 'dead'>, rank: number): boolean {
  return s.config.faceDownTableCards && burnKind(s.config, topRank(s), rank) !== null;
}

/** Avoimet pöytäkortit: samanarvoisia saa lyödä useita (multiCardMaxRank), mutta ei kakkosia eikä kaatokortteja. */
function playableFromTable(s: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
  const moves: PaskahousuMove[] = [];
  const groups = groupByEff(s.config, liveCards(s.tableUp[player]));
  const ranks = [...groups.keys()].sort((a, b) => rankHandValue(a) - rankHandValue(b));
  for (const rank of ranks) {
    if (!canPlayRank(s.config, topRank(s), s.dead, rank)) continue;
    if (faceBlocked(s, rank) && ranks.some((r) => r < 11 || r > 13)) continue;
    const cards = sortCards(groups.get(rank)!);
    const twoSingle = rank === 2 && (s.config.hardTwo || s.config.anyOnTwo);
    const maxK = multiAllowed(s.config, rank) && !twoSingle && !burnerSingleOnly(s, rank) ? cards.length : 1;
    for (let k = 1; k <= maxK; k++) {
      for (const combo of combinations(cards, k)) {
        moves.push(k === 1 ? { type: 'playTable', card: combo[0] } : { type: 'playTable', tableCards: combo });
      }
    }
  }
  return moves;
}

// ---------- Moduuli ----------

function clone(s: PaskahousuState): PaskahousuState {
  return structuredClone(s);
}

function refill(s: PaskahousuState, player: PlayerIndex, events: GameEvent[]): void {
  const drawn: Card[] = [];
  while (s.hands[player].length + drawn.length < s.config.handSize && s.deck.length > 0) {
    drawn.push(s.deck.pop()!);
  }
  if (drawn.length === 0) return;
  s.hands[player] = sortHand(s.config, [...s.hands[player], ...drawn]);
  events.push({ type: 'draw', player, count: drawn.length });
  events.push({ type: 'drawn', player, cards: drawn, visibleTo: [player] });
}

function finishGame(s: PaskahousuState): void {
  const left = s.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  s.phase = 'finished';
  const loser = left[0];
  s.result = {
    winners: [...s.finishOrder],
    losers: left,
    ...(left.length === 1 ? summaryOf('eng.paskahousu.result.loser', { seat: loser + 1 }) : summaryOf('eng.common.gameEnded')),
    details: {
      finishOrder: [...s.finishOrder],
      removedBeforeDeal: [...(s.removedBeforeDeal ?? [])],
      burnHistory: (s.burnHistory ?? []).map((group) => ({ cards: [...group.cards], burnCard: group.burnCard })),
    },
  };
}

/** Siirtää nykyisen pinon poistoon ja tallentaa sen yhdeksi tarkasteltavaksi kaatoryhmäksi. */
function recordBurn(s: PaskahousuState): number {
  const cards = [...s.pile];
  s.removed.push(...cards);
  (s.burnHistory ??= []).push({ cards, burnCard: cards.at(-1) ?? null });
  s.pile = [];
  return cards.length;
}

/**
 * Lyö kortit pinoon (käsistä tai pakasta), käsittelee kaadot, täydennyksen, tyhjäksi pääsyn
 * ja vuoron siirron. `cards` on jo poistettu lähteestä.
 */
function resolvePlay(s: PaskahousuState, player: PlayerIndex, cards: Card[], events: GameEvent[]): void {
  const cfg = s.config;
  const rank = effRank(cfg, cards[0]);
  const topBefore = topRank(s);
  s.pile.push(...cards);
  events.push({ type: 'play', player, cards });

  let burn = false;
  const kind = burnKind(cfg, topBefore, rank);
  if (kind === 'dead') {
    s.dead = true;
    events.push({ type: 'deadPile', player });
  } else if (kind === 'burn') burn = true;
  let fourChoice = false;
  if (!burn && !s.dead && cfg.fourOfKindBurns && s.pile.length >= 4) {
    const last4 = s.pile.slice(-4);
    if (last4.every((c) => effRank(cfg, c) === effRank(cfg, cards[0]))) {
      if (cfg.fourOfKindChoice) fourChoice = true;
      else burn = true;
    }
  }
  if (burn) {
    events.push({ type: 'burn', player, count: recordBurn(s) });
  }

  // Neljän valinnassa täydennys tehdään vasta valinnan jälkeen (refillAfterFourChoice).
  if (!(fourChoice && cfg.refillAfterFourChoice)) refill(s, player, events);
  if (s.deck.length === 0 && cardsLeft(s, player) === 0) {
    s.out[player] = true;
    s.finishOrder.push(player);
    events.push({ type: 'out', player });
    if (fourChoice) {
      // Pääsi ulos neljännellä: ei valintaa, pino kaadetaan automaattisesti (kuten ennen valintaa).
      fourChoice = false;
      events.push({ type: 'burn', player, count: recordBurn(s) });
    }
  }
  if (s.out.filter((o) => !o).length <= 1) {
    finishGame(s);
    return;
  }
  if (fourChoice) {
    s.fourPending = true;
    s.current = player;
    return;
  }
  s.current = burn && !s.out[player] ? player : nextActive(s, player);
}

function pickUpPile(s: PaskahousuState, player: PlayerIndex, extra: Card[], events: GameEvent[]): void {
  const taken = s.pile.length + extra.length;
  s.hands[player] = sortHand(s.config, [...s.hands[player], ...s.pile, ...extra]);
  s.pile = [];
  s.claims = [];
  s.lastPlay = null;
  s.burnPending = false;
  s.dead = false;
  events.push({ type: 'pickUp', player, count: taken });
  s.current = nextActive(s, player);
}

// ---------- Valepaska (bluffMode) ----------

/** Vihje palvelimelle: ilmoitettu kaato hyväksytään automaattisesti, ellei kukaan epäile tässä ajassa (ms). */
export const BURN_AUTO_ACCEPT_MS = 4000;

const claimChar = (rank: number): string => RANK_CHARS[rank - 1];

function isBluff(s: Pick<PaskahousuState, 'config'>): boolean {
  return s.config.bluffMode === 'valepaska';
}

/**
 * Voiko pelaaja epäillä viimeisintä lyöntiä juuri nyt: epäilyikkuna on auki (viimeisin kuvapuoli alas -lyönti
 * on epäilemättä, eli seuraava pelaaja ei ole vielä siirtänyt), pelaaja on kortillinen eikä itse lyöjä.
 * Ikkuna on auki kaikille kortillisille, ei vain seuraavalle pelaajalle.
 */
function canChallenge(s: PaskahousuState, p: PlayerIndex): boolean {
  return (
    isBluff(s) &&
    s.phase === 'playing' &&
    s.lastPlay !== null &&
    s.lastPlay.player !== p &&
    !s.out[p] &&
    s.hands[p].length > 0
  );
}

/** Lailliset ilmoitettavat arvot (1–13) nykyisen pinon päälle, arvojärjestyksessä. */
function legalClaims(s: PaskahousuState): number[] {
  const top = topRank(s);
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].sort((a, b) => rankHandValue(a) - rankHandValue(b));
  return all.filter((r) => canPlayRank(s.config, top, s.dead, r) && !faceBlocked(s, r));
}

function bluffMoves(s: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
  // Vuoron ulkopuolinen pelaaja voi vain epäillä (kun ikkuna on auki).
  if (player !== s.current) return canChallenge(s, player) ? [{ type: 'challenge' }] : [];
  if (s.burnPending) return [{ type: 'challenge' }, { type: 'accept' }];
  const moves: PaskahousuMove[] = [];
  if (!s.dead) {
    const claims = legalClaims(s);
    const groups = groupByRank(s.hands[player]);
    const ranks = [...groups.keys()].sort((a, b) => rankHandValue(a) - rankHandValue(b));
    for (const rank of ranks) {
      const cards = sortCards(groups.get(rank)!);
      for (const claim of claims) {
        const maxK = multiAllowed(s.config, claim) ? cards.length : 1;
        for (let k = 1; k <= maxK; k++) {
          for (const combo of combinations(cards, k)) moves.push({ type: 'play', cards: combo, claim: claimChar(claim) });
        }
      }
    }
  }
  if (canChallenge(s, player)) moves.push({ type: 'challenge' });
  if (s.pile.length > 0) moves.push({ type: 'pickUp' });
  return moves;
}

/** Merkitsee odottavan ulospääsyn toteutuneeksi. */
function finalizePendingOut(s: PaskahousuState, events: GameEvent[]): void {
  if (s.pendingOut === null) return;
  const p = s.pendingOut;
  s.pendingOut = null;
  s.out[p] = true;
  s.finishOrder.push(p);
  events.push({ type: 'out', player: p });
}

/** Päättää pelin, jos kortillisia on enää yksi. Palauttaa true, jos peli päättyi. */
function endIfDone(s: PaskahousuState): boolean {
  if (s.out.filter((o) => !o).length > 1) return false;
  finishGame(s);
  return true;
}

/** Lyö kortit kuvapuoli alas ilmoitetulla arvolla. Kaato jää odottamaan epäilyä (burnPending). */
function resolveClaim(s: PaskahousuState, player: PlayerIndex, cards: Card[], claim: number, events: GameEvent[]): void {
  const cfg = s.config;
  const topBefore = topRank(s);
  s.pile.push(...cards);
  for (let i = 0; i < cards.length; i++) s.claims.push(claim);
  s.lastPlay = { player, count: cards.length };
  events.push({ type: 'play', player, count: cards.length, claim: claimChar(claim), faceDown: true });
  let burn = false;
  const kind = burnKind(cfg, topBefore, claim);
  if (kind === 'dead') {
    s.dead = true;
    events.push({ type: 'deadPile', player, claim: claimChar(claim) });
  } else if (kind === 'burn') burn = true;
  if (!burn && !s.dead && cfg.fourOfKindBurns && s.claims.length >= 4 && s.claims.slice(-4).every((c) => c === claim)) burn = true;
  s.burnPending = burn;
  refill(s, player, events);
  if (s.deck.length === 0 && s.hands[player].length === 0) s.pendingOut = player;
  s.current = nextActive(s, player);
}

function applyBluff(s: PaskahousuState, player: PlayerIndex, m: PaskahousuMove, events: GameEvent[]): void {
  if (m.type === 'challenge') {
    const lp = s.lastPlay!;
    const cards = s.pile.slice(-lp.count);
    const claim = s.claims[s.claims.length - 1];
    const lie = cards.some((c) => rankOf(c) !== claim);
    const outOfTurn = player !== s.current;
    const resumeAt = s.current; // vuoro palaa tähän, jos vuoron ulkopuolinen epäily epäonnistuu
    events.push({ type: 'challenge', player, target: lp.player, outOfTurn });
    events.push({ type: 'reveal', player: lp.player, cards: [...cards], claim: claimChar(claim), lie });
    const taken = s.pile.length;
    const taker = lie ? lp.player : player;
    s.hands[taker] = sortHand(s.config, [...s.hands[taker], ...s.pile]);
    s.pile = [];
    s.claims = [];
    s.lastPlay = null;
    s.burnPending = false;
    s.dead = false;
    events.push({ type: 'pickUp', player: taker, count: taken });
    if (lie) {
      if (s.pendingOut === lp.player) s.pendingOut = null;
      s.current = player;
    } else {
      finalizePendingOut(s, events);
      if (endIfDone(s)) return;
      // Vuoron ulkopuolinen väärä epäily ei kuluta seuraavan pelaajan vuoroa; vuorossa olevan oma
      // väärä epäily on hänen siirtonsa, ja vuoro siirtyy hänen jälkeensä.
      s.current = outOfTurn ? resumeAt : nextActive(s, player);
    }
    return;
  }
  if (m.type === 'accept') {
    const burner = s.lastPlay!.player;
    events.push({ type: 'accept', player });
    events.push({ type: 'burn', player: burner, count: recordBurn(s) });
    s.claims = [];
    s.lastPlay = null;
    s.burnPending = false;
    if (s.pendingOut === burner) finalizePendingOut(s, events);
    if (endIfDone(s)) return;
    s.current = s.out[burner] ? nextActive(s, burner) : burner;
    return;
  }
  // Muu siirto = ei epäillä: odottava ulospääsy toteutuu ensin.
  finalizePendingOut(s, events);
  if (endIfDone(s)) return;
  if (m.type === 'play') {
    s.hands[player] = removeCards(s.hands[player], m.cards);
    resolveClaim(s, player, [...m.cards], RANK_CHARS.indexOf(m.claim!) + 1, events);
  } else {
    pickUpPile(s, player, [], events);
  }
}


// ---------- Laittoman siirron selitys (sääntökoodit eng.rule.paskahousu.*) ----------

/** Arvo (1–15, 15 = kakkonen kädessä) kirjainmerkiksi parametreja varten. */
function valueChar(v: number): string {
  return v === 14 ? 'A' : v === 15 ? '2' : RANK_CHARS[v - 1];
}

function ownsAll(pool: readonly Card[], cards: readonly Card[]): boolean {
  const left = [...pool];
  for (const c of cards) {
    const i = left.indexOf(c);
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

/** Selitys kortti(e)n lyönnille pinoon (käsi, avoin pöytäkortti tai valepaskan ilmoitus `claim`). */
function explainCards(s: PaskahousuState, cards: readonly Card[], pool: readonly Card[], source: 'hand' | 'table', claim: number | null): RuleCode | null {
  if (cards.length === 0) return null;
  const cfg = s.config;
  const bluff = isBluff(s);
  const effs = bluff ? [claim ?? 0] : cards.map((c) => effRank(cfg, c));
  if (bluff && claim === null) return null;
  if (!bluff && new Set(effs).size > 1) {
    return new Set(cards.map(rankOf)).size === 1 ? { code: 'paskahousu.redTwoOrdinary', params: { topRank: s.pile.length ? RANK_CHARS[rankOf(s.pile[s.pile.length - 1]) - 1] : '2' } } : { code: 'paskahousu.sameRankOnly' };
  }
  if (bluff && new Set(cards.map(rankOf)).size > 1) return { code: 'paskahousu.sameRankOnly' };
  const rank = effs[0];
  if (s.dead) return { code: 'paskahousu.deadPile' };
  const top = topRank(s);
  if (!canPlayRank(cfg, top, s.dead, rank) && top !== null) {
    const topChar = RANK_CHARS[(top === 0 ? 2 : top) - 1];
    const tv = top === 1 ? 14 : top;
    if (rank === 0) return { code: 'paskahousu.redTwoOrdinary', params: { topRank: topChar } };
    if (top === 2 && cfg.hardTwo) return { code: 'paskahousu.onTwoOnlyTwo' };
    if (rank === 2 && cfg.hardTwo && (top === 10 || top === 1)) return { code: 'paskahousu.twoNotOnBurner', params: { topRank: topChar } };
    if (!cfg.aceIsHigh14) {
      if (rank === 1) return { code: 'paskahousu.aceOnlyOnFace', params: { topRank: topChar } };
      if (rank === 10) return { code: 'paskahousu.tenOnlyOnLow', params: { topRank: topChar } };
    }
    const v = rank === 1 ? 14 : rank;
    if (v < tv) return { code: 'paskahousu.lowerRank', params: { topRank: topChar, cardRank: valueChar(v) } };
    return { code: 'paskahousu.minRankForFaceCards', params: { minRank: RANK_CHARS[cfg.minRankForFaceCards - 1], topRank: topChar } };
  }
  // Varasääntö: jos lähteessä on vain kuvakortteja, kuvakorttikielto ei päde.
  if (faceBlocked(s, rank) && (bluff || pool.some((c) => { const r = effRank(cfg, c); return r < 11 || r > 13; }))) {
    return { code: 'paskahousu.noFaceOnEmptyWhileDeck' };
  }
  if (cards.length > 1) {
    const base = rank === 0 ? 2 : rank;
    const v = base === 1 ? 14 : base === 2 ? 15 : base;
    if ((source === 'table' || cfg.twoSingle) && rank === 2 && (cfg.hardTwo || cfg.anyOnTwo)) return { code: 'paskahousu.twoSingle' };
    if (cfg.kaatoSingle && (rank === 10 || (rank === 1 && !cfg.aceIsHigh14))) return { code: 'paskahousu.burnerSingle' };
    if (v > cfg.multiCardMaxRank) return { code: 'paskahousu.multiCardMaxRank', params: { maxRank: valueChar(cfg.multiCardMaxRank) } };
    if (burnerSingleOnly(s, rank)) return { code: 'paskahousu.burnerSingle' };
  }
  return null;
}

function explainIllegal(s: PaskahousuState, player: PlayerIndex, move: PaskahousuMove): RuleCode | null {
  if (player !== s.current) return { code: 'generic.notYourTurn' };
  if (s.swapping) {
    return move.type === 'swap' || move.type === 'ready' ? null : { code: 'paskahousu.swapPhase' };
  }
  if (move.type === 'swap' || move.type === 'ready') return { code: 'paskahousu.swapOver' };
  if (s.fourPending === true) return move.type === 'burnFour' || move.type === 'keepFour' ? null : { code: 'paskahousu.fourChoicePending' };
  if (move.type === 'burnFour' || move.type === 'keepFour') return { code: 'paskahousu.noFourChoice' };
  if (move.type === 'challenge' || move.type === 'accept') return { code: 'paskahousu.noChallenge' };
  if (move.type === 'pickUp') return s.pile.length === 0 ? { code: 'paskahousu.pickUpEmpty' } : null;
  const bluff = isBluff(s);
  if (move.type === 'play') {
    if (!Array.isArray(move.cards) || !ownsAll(s.hands[player], move.cards)) return null;
    if (bluff && s.burnPending) return { code: 'paskahousu.burnPending' };
    let claim: number | null = null;
    if (bluff) {
      claim = typeof move.claim === 'string' ? RANK_CHARS.indexOf(move.claim) + 1 : 0;
      if (claim <= 0) return null;
    }
    return explainCards(s, move.cards, s.hands[player], 'hand', claim);
  }
  if (move.type === 'playTable') {
    const cards = 'tableCards' in move ? move.tableCards : [move.card];
    if (!s.config.faceDownTableCards) return { code: 'paskahousu.noTableCards' };
    if (!tablePhase(s, player)) return { code: 'paskahousu.tableAfterHand' };
    if (s.dead) return { code: 'paskahousu.deadPile' };
    if (!Array.isArray(cards) || !ownsAll(liveCards(s.tableUp[player]), cards)) return null;
    return explainCards(s, cards, liveCards(s.tableUp[player]), 'table', null);
  }
  if (move.type === 'playHidden') {
    if (!s.config.faceDownTableCards) return { code: 'paskahousu.noTableCards' };
    if (!tablePhase(s, player)) return { code: 'paskahousu.hiddenNotYet' };
    if (s.dead) return { code: 'paskahousu.deadPile' };
    if (liveCards(s.tableUp[player]).length > 0) return { code: 'paskahousu.hiddenAfterTable' };
    return null;
  }
  if (move.type === 'tryDeck') {
    if (bluff) return null;
    if (s.deck.length === 0) return { code: 'paskahousu.tryDeckNoDeck' };
    if (s.dead) return { code: 'paskahousu.deadPile' };
    if (s.config.tryDeckAlways) return null;
    if (s.pile.length === 0) return { code: 'paskahousu.tryDeckEmptyPile' };
    return { code: 'paskahousu.tryDeckHasPlay' };
  }
  return null;
}

function moveMsg(move: PaskahousuMove): Msg {
  if (move.type === 'pickUp') return msg('eng.paskahousu.move.pickUp');
  if (move.type === 'tryDeck') return msg('eng.paskahousu.move.tryDeck');
  if (move.type === 'swap') return msg('eng.paskahousu.move.swap', { handCard: move.cards[0], tableCard: move.table });
  if (move.type === 'ready') return msg('eng.paskahousu.move.ready');
  if (move.type === 'playTable') {
    return 'tableCards' in move
      ? msg('eng.paskahousu.move.playTableMany', { tableCards: move.tableCards.join(',') })
      : msg('eng.paskahousu.move.playTable', { tableCard: move.card });
  }
  if (move.type === 'playHidden') return msg('eng.paskahousu.move.playHidden', { slot: move.slot + 1 });
  if (move.type === 'challenge') return msg('eng.paskahousu.move.challenge');
  if (move.type === 'accept') return msg('eng.paskahousu.move.accept');
  if (move.type === 'burnFour') return msg('eng.paskahousu.move.burnFour');
  if (move.type === 'keepFour') return msg('eng.paskahousu.move.keepFour');
  if (move.claim !== undefined) return msg('eng.paskahousu.move.playClaim', { playCards: move.cards.join(','), claimRank: move.claim });
  return msg('eng.paskahousu.move.play', { playCards: move.cards.join(',') });
}

export const paskahousu: GameModule<PaskahousuConfig, PaskahousuState, PaskahousuMove, PaskahousuView> = {
  id: 'paskahousu',
  name: 'Paskahousu',
  nameEn: 'Paskahousu',
  minPlayers: 2,
  maxPlayers: 8,
  configSchema,
  presets,
  legacyConfigDefaults: {
    burnFiveBeforeDeal: false,
    kaatoSingle: false,
    twoSingle: false,
    redTwoOrdinary: false,
    minRankForFaceCards: 3,
    tryDeckAlways: false,
    noFaceOnEmptyWhileDeck: false,
    fourOfKindBurns: false,
    fourOfKindChoice: false,
    refillAfterFourChoice: false,
  },

  fullDeck(config: PaskahousuConfig): Card[] {
    return config.twoDecks ? [...standardDeck(), ...standardDeck()] : standardDeck();
  },

  init(config: PaskahousuConfig, numPlayers: number, seed: Seed, dealer?: PlayerIndex): PaskahousuState {
    checkPlayerCount(paskahousu, numPlayers);
    const cfg = resolveConfig<PaskahousuConfig>(configSchema, config);
    const shuffled = shuffle(paskahousu.fullDeck(cfg, numPlayers), seedRng(seed));
    const deck = shuffled.items;
    const removedBeforeDeal = cfg.burnFiveBeforeDeal ? deck.splice(0, 5) : [];
    if (cfg.faceDownTableCards && numPlayers * (2 * TABLE_SLOTS + cfg.handSize) > deck.length) {
      throw new ConfigError(
        `Paskahousu (pöytä- ja piilokortit): jako vaatii ${2 * TABLE_SLOTS + cfg.handSize} korttia/pelaaja, pakka riittää enintään ${Math.floor(deck.length / (2 * TABLE_SLOTS + cfg.handSize))} pelaajalle${cfg.twoDecks ? '' : ' (kokeile kahta pakkaa: twoDecks)'}`,
      );
    }
    if (cfg.bluffMode === 'valepaska' && cfg.faceDownTableCards) {
      throw new ConfigError('Paskahousu: valepaska (bluffMode) ei yhdisty pöytä- ja piilokortteihin');
    }
    const hands: Card[][] = [];
    const tableUp: (Card | null)[][] = [];
    const hidden: (Card | null)[][] = [];
    for (let p = 0; p < numPlayers; p++) {
      hidden.push(cfg.faceDownTableCards ? deck.splice(0, TABLE_SLOTS) : []);
      tableUp.push(cfg.faceDownTableCards ? deck.splice(0, TABLE_SLOTS) : []);
      hands.push(sortHand(cfg, deck.splice(0, cfg.handSize)));
    }
    const swapping = cfg.faceDownTableCards && cfg.tableCardSwap;
    const dealerSeat = dealer ?? numPlayers - 1;
    const starter = swapping ? null : findStarter(hands, dealerSeat);
    return {
      game: 'paskahousu',
      config: cfg,
      numPlayers,
      rng: shuffled.state,
      phase: 'playing',
      result: null,
      hands,
      deck,
      pile: [],
      removed: [...removedBeforeDeal],
      removedBeforeDeal: [...removedBeforeDeal],
      burnHistory: [],
      current: starter?.player ?? 0,
      out: hands.map(() => false),
      finishOrder: [],
      dead: false,
      tableUp,
      hidden,
      swapping,
      swapReady: hands.map(() => false),
      claims: [],
      lastPlay: null,
      burnPending: false,
      fourPending: false,
      pendingOut: null,
      starter,
      starterAnnounced: false,
      dealer: dealerSeat,
    };
  },

  activePlayers(state: PaskahousuState): PlayerIndex[] {
    if (state.phase === 'finished') return [];
    if (!isBluff(state) || state.swapping || state.lastPlay === null) return [state.current];
    // Valepaska: vuorossa olevan lisäksi kaikki muut kortilliset (paitsi lyöjä) voivat epäillä.
    const out = [state.current];
    for (let i = 1; i < state.numPlayers; i++) {
      const p = (state.current + i) % state.numPlayers;
      if (canChallenge(state, p)) out.push(p);
    }
    return out;
  },

  autoMove(state: PaskahousuState) {
    if (!isBluff(state) || state.phase !== 'playing' || !state.burnPending) return null;
    return { move: { type: 'accept' } as PaskahousuMove, seat: state.current, delayMs: BURN_AUTO_ACCEPT_MS };
  },

  turnPlayers(state: PaskahousuState): PlayerIndex[] {
    return state.phase === 'finished' ? [] : [state.current];
  },

  explainIllegal,

  legalMoves(state: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
    if (state.phase === 'finished') return [];
    if (player !== state.current) return isBluff(state) ? bluffMoves(state, player) : [];
    if (state.swapping) {
      const swaps: PaskahousuMove[] = [];
      for (const h of uniqueCards(sortHand(state.config, state.hands[player]))) {
        for (const t of uniqueCards(sortHand(state.config, liveCards(state.tableUp[player])))) swaps.push({ type: 'swap', cards: [h], table: t });
      }
      swaps.push({ type: 'ready' });
      return swaps;
    }
    if (isBluff(state)) return bluffMoves(state, player);
    if (state.fourPending === true) return [{ type: 'burnFour' }, { type: 'keepFour' }];
    const moves = playableFromHand(state, player);
    if (state.config.faceDownTableCards && tablePhase(state, player) && !state.dead) {
      if (liveCards(state.tableUp[player]).length > 0) {
        moves.push(...playableFromTable(state, player));
      } else {
        state.hidden[player].forEach((c, slot) => {
          if (c !== null) moves.push({ type: 'playHidden', slot });
        });
      }
    }
    if (state.deck.length > 0 && !state.dead) {
      if (state.config.tryDeckAlways || (moves.length === 0 && state.pile.length > 0)) moves.push({ type: 'tryDeck' });
    }
    if (state.pile.length > 0) moves.push({ type: 'pickUp' });
    return moves;
  },

  apply(state: PaskahousuState, player: PlayerIndex, move: PaskahousuMove): ApplyResult<PaskahousuState> {
    const m = requireLegal(paskahousu, state, player, move);
    const s = clone(state);
    const events: GameEvent[] = [];
    if (!s.starterAnnounced && s.starter !== null && !s.swapping) {
      s.starterAnnounced = true;
      events.push({ type: 'starter', player: s.starter.player, card: s.starter.card });
    }
    if (isBluff(s)) {
      applyBluff(s, player, m, events);
      return { state: s, events };
    }
    if (m.type === 'swap') {
      const h = m.cards[0];
      const t = m.table;
      s.hands[player] = sortHand(s.config, [...removeCards(s.hands[player], [h]), t]);
      s.tableUp[player] = replaceSlot(s.tableUp[player], t, h);
      events.push({ type: 'swap', player, cards: [h, t] });
    } else if (m.type === 'ready') {
      s.swapReady[player] = true;
      events.push({ type: 'ready', player });
      const next = s.swapReady.findIndex((r) => !r);
      if (next < 0) {
        s.swapping = false;
        s.starter = findStarter(s.hands, s.dealer ?? s.numPlayers - 1);
        s.current = s.starter.player;
        s.starterAnnounced = true;
        events.push({ type: 'starter', player: s.starter.player, card: s.starter.card });
      } else {
        // Seuraava vielä valmistumaton pelaaja kiertojärjestyksessä.
        for (let i = 1; i <= s.numPlayers; i++) {
          const p = (player + i) % s.numPlayers;
          if (!s.swapReady[p]) {
            s.current = p;
            break;
          }
        }
      }
    } else if (m.type === 'burnFour') {
      s.fourPending = false;
      events.push({ type: 'burn', player, count: recordBurn(s) });
      if (s.config.refillAfterFourChoice) refill(s, player, events);
      s.current = player;
    } else if (m.type === 'keepFour') {
      s.fourPending = false;
      if (s.config.refillAfterFourChoice) refill(s, player, events);
      s.current = nextActive(s, player);
    } else if (m.type === 'play') {
      s.hands[player] = removeCards(s.hands[player], m.cards);
      resolvePlay(s, player, [...m.cards], events);
    } else if (m.type === 'playTable') {
      const played = 'tableCards' in m ? [...m.tableCards] : [m.card];
      for (const c of played) s.tableUp[player] = replaceSlot(s.tableUp[player], c, null);
      resolvePlay(s, player, played, events);
    } else if (m.type === 'playHidden') {
      const c = s.hidden[player][m.slot]!;
      s.hidden[player][m.slot] = null;
      events.push({ type: 'reveal', player, card: c, hidden: true });
      if (canPlayRank(s.config, topRank(s), s.dead, effRank(s.config, c))) resolvePlay(s, player, [c], events);
      else pickUpPile(s, player, [c], events);
    } else if (m.type === 'tryDeck') {
      const c = s.deck.pop()!;
      events.push({ type: 'reveal', player, card: c, fromDeck: true });
      // Tyhjään pöytään käännetty kuvakortti ei käy, jos kuvakorttikielto on voimassa (pakkaa on vielä).
      if (canPlayRank(s.config, topRank(s), s.dead, effRank(s.config, c)) && !faceBlocked(s, effRank(s.config, c))) {
        resolvePlay(s, player, [c], events);
      } else {
        pickUpPile(s, player, [c], events);
      }
    } else {
      pickUpPile(s, player, [], events);
    }
    return { state: s, events };
  },

  view(state: PaskahousuState, viewer: Viewer): PaskahousuView {
    const players: PlayerView[] = state.hands.map((h, i) => {
      const pv: PlayerView = {
        handCount: h.length,
        info: { ulkona: state.out[i] },
        infoMsg: { ulkona: msg('eng.paskahousu.info.out') },
      };
      if (state.config.faceDownTableCards) {
        pv.info = { ...pv.info, pöytäkortteja: liveCards(state.tableUp[i]).length, piilokortteja: liveCards(state.hidden[i]).length };
        pv.infoMsg = {
          ...pv.infoMsg,
          pöytäkortteja: msg('eng.paskahousu.info.tableCards'),
          piilokortteja: msg('eng.paskahousu.info.hiddenCards'),
        };
      }
      if (viewer === i) pv.hand = [...h];
      return pv;
    });
    const bluff = isBluff(state);
    // Poistetut ovat aina kuvapuoli alas (ei katsottavissa): vain määrä. Valepaskassa myös pino on kuvapuoli alas.
    const piles: PileView[] = [
      { id: 'deck', ...labelOf('eng.common.pile.deck'), cards: [], count: state.deck.length },
      { id: 'pile', ...labelOf('eng.paskahousu.pile.pile'), cards: bluff ? [] : [...state.pile], count: state.pile.length },
      { id: 'removed', ...labelOf('eng.paskahousu.pile.removed'), cards: [], count: state.removed.length },
    ];
    const top = topRank(state);
    const claimRank = top === null ? '' : claimChar(top);
    if (state.config.faceDownTableCards) {
      // Pöytäkortit näkyvät kaikille; piilokorteista vain lukumäärä (cards on tyhjä → asiakas piirtää selät).
      state.tableUp.forEach((_, i) => {
        const up = liveCards(state.tableUp[i]);
        piles.push({ id: `table-${i}`, ...labelOf('eng.paskahousu.pile.table', { seat: i + 1 }), cards: up, count: up.length });
        piles.push({ id: `hidden-${i}`, ...labelOf('eng.paskahousu.pile.hidden', { seat: i + 1 }), cards: [], count: liveCards(state.hidden[i]).length });
      });
    }
    const turn = state.current + 1;
    let status: { status: string; statusMsg?: Msg };
    if (state.phase === 'finished') status = finishedStatus(state.result);
    else if (state.swapping) status = statusOf('eng.paskahousu.status.swapping', { turn });
    else if (state.fourPending === true) status = statusOf('eng.paskahousu.status.fourChoice', { turn });
    else if (bluff && state.burnPending) status = statusOf('eng.paskahousu.status.claimedBurner', { turn, claimRank });
    else if (bluff && state.dead) status = statusOf('eng.paskahousu.status.claimedDeadBurner', { turn, claimRank });
    else if (bluff && state.pile.length > 0) {
      status = statusOf('eng.paskahousu.status.claimed', { turn, claimRank, count: state.lastPlay?.count ?? 0 });
    } else if (state.dead) status = statusOf('eng.paskahousu.status.dead', { turn });
    else if (state.pile.length === 0) status = statusOf('eng.paskahousu.status.empty', { turn });
    else status = statusOf('eng.paskahousu.status.onTop', { turn, topCard: state.pile[state.pile.length - 1] });
    return {
      game: state.game,
      viewer,
      numPlayers: state.numPlayers,
      phase: state.phase,
      result: state.result,
      activePlayers: paskahousu.activePlayers(state),
      players,
      piles,
      ...status,
      current: state.current,
      dead: state.dead,
      swapping: state.swapping,
      fourChoice: state.fourPending === true,
      bluff,
      claimed: top === null || !bluff ? null : claimChar(top),
      claimedCount: bluff ? (state.lastPlay?.count ?? 0) : 0,
      starter: state.starter === null ? null : { ...state.starter },
    };
  },

  allCards(state: PaskahousuState): Card[] {
    return [
      ...state.hands.flat(),
      ...state.deck,
      ...state.pile,
      ...state.removed,
      ...state.tableUp.flatMap(liveCards),
      ...state.hidden.flatMap(liveCards),
    ];
  },

  moveLabel: (move: PaskahousuMove) => renderMsg(moveMsg(move)),
  moveMsg,
};
