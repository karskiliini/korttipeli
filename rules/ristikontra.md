# Ristikontra (ristilappi)
**Tila:** löytyi, mutta muunnelmia paljon (pisteiden tasatilanne, puhdistussääntö). Lähteet: https://fi.wikipedia.org/wiki/Ristikontra , https://korttipeliopas.fi/ristikontra , https://www.pagat.com/national/finland.html
- **Pelaajat:** 4, pareittain (vastakkain). **Pakka:** 52.
- **Jako:** 6 korttia kullekin; käsi täydennetään 6:een pakasta niin kauan kuin pakkaa riittää.
- **Vuoro:** Etumies ajaa tikkiin. Pelaajat lyövät vuorotellen; tikin voittaa se, joka **viimeksi** pelasi saman numeron kuin aloituskortti (maa ei merkitse). Voittaja ajaa uuden tikin. Kortin voi pelata myös suoraan pakasta (ei täydennystä). Samaa numeroa ei saa ajaa uuteen tikkiin yli 3 kertaa peräkkäin; 4. kuningasta ei saa pelata ennen pakan loppumista. *(Vahvistettu käyttäjältä 13.10.2026.)*
- **Pisteet:** A 11, 10 10, K 4, Q 3, J 2 (yht. 120).
- **Akka ja puhdistus:** Akka on **mikä tahansa kuningatar** (Q, kaikki neljä maata; *käyttäjän päätös 14.10.2026*, ei vain pataneiti). Puolue, joka voittaa akan sisältävän tikin, on likainen; akkoja voi olla yhdessä tikissä useita ja molemmat puolueet voivat olla likaisia. Likainen puolue puhdistuu (kaikki sen akat) vain voittamalla punaisen kurkon (hertta- tai ruutukuninkaan) kahdella viimeisellä tikillä.
- **Punainen kurko piiloon *(käyttäjän vaatimus 14.10.2026)*:** Ensimmäinen pelattu punainen kurko (♥K/♦K) jää tikin ottajan ottopakkaan piiloon (ottopakkaa ei näytetä). Toista punaista kurkoa **ei saa pelata** ennen kahta viimeistä tikkiä (`cleanseTricks`); pakasta sokkona tuleva sallitaan. Kahdella viimeisellä tikillä se on normaalisti laillinen. Jos pelaaja yrittää kiellettyä punaista kurkoa, siirto hylätään: animaatio näyttää hylkäyksen, kääntää ottopakassa olevan punaisen kurkon hetkeksi kaikille näkyviin, kääntää sen takaisin piiloon ja yritetty kurko palaa pelaajan käteen (vuoro pysyy; yritys kerran per vuoro). Botit eivät yritä.
- **Tulos ja tappiotyypit (vahvistettu käyttäjältä 13.10.2026):** Enemmän pisteitä saanut voittaa. **Kusi:** puolue sai akan, mutta ei saanut punaista kurkoa kahdella viimeisellä tikillä (1 kusi, vaikka akkoja olisi useita). **Lappi:** puolue jäi alle 11 pisteen; lappi vastaa 52 kusta. **Kusilappi** (pahin): puolue jäi alle 11 pisteen ja joutui samalla kuseen; arvo on 52 kusta kuten lapissa, mutta tuloksessa näytetään erityismaininta "kusilappi".
## Muunnelmat
`tieBreak` cards|draw · `maxSameRankLeads` 3 · `forbidFourthKingBeforeDeckEmpty` bool · `lappiThreshold` 11 · `lappiValueInKusi` 52 · `cleanseTricks` 2.

## Käden täydennys (käyttäjä 22.10.)
- Pelaaja nostaa pakasta kortin **heti oman lyöntinsä jälkeen**, ennen kuin seuraava pelaaja lyö. Ei vasta tikin lopussa.
  (Virhe 22.10.: muut pelaajat nostivat vasta, kun koko tikki oli pelattu.)

## Lyöntipakan tutkiminen (pöytäasetus `pileInspect`, SPEC §10)
- **Oletus: PÄÄLLÄ.** Tikin kortit (heitetyt kortit pelipakassa päällekkäin) levitetään lyöntijärjestyksessä; ne ovat julkisia. Kerätyt tikit/ottopakat ja piiloon jäänyt punainen kurko pysyvät nurin.
- Pelikohtainen oletus: `PILE_INSPECT_DEFAULTS` (shared/protocol); pöydän luoja voi ohittaa sen `table.create`-viestin kentällä `pileInspect`.


## Botin loppupeli: punainen kurko (käyttäjä 26.10.)
- BUGI: botti lyö punaisen kurkon vastustajan voittamaan tikkiin kahdella viimeisellä kierroksella, vaikka sillä olisi muu kortti, ja antaa vastapuolelle voiton. Botin pitää yrittää loppuun asti saada punainen kurko oman tiimin ottopakkaan, eikä se saa antaa sitä vastustajalle, kun muu laillinen kortti on käytettävissä.


## Botti ja pistekortit (käyttäjä 26.10.)
- Botit eivät saa lyödä A- ja 10-kortteja vastapuolen voittamiin tikkeihin, kun molemmilla tiimeillä ei ole vielä akkaa otettuna. Ne yrittävät saada pistekortit omalle tiimille.
