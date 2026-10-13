# Laistokasino
**Tila:** löytyi; tarkennukset käyttäjän päätöksin. Lähteet: https://fi.wikipedia.org/wiki/Kasino_(korttipeli)#Laistokasino , https://korttipeliopas.fi/kasino
- Kuten Kasino (ks. casino.md), mutta pisteitä **vältetään** ja on **ottopakko**: jos voit ottaa, sinun on otettava. Toisensa poissulkevista ottovaihtoehdoista saa valita vapaasti.
- **Pisteet:** kuten kasinossa (10♦ 2, 2♠ 1, ässät 1/kpl, eniten kortteja 1, eniten patoja 2, mökit).
- **Tasatilanteet:** padat tasan → patapisteet jaetaan, kumpikin saa 1 pisteen. Kortit tasan → korttipistettä ei anneta kenellekään (ei siirry "pakkaan").
## Sääntöasetukset
- `removeEightCards` (bool, oletus false): alussa 8 korttia poistetaan pelistä näkymättöminä.
- `endCondition`:
  - `singleRound`: peli päättyy ensimmäisen kierroksen (pakan) jälkeen, eniten pisteitä saanut häviää.
  - `toScore`: pelataan kunnes joku saavuttaa `loseAtScore` (oletus 16) pistettä; hän häviää.
- `loseAtScore` (int, oletus 16).
- `mustCapture` (true, kiinteä).
