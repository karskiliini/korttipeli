# Laistokasino
**Tila:** löytyi; tarkennukset käyttäjän päätöksin. Lähteet: https://fi.wikipedia.org/wiki/Kasino_(korttipeli)#Laistokasino , https://korttipeliopas.fi/kasino
- Kuten Kasino (ks. casino.md), mutta pisteitä **vältetään** ja (valinnaisena muunnelmana, `mustCapture`) voi olla **ottopakko**: jos voit ottaa, sinun on otettava. Oletuksena ottaminen ei ole pakollista. Toisensa poissulkevista ottovaihtoehdoista saa valita vapaasti.
- **Pisteet:** kuten kasinossa (10♦ 2, 2♠ 1, ässät 1/kpl, eniten kortteja 1, eniten patoja 2, mökit).
- **Tasatilanteet:** padat tasan → patapisteet jaetaan, kumpikin saa 1 pisteen. Kortit tasan → korttipistettä ei anneta kenellekään (ei siirry "pakkaan").
## Sääntöasetukset
- Pelaajia oletuksena 2. Otetut kortit kääntöpakkaan kuvapuoli alas kuten kasinossa (ei katsota pelin aikana).
- `removeEightCards` (bool, oletus false): kierroksen alussa 8 korttia syrjään kuvapuoli alas; ne paljastetaan kaikille pelin päätyttyä.
- `endCondition`:
  - `singleRound`: peli päättyy ensimmäisen kierroksen (pakan) jälkeen, eniten pisteitä saanut häviää.
  - `toScore`: pelataan kunnes joku saavuttaa `loseAtScore` (oletus 16) pistettä; hän häviää.
- `loseAtScore` (int, oletus 16).
- `mustCapture` (bool, oletus false): ottopakko. Oletuksena ottaminen ei ole pakollista: kortin saa aina laittaa pöytään, vaikka sillä voisi ottaa. Esiasetus "Ottopakko" kytkee pakon päälle.
- `mokkiMode` (`normal` | `none` | `onlyOne`, oletus `normal`), `mokkiInLastDeal` (oletus false): kuten kasinossa; mökki on laistossa +1 p (haitta). Pakan loputtua ei tule mökkiä.
- `partnership` (bool, oletus false): vain 4 pelaajaa, parit 1+3 ja 2+4. Otetut kortit, mökit ja pisteet lasketaan pareittain; häviäjä on pari (`losers` sisältää parin molemmat paikat). Tasapisteissä (singleRound) tasapeli.
- Ei tuotu kasinosta: `exactTarget`, `buildingCasino` (ristiriidassa pisteiden välttämisen ja ottopakon kanssa), sekä `targetScore`, `stopImmediately`, `refillImmediately`, `splitTies`, `lastCaptureScores`, `faceCardsNumeric`, `noMokkiAfter10` (käyttäjän päätös: ei tarvita laistossa).
- Maksimaalinen otto (käyttäjä 15.10., vahvistettu, korvaa AVOIN-merkinnän): kun pelaaja ottaa kortilla, hänen on otettava kaikki ottoyhdistelmät, jotka mahtuvat samaan ottoon. Yksittäisiä yhdistelmiä ei voi valita pois. Esim. pöytä 4, 5, 9 ja käsi 9: otetaan 9 ja 4+5. Pelaaja voi kuitenkin valita, millä tavalla otto muodostetaan, jos vaihtoehtoja on: pöytä 2, 2, 2, 5, 9 ja käsi 9: otetaan 9 ja 2+2+5, ja yksi kakkonen jää pöytään. Pelaaja saa valita, mitkä kakkoset hän ottaa. Vain padat ovat merkitseviä: valinta tarjotaan vain, jos vaihtoehdoissa lähtee eri patakortteja (esim. ♠2 tai muu kakkonen). Muuten samanarvoiset eri maiden kortit ovat vaihtokelpoisia, ja otto tehdään automaattisesti. UI: jos merkitseviä vaihtoehtoja on yksi, otto tehdään suoraan. Jos niitä on useampi, jokaisesta näytetään oma valintanappi korostuksella. (Pöytäyksen salliminen, kun otto olisi mahdollinen: ks. 14.10. päätös, ottaminen ei pakollista; varmistetaan käyttäjältä.)
- Pakollinen otto (käyttäjä 15.10., KORVAA 14.10. päätöksen laiston osalta, KORKEA PRIORITEETTI): laistossa ottaminen on pakollista. Jos lyödyllä kortilla voi ottaa, korttia ei saa pöydätä, vaan on tehtävä maksimaalinen otto. Esim. pöytä 8 ja 6, käsi A (14): pöytäys on kielletty, ja otettava on 8+6. Engine hylkää pöytäyksen sääntö-popupilla, ja tuplaklikkaus ottaa tällöin. Bugi: nyt pöytäys sallittiin. Casinon osalta varmistetaan käyttäjältä.
