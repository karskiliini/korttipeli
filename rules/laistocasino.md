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
