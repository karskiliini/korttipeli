---
name: uusi-korttipeli
description: Vaiheet ja kytkentäpisteet korttipelin lisäämiseen tai muuttamiseen tässä repossa. Käytä aina kun lisätään uusi peli tai muunnelma, muutetaan pelin sääntöjä, siirtoja, pisteitä, bottia, pöytänäkymää, tekstejä tai animaatioita, tai korjataan pelin bugi (engine/src/games, server/src/bot*, web/src/game, ios KorttipeliUI).
---

# Uusi peli tai pelin muutos

Tee vaiheet tässä järjestyksessä. Lue myös skill `repon-tyotavat`.

## 1. Säännöt: `rules/<peli>.md`

Kirjaa pakka, pelaajat, jako, vuoron kulku, lailliset siirrot, pisteet, pelin loppu ja muunnelma-avaimet oletuksineen. Merkitse erikseen, mitkä kohdat käyttäjä on päättänyt ja mitkä ovat oletuksia. Kerro myös lyöntipakan viuhkan oletus (`pileInspect`) perusteluineen.

## 2. Moottori: `engine/src/games/<id>.ts`

- Toteuta `GameModule` (`engine/src/core/types.ts`). Mallit: `ristikontra.ts` (tikkipeli, joukkueet), `paskahousu.ts` (kaksi pakkaa).
- Lisää moduuli listaan `engine/src/registry.ts`.
- `apply` kutsuu ensin `requireLegal`ia eikä muuta syötetilaa.
- `legalMoves` luettelee kaikki siirrot, ja lista lähetetään asiakkaalle. Jos yhdistelmiä olisi tuhansia, palauta edustava otos ja toteuta `matchMove` (malli: `tractor.ts`).
- Aktiivisella pelaajalla on aina vähintään yksi siirto.
- Kahdessa pakassa sama korttikoodi esiintyy kahdesti. Käytä apureita `removeCards`, `hasCards` ja `sameMultiset`, älä `Set`iä tai `filter(c => c !== x)`:ää.
- Selitä laiton siirto `explainIllegal`illa (`eng.rule.<peli>.<nimi>`).

## 3. Tekstit

- Moottorin viestit: `engine/src/i18n/msg-fi.ts` ja `msg-en.ts`; sääntöopas: `rules-fi.ts` ja `rules-en.ts`.
- Näytettävä teksti tuotetaan `Msg`-oliona (`core/msg.ts`), ei koottuna merkkijonona.
- Kun moottorin viestit muuttuvat, aja `node ios/tools/gen-msg-fixture.ts`.

## 4. Testit: `engine/test/games/<id>.test.ts`

- Satunnaispelit yhteisellä valjastuksella (`engine/src/core/testing.ts`) useilla siemenillä ja kaikilla pelaajamäärillä.
- Yksi testi jokaisesta säännöstä ja jokaisesta sääntödokumentin esimerkistä.
- Piilotiedon testi: toisen pelaajan ja katsojan näkymässä ja tapahtumissa ei ole salaisia kortteja.

`engine/test/core/game-conventions.test.ts` kaatuu, jos pelin säännöt, testit, sääntöopas tai jokin alla olevista kytkennöistä puuttuu.

## 5. Kytkennät

| Paikka | Mitä |
|---|---|
| `shared/protocol/src/index.ts` | `PILE_INSPECT_DEFAULTS` |
| `server/src/bots.ts` | Botin siirtovalinta; oma tiedosto `bot<peli>.ts`, jos strategiaa on enemmän |
| `web/src/game/ruleHints.ts` | `FALLBACK_CARD_TYPE` |
| `web/src/game/throw.ts` | `THROW_PILE`, jos kortit heitetään pinoon |
| `web/src/game/layout.ts`, `trickPiles.ts` | Tikkipinojen paikka ja omistaja |
| `web/src/game/flights.ts`, `eventText.ts` | Korttilennot ja tapahtumatekstit |
| `ios/KorttipeliKit/Sources/KorttipeliUI/` | Samat: `RuleHints`, `TableLayout`, `TrickPiles`, `CardFlights`, `EventText`, `Localizable.xcstrings` |

Hae olemassa olevan pelin kytkennät: `git grep -n ristikontra -- server/src web/src ios shared`.

Botti saa käyttää vain tietoa, jonka saman paikan ihminen näkisi.

## 6. Kokeile

Käynnistä palvelin ja web, luo pöytä, täytä paikat boteilla ja pelaa peli loppuun. Tarkista, että SPEC §10:n animaatiosäännöt toteutuvat ja että "Säännöt"-nappi näyttää pelin oppaan.
