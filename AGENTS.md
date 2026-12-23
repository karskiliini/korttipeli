# Ohjeet koodiagenteille ja kehittäjille

Nämä koskevat jokaista muutosta, tekipä sen ihminen tai mikä tahansa agentti (Claude Code, Codex, omp, …).

## Lue ennen työtä

Lue tehtävään sopiva ohje kokonaan ennen ensimmäistä muokkausta. Claude Code lataa nämä skilleinä; muut agentit avaavat tiedoston itse.

| Tehtävä | Ohje |
|---|---|
| Mikä tahansa muutos | `.claude/skills/repon-tyotavat/SKILL.md` |
| Uusi peli, tai pelin sääntöjen, botin tai näkymän muutos | `.claude/skills/uusi-korttipeli/SKILL.md` |
| Tractor (拖拉机, Sheng Ji) | `.claude/skills/tractor-peli/SKILL.md` ja `rules/tractor.md` |

## Ehdottomat säännöt

1. **Säännöt ensin.** `rules/<peli>.md` on totuus. Päivitä se ennen koodia. Jos sääntö on epäselvä, kysy käyttäjältä tai kirjaa kysymys `PROGRESS.md`:n Avoimet kysymykset -kohtaan. Älä keksi sääntöä hiljaa.
2. **Moottori on puhdas.** `engine/` ei käytä kelloa, `Math.random`ia, verkkoa eikä tiedostoja. Tila on JSON-dataa ja kaikki satunnaisuus kulkee tilan `rng`:n kautta.
3. **Palvelin päättää.** Asiakas ei laske laillisuutta itse, vaan käyttää palvelimen `legalMoves`-listaa.
4. **Piilotettu tieto ei vuoda.** Muiden kädet, pakan järjestys ja nurin olevat kortit eivät saa näkyä `view`:ssä, tapahtumissa, virheissä eivätkä lokeissa.
5. **Vanhat pelit toistuvat.** Tallennettu peli = siemen + siirrot. Uusi asetus tarvitsee `legacyConfigDefaults`-arvon, jos sen oletus muuttaisi vanhan pelin kulkua.
6. **Kaksi kieltä.** Jokainen käyttäjälle näkyvä teksti on suomeksi ja englanniksi.
7. **Testit muutoksen mukana.** Sääntö ilman testiä ei ole valmis. Älä poista tai löysennä testiä saadaksesi sen läpi.
8. **Työ omassa haarassa.** Yhdistäminen `main`iin tehdään pull requestilla, jonka repon omistaja hyväksyy.
9. **Älä julkaise mitään** (hosting, verkkotunnus, App Store) äläkä vie repoon salaisuuksia tai tietokantoja.

## Tarkistus ennen valmista

```bash
npm run typecheck
npm run lint
npm test
```

iOS-muutoksissa lisäksi `swift test` hakemistossa `ios/KorttipeliKit`. CI ajaa samat tarkistukset.

Koodikommentit, commit-viestit ja dokumentit kirjoitetaan suomeksi; tunnisteet koodissa englanniksi.
