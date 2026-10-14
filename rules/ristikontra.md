# Ristikontra (ristilappi)
**Tila:** löytyi, mutta muunnelmia paljon (pisteiden tasatilanne, puhdistussääntö). Lähteet: https://fi.wikipedia.org/wiki/Ristikontra , https://korttipeliopas.fi/ristikontra , https://www.pagat.com/national/finland.html
- **Pelaajat:** 4, pareittain (vastakkain). **Pakka:** 52.
- **Jako:** 6 korttia kullekin; käsi täydennetään 6:een pakasta niin kauan kuin pakkaa riittää.
- **Vuoro:** Etumies ajaa tikkiin. Pelaajat lyövät vuorotellen; tikin voittaa se, joka **viimeksi** pelasi saman numeron kuin aloituskortti (maa ei merkitse). Voittaja ajaa uuden tikin. Kortin voi pelata myös suoraan pakasta (ei täydennystä). Samaa numeroa ei saa ajaa uuteen tikkiin yli 3 kertaa peräkkäin; 4. kuningasta ei saa pelata ennen pakan loppumista. *(Vahvistettu käyttäjältä 13.10.2026.)*
- **Pisteet:** A 11, 10 10, K 4, Q 3, J 2 (yht. 120).
- **Akka ja puhdistus:** Akka on **mikä tahansa kuningatar** (Q, kaikki neljä maata; *käyttäjän päätös 14.10.2026*, ei vain pataneiti). Puolue, joka voittaa akan sisältävän tikin, on likainen; akkoja voi olla yhdessä tikissä useita ja molemmat puolueet voivat olla likaisia. Likainen puolue puhdistuu (kaikki sen akat) vain voittamalla punaisen kurkon (hertta- tai ruutukuninkaan) kahdella viimeisellä tikillä.
- **Tulos ja tappiotyypit (vahvistettu käyttäjältä 13.10.2026):** Enemmän pisteitä saanut voittaa. **Kusi:** puolue sai akan, mutta ei saanut punaista kurkoa kahdella viimeisellä tikillä; kuteja tulee 1 jokaista puhdistumatonta akkaa kohden (1–4). **Lappi:** puolue jäi alle 11 pisteen; lappi vastaa 52 kusta. **Kusilappi** (pahin): puolue jäi alle 11 pisteen ja joutui samalla kuseen; arvo on 52 kusta kuten lapissa, mutta tuloksessa näytetään erityismaininta "kusilappi".
## Muunnelmat
`tieBreak` cards|draw · `maxSameRankLeads` 3 · `forbidFourthKingBeforeDeckEmpty` bool · `lappiThreshold` 11 · `lappiValueInKusi` 52 · `cleanseTricks` 2.
