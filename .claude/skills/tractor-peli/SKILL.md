---
name: tractor-peli
description: Tractor-pelin (Traktori, 拖拉机, Tuolaji, Sheng Ji, 升级, "nouseva taso") kehitysohje tässä repossa. Käytä aina kun työ koskee Tractoria, sen sääntöjä, valttia, tasoja, jokereita, pareja, traktoreita, kitty- eli pohjakortteja, pisteitä, bottia tai näkymää, vaikka käyttäjä pyytäisi vain "jatka peliä".
---

# Tractor

Lue ensin skillit `repon-tyotavat` ja `uusi-korttipeli` ja sitten `rules/tractor.md`. Sääntödokumentti ratkaisee, jos se on ristiriidassa koodin tai muualta muistamasi muunnelman kanssa. Tractorista on kymmeniä paikallisia muunnelmia, joten uusi muunnelma tehdään asetuksena, jonka oletus säilyttää nykyisen pelin.

Tarkista toteutuksen tila `PROGRESS.md`:stä ja tiedostoista `engine/src/games/tractor.ts` ja `engine/test/games/tractor.test.ts`. Jos niitä ei vielä ole `main`issa, katso avoimet haarat (`git branch -r`) ennen kuin aloitat alusta.

## Sudenkuopat

- **108 korttia, kaksi samanlaista kutakin.** Pari on kaksi täsmälleen samaa korttia, ei kaksi samaa arvoa eri maista.
- **Valttimaa on oma maansa.** Jokerit, kaikki tason arvoiset kortit ja valttimaan kortit ovat valttia. Tason kortti ei kuulu painettuun maahansa, kun lasketaan maan seuraamista.
- **Järjestys riippuu tasosta ja valtista.** Laske se yhdessä funktiossa ja käytä sitä kaikkialla. Arvot tason molemmin puolin ovat peräkkäisiä: kun taso on 7, 66-88 on traktori.
- **Seuraamispakko koskee rakennetta.** Traktoriin vastataan pareilla niin pitkälle kuin riittää, sitten saman maan korteilla. Parien ei tarvitse olla peräkkäisiä, ellei asetus `mustFollowTractor` ole päällä. Testaa jokainen porras erikseen.
- **Samanarvoisista voittaa ensin lyöty.**
- **Yhdistelmien määrä.** Hautaaminen, yhdistelmät ja monen kortin seuraaminen tuottavat tuhansia siirtoja. Siksi Tractorin `legalMoves` on edustava otos, jossa jokainen pelattava kortti esiintyy, ja `matchMove` hyväksyy muutkin säännönmukaiset valinnat.
- **Piilotieto.** Haudatut pohjakortit näkee vain jakaja jaon loppuun asti.
- **Jokerit ovat uusi korttityyppi.** Muiden pelien pakat eivät saa muuttua. `rankOf` ja `suitOf` eivät tarkoita jokerille mitään, joten tarkista kutsupaikat palvelimessa, webissä ja iOS:ssä.

## Valmis, kun

- Satunnaispelit päättyvät ja 108 korttia säilyy joka siirrolla.
- Jokaisella `rules/tractor.md`:n säännöllä on testi.
- Neljän pelaajan peli botteja vastaan toimii selaimessa alusta loppuun.
- `npm run typecheck`, `npm run lint` ja `npm test` menevät läpi.
