# Kasino (suomalainen)
**Tila:** löytyi. Lähteet: https://fi.wikipedia.org/wiki/Kasino_(korttipeli) , https://korttipeliopas.fi/kasino , https://www.pagat.com/national/finland.html
- **Pelaajat:** 2–4 (4 myös pareittain), oletus 2. **Pakka:** 52.
- **Otetut kortit:** pelaajan omaan kääntöpakkaan kuvapuoli alas; pakkaa ei saa katsoa pelin aikana (näkyy vain korttimäärä ja mökit), pisteet lasketaan ja kortit paljastetaan lopussa.
- **Arvot:** kädessä A=14, 2♠=15, 10♦=16, kuvat 11/12/13; pöydässä A=1, 2♠=2, 10♦=10.
- **Jako:** 4 kullekin + 4 pöytään (kaksittain). Kun kädet tyhjät, 4 lisää vain pelaajille.
- **Vuoro:** Pelaa yhden käsikortin: joko **ota** pöydästä kortit/yhdistelmät, joiden arvo = pelatun kortin arvo (useita yhdistelmiä kerralla), tai **pöytää** kortti. Ottaminen ei ole pakollista.
- **Mökki:** Pöydän tyhjennys = +1 p; jos kaikilla muilla on mökki, heiltä lähtee yksi. Viimeisessä jaossa ei mökkejä.
- **Kierroksen loppu:** Viimeinen ottaja saa pöytään jääneet. Pisteet: 10♦ 2, 2♠ 1, ässät 1/kpl, eniten kortteja 1, eniten patoja 2, mökit 1/kpl. Tasapelissä korttivoitto/patavoitto jää "pakkaan" seuraavaan jakoon.
- **Peli päättyy:** 16 pistettä (pakka loppuun tai heti).
## Muunnelmat
`targetScore` 16|21 · `stopImmediately` bool · `exactTarget` + `overshootPenalty` · `faceCardsNumeric` bool · `refillImmediately` (pakkakasino) · `lastCaptureScores` · `splitTies` · `mokkiMode` normal|none|onlyOne · `mokkiInLastDeal` · `noMokkiAfter10` · `buildingCasino` (rakennus, kortit 3 p, padat 1 p, 21 p) · `removeEightCards` (vain 2 p.: alussa 8 korttia syrjään kuvapuoli alas, paljastetaan kaikille pelin päätyttyä).
Huom: rakennuskasino piilotettu käyttäjän päätöksellä 14.10., koodi säilyy (`hidden: true`, esiasetus "Rakennuskasino" poistettu).
- Maksimaalinen otto (käyttäjä 15.10., vahvistettu, korvaa AVOIN-merkinnän): kun pelaaja ottaa kortilla, hänen on otettava kaikki ottoyhdistelmät, jotka mahtuvat samaan ottoon. Yksittäisiä yhdistelmiä ei voi valita pois. Esim. pöytä 4, 5, 9 ja käsi 9: otetaan 9 ja 4+5. Pelaaja voi kuitenkin valita, millä tavalla otto muodostetaan, jos vaihtoehtoja on: pöytä 2, 2, 2, 5, 9 ja käsi 9: otetaan 9 ja 2+2+5, ja yksi kakkonen jää pöytään. Pelaaja saa valita, mitkä kakkoset hän ottaa. Vain padat ovat merkitseviä: valinta tarjotaan vain, jos vaihtoehdoissa lähtee eri patakortteja (esim. ♠2 tai muu kakkonen). Muuten samanarvoiset eri maiden kortit ovat vaihtokelpoisia, ja otto tehdään automaattisesti. UI: jos merkitseviä vaihtoehtoja on yksi, otto tehdään suoraan. Jos niitä on useampi, jokaisesta näytetään oma valintanappi korostuksella. (Pöytäyksen salliminen, kun otto olisi mahdollinen: ks. 14.10. päätös, ottaminen ei pakollista; varmistetaan käyttäjältä.)
