# Animaatiojono ja bottien tahti (suunnitelma 22.10.2026)

Korjaa PROGRESS.md:n "Seuraavaksi"-osion bugit (22.10. klo 15:49–16:01):

- **Korkea prioriteetti (16:01):** kun kaksi bottia pelaa Paskahousua peräkkäin, animaatiot menevät ristiin, kortit lentelevät sinne tänne ja kaikki tapahtuu kerralla.
- 15:58: lyöty kortti laskeutuu pinoon, katoaa hetkeksi ja ilmestyy takaisin (välähdys). Laajennukset 15:59: kortit katoilevat pöydästä ja omasta kädestä.
- 15:50: ässä kaatoi pinon ennen kuin se oli laskeutunut.
- 14:39: nostokortti näkyi pakan päällä ennen kaatoa.

Kaatoanimaation vaiheet on kuvattu erikseen tiedostossa `docs/kaatoanimaatiot.md`. Se kytkeytyy tämän dokumentin jonoon (luku 3.6).

Vain suunnitelma. Koodia ei ole muutettu. Viitteet ovat muodossa `tiedosto:rivi` (HEAD f0c336c).

---

## 1. Juurisyyt (nykykoodi)

Kaikilla oireilla on sama perussyy. **Asiakas näyttää aina uusimman palvelintilan heti, ja vain lennot viivästetään jonoon.** Animaatio on siis tilan päälle liimattu kerros, ei tilan etenemistapa. Kun siirtoja tulee nopeammin kuin animaatiot ehtivät valmistua (botti 1–2 s, kaato noin 3 s), kerros ja tila eroavat toisistaan.

### 1.1 Palvelin: bottien tahti ei tunne animaatioita

- `server/src/tables.ts:812-834` `scheduleBots`: botti siirtää ajassa `botDelayMs + Math.random() * botDelayJitterMs`, oletuksena 1000 + 0…1000 ms (`server/src/app.ts:124-125`). Ajastus lasketaan `game.view`-viestin lähetyksestä, eikä se huomioi edellisen siirron animaatiota.
  - Ajastin on `setTimeout` eikä injektoitava `this.o.clock`, joten tahtia ei voi testata ManualClockilla.
  - `Math.random` ei ole deterministinen.
- Paskahousun kaatoketju `play` + `burn` + `draw` kestää webissä noin 0,6 + 2,15 + 0,5 + porrastukset ≈ 3,3 s, ja vastustajan showcase pidentää sitä vielä. Seuraava botti siirtää siis jo 1–2 s kohdalla, kesken edellisen animaation.
- `server/src/forcedmove.ts:22-55` `estimateAnimationMs` arvioi vain viimeisimmän siirron tapahtumat, eikä se huomioi jonossa jo olevaa. Kaadon arvio 1170 ms on noin puolet todellisesta. `tables.ts:924-944` (pakkosiirto) ja `tables.ts:891-909` (valepaskan automaattihyväksyntä, 4000 ms) eivät tiedä toisistaan eivätkä botista.

### 1.2 Web: tila hyppää uusimpaan, ja lennot ja pidätykset ovat globaaleja

- `web/src/state/reducer.ts:127-141`: `game.view` korvaa `session.view`:n heti. `:142-145`: `game.event` lisätään listaan.
  - **React niputtaa** saman tikin aikana tulleet viestit. Jos kaksi siirtoa (event + view + event + view) saapuu peräkkäin, `useFlights`in `useLayoutEffect` (`web/src/game/useFlights.ts:173-365`) näkee vain viimeisen näkymän. Välitila katoaa, ja kahden siirron lennot johdetaan yhdellä kertaa ("kaikki kerralla").
- `web/src/components/TableScreen.tsx:439-443, 450, 454-457, 480`: käsi, paikat, pinot, siirtonapit ja vuoro renderöidään uusimmasta näkymästä.
  - Oma käsi menettää lyödyn kortin heti, vaikka kortin lento odottaa jonossa edellisten takana. Kortti siis katoaa kädestä ja lentää myöhemmin tyhjästä (PROGRESS 15:59 "omasta kädestä").
- `useFlights.ts:213, 304, 339`: `queueUntil` viivästää vain lentoja. Lähtöpiste mitataan edellisen viestin hetken DOMista (`before` = `prevRects`, `useFlights.ts:176-178, 289`), eikä lennon alkuhetkestä. Jonossa olevan lennon lähde on siis väärä ("kortit lentelevät sinne tänne").
- `useFlights.ts:214-271`: kaadon, paljastuksen ja noston pidätykset (`burnPile`, `burn`, `reveal`, `removedBefore`) ovat **yksiarvoisia tiloja**. Seuraava viesti ylikirjoittaa ne, ja niiden ajastimet (`burnTimer`, `revealTimer`, `removedTimer`) ovat riippumattomia jonosta. Toinen kaato tai nosto kahden sekunnin sisällä sotkee pinon.
- `TableScreen.tsx:671`: neljä samaa -napit odottavat ehtoa `flights.length === 0`. Tämä on paikkaus, joka kuuluu jonon tyhjentymiselle.

### 1.3 Web: välähdykset

1. **Pinon React-avain on indeksi:** `TableScreen.tsx:188` `key={`${c}#${i}`}`, kun `shown = pile.cards.slice(-THROW_VISIBLE)` (`:172`). Kun pinossa on yli 5 korttia, jokainen uusi kortti siirtää kaikkien näkyvien korttien indeksiä. Kaikki pinon kortit siis puretaan ja luodaan uudelleen joka lyönnissä. Sama tapahtuu, kun pidätys (`heldBurn`/`reveal`, `:720-730`) vaihtaa korttilistan.
2. **Lentokopio häivytetään ennen luovutusta:** `web/src/components/FlightLayer.tsx:46-48` lisää viimeiseksi avainkehykseksi `opacity: 0` (90 % → 100 %). Lisäksi `fill: 'both'` pitää kopion näkymättömänä, kunnes `done` poistaa sen ja piilotus (`hidden`) purkautuu seuraavassa renderöinnissä. Kohdekortti on piilossa ja kopio näkymätön samaan aikaan, joten kortti "katoaa hetkeksi ja ilmestyy takaisin" (PROGRESS 15:58).
3. **Piilotus kortin koodilla:** `useFlights.ts:307-313, 374-383` ja `TableScreen.tsx:884`. Kahdella pakalla (Paskahousun `twoDecks`) samaa koodia olevat kortit piiloutuvat molemmat.
4. **Heiton asento riippuu absoluuttisesta indeksistä** (`pileThrows(shown, first)`, `web/src/game/throw.ts:101-106`). Kun pidätys vaihtaa pinon pituutta (kaatoa edeltävä vs. uusi pino), asento hyppää.

### 1.4 iOS: sama malli kuin webissä

- `ios/KorttipeliKit/Sources/KorttipeliUI/AppModel.swift:329-345`: `session.view` ja `events` päivitetään heti. `TableView.swift:121` `base = session.view?.base` renderöi kaiken uusimmasta.
- `TableView.swift:286-311`: `.onChange(of: session.eventCount)` niputtaa (SwiftUI yhdistää muutokset). Jos kaksi viestiä tulee samassa ajossa, ne käsitellään yhtenä eränä.
- `TableView.swift:425-452` `startBurnHold`: `burnHold` asetetaan heti tapahtuman saapuessa, eikä vasta kun jono ehtii siihen. Arvo on yksi, ja se ylikirjoitetaan.
- `TableView.swift:477-492` `enqueue` lykkää vain lentoja (`flightQueueEnd`). Lähtöpiste lukitaan lennon alussa nykyisestä (uusimmasta) asettelusta (`FlightLayer.swift:155-159`, `FlightRects` 0,4 s muisti).
- `TableView.swift:495-516` `startPileHolds` ja `:804-813` muodostavat ketjun `TrickHold.displayed(RevealHold.displayed(BurnLogic.displayed(...)))`. Kolme toisistaan riippumatonta pidätystä on ajastettu Taskeilla.
- **Välähdys:** `FlightLayer.swift:194` `.opacity(phase == 1 || phase == 2 ? 1 : 0)`. Vaiheessa 3 kopio katoaa samalla hetkellä, kun `onLand` vasta merkitsee laskeutumisen (`TableView.swift:248`). `HiddenArrivals` purkautuu seuraavassa transaktiossa, joten näkyviin jää aukko.
  - Lisäksi `CardViews.swift:235` lisää pinokortille insertion-transition `.scale(1.35).combined(with: .opacity)`.
  - Lentokortin koko on kiinteä 34 pt, ja loppuskaala on `endScale ?? 0.8` (`FlightLayer.swift:146, 191`).
  - Laskeutumiskulma lasketaan kortinleveydellä 60 (`TableView.swift:1013`), ei pinon todellisella leveydellä. Kopio ja pinon kortti eivät siis ole samassa asennossa.
- **Poistopino näkyy yhä** (`TableView.swift:809-813`, web `TableScreen.tsx:749-755, 813-816`), vaikka käyttäjä päätti 22.10. klo 15:59, ettei sitä näytetä.

---

## 2. Tavoitemalli

1. **Palvelin on totuus** ja lähettää tilat yhtä nopeasti kuin ennenkin (ihmisten siirrot heti). **Botit, pakkosiirrot ja automaattiset siirrot** odottavat edellisten siirtojen arvioidun animaatioajan ja sen päälle miettimistauon (luku 4).
2. **Asiakas puskuroi** jokaisen siirron omaksi vaiheekseen (`Step`) ja **näyttää vaiheen kerrallaan**. Näytetty tila etenee vasta, kun edellinen vaihe on kokonaan valmis (luku 3).
3. **Yhteinen kestomalli** (`shared/protocol`) kertoo, kauanko kukin vaihe kestää. Palvelin ajastaa sen mukaan, ja asiakkaiden todellisen keston pitää pysyä arvion alla (testivektorit, luku 5).

Kun palvelin tahdittaa oikein, asiakkaan jono on tavallisesti 0–1 vaihetta pitkä. Jono on silti pakollinen, koska ihminen voi siirtää nopeasti, verkko voi niputtaa viestejä ja hitaampi laite voi jäädä jälkeen.

---

## 3. Asiakkaan animaatiojono (web ja iOS, sama malli)

### 3.1 Käsitteet

| Käsite | Määritelmä |
|---|---|
| `Step` | `{ seq, events, view, turn }` on yksi palvelimen siirto: saman `seq`:n `game.event` (0–1 viestiä, tapahtumat suodatettuina katsojan mukaan) ja sitä seuraava `game.view` (`server/src/session.ts:341-361` lähettää aina tässä järjestyksessä, `seq` on sama). Näkymä ilman tapahtumia on myös vaihe (esim. yksityinen jako, `handGrowth`). |
| **Uusin tila** (`latest`) | Viimeisin vastaanotettu `Step`. Sitä käytetään vain siirron lähettämiseen (`seq`) ja palvelinvertailuun. Sitä **ei renderöidä**, ennen kuin jono saavuttaa sen. |
| **Näytetty vaihe** (`displayed`) | Viimeinen vaihe, jonka animaatio on valmis. Pöytä renderöidään tästä, kun jono on levossa. |
| **Käynnissä oleva vaihe** (`current`) | Vaihe, jonka aikajana on käynnissä. Renderöinti = `frame(displayed.view, current, t)` (3.3). |
| **Saapuneet** (`inbox`) | Vastaanotetut vaiheet, joiden `seq` > `current?.seq ?? displayed.seq`. Ne ovat FIFO-järjestyksessä. |
| **Aikajana** (`Timeline`) | Vaiheen alivaiheet absoluuttisine aikoineen vaiheen alusta: lennot (`ActiveFlight`), tauot (showcase, tikin tauko, paljastus) ja kaatosarja (kaatoanimaatiot.md). `endMs` = viimeisen alivaiheen loppu + `STEP_GAP_MS`. |

**Inbox asuu tilasäiliössä, ei näkymäkomponentissa.** Webissä se on reducerissa ja iOS:llä AppModelissa. Silloin niputus ei voi hävittää välitiloja (1.2 ja 1.4).

### 3.2 Saapuvan viestin käsittely (puhdas funktio `classify`)

`game.event{seq: N}` tallennetaan puskuriin `pendingEvents[N]`. `game.view{seq: N}` luokitellaan seuraavasti (`L` = `latest.seq`):

| Tilanne | Toiminto |
|---|---|
| `N === L + 1` | Uusi vaihe `{ seq: N, events: pendingEvents[N] ?? [], view, turn }` lisätään inboxiin. Puskuri tyhjennetään. |
| `N === L` (sama tila uudelleen: `game.resync`, `table.state`-jälkeinen näkymä, vuorotiedon päivitys) | `latest.view` ja `latest.turn` korvataan. Jos jono on levossa, myös `displayed` korvataan. Ei animaatiota. |
| `N > L + 1`, `N < L` tai ensimmäinen näkymä (pöydän avaus, uudelleenyhdistys, katsojaksi liittyminen) | **Pikakelaus** (3.7). |
| `N === 0 && L > 0` (`table.rematch`) | Pikakelaus ja sen jälkeen aloitusjakovaihe (nykyinen `dealKind` → `'initial'`, `useFlights.ts:70-83`). |

`game.over` tallennetaan heti `latest.result`iin. Tulos näytetään vasta, kun jono on levossa ja sen jälkeen on kulunut 3 s (nykyinen sääntö `TableScreen.tsx:559-563`, iOS `TableView.swift:576-579`). Chat, lobby ja `table.state` eivät kulje jonon kautta.

### 3.3 Vaiheen ajo ja näytetyn kehyksen muodostus

Jono käynnistää seuraavan vaiheen vain, kun `current === null` ja inbox ei ole tyhjä.

1. **Lähtöpisteiden mittaus:** ennen vaiheen vaihtoa mitataan nykyinen DOM tai ankkurit, jotka siis näyttävät `displayed`-kehyksen (`snapshotRects`, `web/src/game/flightDom.ts`; iOS `FlightAnchorKey`). Tämä on se kehys, jonka käyttäjä näkee. Lähteet ovat siksi aina oikeat.
2. **Aikajanan johtaminen:** `deriveFlights(step.events, ctx{ prev: displayed.view })` (`web/src/game/flights.ts`; iOS `FlightPlanner.batch`) lisättynä kaatosarjalla, paljastuksilla ja tikin tauoilla. Kaikki ajat ovat suhteessa vaiheen alkuun. Jonon viivettä (`queueUntil`/`flightQueueEnd`) ei enää ole.
3. **Kehys hetkellä t** (`composeFrame(prev, next, timeline, t)`, puhdas funktio molemmilla alustoilla):
   - Pohja on `next = step.view`.
   - **Saapuvat kortit** (lento kohteeseen Z, ei vielä laskeutunut): kortti on Z:ssa tilaa varaavana mutta piilossa (`visibility: hidden` / `opacity 0`). Z:n määrä (pakan paksuus, vastustajan viuhka, ottopakka) on `next` miinus laskeutumattomat.
   - **Lähtevät kortit** (lento lähteestä S, ei vielä alkanut): kortti näkyy S:ssä edellisessä paikassaan ja asennossaan. S:n määrä on `next` plus lähtemättömät. Tämä korvaa nykyiset pidätykset `burnPile`, `reveal`, `pickUpHold`, `removedBefore`, `pending` ja `hidden` (web `useFlights.ts:115-127`, `burn.ts`, `reveal.ts`) sekä iOS:n `BurnLogic.displayed`, `RevealHold.displayed`, `TrickHold.displayed` ja `HiddenArrivals`.
   - **Korttien identiteetti:** `uid = koodi#n`, jossa n = esiintymä vyöhykkeellä (`uniqueIds`, `web/src/game/moves.ts:142`; iOS `TableLayout.uniqueIDs`). Saapuvat ja lähtevät kortit lasketaan **multijoukkoerotuksena** `prev` → `next` vyöhykkeittäin (käsi, pino-id, `seat:N`). Piilotus kohdistuu uid:hen, ei koodiin (korjaa 1.3 kohdan 3).
   - **Vuoro, siirtonapit, vuoroaika ja neljä samaa -valinta** tulevat vaiheesta `displayed`, ja ne vaihtuvat vasta vaiheen lopussa. Vuoronvaihto on siis aina viimeinen asia.
   - Avatarin reaktio (F22) laukeaa sen alivaiheen lopussa, jossa reagoitava kortti laskeutuu (ei enää `settleIn()`, `TableScreen.tsx:528`).
4. **Vaiheen loppu:** kun `t >= timeline.endMs`, asetetaan `displayed = current` ja `current = null`, ja seuraava vaihe aloitetaan.

### 3.4 Lentokopion luovutus pinon korttiin (välähdyksen korjaus)

Sääntö: **kopio ja kohdekortti ovat lopussa samassa paikassa, samassa kierrossa ja samassa koossa. Kohde tulee näkyviin ensin ja kopio poistuu vasta sen jälkeen.**

- Kohde mitataan `next`-kehyksen piirron jälkeen tarkkana korttina: web `card:<uid>` sisältäen `data-rot`in (nykyinen `retarget`, `useFlights.ts:330-337`), iOS `flightAnchor("card:<uid>")` heiton jälkeen (`CardViews.swift:227-232`). Leveys on kohdekortin todellinen leveys (F25: `FlightLayer.tsx:5-6`, `flightSize`). iOS:llä loppuskaala = kohteen leveys / 34, ja kulma on pinon `ThrowPose.degrees` oikealla `cardWidth`illä (`TableView.swift:1013` korjataan).
- **Web:** viimeinen avainkehys on `opacity: 1` kohteessa (poistetaan `FlightLayer.tsx:46-48`:n `opacity: 0`). `onfinish` merkitsee lennon laskeutuneeksi (`landed: Set<id>`), jolloin kohteen piilotus purkautuu. Kopio poistetaan vasta kahden `requestAnimationFrame`-kutsun jälkeen. Pinon kortin avain on `uid` (`TableScreen.tsx:188` korjataan).
- **iOS:** vaiheessa 3 kopio pysyy näkyvissä (`opacity 1`, `FlightLayer.swift:194`). `onLand` päivittää laskeutuneet `withTransaction(Transaction(animation: nil))` -kutsussa, ja kopio poistuu vasta vaiheen lopussa. Pinon korteilta poistetaan insertion-transition (`CardViews.swift:235`), koska kortti tulee näkyviin vain luovutuksessa.
- Kun kopio on päällekkäin samassa asennossa olevan kortin kanssa, kahden kuvan päällekkäisyys ei näy. Aukko taas näkyy aina.

### 3.5 Omat siirrot

- **Ei optimistista päivitystä.** Siirto lähetetään, ja oma lyönti animoidaan, kun palvelimen vaihe saapuu (yleensä alle 100 ms). Peruutuslogiikkaa ei tarvita, eikä tila voi erota palvelimen tilasta.
- Valittu kortti saa lähetyksen ajaksi tilan "lähetetty" (nostettu, nappi pois käytöstä). Hylkäys palauttaa sen ennalleen (nykyinen hylkäysanimaatio).
- **Syötteen portti:** `canAct` vaatii, että jono on levossa ja `displayed.seq === latest.seq` (web `TableScreen.tsx:456-457`, iOS `myTurn`). Pelaaja ei voi lyödä tilaan, jota hän ei ole vielä nähnyt, ja `stale_move` jää pois.

### 3.6 Kaato ja muut moniosaiset vaiheet

Vaiheen aikajanan johtaminen (`deriveFlights` + `planBurn`, ks. `docs/kaatoanimaatiot.md` luku 3) tuottaa alivaiheet järjestyksessä:

1. Lyönnin lento ja laskeutuminen
2. Kaatoyhdistelmän tauko
3. Kokoaminen
4. Kääntö
5. Liuku pöydän ulkopuolelle
6. Nosto pakasta
7. Vaiheen loppu, jolloin vuoro vaihtuu

Koska seuraava vaihe ei ala ennen `endMs`:ää, kaato ei voi koskaan alkaa ennen kuin lyöty kortti on laskeutunut, eikä nostokortti näy ennen kaatoa (bugit 15:50 ja 14:39). Kaadon `BurnStack`-sprite piirretään lentokerroksessa, ja se on osa vaiheen aikajanaa.

### 3.7 Pikakelaus (uudelleenyhdistys, aukko, tausta)

- Pikakelauksessa jono, inbox ja puskurit tyhjennetään, ja `displayed = latest`. Lentoja, kaatosarjaa ja reaktioita ei ajeta. Kaato-banneri ja ääni ohitetaan.
- Pikakelaus laukeaa:
  - kun `seq`-sarjassa on aukko (3.2)
  - kun ensimmäinen näkymä saapuu
  - kun inboxin pituus on vähintään `MAX_BACKLOG_STEPS` (12)
  - webissä, kun `document.visibilityState` muuttuu takaisin näkyväksi, ja iOS:llä, kun `scenePhase` muuttuu takaisin tilaan `.active`, jos inboxissa on yli 1 vaihe. Taustalla ajastimet hidastuvat, eikä animaatioita kannata kuroa kiinni.
- Jos jono on levossa ja näytetty tila on uusin, pikakelaus ei näy mitenkään.

### 3.8 Ruuhka (burst) ja jonon enimmäispituus

| Inboxissa vaiheita | Toiminta |
|---|---|
| 0–2 | Normaali tahti |
| 3–11 tai inboxin arvioitu kesto yli 6 s | **Kiritila:** lentojen ja taukojen kesto × 0,5 (alaraja 120 ms per lento, showcasen pysähdys alaraja 200 ms). Järjestys ja vaiheistus säilyvät. Kiritila päättyy, kun inboxissa on enintään 1 vaihe. |
| 12 tai enemmän | Pikakelaus (3.7) |

Kun palvelin tahdittaa oikein, kiritila toteutuu vain ihmisen ja verkon ruuhkissa. Kiritilan kerroin ja raja-arvot ovat `ANIM`-vakioita (luku 5).

### 3.9 Reduce Motion

- Järjestys, jono ja vaiheiden rajat säilyvät. Vain kestot lyhenevät, ja liikkeet korvataan häivytyksillä (SPEC §10 "Reduce Motion": lyöty kortti näkyy hetken suurena, ja pysähdys säilyy).
- Vaiheen aikajana johdetaan samasta suunnitelmasta `reduced`-kestoilla (`ANIM.reduced`, luku 5). Lento = 120 ms:n ristihäivytys lähteestä kohteeseen. Showcase = kortti näkyy suurena paikallaan `showHoldMs` ajan. Kaatosarja on kuvattu tiedostossa kaatoanimaatiot.md.
- Nykyinen tapa, jossa lennot suodatetaan pois (`useFlights.ts:272-285`, iOS `reducedMotionTypes` `CardFlights.swift:143`), korvataan. Kehyksen muodostus (3.3) toimii samoin, joten kortti ei hyppää kohteeseen ennen vaiheen alkua.
- Palvelin ajastaa aina normaaleilla kestoilla. Reduce Motion -asiakas valmistuu aikaisemmin ja odottaa levossa.

### 3.10 Muutettavat koodipolut

**Web**

| Paikka | Nyt | Muutos |
|---|---|---|
| `web/src/state/reducer.ts:16-34, 127-145` | `view`/`events` korvataan heti | `TableSession` saa kentät `pendingEvents: Record<number, GameEvent[]>`, `inbox: Step[]` ja `latest: Step`. `view` säilyy uusimpana vain lähetystä varten. Luokittelu (3.2) tehdään puhtaalla funktiolla `stepQueue.ts`:ssä. |
| `web/src/game/stepQueue.ts` (uusi) | – | Puhtaat funktiot `classify`, `enqueue`, `startNext`, `finish`, `backlogMode` ja `fastForward`. |
| `web/src/game/frame.ts` (uusi) | `burn.ts`/`reveal.ts`-pidätykset, `pendingArrivals`, `shownCount` | `composeFrame(prev, next, timeline, t)` (3.3) |
| `web/src/game/useStepPlayer.ts` (uusi) | `useFlights` + `TableScreen` hoitavat ajoituksen | Vaiheen ajo, aikajana, laskeutumiset, luovutus (3.4), kiritila, pikakelaus ja `visibilitychange`. Palauttaa `{ displayed, frame, flights, idle, banners }`. |
| `web/src/game/useFlights.ts:173-365` | Johtaa lennot jokaisesta viestimuutoksesta, `queueUntil` ja yksiarvoiset pidätykset | Tilalle puhdas `buildTimeline(prev, step, rects)`. Pidätyslogiikka (`:214-271`) poistetaan ja korvataan kehyksellä ja `planBurn`illa. `MAX_ACTIVE`-leikkaus (`:20, 62`) poistetaan. |
| `web/src/components/TableScreen.tsx:439-457, 480, 515-563, 671, 717-730, 749-755, 790-818, 884` | Renderöi `session.view`:stä ja liimaa pidätykset päälle | Renderöi `displayed`/`frame`-kehyksestä. `canAct` portitetaan (3.5). `throwSeats` lasketaan näytetyn tilan tapahtumista. Poistopinon renderöinti poistetaan pelin ajalta (tarkastelu pelin jälkeen säilyy napin takana). Pinon avain = uid (`:188`). |
| `web/src/components/FlightLayer.tsx:44-50, 69` | Häivytys 0:aan, `done` heti | Loppukehys `opacity 1`, `landed` ja poisto kahden rAF:n jälkeen (3.4). |

**iOS**

| Paikka | Nyt | Muutos |
|---|---|---|
| `KorttipeliUI/AppModel.swift:329-345` ja `TableSession.swift` | `session.view`/`events` korvataan heti | `pendingEvents`, `inbox` ja `latest` kuten webissä. Luokittelu tehdään puhtaalla `StepQueue.classify`-funktiolla. |
| `KorttipeliUI/StepQueue.swift` (uusi) | – | Sama malli kuin webin `stepQueue.ts`. Testit `Tests/KorttipeliUITests/StepQueueTests.swift`. |
| `KorttipeliUI/FrameComposer.swift` (uusi) | `BurnLogic.displayed`, `RevealHold.displayed`, `TrickHold.displayed`, `HiddenArrivals` | `FrameComposer.frame(prev:next:timeline:t:)` |
| `KorttipeliUI/TableView.swift:121, 232-311, 425-557, 804-813, 992-1013` | `base` on uusin, `onChange(eventCount)`, `startBurnHold`, `enqueue`, `startPileHolds` | `displayedStep` ja `currentStep` tiloina. Vaiheen ajo (yksi `Task` per vaihe, injektoitava kello testejä varten). Poistopinon renderöinti pois (`:809-813`). `landingDegrees` oikealla leveydellä. |
| `KorttipeliUI/FlightLayer.swift:146, 190-209` | Vaiheessa 3 `opacity 0`, `endScale` 0,8 | Luovutus kuten luvussa 3.4 |
| `KorttipeliUI/CardViews.swift:219-240` | insertion-transition | Transition pois, piilotus uid:llä |
| `KorttipeliUI/CardFlights.swift:96-144` | `maxEvents` 30 / `maxEventBatch` 60 pudottaa eriä (F19), vakiot omina arvoinaan | Erä = yksi vaihe. Vakiot tulevat `AnimTiming`ista (KorttipeliCore). |
| `KorttipeliUI/TrickHold.swift`, `RevealHold.swift`, `BurnHold.swift` | Erilliset pidätykset | Logiikka korvataan `FrameComposer`illa ja `BurnPlan`illa (kaatoanimaatiot.md). Tiedostot poistetaan tai supistetaan. |

### 3.11 DEV-tarkistus: käsi vs. palvelin (bugi 15:59)

Tarkistus on käytössä vain kehityksessä: web `import.meta.env.DEV`, iOS `#if DEBUG`, palvelin `KP_DEV_CHECKS=1` (estetty, kun `NODE_ENV=production`).

1. **Vaiheen lopussa** (asiakas) verrataan renderöityä kättä näytetyn vaiheen käteen:
   - Web lukee `.hand-card[data-card-id]` ne elementit, joilla ei ole `visibility: hidden`. iOS käyttää `hand`-listaa, josta on vähennetty piilotetut.
   - Odotusarvo on `displayed.view.players[mySeat].hand` lajiteltuna samalla funktiolla (`sortHandRedTwos`/`sortHandBySuit`, iOS `HandGroups`).
   - Lisäksi tarkistetaan, että kunkin paikan näytetty `handCount` ja pinojen `count` vastaavat näkymää.
2. **Levossa** (jono tyhjä) varmistetaan `displayed.seq === latest.seq` ja `displayed.view` deep-equal `latest.view`.
3. **Palvelinvertailu:** levossa asiakas lähettää `{ type: 'dev.check', tableId, seq, hand }`. Palvelin vertaa sitä `state.hands[seat]`iin, jos `seq === session.seq`. Erosta palvelin kirjaa `logger.warn('[KP-DEV] hand mismatch', { tableId, seat, seq, client, server })` ja vastaa `dev.checkResult`-viestillä.
4. **Orpopiilotus:** jos kehyksessä on piilotettu kortti, jolla ei ole käynnissä olevaa tai jonossa olevaa lentoa, tai jos lento laskeutuu kohteeseen, jota ei ole DOMissa, kirjataan `[KP-DEV] orphan-hidden` / `missing-target`. Tämä paljastaa välähdysten juurisyyt.
5. Kaikki poikkeamat kirjataan: web `console.warn('[KP-DEV] …', payload)`, iOS `Logger(subsystem: "fi.korttipeli", category: "devcheck")`. Testit ajavat tarkistuksen päällä, ja poikkeama kaataa testin (`devCheck.strict = true`).

---

## 4. Palvelimen bottitahti

### 4.1 Malli

Jokaisella pöydällä on `rec.animBusyUntil` (ms, `this.o.clock`). Se on palvelimen malli asiakkaan jonon loppuhetkestä.

```
commit(events):   busy = max(busy, now) + estimateStepMs(events, ctx)   // ctx = { game, numPlayers }
botti:            at = busy + think(tableId, seq, seat)                  // 600–1400 ms
pakkosiirto:      at = busy + FORCED_MOVE_DELAY_MS (1500)
autoMove-vihje:   at = busy + hint.delayMs (valepaskan hyväksyntä 4000)
epäilevä botti:   at = busy + think(...)     // epäilyikkuna aukeaa kun lyönti on näkynyt
```

- **Ihmisten siirtoja ei viivästetä palvelimella.** Ihminen voi siirtää vasta, kun hänen asiakkaansa jono on levossa (3.5), ja hänen siirtonsa kasvattaa `busy`-arvoa samalla kaavalla. Siksi bottien ja ihmisten väliset viiveet ovat samat ("ihmiset bottien välissä").
- `think` on deterministinen: `600 + hash32(`${tableId}:${seq}:${seat}`) % 801` ms. Arvo on injektoitavissa (`TableManagerOptions.botThinkMs?: (k: { tableId; seq; seat }) => number`).
- Uudelleenkäynnistyksen tai palautuksen jälkeen (`tables.ts:1114, 1220`) asetetaan `busy = now`.
- Kun peli päättyy, `busy` ei vaikuta mihinkään (yhteenvedon viive on asiakkaan asia).
- Vuoroaikaraja (`startTurn`, `tables.ts:946-957`): **suositus** on laskea määräaika arvosta `max(now, busy)`, jotta animaatio ei syö pelaajan aikaa. Muutos on pieni, ja se kuuluu tehtävään T2.

### 4.2 Koodimuutokset

| Paikka | Muutos |
|---|---|
| `server/src/tables.ts:812-834` `scheduleBots` | `setTimeout` → `this.o.clock.setTimeout`. Viive = `max(0, busy + think − now)`. Ajastin perutaan, jos `seq` muuttuu ennen laukeamista (botti päättää tuoreesta tilasta kuten nyt, `:826`). |
| `tables.ts:861-884` `onTurn` | Kasvattaa `busy`-arvoa saaduista `events`-tapahtumista ennen ajastuksia. Pelin päättävä siirto ei kutsu `onTurn`ia (`session.ts:307`), joten sitä ei tarvita. |
| `tables.ts:924-944` `scheduleForcedMove` | `ms = busy + FORCED_MOVE_DELAY_MS − now` (ei enää `estimateAnimationMs(events)`) |
| `tables.ts:891-909` `scheduleAutoMove` | Viive = `busy + (autoMoveDelayMs ?? hint.delayMs) − now` |
| `server/src/forcedmove.ts:10-55` | `EVENT_MS`/`estimateAnimationMs` poistetaan. Käyttöön tulee `estimateStepMs` paketista `@korttipeli/protocol`. `FORCED_MOVE_DELAY_MS` säilyy. |
| `server/src/app.ts:40-44, 124-126` | Uudet asetukset `botPacing: 'animated' \| 'fixed'` ja `botThinkMs`. **Yhteensopivuus:** jos `botDelayMs` annetaan (kaikki nykyiset testit, `server/test/helpers.ts:26`), käytetään tilaa `'fixed'` (nykyinen käytös ilman satunnaisuutta). Tuotannon oletus on `'animated'`. |
| `session.ts:139-147` `autoMoveAtField` | `autoMoveAt` = `rec.forcedAt` (lasketaan jo `busy`-arvosta), joten muutosta ei tarvita |
| SPEC.md §10 rivi 76 "Botit odottavat 1–2 s" | Päivitetään muotoon: "Botti siirtää, kun edellisen siirron animaatio on valmis, ja sen jälkeen pitää 0,6–1,4 s miettimistauon" |

### 4.3 Palvelintestit (`server/test/pacing.test.ts`, ManualClock, `botPacing: 'animated'`, `botThinkMs: () => 1000`)

Testit kirjaavat jokaisen `game.view`-lähetyksen ajan (`clock.now()`) katsojalle ja pelaajille.

1. **2 bottia + katsoja (Paskahousu, kiinteä siemen `KP_DEV_SEEDS`-tyyliin):** kaikille peräkkäisille siirroille `t[k+1] − t[k] === estimateStepMs(events[k]) + 1000`. Mukaan valitaan siemen, jossa on kaato. Lisäksi tarkistetaan `estimateStepMs(kaatoketju) ≥ 3000`.
2. **3 bottia:** sama tarkistus, ja kun pakkonosto osuu bottiin, botti noudattaa samaa kaavaa.
3. **Nopea ihminen vs. botti:** ihminen lähettää siirtonsa 0 ms bottinäkymän jälkeen (palvelin hyväksyy). Botin seuraava siirto tulee ajassa `t_bot + est(bot) + est(ihminen) + think`, eli `busy` kertyy.
4. **Pakkosiirto:** `forcedAt === busy + 1500`, myös silloin, kun edellisessä vaiheessa oli kaato.
5. **Determinismi:** oletus-`think` antaa samat ajat kahdella ajolla. Arvo on välillä [600, 1400].
6. **Valepaska:** epäilevä botti ei siirrä ennen `busy`-hetkeä, ja automaattihyväksyntä tapahtuu `busy + 4000`.
7. **Regressio:** `botDelayMs: 0` -testit (koko nykyinen kokoelma) menevät läpi muuttumattomina.

---

## 5. Yhteinen kestoarvio (`shared/protocol`)

Uusi tiedosto `shared/protocol/src/animTiming.ts` (export `index.ts`:stä):

```ts
export const ANIM = {
  flightMs: 520, ownPlayMs: 480, cardGapMs: 70, multiPlayGapMs: 120, stepGapMs: 120,
  showInMs: 260, showHoldMs: 450, showOutMs: 420, showScale: 1.4,
  trickPauseMs: 650, collectMs: 450, revealShowMs: 900, revealPauseMs: 250,
  burn: { showMs: 1400, gatherMs: 350, gatherGapMs: 25, flipMs: 250, slideMs: 450 },
  dealGapMs: 40, catchUpFactor: 0.5, catchUpMinFlightMs: 120, maxBacklogSteps: 12,
  reduced: { flightMs: 120, showHoldMs: 450, burnShowMs: 700, burnFadeMs: 200 },
  maxStepMs: 9000,
} as const;
export interface StepCtx { game: string; numPlayers: number }
/** Vaiheen kesto (ms) pisimmän katsojan näkökulmasta (vastustajan showcase), normaali liike. */
export function estimateStepMs(events: readonly GameEvent[], ctx: StepCtx): number;
```

- `estimateStepMs` summaa tapahtumatyyppikohtaiset kestot. Ensimmäinen versio on alla (yksityiskohdat ovat luvussa "kaatoanimaatiot.md 4" ja nykyisissä vakioissa `web/src/game/flights.ts:84-101`):
  - `play`/`seven`/`trail` (vastustaja) = `showIn + showHold + showOut + (k−1)·multiPlayGap`
  - `burn` = `burn.showMs + gatherMs + flipMs + slideMs` (valepaskassa ilman `flipMs`)
  - `draw` = `flightMs + (k−1)·cardGap`
  - `drawn` = 0
  - `pickUp` = `flightMs + min(k,12)·cardGap`
  - `reveal` = `revealShowMs` (tai fromDeck/hidden: `flightMs + revealPauseMs`)
  - `trickWon`/`trick` = `trickPauseMs + collectMs + cardGap·(k−1)`
  - `reshuffle` = `gatherMs + flipMs + slideMs`
  - `deadPile` 700, `out` 400, `starter` 1000, `swap` 600, nollatapahtumat (`ready`, `finish`) 0
  - tuntematon = 600
  - Vaiheen loppuun lisätään `stepGapMs`, ja summan yläraja on `maxStepMs`.
- **Yksi lähde:** web käyttää `ANIM`ia suoraan (`flights.ts`, `burn.ts` ja `reveal.ts` -vakiot korvataan). iOS:llä on peili `KorttipeliCore/AnimTiming.swift`.
- **Testivektorit:** `shared/protocol/test/fixtures/anim-timing.json` = `{ anim: ANIM, cases: [{ id, game, numPlayers, events, expectedMs }] }`. Tapaukset kattavat tavallisen lyönnin, monikorttilyönnin, kaadon 10:llä, ässällä ja neljällä samalla, valepaskan kaadon, noston, tikin, reshufflen ja jaon.
  - Kopio on `ios/KorttipeliKit/Tests/KorttipeliCoreTests/Fixtures/anim-timing.json` (sama malli kuin `casino-default-capture.json`).
  - TS-testi tarkistaa, että kopio on identtinen.
  - Swift-testi tarkistaa, että `AnimTiming` = `anim` ja `AnimTiming.estimateStepMs` = `expectedMs`.
- **Asiakkaan sopimus:** kunkin testivektorin vaiheelle asiakkaan rakentaman aikajanan `endMs ≤ expectedMs + 100`. Webissä testi kulkee `buildTimeline`in kautta, iOS:llä `FlightPlanner.batch` + `BurnPlan`. Näin palvelin ei koskaan siirrä ennen kuin asiakas on valmis.
- Kattavuustesti: kaikki tapahtumatyypit, joita engine voi tuottaa (luetellaan `engine/test`-fixtureista tai pelimoduulien tapahtumista), joko löytyvät taulusta tai ovat eksplisiittisesti `0`/oletus-listassa. Uusi tyyppi kaataa testin (vrt. F15).

---

## 6. Asiakastestit

1. **Web `web/test/stepQueue.test.ts`** (puhdas):
   - Kolme `event`+`view`-paria samassa tikissä tuottaa 3 vaihetta oikeassa järjestyksessä.
   - `seq`-aukko johtaa pikakelaukseen, sama `seq` korvaa, ja `seq` 0 rematchissa johtaa pikakelaukseen ja jakoon.
   - Kiritila alkaa 3 vaiheesta, ja pikakelaus 12 vaiheesta.
2. **Web `web/test/frame.test.ts`:**
   - Saapuva kortti on piilossa ja lähtevä näkyy, kunnes sen lento alkaa.
   - Kahdella pakalla vain uusi esiintymä piilotetaan.
   - Määrät = `next` ± laskeutumattomat/lähtemättömät.
3. **Web `web/test/dom/no-overlap.test.tsx`** (jsdom, fake timers, TableScreen ja oikea reducer):
   - Kolme bottisiirtoa (yksi niistä kaato) syötetään 10 ms:n välein.
   - Jokainen lento kirjataan (`data-step`, alku = delay, loppu = delay + duration + linger).
   - **Kahden eri vaiheen lennot eivät ole päällekkäin**, eli `max(loppu_k) ≤ min(alku_k+1)`.
   - Lisäksi näytteenotto 16 ms:n välein: jokainen kortti, joka on näytetyssä kehyksessä eikä ole saapuva tai lähtevä, on DOMissa näkyvänä (välähdystesti). DEV-tarkistus on tiukkana.
4. **Web `web/test/dom/handoff.test.tsx`:** lennon `onfinish` → kohde näkyy samassa commitissa, ja kopio on DOMissa vielä seuraavassa framessa. Pinon avaimet säilyvät, kun kuudes kortti lyödään (ei uudelleenluontia: sama DOM-solmu).
5. **iOS** `StepQueueTests`, `FrameComposerTests` ja `NoOverlapTests` (FlightPlanner + StepQueue, injektoitu kello, samat skenaariot kuin webissä) sekä `HandoffTests` (vaiheen 3 opacity on 1, ja loppukulma ja skaala vastaavat pinon korttia).
6. **Kuvasarjat** (web + iOS, DEV-skenaariot, ks. kaatoanimaatiot.md luku 6):
   - 2 bottia + katsoja, 3 bottia: 10 fps kuvasarja 20 s ajalta. Missään kuvassa ei ole kahden eri siirron lentoa yhtä aikaa.
   - Webissä Playwright (`browser_run_code_unsafe` + `data-step`), iOS:llä simulaattorin `xcrun simctl io recordVideo` + kuvat.

---

## 7. Toteutusjako

Riippuvuudet: **T1 ensin** (pieni, rajapinta lukittu tässä dokumentissa). Sen jälkeen T2–T6 rinnakkain. T5 ja T6 toimittavat puhtaat moduulit ja komponentit, ja T3/T4 kytkevät ne lopuksi (2–5 riviä). Jos T3/T4 valmistuu ennen T5/T6:ta, kytkennän tekee T5/T6. T7 on valinnainen ja riippumaton.

### T1. Yhteinen kestoarvio (TS + Swift-peili)

- **Tiedostot:**
  - `shared/protocol/src/animTiming.ts` (uusi)
  - `shared/protocol/src/index.ts` (vain export-rivi ja `dev.check`/`dev.checkResult`-viestityypit)
  - `shared/protocol/test/animTiming.test.ts`
  - `shared/protocol/test/fixtures/anim-timing.json`
  - `ios/KorttipeliKit/Sources/KorttipeliCore/AnimTiming.swift`
  - `ios/KorttipeliKit/Tests/KorttipeliCoreTests/AnimTimingTests.swift`
  - `ios/KorttipeliKit/Tests/KorttipeliCoreTests/Fixtures/anim-timing.json`
  - iOS:n `Msg`/`Messages.swift` vain `dev.check`-viestin osalta
- **Hyväksyntä:**
  - Testivektorit menevät läpi TS:llä ja Swiftillä, ja kopio on identtinen.
  - Kattavuustesti tunnistaa uuden tapahtumatyypin.
  - `estimateStepMs` kaatoketjulle (vastustajan 10 + kaato + 1 nosto) ≥ 3500 ms.

### T2. Palvelimen bottitahti ja DEV-skenaariot

- **Tiedostot:**
  - `server/src/tables.ts`, `server/src/forcedmove.ts`, `server/src/app.ts`
  - `server/src/session.ts` (vain `dev.check`-käsittely)
  - `server/src/ws.ts` (`dev.check`-reititys)
  - `server/src/devscenarios.ts` (kaatoanimaatiot.md luku 6)
  - `server/test/pacing.test.ts`, `server/test/devscenarios.test.ts`, `server/test/devcheck.test.ts`
  - SPEC.md §10 rivi 76
- **Hyväksyntä:**
  - Luvun 4.3 testit 1–7 menevät läpi.
  - Kukin uusi skenaario löytää maalitilan, ja sen ensimmäinen laillinen siirto on haluttu kaato.
  - `dev.check` hylätään tuotannossa.
  - Koko palvelinkokoelma on vihreä.

### T3. Webin animaatiojono

- **Tiedostot:**
  - `web/src/state/reducer.ts`
  - `web/src/game/stepQueue.ts` (uusi), `web/src/game/frame.ts` (uusi), `web/src/game/useStepPlayer.ts` (uusi)
  - `web/src/game/useFlights.ts`, `web/src/game/flightDom.ts`, `web/src/game/reveal.ts`
  - `web/src/components/FlightLayer.tsx`, `web/src/components/TableScreen.tsx`
  - `web/src/state/controller.ts` (`dev.check`-lähetys)
  - `web/test/stepQueue.test.ts`, `web/test/frame.test.ts`, `web/test/dom/no-overlap.test.tsx`, `web/test/dom/handoff.test.tsx` ja nykyisten `useFlights`/`table`-testien päivitys
  - **Ei** tiedostoja `flights.ts`, `burn.ts` eikä CSS:ää (T5)
- **Hyväksyntä:**
  - Luvun 6 testit 1–4 menevät läpi.
  - DEV-tarkistus on hiljainen koko web-kokoelman ajan.
  - Poistopinoa ei renderöidä pelin aikana.
  - Neljä samaa -napit näkyvät vasta, kun jono on levossa.
  - Kuvasarja (2 bottia + katsoja) ilman päällekkäisiä lentoja.

### T4. iOS:n animaatiojono

- **Tiedostot:**
  - `KorttipeliUI/AppModel.swift`, `KorttipeliUI/TableSession.swift`
  - `KorttipeliUI/StepQueue.swift` (uusi), `KorttipeliUI/FrameComposer.swift` (uusi)
  - `KorttipeliUI/TableView.swift`, `KorttipeliUI/FlightLayer.swift`, `KorttipeliUI/CardViews.swift`, `KorttipeliUI/CardFlights.swift`
  - `KorttipeliUI/TrickHold.swift`, `KorttipeliUI/RevealHold.swift`
  - Testit `StepQueueTests`, `FrameComposerTests`, `NoOverlapTests` ja `HandoffTests` sekä nykyisten `CardFlightsTests`/`ThrownPileTests`/`TableLogicTests`-testien päivitys
  - **Ei** tiedostoja `BurnHold.swift` eikä `BurnStackView.swift` (T6)
- **Hyväksyntä:**
  - Luvun 6 kohdan 5 testit menevät läpi.
  - Swift-kokoelmat Core, Net ja UI ovat vihreät, ja sovellus kääntyy.
  - DEBUG-tarkistus on hiljainen.
  - Simulaattorin kuvasarja (390 pt) ilman päällekkäisiä lentoja ja välähdyksiä.

### T5. Webin kaatosarja

- **Tiedostot:**
  - `web/src/game/burnSequence.ts` (uusi, `planBurn`)
  - `web/src/game/burn.ts` (kirjoitetaan uudelleen tai poistetaan)
  - `web/src/game/flights.ts` (burn-, pickUp- ja reshuffle-haarat sekä aloitusjaon 5 korttia pois pöydältä, `:432-436, 496-513`)
  - `web/src/components/BurnStack.tsx` (uusi), `web/src/components/BurnBanner` (jos erillinen)
  - `web/src/burn.css` (uusi, importataan BurnStackista)
  - `web/src/components/CreateTable.tsx` (DEV: `?devScenario=`-parametri)
  - `web/test/burnSequence.test.ts`, `web/test/burn.test.ts`
- **Hyväksyntä:**
  - Kaatoanimaatiot.md:n luvun 3 jokainen tapaus tuottaa oikeat alivaiheet oikeassa järjestyksessä, ja kesto ≤ `estimateStepMs` + 100.
  - Reduce Motion säilyttää järjestyksen.
  - Kuvakaappaukset jokaisesta DEV-skenaariosta (kaatoanimaatiot.md luku 6).

### T6. iOS:n kaatosarja

- **Tiedostot:**
  - `KorttipeliUI/BurnHold.swift` (uudelleen nimellä `BurnPlan`)
  - `KorttipeliUI/BurnStackView.swift` (uusi)
  - `KorttipeliUI/DemoLaunch.swift` (uudet skenaarionimet)
  - `Tests/KorttipeliUITests/BurnPlanTests.swift`, `QuickPlayBurnTests.swift`, `BurnHistoryDetailsTests.swift` (päivitys)
- **Hyväksyntä:** samat kuin T5:ssä Swift-testeinä ja simulaattorikuvina.

### T7 (TEHTY 22.10.). Engine: neljän sarjan valinta ennen nostoa

- **Tiedostot:** `engine/src/games/paskahousu.ts` ja `engine/test/games/paskahousu*.test.ts`.
- **Sisältö:** `refill` siirretään `fourChoice`-tapauksessa siirron `burnFour`/`keepFour` jälkeen. Asetus `refillAfterFourChoice` (oletus true, `legacyConfigDefaults: false`, jotta vanhat replayt säilyvät). Toteutettu 22.10. Perustelu on kaatoanimaatiot.md:n luvussa 3.3.
- **Hyväksyntä:**
  - `play` (neljäs) → ei `draw`-tapahtumaa.
  - `burnFour` → `burn`, sitten `draw`.
  - `keepFour` → `draw`.
  - Legacy-replay on muuttumaton.

Rinnakkaisuus: T3 ja T5 eivät jaa tiedostoja (rajapinta `planBurn(input): BurnPlan` on lukittu kaatoanimaatiot.md:n luvussa 5). Sama koskee T4:ää ja T6:ta (`BurnPlan.make(...)`). T2 koskee vain `server/`-hakemistoa ja SPEC-riviä. T1:n `index.ts`-muutos on ainoa jaettu kohta, ja se tehdään ensin.
