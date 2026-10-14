# Paskahousu
**Tila:** löytyi (vakiintunut, paljon muunnelmia). Lähteet: https://fi.wikipedia.org/wiki/Paskahousu , https://korttipeliopas.fi/paskahousu , https://www.pagat.com/national/finland.html
- **Pelaajat:** 3+ (suositus 3–6). **Pakka:** 52, ei jokereita. Arvojärjestys 3<…<K<A, 2 erikoinen.
- **Jako:** 5 tai 6 korttia kullekin, loput nostopakaksi.
- **Vuoro:** Pienimmän kortin (3) haltija aloittaa. Pinoon lyödään vähintään yhtä suuri kortti. Käsi täydennetään 5/6:een niin kauan kuin pakkaa on. Jos ei sopivaa korttia: saa kokeilla pakan päällimmäistä ("umpipakasta"); jos ei käy, nostaa pinon. Pinon saa nostaa myös vapaaehtoisesti.
- **Erikoiskortit:** 10 kaataa pinon (päällä 3–9); A kaataa kuvakortit; kaatajan jälkeen pino poistetaan ja kaataja jatkaa. 10/A tyhjään pöytään → seuraava nostaa sen ja menettää vuoron. 2 on suurin, käy minkä tahansa päälle paitsi 10/A; päälle vain toinen 2 ("kova kakkonen").
- **Useat kortit:** samoja numeroita saa lyödä useita kerralla (usein vain alle 8).
- **Loppu:** Pakan loputtua pelataan kädet tyhjiksi; viimeinen kortillinen häviää = paskahousu.
## Muunnelmat (sääntöasetukset)
`handSize` 5|6 · `aceIsHigh14` (ässä ei kaada, 10 kaataa kaiken) · `hardTwo` bool · `anyOnTwo` bool · `multiCardMaxRank` (esim. 7) · `minRankForFaceCards` (esim. 7) · `fourOfKindBurns` bool · `faceDownTableCards` (ruotsalainen/espanjalainen: pöytäkortit + piilokortit) · `tableCardSwap` bool (oletus true; pöytäkorttien vaihto käsikorttien kanssa ennen alkua) · `twoDecks` bool (kaksi pakkaa; ruotsalainen yli 4 pelaajalla) · `bluffMode` none|valepaska (toteutettu: kortit kuvapuoli alas + ilmoitus + epäily "Valetta!", ks. engine/src/games/paskahousu.ts; Paha Risti jätetty pois, avoin).
