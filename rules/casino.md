# Kasino (suomalainen)
**Tila:** löytyi. Lähteet: https://fi.wikipedia.org/wiki/Kasino_(korttipeli) , https://korttipeliopas.fi/kasino , https://www.pagat.com/national/finland.html
- **Pelaajat:** 2–4 (4 myös pareittain), oletus 2. **Pakka:** 52.
- **Otetut kortit:** pelaajan omaan kääntöpakkaan kuvapuoli alas; pakkaa ei saa katsoa pelin aikana (näkyy vain korttimäärä ja mökit), pisteet lasketaan ja kortit paljastetaan lopussa.
- **Arvot:** kädessä A=14, 2♠=15, 10♦=16, kuvat 11/12/13; pöydässä A=1, 2♠=2, 10♦=10.
- **Jako:** 4 kullekin + 4 pöytään (kaksittain). Kun kädet tyhjät, 4 lisää vain pelaajille.
- **Vuoro:** Pelaa yhden käsikortin: joko **ota** pöydästä kortit/yhdistelmät, joiden arvo = pelatun kortin arvo (useita yhdistelmiä kerralla), tai **pöytää** kortti. Ottaminen ei ole pakollista.
- **Mökki:** Pöydän tyhjennys = +1 p; jos kaikilla muilla on mökki, heiltä lähtee yksi eikä tekijä saa uutta (toteutettu 22.10.; tapahtuma `mokki` {mokit, made, cancelled}). Viimeisessä jaossa ei mökkejä.
- **Kierroksen loppu:** Viimeinen ottaja saa pöytään jääneet. Pisteet: 10♦ 2, 2♠ 1, ässät 1/kpl, eniten kortteja 1, eniten patoja 2, mökit 1/kpl. Tasapelissä korttivoitto/patavoitto jää "pakkaan" seuraavaan jakoon.
- **Peli päättyy:** 16 pistettä (pakka loppuun tai heti).
## Muunnelmat
`targetScore` 16|21 · `stopImmediately` bool · `exactTarget` + `overshootPenalty` · `faceCardsNumeric` bool (oletus true 22.10.: J=11, Q=12, K=13 summissa) · `refillImmediately` (pakkakasino) · `lastCaptureScores` · `splitTies` · `mokkiMode` normal|none|onlyOne · `mokkiInLastDeal` · `noMokkiAfter10` · `buildingCasino` (rakennus, kortit 3 p, padat 1 p, 21 p) · `removeEightCards` (vain 2 p.: alussa 8 korttia syrjään kuvapuoli alas, paljastetaan kaikille pelin päätyttyä).
Huom: rakennuskasino piilotettu käyttäjän päätöksellä 14.10., koodi säilyy (`hidden: true`, esiasetus "Rakennuskasino" poistettu).
- Maksimaalinen otto (käyttäjä 15.10., vahvistettu, korvaa AVOIN-merkinnän): kun pelaaja ottaa kortilla, hänen on otettava kaikki ottoyhdistelmät, jotka mahtuvat samaan ottoon. Yksittäisiä yhdistelmiä ei voi valita pois. Esim. pöytä 4, 5, 9 ja käsi 9: otetaan 9 ja 4+5. Pelaaja voi kuitenkin valita, millä tavalla otto muodostetaan, jos vaihtoehtoja on: pöytä 2, 2, 2, 5, 9 ja käsi 9: otetaan 9 ja 2+2+5, ja yksi kakkonen jää pöytään. Pelaaja saa valita, mitkä kakkoset hän ottaa. Vain padat ovat merkitseviä: valinta tarjotaan vain, jos vaihtoehdoissa lähtee eri patakortteja (esim. ♠2 tai muu kakkonen). Muuten samanarvoiset eri maiden kortit ovat vaihtokelpoisia, ja otto tehdään automaattisesti. UI: jos merkitseviä vaihtoehtoja on yksi, otto tehdään suoraan. Jos niitä on useampi, jokaisesta näytetään oma valintanappi korostuksella. (Pöytäyksen salliminen, kun otto olisi mahdollinen: ks. 14.10. päätös, ottaminen ei pakollista; varmistetaan käyttäjältä.)
- Casino/laisto, oma ottopakka (käyttäjä 15.10.): jokaisen pelaajan oma ottopakka (kerätyt kortit) voi sijaita pöydän ulkopuolella, pelaajan avatarin vieressä. Se näytetään selkäpuoli ylöspäin olevana korttipinona, jonka paksuus kasvaa kortteja tullessa, joten määrän voi arvioida silmämääräisesti. Tarkkaa lukumäärää ei näytetä numerona eikä muuten (myös vastustajien pinot). Kortit lentävät pinoon animoidusti.
- BUGI (käyttäjä 15.10., KORKEA PRIORITEETTI, laisto ja casino): pöydän ässä on summissa 1 (pöydässä A=1). Esim. pöytä 3, 2, A ja käsi 3: oikea otto on 3 ja A+2, mutta peli tarjosi vain 3:n. Korjaa summaottojen laskenta niin, että pöydän ässä lasketaan arvoksi 1 (samoin 2♠=2 ja 10♦=10 pöydässä), ja maksimaalinen otto sisältää kaikki yhdistelmät. Lisää regressiotesti.
- Vastustajan oton animaatio (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS; yleisperiaate kaikkiin peleihin): kun vastustaja tai botti lyö kortin ja ottaa, otto näytetään selkeänä vaiheittaisena animaationa: (1) lyöty kortti lentää kädestä pöytään ja jää hetkeksi korostettuna näkyviin. (2) Jokainen ottoyhdistelmä (ryhmä) korostuu vuorollaan: ryhmän kortit liukuvat yhteen lyödyn kortin viereen, ja ryhmän summa näkyy lyhyesti (esim. "6+4 = 10"), jolloin näkee, että ryhmä muodostaa saman summan kuin lyöty kortti. (3) Lopuksi lyöty kortti ja kaikki ryhmät lentävät yhdessä vastustajan ottopakkaan. Tahti on selkeä mutta ei hidas: noin 0,4–0,6 s per vaihe ja koko otto enintään noin 2–3 s. Reduce Motion lyhentää animaation. Sama vaiheittainen esitys omille otoille, mutta nopeampana.
- BUGI (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS): pöytä 6, 5, J, 7, 4 ja käsi J. Kun pelaaja valitsee tai hoveroi kortin, mitään ei korosteta, vaikka otto vie kaikki kortit (J, 6+5, 7+4). Korjaa: myös silloin, kun vaihtoehtoja on vain yksi (automaattinen otto), otettavat kortit korostetaan aina ja pöytään jäävät himmennetään. Ottovalikossa näkyy silloinkin yksi vaihtoehto, jossa on ryhmät (esim. "J · 6+5 · 7+4"). Mökki: jos otto tyhjentää pöydän ja tuottaa mökin (ja mökki on voimassa), ottovalikon vaihtoehtoon tulee näkyvä erikoismaininta "Mökki!" (merkki/badge). Oton jälkeen "Mökki!" näytetään myös animaationa pöydällä.
- BUGI (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS): (1) Joskus pelaajan tai botin pöytään lyömä kortti ei tule näkyviin pöydälle. Selvitä syy (tilan synkronointi, animaation lopputila, key-/id-törmäys tai renderöintiraja) ja lisää regressiotesti. (2) Kun pöydässä on paljon kortteja, osa piilotetaan, ja se on ehdottomasti kielletty. KAIKKI pöydän kortit näkyvät aina, eivätkä ne mene päällekkäin. Pöydän asettelu skaalautuu: kortit pienenevät ja rivejä lisätään niin, että mikä tahansa korttimäärä (testaa vähintään 20 korttia) mahtuu pöydälle 390 px:n mobiilileveydellä, iPhonella ja työpöydällä. Ei piilotusta, ei '+N'-merkintää, ei vieritystä.
- BUGI (käyttäjä 16.10., KORKEA PRIORITEETTI, casino ja laisto, web ja iOS): kun vastustaja ottaa pöydästä, oton animaatio lennättää kortit KÄYTTÄJÄN omaan ottopakkaan, vaikka niiden pitää mennä OTTAJAN ottopakkaan. Animaation kohde valitaan ottajan pelaaja-id:n tai istuimen mukaan, ei katsojan mukaan. Lisää testi: vastustajan oton animaation kohde on vastustajan ottopakan sijainti, ja käyttäjän pakka ei kasva. Korjaa samalla vastustajan oton vaiheittaisen animaation tehtävä.
- UI (käyttäjä 16.10., casino ja laisto, web ja iOS): jokaisen pelaajan kääntöpakka eli ottopakka on pelaajan oman paikan vieressä, siis omani oman käteni vieressä ja vastustajan hänen istuimensa vieressä. Se on hieman hajanainen kasa nurinpäin olevia kortteja eikä siisti, kiinteä pakka: jokaisella kortilla on pieni satunnainen kierto (noin ±8°) ja siirtymä (muutama px), ja nämä pysyvät samoina kortin id:n tai siemenen mukaan. Kasa kasvaa korttien lisääntyessä, eikä korttimäärää näytetä.

## Lyöntipakan tutkiminen (pöytäasetus `pileInspect`, SPEC §10)
- **Oletus: POIS.** Ei lyöntipakkaa: pöytä on avoin ja kerätyt kortit (ottopakka) ovat nurin eikä niitä saa katsoa pelin aikana. Viuhkaa ei ole mitä tutkia.
- Pelikohtainen oletus: `PILE_INSPECT_DEFAULTS` (shared/protocol); pöydän luoja voi ohittaa sen `table.create`-viestin kentällä `pileInspect`.

## Parikasino: tiimin ottopino (käyttäjä 22.10.)
- Tiimin ottopino on sen tiimin pelaajan vieressä, joka tekee tiimille ensimmäisen oton, ja pysyy siinä koko jaon.

## Tuplaklikkauksen oletusotto (käyttäjä 22.10. klo 14:27)
- Kun pelaaja tuplaklikkaa kädessä olevaa korttia, peli tekee oletuksena sen oton, joka antaa (järjestyksessä, tasatilanteessa
  seuraava kriteeri ratkaisee):
  1. eniten pisteitä,
  2. eniten patoja,
  3. yhdistelmän, joka ei jätä pöytään mahdollisuutta tehdä mökkiä (seuraavalle pelaajalle),
  4. eniten kortteja.
- Yksi klikkaus toimii kuten ennenkin (korostus + ottovalikko). Tuplaklikkaus on pikavalinta. Siirto kulkee saman
  moottorin ja validoinnin läpi.

## BUGI / SÄÄNTÖMUUTOS (käyttäjä 22.10. klo 14:29, KORKEIN PRIORITEETTI): kuvakortit summissa oletuksena
- Havainto: pöytä 10♣, 10♥, J♦, K♠, A♠ ja kädessä A♥ (=14). Pelaaja ei voinut ottaa K♠+A♠ (13+1=14), vaikka se on käyttäjän
  mukaan oikea otto. Lisäksi A♥ ottaa A♠:n yksittäin samanarvoisena? EI: pöydän A=1 ja käsi-A=14, joten A♠ kuuluu summaan K+A.
  Maksimaalinen otto: K♠+A♠.
- Syy: `faceCardsNumeric` oletus oli false (kuvat eivät kuulu summiin). Käyttäjän sääntö: pöydän kuvakortit J=11, Q=12,
  K=13 kuuluvat summiin Casinossa kuten Laistossa. **Uusi oletus `faceCardsNumeric: true`** (asetus säilyy pöytäasetuksena).
- Korjaa oletus, sääntöopas, botti (sama rajapinta), korostus ja ottovalikko. Regressiotesti tälle tilanteelle.
- Toinen havainto (käyttäjä 22.10. klo 14:30): pöytä J, A, A, 9, 3 ja kädessä K (13). Peli salli 9+3+A mutta ei J+A+A
  (11+1+1=13). Molemmat ovat maksimaalisia vaihtoehtoja (ässiä on vain kaksi, joten molempia ryhmiä ei saa samaan ottoon), ja
  pelaaja valitsee ottovalikosta. Sama syy (`faceCardsNumeric`). Regressiotesti tästäkin.

## Mökin merkintä ja purkautuminen (käyttäjä 22.10. klo 14:32)
- Kun pelaaja/tiimi tekee mökin, sen ottopakkaan merkitään mökki **kääntämällä yksi kortti ylösalaisin** (kuvapuoli ylös,
  poikittain/erottuvasti muuten nurinpäin olevassa sotkuisessa pinossa). Jokainen voimassa oleva mökki = yksi tällainen kortti.
- Jos vastustajalla on mökki ja pelaaja tekee mökin, **yksi vastustajan mökki purkautuu** (sen merkkikortti kääntyy takaisin
  nurin, animoituna) **eikä pelaaja saa uutta mökkiä itselleen**. Eli mökit kumoavat toisensa.
- BUGI (havaittu koodissa 22.10.): `mokkiAfterSweep` engine/src/games/kasino.ts antaa tekijälle +1 JA vähentää muilta 1.
  Oikein: jos kaikilla muilla on mökki, vähennetään muilta 1 eikä tekijä saa +1. Muuten tekijä saa +1.
  (Useampi kuin 2 yksikköä: sama periaate, purku vain kun kaikilla muilla on mökki – vahvista tarvittaessa käyttäjältä.)
