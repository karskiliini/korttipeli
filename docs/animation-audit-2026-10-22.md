# Animaatioiden looginen kartoitus 22.10.2026 (web + iOS)

Vain luku -kartoitus. Koodia ei muutettu. Viitteet ovat muodossa `tiedosto:rivi` (commit 4869568).

## 1. Vertailukohta: SPEC

SPEC.md §9 "Animaatioiden alku- ja loppupisteet ja viiveet" (käyttäjä 22.10.) ja §10:

- **S1 Lähtöpiste ja loppupiste:** pakasta käännetty kortti lähtee pakasta ja päätyy pöydän pelipakkaan. Lyöty kortti lähtee juuri lyöjän kädestä tai paikalta keskelle. Otetut ja voitetut kortit menevät voittajan (tai tiimin) kääntöpakkaan, eivät koskaan väärälle pelaajalle.
- **S2 Kuka löi mitä:** lyöjän paikan päällä näytetään hänen lyömänsä kortit hetken suurempina.
- **S3 Tikin loppu:** viimeinen kortti näkyy ensin, sitten pieni viive. Sen jälkeen pöydän kortit kääntyvät nurin ja liukuvat voittajan (tiimin) kääntöpakkaan.
- **S4 Viiveet:** viiveet sijoitetaan tärkeisiin kohtiin (lyöty kortti, tikin voittaja, otto), ei tasaisesti joka vaiheeseen. Animaatiot eivät saa olla turhan hitaita.
- **S5 Jonotus:** seuraava tapahtuma ei ala ennen kuin edellinen animaatio on valmis. Ei päällekkäisiä eikä hyppiviä lentoja. Myös §10 (15.10.): tapahtumat animoidaan tapahtumajärjestyksessä.
- **S6 Kaikki tapahtumat animoidaan** (§10): jako, lyönnit, otot, nostot, tikit.
- **S7 Ottopakka** (§10, 16.10.): kortit lentävät ottajan pakkaan, eivät katsojan. Vaiheittainen otto: lyöty kortti, sitten ryhmät, sitten keräys.
- **S8 Viive ennen yhteenvetoa** (§10): ensin animaatiot loppuun, sitten noin 3 s, vasta sitten yhteenveto.

## 2. Animaatiojärjestelmä

### 2.1 Yhteinen tausta (palvelin ja engine)

- Palvelin lähettää jokaisesta siirrosta ensin `game.event` (suodatettu `visibleTo`:n mukaan) ja sitten `game.view`-viestin (`server/src/session.ts:316-336`). Asiakas saa siis tapahtumat ennen uutta näkymää. Uusi näkymä tulee heti perään, joten lähdepinot tyhjenevät ja kohdepinot täyttyvät näkymässä heti, vaikka lennot ovat vasta jonossa.
- `module.init` ei tuota tapahtumia (`server/src/session.ts:102,106`). Pelin ensimmäinen jako ei siksi koskaan näy tapahtumana. Myöhemmät jaot näkyvät tapahtumina (kasino `newDeal`/`dealHand`, marjapussi `deal`/`hand`, ramina `deal`/`trump`).
- Yksityiset tapahtumat, kuten `dealHand`, `drawn`, `draw` (ristikontra/ramina), `giveCard` ja `takeCard`, menevät vain osapuolille. Muut asiakkaat eivät saa niistä mitään, tai ne saavat erillisen julkisen määrätapahtuman.

### 2.2 Web (`web/src/game/flights.ts`, `useFlights.ts`, `flightDom.ts`, `components/FlightLayer.tsx`)

- **Johtaminen:** `deriveFlights(fresh, ctx)` käsittelee tapahtumat pelikohtaisilla funktioilla (`flights.ts:463-493`). Builder pitää kursoria: saman tapahtuman kortit porrastetaan 70 ms välein (`CARD_GAP`). Seuraava tapahtuma alkaa vasta, kun edellisen tapahtuman viimeinen lento on lopussa, plus 80 ms (`EVENT_SETTLE_MS`, `flights.ts:103-107`).
- **Ankkurit:** `seat` (oma paikka = `.hand`, muut = `.seat-avatar`), `pile` (`[data-pile]`), `deck` (`pile:deck` → `pile:stock` → keskusta), `center` (`.felt`) ja `card` (tarkka `[data-card]`/`[data-pcard]`, varalla fallback). Avainjärjestys on `flightDom.ts:48-56`. Lähde mitataan ensin edellisestä snapshotista, kohde nykyisestä (`useFlights.ts:187-188`).
- **Lähde omalle paikalle:** tarkka kortti kädessä tai omassa pöytäpinossa. Muille paikoille lähde on aina avatar (`flights.ts:126-128`).
- **Paikka ja rotaatio:** `displayOrder` asettaa oman paikan slottiin 0 (alhaalla), ja muut paikat seuraavat myötäpäivään (`layout.ts:9-29`). iOS toimii samoin (`TableLayout.swift:9-17`). Rotaatiossa ei havaittu virhettä.
- **Jonotus:** `queueUntil` siirtää seuraavan erän lennot edellisen loppuun (`useFlights.ts:133,199,216`). Viiveen aikana lento näkyy lähteessä, koska `fill: 'both'` on käytössä (`FlightLayer.tsx:23-29`).
- **Kohteen piilotus:** kortti piilotetaan kohdepinossa tai omassa kädessä lennon ajan (`hideAt`, `useFlights.ts:202-208`). Muiden paikkoja ja määräpinoja (ottopakka, voittopino, pakka) ei piiloteta.
- **Erikoistapaukset:** kaato (`burn.ts`, 2 s pidätys ja lento 2,15 s kohdalla), paljastus ja nosto (`reveal.ts`), mökki-banneri ottolentojen jälkeen sekä kädenkoon kasvu muille paikoille ilman tapahtumaa (`handGrowthFlights`, `flights.ts:519-531`). Paskahousun aloitusjako (`initialDealFlights`, `flights.ts:496-513`) ajetaan vain, kun pöytä avataan ilman tapahtumia.
- **Reduce Motion:** vain kasinon ottovaiheet näytetään, lyhennettyinä (`useFlights.ts:174-184`).

### 2.3 iOS (`KorttipeliUI/CardFlights.swift`, `FlightLayer.swift`, `TableView.swift`)

- **Johtaminen:** `FlightPlanner.flights(for:context:reduceMotion:)` (`CardFlights.swift:96-144`). Peli tunnistetaan lähinnä pinojen tunnisteista (`firstExisting`), ei pelikohtaisilla haaroilla. Saman tapahtuman porrastus on 0,07 s, tapahtumaväli 0,08 s ja lennon kesto 0,5 s.
- **Ankkurit:** `seat(i)` (oma = `hand`), `pile(id)` ja `center`. **Tarkkaa korttiankkuria ei ole** (`FlightLayer.swift:22-28`). Lähde on se rect, jossa kohde oli enintään 0,4 s sitten (`FlightRects`, `FlightLayer.swift:34-55`). Lähtöpiste lukitaan vasta, kun lento alkaa viiveen jälkeen (`FlightLayer.swift:155-159`).
- **Jonotus:** `flightQueueEnd` lisää koko erän viiveisiin jonossa olevan ajan (`TableView.swift:329-339`). Viiveen aikana lentävä kortti on **näkymätön** (`opacity 0` vaiheessa 0, `FlightLayer.swift:150-152`).
- **Kohteen piilotus:** `HiddenArrivals` piilottaa vain pinot ja oman käden (`FlightLayer.swift:179-192`).
- **Puuttuu:** `handGrowthFlights`-vastine (muiden kädenkoon kasvu) ja edellinen näkymä (`FlightContext` ilman prev-tietoa).
- **Reduce Motion:** vain capture-lennot näytetään.

## 3. Pelikohtaiset taulukot

Merkinnät: `seat(p)` = lyöjän paikka (oma = käsi), `→` = lento, `F#` = löydöksen numero (luku 4).

### 3.1 Paskahousu

| Tapahtuma | Web | iOS | Poikkeamat |
|---|---|---|---|
| Aloitusjako (ei tapahtumaa) | 5 selkää pakka → `removed`, sitten kädet pakka → seat. Vain pöydän avauksessa | Sama, vain `onAppear` | Uusinnassa ei jakoa (F6) |
| `play` kädestä | tarkka kortti kädessä / muiden avatar → `pile`, porrastus 70 ms | seat/hand-keskusta → `pile` | Ei korostusta lyöjän paikalla (F2) |
| `play` avoimista pöytäkorteista (`playTable`) | oma: tarkka kortti `table-p`:stä (oikein). Muut: avatar → `pile` (väärä) | seat → `pile` (väärä kaikille) | F8 |
| `reveal` hidden (piilokortti) | `hidden-p` → `pile`, käännös | Sama | OK |
| `reveal` fromDeck (Kokeile pakasta) | pakka → `pile`, käännös | Sama | OK |
| `reveal` valepaskan epäily | ei lentoa (vain pulssi) | `pile` → `pile` kuvapuoli ylös | Web ei näytä paljastettuja kortteja (F10) |
| `pickUp` | `pile`-pinon kortit (kuvat) → seat, paljastuksen jälkeen lykätään | `pile` → seat selkäpuolina | Yli 12 kortin nostossa web lisää "pakasta" lentoja (F13). iOS näyttää selkäpuolet (F21) |
| `burn` | pino pidetään 2 s, sitten selät `pile` → `removed` | Sama | OK |
| `draw`/`drawn` | oma: kuvat pakka → käsi. Muut: selät pakka → avatar | Sama (dedupe) | OK |
| `swap` | käsi → `table-p`, `table-p` → käsi | seat → `table-p`, `table-p` → seat | OK (iOS lähde käden keskeltä) |
| `deadPile`, `out`, `starter`, `ready`, `accept`, `challenge` | pulssi | ei lentoa | OK |

### 3.2 Ristikontra

| Tapahtuma | Web | iOS | Poikkeamat |
|---|---|---|---|
| Aloitusjako | ei animaatiota | ei animaatiota | F6 |
| `play` | kortti/avatar → `trick` | seat → `trick` | Ei lyöjän korostusta (F2) |
| `play` fromDeck | pakka → `trick` kuvapuoli ylös | Sama | Ei käännöstä (F14) |
| `trickWon` | `trick`-kortit → `won{team}` 80 ms viimeisen laskeutumisen jälkeen, kuvapuoli ylös | Sama, mutta lähde on pinon keskusta ja kortit näkymättömiä odotuksen ajan | Ei viivettä, ei kääntöä nurin (F1). iOS:ssä tikki katoaa (F3) |
| `draw` (oma) / `drawCount` (muut) | pakka → seat | Sama | OK |
| `redKingRejected` | oma RK-animaatio | oma RK-animaatio | Ei arvioitu |

### 3.3 Marjapussi

| Tapahtuma | Web | iOS | Poikkeamat |
|---|---|---|---|
| Ensimmäinen jako | ei | ei | F6 |
| `deal` + `hand` (uusi jako) | oma: kuvat `center` → käsi. Muut: kädenkoon kasvu, selät `center` → avatar (pakkaa ei ole) | `deal`: 1 selkä jokaiselle paikalle. `hand` ei animoidu | Alustat eroavat (F24). iOS:llä muille ei tule kortteja (F7) |
| `play` | → `trick` | → `trick` | F2 |
| `trick` | → `taken{w%2}` (4p) / `taken{w}` (3p) | → `taken{w%2}` **aina** | **iOS 3p: väärän pelaajan pakka (F4)**. F1, F3 |
| `deal_end` | ei lentoa | ei luokiteltu | F15 |
| `declare`, `ask`, `answer` | pulssi | ei | OK |

### 3.4 Ramina

| Tapahtuma | Web | iOS | Poikkeamat |
|---|---|---|---|
| Ensimmäinen jako | ei | ei | F6 |
| `deal` (uusi jako) | kädenkoon kasvu: selät `stock` → avatar | 1 selkä jokaiselle paikalle | F24 |
| `takeTrump` | `stock` → seat (kuva) | Sama | OK |
| `exchange` | selät seat → `discards` | Sama | Muiden korvaavat nostot puuttuvat (F12) |
| `draw` (oma, yksityinen) | `stock` → käsi | Sama | Muille ei mitään (F12) |
| `play` | → `trick` | → `trick` | F2 |
| `trickWon` (vain `card: best`) | edellisen näkymän tikki (ilman viimeistä korttia) → voittajan avatar | vain voittokortti → avatar, tai yhteinen `won` jos voittaja on minä | **F5**, F1, F3 |
| `decision`, `chip`, `win`, `burn`, `lonePlayer`, `voidDeal`, `trump` | pulssi tai ei mitään | ei mitään | OK |

### 3.5 Casino (kasino)

| Tapahtuma | Web | iOS | Poikkeamat |
|---|---|---|---|
| Ensimmäinen jako | ei | ei | F6 |
| `newDeal` | pöydän kortit pakka → `table` | Sama | OK |
| `dealHand` | oma: pakka → käsi. Muut: kädenkoon kasvu (rinnakkain kaikille paikoille) | oma: pakka → käsi. Muille ei mitään | F7 |
| `trail` | kortti/avatar → `table` (pinon keskelle) | seat → `table` | Laskeutuu ruudukon keskelle, ei omaan paikkaansa (F16) |
| `build` | käsi → `build-p`, otetut tarkoista paikoista → `build-p` | seat → `build-p`, otetut `table`-keskeltä | F9 (iOS) |
| `buildIncrease` | → `build-${p}`, jota ei ole vielä olemassa, joten lento menee keskustaan | → `build-${onto}` (oikein), piilotus väärässä pinossa | F11 |
| `capture` | vaiheittainen: lyöty → keskusta, ryhmät tarkoista paikoista → keskusta, keräys → `taken-{unit}` ottajan paikan vieressä | Sama vaiheistus, mutta ryhmät `table`-keskeltä ja kortit näkymättömiä odotuksen ajan | F9, F3 (iOS). Kohde oikein (S7) |
| `sweepRest` | tarkat paikat → `taken` | `table`-keskusta → `taken` | F9 |
| `draw` (refillImmediately) | oma: pakka → käsi. Muut: kädenkoon kasvu | vain oma | F7 |
| `mokki` | banneri ottolentojen jälkeen | Sama | OK |
| `dealScore` | jaon yhteenvetopaneeli heti | Sama | F18 (epävarma) |

### 3.6 Laistocasino

Sama kuin Casino ilman rakennelmia: `newRound`, `dealHand`, `trail`, `capture`, `sweepRest`, `mokki`, `roundScore`. Poikkeamat ovat samat: F3, F6, F7, F9, F16 ja F18. Parikasinossa joukkueen pakka näkyy vain paikkojen 0/1 vieressä (F23, epävarma).

### 3.7 Risti-seiska

| Tapahtuma | Web | iOS | Poikkeamat |
|---|---|---|---|
| Jako | ei | ei | F6 |
| `play` | kortti/avatar → `row-{maa}` | seat → `row-{maa}` | Laskeutuu rivin keskelle (F16). F2 |
| `give`/`giveCard` | antaja → saaja (kuva osapuolille, muille selkä) | Sama (dedupe) | OK |
| `take`/`takeCard` | edellinen → ottaja | Sama | OK |
| `pass`, `pledge`, `ask`, `aceEnd`, `continue`, `win` | pulssi | ei | OK |

### 3.8 Seiskanvaihto

| Tapahtuma | Web | iOS | Poikkeamat |
|---|---|---|---|
| Jako | ei | ei | F6 |
| `play`/`seven` | kortti/avatar → `discard` | seat → `discard` | F2 |
| `draw`/`drawn` | oma: kuvat `stock` → käsi. Muut: selät | Sama | OK |
| `lappuPenalty` | selät `stock` → seat | Sama | OK |
| `reshuffle` | selät `discard` → `stock` | Sama | OK |
| `pass`, `lappu`, `reverse`, `finish` | pulssi | ei | OK |

## 4. Löydökset

Vakavuus: **korkea** = väärä kohde tai pelaaja, kortti katoaa, tai käyttäjän 22.10. sääntö puuttuu kokonaan. **Keski** = väärä lähtöpiste, puuttuva animaatio tai alustaero. **Matala** = kosmeettinen.

### 4.1 Varmat virheet

**F1. Tikin lopussa ei ole viivettä eikä kääntöä nurin**
- Peli ja alusta: Ristikontra, Marjapussi ja Ramina, molemmat alustat.
- Sijainti: `web/src/game/flights.ts:103-107,337-342,416-423,438-444`, `web/src/components/FlightLayer.tsx:23-29`, `ios/.../CardFlights.swift:130-141,261-265`.
- Kuvaus: tikin keräys alkaa 80 ms viimeisen kortin laskeutumisen jälkeen. Kortit lentävät kuvapuoli ylöspäin.
- Odotettu (S3/S4): viimeinen kortti näkyy, noin 0,6–0,8 s tauko, kortit kääntyvät nurin ja liukuvat voittajan/tiimin pakkaan.
- Vakavuus: korkea.
- Korjaus: vakio `TRICK_PAUSE` ja lentokenttä `flipToBack` (web `Flight`, iOS `CardFlight`). Keräystapahtuman (`trickWon`/`trick`) lentojen alkuun lisätään tauko ja käännös kuvapuolelta selkään.
- Testi: `deriveFlights([play(p3), trickWon(team 1)])` → jokaisen keräyslennon `delay` on vähintään viimeisen `play`-lennon loppu + `TRICK_PAUSE`, `flipToBack === true` ja `to = pile won1`. iOS:llä sama `FlightPlanner.flights`-testi.

**F2. Lyöjän kortit eivät näy hetken suurempina hänen paikallaan**
- Peli ja alusta: kaikki pelit, molemmat alustat.
- Sijainti: `flights.ts:279-293,333-336,357-358,389-391,413-414,435-436`, `CardFlights.swift:197-202`.
- Kuvaus: S2 on toteuttamatta. Haku (`suuremp|showcase|lastPlayed…`) ei löydä mitään. Tikkipino ja Paskahousun pino ovat rivejä, joista ei näe, kuka löi mitä.
- Odotettu: lyöjän paikan päällä (kohti pöydän keskustaa) kortti näkyy suurena noin 0,4–0,6 s, ja vasta sitten se liukuu pöytään. Tikkipelissä tikin kortit voivat jäädä lyöjien suuntaan.
- Vakavuus: korkea.
- Korjaus: uusi ankkuri `seatShow(p)` (paikan ja keskustan välissä) ja lentovaihe `showcase` (skaala noin 1,4, `linger`). `play` = kaksi lentoa: seat → `seatShow`, sitten `seatShow` → pino. Asetus pelikohtaisesti.
- Testi: `play` paikalta 1 → `flights[0].to = seatShow(1)`, `linger > 0`, `flights[1].from = seatShow(1)`, `to = pile trick`. Oma paikka: lähde on käsikortti.

**F3. iOS: jonossa odottava lento on näkymätön, vaikka näkymä on jo poistanut lähteen**
- Peli ja alusta: kaikki tikkipelit sekä Casino ja Laisto, iOS.
- Sijainti: `ios/.../FlightLayer.swift:150-152,155-159`.
- Kuvaus: kun 4. kortti lyödään, uusi näkymä tyhjentää tikkipinon heti. Kolme aiempaa korttia katoavat, 4. kortti lentää tyhjään pinoon, ja sitten kaikki 4 ilmestyvät pinon keskeltä ja lentävät pois. Täyttä tikkiä ei näe koskaan. Kasinon otossa otettavat pöytäkortit katoavat ja ilmestyvät uudelleen ryhmävaiheessa. Webissä tätä ei tapahdu, koska `fill: 'both'` näyttää kopion lähteessä.
- Odotettu (S5): ei hyppiviä lentoja. Tikki näkyy täytenä ennen keräystä.
- Vakavuus: korkea.
- Korjaus: (a) `FlyingCardView` näkyy lähteessä jo vaiheessa 0, jos `CardFlight.holdAtSource` on asetettu (keräys- ja ryhmälennot), tai mieluummin (b) jaettu `TrickHold`-logiikka `RevealHold`/`BurnHold`-mallin mukaan: tikkipino näytetään tapahtumaa edeltävänä + viimeinen kortti, kunnes keräyslennot alkavat.
- Testi: `TrickHold.make(events:[play, trickWon], knownTrick:[3 korttia])` → `cards.count == 4`, `release == keräyslennon delay`.

**F4. iOS Marjapussi 3 pelaajaa: tikki lentää väärän pelaajan pakkaan**
- Peli ja alusta: Marjapussi, iOS.
- Sijainti: `ios/.../CardFlights.swift:388-390`.
- Kuvaus: `trick`-tapahtumassa ei ole `team`-kenttää, joten `t = winner % 2`. Paikan 2 voittama tikki menee `taken0`-pinoon, joka on paikan 0 pakka. Web toimii oikein (`flights.ts:419`).
- Odotettu (S1): `taken{w}` 3 pelaajalla, `taken{w%2}` 4 pelaajalla.
- Vakavuus: korkea.
- Korjaus: `team ?? (c.numPlayers == 4 ? winner % 2 : winner)`. Vaihtoehtoisesti engine lisää `team`-kentän `trick`-tapahtumaan (`engine/src/games/marjapussi.ts:560`).
- Testi: `ctx("marjapussi", numPlayers: 3, piles: [trick, taken0, taken1, taken2])`, `trick(winner 2)` → `to == .pile("taken2")`.

**F5. Ramina: tikin keräys on vajaa, ja alustat lähettävät kortit eri paikkoihin**
- Peli ja alusta: Ramina, molemmat alustat (juuri enginessä).
- Sijainti: `engine/src/games/ramina.ts:507`, `web/src/game/flights.ts:438-444`, `ios/.../CardFlights.swift:265,391`.
- Kuvaus: `trickWon` sisältää vain `card: best`. Web lennättää edellisen näkymän tikin, josta viimeinen samassa erässä lyöty kortti puuttuu, joten viimeinen kortti katoaa. iOS lennättää vain voittokortin. Kohde on webissä aina voittajan avatar. iOS:llä kohde on avatar, mutta jos voittaja on katsoja itse, se on yhteinen `won`-pino.
- Odotettu (S1/S3): kaikki tikin kortit voittajan pakkaan samalla tavalla molemmilla alustoilla.
- Vakavuus: korkea.
- Korjaus: engine lisää `cards: trick` `trickWon`-tapahtumaan. Molemmat asiakkaat lennättävät kaikki kortit samaan kohteeseen (voittajan paikka, tai uusi pelaajakohtainen voittopino).
- Testi: web `deriveFlights(ramina, [play p2 'AS', trickWon p0 cards×4])` → 4 lentoa, kaikissa `to = seat 0`. iOS sama ja `to == .seat(0)` myös, kun `mySeat == 0`.

**F6. Aloitusjako ja uusinnan jako puuttuvat**
- Peli ja alusta: kaikki muut pelit kuin Paskahousu (Paskahousussa uusinta), molemmat alustat.
- Sijainti: `server/src/session.ts:102-107`, `web/src/game/flights.ts:496-513`, `web/src/game/useFlights.ts:107-109,127`, `ios/.../TableView.swift:176-179,359-371`.
- Kuvaus: `init` ei tuota tapahtumia. Aloitusjako on toteutettu vain Paskahousulle, ja silloinkin vain pöydän avauksessa. Uusinnassa (`table.rematch`) web näyttää vain muiden selkäkortit (`handGrowth`), iOS ei mitään.
- Odotettu (S6): jako animoidaan pakasta paikoille kaikissa peleissä.
- Vakavuus: keski.
- Korjaus: yleinen `initialDealFlights(view, game)` kaikille peleille (kädet ja pöydän alkukortit). Laukaisu, kun `seq` on 0 tai `seq` nollautuu.
- Testi: `initialDealFlights(view kasino 2p hand 4 + table 4)` → 4 korttia pakka → `table` ja 8 korttia pakka → seat, jaettuina kierroksittain.

**F7. iOS: muiden pelaajien kädenkasvu ei animoidu**
- Peli ja alusta: Casino, Laisto, Marjapussi ja Ramina, iOS.
- Sijainti: `ios/.../TableView.swift:203-219` (ei view-muutoskäsittelyä), `CardFlights.swift` (ei `handGrowth`-vastinetta).
- Kuvaus: `dealHand`, `hand` ja `draw` ovat yksityisiä tapahtumia, joten vastustajien kädet vain ilmestyvät. Webissä on `handGrowthFlights` (`flights.ts:519-531`).
- Odotettu (S6): jako ja nosto näkyvät myös vastustajille selkäpuolina.
- Vakavuus: keski.
- Korjaus: `FlightPlanner.handGrowth(prev:next:mySeat:explained:)` ja kutsu `onChange(of: base)`.
- Testi: `prev handCount [4,0]`, `next [4,4]`, `mySeat 0` → 4 lentoa pakka → `.seat(1)`, `card nil`.

**F8. Paskahousu: avoimesta pöytäkortista lyönti lähtee väärästä paikasta**
- Peli ja alusta: Paskahousu. Web: muiden pelaajien lyönnit. iOS: kaikki.
- Sijainti: `web/src/game/flights.ts:126-128,291`, `ios/.../CardFlights.swift:197-202`.
- Kuvaus: `playTable` tuottaa tavallisen `play`-tapahtuman. Webissä vastustajan lähde on avatar, vaikka kortti on hänen `table-p`-pinossaan. iOS käyttää aina käden keskustaa tai avataria.
- Odotettu (S1): kortti lähtee pelaajan omasta pöytäpinosta.
- Vakavuus: keski.
- Korjaus: jos kortti on edellisen näkymän pinossa `table-{p}`, lähde on `card(c, pile table-p)`. iOS tarvitsee edellisen näkymän pinot `FlightContext`iin.
- Testi: `prev table-1 = ['9H']`, `play p1 ['9H']`, `mySeat 0` → `from = card 9H / pile table-1` (web), `.pile("table-1")` (iOS).

**F9. iOS: otetut ja rakennelmaan siirtyvät pöytäkortit lähtevät pöydän keskeltä**
- Peli ja alusta: Casino ja Laisto, iOS.
- Sijainti: `ios/.../CardFlights.swift:211,219,314,328`.
- Kuvaus: capture-ryhmät, `build`-otetut ja `sweepRest` lähtevät kaikki `table`-pinon keskipisteestä. Oma lyöty kortti lähtee käden keskeltä. Webissä on tarkat korttiankkurit.
- Odotettu (S1/S7): jokainen kortti lähtee omasta paikastaan.
- Vakavuus: keski.
- Korjaus: `FlightEndpoint.card(Card, fallback:)` ja `flightAnchor("card:\(c)")` pöytä- ja käsikorteille.
- Testi: `capture take ['5H','5D']` → ryhmälentojen `from == .card(5H, .pile("table"))`.

**F10. Web: valepaskan epäilyssä paljastettuja kortteja ei näytetä**
- Peli ja alusta: Paskahousu (valepaska), web.
- Sijainti: `web/src/game/flights.ts:268-277` (rivi 274 palaa ilman lentoa).
- Kuvaus: `reveal` ilman `fromDeck`/`hidden`-kenttää ohitetaan, ja tilalle tulee vain pulssi. iOS näyttää kortit kuvapuoli ylöspäin pinon kohdalla (`CardFlights.swift:247-249`).
- Odotettu (S4/S6): paljastetut kortit näkyvät hetken, sitten nosto tai kaato.
- Vakavuus: keski.
- Korjaus: lento `pile` → `pile`, `linger` noin 1 s. Seuraavaa `pickUp`/`burn`-lentoa lykätään vastaavasti. iOS:lle sama `linger`.
- Testi: `[challenge, reveal{player 1, cards [7H,7S]}, pickUp p0 count 3]` → 2 kuvalentoa, `linger > 0`, ja `pickUp`-lentojen `delay` on vähintään paljastuksen loppu.

**F11. Casino: korotettu rakennelma lentää keskustaan (web)**
- Peli ja alusta: Casino. Web: väärä kohde. iOS: piilotus väärässä pinossa.
- Sijainti: `web/src/game/flights.ts:240-241`, `ios/.../CardFlights.swift:212-216`, `FlightLayer.swift:184-186`.
- Kuvaus: engine siirtää rakennelman omistuksen korottajalle (`kasino.ts:1083-1087`). Tapahtumahetkellä pino on vielä `build-{onto}`. Web käyttää `build-{p}`, jota ei ole, joten lento menee `.felt`-keskustaan. iOS käyttää `onto`-tunnistetta (oikea sijainti), mutta piilottaa kortin `build-onto`-pinossa, vaikka uusi näkymä näyttää sen `build-p`-pinossa. Kortti näkyy siis ennen laskeutumista.
- Odotettu: kortti lentää korotettavaan rakennelmaan.
- Vakavuus: keski (web), matala (iOS).
- Korjaus: kohde on `build-{onto}`, jos se on olemassa. Piilotus molempiin tunnisteisiin.
- Testi: `pileIds ['table','build-1']`, `buildIncrease p0 onto 1` → `to = pile build-1`.

**F12. Ramina: vaihdossa muiden pelaajien korvaavat nostot puuttuvat**
- Peli ja alusta: Ramina, molemmat alustat.
- Sijainti: `engine/src/games/ramina.ts:486-487`, `web/src/game/flights.ts:448-453`, `ios/.../CardFlights.swift:255-257`.
- Kuvaus: julkinen `exchange` lennättää kortit poistoon, mutta noston pakasta näkee vain nostaja itse. Kädenkoko pysyy samana, joten `handGrowth` ei laukea.
- Odotettu (S6): selkäkortit pakasta pelaajalle.
- Vakavuus: keski.
- Korjaus: engine lisää julkisen `drawCount`-tapahtuman (kuten ristikontra). Vaihtoehtoisesti asiakkaat johtavat noston `exchange.count`-arvosta miinus `takeTrump`.
- Testi: `[exchange p1 count 3]`, `mySeat 0` → 3 lentoa seat → `discards` ja 3 lentoa `stock` → seat 1.

**F13. Web Paskahousu: yli 12 kortin noston ylimenevät kortit lentävät pakasta**
- Peli ja alusta: Paskahousu, web.
- Sijainti: `web/src/game/flights.ts:85-86,314,117,526-528`.
- Kuvaus: `prevTail` rajaa lennot 12 korttiin, ja `intoSeat` laskee vain lennetyt. `handGrowth` täydentää loput selkinä pakasta.
- Odotettu: kaikki nostetut kortit tulevat pinosta.
- Vakavuus: matala.
- Korjaus: `pickUp` kirjaa `intoSeat[p] += n` (koko määrä).
- Testi: `pickUp count 20` → `intoSeat[p] == 20`. `handGrowthFlights` tällä selityksellä → `[]`.

**F14. Ristikontra: pakasta lyöty kortti ei käänny**
- Peli ja alusta: Ristikontra, molemmat alustat.
- Sijainti: `web/src/game/flights.ts:335`, `ios/.../CardFlights.swift:200-202`.
- Kuvaus: kortti lentää kuvapuoli ylöspäin suoraan pakasta.
- Odotettu (S1, kuten Paskahousun Kokeile pakasta): kortti kääntyy lennon aikana.
- Vakavuus: matala.
- Korjaus: `flip: true`, kun `fromDeck`.
- Testi: `play{fromDeck:true}` → `flip === true`, `from = deck`.

**F15. Marjapussin `deal_end` on luokittelematta (iOS)**
- Peli ja alusta: Marjapussi, iOS.
- Sijainti: `ios/.../CardFlights.swift:75-86`, `Tests/.../CardFlightsTests.swift:336`.
- Kuvaus: luokittelutesti käyttää kovakoodattua listaa, josta `deal_end` puuttuu. Testi ei siis huomaa uusia tapahtumatyyppejä.
- Vakavuus: matala.
- Korjaus: lisää `deal_end` `staticTypes`-joukkoon. Testin lista generoidaan enginen tapahtumista tai fixturesta.
- Testi: olemassa oleva luokittelutesti `deal_end`-tyypillä.

**F16. Kohde on pinon keskipiste eikä kortin lopullinen paikka**
- Peli ja alusta: tikki-, Casino-, Laisto- ja Risti-seiska-rivit, molemmat alustat.
- Sijainti: `web/src/game/useFlights.ts:188`, `ios/.../FlightLayer.swift:90-95`.
- Kuvaus: kortti laskeutuu rivin tai ruudukon keskelle. Kun piilotus päättyy, kortti hyppää omaan paikkaansa. Web mittaa kohteen tapahtumahetken (vanhasta) näkymästä.
- Vakavuus: matala.
- Korjaus: laske `toOffset` uuden pinon indeksin perusteella, tai mittaa kohde tarkkana korttina (`card:` uudesta näkymästä).
- Testi: `trail` → `to = card(c, pile table)`.

**F17. Määräpinot kasvavat ennen kuin kortit laskeutuvat**
- Peli ja alusta: kaikki pelit, molemmat alustat.
- Sijainti: `web/src/game/useFlights.ts:202-208`, `ios/.../FlightLayer.swift:179-192`.
- Kuvaus: piilotus koskee vain kortteja, joilla on identiteetti pinossa tai omassa kädessä. Ottopakan, `won`/`taken`-pinon paksuus, pakan määrä ja vastustajan viuhka päivittyvät heti, kun näkymä saapuu.
- Odotettu (S5): kohde ei muutu ennen laskeutumista.
- Vakavuus: matala.
- Korjaus: lentoon `pendingCount`/kohdepinon ja paikan "saapumatta"-laskuri. Näytetty määrä = määrä − saapumatta.
- Testi: `HiddenArrivals.make` palauttaa `counts["taken-1"] == 3`, kun 3 selkälentoa on kesken.

**F21. Paskahousu iOS: pinon nosto lentää selkäpuolina**
- Peli ja alusta: Paskahousu (ei valepaska), iOS.
- Sijainti: `ios/.../CardFlights.swift:231-233`.
- Kuvaus: pinon kortit näkyvät kuvapuoli ylöspäin, mutta nosto lentää selkinä. Web näyttää kuvat.
- Vakavuus: matala.
- Korjaus: kortit edellisestä tunnetusta pinosta (`knownPile`).
- Testi: `knownPile [5H,6S]`, `pickUp count 2` → kortit `[5H,6S]`.

**F24. Uuden jaon lähtöpiste vaihtelee pelien ja alustojen välillä**
- Peli ja alusta: Marjapussi ja Ramina, molemmat alustat.
- Sijainti: `web/src/game/flights.ts:424-426`, `ios/.../CardFlights.swift:228-230`.
- Kuvaus: web jakaa marjapussin kortit `center`-kohdasta (pakkaa ei ole) ja raminan `stock`-pinosta. iOS antaa vain yhden selkäkortin jokaiselle paikalle.
- Odotettu: yhtenäinen jako, myös kortit kierroksittain.
- Vakavuus: matala.
- Korjaus: osaksi F6:n yleistä jakologiikkaa.
- Testi: kuten F6.

### 4.2 Epävarmat epäilyt (vahvistettava ajossa)

**F18. Jaon yhteenveto avautuu kesken animaatioiden**
- Peli ja alusta: Casino ja Laisto, molemmat alustat.
- Sijainti: `web/src/components/TableScreen.tsx:552-555`, `ios/.../TableView.swift:215-219`.
- Kuvaus: paneeli avautuu heti `dealScore`/`roundScore`-tapahtumasta, vaikka viimeinen otto ja `sweepRest` lentävät vielä.
- SPEC: S8 koskee sanatarkasti pelin yhteenvetoa, mutta sama periaate sopii jaon yhteenvetoon.
- Vakavuus: keski.
- Korjaus: paneeli avataan vasta, kun jono on tyhjä + noin 1–3 s.
- Testi: logiikkafunktio `dealSummaryReadyAt(queueEnd)`.

**F19. iOS: suuri tapahtumaerä jätetään animoimatta**
- Peli ja alusta: kaikki pelit, iOS.
- Sijainti: `ios/.../CardFlights.swift:97-98`.
- Kuvaus: yli 24 tapahtuman erä hylätään kokonaan, ja 13–24 tapahtuman erästä vain 12 viimeistä animoidaan. Esimerkiksi jaon lopun ketju voi menettää ottolennon. Todennäköisesti harvinainen, ja tarkoituksellinen uudelleenyhdistyksen varalle.
- Vakavuus: matala.

**F20. Web: lentoja katoaa, kun jonossa on yli 80**
- Peli ja alusta: kaikki pelit, web.
- Sijainti: `web/src/game/useFlights.ts:217`.
- Kuvaus: `slice(-MAX_ACTIVE)` (80) pudottaa vanhimmat jonossa olevat lennot. Esimerkiksi monen ryhmän otto, jako ja kädenkasvu peräkkäin voivat ylittää rajan, jolloin osa korteista ei lennä eikä piilotus toimi.
- Vakavuus: matala.

**F22. Avatarin reaktio laukeaa ennen animaatiota**
- Peli ja alusta: web `trickWon`/`pickUp`, iOS `pickUp`.
- Sijainti: `web/src/game/reactions.ts:16-26`, `ios/.../AvatarReaction.swift:27`.
- Kuvaus: reaktio laukeaa heti tapahtumasta, ei vasta kun kortit ovat perillä. Lisäksi web reagoi tikin voittoon mutta iOS ei, joten alustat eroavat.
- Vakavuus: matala.

**F23. Parikasino: joukkueen pakka näkyy vain paikkojen 0/1 vieressä**
- Peli ja alusta: Casino ja Laisto parikasinona, molemmat alustat.
- Sijainti: `web/src/components/TableScreen.tsx:639-645`, `ios/.../TableView.swift:618-621`.
- Kuvaus: paikkojen 2/3 otot lentävät pöydän yli parin paikalle. SPEC sallii tiimin pakan, mutta 16.10. sääntö "omani oman käteni vieressä" on tulkinnanvarainen.
- Vakavuus: matala.

**F25. Web: odottava lentokopio on eri kokoinen kuin pinon kortti**
- Peli ja alusta: kaikki pelit, web.
- Sijainti: `web/src/components/FlightLayer.tsx:5-6`.
- Kuvaus: lentokopio on aina 46 px leveä, joten tikin ja pöydän kortit "pienenevät" heti näkymän päivittyessä. Pieni hyppy.
- Vakavuus: matala.

## 5. Työpaketit (eivät koske samoihin tiedostoihin)

1. **Engine/jaettu (A):** `engine/src/games/ramina.ts` (F5: `trickWon.cards`, F12: julkinen `drawCount`) ja `engine/src/games/marjapussi.ts` (F4: `team` `trick`-tapahtumaan). Lisäksi enginen testit. Tämä tehdään ensin, koska B ja C hyödyntävät uusia kenttiä. Molemmat asiakkaat on silti korjattava toimimaan myös ilman kenttiä (vanhat replayt).
2. **Web-lentologiikka (B):** `web/src/game/flights.ts` ja `web/test/*flights*`. Sisältö: F1 (tikin tauko ja käännös, `Flight.flipToBack`), F2 (showcase-vaihe), F5, F8, F10, F11, F12, F13, F14, F6/F24 (yleinen `initialDealFlights`) ja F16 (`toOffset`).
3. **Web-esitys (C):** `web/src/game/useFlights.ts`, `web/src/components/FlightLayer.tsx`, `TableScreen.tsx` ja CSS. Sisältö: flipToBack- ja showcase-renderöinti, rematch-jaon laukaisu (F6), määräpinojen saapumislaskuri (F17), jaon yhteenvedon viive (F18) ja F20.
   - B ja C jakavat vain `Flight`-tyypin. Sovi kentät (`flipToBack`, `showcase`, `seatShow`-ankkuri) etukäteen tai tee B ensin.
4. **iOS-lentologiikka (D):** `ios/.../CardFlights.swift` ja `Tests/.../CardFlightsTests.swift`. Sisältö: F1, F2, F4, F5, F9 (`.card`-endpoint), F10, F12, F14, F15, F19, F21, F24, sekä `handGrowth`-funktio (F7) ja yleinen `initialDealBatch` (F6).
5. **iOS-esitys (E):** `ios/.../FlightLayer.swift`, uusi `TrickHold.swift` ja `TableView.swift` (sekä `CardViews.swift` korttiankkureita varten). Sisältö: F3 (TrickHold tai holdAtSource), F7-kutsu, F6 rematch-laukaisu, F17 laskuri, F18 viive ja F9-ankkurit (`flightAnchor("card:")`).
   - D ja E jakavat `CardFlight`/`FlightEndpoint`-tyypit. Sovi ensin, tai tee D ensin.

Yksikkötestit kirjoitetaan puhtaisiin funktioihin. Webissä `deriveFlights`, `handGrowthFlights` ja `initialDealFlights`, iOS:llä `FlightPlanner.flights`, `TrickHold.make` ja `HiddenArrivals.make`. Kustakin testataan lähtö- ja loppupiste (`from`/`to`), paikka (`seat`/`taken{n}`/`won{team}`), viive (`delay` suhteessa edellisen tapahtuman loppuun) ja kääntöliput.
