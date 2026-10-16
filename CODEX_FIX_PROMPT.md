Korjaa seuraavat bugit korttipeliprojektissa (engine/ TypeScript, server/, web/, ios/). Lue ensin rules/casino.md, rules/laistocasino.md, rules/paskahousu.md ja PROGRESS.md:n viimeiset käyttäjän merkinnät (15.10.). Korjaa jokainen bugi enginessä ja tarvittaessa web- ja iOS-UI:ssa, lisää jokaiselle regressiotesti, aja testit (npm test / vastaava) ja committaa jokainen korjaus erikseen selkeällä viestillä. Älä koske tiedostoihin, jotka eivät liity näihin.

1. Laisto: ottaminen on pakollista. Jos lyödyllä kortilla voi ottaa, pöytäys on kielletty (esim. pöytä 8 ja 6, käsi A=14 → otettava 8+6). Pöytäyksen yritys hylätään sääntökoodilla (sääntö-popup). Casinossa EI muutosta tähän (pöytäys sallittu, kunnes käyttäjä muuta päättää).
2. Casino ja laisto, summaotot: pöydän ässä = 1, pöydän 2♠ = 2, pöydän 10♦ = 10; kädessä A=14, 2♠=15, 10♦=16. Esim. pöytä 3, 2, A ja käsi 3 → otetaan 3 ja A+2.
3. Casino ja laisto, maksimaalinen otto: otettaessa on otettava kaikki samaan ottoon mahtuvat erilliset yhdistelmät (pöytä 4, 5, 9 + käsi 9 → 9 ja 4+5). Jos on vaihtoehtoisia tapoja (pöytä 2, 2, 2, 5, 9 + käsi 9 → 9 + 2+2+5, yksi 2 jää), pelaaja valitsee vain, jos vaihtoehdot eroavat siinä, mitkä patakortit lähtevät. Muuten otto tehdään automaattisesti. UI näyttää valintanapit vain merkitseville vaihtoehdoille.
4. Paskahousu: kuvakortin (J, Q, K) saa lyödä vain 7:n, 8:n, 9:n tai kuvakortin päälle (ei punaisen 2:n tai 3–6:n päälle). Ässän saa lyödä vain kuvakortin päälle. Kympillä kaatuu vain 2–9 (punaiset kakkoset ovat pienimpiä). Vain mustat kakkoset ovat kovia, ja niiden päälle käy vain toinen kakkonen (musta 2 mustan 2:n päälle on sallittu).
5. Paskahousu-botti: tarkistaa aina ensin, voiko se voittaa lyömällä loput korttinsa, ja tekee sen. Se ei koskaan nosta pinoa, jos sillä on laillinen voittava lyönti (havaittu: botilla viimeisenä musta 2, pinon päällä musta 2, botti nosti).
6. Paskahousu: pakasta saa lyödä aina, kun saa lyödä kortin ja pakkaa on jäljellä (myös mustan 2:n jälkeen). Poikkeus: tyhjään pöytään lyödyn 10:n tai A:n pakollinen nosto.

Lopuksi kirjoita PROGRESS.md:hen lyhyt merkintä "Codex-korjaukset 15.10.": mitä korjattiin, commitit ja testien tila. Committaa se.

7. Paskahousu-UI: poistopakka (kaadetut kortit) sijoitetaan selkeästi pöydän sivuun erilleen pelipinosta, eikä sen korttimäärää näytetä numerona missään UI:ssa (web, iOS).
8. Lisäesimerkki kohtaan 6: pelaajalla käy kädestä vain musta kakkonen, mutta hän haluaa kääntää pakasta, eikä peli salli sitä. Tämän pitää onnistua (napista ja pakkaa klikkaamalla).
