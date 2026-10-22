# Kaatoanimaatiot (suunnitelma 22.10.2026)

Korjaa PROGRESS.md:n "Seuraavaksi"-osion tehtävän "KAIKKIEN KAATOANIMAATIOIDEN SUUNNITTELU JA KORJAUS" (käyttäjä 22.10. klo 15:51; laukaisija: 4 jätkän kaato oli "hujan hajan"). Samalla korjataan:

- bugi 15:50 (ässä kaatoi ennen laskeutumista)
- bugi 14:39 (nostokortti näkyi ennen kaatoa)
- päätös 15:59 (poistopinoa ei näytetä pöydällä)

Edellytys on animaatiojono (`docs/animaatiojono.md`). Kaato on yksi jonon vaihe, ja se ajetaan alusta loppuun ennen seuraavaa vaihetta.

Vain suunnitelma. Viitteet ovat muodossa `tiedosto:rivi` (HEAD f0c336c).

---

## 1. Lähtötilanne

- **Engine** (`engine/src/games/paskahousu.ts`):
  - `resolvePlay` (`:755-801`) tuottaa järjestyksen `play` → (`deadPile`) → `burn{count}` → `draw` + `drawn` (yksityinen) → (`out`).
  - Neljä samaa valinnalla (`fourOfKindChoice`, oletus päällä): `play` ilman nostoa. Sitten lyöjän siirto `burnFour` → `burn` → `draw`/`drawn`, tai `keepFour` → `draw`/`drawn` (`refillAfterFourChoice`, 22.10.). Legacy-asetuksella (`refillAfterFourChoice` false) nosto tulee jo `play`n jälkeen.
  - Ulospääsy neljännellä: `play` → `out` → `burn` (`:785-789`).
  - Valepaska: `accept` → `burn` (`:944-945`), tai epäily, joka osoittaa lyönnin rehelliseksi (`challenge` → `reveal` → …).
  - `tryDeck`: `reveal{fromDeck}` → `play` → `burn` → `draw` (`:1284-1290`). `playHidden`: `reveal{hidden}` → `play` → `burn` (`:1278-1282`).
  - Kaadetut kortit kirjataan tilaan `removed` ja `burnHistory` (`:743-749`). Pöytä ei näytä niitä pelin aikana (sääntö 14.10. ja päätös 22.10.).
- **Web nyt:**
  - Kaatoa varten pidetään yllä tiloja `burnPile`/`burn`. Pidätys kestää 2000 ms (`web/src/game/burn.ts:7-9`).
  - Sen jälkeen selkäpuolet lentävät `pile` → `removed` (`web/src/game/flights.ts:432-436`).
  - Poistopino näkyy pienenä pakan vieressä (`web/src/components/TableScreen.tsx:749-755, 813-816`).
- **iOS nyt:**
  - `BurnLogic.holdTime` 2,0 s (`ios/KorttipeliKit/Sources/KorttipeliUI/BurnHold.swift:14-63`) ja lento `.pile("removed")`.
  - Poistopino on `TableView.swift:809-813`.
- **Vanha sääntö** (15.10., `rules/paskahousu.md:18`): kaatokortti näkyy 2 s, ääni ja "Kaato!". Uudempi ohje (15:51) pyytää lyhyen tauon ja vaiheet kokoaminen → kääntö → liuku. **Päätetty 22.10. (klo 21:34):** kaatokortti ja kaatava yhdistelmä näkyvät noin 2 s laskeutumisesta kääntöön, joten `ANIM.burn.showMs` on 1400 (aiemmin 900). Reduce Motion pysyy lyhyempänä (`reduced.burnShowMs` 700).

## 2. Yhteinen kaatosarja (kaikki Paskahousun kaadot)

Kaato on yhden vaiheen (`Step`) aikajana. Alivaiheet ajetaan **tiukasti peräkkäin**:

| # | Alivaihe | Normaali | Reduce Motion | Näkyvä tulos |
|---|---|---|---|---|
| A | **Lyönti:** kortit lentävät yksi kerrallaan ja laskeutuvat heitettyinä (`throw.ts`, `CardThrow.swift`). Vastustajan kortti: lähtee paikalta, kääntyy, suurenee, pysähtyy, jatkaa pinoon (SPEC §10 14:10). Oma kortti: suoraan kädestä pinoon. | Vastustaja: `showIn 260 + showHold 450 + showOut 420`. Oma: `ownPlay 480`. Monikorttilyönnissä seuraava kortti lähtee `multiPlayGap 120` ms edellisen jälkeen, ja showcasessa kortit ovat viuhkana (`SHOW_SPREAD`). | Ei lentoa. Vastustajan kortti näkyy suurena paikallaan `showHold 450`, sitten ristihäivytys pinoon 120. Oma: häivytys 120. | Pino näyttää lyödyt kortit heitettyinä. Lentokopio luovuttaa pinon kortille saumattomasti (animaatiojono.md 3.4). |
| B | **Kaatoyhdistelmän näyttö:** "Kaato!"-banneri ja ääni alkavat. Kaatava yhdistelmä korostetaan (tapauskohtaisesti, luku 3). | `burn.showMs 1400` | `reduced.burnShowMs 700`, ei skaalausta, vain kehys | Yhdistelmä näkyy selvästi |
| C | **Kokoaminen:** kaikki pinon näkyvät kortit liukuvat pinon keskelle ja kierto suoristuu nollaan. Kortit kerätään päältä alaspäin, `gatherGap 25` ms porrastuksella, ja enintään 12 animoidaan (loput ovat jo pinon alla siistinä nippuna). | `burn.gatherMs 350` | 0 (nippu vaihtuu ristihäivytyksellä 150 ms, sisältyy D:hen) | Yksi siisti nippu kuvapuoli ylöspäin |
| D | **Kääntö:** nippu kääntyy selkä ylöspäin (rotateY 0 → 180, kasvot → selkä). | `burn.flipMs 250` | 150 ms ristihäivytys | Selkäpuolinen nippu |
| E | **Liuku pois:** nippu liukuu kaatopakan sijaintiin ja häipyy (opacity 1 → 0 välillä 40–100 %). Kaatopakalla on oma määritelty sijaintinsa, nykypäätöksen mukaan pöydän ulkopuolella (offscreen). Suunta lasketaan kaatopakan sijainnista, ei kaatajasta eikä kiinteästi oikealle (päätetty 22.10.). | `burn.slideMs 450` | Häivytys paikallaan `reduced.burnFadeMs 200` | Pino on tyhjä, eikä poistopinoa näy pöydällä |
| F | **Nosto pakasta** (jos vaiheessa on `draw`): kortit lähtevät pakasta vasta nyt. Oma kortti kääntyy kuvaksi lennon aikana, vastustajille menee selkäpuoli. | `flightMs 520 + (k−1)·cardGap 70` | `reduced.flightMs 120` | Kortti näkyy kädessä vasta saapuessaan (SPEC "Jakoanimaatio") |
| G | **Vaiheen loppu:** vuoro vaihtuu (kaatajalle tai seuraavalle), ja napit sekä vuoroaika päivittyvät. | `stepGap 120` | 120 | – |

Kokonaiskesto on esimerkiksi seuraava: vastustaja kaataa yhdellä kympillä ja nostaa yhden kortin, 1130 + 1400 + 350 + 250 + 450 + 520 + 120 = **4220 ms**. Sama omana lyöntinä on 3570 ms. Reduce Motionilla vastustajan kaato kestää noin 1900 ms.

**Kaatopakan sijainti (ankkuri `offTable`, päätetty 22.10.):** kaatopakalla on oma määritelty sijaintinsa. Nykypäätöksen mukaan se on pöydän ulkopuolella (offscreen). Alla kuvattu `offTable`-ankkuri on oletussijainti siihen asti, kunnes asiakkaat toteuttavat kaatopakan sijainnin erikseen. Suunta lasketaan aina kaatopakan sijainnista, ei kaatajan paikasta eikä kiinteästi oikealle.

- Webissä se on pöydän (`.felt`) oikea reuna + 0,6 × kortin leveys, pinon keskipisteen korkeudella. Ankkuri lisätään `flightDom.ts`:n avaimiin.
- iOS:llä se on `anchors["center"]`-alueen `maxX + 0,6·cardWidth`, `midY` pinon kohdalla.
- Suunta tulee kaatopakan sijainnista (vanha oletus oli kiinteä oikea). Se ei saa osoittaa kenenkään pelaajan paikkaa eikä peitä avataria tai kättä millään istujamäärällä, koska paikat ovat pöydän reunoilla ja nippu häipyy ennen kuin se ehtii niiden kohdalle (häivytys alkaa 40 %:n kohdalla). Testi tarkistaa, ettei nippu ole koskaan 100 % peittävyydellä minkään `.seat-avatar`/`hand`-ankkurin päällä.

**Kehys kaatovaiheen aikana** (animaatiojono.md 3.3):

- Kaadettavat kortit ovat "lähteviä kortteja" pinosta `pile`, kunnes kokoaminen (C) alkaa. Siihen asti pino näyttää ne heitettyinä, vaikka uusi näkymä on jo tyhjä.
- C:n alusta E:n loppuun pino on tyhjä, ja kortit ovat lentokerroksen `BurnStack`-spritessä.
- Pakan määrä pysyy kaatoa edeltävänä, kunnes F alkaa ("lähtevät kortit"). Siksi nostokortti ei voi näkyä ennen kaatoa.
- Poistopinoa ei renderöidä lainkaan (`removed`-pino jää näkymästä pois pelin aikana). Pelin jälkeen poistopakan tarkastelu (`burnHistory`) avataan napista, kuten nyt.

## 3. Tapauskohtaiset sarjat

Merkintä: `A…G` = luvun 2 alivaiheet. Kaikissa tapauksissa vaihe alkaa vasta, kun edellinen vaihe on kokonaan valmis.

### 3.1 Kymppi kaataa (`burnKind` 'burn', `paskahousu.ts:569`)

- **Tapahtumat:** `play{cards:[10x]}` → `burn{count}` → `draw` → (`drawn`).
- **Sarja:** A (yksi kortti) → B → C → D → E → F → G. Vuoro jää kaatajalle.
- **B:n korostus:** kymppi skaalautuu 1,08:aan ja palaa (pulssi 300 ms B:n alussa). Kultainen kehys pysyy kympin ympärillä koko B:n ajan. Alla olevat kortit himmenevät 15 %.

### 3.2 Ässä kaataa (ässä kuvakortin päällä, `:570`)

- Sama kuin 3.1, mutta korostuksen kohteena on ässä.
- **Bugi 15:50:** ässä laskeutuu kokonaan (myös vastustajan showcase: kääntö, suurennus ja pysähdys) ennen B:tä. Tämä seuraa suoraan siitä, että A ja B ovat saman aikajanan peräkkäiset alivaiheet.
- `aceIsHigh14`: ässä ei kaada, joten tapaus ei toteudu. 10 kaataa kaiken (3.1).

### 3.3 Neljä samaa (`fourOfKindBurns`)

**a) Ilman valintaa (`fourOfKindChoice` false):**

- Tapahtumat: `play` → `burn` → `draw`. Sarja kuten 3.1.
- B:n korostus koskee **neljää päällimmäistä samanarvoista korttia**. Ne voivat olla eri pelaajien eri lyönneistä. Ne saavat kultaisen kehyksen ja liukuvat 6 % ulospäin pinon keskeltä (pois heittopaikoiltaan), jotta kaikki neljä näkyvät kokonaan rinnakkain. Muut kortit himmenevät 25 %.

**b) Valinnalla (oletus):** nykyengine tuottaa kaksi vaihetta.

1. Vaihe 1: `play`. Lyönti laskeutuu (A); nostoa ei vielä ole. Vasta vaiheen lopussa näkyvät Kaada / Älä kaada -napit (jono levossa, animaatiojono.md 3.5). Botti valitsee aina `burnFour`, palvelimen miettimistauon jälkeen.
2. Vaihe 2 (`burnFour`): `burn`. Sarja B (neljän korostus) → C → D → E → G.
   - **Päätetty ja toteutettu 22.10. (T7):** engine tekee täydennyksen vasta valinnan jälkeen (`refillAfterFourChoice`, oletus true; legacy false, jolloin vanhat replayt säilyvät). Vaihe 1 = `play` (ei `draw`-tapahtumaa), ja vaihe 2 = `burnFour` → `burn` → `draw` (B…F) tai `keepFour` → `draw`. Jos pelaaja pääsee ulos neljännellä (pakka tyhjä), ei valintaa eikä nostoa: `play` → `out` → `burn`.
   - Asiakas ei järjestä tapahtumia uudelleen, koska palvelimen järjestys on totuus.

**c) Lyönti, joka täydentää neljän sarjan usealla kortilla** (esim. pinossa J, J ja pelaaja lyö J, J):

- A: kortit lentävät yksi kerrallaan 120 ms:n välein ja laskeutuvat heitettyinä. Vastustajalla showcase-viuhka näyttää kummankin kortin.
- Sen jälkeen B korostaa kaikki neljä (kaksi vanhaa ja kaksi uutta).

**d) Kaikki neljä yhdellä lyönnillä** (`multiCardMaxRank` 15, preset "neloset"):

- A: neljä korttia, porrastus 120 ms. Sitten B, jossa neljä korttia ovat rinnakkain.

**e) Ulospääsy neljännellä** (`:785-789`): tapahtumat `play` → `out` → `burn`.

- Sarja: A → `out`-merkki (pelaajan avatar, 400 ms, ei korttiliikettä) → B → C → D → E → G.

### 3.4 Useamman kortin yhtäaikainen lyönti, joka kaataa

- Kaatokortit lyödään oletuksena yksi kerrallaan (`kaatoSingle`, `rules/paskahousu.md:7`). Jos asetus on pois päältä ja pelaaja lyö kaksi kymppiä, sarja on: A kahdella kortilla (120 ms väli, molemmat laskeutuvat) → B korostaa molemmat kympit → C → … → G.
- Yleissääntö (koskee myös 3.3 c/d): **kaikki saman lyönnin kortit laskeutuvat ennen B:tä**, ja B korostaa koko kaatavan yhdistelmän.

### 3.5 Pakasta tai piilosta paljastettu kortti kaataa

- **Tapahtumat:** `reveal{fromDeck|hidden}` → `play` → `burn` → `draw`.
- **A:** kortti lentää pakasta (tai piilokorttipaikasta) pinoon ja kääntyy lennon aikana (nykyinen `flip`). `play`-tapahtuma samalle kortille ei tuota toista lentoa (nykyinen dedupe säilyy). Sitten B → … → G.
- F:n nosto pakasta lähtee vasta E:n jälkeen, joten pakka ei saa "avautua" ennen sitä (bugi 14:39).

### 3.6 Valepaska

- **Hyväksytty kaato** (`accept` tai automaattihyväksyntä 4 s): tapahtumat `accept` → `burn` → (`out`).
  - Kortit ovat jo pinossa selkä ylöspäin, joten A:ta ei ole tässä vaiheessa.
  - B: "Kaato!" ja ilmoitettu arvo (esim. "4 × J") näytetään bannerin alla. Kortteja ei korosteta, koska niiden kasvot eivät näy.
  - C → (D ohitetaan, kortit ovat jo nurin) → E → G.
- **Epäily, jossa lyönti todetaan rehelliseksi kaadoksi:** `challenge` → `reveal{cards}` → … Paljastus näyttää kortit (`revealShowMs 900`, F10), ja sitten tulee B, jossa paljastetut kortit korostetaan, → C → D → E. Väärä epäily johtaa nostoon (`pickUp`), ei kaatoon.

### 3.7 Aloitusjaon viisi poistettua korttia (`burnFiveBeforeDeal`)

- Nyt 5 selkää lentää `deck → removed` (`web/src/game/flights.ts:496-513`, iOS `initialDealBatch`).
- **Uusi:** viisi selkää liukuu pakasta pinoksi pakan viereen (porrastus 40 ms). Siitä nippu liukuu `offTable`-ankkuriin ja häipyy (E, 450 ms), ja vasta sitten alkaa käsien jako.
- Reduce Motion: häivytys 200 ms.

### 3.8 Muut pelit

Sääntökansio (`rules/*.md`) ja enginen tapahtumat tarkistettu:

| Peli | Vastaava tapahtuma | Suunnitelma |
|---|---|---|
| **Seiskanvaihto** | `reshuffle{count}` ennen `draw`-tapahtumaa (`engine/src/games/seiskanvaihto.ts:286-300`): poistopinosta (paitsi päällimmäinen) sekoitetaan uusi nostopakka. | Sama kokoamisprimitiivi: C (alimmat kortit kootaan, päällimmäinen jää heitetyksi paikalleen) → D (kääntö) → E', jossa kohde on **nostopakan paikka**, ei pöydän ulkopuoli. Nippu sulautuu pakkaan, ja sen jälkeen pakka "sekoittaa" (kolme 80 ms:n heilahdusta, yhteensä 300 ms) → F (nosto) → G. Ei banneria. RM: ristihäivytys 200 ms. Kesto `gatherMs + flipMs + slideMs + 300`. |
| **Ristikontra, Marjapussi, Ramina** (tikin keräys) | `trickWon`/`trick` | Ei kaato, mutta sama primitiivi (F1 tiedostossa `docs/animation-audit-2026-10-22.md`): viimeinen kortti laskeutuu → `trickPauseMs 650` → C (kokoaminen) → D (kääntö nurin) → E', jossa kohde on **voittajan tai tiimin tikkipino** (`trickPiles.ts`, F23). Ei banneria. Toteutetaan samalla `BurnStack`-komponentilla, jonka kohteen voi parametroida. |
| **Ramina** `burn{player, lostScore}` | Pistetapahtuma (pelaaja "palaa", `engine/src/games/ramina.ts:388`). Kortteja ei siirry. | Ei pino- eikä kaatoanimaatiota, vain nykyinen pulssi ja teksti. Nimetään koodissa selvästi erilleen (`raminaBurn`), ettei kaatologiikka laukea. |
| **Casino, Laistocasino** | `capture`, `sweepRest`, `mokki` | Nykyinen vaiheittainen otto (SPEC §10 16.10.) säilyy. Mökki-banneri ottolentojen jälkeen. Ei muutosta tässä työssä, mutta otto on jonon vaihe kuten muutkin. |
| **Risti-seiska** | `close` (A tai K sulkee maan, kortit käännetään nurin) | Kääntö paikallaan, ei poistoa pöydältä. Kuuluu sarjan sulkeutumistehtävään, ei tähän. |

## 4. Kestot (koottuna, `ANIM` tiedostossa `shared/protocol/src/animTiming.ts`)

| Vakio | Normaali (ms) | Reduce Motion (ms) |
|---|---|---|
| Vastustajan lyönti (showIn + showHold + showOut) | 260 + 450 + 420 | showHold 450 + häivytys 120 |
| Oma lyönti | 480 | 120 |
| Monikorttilyönnin porrastus | 120 | 60 |
| B: yhdistelmän näyttö `burn.showMs` | 1400 (päätetty 22.10.) | 700 |
| C: kokoaminen `burn.gatherMs` (porrastus 25) | 350 | 0 |
| D: kääntö `burn.flipMs` | 250 | 150 (ristihäivytys) |
| E: liuku pois kaatopakkaa kohti `burn.slideMs` | 450 | 200 (häivytys) |
| F: nosto | 520 + 70·(k−1) | 120 |
| Vaiheen loppuväli | 120 | 120 |
| Seiskanvaihdon sekoitus | 300 | 0 |

`estimateStepMs` (animaatiojono.md 5) laskee `burn` = B + C + D + E (valepaskassa ilman D:tä). Asiakkaan aikajanan pitää pysyä arvion alla (`endMs ≤ estimate + 100`).

## 5. Kytkentä animaatiojonoon (rajapinnat)

**Web** (`web/src/game/burnSequence.ts`, T5):

```ts
export interface BurnInput {
  events: readonly GameEvent[];          // vaiheen tapahtumat
  prevPile: readonly { uid: string; card: string | null; pose: Throw }[];  // näytetyn kehyksen pino (kuvat tai selät)
  playStartMs: number;                   // A:n alku vaiheen aikajanalla (yleensä 0)
  playEndMs: number;                     // viimeisen lyöntilennon luovutus (A:n loppu)
  reducedMotion: boolean;
  game: string;
}
export interface BurnPlan {
  showAt: number; gatherAt: number; flipAt: number; slideAt: number; endAt: number;  // aikajanan hetket
  highlight: string[];                   // B:ssä korostettavat uid:t
  bannerText: 'burn' | null; claimLabel?: string;
  departures: { uid: string; at: number }[];   // pinosta "lähtevät" kortit (kehys: näkyvät kunnes at)
  sprite: { from: 'pile'; to: 'offTable' | 'deck' | { pile: string }; faceDownAtStart: boolean };
  drawNotBefore: number;                 // F:n lennot alkavat aikaisintaan tästä (= endAt)
}
export function planBurn(input: BurnInput): BurnPlan | null;   // null = vaiheessa ei kaatoa
```

- `useStepPlayer` (T3) kutsuu `planBurn`ia aikajanaa rakentaessaan. Se siirtää `draw`-lentojen alun arvoon `drawNotBefore`, lisää `departures`-kohdat kehykseen ja piirtää `BurnStack`in (T5) lentokerrokseen aikavälillä `[gatherAt, endAt]`.
- Banneri ja ääni laukeavat hetkellä `showAt`.
- Nykyiset tiedostot `burn.ts` (`burnHoldFrom`, `pickUpHoldFrom`, `removedShownCount`, `BURN_HOLD_MS`) ja `flights.ts:432-436` (`pile → removed` -lennot) poistetaan.

**iOS** (`KorttipeliUI/BurnHold.swift` → `BurnPlan`, T6): `BurnPlan.make(events:prevPile:playEnd:reduceMotion:game:) -> BurnPlan?` palauttaa samat kentät Swift-tyyppeinä. Piirto tapahtuu `BurnStackView`ssä (uusi). `TableView` (T4) kytkee sen samalla tavalla kuin web. `CardFlights.swift`:n `.pile("removed")`-lennot poistetaan.

## 6. DEV-skenaariot kuvakaappauksia varten

Skenaariot lisätään tiedostoon `server/src/devscenarios.ts` (T2). Malli on sama kuin `paskahousu-hidden`:issa: siemenhaku ja siirtosarja moottorin `legalMoves`/`apply`-funktioilla, maalipredikaatti ja tarkistus `check`.

- Käynnistys: `KP_DEV_SCENARIOS=1 PORT=18477 node server/src/main.ts`.
- iOS: `-demoScenario <nimi>`.
- Web: `?devScenario=<nimi>` CreateTable-näkymässä, vain `import.meta.env.DEV` (T5).

| Nimi | Asetukset (`check`) | Maalitila (pelaaja 0 vuorossa, ellei toisin mainita) | Kuvattava |
|---|---|---|---|
| `paskahousu-burn10` | oletus, ≥2 paikkaa | Pinossa ≥3 korttia, päällimmäinen 3–9, pelaaja 0:lla 10, pakassa ≥1 | Oma kaato 10:llä: A–G, nosto vasta kaadon jälkeen |
| `paskahousu-burnace` | `aceIsHigh14` false | Päällimmäinen J/Q/K, pelaaja 0:lla A, pakassa ≥1 | Ässä laskeutuu ennen kaatoa (bugi 15:50) |
| `paskahousu-four` | `fourOfKindBurns`, `fourOfKindChoice` | Pinon 3 päällimmäistä samanarvoisia r, pelaaja 0:lla r | Neljän korostus (3.3 b). Napit näkyvät vasta laskeutumisen jälkeen. |
| `paskahousu-four-multi` | Kuten yllä, `multiCardMaxRank` ≥ r | Pinon 2 päällimmäistä r, pelaaja 0:lla 2 × r | Monikorttilyönti, joka täydentää neljän (3.3 c) |
| `paskahousu-four-all` | preset `neloset` (`multiCardMaxRank` 15) | Pelaaja 0:lla 4 × r, ja r on laillinen pinon päälle | Kaikki neljä yhdellä lyönnillä (3.3 d) |
| `paskahousu-bot-burn` | oletus, 2–3 paikkaa | Pelaaja 0:n tavallisen (ei kaatavan) lyönnin jälkeen **kaikki** paikan 1 lailliset lyönnit ovat kaatoja (10 tai A), joten botti kaataa varmasti | Vastustajan kaato showcasella ja bottitahti |
| `paskahousu-trydeck-burn` | `tryDeckAlways` | Pakan päällimmäinen on 10, pinon päällimmäinen 3–9, `tryDeck` laillinen | 3.5: kääntö, kaato, nosto |
| `paskahousu-hidden-burn` | `faceDownTableCards` | Kuten `paskahousu-hidden`, ja lisäksi jokin piilokortti on 10 ja pinon päällimmäinen 3–9 | Piilokortin kaato (3.5) |
| `paskahousu-valepaska-burn` | `bluffMode: valepaska` | Pelaaja 0 voi ilmoittaa 10:n pinoon, jonka päällimmäinen ilmoitus on 3–9 | 3.6 hyväksytty kaato, nurin olevat kortit |
| `paskahousu-out-four` | `fourOfKindBurns`, `fourOfKindChoice` | Pakka tyhjä, pelaaja 0:lla vain r, ja pinon 3 päällimmäistä ovat r | 3.3 e: `out` ja sen jälkeen kaato |
| `seiskanvaihto-reshuffle` | oletus | Nostopakka tyhjä, poistopinossa ≥4 korttia, ja pelaaja 0:n ainoa laillinen siirto on nosto | 3.8 sekoitus |

- Jokaisen skenaarion testi (`server/test/devscenarios.test.ts`) varmistaa, että maali löytyy ja että odotettu kaatosiirto on laillinen ja tuottaa `burn`-tapahtuman (tai `reshuffle`-tapahtuman).
- Kuvasarjat otetaan sekä webissä että iOS:llä (390 pt ja työpöytä), vähintään 10 kuvaa sekunnissa. Jokaisessa tapauksessa tarkistetaan:
  1. Lyöty kortti on pinossa ennen "Kaato!"-banneria.
  2. Yhdistelmä on korostettuna.
  3. Nippu on koottu ja kääntynyt.
  4. Nippu liukuu kohti kaatopakan sijaintia (pöydän ulkopuolella) eikä peitä ketään.
  5. Pino on tyhjä, eikä poistopinoa näy pöydällä.
  6. Vasta tämän jälkeen nostolento lähtee ja vuoro vaihtuu.
- Reduce Motion -ajossa (web `prefers-reduced-motion`, iOS Accessibility-asetus) järjestys on sama.

## 7. Päätetyt kohdat (22.10. klo 21:34)

Kaikki aiemmin avoimet kohdat on päätetty.

1. **Kaatokortin näkyvyys:** kaatokortti näkyy 2 s laskeutumisesta kääntöön. `ANIM.burn.showMs` 900 → 1400 (TS ja Swift-peili `AnimTiming`, testivektorit päivitetty). Reduce Motion pysyy lyhyempänä.
2. **Liukusuunta:** kaadettu pino liukuu aina kaatopakkaa kohti. Kaatopakalla on oma määritelty sijaintinsa, nykypäätöksen mukaan pöydän ulkopuolella (offscreen). Suunta lasketaan kaatopakan sijainnista, ei kaatajasta eikä kiinteästi oikealle. Asiakastoteutus tehdään erikseen.
3. **Neljä samaa valinnalla:** nosto vasta valinnan jälkeen (T7, `refillAfterFourChoice`, toteutettu).
