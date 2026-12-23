// Sääntökoodien (RuleCode, eng.rule.<code>) ja sääntöoppaan (eng.guide.<peli>) suomenkieliset tekstit.
// Liitetään ENG_FI:hin (msg-fi.ts). Sääntökoodin parametrit: *Rank = arvomerkki, *Suit = maamerkki (ks. core/msg.ts).
// Opas: yksi avain per peli, rivit erotettu rivinvaihdolla (\n); jokainen rivi on yksi sääntö/tulkinta.

export const ENG_RULES_FI = {
  // ---- Yleiset ----
  'eng.rule.generic.illegal': 'Tämä siirto ei ole sallittu nykytilanteessa.',
  'eng.rule.generic.notYourTurn': 'Ei ole sinun vuorosi.',
  'eng.rule.generic.finished': 'Peli on jo päättynyt.',
  'eng.rule.generic.invalid': 'Virheellinen siirto.',

  // ---- Paskahousu ----
  'eng.rule.paskahousu.lowerRank': 'Pinon päällimmäinen on {topRank}: pienempää korttia ({cardRank}) ei saa lyödä, vaan kortin on oltava vähintään yhtä suuri.',
  'eng.rule.paskahousu.onTwoOnlyTwo': 'Kovan kakkosen päälle saa lyödä vain toisen kakkosen.',
  'eng.rule.paskahousu.twoNotOnBurner': 'Kakkosta ei saa lyödä kaatajakortin ({topRank}) päälle.',
  'eng.rule.paskahousu.redTwoOrdinary': 'Punainen kakkonen on tavallinen pienin kortti: se käy vain tyhjään pöytään tai toisen punaisen kakkosen päälle (nyt päällä on {topRank}).',
  'eng.rule.paskahousu.minRankForFaceCards': 'Kuvakortin (J, Q, K) saa lyödä vain, kun pinon päällimmäinen on vähintään {minRank} (nyt {topRank}).',
  'eng.rule.paskahousu.noFaceOnEmptyWhileDeck': 'Kuvakorttia ei saa lyödä tyhjään pöytään, niin kauan kuin nostopakassa on kortteja.',
  'eng.rule.paskahousu.aceOnlyOnFace': 'Ässän saa lyödä vain kuvakortin (J, Q, K) päälle; päällimmäinen on {topRank}.',
  'eng.rule.paskahousu.tenOnlyOnLow': 'Kympin saa lyödä vain kortin 2–9 päälle; päällimmäinen on {topRank}.',
  'eng.rule.paskahousu.fourChoicePending': 'Neljä samaa on pinon päällä: valitse Kaada tai Älä kaada.',
  'eng.rule.paskahousu.noFourChoice': 'Nyt ei ole neljän samaa valintaa.',
  'eng.rule.paskahousu.multiCardMaxRank': 'Useita kortteja kerralla saa lyödä vain arvoon {maxRank} asti.',
  'eng.rule.paskahousu.twoSingle': 'Kakkoset lyödään yksi kerrallaan.',
  'eng.rule.paskahousu.burnerSingle': 'Kaatokortit (10 ja ässä) lyödään yksi kerrallaan.',
  'eng.rule.paskahousu.sameRankOnly': 'Kerralla saa lyödä vain samanarvoisia kortteja.',
  'eng.rule.paskahousu.deadPile': 'Tyhjään pöytään lyöty kaatokortti jäi pinoon: seuraavan pelaajan on nostettava pino.',
  'eng.rule.paskahousu.burnPending': 'Kaato on ilmoitettu: voit vain epäillä tai hyväksyä.',
  'eng.rule.paskahousu.swapPhase': 'Vaihtovaihe: voit vaihtaa käsikortin pöytäkorttiin tai ilmoittaa olevasi valmis.',
  'eng.rule.paskahousu.swapOver': 'Vaihtovaihe on jo ohi.',
  'eng.rule.paskahousu.noTableCards': 'Tässä pelissä ei ole pöytä- eikä piilokortteja.',
  'eng.rule.paskahousu.tableAfterHand': 'Pöytäkortit lyödään vasta, kun nostopakka ja käsi ovat tyhjät.',
  'eng.rule.paskahousu.hiddenNotYet': 'Piilokortit pelataan vasta, kun nostopakka ja käsi ovat tyhjät.',
  'eng.rule.paskahousu.hiddenAfterTable': 'Piilokortit pelataan vasta, kun kaikki avoimet pöytäkortit on pelattu.',
  'eng.rule.paskahousu.tryDeckNoDeck': 'Nostopakka on tyhjä, joten pakasta ei voi kokeilla.',
  'eng.rule.paskahousu.tryDeckEmptyPile': 'Pinon ollessa tyhjä pakasta ei kokeilla: lyö kortti kädestä.',
  'eng.rule.paskahousu.tryDeckHasPlay': 'Pakasta voi kokeilla vain, kun kädessä ei ole yhtään lyötävää korttia.',
  'eng.rule.paskahousu.pickUpEmpty': 'Pino on tyhjä, eikä sitä voi nostaa.',
  'eng.rule.paskahousu.noChallenge': 'Epäillä ja hyväksyä voi vain valepaskassa kuvapuoli alas lyödyn kortin jälkeen.',

  // ---- Kasino ja laistokasino ----
  'eng.rule.casino.oneCardAtATime': 'Kädestä pelataan yksi kortti kerrallaan.',
  'eng.rule.casino.captureSum': 'Otettavien pöytäkorttien arvojen summan pitää olla täsmälleen käsikortin arvo ({value}); useita ryhmiä saa ottaa, jos kunkin ryhmän summa on {value}.',
  'eng.rule.casino.mustCapture': 'Ottopakko: jos pelatulla kortilla voi ottaa, sitä ei saa laittaa pöytään vaan sillä on otettava.',
  'eng.rule.casino.ownBuildFirst': 'Sinulla on oma rakennus: sinun on otettava se tai rakennettava siihen, korttia ei voi laittaa pöytään.',
  'eng.rule.casino.noBuilding': 'Tässä pelissä ei rakenneta pöytään.',

  // ---- Ristiseiska ----
  'eng.rule.ristiseiska.mustGive': 'Sinun on annettava yksi korttisi pyytäjälle.',
  'eng.rule.ristiseiska.oneCardOnly': 'Vuorolla pelataan yksi kortti.',
  'eng.rule.ristiseiska.firstSevenOfClubs': 'Ensimmäinen kortti on aina ristiseiska.',
  'eng.rule.ristiseiska.sevenAlreadyOpen': 'Tämän maan ({rowSuit}) seiska on jo pelattu.',
  'eng.rule.ristiseiska.openWithSeven': 'Maan ({rowSuit}) rivi aukeaa vasta seiskalla.',
  'eng.rule.ristiseiska.sixBeforeEight': 'Kasin ({rowSuit}) saa pelata vasta, kun saman maan kutonen on pelattu.',
  'eng.rule.ristiseiska.aceNotReady': 'Ässä pelataan vasta, kun rivi on edennyt kakkoseen (A = 1, alapää) tai kuninkaaseen (A = 14, yläpää).',
  'eng.rule.ristiseiska.aceNotChosen': 'Ässää ei voi pelata ennen kuin ässän arvo on valittu: ensimmäinen 2:n tai kuninkaan pelaaja valitsee sen.',
  'eng.rule.ristiseiska.fiveNeedsSixAndEight': 'Maan ({rowSuit}) viitosen saa pelata vasta, kun saman maan kutonen ja kasi on pelattu.',
  'eng.rule.ristiseiska.nextBoth': 'Maan ({rowSuit}) riviä jatketaan vain viereisellä kortilla: alas {lowRank} tai ylös {highRank}.',
  'eng.rule.ristiseiska.nextLow': 'Maan ({rowSuit}) riviä jatketaan alaspäin kortilla {lowRank}.',
  'eng.rule.ristiseiska.nextHigh': 'Maan ({rowSuit}) riviä jatketaan ylöspäin kortilla {highRank}.',
  'eng.rule.ristiseiska.rowFull': 'Maan ({rowSuit}) rivi on jo valmis.',
  'eng.rule.ristiseiska.mustPlay': 'Sinulla on pelattava kortti, joten et voi ohittaa.',

  // ---- Seiskanvaihto ----
  'eng.rule.seiskanvaihto.suitOrRank': 'Lyödä saa vain maata {currentSuit} tai samaa numeroa kuin päällimmäinen ({topRank}); seiska käy aina (ei seiskan päälle).',
  'eng.rule.seiskanvaihto.sameRankOnly': 'Kerralla saa lyödä vain samannumeroisia kortteja.',
  'eng.rule.seiskanvaihto.sevenAlone': 'Seiska lyödään yksin, ja samalla nimetään uusi maa.',
  'eng.rule.seiskanvaihto.noSevenOnSeven': 'Seiskan päälle ei saa lyödä seiskaa.',
  'eng.rule.seiskanvaihto.noEndWithSeven': 'Seiskalla ei saa lopettaa: se ei saa olla viimeinen kortti.',
  'eng.rule.seiskanvaihto.endWithSingle': 'Viimeinen kortti on lyötävä yksin, ei usean kortin siirrolla.',
  'eng.rule.seiskanvaihto.drawOnlyIfNoPlay': 'Nostaa saa vain, jos kädessä ei ole lyötävää korttia.',
  'eng.rule.seiskanvaihto.maxDraws': 'Olet jo nostanut enimmäismäärän kortteja ({max}) tällä vuorolla.',
  'eng.rule.seiskanvaihto.nothingToDraw': 'Nostettavaa ei ole.',
  'eng.rule.seiskanvaihto.passNeedsDraws': 'Ohi voi mennä vasta nostettuasi enimmäismäärän kortteja tai kun nostettavaa ei ole.',
  'eng.rule.seiskanvaihto.noPassWithSeven': 'Kädessä on lyötävä seiska, jota ei saa pantata.',
  'eng.rule.seiskanvaihto.drawFirst': 'Ei lyötävää: nosta ensin kortti.',

  // ---- Ristikontra ----
  'eng.rule.ristikontra.redKing': 'Toista punaista kurkoa saa pelata vasta viimeisissä tikeissä (tikkejä jäljellä enintään {count}). Ensimmäinen punainen kurko on jo pelattu.',
  'eng.rule.ristikontra.fourthKing': 'Neljättä kuningasta ei saa pelata kädestä ennen kuin pakka on tyhjä.',
  'eng.rule.ristikontra.sameRankLead': 'Samaa numeroa ({cardRank}) ei saa ajaa uuteen tikkiin yli {max} kertaa peräkkäin.',
  'eng.rule.ristikontra.deckEmpty': 'Pakka on tyhjä.',
  'eng.rule.ristikontra.oneCardOnly': 'Vuorolla pelataan yksi kortti.',

  // ---- Marjapussi ----
  'eng.rule.marjapussi.mustAnswer': 'Pari kysyi sinulta: vastaa kysymykseen ensin.',
  'eng.rule.marjapussi.noQuestion': 'Kysymystä ei ole vastattavana.',
  'eng.rule.marjapussi.leaderOnly': 'Ilmoittaa tai kysyä voi vain tikin voittaja ennen aloituskorttia.',
  'eng.rule.marjapussi.oneActionPerTrick': 'Yksi ilmoitus tai kysely per tikinvoitto.',
  'eng.rule.marjapussi.askFourOnly': 'Parilta voi kysyä vain nelinpelissä.',
  'eng.rule.marjapussi.alreadyDeclared': 'Maa ({cardSuit}) on jo ilmoitettu.',
  'eng.rule.marjapussi.noMarriage': 'Sinulla ei ole kuningas–rouva-paria maassa {cardSuit}.',
  'eng.rule.marjapussi.oneCardOnly': 'Tikkiin pelataan yksi kortti.',
  'eng.rule.marjapussi.mustLeadSuit': 'Sinun on aloitettava maalla {cardSuit} (ilmoituksen velvoite).',
  'eng.rule.marjapussi.aceLead': 'Jos sinulla on ässä, sinun on aloitettava ässällä (ässäpakko).',
  'eng.rule.marjapussi.spadeLead': 'Ilman ässää ja ennen valttia on aloitettava pataa, jos sitä on (patapakko).',
  'eng.rule.marjapussi.followSuit': 'Maan tunnustus: sinun on pelattava aloitusmaata ({cardSuit}).',
  'eng.rule.marjapussi.mustOvertake': 'Ylimenopakko: sinun on lyötävä korkeampi {cardSuit}, jos voit.',
  'eng.rule.marjapussi.mustTrump': 'Maata ei ole: sinun on lyötävä valttia ({cardSuit}).',
  'eng.rule.marjapussi.mustOvertrump': 'Tikki on jo valtitettu: ylivaltita, jos voit.',

  // ---- Ramina ----
  'eng.rule.ramina.noRestAt9': 'Huilata ei saa yhdeksän pisteen kohdalla.',
  'eng.rule.ramina.maxRests': 'Et voi huilata: olet jo huilannut sallitun määrän ({count}) jakoa peräkkäin.',
  'eng.rule.ramina.decideFirst': 'Päätä ensin, pelaatko vai huilaatko.',
  'eng.rule.ramina.exchangeFirst': 'Nyt on vaihtovaihe: vaihda kortteja tai jätä vaihtamatta.',
  'eng.rule.ramina.dealerMustDiscard': 'Jakajan on otettava valttikortti ja hylättävä vähintään yksi kortti.',
  'eng.rule.ramina.maxExchange': 'Vaihtokortteja saa olla enintään: {count}.',
  'eng.rule.ramina.tricksPhase': 'Nyt pelataan tikkejä: lyö kortti.',
  'eng.rule.ramina.oneCardOnly': 'Tikkiin pelataan yksi kortti.',
  'eng.rule.ramina.followSuit': 'Maan tunnustus: sinun on pelattava aloitusmaata ({cardSuit}).',
  'eng.rule.ramina.mustTrump': 'Maata ei ole: sinun on lyötävä valttia ({cardSuit}).',
  'eng.rule.ramina.mustOvertake': 'Ylimenopakko: lyö kortti, joka voittaa tikin, jos voit.',

  // ---- Tractor ----
  'eng.rule.tractor.declareFirst': 'Nyt ilmoitetaan valtti: ilmoita tai passaa.',
  'eng.rule.tractor.buryFirst': 'Hautaa ensin 8 korttia pohjaan.',
  'eng.rule.tractor.playPhase': 'Nyt pelataan tikkejä: lyö kortteja.',
  'eng.rule.tractor.handOver': 'Jako on päättynyt: aloita seuraava jako.',
  'eng.rule.tractor.declareCards': 'Valtti ilmoitetaan yhdellä tasoarvon kortilla ({levelRank}), kahdella samanlaisella tasoarvon kortilla tai kahdella samanvärisellä jokerilla.',
  'eng.rule.tractor.needPair': 'Yksittäisen ilmoituksen ylittää vain pari.',
  'eng.rule.tractor.needJokers': 'Parin ylittää vain jokeripari.',
  'eng.rule.tractor.jokersFinal': 'Jokeriparia ei voi ylittää.',
  'eng.rule.tractor.buryCount': 'Pohjaan haudataan täsmälleen {n} korttia.',
  'eng.rule.tractor.leadOneSuit': 'Aloituksen kaikkien korttien on oltava samaa maata. Jokerit, tasoarvon kortit ja valttimaa ovat yhdessä yksi maa.',
  'eng.rule.tractor.cardCount': 'Lyö yhtä monta korttia kuin aloittaja ({n}).',
  'eng.rule.tractor.followSuit': 'Maan tunnustus: lyö aloitusmaata ({cardSuit}) niin pitkälle kuin sitä riittää.',
  'eng.rule.tractor.followTrump': 'Tikki alkoi valtilla: lyö valttia niin pitkälle kuin sitä riittää. Myös jokerit ja tasoarvon kortit ovat valttia.',
  'eng.rule.tractor.followPairs': 'Pareihin on vastattava saman maan pareilla. Lyö vähintään näin monta paria: {n}.',
  'eng.rule.tractor.followTractor': 'Traktoriin on vastattava traktorilla. Peräkkäisiä pareja vähintään: {n}.',
  'eng.rule.tractor.mustBeat': 'Yhdistelmä epäonnistui, ja sinun on voitettava lyöty osa samalla maalla.',

  // ---- Sääntöopas (yksi avain per peli; rivit erotettu rivinvaihdolla) ----
  'eng.guide.paskahousu':
    'Tavoite: päästä korteista eroon; viimeinen kortillinen on paskahousu.\n' +
    'Pinoon lyödään vähintään yhtä suuri kortti kuin päällimmäinen (3 < … < K < A). Samanarvoisia kortteja saa lyödä useita kerralla asetuksen mukaan.\n' +
    'Kakkonen on kova: se käy minkä tahansa päälle paitsi 10:n ja ässän, ja sen päälle voi lyödä vain kakkosen. Vain mustat kakkoset ovat kovia, jos punainen kakkonen on asetettu tavalliseksi.\n' +
    '10:n saa lyödä vain kortin 2–9 päälle ja ässän vain kuvakortin (J, Q, K) päälle; silloin ne kaatavat: pino poistetaan ja kaataja jatkaa. Muiden korttien päälle niitä ei saa lyödä. Tyhjään pöytään lyöty kaatokortti jää pinoon, ja seuraavan on nostettava se.\n' +
    'Neljä samanarvoista korttia pinon päällä (kenen tahansa lyömänä): lyöjä valitsee, kaadetaanko pino (hän jatkaa) vai jätetäänkö se (vuoro siirtyy).\n' +
    'Ei lyötävää: kokeile pakan päällimmäistä (jos pakkaa on) tai nosta pino. Pinon voi nostaa myös vapaaehtoisesti.\n' +
    'Käsi täydennetään pakasta niin kauan kuin pakkaa riittää. Aloittaja on punaisen kakkosen haltija.',
  'eng.guide.kasino':
    'Tavoite: kerätä pisteitä ottamalla pöytäkortteja käsikorteilla.\n' +
    'Vuorolla pelataan yksi käsikortti: joko otetaan pöydästä kortteja, joiden arvojen summa on käsikortin arvo, tai laitetaan kortti pöytään.\n' +
    'Käsiarvot: ässä 14, pata-2 15, ruutu-10 16; pöydässä ässä 1, pata-2 2, ruutu-10 10. Ottaminen ei ole pakollista.\n' +
    'Mökki: pöytä tyhjenee ottamalla, +1 piste.\n' +
    'Pisteet: eniten kortteja 1, eniten patoja 2, ruutukymppi 2, pata-2 1, ässät 1 kpl, mökit 1 kpl.\n' +
    'Otetut kortit ovat kuvapuoli alas -pakassa, jota ei saa katsoa kesken pelin.',
  'eng.guide.laistokasino':
    'Kuten kasino, mutta pisteitä vältetään: eniten pisteitä saanut häviää.\n' +
    'Vuorolla pelataan yksi käsikortti: otetaan pöydästä kortteja, joiden arvojen summa on käsikortin arvo, tai laitetaan kortti pöytään.\n' +
    'Ottaminen on pakollista: jos pelatulla kortilla voi ottaa, sillä on otettava. Muun kortin, jolla ei voi ottaa, saa laittaa pöytään.\n' +
    'Mökki on haitta (+1 piste). Peli päättyy asetuksen mukaan yhden kierroksen jälkeen tai kun joku saavuttaa häviörajan.',
  'eng.guide.ristiseiska':
    'Tavoite: päästä ensimmäisenä korteista eroon.\n' +
    'Kaikki kortit jaetaan. Ristiseiskan haltija aloittaa, ja ensimmäinen kortti on ristiseiska.\n' +
    'Seiska avaa maansa: sen alapuolelle pelataan 6, 5 … 2 ja yläpuolelle 8, 9 … K. Muut seiskat voi pelata milloin vain.\n' +
    'Seiskan jälkeen ensin saman maan kutonen, sitten kasi; viitonen käy vasta, kun saman maan kutonen ja kasi on pelattu.\n' +
    'Ässän arvo on asetuksen mukaan 1 (oletus), 14 tai ensimmäisen 2:n/kuninkaan pelaajan valinta. A = 1: ässä päättää alapään, ja kun se on lyöty, A–6 käännetään nurin; kuningas päättää yläpään ja 8–K käännetään nurin. A = 14: ässä päättää yläpään (8–A nurin) ja kakkonen alapään (2–6 nurin).\n' +
    'Jos voit pelata, sinun on pelattava. Jos et voi: antopelissä (oletus) edellinen pelaaja valitsee ja antaa sinulle kortin, ottopelissä otat edellisen kädestä summittaisen kortin (muita vaihtoehtoja: ohitus, pantti).',
  'eng.guide.seiskanvaihto':
    'Tavoite: päästä ensimmäisenä korteista eroon.\n' +
    'Lyödään samaa maata tai samaa numeroa kuin päällimmäinen kortti; samanumeroisia kortteja saa lyödä useita kerralla.\n' +
    'Seiska käy minkä tahansa päälle (ei seiskan): pelaaja nimeää uuden maan, ja seiskalla ei saa lopettaa.\n' +
    'Ässä pakottaa nostamaan asetuksen mukaan. Rouva kääntää kiertosuunnan, jos asetus on päällä.\n' +
    'Ei lyötävää: nosta (enintään sallittu määrä), sitten ohi. Kun käteen jää yksi kortti, sano "Lappu" – unohtuessa nostat rangaistuskortit.',
  'eng.guide.ristikontra':
    'Neljä pelaajaa pareittain (paikat 1+3 ja 2+4). Pisteet: A 11, 10 10, K 4, Q 3, J 2.\n' +
    'Etumies ajaa tikkiin; tikin voittaa se, joka viimeksi pelasi aloituskortin numeron (maa ei merkitse). Yksi kortti per pelaaja; kortin voi pelata myös suoraan pakasta.\n' +
    'Samaa numeroa ei saa ajaa uuteen tikkiin yli asetetun määrän peräkkäin; neljättä kuningasta ei saa pelata ennen pakan loppua.\n' +
    'Akka on mikä tahansa kuningatar: akan tikissä voittanut joukkue on likainen ja puhdistuu voittamalla punaisen kurkon viimeisillä tikeillä.\n' +
    'Ensimmäinen punainen kurko jää ottopakkaan piiloon; toista ei saa pelata ennen viimeisiä tikkejä.\n' +
    'Häviäjälle voi tulla kusi (likainen), lappi (alle 11 pistettä) tai kusilappi (molemmat).',
  'eng.guide.marjapussi':
    'Tavoite: saada tasan 12 pistettä (yli 12 -> 7 p).\n' +
    'Tikkipeli, jossa pelataan 3 pelaajalla yksin tai 4 pelaajalla pareittain.\n' +
    'Tikin voittaja voi ilmoittaa kuningas+rouva-parin: ensimmäinen on valtti (2 p), seuraavat pikkuvaltteja (1 p). Nelinpelissä voi myös kysyä paria.\n' +
    'Maan tunnustus on pakko; jos voit ylittää tikin voittavan kortin samalla maalla, se on pakko. Maatta on lyötävä valttia, jos on.\n' +
    'Ennen valttia aloittajan on aloitettava ässällä, ja ilman ässää pataa (jos on).\n' +
    'Jaon pisteet: valtti 2, pikkuvaltit 1/kpl, eniten mattia (ässät ja kympit) 1, viimeinen tikki 1.',
  'eng.guide.ramina':
    'Tavoite: saada ensimmäisenä 10 pistettä (yksi piste per tikki).\n' +
    'Jokaisessa jaossa kukin päättää, pelaako vai huilaako. Pelaava maksaa pelimerkin pottiin; huilaava heittää korttinsa pois.\n' +
    'Pelaavat vaihtavat vuorollaan kortteja (enintään sallittu määrä), minkä jälkeen pelataan tikit.\n' +
    'Tikissä on tunnustettava maa; jos ei voi, on lyötävä valttia. Ylimenopakko asetuksen mukaan. Tikin voittaa korkein valtti tai korkein aloitusmaan kortti.\n' +
    'Ilman tikkiä jäänyt pelannut palaa: pisteet nollaan ja merkki pottiin. Voittaja saa potin.',
  'eng.guide.tractor':
    'Neljä pelaajaa, joukkueet paikat 1+3 ja 2+4. Kaksi pakkaa ja neljä jokeria, 108 korttia. Tavoite: nostaa oman joukkueen taso lopputason yli.\n' +
    'Pistekortit: kuningas 10, kymppi 10, viitonen 5, yhteensä 200. Vain puolustajien pisteet lasketaan.\n' +
    'Kummankin joukkueen taso alkaa aloitustasosta (oletus 2) ja nousee järjestyksessä 2, 3 … 10, J, Q, K, A. Jaon tasoarvo on pelinviejien taso.\n' +
    'Jako: 25 korttia kullekin ja 8 korttia nurin pohjaan.\n' +
    'Valtin ilmoitus: vuorollaan ilmoitetaan tai passataan. Yksi tasoarvon kortti tekee maastaan valtin. Sen ylittää kahden samanlaisen tasoarvon kortin pari, ja parin ylittää vain kahden samanvärisen jokerin pari, jolloin valttimaata ei ole. Ilmoitus jää voimaan, kun kolme muuta passaa.\n' +
    'Jos kukaan ei ilmoita: ensimmäisessä jaossa jaetaan uudelleen. Myöhemmin pohjasta käännetään kortteja, ja ensimmäinen tasoarvon kortti määrää valtin. Jos sellaista ei ole, valtti on suurimman käännetyn kortin maa.\n' +
    'Aloittaja: ensimmäisessä jaossa valtin ilmoittaja, jonka joukkue on pelinviejä. Myöhemmin pelinviejien säilyttäessä vuoronsa edellisen aloittajan pari, muuten edellisestä aloittajasta seuraava pelaaja.\n' +
    'Pohja: aloittaja ottaa pohjan 8 korttia, hautaa mitkä tahansa 8 korttia ja aloittaa ensimmäisen tikin. Haudatut kortit näytetään muille vasta jaon jälkeen.\n' +
    'Valtit ovat yksi maa, suurimmasta alkaen: punainen jokeri, musta jokeri, valttimaan tasoarvo, muiden maiden tasoarvot (keskenään yhtä suuria), valttimaan muut kortit A–2. Tasoarvon kortti ei kuulu painettuun maahansa. Ilman valttimaata valtteja ovat vain jokerit ja tasoarvon kortit.\n' +
    'Aloitus: yksi kortti, pari (kaksi täysin samanlaista korttia) tai traktori (vähintään kaksi peräkkäistä paria samaa maata). Tasoarvo ohitetaan peräkkäisyydessä: tasolla 4 parit 3-3 ja 5-5 ovat traktori. Myös valttiässä, muun maan tasoarvo, valttimaan tasoarvo, musta jokeri ja punainen jokeri ovat tässä järjestyksessä peräkkäisiä.\n' +
    'Yhdistelmä: saman maan yksittäisiä kortteja ja pareja kerralla, kun kukaan muu ei voi voittaa yhtäkään osaa samalla maalla. Jos jokin osa on voitettavissa, siitä lyödään vain pienin osa (yksittäiset ennen pareja), muut kortit palaavat käteen ja vastapuoli saa 10 pistettä jokaisesta palautetusta kortista. Vuorossa ensimmäisen, joka voi voittaa osan, on voitettava se.\n' +
    'Seuraaminen: lyö yhtä monta korttia kuin aloittaja ja aloitettua maata niin pitkälle kuin riittää. Loput saavat olla mitä tahansa.\n' +
    'Pariin, traktoriin ja yhdistelmän pareihin vastataan saman maan pareilla niin pitkälle kuin niitä on ja tarvitaan. Parien ei tarvitse olla peräkkäisiä, ellei asetus "Traktoriin vastattava traktorilla" ole päällä.\n' +
    'Tikin voittaa suurin samanmuotoinen lyönti: suurin kortti, suurin pari tai suurin yhtä pitkä traktori aloitusmaassa, tai valteilla, jos lyöjältä puuttuu aloitusmaa. Irralliset parit eivät voita traktoria. Yhtä suurista voittaa ensin lyöty. Voittaja aloittaa seuraavan tikin.\n' +
    'Yhdistelmän voi voittaa vain pelkillä valteilla, joissa on vähintään yhtä monta paria kuin aloituksessa. Näistä voittaa suurin pari, tai suurin kortti, jos aloituksessa ei ollut pareja.\n' +
    'Viimeinen tikki: jos puolustajat voittavat sen, he saavat haudattujen korttien pisteet kerrottuna. Kerroin on 2 kertaa aloituksen korttimäärä: yksi kortti 2, pari 4, neljän kortin traktori 8.\n' +
    'Jaon tulos puolustajien pisteistä: 0 = pelinviejät +3 tasoa, 5–35 = +2, 40–75 = +1. 80–115 = puolustajista tulee pelinviejiä, 120–155 = lisäksi +1 taso, 160–195 = +2, 200–235 = +3 ja siitä +1 jokaista 40 pistettä kohti.\n' +
    'Ottelun voittaa joukkue, jonka taso nousee lopputason yli. Yhden jaon pelissä puolustajat voittavat 80 pisteellä.\n' +
    'Asetus "Pakolliset tasot": tason nousu pysähtyy kymppiin, kuninkaaseen ja ässään.',
} as const;
