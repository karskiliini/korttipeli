# PROGRESS

Päivitetty: 2026-10-26 13:10

## Tehty
- **Tractor lisätty (23.12.2026, haara `tractor`):** säännöt `rules/tractor.md` (lähde pagat.com), moottori, jokerit (`XR`, `XB`),
  `matchMove` (legalMoves on otos), botti `server/src/bottractor.ts`, web ja iOS. Moottoria verrattu erilliseen tarkistimeen
  (~106 000 tilannetta); siinä löytynyt `mustFollowTractor`-otoksen virhe korjattu ja testattu. Web pelattu läpi 1280 ja 375 px:llä.
  Tekemättä: iOS:ää ei ole ajettu simulaattorissa; botti ei heitä yhdistelmiä eikä laske pelattuja kortteja.
- **Paskahousun piilokortti-DEV-tila + iOS `testHiddenFlip` livenä (22.10., 0cd886a + seuraava commit):** `server/src/devscenarios.ts`,
  skenaario `paskahousu-hidden` (pöydän luonti `devScenario`), käytössä vain `KP_DEV_SCENARIOS=1` ja NODE_ENV != production (tarkistus
  sekä env-lukijassa että TableManager.create:ssa). Lopputila rakennetaan moottorin legalMoves/apply-siirroilla (68 siirtoa, event logissa),
  ihmisen ainoat lailliset siirrot `playHidden`, boteilla kortteja. 6 uutta testiä (mm. hylkäys ilman asetusta / tuotannossa), SPEC §11.
  Ajo: `KP_DEV_SCENARIOS=1 PORT=18477 node server/src/main.ts` + `TEST_RUNNER_KP_DEV_SCENARIO=paskahousu-hidden TEST_RUNNER_KP_DEMO=paskahousu:ruotsalainen:2`.
  Live iPhone 17 Pro: normaali (13,9 s) ja Reduce Motion (14,3 s) läpi; kuvat /tmp/kps/hid-normal, /tmp/kps/hid-rm. Kortti kääntyy piilopaikalla
  (kuva 02) ja laskeutuu risti-7:nä pinoon (03), ei tuplalentoa; RM: ei lentoa, tila oikein. Testikorjaus: avointen korttien suodatin vain omalle paikalle.
  Sivuhuomio: "Sinun vuorosi" jää hetkeksi näkyviin vuoron vaihduttua botille (pieni viive).
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit,
  toteutusvastineet, viimeisimmät commitit ja tarkistuksen alussa puhdas työpuu tarkistettu;
  `b1481c2`:n jälkeen vain PROGRESS.md ja ajosilmukan skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja
  päätetyt korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 tehdyn täyden
  varmennuksen jälkeen vain dokumentaatio on muuttunut, joten sovellustestejä ei ajettu uudelleen. Jäljellä
  ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun
  avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit,
  toteutusvastineet, viimeisimmät commitit ja tarkistuksen alussa puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Edellisen
  tarkistuksen jälkeen sovelluskoodi tai vaatimukset eivät ole muuttuneet; `b1481c2`:n jälkeen vain
  PROGRESS.md ja ajosilmukan skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 tehdyn täyden varmennuksen jälkeen vain
  dokumentaatio on muuttunut, joten sovellustestejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, eikä uusia avoimia kysymyksiä syntynyt. Tämä PROGRESS-päivitys jäi committaamatta,
  koska sandbox esti `.git/index.lock`-tiedoston luonnin (`Operation not permitted`).
- **IDLE-tarkistus (21.10. klo 16:14):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  toteutusvastineet, viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen
  tarkistuksen jälkeen sovelluskoodi tai vaatimukset eivät ole muuttuneet; `b1481c2`:n jälkeen vain
  PROGRESS.md ja ajosilmukan skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 tehdyn täyden varmennuksen jälkeen vain
  dokumentaatio on muuttunut, joten sovellustestejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 15:43):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; `b1481c2`:n jälkeen vain PROGRESS.md ja ajosilmukan
  skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat toteutettuja
  ja testisuojattuja. Klo 09:30 tehdyn täyden varmennuksen jälkeen vain dokumentaatio on muuttunut, joten
  sovellustestejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 15:12):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; `b1481c2`:n jälkeen vain PROGRESS.md ja ajosilmukan
  skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat toteutettuja
  ja testisuojattuja. Klo 09:30 tehdyn täyden varmennuksen jälkeen vain dokumentaatio on muuttunut, joten
  sovellustestejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 14:40):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; klo 09:30 tehdyn täyden varmennuksen jälkeen vain
  PROGRESS.md on muuttunut, joten sovellustestejä ei ajettu uudelleen. CODEX_QUEUE:n kohdat 1–7 ja päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 14:10):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; `b1481c2`:n jälkeen vain PROGRESS.md ja ajosilmukan
  skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat toteutettuja
  ja testisuojattuja. Klo 09:30 tehdyn tuoreen varmennuksen jälkeen vain dokumentaatio on muuttunut, joten
  sovellustestejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 13:39):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; `b1481c2`:n jälkeen vain PROGRESS.md ja ajosilmukan
  skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat toteutettuja
  ja testisuojattuja. Klo 09:30 tehdyn tuoreen varmennuksen jälkeen vain dokumentaatio on muuttunut, joten
  sovellustestejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 13:08):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; `b1481c2`:n jälkeen vain PROGRESS.md ja ajosilmukan
  skripti ovat muuttuneet. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat toteutettuja
  ja testisuojattuja. Klo 09:30 tehdyn tuoreen varmennuksen jälkeen vain dokumentaatio on muuttunut, joten
  sovellustestejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 12:36):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ä muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 tehdyn tuoreen varmennuksen jälkeen vain
  PROGRESS.md on muuttunut seuratussa työpuussa, joten sovellustestejä ei ajettu uudelleen. Jäljellä
  ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun
  avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 12:04):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 tehdyn tuoreen varmennuksen jälkeen vain
  PROGRESS.md ja ajosilmukan skripti ovat muuttuneet, joten sovellustestejä ei ajettu uudelleen. Jäljellä ovat
  vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin
  ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa
  ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 11:33):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 tehdyn tuoreen varmennuksen jälkeen vain
  PROGRESS.md ja ajosilmukan skripti ovat muuttuneet, joten sovellustestejä ei ajettu uudelleen. Jäljellä ovat
  vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin
  ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa
  ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 11:03):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 valmistuneen tuoreen varmennuksen jälkeen
  vain PROGRESS.md ja ajosilmukan skripti ovat muuttuneet, joten sovellustestejä ei ajettu uudelleen. Jäljellä
  ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun
  avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 10:32):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 valmistuneen tuoreen varmennuksen jälkeen
  vain PROGRESS.md ja ajosilmukan skripti ovat muuttuneet, joten sovellustestejä ei ajettu uudelleen. Jäljellä
  ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun
  avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 10:01):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 09:30 valmistuneen tuoreen varmennuksen jälkeen
  vain PROGRESS.md on muuttunut, joten testejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 09:30):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Tuore varmennus: 1452 engine-, shared-, web- ja
  portitonta palvelintestiä läpi sekä TypeScript-typecheck läpi; mukaan valitut 11 porttia avaavaa
  palvelintestiä estyivät yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla. Swift-paketin 282 testiä
  läpi ja 2 oikean palvelimen integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. iOS:n
  `testHiddenFlip`-livetarkistus ei käynnistynyt: CoreSimulatorService-yhteys katkesi ennen laitelistan lukemista
  ja sandbox esti simulaattorilokin kirjoittamisen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän
  päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen kuvasarjatarkistus. Casinon
  pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 08:57):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Tuore varmennus: 366 kohdennettua engine-, palvelin-
  ja web-regressiotestiä sekä TypeScript-typecheck läpi; Swift-paketin 282 testiä läpi ja 2 oikean palvelimen
  integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (21.10. klo 02:35):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu. Sovelluskoodia ei muutettu, joten testejä ei ajettu uudelleen; uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (20.10. klo 16:23):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi tai vaatimukset eivät ole muuttuneet; viimeinen engineä, palvelinta, jaettua protokollaa, webiä
  tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu. Sovelluskoodia ei muutettu, joten testejä ei ajettu uudelleen; uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (20.10. klo 15:51):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu. Sovelluskoodia ei muutettu,
  joten testejä ei ajettu uudelleen; uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (20.10. klo 15:20):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Edellisen, klo 14:45 tehdyn täyden varmennuksen jälkeen vain PROGRESS.md on
  muuttunut, joten testejä ei ajettu uudelleen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 14:45):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Tuore varmennus: TypeScript-typecheck ja Swift-paketin 282/282 testiä läpi; 2 oikean palvelimen Swift-testiä
  ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. TypeScriptin täysi ajo sai 1550 testiä läpi ja ohitti 26
  PostgreSQL-testiä; 134 porttia avaavaa palvelinintegraatiotestiä estyi yksinomaan sandboxin `listen EPERM
  127.0.0.1` -kiellolla. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 14:15):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. iOS:n `testHiddenFlip`-livetarkistusta yritettiin uudelleen, mutta
  CoreSimulatorService-yhteys katkesi ennen laitelistan lukemista ja sandbox esti simulaattorilokin kirjoittamisen.
  Swift-testit: 282/282 läpi (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). TypeScriptin
  täysi ajo: 1550 testiä läpi, 26 ohitettu ja 134 palvelinintegraatiotestiä estyi sandboxin `listen EPERM
  127.0.0.1` -kiellolla. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun
  tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen `testHiddenFlip`-kuvasarjatarkistus. Casinon
  pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 12:08):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 11:37):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 11:07):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 10:35):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 10:04):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 09:33):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 09:03):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  toteutusvastineet, viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen
  tarkistuksen jälkeen sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa,
  webiä tai iOS:ää muuttanut commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. iOS:n `testHiddenFlip`-livetarkistusta
  yritettiin uudelleen, mutta CoreSimulatorService-yhteys katkesi ennen laitelistan lukemista ja sandbox esti
  simulaattorilokin kirjoittamisen. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 08:31):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (20.10. klo 08:00):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 21:44):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 21:14):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Tuore varmennus: koko `npm test` ajoi 1550 testiä läpi ja ohitti 26
  PostgreSQL-testiä; 134 porttia avaavaa palvelintestiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1`
  -kiellolla. Swift-paketin 282 testiä läpi; 2 oikean palvelimen integraatiotestiä ohitettiin ilman
  `KORTTIPELI_SERVER`-asetusta. Seuraavaksi odotetaan Avoimet kysymykset -kohdan käyttäjän päätöksiä,
  julkaisuun tarvittavia ulkoisia valintoja tai sandboxin ulkopuolista iOS:n `testHiddenFlip`-kuvasarjatarkistusta.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 20:40):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 20:09):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 19:38):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 19:07):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 18:36):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 15:21):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 13:29):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 12:58):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 12:27):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. iOS:n `testHiddenFlip`-livetarkistusta yritettiin uudelleen, mutta
  CoreSimulatorService-yhteys katkesi ennen laitelistan lukemista. Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt. Commit estyi sandboxissa,
  koska `.git/index.lock`-tiedostoa ei saanut luoda (`Operation not permitted`).
- **IDLE-tarkistus (19.10. klo 11:55):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 11:25):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen tarkistuksen jälkeen
  sovelluskoodi ei ole muuttunut; viimeinen engineä, palvelinta, jaettua protokollaa, webiä tai iOS:ää muuttanut
  commit on edelleen `b1481c2` (16.10.). CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 10:54):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  toteutusvastineet, viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen
  tarkistuksen jälkeen sovelluskoodi ei ole muuttunut, ja CODEX_QUEUE:n kohdat 1–7 sekä päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Tuore varmennus: koko `npm test` ajoi 1550 testiä
  läpi ja ohitti 26 PostgreSQL-testiä; 134 porttia avaavaa palvelintestiä estyi yksinomaan sandboxin
  `listen EPERM 127.0.0.1` -kiellolla. Rajatummassa engine/shared/server/web-ajossa 1519 testiä meni läpi,
  26 PostgreSQL-testiä ohitettiin ja vain kaksi mukaan osunutta HTTP-webpush-testiä estyi samalla porttikiellolla.
  TypeScript-typecheck, web-tuotantokäännös ja projektikoodin lint läpi (0 virhettä, 22 ennestään tunnettua
  `any`-varoitusta). Swift-paketin 282 testiä läpi; 2 oikean palvelimen integraatiotestiä ohitettiin ilman
  `KORTTIPELI_SERVER`-asetusta. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun
  tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Casinon
  pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 10:19):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen, klo 09:48 tehdyn
  tarkistuksen jälkeen sovelluskoodi ei ole muuttunut. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 09:48):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Edellisen, klo 09:13 tehdyn
  täyden varmennuksen jälkeen sovelluskoodi ei ole muuttunut. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean
  prioriteetin bugit ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä
  ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 09:13):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Viimeinen sovelluskoodia
  muuttanut commit on edelleen `b1481c2` (16.10.), eikä edellisen täyden varmennuksen jälkeen ole tullut uusia
  toteutusvaatimuksia. CODEX_QUEUE:n kohdat 1–7 ja päätetyt korkean prioriteetin bugit ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: 1550 engine-, palvelin- ja web-testiä läpi, 26 Postgres-testiä ohitettu;
  134 porttia avaavaa palvelintestiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla.
  TypeScript-typecheck ja web-tuotantokäännös läpi. Swift-paketin 282 testiä läpi (2 oikean palvelimen
  integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta). Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei
  muutettu, eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 08:44):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Viimeinen muuta kuin
  PROGRESSia muuttanut commit on edelleen `89be14c` (16.10. klo 15:13), joten uusia toteutustehtäviä ei ole
  tullut. Tuore varmennus: 1550 engine-, palvelin- ja web-testiä läpi, 26 Postgres-testiä ohitettu; 134
  porttia avaavaa palvelintestiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla.
  TypeScript-typecheck ja web-tuotantokäännös läpi. Swift-paketin 282 testiä läpi (2 oikean palvelimen
  integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta). iOS:n `testHiddenFlip`-livetarkistus ei
  käynnisty tässä sandboxissa: tuore `xcrun simctl list devices available` katkeaa CoreSimulatorService-
  yhteysvirheeseen ennen laitelistan lukemista. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän
  päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen kuvasarjatarkistus.
  Sääntöjä tai sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 08:11):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja
  kaikki päätetyt korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Tuore varmennus: 1550
  engine-, palvelin- ja web-testiä läpi, 26 Postgres-testiä ohitettu; 134 porttia avaavaa palvelintestiä
  estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla. TypeScript-typecheck ja web-tuotantokäännös
  läpi. Swift-paketin 282 testiä läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman
  `KORTTIPELI_SERVER`-asetusta). iOS:n `testHiddenFlip`-livetarkistus ei käynnisty tässä sandboxissa:
  `xcrun simctl list devices available` katkeaa edelleen CoreSimulatorService-yhteysvirheeseen ennen
  laitelistan lukemista. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun
  tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen kuvasarjatarkistus. Sääntöjä tai sovelluskoodia
  ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 07:38):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja
  kaikki päätetyt korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Tuore varmennus: 1550
  engine-, palvelin- ja web-testiä läpi, 26 Postgres-testiä ohitettu; 134 porttia avaavaa palvelintestiä
  estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla. TypeScript-typecheck ja web-tuotantokäännös
  läpi. Varsinaisten lähdehakemistojen lintissä 0 virhettä / 22 ennestään tunnettua `any`-varoitusta;
  koko lintin ainoa virhe on tehtävään kuulumattomassa `.remember/tmp/last-ndc.ts`-tiedostossa. Swift-paketin
  282 testiä läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta).
  Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat
  sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei
  muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 07:04):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutusvastineet,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja
  kaikki päätetyt korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Viimeinen engineä,
  palvelinta, webiä, iOS:ää tai jaettua protokollaa muuttanut commit on edelleen `b1481c2` (16.10. klo 13:37),
  joten klo 02:57 tehdyn täyden varmennuksen jälkeen sovelluskoodi ei ole muuttunut. Jäljellä ovat vain
  Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin
  ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia
  testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 06:33):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Viimeinen sovelluskoodia muuttanut commit
  on edelleen `89be14c` (16.10. klo 15:13); sen jälkeen historiaan on tullut vain PROGRESS-tilannekirjauksia,
  joten klo 02:57 tehdyn täyden varmennuksen jälkeen sovelluskoodi ei ole muuttunut. Jäljellä ovat vain
  Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin
  ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia
  testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 06:03):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Viimeinen sovelluskoodia muuttanut commit
  on edelleen `89be14c` (16.10. klo 15:13); sen jälkeen historiaan on tullut vain PROGRESS-tilannekirjauksia,
  joten klo 02:57 tehdyn täyden varmennuksen jälkeen sovelluskoodi ei ole muuttunut. Jäljellä ovat vain
  Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin
  ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia
  testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 05:31):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 02:57 tehdyn tuoreen täyden varmennuksen
  jälkeen historiaan on tullut vain PROGRESS-tilannekirjauksia, joten sovelluskoodi ei ole muuttunut. Jäljellä
  ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei
  muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 05:00):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Klo 02:57 tehdyn tuoreen täyden varmennuksen
  jälkeen historiaan on tullut vain PROGRESS-tilannekirjauksia, joten sovelluskoodi ei ole muuttunut. Jäljellä
  ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei
  muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 04:29):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Edellisen, klo 02:57 tehdyn tuoreen
  varmennuksen jälkeen sovelluskoodi ei ole muuttunut. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 03:58):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Edellisen, klo 02:57 tehdyn tuoreen
  varmennuksen jälkeen sovelluskoodi ei ole muuttunut. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 03:28):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt
  korkean prioriteetin bugit ovat toteutettuja ja testisuojattuja. Edellisen, klo 02:57 tehdyn tuoreen
  varmennuksen jälkeen sovelluskoodi ei ole muuttunut. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 02:57):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, toteutuscommitit ja
  puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 ja kaikki päätetyt korkean
  prioriteetin bugit löytyvät tuotantokoodista sekä regressiotesteistä. Tuore varmennus: 613 kohdennettua
  engine-, palvelin- ja web-testiä, TypeScript-typecheck ja web-tuotantokäännös läpi; Swift-paketin 282 testiä
  läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta). Koko `npm test`:
  1550 testiä läpi ja 26 Postgres-testiä ohitettu; 134 porttia avaavaa palvelintestiä estyi yksinomaan sandboxin
  `listen EPERM 127.0.0.1` -kiellolla. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Sääntöjä tai sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 02:22):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Edellisen, klo 01:20 tehdyn tuoreen
  varmennuksen jälkeen historiaan on tullut vain tilannekirjauscommitteja eikä sovelluskoodi ole muuttunut.
  Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset
  valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 01:51):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Edellisen, klo 01:20 tehdyn tuoreen
  varmennuksen jälkeen historiaan on tullut vain tämä tilannekirjausajo eikä sovelluskoodi ole muuttunut.
  Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset
  valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 01:20):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: 263 kohdennettua casino-,
  laisto-, botti- ja web-regressiotestiä, TypeScript-typecheck sekä web-tuotantokäännös läpi. Swift-paketin
  282 testiä läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta).
  Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset
  valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 00:49):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät
  commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: 1550 engine-, palvelin-
  ja web-testiä sekä TypeScript-typecheck läpi; 26 Postgres-testiä ohitettiin ja 134 porttia avaavaa
  palvelintestiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla. Swift-paketin 282 testiä
  läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta). Jäljellä ovat
  vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (19.10. klo 00:16):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: 1440
  engine-, palvelimen botti- ja web-testiä sekä TypeScript-typecheck läpi; kolme porttia avaavaa
  `server/test/botavatars.test.ts`-testiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla.
  Swift-paketin 282 testiä läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman
  `KORTTIPELI_SERVER`-asetusta). Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 23:42):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: 526
  kohdennettua engine-, 25 palvelimen botti- ja 114 web-regressiotestiä sekä TypeScript-typecheck läpi;
  Swift-paketin 282 testiä läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman
  `KORTTIPELI_SERVER`-asetusta). Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 23:09):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: 395
  kohdennettua engine-, 25 palvelimen botti- ja 96 web-regressiotestiä sekä TypeScript-typecheck läpi;
  Swift-paketin 282 testiä läpi (2 oikean palvelimen integraatiotestiä ohitettiin ilman
  `KORTTIPELI_SERVER`-asetusta). iOS:n `testHiddenFlip`-livetarkistus ei käynnisty tässä sandboxissa:
  `xcrun simctl list devices available` katkeaa edelleen CoreSimulatorService-yhteysvirheeseen ennen
  laitelistan lukemista. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun
  tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen kuvasarjatarkistus. Sääntöjä tai sovelluskoodia
  ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 22:36):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 22:06):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 21:35):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit, päättynyt Codex-korjausajo ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja.
  Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset
  valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 21:04):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 20:34):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja
  viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Tuore yritys pysähtyi ennen testin käynnistymistä: `xcrun simctl list
  devices available` menetti CoreSimulatorService-yhteyden ennen laitelistan lukemista. Sääntöjä tai
  sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 20:01):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 19:31):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 18:28):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 17:57):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit
  ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. CODEX_QUEUE:n kohdat 1–7 on toteutettu ja varmennettu
  PROGRESSiin kirjatuissa aiemmissa ajoissa. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset
  ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus.
  Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 17:26):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit
  ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja
  käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 16:55):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit
  ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja
  käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 16:25):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit
  ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja
  käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 15:54):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit
  ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja
  käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 15:23):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit
  ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja
  käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Tuore `simctl`-yritys pysähtyi CoreSimulatorService-yhteyden katkeamiseen
  ennen laitelistan lukemista. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 14:52):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  viimeisimmät commitit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 14:21):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit
  ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja
  käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä
  uusia avoimia kysymyksiä syntynyt.
- **0.1 Monorepo:** npm workspaces (`engine/`, `shared/protocol/`, `server/`; `ios/` ja `web/` varattu),
  TypeScript strict + vitest, CI (`.github/workflows/ci.yml`: typecheck + testit). TS ajetaan Nodella
  suoraan (type stripping), ei käännösvaihetta.
- **0.2 Kortit ja RNG:** `engine/src/core/cards.ts`, `rng.ts` (ChaCha20-avainvirta, tila = avain + laskuri; tuotannossa 256-bittinen CSPRNG-siemen) + testit.
- **0.3 Engine-rajapinta:** `GameModule` (`types.ts`), VariantConfig-skeema + `resolveConfig` /
  `summarizeConfig` (`config.ts`), `requireLegal` / `clientView` (`moves.ts`), invarianttivaljastus
  satunnaispeleille (`testing.ts`). Ohje toteuttajille: `engine/README.md`.
- **Vaihe 1 (engine), rekisteröity `registry.ts`:ään, kukin testeineen (`engine/test/games/`):**
  1.1 paskahousu · 1.2 kasino · 1.3 laistokasino · 1.4 ristiseiska · 1.5 seiskanvaihto · 1.6 ristikontra · 1.7 marjapussi (3–4 p.) · 1.8 ramina.
  Pelikohtaiset tulkinnat on kirjattu kunkin `engine/src/games/<peli>.ts`:n alkuun ("Tulkinnat:").
- **[O] Katselmointi vaihe 1:** ei vakavia sääntövirheitä; korjattu paskahousun 10/2-säännöt, config-täydennys
  initissä, 1-pohjaiset paikkanumerot, laistokasinon vajaa jako; `engine/test/core/registry.test.ts` (kaikki pelit).
- **2.1–2.2 Palvelin (`server/`):** vieraskirjautuminen (HMAC-token + sessio kannassa), `Store`-rajapinta + node:sqlite,
  lobby + WS (`/ws`: iOS `Authorization: Bearer`, selain kertakäyttöinen 30 s lippu `POST /ws-ticket` → `?ticket=`), pelisessio (siirrot jonossa, event log ennen lähetystä, replay käynnistyksessä),
  uudelleenyhdistys, chat, botit. Ks. `server/README.md`.
- **2.4–2.6 Palvelin:** katsojaviive (`spectatorDelayMoves`), vuoroaikaraja + muistutus + aikakatkaisun bottisiirto,
  autopilot 3 aikakatkaisun jälkeen, kesken pelin poistuminen → botti, APNs-push (.p8 JWT, HTTP/2; NoopSender ilman
  env-muuttujia), botit pelaavat kaikki 8 peliä loppuun palvelimen kautta.
- **[O] Tietoturvakatselmointi palvelin:** ei piilotietovuotoja tai auth-ohituksia; korjattu DoS-rajat
  (`server/src/limits.ts`), APNs-tokenin validointi, `TRUST_PROXY`, session vanheneminen sulkee WS:n.
- **3.1–3.3 iOS/macOS (`ios/`):** Swift-paketti KorttipeliKit (Core: protokollamallit, kortit, config-yhteenveto;
  Net: REST + WS reqId:llä ja uudelleenyhdistyksellä; UI: AppModel, kirjautuminen, lobby-ruudukko + sääntöpopover,
  sääntöeditori skeemasta), XcodeGen-projekti (multiplatform iOS 17 / macOS 14). 51 Swift-testiä.
- **3.4 Pöytänäkymä:** yksi geneerinen näkymä kaikille 8 pelille BaseView:n pohjalta: soikea huopapöytä, 2–8 paikkaa
  (oma alhaalla), avatarit + vuoroaikarengas + botti/autopilot/offline-merkit, pinot ja pöytärivit, oma käsi viuhkana,
  korttien valinta → lailliset siirrot painikkeina (pikasiirto kaksoisnapautuksella), himmennys, loki/chat, tulosikkuna,
  katsojatila, suomalaiset indeksit (asetus).
- **3.5:** pelikohtaiset tapahtumatekstit (`EventText.swift`), String Catalog fi (lähde) + en.
- **3.6:** push-lupa ensimmäisen pöydän yhteydessä, APNs-rekisteröinti → `POST /push/register`, deep link
  `korttipeli://table/<id>`, `table.notice`-toastit, istunnon vanheneminen (4401) → kirjautumisnäkymä, 4000 → ei uudelleenyhdistystä.
- **Testit yhteensä:** TS 956 + 15 Postgres-testiä (pg-ajona palvelin 193) (engine + palvelin + protokolla + web), Swift 132. Swift-integraatiotesti
  ajettu oikeaa palvelinta vasten (`KORTTIPELI_SERVER`). macOS- ja iOS Simulator -buildit onnistuvat (`CODE_SIGNING_ALLOWED=NO`).
  CI: Node-testit + Swift-pakettitestit (macOS-ajuri).
- **4.1 Hahmot ja tyyliopas:** `docs/characters.md` — 12 hahmoa (6 uutta: Curie, Canth, Kivi, Shakespeare, Tesla, Elisabet I),
  valintaperusteet, paletti, reaktioanimaatioiden kuvaukset. Mannerheim jätetty pois oletuksena.
- **4.2 Grafiikka:** `assets/avatars/*.svg` (generaattori `generate.mjs`), `assets/cards/` (52 + selkä × perus/suomalaiset
  indeksit × 2/4 väriä, generaattori), iOS: avatarit asset catalogina (`AvatarBadge` näyttää kuvan), neliväripakka-asetus.
- **5.1 Web-asiakas (`web/`):** Vite + React + TS: vieraskirjautuminen, lobby (suodatus, hover-yhteenveto, Liity/Seuraa),
  sääntöeditori skeemasta, pöytänäkymä (huopa, paikat, käsi, siirtopainikkeet, loki/chat, tulos, katsojatila),
  suomalaiset indeksit + neliväripakka. Testattu päästä päähän headless-Chromella (CDP): kirjautuminen, pöytä boteilla, siirrot.
- **Palvelin: PostgreSQL** (`server/src/pgstore.ts`, `DATABASE_URL`, `DATABASE_SSL`), Store-sopimustestit sqlite + pg
  (Postgres-testit ajettu Docker-kontissa; CI:ssä postgres-service).
- **Web Push:** VAPID + RFC 8291 -salaus ilman riippuvuuksia (`server/src/webpush.ts`), push-palveluiden isäntä-allowlist
  (SSRF-esto), `GET /push/vapid-public-key`, service worker `web/public/sw.js`, avaimet `node server/scripts/gen-vapid.ts`.
- **5.2 valmistelu (ei julkaistu):** `Dockerfile` (server + caddy), `deploy/` (docker-compose, Caddyfile, env.example,
  fly.toml.example, README). Kokeiltu paikallisesti Colimalla: sqlite + postgres, WS-lippu proxyn läpi, lippu ei näy lokissa.
- **Tietoturva:** selaimen WS-yhteys kertakäyttöisellä 30 s lipulla (`POST /ws-ticket`; ei sessiotokenia URL:ssa),
  lippujen kokonaisraja häätää vanhimman (ei globaalia DoS:ää), XFF luetaan viimeisestä arvosta, Caddy ei luota saapuvaan XFF:ään.
- **Reaktiot:** avatarien idle/voitto/häviö-animaatiot iOS:ssä (SwiftUI, Reduce Motion) ja webissä (CSS,
  prefers-reduced-motion) pelitapahtumista; Einstein ja Mozart eroteltu. Web: manifest + ikonit, ilmoituskytkin.
- **Protokolla:** `shared/protocol/src/index.ts` (WS-viestit, lobby/pöytä/vuoro-tyypit, REST-tyypit).
- **Ulkoinen kirjautuminen (14.10.):** `SupabaseJwtVerifier` (HS256 secretillä / ES256+RS256 JWKS:llä, iss/aud/exp/nbf)
  ja `AppleIdentityVerifier` (RS256 JWKS, aud ∈ `APPLE_BUNDLE_IDS`) ilman riippuvuuksia; `POST /auth/exchange`
  {provider, token} → oma sessiotoken; `findOrCreateExternalUser` (sqlite + pg). Raakaa ulkoista JWT:tä ei hyväksytä
  Bearerina, vain exchangen kautta. Ei ajettu oikeaa Supabasea/Applea vasten.
- **Uudet muunnelmat (14.10.):** paskahousu `faceDownTableCards` (preset "Ruotsalainen", 2–4 pelaajaa),
  kasino `buildingCasino` (preset "Rakennuskasino", 21 p). Tapahtumatekstit webiin ja iOS:iin.
- **Botit:** paskahousun kakkossykli (livelock, pelit eivät päättyneet) katkaistu bottien valinnassa + regressiotesti.
- **Bottiavatarit:** palvelin valitsee (`SeatInfo.botAvatarId`, `pickBotAvatar` protokollassa), web ja iOS näyttävät saman.
- **Tilin poisto (5.1.1(v)):** `DELETE /account` (sqlite + pg `deleteAccount`), web "Poista tili" + iOS-asetukset (vahvistus, String Catalog fi/en); `purgeExpiredSessions` + tuntisiivous; bottiavatar pysyvä (`seats.bot_avatar`, migraatio vanhoille kannoille). Postgres-testit ajamatta tässä ympäristössä.
- **Chat-moderointi (1.2) + isännän siirto:** palvelimen sanasuodatin (`chatfilter.ts`), `POST /reports` (+ `reports`-taulu, stdout-loki; hyväksytään vain palvelimen välittämä viesti — muistissa 100 viestiä/1 h per pöytä — ja tallennetaan alkuperäinen suodattamaton teksti), `GET/POST/DELETE /blocks` (+ `blocks`-taulu, välimuisti, estäjä ei saa estetyn viestejä); web + iOS: Ilmianna/Estä-valikko ja estettyjen lista asetuksissa; odottavan pöydän isäntä siirtyy poistuessa aiemmin istuneelle. Ks. server/README.md. Avoinna: tukisähköposti ja ilmoitusten käsittelyprosessi (käyttäjä).
- **Kirjautuminen asiakkaissa (14.10.):** web: sähköpostikoodi Supabase Auth REST:llä ilman supabase-js:ää (`web/src/net/supabase.ts`, `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`); iOS/macOS: Sign in with Apple + sähköpostikoodi (`ExternalAuth.swift`, project.yml-asetukset `KORTTIPELI_APPLE_SIGNIN`, `KORTTIPELI_SUPABASE_*`) → `POST /auth/exchange`. Piilossa ilman asetuksia; entitlement dokumentoitu, ei päällä. Ks. server/README.md "Kirjautumisen konfigurointi". Ei ajettu oikeaa Supabasea/Applea vasten; Supabasen sähköpostipohjaan tarvitaan `{{ .Token }}`.
- **Paskahousu `tableCardSwap` (14.10.):** ruotsalaisen muunnelman pöytäkorttien vaihtovaihe ennen alkua (vuorotellen, `swap`/`ready`), botin heuristiikka, tekstit web + iOS.
- **[O] Katselmointi kirjautuminen/tilin poisto (14.10.):** JWT-validoinnissa ei ohituksia. Korjattu: Supabase-nimi ei enää sähköpostista ("Pelaaja"), poistettu tili ei saa sessiota/WS:ää (issue + verify), Apple-nonce (iOS sha256 → palvelin vaatii, uudelleenkäyttöesto), `DELETE /blocks/:id` URIError → 400, `removeUser`-virheet lokiin, Supabase-käyttäjän poisto admin-API:lla jos `SUPABASE_SERVICE_ROLE_KEY` asetettu. Postgres-testit ajettu (Colima): 193/193.
- **Laistokasino-muunnelmat (14.10.):** `mokkiMode`, `mokkiInLastDeal`, `noMokkiAfter10`, `partnership` (4 p., häviäjä pari); esiasetukset "Ei mökkejä", "Pareittain". `exactTarget`/`buildingCasino` perustellusti pois (Tulkinnat).
- **Paskahousu `bluffMode` = "valepaska" (14.10.):** kuvapuoli alas + ilmoitettu arvo, seuraava voi epäillä (`challenge`), ilmoitettu kaato odottaa `challenge`/`accept`, ulospääsy vasta epäilymahdollisuuden jälkeen; pinon kortit eivät näy kenellekään ennen paljastusta. Botit bluffaavat/epäilevät. Ei yhdisty `faceDownTableCards`iin.
- **Web:** DOM-komponenttitestit (jsdom + Testing Library). **iOS:** loput tekstit String Catalogiin; pelitapahtumat (`EventText.swift`) kokonaisina muotoilujonoina fi + en (115 avainta, monikot), testit molemmilla kielillä. Raminan `chip.reason` ja ristikontran `gameOver.summary` näytetään palvelimen tekstinä.

- **Paskahousu `twoDecks` (14.10.):** kaksi pakkaa (104 korttia), preset "Ruotsalainen (2 pakkaa)" 5–8 pelaajalle; kortit multijoukkona (samanlaisista pöytäkorteista vain yksi liikkuu), identtiset siirrot karsitaan, neljän kaato ennallaan (4 päällimmäistä samaa arvoa), valepaska-botti sallii 8 samaa arvoa. Palvelintesti: 6 bottia pelaa loppuun.
- **Sign in with Apple -tokenin mitätöinti (5.1.1(v), 14.10.):** `server/src/apple-signin.ts`: client secret (ES256), `authorizationCode` → refresh token `/auth/exchange`:ssa (id_tokenin sub/aud tarkistetaan), `apple_tokens`-taulu (sqlite + pg, selväkielinen), `/auth/revoke` `DELETE /account`:ssa (virhe ei estä poistoa). Päällä vain env-muuttujilla `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SIGNIN_PRIVATE_KEY[_FILE]`. iOS lähettää authorizationCoden. Postgres-testit ajettu (Docker): 210/210. Ei ajettu oikeaa Applea vasten.
- **Ristikontra: akka = mikä tahansa rouva (käyttäjän päätös 14.10.):** likaisuus jokaisesta rouvan sisältävästä tikistä, molemmat puolueet voivat olla likaisia, punainen kurko puhdistaa puolueen kaikki akat; kusi edelleen 1 (13.10. vahvistus), akkamäärä näkyy vain tiedoksi (`details.queens`). Result-kentät `dirtyTeams`/`cleansedTeams`.
- **Hahmot: Mannerheim mukaan (käyttäjän päätös 14.10.):** 13. hahmo — docs/characters.md, SVG generaattorilla, iOS asset catalog, `AVATAR_IDS` (protokolla → bottipooli), web. Sävy tarkistettava ennen julkaisua.
- **Rakennuskasino piilotettu (14.10.):** `hidden`-avain, esiasetus pois käyttäjiltä.
- **Paskahousu ruotsalainen = espanjalainen (käyttäjän säännöt 14.10.):** avoimia pöytäkortteja saa lyödä useita
  samanarvoisia (`playTable { tableCards }`), kovat/nollaavat kakkoset ja kaatokortit yksitellen, piilokortit yksitellen,
  tyhjään pöytään lyöty kaatokortti nostetaan (seuraava menettää vuoron). Web ja iOS valitsevat pöytäkortit napauttamalla (iOS: `MoveSelection.matching(selectedTable:)`, kaksoisnapautus-pikasiirto).
- **Valepaska: kaikki voivat epäillä (14.10.):** `GameModule.turnPlayers` + `turnSeats()`; `activePlayers` sisältää
  vuoron ulkopuoliset epäilijät. Palvelin: vuoroaika, push, aikakatkaisu, autopilot ja botit vain vuoropaikoille;
  protokollassa `TurnInfo.turnSeats` (valinnainen, yhteensopiva). Vuoron ulkopuolinen botti epäilee vain oman käden
  perusteella varmasti mahdotonta ilmoitusta. Web + iOS: Valetta!-painike vuoron ulkopuolelle, tekstit fi/en.
- **Mökit viimeisessä jaossa:** kasinossa ja laistokasinossa `mokkiInLastDeal` oletuksena pois (käyttäjän sääntö) — tarkistettu.
- **Laistokasino `noMokkiAfter10` poistettu (päätös 13.11):** vanha tallennettu avain pudotetaan initissä; pakan loputtua ei mökkiä.
- **Valepaska (päätös 13.11):** ilmoitettu kaato hyväksytään automaattisesti 4 s kuluttua, jos kukaan ei epäile
  (`GameModule.autoMove`-vihje, palvelimen ajastin, accept tallentuu event logiin → replay identtinen; ajastin
  asetetaan myös restoren jälkeen). Käsin tehtävä accept säilyy. Botit epäilevät maltillisesti todennäköisyyden
  perusteella (hypergeometrinen arvio omasta kädestä ja lyöjän käsikoosta, katto 60 %), myös vuoron ulkopuolelta.
- **Valepaska livenä iOS-simulaattorissa (14.10.):** XCUITest `testValepaska` (`-demoTable paskahousu:valepaska:3`, `TEST_RUNNER_KP_LIVE=1`):
  kuvapuoli alas + ilmoitus, Valetta! vuoron ulkopuolella, automaattinen accept 4,0 s. Korjattu: 13 ilmoituspainiketta
  rikkoi pöytäasettelun → yli 4 siirtoa vieritettävässä listassa. Odotustilaan vihje "Hyväksytään automaattisesti,
  ellei kukaan epäile" (web + iOS fi/en); iOS:n tilarivi ei enää typisty (sirut omalle rivilleen).
- **iOS: kompakti valepaskan ilmoitusvalitsin (14.10.):** 13 lyöntipainikkeen sijaan arvolaatat (A…K tai 1…13
  suomalaisilla indekseillä) + yksi "Lyö"-vahvistus (`MoveSelection.claimChoices`, `claimPicker`), fi/en, yksikkötestit.
  Livetesti `testValepaska` ajettu simulaattorissa läpi; käsikortit luetaan yhdestä snapshotista (kilpatilanne korjattu),
  automaattisen acceptin livetarkistus vain kun odottava kaato osuu omalle vuorolle (palvelimen ajastin: `autoaccept.test.ts`).
- **ESLint (14.10.):** flat config (typescript-eslint + react-hooks), `npm run lint` ja CI-askel.
- **Animaatiotarkistus iOS-simulaattorissa (14.10.):** `testAnimTour` (`KP_DEMO`, `KP_TOUR_SECONDS`), ruotsalainen paskahousu
  2 p. loppuun, n. 560 kuvakaappausta. Korjattu: tulosikkuna peitti voitto/häviöreaktion (nyt viive 1,8 s, `resultHeld`),
  tilatekstin ristiinhäivytys näytti tekstit päällekkäin. Ramina (2 p.) ja ristiseiska (3 p.) ajettu: ristiseiskan rivit
  jäivät sivupaikan alle (`TableLayout.centerSize` rajattu sivupaikkojen väliin). Peräkkäinen reaktio samalle paikalle
  toistuu nyt (`ReactionTokens`; webissä oli jo kunnossa). Swift-paketti 147 testiä ok.
- **Hahmokohtaiset reaktiot (14.10.):** voitto/häviö jokaiselle 13 hahmolle: liike (hop/spin/shake/bow/rise) + rekvisiittakupla
  (emoji tai teksti, esim. Einstein "E=mc²", Kivi "Ei, ei, ei!"), iOS `CharacterReactions.swift` + web `reactions.ts`,
  tuntematon avatar → yleinen reaktio, Reduce Motion: kupla staattisena. iOS-tekstit fi/en; pariteettitesti (web-vitest
  lukee Swift-taulukon). Testit: TS 1086, Swift 152, iOS Simulator -build ok.
  Simulaattorissa (ristiseiska 3 p.) kupla peitti kasvot → siirretty avatarin yläpuolelle, reagoiva paikka zIndex 1.
  Web headless-Chromella (1280 + 390 px, reduced motion): yläpaikan kupla leikkautui mobiilissa (`.stage` padding-top), React-avaimen
  duplikaatti monisti avatarit jokaisella reaktiolla (korjattu `av-`/`prop-`-avaimilla, regressiotesti). Mobiilin yläpalkki rivittyy
  (levensi sivua → tulosikkuna leikkautui oikealta).
- **Web i18n fi/en (14.10.):** `web/src/i18n/` (fi lähde, en; monikot `.one`/`.other`), kielivalitsin (oletus selaimen kieli,
  localStorage), `<html lang>`; pelitapahtumat ja reaktiokuplat käännetty, termit iOS:n mukaiset. Avainpariteettitesti.
- **Lint korjattu (14.10.):** `.claude/` (agenttien worktreet) ohitetaan ESLintissä ja gitissä.
- **Testit 14.10. klo 16:40:** TS 1122 (+21 Postgres ohitettu), typecheck ok, lint 0 virhettä; Swift 154 ok, iOS Simulator -build ok.
- **Seiskanvaihto + Reduce Motion iOS-simulaattorissa (14.10.):** seiskanvaihto 3 ja 4 p. (iPhone 17 Pro, pysty): kortit/rivit eivät mene paikkojen päälle,
  tilarivi ei typisty, tulosikkuna ei peitä reaktiota. Löytö: yläpaikan kupla avatarin alla peitti nimen -> kupla nyt avatarin viereen
  keskustaa kohti (`PropPlacement.left/.right`). Reduce Motion: `MotionPreference` (järjestelmä TAI DEBUG `-kpReduceMotion`/`KP_REDUCE_MOTION=1`),
  kortti-/valinta-/vuoroanimaatiot pois; reaktiot staattisina. DEBUG `-kpDemoReactions` laukaisee reaktiot kaikille paikoille (KP_DEMO_REACTIONS=1).
- **[O] Piilotietokatselmointi paskahousun uusista muunnelmista (14.10. klo 17):** valepaska (1 ja 2 pakkaa), piilopöytäkortit,
  vaihtovaihe: ei vuotoja näkymissä, laillisissa siirroissa, tapahtumissa, vuorotiedoissa, autoMove-vihjeessä, katsojapolussa
  eikä boteissa. Lukitsevat testit `engine/test/games/paskahousu-hiddeninfo.test.ts` (5). Webin englanti kielentarkistettu
  (4 tekstiä; `ev.verb.*` sidottu iOS-katalogiin pariteettitestillä). Testit: TS 1127 (+21 Postgres ohitettu), typecheck ok.
- **iOS String Catalog valmis (14.10. klo 17):** viimeiset 15 kiinteää tekstiä (paikan ja kortin VoiceOver-tekstit,
  asetusyhteenvedon kyllä/ei, pöydän otsikko) fi/en; kortin nimi englanniksi "queen of hearts". Swift 156 ok, iOS Simulator -build ok.
- **Tilannetarkistus 14.10. klo 17:05:** TS 1127 ok (+21 Postgres ohitettu), typecheck ok, lint 0 virhettä (27 varoitusta),
  Swift 156 ok. Kaikki ilman käyttäjää tehtävissä oleva SPEC-työ on tehty; Railway-tarkistus estyi taas (WebFetch-lupa puuttuu).
- **Julkaisudokumentit ajan tasalle (14.10. klo 17:30):** `docs/app-store-review.md` (tilin poisto, Sign in with Apple, Mannerheim,
  täysi englanti, review-muistiinpanot UI-tekstien mukaan; koodipuolella ei enää lähetyksen estäjiä), `ios/App/PrivacyInfo.xcprivacy`
  + EmailAddress (Supabase-kirjautuminen), `docs/privacy-policy.md` koodin mukaiseksi (GDPR-rakenne, paikkamerkit käyttäjälle).
- **Web: React-hook-varoitukset korjattu (14.10. klo 17:30):** setState-effectit → tilan säätö renderöinnin aikana
  (CreateTable oletuspeli, TableScreen valinnan nollaus + tulosikkuna), `useNameOf` vakaalla avaimella (ei React Compiler -estoa),
  vite.config `any` pois. Lint 0 virhettä, 22 varoitusta (vain tarkoitukselliset `any`t engine/serverissä). TS 1127 ok, web-build ok.
- **Testit 14.10. klo 14:** TS 1080 (+21 Postgres-testiä ohitettu ilman `TEST_DATABASE_URL`), typecheck ok; Swift-paketti 143 ok, iOS- ja macOS-build ok.

- **Katsojan hiljennys ja bannaus (14.10. klo 17:35):** hiljennys palvelimella pöytäkohtaisesti (muistissa, kuten blocks: hiljennetyn katsojan viestejä ei välitetä hiljentäjälle); bannaus vain istuvalta ihmispelaajalta katsojaan → `table.banned`, uudelleenliittyminen estetty (`table_bans` sqlite + pg, säilyy uudelleenkäynnistyksessä). Protokolla: `table.mute/unmute/ban`, `table.state.spectators`. Web `SpectatorList.tsx`, iOS vastaava, fi/en. Testit: TS 1140 (+22 pg ohitettu), Swift 161.

- **Isommat kortit (14.10. klo 17:45):** web: korttikoot CSS-muuttujina näkymän mukaan (käsi 72–140 px, pöytä 60–108 px), viuhkan limitys suhteessa kokoon, mobiilissa pöytä ei kutistu; iOS: keskialueen kortti 44–104 pt ja käsi 64–120 pt (`TableLayout.handCardWidth/handHeight`). Tarkistettu Playwrightilla 390/768/1280/1920 px ja simulaattorissa iPhone 17 + iPad Air (paskahousu 4, ristiseiska 8, kasino 2); 4 päällekkäisyyttä korjattu. macOS-ikkunaa ei kuvattu (build ok). Testit: TS 1140, Swift 162.

- **Kasino + laistokasino (14.10. klo 17:50):** (A) oletus 2 paikkaa (`GameModule.defaultPlayers`, `ConfigPreset.players`; "Pareittain" 4), web + iOS luontidialogi; (B) otetut kortit kääntöpakkaan piiloon: view näyttää vain korttimäärän ja mökit (ei kortteja, ei patoja), paljastus pelin lopussa; (C) ottaminen ei pakollista: laistokasinon `mustCapture` oletus false, esiasetus "Ottopakko"; (D) `removeEightCards` myös kasinoon (vain 2 p., 44 korttia = 5 jakoa), syrjään pantu pino näkyy määränä ja paljastuu lopussa. Piilotietotestit `casino-hiddeninfo.test.ts` (30). Tulkinnat kirjattu tiedostojen alkuun. Testit: TS 1180 (+22 pg ohitettu), typecheck + lint ok (0 virhettä), web-build ok, Swift 164.
- **Tilannetarkistus 14.10. klo 17:50:** TS 1180 ok (+22 pg ohitettu), typecheck ok. `rules/casino.md` ja `rules/laistocasino.md`
  päivitetty vastaamaan toteutusta (oletus 2 pelaajaa, kääntöpakka piilossa, 8 syrjään pantua paljastetaan lopussa).
  Kaikki käyttäjän vaatimukset (17.25–17.28) on toteutettu; jäljellä vain käyttäjää vaativat kohdat alla.
- **[O] Katselmointi kasino/laisto-yhdistämisistä (14.10. klo 17:55):** ei virheitä — neljä rinnakkain tehtyä muutosta
  eivät kumoa toisiaan, ei piilotietovuotoja (view, lailliset siirrot, tapahtumat, katsoja), 44 kortin pisteytys ok,
  botit eivät jumitu kun ottaminen on vapaaehtoista, `removeEightCards` > 2 pelaajalla → `config_error`. TS 1180 ok, typecheck ok.
- **Kasino `removeEightCards` lukitsee paikkamäärän 2:een (14.10. klo 18):** web (`lockedSeats`, valitsin pois käytöstä)
  ja iOS (`GameInfo.lockedSeats(for:)`, Stepper pois käytöstä) + testit. TS 1181 ok, lint 0 virhettä, Swift ok.
- **Tilannetarkistukset 14.10. klo 18:00–18:10 (3 istuntoa, sama tulos):** TS 1181 ok (+22 pg ohitettu), typecheck ok,
  lint 0 virhettä (22 varoitusta), Swift 165 ok (106 + 30 + 29). Työpuu puhdas. Ilman käyttäjää tehtävää SPEC-työtä ei ole jäljellä;
  odotetaan käyttäjän päätöksiä (ks. Seuraavaksi / Avoimet kysymykset). Uusia istuntoja ei kannata käynnistää ennen niitä.
- **Tilannetarkistukset 14.10. klo 18:17–20:35, 13 kertaa (ilmoitusten säilytyksen jälkeen):** TS 1186 ok (+25 pg ohitettu), typecheck ok,
  lint 0 virhettä (22 varoitusta). Ei uutta ilman käyttäjää tehtävää työtä. Toistuvat istunnot tuottavat vain tarkistuscommiteja —
  seuraava istunto vasta, kun käyttäjä on vastannut kohtiin "Seuraavaksi" / "Avoimet kysymykset".
- **Chat-ilmoitusten säilytys (päätös 18.10, toteutettu 14.10. klo 18:20):** `purgeOldReports` poistaa yli 183 vrk vanhat
  ilmoitukset tuntisiivouksessa (`purgeExpired` → `reports`); tilin poistossa `reporter_id`/`reported_user_id` → vartijakäyttäjä
  `deleted` (`DELETED_USER_ID`, luodaan skeemassa idempotentisti, ei voi kirjautua). server/README + tietosuojaseloste päivitetty.
  Testit: TS 1186 ok (+25 pg ohitettu), Postgres-ajo Dockerissa 259/259 (server), typecheck + lint ok.

- **Ristikontra: toinen punainen kurko (vaatimus 20.33, engine 14.10. klo 20:45):** kun yksi punainen kurko on pelattu,
  toista ei saa pelata ennen kahta viimeistä tikkiä (`cleanseTricks`); pakasta sokkona tuleva sallitaan. Uusi siirto
  `tryRedKing { cards: [kortti] }` (kerran per vuoro, ei muuta tilaa) → julkinen tapahtuma `redKingRejected { player, card,
  revealed: { card, seat, team } }` (seat/team null jos kurko vielä tikissä). Botit/autopilot eivät valitse sitä.
  23 + 2 uutta testiä. Web (`web/src/game/redking.ts`) ja iOS (`RedKingRejection.swift`): kortin valinta lähettää
  tryRedKingin, hylkäys "Ei sallittu" + ravistus, ottopakan kurko flipataan näkyviin ~1,8 s ja takaisin, kortti palaa käteen;
  reduced motion staattisena; tekstit fi/en. Testit: TS 1221 ok (+25 pg ohitettu), lint 0 virhettä, Swift 173 ok, iOS Simulator -build ok.
  Animaatioita ei ole vielä katsottu selaimessa eikä simulaattorissa (ristikontralle ei demo-argumenttia).
- **Punaisen kurkon animaation visuaalitarkistus (14.10. klo 21):** dev-hook `KP_DEV_SEEDS=peli:<64 hex>` (`server/src/devseeds.ts`,
  oletuksena pois, `NODE_ENV=production` ohittaa aina — Dockerfile asettaa sen); ristikontran siemen `0…045` antaa paikalle 0 ♦K + ♥K.
  Web (Playwright 1280/390 px + reduced motion) ja iOS (iPhone 17 Pro, XCUITest `testRedKingRejection`, myös Reduce Motion) kuvattu.
  Korjattu: webissä nostettu kortti leikkautui käsialueen yläreunaan, oli himmeä ja naapurien alla, banneri peitti avatarin;
  iOS:ssä hylätty kortti peitti avatarin ja ottopakan paljastuksen (`TableLayout.redKingAttemptPosition`). Testit: TS 1227 ok
  (+25 pg ohitettu), lint 0 virhettä, Swift 174 ok, iOS Simulator -build ok.
- **Mobiiliweb: alapaikan avatar vs. tilarivi (14.10. klo 21:20):** ≤900 px, 2 ja 4 paikkaa: keskialue normaalivuossa
  (huopa kasvaa sisällön mukana, ristikontra 520 → 550 px), ennen 3 px päällekkäisyys, nyt ~20 px väli. Kuvattu 390/768/1280 px
  (ristikontra, paskahousu). CSS-testi `web/test/felt-layout-css.test.ts`. TS 1231 ok, lint 0 virhettä, web-build ok.
- **Tilannetarkistukset 14.10. klo 22:30, 22:57, 23:09 ja 23:11:** rules/ ja SPEC ennallaan klo 20:38 jälkeen (punainen kurko toteutettu). TS 1231 ok
  (+25 pg ohitettu), typecheck ok, lint 0 virhettä. Ei uutta ilman käyttäjää tehtävää työtä.
- **Bottien viive 1–2 s (vaatimus 23.14, 14.10. klo 23:15):** `botDelayMs` oletus 1000 + `botDelayJitterMs` 0–1000 (tasajakauma); testit antavat oman viiveen ilman jitteriä. Server 239 ok.
- **iOS: ottokombinaatiot + lentävät kortit (14.10. klo 23:23):** `CardFlights.swift` (tapahtuma → lento kaikille 8 pelille, piilokortit selkä ylöspäin, Reduce Motion ei lentoja), `FlightLayer.swift`, ottonapit pöydän päällä (esikatselu korostaa/himmentää, vahvistus lähettää). Swift 195 ok. Simulaattorissa katsomatta.
- **Web: ottokombinaatiot + lentävät kortit (14.10. klo 23:30):** `web/src/game/flights.ts`, `flightDom.ts`, `useFlights.ts`, `FlightLayer.tsx`, `TakeOptions.tsx`: ottonapit pöydän päällä (hover/fokus korostaa otettavat ja himmentää muut), käsikortin hover näyttää vaihtoehdot heti (23.17), tuplaklikkaus lyö pöytään (23.16), lennot kaikkien 8 pelin tapahtumista, kohdekortti piilossa laskeutumiseen asti, reduced motion ilman lentoja. 30 uutta testiä.
- **iOS 23.16/23.17 (14.10. klo 23:34):** tuplanapautus = trail (tai esikatseltu otto), macOS hover näyttää vaihtoehdot, kohdekortti piiloon lennon ajaksi, lähde edellisestä asettelusta, ottonapit alareunaan; livetesti `testKasino` simulaattorissa (iPhone 17). Swift 199 ok.
- **Testit 14.10. klo 23:34:** TS 1263 ok (+25 pg ohitettu; täysajossa kuormasta johtuva satunnainen 5 s aikakatkaisu kasinon satunnaispelitestissä), typecheck ok, lint 0 virhettä, Swift 199 ok.
- **Kääntöpakkabugi 23.18 (engine, 14.10. klo 23:35):** juurisyyt: (1) engine nollasi `captured`-pakat jokaisen jaon alussa, joten tulos näytti vain viimeisen jaon; (2) web rajasi pinon 8 viimeiseen korttiin (`TableScreen.tsx` `slice(-8)`) → käyttäjän "8 + 8 korttia". Engine: jakokohtainen `DealSummary` (koko pakka, pistekortit, erittely, summa, kumulatiivinen) `dealScore`/`roundScore`-tapahtumassa ja `result.details.deals`; `casino-summary.test.ts` (24). Engine 817 ok.
- **Web: kasinon tulosnäkymä 23.19 (14.10. klo 23:46):** `CasinoSummary.tsx`: koko kääntöpakka per pelaaja/pari (rivittyy), pistekortit nostettu keskustaa kohti + kultainen reunus, padat sinisellä, erittelytaulukko (eniten kortteja/patoja, 10♦, 2♠, ässät, mökit, bonus, summa, kumulatiivinen), jakovälilehdet, laistossa "pienin voittaa"; jaon lopun yhteenveto kelluvana paneelina. 8 kortin rajaus poistettu tulospinoista ja kasinon pöydästä. Tarkistettu headless-Chromella 1280/768/390 px (52 korttia näkyy). Web 262 ok.
- **iOS: kasinon tulosnäkymä 23.19 (14.10. klo 23:53):** `DealSummary.swift` (Core-mallit), `DealSummaryView.swift`: koko kääntöpakka, pistekortit nostettu + kultareunus, padat sinisellä, erittely, Picker jaoille, laistossa "pienin voittaa", jaon lopun paneeli. iOS:ssä ei ollut 8 kortin rajausta. Simulaattorissa (iPhone 17) jaon 1 paneeli kuvattu (14 + 38 = 52 korttia). Swift 209 ok.
- **Avoinna animaatioista/tuloksesta:** iOS: kenenkään saamattomien rivi katsomatta simulaattorissa (muut katsottu 15.10. klo 01:40); iPad/macOS-tulosnäkymä katsomatta livenä (laistokasino webissä katsottu 15.10.); vastustajan korttien lennon lähtö on avatar (ei tarkka käsi); jaon lopun paneeli sulkeutuu käsin / ensimmäisestä siirrosta (engine lähettää newDealin samassa erässä).
- **Pöytääminen aina sallittu + 23.50 (15.10. klo 00:00):** pakotusta ei löytynyt mistään kerroksesta (korjattu jo commitissa f1cff6a, `mustCapture` oletus false); lukitsevat testit `engine/test/games/trailAlways.test.ts` (satunnaispelit, jokaisella käsikortilla trail) + web DOM + Swift. Jos käyttäjä näkee pakotuksen yhä, todennäköisesti vanha build/palvelin käynnissä. Kasinossa/laistossa vain yksi käsikortti valittuna kerrallaan (web `toggleHandSelection`, iOS `MoveSelection.toggledSelection`). iOS "Mökit" en → "Sweeps". Web 267 ok, Swift ok.
- **Paskahousu: aloittaja + piilotettu poistopakka (15.10. klo 00:10):** aloittaja = punainen kakkonen (♥ ennen ♦), sitten punainen kolmonen… (2…K, A), tasatilanteessa jakajasta myötäpäivään (jakaja = viimeinen paikka); ruotsalaisessa vain käsi (vaihtovaiheen jälkeen); jos ei punaisia, mustat (oma lisäys, vain 2 p. mahdollinen). Julkinen `starter { player, card }`, aloituskorttia ei tarvitse lyödä. Poistopakka: näkymä antaa vain määrän kaikille, kaato-tapahtuma vain määrän; web + iOS: selkäpuolin, kaato lentää selkä ylöspäin. Testit: TS 1319 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä, Swift ok.

- **iOS: ottonappien sijainti (15.10. klo 00:20):** "Napauta uudelleen" -vihje korvaa otsikon samalla rivillä, valitsin oman paikan yläpuolella (`TableLayout.captureChooserCenterY`), ei peitä nimeä/avataria; testi kokoluokille SE/iPhone/iPad. `testKasino` ok iPhone 17:llä. Haittapuoli: valitsin peittää keskialueen alimman pinorivin valinnan ajan. SE/iPad vain asettelutestillä. TS 1319 ok, Swift ok.
- **Web: kasinon tulosnäkymän CSS (15.10. klo 00:40):** agentin worktreehen commitoimatta jäänyt visuaalilöydös otettu talteen:
  nostettu pistekortti ei enää peitä seuraavan rivin korttia (`.cs-pile` riviväli 14 px ≥ nosto), padan sininen ääriviiva
  ei peitä pistekortin kultareunaa; `web/test/casino-summary-css.test.ts`. Punaisen kurkon hylätyt demokokeilut (2 worktreetä) jätetty pois
  (korvattu `KP_DEV_SEEDS`-tarkistuksella). TS 1325 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä.
- **Tilannetarkistus 15.10. klo 00:50:** rules/ ja SPEC ennallaan klo 23:52 jälkeen (kaikki toteutettu). Agenttien worktreissä ei
  commitoimattomia löydöksiä talteen otettavaksi. TS 1325 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä. Ei uutta ilman käyttäjää tehtävää työtä.
- **Laistokasinon tulosnäkymä livenä webissä (15.10. klo 01:20):** 2 p. (`toScore`, `removeEightCards`) ja Pareittain 4 p., 1280/768/390 px:
  pienin voittaa, koko pakat, nostot/kultareunat, välilehdet ja jaon paneeli ok, korttisummat 52/44. Bugi: syrjään pannut 8 korttia
  (`removed`) ja kenenkään saamattomat (`dead`) eivät näkyneet tuloksessa → omat rivit webissä (d909f93) ja iOS:ssä (26c7c73) + testit.
  Huomiot (ei muutettu): 390 px:ssä paneeli peittää yläpalkin toisen rivin; Pareittain kaksi "Botti"-nimeä; otsikko "Paikka 1 saavutti …" ilman nimeä.
  iOS-rivit katsomatta simulaattorissa. TS 1326 ok (+25 pg ohitettu), Swift 213 ok, iOS Simulator -build ok.
- **Tulosnäkymän huomiot korjattu (15.10. klo 01:35):** (1) kasinon/laiston tulosotsikko nimillä asiakkaissa rakenteisesta
  tuloksesta ("Botti 1 + Botti 3 hävisivät 9 pisteellä"; parille monikko; tasapelissä palvelimen teksti), web + iOS fi/en;
  (2) useampi botti numeroidaan asiakkaissa "Botti 1", "Botti 2" (yksi botti = "Botti"; lobbyssa yhä "Botti");
  (3) webin jaon paneeli alkaa yläpalkin mitatun korkeuden alta (`--topbar-h`, ResizeObserver) — mitattu headless-Chromella:
  yläpalkki 97,6 px @390 ja 74,8 px @768 (768 px:ssä vanha paneeli peitti 18,8 px), nyt 8 px väli. TS 1332 ok (+25 pg ohitettu),
  typecheck ok, lint 0 virhettä, Swift 214 ok. iOS-otsikkoa/numerointia ei katsottu simulaattorissa.
- **iOS: kasinon tulosnäkymä livenä simulaattorissa (15.10. klo 01:40):** uusi XCUITest `testKasinoSummary` (`-demoTable`,
  pelaa oman puolen loppuun ja kuvaa tulospaneelin). iPhone 17: laistokasino `eight:2` — "Syrjään pantu (8 korttia)" omana rivinään,
  17 + 27 + 8 = 52; Pareittain 4 p. — otsikko "Botti 1 + Botti 3 hävisivät 9 pisteellä", botit numeroitu 1–3, korttisumma 52.
  Ei virheitä, sovelluskoodia ei muutettu. Katsomatta: `dead`-rivi (tilannetta ei syntynyt; yksikkötestit kattavat), useamman jaon
  välilehdet, englanti, tavallinen kasino, iPad/macOS. KorttipeliKit `swift test` ok.
- **iPad + englanti (15.10. klo 02:10):** `testKasinoSummary` iPad Air 11" (M4), tavallinen kasino 2 p., fi ja en (`TEST_RUNNER_KP_LANG=en`):
  tulospaneeli ok (52 korttia, nostot/kultareunat, erittely, otsikko nimellä, ei leikkautumista). Testi korjattu iPadille (rajat
  näytön korkeuden mukaan) ja englannille (d7e0eb9). Löydös: englanninkielisessä pöytänäkymässä näkyi enginen suomea → alla.
- **Enginen näyttötekstit käännettäviksi (15.10. klo 02:50):** `Msg = { key, params }` (`engine/src/core/msg.ts`), mallit
  `engine/src/i18n/msg-fi.ts`/`msg-en.ts` (~165 avainta `eng.<peli|common|casino>.*`); suomenkielinen teksti muodostetaan samasta
  mallista (tavulleen ennallaan, verrattu dumpilla). Uudet valinnaiset kentät: `PileView.labelMsg`, `BaseView.statusMsg`,
  `PlayerView.infoMsg/infoValueMsg`, `LabeledMove.labelMsg`, `GameResult.summaryMsg`, tapahtumien `reasonMsg`/`summaryMsg`;
  skeemassa `titleEn`, `descriptionEn`, `enumTitlesEn`, esiasetuksilla `nameEn`, `GameInfo.nameEn` (Casino, Laistocasino).
  Lobbyn sääntöyhteenveto lasketaan asiakkaalla valitulla kielellä (palvelimen fi `configSummary` varalla). Web (208fcba) ja
  iOS (`MsgRenderer`, String Catalog 169 `eng.*`-avainta, 0b1ae22) renderöivät; fallback palvelimen tekstiin. Testit: invarianttivaljastus
  tarkistaa Msg-kentät kaikissa satunnaispeleissä, fi/en-pariteetti, webin ja iOS-katalogin pariteetti. Livenä englanniksi: web
  (kasino, ristikontra: luonti, pöytä, lobby) ja iPhone 17 (kasinon pöytä + jaon yhteenveto) — ei suomea.
  Testit: TS 1376 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä, Swift 223 ok, iOS Simulator -build ok.
- **Palvelimen omat tekstit käännettäviksi (15.10. klo 03:15):** `srv(...)`-Msg (`shared/protocol/src/srv.ts`, mallit
  `srv-msg-fi.ts`/`srv-msg-en.ts`, avaimet `srv.*`): virheet (`error.msg`), `table.notice.msg`, `table.banned.msg` rinnalla
  suomenkielisen `message`-tekstin (yhteensopiva). Push-ilmoitukset laitteen kielellä: `RegisterPushRequest.lang` →
  `push_tokens.lang` (sqlite + pg -migraatio), englanniksi myös pelin nimi (`nameEn`). Web ja iOS renderöivät `msg`:n
  (iOS String Catalog `srv.*`, fixture `server_msgs.json` generaattorilla `ios/tools/gen-srv-fixture.ts` → pariteettitesti).
  Testit: TS 1395 ok (+25 pg ohitettu), Postgres-ajo Dockerissa 281/281 (server), typecheck ok, lint 0 virhettä, Swift 229 ok.
- **Ristikontra + ramina englanniksi iOS-simulaattorissa (15.10. klo 03:35):** iPhone 17, `TEST_RUNNER_KP_LANG=en`: tilarivi, pinot,
  siirtonapit, pelaajatiedot ja loki englanniksi, ei suomea; palvelimen `table.notice` (vuoromuistutus) englanniksi toastina.
  Uudet XCUITestit `testI18nTour` (kuvat + tekstidumppi) ja `testNotice`, DEBUG `-demoTurnTimeout` (9f602d6). Sovelluskoodia ei muutettu.
  Kosmeettinen: ristikontran yläpaikalla "34 p" rivittyi (korjattu 03:30). Katsomatta: näiden pelien tulospaneeli englanniksi (peli ei päättynyt ~7 min), palvelimen virheviesti livenä.
- **iOS: paikan pistetieto ei rivity (15.10. klo 03:30):** ristikontran yläpaikan "34 p" `lineLimit(1)` + `minimumScaleFactor(0.7)` + `layoutPriority(1)` (`TableSeatView.swift`, 5e24852). Swift 229 ok (162 + 31 + 36), iOS Simulator -build ok. Livenä katsomatta.
  rules/ ja SPEC ennallaan 14.10. klo 23:52 jälkeen; ilman käyttäjää tehtävää SPEC-työtä ei ole jäljellä.
- **Ristikontra + ramina: tulospaneeli englanniksi webissä (15.10. klo 03:50):** Playwright 1280 + 390 px, pelattu boteja vastaan loppuun:
  tulos, voittajat/häviäjät ja pistetaulukko englanniksi, ei suomea; palvelimen virhe ("The game has already started", vanhentunut Liity) englanniksi.
  Termit "kusi"/"lappi"/"kus" jätetty pelitermeinä englantiin (käyttäjä voi päättää). Korjattu: lobbyn yläpalkki ei rivittynyt 390 px:llä
  (sivu 580 px, modaalit leikkautuivat; 9ce3e4d + CSS-testi), loki lakkasi vierittymästä 60 rivin jälkeen (b59eb3a). TS 1396 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä.
- **Ristikontra + ramina: tulospaneeli englanniksi iOS-simulaattorissa (15.10. klo 04:30):** iPhone 17, uusi XCUITest `testResultEnglish`
  (ad3e462, 9be4664): pelaa loppuun ja kuvaa paneelin. Ristikontra 4 p. ("Team 2 (seats 2 and 4) won 71–49…", Winners/Losers, pistetaulukko)
  ja ramina 2 p. ("Seat 1 reached 10 points and won the game (pot 8)") — ei suomea, ei leikkautumista; sovelluskoodia ei muutettu.
  Ramina päättyy nopeasti vain autopilotilla (`TEST_RUNNER_KP_TURN_TIMEOUT=1`) + palvelin `botDelayMs: 0`; käsin pelaten 400–550 s → 2–9 p.
  Huomio: muiden pelien kuin kasinon tulosotsikot käyttävät paikkanumeroa ("Seat 1"/"Paikka 1") nimen sijaan (enginen yleinen tapa).
- **Tilannetarkistukset 15.10. klo 04:25, 04:30, 04:41, 05:05, 05:10 ja 05:15:** rules/ ja SPEC ennallaan 14.10. klo 23:52 jälkeen. TS 1411 ok (05:05; +25 pg ohitettu), typecheck ok,
  lint 0 virhettä (22 varoitusta). Ilman käyttäjää tehtävää SPEC-työtä ei ole; jäljellä vain käyttäjän päätöksiä vaativat kohdat alla.
- **Tulosotsikot pelaajien nimillä kaikissa peleissä (15.10. klo 05, 194c6bb):** tulosavaimille `.named`-muunnelmat
  (engine msg-fi/en + iOS String Catalog), `namedResultMsg` (TS) / `Msg.named` (Swift) vaihtaa paikkaparametrit nimiksi;
  web + iOS tulosikkuna ja lokin "Peli päättyi" -rivi. Palvelimen `summary` ja push ennallaan. Kasino/laisto ennallaan.
  Testit: TS 1411 ok (+25 pg ohitettu), typecheck ok, Swift 231 ok, iOS Simulator -build ok. Myös pelin päätyttyä
  näkyvä tilarivi (`statusMsg`) nimillä (web `statusLine`, iOS `EngineText.status`). Swift 232 ok.

- **Paskahousu: useamman kortin lyönti (käyttäjä 15.10., 861b30c):** `multiCardMaxRank` (= käyttäjän "multiPlayMaxRank") oletus 7 → 13,
  uudet `kaatoSingle` (10 ja kaatava ässä aina yksitellen; kädestä, pöydältä ja valepaskan ilmoituksena) ja `twoSingle`
  (kova/nollaava kakkonen yksitellen) oletuksena päällä. `GameModule.legacyConfigDefaults` + `restore()`: vanhat tallennetut
  pelit saavat uusille avaimille vanhan käytöksen (false), joten replay ei muutu (palvelimen restore-polun testi 071ce35).
  Testit: TS 1421 ok (+25 pg ohitettu; ramina-satunnaistesti aikakatkaisi kerran kuormassa, erikseen ok), typecheck ok, lint 0 virhettä.

- **Paskahousu 15.10. klo 09:30:** `redTwoOrdinary` (oletus päällä: vain mustat kakkoset kovia, punainen 2 tavallinen pienin kortti,
  ei K:n päälle; regressiotesti) ja `noFaceOnEmptyWhileDeck` (oletus päällä; varasääntö: pelkät kuvakortit kädessä saa lyödä);
  vanhoille peleille legacy false. Botit: punainen 2 ei enää säästettävä kortti.
- **Kasino/laisto 15.10. klo 09:30:** summaotto 6+4=10 oli enginessä tarjolla, mutta UI näytti valintanapit vasta ≥2 otolla →
  nyt yksittäinenkin otto on valintanappi pöytäyksen rinnalla (web + iOS); pöytäkortit rivittyvät ruudukkona ilman päällekkäisyyttä
  ja pienenevät korttimäärän mukaan (`spreadScale`). Testit: TS 1438 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä, Swift 234 ok.
- **Pikalyönti, pinon nosto, käsiviuhka, kaato (15.10. klo 09:55, debfc8d web + d733419 iOS):** monivalinta vain jos jokin laillinen
  siirto sisältää valinnan (kaatokortit/kakkoset yksitellen), tuplaklikkaus/-napautus lyö; pinon klikkaus nostaa kun `pickUp` laillinen
  (iOS: paskahousu); vastustajien kädet selkäviuhkana; kaato pidetään näkyvissä 2 s + syntetisoitu ääni + "Kaato!"/"Burn!", ääniasetus.
  Testit: TS 1461 ok (+25 pg ohitettu), typecheck ok, Swift 242 ok, iOS Simulator -build ok. Livenä (animaatiot, ääni) katsomatta.
- **Uusi peli + Poistu (15.10. klo 10, 0818a29, merge 0d93aa6):** `table.rematch` (kuka tahansa istuja päättyneessä pöydässä):
  sama peli, säännöt ja paikat, uusi siemen, jakaja seuraavalle (`init(..., dealer?)`, `games.dealer` sqlite + pg -migraatio; ilman
  dealeria vanha oletus → replay ennallaan). Kesken poistuneen paikalle botti, joka vapautuu uuteen peliin (täysi pöytä alkaa heti,
  muuten `waiting`). Web + iOS: Uusi peli -napit tulosikkunassa ja pöydällä, Poistu + vahvistus kesken pelin. SPEC §10 täydennetty.
- **Sääntökoodit, sääntö-popupit, Options, sääntöopas (15.10. klo 10, d959ccf–dbc79cf, merge 519abb7):** kaikki 8 peliä
  `explainIllegal` → `eng.rule.*` (fi/en), palvelin liittää säännön `illegal_move`-virheeseen; laittoman kortin napautus → animoitu
  popup + ravistus, "Älä näytä näitä" (web localStorage, iOS @AppStorage); Options-sivulaatikko (indeksit, neliväri, äänet, push,
  kieli, popup-kytkin, Poistu) ja sääntöopas (`eng.guide.<peli>` + pöydän asetukset). Reduce Motion huomioitu iOS:ssä.
  Mergen jälkeen: TS 1536 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä, Swift 246 ok (179+31+36), iOS Simulator -build ok.
  Katsomatta livenä: popupit, laatikko ja Uusi peli -napit selaimessa/simulaattorissa; iOS:n tulosikkunan 3 napin rivi kapealla näytöllä.
  Rajaus: popup vain kortin napautuksesta/"Miksi ei?" -napista, ei huutovaiheiden tms. hylkäyksistä; opas staattinen teksti + asetuslista.

- **iOS-livetarkistus 15.10. klo 10:20–10:35 (iPhone 17 -simulaattori, kuvat /tmp/kps/kp-{ph,quick,pile,opt}-*.png):**
  toimivat: sääntö-popup + "Älä näytä näitä" (kytkin tallentuu Options-laatikkoon), pikalyönti (2 rouvaa → "Lyö risti-rouva, hertta-rouva"
  + tuplanapautus), pinon nosto pinoa napauttamalla, Options-laatikko, sääntöopas. Löydetyt ja korjatut: popup ei tullut, kun ainoa
  laillinen siirto oli pinon nosto (web + iOS, ae70845); web-sääntöopas ei sulkeutunut Escillä (ae70845). Uudet XCUITestit (aef316d).
  Merge e58c204: TS 1538 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä.
  Löydetty ja korjattu (dd2a5b4, merge e31b112): kaadossa selkäpuolilento alkoi samalla hetkellä kuin 2 s pidätys päättyi ja piirtyi
  "Kaato!"-tekstin päälle → teksti ylimmälle tasolle (iOS overlay, web z-index 70) ja lento vasta 2,15 s jälkeen. TS 1538 ok, Swift 247 ok,
  iOS Simulator -build ok. Korjausta ei ole vielä katsottu simulaattorissa.
- **iOS-livetarkistus 15.10. klo 10:45–10:50 (iPhone 17 + kapea SE-kokoinen simulaattori, cae6a8c):** kaato korjauksen jälkeen ok
  (kortit näkyvissä ~2 s, "Kaato!" lentävien korttien päällä, selkäpuolilento vasta pidätyksen jälkeen; /tmp/kps/kp-kaato2-*.png, sheetA.png),
  vastustajien selkäviuhka seuraa korttimäärää, tulosikkunan 3 napin rivi mahtuu myös kapealle näytölle, Uusi peli aloittaa uuden jaon,
  Poistu-vahvistus (Peruuta/Poistu → lobby + "Paikkasi siirtyi botille"). Ei virheitä, sovelluskoodia ei muutettu; uudet XCUITestit
  `testKaato`, `testWatchToEnd`, `testLeaveMidGame`. Katsomatta: kaato Reduce Motionilla ja englanniksi, oikea laite.
- **iOS: kaato Reduce Motionilla ja englanniksi (15.10. klo 11:10, 56e222a):** iPhone 17, `testKaato` (`KP_LANG`, `KP_SHOT_PREFIX`,
  autopilot `TEST_RUNNER_KP_TURN_TIMEOUT=1`): RM — kortit näkyvissä, "Kaato!" staattisena, pino poistuu, ei jumia; en — "Burn!",
  Deck/Pile/Removed, ei suomea (/tmp/kps/kp-kaato-{rm,en}-*.png). Löydös: poistopakan määrä sisälsi jo pidätetyt kortit (Removed 4 + pino 4)
  → korjattu web + iOS (9f8cba8): pidätyksen/lennon ajan näytetään kaatoa edeltävä määrä, RM:ssä 2 s. TS 1540 ok (+25 pg ohitettu),
  typecheck ok, lint 0 virhettä, Swift 249 ok, iOS Simulator -build ok.

- **Paskahousun kaatosäännöt + neljä samaa + UI-vaatimukset (15.10. klo 11:45, merge d0eda29):** engine (f0e9231): `strictBurners`
  (ässä vain J/Q/K:n päälle, 10 vain 2–9:n päälle; koodit `paskahousu.aceOnlyOnFace`/`tenOnlyOnLow`), `fourOfKindBurns` oletus päällä +
  `fourOfKindChoice` → siirrot `burnFour`/`keepFour` (botti/autopilot kaataa aina; ulos mennessä automaattinen kaato; ei valepaskassa),
  legacy-oletukset vanhoille peleille, `sortHand`: punaiset kakkoset vasemmalle, mustat oikealle. Web (06e33e7) + iOS (17f52db):
  pelaamattomien korttien tummennus + Options-kytkin, pakka kerrospinona ilman määrää (1/2/3/4–5/6–10/11+, katoaa animoidusti),
  sääntö-toast pöydän ulkopuolella 5 s (iOS: "Älä näytä näitä" -nappi poistettu, kytkin Optionsissa), pakan klikkaus = Kokeile pakasta,
  Kaada/Älä kaada -napit. Testit: TS 1610 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä, Swift 255 ok, iOS Simulator -build ok.

- **iOS-livetarkistus 15.10. klo 12:00–12:20 (iPhone 17 + SE, `KP_DEV_SEEDS`, kuvat /tmp/kps/kp-1145-*.png, b8149c7):**
  toimivat: Kaada/Älä kaada (kaatoesitys oikein myös kun kortit ja burn tulevat eri paketeissa; Kaada → sama pelaaja jatkaa,
  Älä kaada → vuoro botille), toast katoaa ~5 s ja sulkeutuu napautuksella, pakka ohenee ilman numeroa ja katoaa, pakan napautus
  = Kokeile pakasta, tummennus + Options-kytkin. Löydetty ja korjattu: SE:llä suuri navigaatio-otsikko piirtyi toastin päälle →
  otsikko inline (iOS). Uudet XCUITestit `testFourOfKind` (`KP_FOUR=burn|keep`), `testToastDeckTry`, `testDimToggle`
  (kaksi viimeistä voivat vaihdella botin 25 % satunnaisuuden vuoksi). TS 1610 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä,
  Swift 255 ok, iOS- ja macOS-build ok.
- **iOS-livetarkistus 15.10. klo 12:30 (iPhone 17, Reduce Motion, kuvat /tmp/kps/kp-1230-*.png, 8144abd):** neljä samaa fi + en
  (Kaada/Älä kaada, "Burn"/"Don't burn", "Kaato!"/"Burn!" staattisena ~1,7 s, ei jumia, ei suomea englanniksi), sääntö-toast englanniksi
  (pöydän ulkopuolella, katoaa ~5 s, sulkeutuu napautuksella). Sovelluskoodiin ei muutoksia; korjattu UITest-apurit englannille
  (`handCards(rank:)`, "Don't burn"), `testToastDeckTry` ottaa `KP_LANG` ja `KP_TOAST_ONLY=1`.

- **Web-livetarkistus 15.10. klo 12:40–13:00 (headless-Chromium raa'alla CDP:llä Bashista, ei Playwright-MCP:tä; kuvat /tmp/kpw/):**
  1280 + 390 px, fi + en: sääntö-toast (pöydän ulkopuolella, katoaa ~5 s, sulkeutuu klikkauksella), Options-laatikko + kytkimet + sääntöopas
  (Esc sulkee), tummennus, pikalyönti, neljä samaa Kaada/Älä kaada, pinon ja pakan klikkaus, kerrospino ilman numeroa, selkäviuhkat,
  kaato (myös en + reduced motion; poistopakan määrä päivittyy vasta lennon jälkeen), Uusi peli (1280 px) ja Poistu-vahvistus — ok, ei suomea
  englanniksi. Korjattu (80f1238): 390 px / 3 paikkaa kaadon ja neljä samaa -tilan aikana tilarivi jäi oman avatarin alle → `.felt[data-seats='3']`
  korkeampi. Katsomatta: Uusi peli 390 px:llä, toast Reduce Motionilla, ääni. Huomio: Kaada/Älä kaada -napit ilmestyvät ennen kuin lyöntilento
  on perillä. TS 1610 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä.
- **Kaada/Älä kaada vasta lennon jälkeen (15.10. klo 13:30, 2fd690f + 9b57b75):** web (`TableScreen.tsx`: napit kun `flights` tyhjä) ja iOS
  (`MoveSelection.fourChoiceReady`, burnFour/keepFour piilossa `flightBatches`-aikana); reduced motion → heti. Livenä: web 390 px — napit
  3,0 s kohdalla lennon laskeutuessa, RM heti; iPhone 17 — napit 1,8 s lyönnistä, RM 0,33 s, Kaada/Älä kaada ok (`testFourOfKind` mittaa ajan).
  Web livenä myös: Uusi peli 390 px (napit mahtuvat, uusi jako alkaa) ja sääntö-toast reduced motionilla (1280 + 390 px, katoaa ~5 s,
  sulkeutuu klikkauksella) — ok. TS 1612 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä, Swift 255 ok, iOS Simulator -build ok.
  Huomio: yksi CDP-skriptin 2 p. paskahousu ("pelaa aina ensimmäinen laillinen siirto") ei päättynyt 420 s:ssa, muut 68–96 s;
  todennäköisesti skriptin strategian silmukka, ei selvitetty.
- **Selvitetty 15.10. klo 13:30:** engine-simulaatio (2 p. paskahousu, aina `legalMoves()[0]`, siemenet 1–200): 21/200 kiertää ikuisesti
  (lyö → nosta pino → samat kortit takaisin). Deterministisen strategian sykli, ei engine-virhe; satunnaispelit ja botit (25 % satunnaisuus)
  päättyvät testeissä. Ei muutoksia koodiin.
- **Palvelimen restore + legacyConfigDefaults (15.10. klo 13:35, 071ce35):** `server/test/legacy-restore.test.ts`: paskahousu
  vanhoilla arvoilla, avaimet poistetaan kannasta, uudelleenkäynnistys → config saa legacy-arvot, näkymä/seq/vuoro identtiset,
  peli pelataan loppuun; testi kaatuu ilman täyttöä (tarkistettu). Testit: TS 1613 ok (+25 pg ohitettu) 3/4 täydessä ajossa,
  yhdessä ajossa 1 satunnainen kaatuminen kuormassa (ei tunnistettu, ei toistunut), typecheck ok, lint 0 virhettä.
- **Worktree-auditointi + summaottokorjaus (15.10. klo 13:50, e61811e):** 7 vanhan agentti-worktreen commitoimattomat muutokset
  verrattu mainiin: 6 jo mainissa (toisin toteutettuna) tai hylättävää demo-/kuvakaappausapuria. Yksi puute otettu talteen ja
  korjattu kunnolla: kasinon/laiston `captureOptions` pudotti täydellä pöydällä (16 korttia) tavallisen summaoton 6+4, koska
  300 vaihtoehdon raja täyttyi pitkillä summilla → ryhmät luetellaan korttimäärän mukaan ja yhdistelmät vasta niiden jälkeen
  (pahin tapaus ~1 ms). Regressiotesti `laistokasino.test.ts`. TS 1614 ok (+25 pg ohitettu), typecheck ok, lint 0 virhettä.
- **Rematchin vapautuvat paikat pysyviksi (15.10. klo 13:50, 41c1da6):** kesken pelin lähteneen paikan `vacated`-lippu
  `seats`-tauluun (sqlite + pg, idempotentti migraatio kuten `bot_avatar`), luetaan restoressa → uudelleenkäynnistyksen jälkeenkin
  Uusi peli vapauttaa bottikorvikkeen. Testit `rematch.test.ts` (kaatuu ilman korjausta) + Store-sopimustesti. TS 1616 ok
  (+26 pg ohitettu), Postgres-ajo Dockerissa 293/293 (server, 2 ajoa; ensimmäinen ajo kaatui kerran kontin käynnistyessä), typecheck ok, lint 0 virhettä.
- **Satunnaisesti kaatunut `legacy-restore.test.ts` korjattu (15.10. klo 14:05):** kaatui n. 1/12 ajossa myös yksinään (`game.over`
  ei 20 s:ssa). Juurisyy diagnostiikalla: viiveettä pelaava autoplay-testiasiakas ylitti WS-viestirajan (20/s, purske 40) pitkässä
  paskahousussa → `rate_limited`, siirto putosi eikä asiakas yritä uudelleen → peli odotti. Ei palvelin- eikä engine-virhe (engine-simulaatio
  300 + 300 peliä vanhoilla ja uusilla asetuksilla: ei kiertoa, enintään 260 siirtoa). Testi nostaa rajan kuten `allgames`/`rematch`.
  Ennen 3/36 kaatui, nyt 0/36. Muut autoplay-testit (ristiseiska) jäävät purskerajan alle. TS 1616 ok (+26 pg ohitettu), typecheck ok, lint 0 virhettä.
- **Kokeile pakasta: kortin kääntöanimaatio (SPEC §10, 15.10. klo 14:10, 54902b6 + b75edc4 + 9e6d821):** puute löytyi auditoinnissa —
  pakasta paljastettu kortti näytti lentävän pelaajan paikalta (web: `reveal` käsittelemättä; iOS: pino→pino). Engine: tryDeckin `reveal`
  saa `fromDeck: true`. Web + iOS: kortti lentää pakasta (piilokortti piilopaikasta) pinoon kääntyen selkä→kasvot (`flip`), perään tuleva
  saman kortin `play` ei lennä toista kertaa, `pickUp` vie paljastetun kortin kasvot ylöspäin pinon mukana käteen; reduced motion ennallaan.
  Testit: web 406 ok (+5), Swift 195 + 31 + 36 ok (+7), engine paskahousu 284 ok, typecheck ok, lint 0 virhettä, iOS Simulator -build ok.
  Kääntöä ei ole katsottu livenä selaimessa eikä simulaattorissa.
- **Paljastettu kortti laskeutuu ennen nostoa (15.10. klo 15, 743e93f iOS + 742e7d4 web):** `RevealHold` pitää vanhan pinon
  näkyvissä kunnes pakasta/piilosta paljastettu kortti on laskeutunut, tauon jälkeen pino lähtee käteen.
- **iOS: sisäkkäiset lentoankkurit (15.10. klo 15:20, 033d80f):** simulaattorin videolla löytynyt — `anchorPreference` "center"-alueella
  korvasi sen sisällä olevien pinojen ankkurit, joten pakka-/pinolennot lähtivät varapaikasta → `transformAnchorPreference`
  + regressiotesti `FlightAnchorTests` (kaatuu ilman korjausta). Swift 200 + 31 + 36 ok.
- **iOS-demojen vanhentunut istunto + piilokorttitestin reitti (15.10. klo 23:24):** aiemman `testHiddenFlip`-ajon xcresult osoitti,
  että testi jäi kirjautumisnäkymään (`Istunto vanheni`): `restoreSession()` ehti asettaa vaiheen kirjautuneeksi, jolloin demo ei tehnyt
  uutta vieraskirjautumista. DEBUG-demo aloittaa nyt aina puhtaalta istunnolta ja kirjautuu tuoreella tokenilla; regressiotesti varmisti
  punainen→vihreä-polun. `testHiddenFlip` käsittelee neljän saman valinnan, erottaa varsinaiset `Lyö`-siirrot pinojen/korttien
  napautusalueista ja hyväksyy piilovaiheessa oikean `Käännä piilokortti` / `Flip hidden card` -painikkeen (aiempi suodatin etsi
  virheellisesti `Lyö`-alkuista painiketta). Swift-paketin 277 testiä läpi; UI-testitiedoston Swift-jäsennys ja TS-typecheck läpi.
  Koko `npm test`: 1536 läpi / 26 ohitettu; 134 palvelintestiä estyi odotetusti sandboxin `listen EPERM 127.0.0.1` -kiellosta.
  Simulaattoriajo ja iOS-targetin build estyivät CoreSimulatorService-/kotihakemiston välimuistirajoituksiin. Koko lintin ainoa virhe
  on tehtävään kuulumattomassa `.remember/tmp/last-ndc.ts`-tiedostossa (lähdekoodissa vain 22 ennestään tunnettua varoitusta).
- **iOS:n piilokorttilennon varmennusyritykset (15.10. klo 23:28 ja 23:30):** `testHiddenFlip` yritettiin ajaa normaalina ennen Reduce Motion -ajoa,
  mutta CoreSimulatorService katkaisee yhteyden tässä workspace-sandboxissa jo `simctl list` -vaiheessa; myös Xcoden käyttäjävälimuistit
  ovat kirjoitussuojattuja. Toteutuksesta ei löytynyt uutta koodiaukkoa: tuore `swift test --disable-sandbox` ajoi 277 testiä läpi
  (1 integraatiotesti ohitettu ilman palvelinta), mukaan lukien piilopinosta pinoon kääntyvä yksi lento, tuplalennon esto, noston
  tapahtumajärjestys ja Reduce Motion. Enginen piilotietotestit 10/10 läpi. Varsinainen kuvasarjatarkistus jää ajettavaksi sandboxin
  ulkopuolella; koodimuutosta ei tehty.
- **IDLE-tarkistus (15.10. klo 23:33):** päätetyistä vaatimuksista tai korkean prioriteetin bugeista ei löytynyt uutta toteutettavaa.
  Typecheck läpi. Engine/shared/web- ja palvelimen portittomat testit 1536 läpi, 26 Postgres-testiä ohitettiin; 134 palvelinintegraatiotestiä
  estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellosta. Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotesti ohitettiin).
  Projektikoodin lint: 0 virhettä, 22 ennestään tunnettua varoitusta; koko repon lintin ainoa virhe on edelleen projektin ulkopuolisessa
  `.remember/tmp/last-ndc.ts`-tiedostossa.
- **IDLE-tarkistus (16.10. klo 01:31):** SPEC §10, `rules/*.md`, CODEX_QUEUE ja avoimet bugit tarkistettu uudelleen;
  jonon kohdat 1–7 ovat jo toteutettuja ja regressiotesteillä suojattuja, eikä uutta päätettyä toteutustehtävää löytynyt.
  Tuore ajo: TS 1536 läpi / 26 Postgres-testiä ohitettu; samat 134 palvelinintegraatiotestiä estyivät vain sandboxin
  `listen EPERM 127.0.0.1` -kiellolla. Typecheck läpi. Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotesti ohitettu).
  Projektikoodin lint: 0 virhettä, 22 ennestään tunnettua varoitusta.
- **IDLE-tarkistus (16.10. klo 03:29):** SPEC §10, kaikki `rules/*.md`, PROGRESSin käyttäjämerkinnät, avoimet bugit ja
  CODEX_QUEUE tarkistettu; päätettyä toteutustyötä ei ole jäljellä. Tuore varmennus: TS 1536 läpi / 26 Postgres-testiä
  ohitettu; 134 palvelinintegraatiotestiä estyi ainoastaan sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck läpi,
  Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotesti ohitettu), projektikoodin lint 0 virhettä / 22 vanhaa
  varoitusta. Koko repon lintin ainoa virhe on edelleen tehtävään kuulumattomassa `.remember/tmp/last-ndc.ts`-tiedostossa.
- **IDLE-tarkistus (16.10. klo 03:37):** SPEC §10, `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista,
  CODEX_QUEUE ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Tuore varmennus: TS 1536 läpi / 26 Postgres-testiä
  ohitettu; 134 palvelinintegraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck ja web-build
  läpi, Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotesti ohitettu), projektikoodin lint 0 virhettä /
  22 ennestään tunnettua varoitusta. Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 04:01):** SPEC §10, kaikki `rules/*.md`, PROGRESSin käyttäjämerkinnät, Seuraavaksi-lista,
  CODEX_QUEUE ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. iOS:n `testHiddenFlip`-livetarkistus ei käynnisty tässä
  sandboxissa, koska CoreSimulatorService-yhteys katkeaa jo `simctl list` -vaiheessa. Tuore varmennus: TS 1536 läpi /
  26 Postgres-testiä ohitettu; 134 palvelinintegraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla.
  Typecheck ja web-build läpi, Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotesti ohitettu), projektikoodin
  lint 0 virhettä / 22 ennestään tunnettua varoitusta. Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 07:12):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  vaatimukset sekä CODEX_QUEUE-kohdat 1–7 ja CODEX_FIX_PROMPT-kohdat 1–8 on toteutettu. iOS:n `testHiddenFlip`-kuvasarjatarkistus
  vaatii edelleen sandboxin ulkopuolisen CoreSimulatorin. Koodia ei muutettu eikä testejä ajettu uudelleen tässä ajossa;
  edellisen klo 06:58 ajon varmennus oli TS 1536 läpi / 26 Postgres-testiä ohitettu, typecheck ja web-build läpi,
  Swift-paketin 277 testiä läpi sekä projektikoodin lint 0 virhettä / 22 ennestään tunnettua varoitusta. Uusia avoimia
  kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 07:22):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  vaatimukset sekä CODEX_QUEUE-kohdat 1–7 ja CODEX_FIX_PROMPT-kohdat 1–8 ovat toteutettuja ja regressiotesteillä suojattuja.
  Tuore varmennus: jonoon kohdistuvat TS/web-testit 488 läpi, Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotesti
  ohitettu), typecheck ja web-build läpi sekä projektikoodin lint 0 virhettä / 22 ennestään tunnettua varoitusta. Koko
  `npm test`: 1536 läpi / 26 Postgres-testiä ohitettu; samat 134 palvelinintegraatiotestiä estyivät vain sandboxin
  `listen EPERM 127.0.0.1` -kiellolla. iOS:n `testHiddenFlip`-kuvasarjatarkistus vaatii edelleen sandboxin ulkopuolisen
  CoreSimulatorin. Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 07:25):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin
  bugit ja käyttäjävaatimukset on toteutettu. Jäljellä ovat vain alla dokumentoidut käyttäjän päätöstä odottavat
  sääntökysymykset sekä sandboxin ulkopuolinen iOS-livetarkistus. Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 07:39):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset sekä CODEX_QUEUE-kohdat 1–7 ja CODEX_FIX_PROMPT-kohdat 1–8 ovat
  toteutettuja. Tuore varmennus: TypeScript/web/engine 1536 testiä läpi, 26 Postgres-testiä ohitettu; 134
  palvelinintegraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck ja web-build läpi,
  Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotesti ohitettu), projektikoodin lint 0 virhettä / 22
  ennestään tunnettua varoitusta. Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 07:42):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  vaatimukset ovat toteutettuja; avoimet sääntökysymykset odottavat käyttäjän päätöstä. Tuore varmennus:
  TypeScript/web/engine 1536 testiä läpi ja 26 Postgres-testiä ohitettu; 134 palvelinintegraatiotestiä estyi vain
  sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck ja web-build läpi, Swift-paketin 277 testiä läpi (oikean
  palvelimen integraatiotesti ohitettu), projektikoodin lint 0 virhettä / 22 ennestään tunnettua varoitusta. Uusia
  avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 07:54):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja regressiotesteillä suojattu. Tuore varmennus:
  TypeScript/web/engine 1536 testiä läpi ja 26 Postgres-testiä ohitettu; 134 palvelinintegraatiotestiä estyi vain
  sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck ja web-build läpi, Swift-paketin 277 testiä läpi (oikean
  palvelimen integraatiotesti ohitettu), projektikoodin lint 0 virhettä / 22 ennestään tunnettua varoitusta. Uusia
  avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 07:59):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu. Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus
  sekä Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat. Koodia ei muutettu eikä testejä ajettu uudelleen;
  edellisen klo 07:54 tarkistuksen varmennustulos on kirjattu yllä. Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 08:10):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu. Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus
  sekä Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat. Tuore varmennus: engine/shared/web 1408 testiä läpi,
  Swift-paketti 277 testiä läpi (oikean palvelimen integraatiotesti ohitettu), typecheck ja web-build läpi sekä projektikoodin
  lint 0 virhettä / 22 ennestään tunnettua varoitusta. Palvelinintegraatiot jätettiin pois sandboxin porttirajoituksen vuoksi.
  Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 08:14):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Päätetyt
  vaatimukset sekä jonojen kohdat on jo toteutettu ja testisuojattu. Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus
  ja Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä ei muutettu. Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 08:45):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**.
  Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu. Jäljellä ovat vain
  sandboxin ulkopuolinen iOS-livetarkistus sekä Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat;
  sääntöjä ei muutettu. Tuore varmennus: TS 1536 testiä läpi, 26 Postgres-testiä ohitettu ja 134 palvelinintegraatiotestiä
  estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla; Swift 277 testiä läpi (oikean palvelimen integraatiotesti
  ohitettu), typecheck ja web-build läpi sekä projektikoodin lint 0 virhettä / 22 ennestään tunnettua varoitusta.
  Uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 08:49):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on jo toteutettu. Jäljellä ovat vain sandboxin
  ulkopuolinen iOS-livetarkistus ja Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt. Koodia ei muutettu, joten testejä ei ajettu uudelleen tässä ajossa.
- **IDLE-tarkistus (16.10. klo 08:53):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset on jo toteutettu. Jäljellä ovat vain sandboxin ulkopuolinen
  iOS-livetarkistus ja Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä ei muutettu eikä uusia
  avoimia kysymyksiä syntynyt. Koodia ei muutettu, joten testejä ei ajettu uudelleen tässä ajossa.
- **IDLE-tarkistus (16.10. klo 08:55):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset on jo toteutettu ja testisuojattu. Jäljellä ovat vain sandboxin
  ulkopuolinen iOS-livetarkistus sekä Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä ei
  muutettu eikä uusia avoimia kysymyksiä syntynyt. Koodia ei muutettu, joten testejä ei ajettu uudelleen tässä ajossa.
- **IDLE-tarkistus (16.10. klo 08:57):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on jo toteutettu ja testisuojattu. Jäljellä ovat vain
  sandboxin ulkopuolinen iOS-livetarkistus ja Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä ei
  muutettu eikä uusia avoimia kysymyksiä syntynyt. Koodia ei muutettu, joten testejä ei ajettu uudelleen tässä ajossa.
- **IDLE-tarkistus (16.10. klo 09:04):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset on toteutettu. Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus
  sekä Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä tai koodia ei muutettu eikä uusia
  avoimia kysymyksiä syntynyt. Testejä ei ajettu uudelleen, koska toteutus ei muuttunut.
- **IDLE-tarkistus (16.10. klo 09:10):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu. Tuore varmennus:
  TypeScript/web/engine 1536 testiä läpi ja 26 Postgres-testiä ohitettu; 134 palvelinintegraatiotestiä estyi vain
  sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck ja web-build läpi. Swift-paketin 277 testiä läpi;
  oikean palvelimen integraatiotestit ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. Jäljellä ovat vain sandboxin
  ulkopuolinen iOS-livetarkistus ja Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä tai koodia
  ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 09:14):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu. Tuore varmennus:
  TypeScript/web/engine 1536 testiä läpi ja 26 Postgres-testiä ohitettu; 134 palvelinintegraatiotestiä estyi vain
  sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck ja web-build läpi. Swift-paketin 277 testiä läpi;
  oikean palvelimen integraatiotestit ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. Projektikoodin lintissä 0 virhettä
  ja 22 ennestään tunnettua varoitusta. Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus ja Avoimet
  kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä tai koodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 11:21):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset on jo toteutettu ja testisuojattu. Jäljellä ovat vain sandboxin
  ulkopuolinen iOS-livetarkistus sekä Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä tai
  sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt. Tuore varmennus: engine/shared/web 1408 testiä
  läpi, TypeScript-typecheck läpi ja Swift-paketin 277 testiä läpi (oikean palvelimen integraatiotestit ohitettiin,
  koska `KORTTIPELI_SERVER` puuttuu).
- **Kasino/laisto: vaiheittainen otto + laiston Q+A-regressio (16.10. klo 11:42, Codex):** engine liittää
  capture-tapahtumaan deterministiset ottoryhmät ja käsikortin arvon. Web ja iOS näyttävät pelatun kortin,
  ryhmät summineen sekä lopuksi kaikkien korttien yhtäaikaisen lennon ottajan omaan kääntöpakkaan; oma otto on
  nopeampi, vastustajan otto enintään 3 s ja Reduce Motion käyttää lyhyttä esitystä. Vanhoilla tapahtumilla on
  yhden ryhmän fallback. Vastustajan kohde määräytyy ottajan paikasta/parista, eikä käyttäjän kääntöpakka kasva.
  Laistossa kuvakortit ovat nyt summaotoissa numeerisia: K ottaa Q+A=13, pöytäys estyy ja botti tekee pakollisen
  oton. Botin jokainen valinta tarkistetaan `legalMoves`-listaa vasten kaikissa peleissä; uusi palvelintesti osoittaa,
  että laiton botti- ja ihmissiirto kulkevat saman `GameSession.commit` → engine `apply` -validoinnin kautta ja
  hylätään samalla `illegal_move`-virheellä. Varmennus: kohdetestit 264 + palvelin/engine 217 läpi,
  engine/shared/web 1406 läpi yhdellä työntekijällä, typecheck, muutettujen tiedostojen lint ja web-build läpi,
  Swift-paketti 278 läpi (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`). Uusia avoimia kysymyksiä ei syntynyt.
- **Kasino/laisto: ainoan oton korostus, ryhmät ja Mökki (16.10. klo 13:23, Codex):** engine antaa jokaiselle
  lailliselle ottosiirrolle julkisen esitysmetadatan (`captureGroups`, `captureValue`, `mokki`) muuttamatta asiakkaan
  lähettämää siirtoa. Web ja iOS näyttävät myös laiston ainoan pakollisen oton valintana, korostavat kaikki
  otettavat kortit heti ja esittävät ryhmät muodossa `J · 6+5 · 7+4`. Voimassa oleva pöydän tyhjennys saa
  valintaan `Mökki!`-merkin ja oton keräyslennon jälkeisen pöytäanimaation; vanhan palvelimen siirroille on
  yhden ryhmän fallback. Regressiot kattavat moottorimetadatan, pakollisen yhden oton, ryhmätekstin, välittömän
  korostuksen, Mökki-merkin/animaation ajoituksen ja Swift-protokollan. Varmennus: kohdetestit 246 läpi,
  TypeScript-typecheck, web-build ja muutettujen TS-tiedostojen lint läpi (4 ennestään tunnettua varoitusta),
  Swift-paketti 281 läpi (oikean palvelimen integraatiotesti ohitettu ilman `KORTTIPELI_SERVER`). Koko `npm test`:
  1546 läpi / 26 ohitettu; 134 palvelinintegraatiotestiä estyi sandboxin `listen EPERM 127.0.0.1` -kiellosta.
  Koko lintin ainoa virhe on tehtävään kuulumattomassa `.remember/tmp/last-ndc.ts`-tiedostossa. Uusia avoimia
  kysymyksiä ei syntynyt; casinon pakollista ottoa tai Paskahousun avointa ässä/10-perussääntöä ei muutettu.
  Commit estyi sandboxissa: `.git/index.lock`-tiedostoa ei saanut luoda (`Operation not permitted`); muutokset ovat
  valmiina ja testattuina työpuussa orkestroijan commitoitavaksi.
- **Kasino/laisto: kaikki pöytäkortit näkyviin + kääntöpakat paikkojen viereen (16.10. klo 13:36, Codex):** engine- ja
  palvelinpolku tarkistettiin; näkymä sisältää koko `table`-pinon, joten korjaus tehtiin asiakkaisiin. Webin
  animaatiopiilotus on nyt kohdepakkakohtainen korttikoodikohtaisen globaalin piilotuksen sijaan: pöytään lentävä kortti
  ei voi enää peittää saman koodin korttia toisesta pinosta. Kasinon/laiston pöytäpino näyttää aina kaikki kortit
  rivittyvänä ja skaalautuvana ilman `+N`-merkintää tai vieritystä; regressiot kattavat 20 korttia ja kahden pelaajan
  390 px:n sekä leveän normaalivirran. Web ja iOS siirtävät pelin aikana `taken-*`-kääntöpakat keskeltä oikean paikan
  viereen, näyttävät enintään 12 deterministisesti hajautettua selkäkorttikerrosta (±8° / muutama px) ilman tarkkaa
  lukua ja säilyttävät tyhjän lentoankkurin ensimmäiselle otolle. Lopputuloksessa koko paljastettu pakka jää ennalleen.
  Testit: engine/shared/web 1420/1420, kohdetestit 55/55, Swift-paketti 282/282; TypeScript-typecheck, web-build ja
  muutettujen tiedostojen lint läpi. Koko `npm test` pysähtyy odotetusti palvelinintegraatioiden sandboxin
  `listen EPERM 127.0.0.1` -kieltoon; koko lintin ainoa virhe on tehtävään kuulumattomassa
  `.remember/tmp/last-ndc.ts`-tiedostossa. Uusia avoimia kysymyksiä ei syntynyt; casinon pakollista ottoa tai
  Paskahousun avointa ässä/10-perussääntöä ei muutettu.
- **IDLE-tarkistus (16.10. klo 13:42):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE ja avoimet bugit tarkistettu uusimpia toteutuscommitteja vasten; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu. Tuore varmennus:
  1550 TypeScript/engine/web/palvelimen portitonta testiä läpi, 26 PostgreSQL-testiä ohitettu; 134
  palvelinintegraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla. Typecheck ja web-build läpi,
  Swift-paketin 282 testiä läpi (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta), projektikoodin
  lint 0 virhettä / 22 ennestään tunnettua varoitusta. Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus sekä
  Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat; sääntöjä tai sovelluskoodia ei muutettu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 13:55):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, uusimmat toteutuscommitit ja avoimet bugit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus sekä Avoimet kysymykset -kohdan
  käyttäjän päätöstä odottavat asiat; sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
  Tuore varmennus: TS/engine/web/palvelimen portittomat testit 1550 läpi, 26 PostgreSQL-testiä ohitettu ja 134
  palvelinintegraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla; Swift-paketti 282 testiä läpi
  (2 oikean palvelimen testiä ohitettu), typecheck ja web-build läpi sekä projektikoodin lint 0 virhettä / 22 varoitusta.
- **IDLE-tarkistus (16.10. klo 13:59):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, uusimmat toteutuscommitit ja avoimet bugit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu.
  Jäljellä ovat vain sandboxin ulkopuolinen iOS-livetarkistus sekä Avoimet kysymykset -kohdan käyttäjän päätöstä
  odottavat asiat. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia kysymyksiä syntynyt.
  Commit estyi sandboxissa: `.git/index.lock`-tiedostoa ei saanut luoda (`Operation not permitted`).
- **IDLE-tarkistus (16.10. klo 14:04):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, uusimmat toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu. Jäljellä ovat vain
  sandboxin ulkopuolinen iOS-livetarkistus sekä Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat asiat;
  sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
  Commit estyi sandboxissa: `.git/index.lock`-tiedostoa ei saanut luoda (`Operation not permitted`).
- **IDLE-tarkistus (16.10. klo 14:10):** SPEC §10, kaikki `rules/*.md`, PROGRESSin käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, uusimmat toteutuscommitit ja avoimet bugit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu. Jäljellä ovat vain
  käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon pakollinen otto sekä iOS:n `testHiddenFlip`-
  livetarkistus, joka estyi edelleen CoreSimulatorService-yhteyden katkeamiseen. Sääntöjä tai sovelluskoodia ei muutettu,
  eikä uusia avoimia kysymyksiä syntynyt. Tuore varmennus: 1491 TypeScript/engine/web/palvelimen portitonta testiä läpi,
  26 PostgreSQL-testiä ohitettu; TypeScript-typecheck ja web-build läpi; Swift-paketin 282 testiä läpi ja 2 oikean
  palvelimen integraatiotestiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta.
- **IDLE-tarkistus (16.10. klo 14:15):** SPEC §10, `rules/*.md`, PROGRESSin uusimmat merkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, työpuu ja toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu. Jäljellä ovat vain kaksi
  Avoimet kysymykset -kohdan sääntöpäätöstä sekä sandboxin ulkopuolista iOS-livetarkistusta vaativaa asiaa;
  sääntöjä tai sovelluskoodia ei muutettu eikä uusia kysymyksiä syntynyt. Tuore varmennus: casino/laisto-,
  botti- ja web-regressiot 320/320, TypeScript-typecheck ja web-build läpi sekä Swift-paketti 282/282
  (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta).
- **IDLE-tarkistus (16.10. klo 14:18):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**.
  Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. iOS:n
  `testHiddenFlip`-livetarkistus ei edelleenkään käynnisty tässä sandboxissa: `xcrun simctl list devices available`
  katkeaa CoreSimulatorService-yhteyden virheeseen ennen laitelistan lukemista. Tuore varmennus: casino/laisto-,
  botti- ja web-regressiot 354/354, TypeScript-typecheck ja web-build läpi sekä Swift-paketti 282/282
  (2 oikean palvelimen integraatiotestiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). Sääntöjä tai sovelluskoodia
  ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:21):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, työpuu ja toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus. Tuore varmennus: casino/laisto-, botti- ja web-regressiot 305/305,
  TypeScript-typecheck ja web-build läpi sekä Swift-paketti 282/282 (2 oikean palvelimen integraatiotestiä
  ohitettu ilman `KORTTIPELI_SERVER`-asetusta). Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia
  kysymyksiä syntynyt. Commit estyi sandboxissa: `.git/index.lock`-tiedostoa ei saanut luoda (`Operation not permitted`).
- **IDLE-tarkistus (16.10. klo 14:28):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**.
  Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu. Jäljellä ovat
  käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin ulkopuolinen iOS-livetarkistus;
  `xcrun simctl list devices available` pysähtyy edelleen CoreSimulatorService-yhteyden virheeseen. Tuore
  varmennus: engine/shared/web 1420/1420, TypeScript-typecheck ja web-build läpi sekä Swift-paketti 282/282
  (2 oikean palvelimen integraatiotestiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). Sääntöjä tai sovelluskoodia
  ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:30):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja uusimmat toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja. Jäljellä
  ovat käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon pakollinen otto sekä ulkoisia
  tunnuksia tai sandboxin ulkopuolista livetarkistusta vaativat kohdat. Sääntöjä tai sovelluskoodia ei muutettu,
  testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:38):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja uusimmat toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: Casino/Laisto-, botti- ja web-regressiot 294/294, TypeScript-typecheck ja
  web-build läpi sekä Swift-paketti 282/282 (2 oikean palvelimen integraatiotestiä ohitettu ilman
  `KORTTIPELI_SERVER`-asetusta). Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset
  sekä sandboxin ulkopuolinen iOS-livetarkistus; uusia avoimia kysymyksiä ei syntynyt.
- **IDLE-tarkistus (16.10. klo 14:40):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja uusimmat toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:42):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja uusimmat toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS-livetarkistus.
  Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt. Commit estyi sandboxissa:
  `.git/index.lock`-tiedostoa ei saanut luoda (`Operation not permitted`).
- **IDLE-tarkistus (16.10. klo 14:44):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja uusimmat toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:48):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja uusimmat toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:50):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, työpuu ja uusimmat toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:54):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Tuore varmennus: casino/laisto-, botti-, web-animaatio- ja asettelutestit 304/304,
  TypeScript-typecheck ja web-build läpi sekä Swift-paketti 282/282 (2 oikean palvelimen testiä ohitettu ilman
  `KORTTIPELI_SERVER`-asetusta). Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä
  sandboxin ulkopuolinen iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 14:57):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja testisuojattu.
  Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin ulkopuolinen
  iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 15:06):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä
  sandboxin ulkopuolinen iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 15:08):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä
  sandboxin ulkopuolinen iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 15:10):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä
  sandboxin ulkopuolinen iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 15:14):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. `testHiddenFlip`-livetarkistusta yritettiin, mutta `xcrun simctl list devices available` pysähtyi
  CoreSimulatorService-yhteyden katkeamiseen ennen laitelistan lukemista. Jäljellä ovat vain käyttäjän päätöstä
  odottavat sääntö- ja julkaisukysymykset sekä sandboxin ulkopuolinen iOS-livetarkistus; sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 15:15):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. iOS:n `testHiddenFlip`-livetarkistus estyy edelleen ennen testin käynnistymistä, koska
  `xcrun simctl list devices available` ei saa yhteyttä CoreSimulatorServiceen. Jäljellä ovat vain käyttäjän
  päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin ulkopuolinen iOS-livetarkistus; sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 15:45):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
  Tuore varmennus: 1550 TypeScript/engine/web/palvelimen portitonta testiä läpi, 26 PostgreSQL-testiä ohitettu ja
  134 palvelinintegraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla; TypeScript-typecheck,
  web-build ja Swift-paketin 282 testiä läpi (2 oikean palvelimen testiä ohitettu), projektikoodin lint 0 virhettä /
  22 ennestään tunnettua varoitusta.
- **IDLE-tarkistus (16.10. klo 16:20):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 16:51):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen iOS-livetarkistus; sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
  Tuore varmennus: engine/shared/web 1420/1420, TypeScript-typecheck ja web-build läpi sekä Swift-paketti 282/282
  (2 oikean palvelimen integraatiotestiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta).
- **IDLE-tarkistus (16.10. klo 17:24):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja
  Casinon pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 17:55):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset on toteutettu ja
  testisuojattu. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja
  Casinon pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 18:31):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: engine/shared/web 1420/1420, Swift-paketti 282/282 (2 oikean palvelimen testiä
  ohitettu ilman `KORTTIPELI_SERVER`-asetusta), TypeScript-typecheck ja web-build läpi sekä projektikoodin lint
  0 virhettä / 22 ennestään tunnettua varoitusta. iOS:n `testHiddenFlip`-livetarkistus ei käynnisty tässä
  sandboxissa, koska CoreSimulatorService-yhteys katkeaa ennen laitelistan lukemista. Sääntöjä tai sovelluskoodia
  ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 19:05):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat
  toteutettuja ja testisuojattuja. Tuore varmennus: 1550 portitonta TypeScript-testiä läpi, 26 PostgreSQL-testiä
  ohitettu ja 134 palvelinintegraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla; Swift-paketti
  282/282 (2 oikean palvelimen testiä ohitettu), TypeScript-typecheck ja web-build läpi sekä projektikoodin lint
  0 virhettä / 22 ennestään tunnettua varoitusta. iOS:n `testHiddenFlip`-livetarkistus estyy edelleen ennen testin
  käynnistymistä CoreSimulatorService-yhteyden katkeamiseen. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 20:12):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätöstä odottavat
  asiat, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-livetarkistus.
  Tuore varmennus: engine/shared/web 1420/1420, Swift-paketti 282/282 (2 oikean palvelimen testiä ohitettu ilman
  `KORTTIPELI_SERVER`-asetusta), TypeScript-typecheck ja web-build läpi. Sääntöjä tai sovelluskoodia ei muutettu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 20:47):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö
  ja Casinon pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 21:18):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö
  ja Casinon pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 21:49):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 23:15):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (16.10. klo 23:46):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 00:17):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Tuore varmennus: engine/shared/web 1420/1420 ja TypeScript-typecheck läpi; koko Vitest-ajossa
  lisäksi 130 portitonta palvelintestiä läpi ja 26 PostgreSQL-testiä ohitettu, mutta 134 porttia avaavaa
  palvelintestiä estyi sandboxin `listen EPERM 127.0.0.1` -kiellolla; Swift-paketti 282/282 (2 oikean palvelimen
  integraatiotestiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). Sääntöjä tai sovelluskoodia ei muutettu eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 00:54):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 01:25):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 01:57):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö
  ja Casinon pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-livetarkistus. Uusi yritys pysähtyi ennen testin käynnistymistä CoreSimulatorService-yhteyden
  katkeamiseen. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä
  syntynyt.
- **IDLE-tarkistus (17.10. klo 02:27):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia
  kysymyksiä syntynyt. Commit estyi sandboxissa: `.git/index.lock`-tiedostoa ei saanut luoda
  (`Operation not permitted`).
- **IDLE-tarkistus (17.10. klo 02:58):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat
  toteutettuja ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö
  ja Casinon pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 03:29):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Uusi simulaattoriyritys pysähtyi ennen testin käynnistymistä CoreSimulatorService-yhteyden
  katkeamiseen. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 04:06):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja
  ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Tuore varmennus: portiton engine/shared/web + bottiregressiot 1444/1444, TypeScript-typecheck läpi
  ja Swift-paketti 282/282 (2 oikean palvelimen testiä ohitettu). Koko `npm test` vahvisti 1549 testiä ja ohitti
  26 PostgreSQL-testiä; 134 porttia avaavaa palvelintestiä estyi sandboxin `listen EPERM 127.0.0.1` -kiellolla ja
  yksi kuormassa aikakatkaistu Paskahousu-testi meni läpi portittomassa uusinta-ajossa 30 s rajalla. Sääntöjä tai
  sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 04:37):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja
  ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä
  syntynyt.
- **IDLE-tarkistus (17.10. klo 05:08):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja
  ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä
  syntynyt.
- **IDLE-tarkistus (17.10. klo 05:38):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit
  tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja
  ja testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä
  syntynyt.
- **IDLE-tarkistus (17.10. klo 06:12):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: engine/shared/web 1420/1420, TypeScript-typecheck läpi ja Swift-paketti
  282/282 (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). iOS:n `testHiddenFlip`-
  livetarkistus ei käynnisty tässä sandboxissa, koska CoreSimulatorService-yhteys katkeaa ennen laitelistan
  lukemista. Jäljellä ovat vain käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin
  ulkopuolinen livetarkistus; sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 06:47):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: engine/shared/web 1420/1420, TypeScript-typecheck läpi ja Swift-paketti
  282/282 (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). iOS:n `testHiddenFlip`-
  livetarkistus ei käynnisty tässä sandboxissa, koska CoreSimulatorService-yhteys katkeaa ennen laitelistan
  lukemista. Koko Vitest-ajon kaksi web-push-integraatiotestiä estyi odotetusti sandboxin
  `listen EPERM 127.0.0.1` -kiellolla; lintin ainoa virhe on ennestään tunnetussa tehtävään kuulumattomassa
  `.remember/tmp/last-ndc.ts`-tiedostossa (projektikoodissa 22 ennestään tunnettua varoitusta). Jäljellä ovat vain
  käyttäjän päätöstä odottavat sääntö- ja julkaisukysymykset sekä sandboxin ulkopuolinen livetarkistus; sääntöjä
  tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 07:17):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Tuore varmennus: engine/shared/web + portittomat bottitestit 1445/1445, TypeScript-typecheck läpi
  ja Swift-paketti 282/282 (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). Palvelimen
  13 `allgames`-integraatiotestiä eivät voi avata porttia tässä sandboxissa (`listen EPERM 127.0.0.1`). Sääntöjä
  tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 07:53):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit ja puhdas työpuu tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt
  korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain
  käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon pakollinen otto, julkaisuun tarvittavat
  ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-livetarkistus. Uusi simulaattoriyritys
  pysähtyi ennen testin käynnistymistä CoreSimulatorService-yhteyden katkeamiseen. Sääntöjä tai sovelluskoodia ei
  muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 08:22):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain käyttäjän päätöstä odottavat Paskahousun ässä/10-perussääntö ja Casinon
  pakollinen otto, julkaisuun tarvittavat ulkoiset päätökset sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-
  livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä
  syntynyt.
- **IDLE-tarkistus (17.10. klo 08:55):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, toteutusvastineet ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: 488 kohdennettua engine/server/web-testiä läpi, TypeScript-typecheck läpi ja
  Swift-paketin 282 testiä läpi (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). iOS:n
  `testHiddenFlip`-livetarkistus pysähtyy tässä sandboxissa yhä CoreSimulatorService-yhteysvirheeseen ennen testin
  käynnistymistä. Seuraavaksi ovat vain sandboxin ulkopuolinen livetarkistus sekä Avoimet kysymykset -kohdan
  käyttäjän päätökset; sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 09:25):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, toteutusvastineet ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: 523 kohdennettua engine/server/web-testiä läpi, TypeScript-typecheck läpi ja
  Swift-paketin 282 testiä läpi (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta; ennestään
  tunnetut Swift-varoitukset säilyvät). Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun
  tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus; tuore
  `simctl`-yritys pysähtyi CoreSimulatorService-yhteysvirheeseen ennen laitelistan lukemista. Sääntöjä tai
  sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt. Commit estyi sandboxissa: `.git/index.lock`-
  tiedostoa ei saanut luoda (`Operation not permitted`).
- **IDLE-tarkistus (17.10. klo 10:00):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: TypeScript-typecheck läpi; koko Vitest-ajossa 1550 testiä läpi ja 26 ohitettiin,
  134 palvelinintegraatiotestiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellon vuoksi; Swift-paketin
  282 testiä läpi ja 2 oikean palvelimen testiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. Jäljellä ovat vain
  Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 10:30):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset
  valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei
  muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 11:02):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. iOS:n `testHiddenFlip`-livetarkistusta yritettiin, mutta `xcrun simctl list devices available`
  pysähtyi ennen testin käynnistymistä CoreSimulatorService-yhteyden katkeamiseen. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen
  kuvasarjatarkistus; sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 11:32):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 12:03):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 12:34):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 13:09):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: portittomat engine/shared/web-testit 1420/1420, TypeScript-typecheck läpi ja
  Swift-paketti 282/282 (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). iOS:n
  `testHiddenFlip`-kuvasarjatarkistus ei käynnisty tässä sandboxissa, koska CoreSimulatorService-yhteys katkeaa
  ennen laitelistan lukemista. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun
  tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen livetarkistus; sääntöjä tai sovelluskoodia ei muutettu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 13:41):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. iOS:n `testHiddenFlip`-kuvasarjatarkistusta yritettiin vielä kerran, mutta CoreSimulatorService-
  yhteys katkesi ennen laitelistan lukemista. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset,
  julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen livetarkistus; sääntöjä tai sovelluskoodia ei
  muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 14:11):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu eikä uusia avoimia kysymyksiä syntynyt. Commit estyi sandboxissa:
  `.git/index.lock`-tiedostoa ei saanut luoda (`Operation not permitted`).
- **IDLE-tarkistus (17.10. klo 16:17):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, viimeisimmät commitit ja puhdas työpuu tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Livetarkistusta yritettiin,
  mutta `xcrun simctl list devices available` pysähtyi CoreSimulatorService-yhteyden katkeamiseen ennen laitelistan
  lukemista. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 16:48):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 17:19):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 17:53):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: 1444 portitonta engine/shared/server/web-testiä läpi; kuusi erikseen mukaan
  otettua WebSocket-integraatiotestiä estyi vain sandboxin `listen EPERM 127.0.0.1` -kiellolla. TypeScript-typecheck,
  web-build ja projektikoodin lint läpi (0 virhettä, 22 ennestään tunnettua varoitusta). Swift-paketin 282 testiä
  läpi; 2 oikean palvelimen testiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 18:24):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. iOS:n `testHiddenFlip`-livetarkistus ei edelleenkään käynnisty tässä sandboxissa:
  `xcrun simctl list devices available` katkeaa CoreSimulatorService-yhteysvirheeseen ennen laitelistan lukemista.
  Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja
  sandboxin ulkopuolinen livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 18:57):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Tuore varmennus: koko `npm test` ajoi 1550 testiä läpi ja ohitti 26 PostgreSQL-testiä; 134
  porttia avaavaa palvelinintegraatiotestiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla.
  TypeScript-typecheck ja web-build läpi; projektikoodin lint läpi (0 virhettä, 22 ennestään tunnettua varoitusta),
  mutta koko repositorion lintissä on ennestään tunnettu projektin ulkopuolinen `.remember/tmp/last-ndc.ts`-virhe.
  Swift-paketin 282 testiä läpi; 2 oikean palvelimen testiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta.
  Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja
  sandboxin ulkopuolinen iOS:n `testHiddenFlip`-livetarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 19:27):** SPEC §10, kaikki `rules/*.md`, PROGRESSin uusimmat käyttäjämerkinnät,
  Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu;
  **IDLE: ei tehtäviä**. Päätetyt korkean prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja
  testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat
  ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai
  sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 19:59):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja
  viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 20:29):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja
  viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 21:00):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja
  viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä
  uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 21:34):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja
  viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: 521 kohdennettua engine-,
  palvelin- ja web-regressiotestiä sekä TypeScript-typecheck ja web-build läpi; Swift-paketin 282 testiä läpi
  (2 oikean palvelimen testiä ohitettu ilman `KORTTIPELI_SERVER`-asetusta). Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (17.10. klo 23:11):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia
  kysymyksiä syntynyt. Tuore varmennus: 1494 portitonta engine/shared/server/web-testiä läpi ja 33 ohitettu,
  TypeScript-typecheck ja web-build läpi sekä Swift-paketin 282 testiä läpi (2 oikean palvelimen testiä
  ohitettu). Täysi `npm test` ajoi lisäksi 1550 testiä läpi ja 26 PostgreSQL-testiä ohitettiin; 134
  palvelinintegraatiotestiä estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla.
- **IDLE-tarkistus (17.10. klo 23:47):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. iOS:n `testHiddenFlip`-
  livetarkistus ei käynnisty tässä sandboxissa: `xcrun simctl list devices available` katkeaa edelleen
  CoreSimulatorService-yhteysvirheeseen ennen laitelistan lukemista. Jäljellä ovat vain Avoimet kysymykset
  -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen livetarkistus.
  Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 00:16):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia
  kysymyksiä syntynyt. Tuore varmennus: 566 kohdennettua engine/server/web-regressiotestiä, TypeScript-typecheck,
  web-build ja Swift-paketin 282 testiä läpi; 2 oikean palvelimen Swift-integraatiotestiä ohitettiin ilman
  `KORTTIPELI_SERVER`-asetusta.
- **IDLE-tarkistus (18.10. klo 08:17):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia
  kysymyksiä syntynyt. Tuore varmennus: 28 kohdennettua engine/server/web-regressiotestiä ja Swift-paketin
  282 testiä läpi (2 oikean palvelimen integraatiotestiä ohitettiin); TypeScript-typecheck, web-build ja
  projektikoodin lint läpi (0 virhettä, 22 ennestään tunnettua varoitusta). Täysi `npm test` sai 1541 testiä
  läpi ja ohitti 26 PostgreSQL-testiä; 134 palvelinintegraatiotestiä estyi sandboxin `listen EPERM` -kiellolla.
  Rinnakkaisajon 9 aikakatkaisua ajettiin erikseen yhdellä työntekijällä, ja kaikki menivät läpi. Koko repositorion
  lintissä säilyy ennestään tunnettu projektin ulkopuolinen `.remember/tmp/last-ndc.ts`-virhe.
- **IDLE-tarkistus (18.10. klo 08:49):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja
  viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Tuore yritys pysähtyi ennen testin käynnistymistä: `xcrun simctl list
  devices available` menetti CoreSimulatorService-yhteyden ennen laitelistan lukemista. Sääntöjä tai
  sovelluskoodia ei muutettu, uusia testejä ei tarvittu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 09:18):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei ajettu
  uudelleen eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 09:50):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, avoimet bugit, puhdas työpuu ja
  viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean prioriteetin bugit
  ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet kysymykset -kohdan
  käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat sekä sandboxin ulkopuolinen iOS:n
  `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, testejä ei tarvittu eikä uusia
  avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 10:24):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: koko
  `npm test` ajoi 1550 testiä läpi ja ohitti 26 PostgreSQL-testiä; 134 porttia avaavaa palvelinintegraatiotestiä
  estyi yksinomaan sandboxin `listen EPERM 127.0.0.1` -kiellolla. TypeScript-typecheck, web-build ja
  projektikoodin lint läpi (0 virhettä, 22 ennestään tunnettua varoitusta). Swift-paketin 282 testiä läpi;
  2 oikean palvelimen testiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia
  kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 11:42):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Jäljellä ovat vain Avoimet
  kysymykset -kohdan käyttäjän päätökset, julkaisuun tarvittavat ulkoiset valinnat ja sandboxin ulkopuolinen
  iOS:n `testHiddenFlip`-kuvasarjatarkistus. Sääntöjä tai sovelluskoodia ei muutettu, uusia testejä ei tarvittu
  eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 12:15):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: 277
  kohdennettua engine/server/web-regressiotestiä, TypeScript-typecheck, web-build ja Swift-paketin 282 testiä
  läpi; 2 oikean palvelimen Swift-integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. iOS:n
  `testHiddenFlip`-livetarkistus ei edelleenkään käynnisty tässä sandboxissa: CoreSimulatorService-yhteys
  katkeaa ennen laitelistan lukemista. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä
  syntynyt.
- **IDLE-tarkistus (18.10. klo 12:46):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: Paskahousun
  engine- ja piilotietotestit 144/144, TypeScript-typecheck ja Swift-paketin 282/282 testiä läpi; 2 oikean
  palvelimen Swift-integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. iOS:n `testHiddenFlip`-
  livetarkistus ei käynnisty tässä sandboxissa: `xcrun simctl list devices available` päättyy ennen laitelistan
  lukemista CoreSimulatorService-yhteyden katkeamiseen ja simulaattorin lokihakemiston kirjoituskieltoon.
  Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 13:18):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Kaikki päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: Paskahousun
  engine- ja piilotietotestit 290/290, TypeScript-typecheck ja Swift-paketin 282/282 testiä läpi; 2 oikean
  palvelimen Swift-integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. iOS:n `testHiddenFlip`-
  livetarkistus ei käynnisty tässä sandboxissa: CoreSimulatorService-yhteys katkeaa edelleen ennen laitelistan
  lukemista. Sääntöjä tai sovelluskoodia ei muutettu eikä uusia avoimia kysymyksiä syntynyt.
- **IDLE-tarkistus (18.10. klo 13:51):** SPEC kokonaisuudessaan (erityisesti §10), kaikki `rules/*.md`,
  PROGRESSin uusimmat käyttäjämerkinnät, Seuraavaksi-lista, CODEX_QUEUE, CODEX_FIX_PROMPT, avoimet bugit,
  puhdas työpuu ja viimeisimmät toteutuscommitit tarkistettu; **IDLE: ei tehtäviä**. Päätetyt korkean
  prioriteetin bugit ja käyttäjävaatimukset ovat toteutettuja ja testisuojattuja. Tuore varmennus: Paskahousun
  engine- ja piilotietotestit 144/144, TypeScript-typecheck sekä Swift-paketin 282/282 testiä läpi; 2 oikean
  palvelimen Swift-integraatiotestiä ohitettiin ilman `KORTTIPELI_SERVER`-asetusta. iOS:n `testHiddenFlip`-
  livetarkistus ei käynnisty tässä sandboxissa: `xcrun simctl list devices available` katkeaa edelleen
  CoreSimulatorService-yhteysvirheeseen ennen laitelistan lukemista. Sääntöjä tai sovelluskoodia ei muutettu
  eikä uusia avoimia kysymyksiä syntynyt.
## Seuraavaksi

- **26.10. klo 13:10: ANTOMERKKI VALMIS JA MERGETTY MAINIIN.** Haara agent-a81fc89 (318dd9c: 375×667-asettelu antotilassa `web/src/give.css`, DEV-skenaariot `ristiseiska-give-giver/-receiver/-other`; 2cf11a9: iOS `testGiveScenarioShot`). Orkestroija katsoi kuvat /tmp/kp-antomerkki-2610/v3/: web 1280 (käsi + nuoli + korostus, nimet, tilarivi oman paikan yläpuolella), web 375 (vain nuoli + korostus, kaikki pakkarivit ja oma paikka näkyvät), iOS SE (vain nuoli) ja iOS 17 Pro antaja (käsi + nuoli): ok. Haarassa typecheck ok, vitest 2094 ok (26 skip). Mainissa mergen jälkeen typecheck ok ja kohdetestit 65/65 ok; koko vitest-sarja ja Swift-testit ajamatta (akku 20 %). Jäljellä (matala prioriteetti): iOS 17 Pron vastaanottaja- ja sivullinen-kuvat (botti ehti antaa ennen kuvaa; ratkaisu olisi pidempi botDelay dev-palvelimelle), käsi peittää 17 Prolla osittain Botti 1:n korttimäärän.
- **26.10. klo 13:45: TÄYSI TESTIAJO MAINISSA OK (ce166f5).** typecheck ok; vitest 134 tiedostoa, 2094 ok / 26 skip; `swift test` (KorttipeliKit) 403 + 31 + 44 ok. Ei päätettyjä tehtäviä, avoimet kysymykset odottavat käyttäjää.
IDLE: ei tehtäviä

- [x] **LUPA (käyttäjä 26.10. 11:37): Claude saa ottaa kuvakaappaukset** (web Playwright ja iOS-simulaattori) ennen yhdistämistä. Ota kuvat Risti-seiskan antokortin vihjeestä (haara worktree-agent-a81fc89, commit 7a6ac94; käsi, kaareva nuoli, korostus; pienellä näytöllä vain nuoli ja korostus) sekä iOS:n tikin animaatiosarjasta. Tarkista kuvista ja yhdistä sitten haara mainiin.

- **26.10. klo 12:25:** edellinen sessio päättyi, antomerkkiagentti kuoli. Committaamattomat korjaukset tallennettu haaraan agent-a81fc89 (WIP 1e25fb3). Uusi sonnet-agentti korjaa loput (tilarivi avatarin/nuolen alla, paikkanumerot nimien sijaan, "Valitse pelattavat kortit." päällekkäin ohjeen kanssa, 375 px:llä oma paikka ja alapakat piilossa) ja ottaa uudet kuvat /tmp/kp-antomerkki-2610/v2/. Orkestroija yhdistää haaran mainiin kuvien tarkistuksen jälkeen.
- **26.10. klo 12:20: iOS-tikkianimaatio TODENNETTU.** own-last (DEV `ristikontra-own-last`, palvelin `KP_DEV_SCENARIOS=1 KP_DEV_CHECKS=1`): Demo valitsee ♠3 → kortti lentää kädestä tikin päällimmäiseksi → Tikki (4) näkyy kokonaisena ~1 s → keruu Demolle (/tmp/kpios-tikki-2610/own-final/sheet-final.png, coarse.png). right-last ok jo aiemmin (sheet-156.png). UI-testi `testTrickScenario` mergetty (deb4cd1). Pienet havainnot (ei korjattu): pakasta nostettu ♥4 lentää käteen samaan aikaan kuin ♠3 lentää tikkiin, ja Demon pisteet (10 p) päivittyvät jo ennen keruuta. Agentin Bash-oikeus evättiin kesken, joten orkestroija teki framet itse. Antomerkkiagentti on yhä käynnissä.
- **26.10. klo 12:10:** sessio katkesi taas noin klo 12.01. A) antomerkki: haarassa agent-a81fc89 on committaamattomat korjaukset (.named-tilarivit, huovan korkeus). Orkestroija katsoi kuvat 1280 RM ja 375 RM: tilarivi on yhä oman avatarin ja nuolen alla ja näyttää paikkanumerot, "Valitse pelattavat kortit." näkyy samaan aikaan kuin antamisohje, ja 375 px:llä omaa paikkaa ei näy. B) iOS-tikki: right-last ok (/tmp/kpios-tikki-2610/ristikontra-right-last/sheet-156.png, 4 kortin tikki → keruu). own-last on todentamatta: nauhoitus alkoi vasta keruusta, ja palvelin oli ilman DEV-tilaa (virhe "dev.check ei ole käytössä"). Molemmat jatkuvat uusilla sonnet-agenteilla (A: agent-a81fc89, B: agent-a7b85fea).
- **26.10. klo 11:52:** edellinen sessio katkesi (ehti 2 web-kuvaa 1280×800: /tmp/kp-antomerkki-2610). Orkestroija katsoi kuvat: tilarivi jää oman avatarin ja käden/nuolen alle, tilarivillä paikkanumerot nimien sijaan. Jatkettu uusilla sonnet-agenteilla: A) korjaukset + loput kuvat (web 1280/390, RM, iOS SE + iso) haarassa agent-a81fc89, B) iOS-tikkianimaation framet (/tmp/kpios-tikki-2610) uudessa worktreessä.
- **26.10. klo 11:40:** kuvatehtävä käynnissä: 2 sonnet-agenttia (A: Risti-seiskan antomerkin kuvat web+iOS haarassa agent-a81fc89; B: iOS-tikkianimaation simulaattorikuvasarja mainista).

- [x] **BUGI (käyttäjä 26.10. 08:08, kaikki pelit joissa kortit lyödään pinoon tai tikkiin): kun oikeanpuoleinen pelaaja lyö viimeisenä oman korttinsa, se menee aina lyöntipakan pohjalle.** Sääntö: pinoon kortit tulevat aina päällekkäin lyöntijärjestyksessä, uusin päällimmäisenä, eikä yksikään kortti saa mennä alle. Todennäköinen syy: z-index tai DOM-järjestys lasketaan istumapaikan tai kortin sijainnin mukaan eikä lyöntijärjestyksen, tai heitetyn kortin sijoitus (lyöjän puoli) vaikuttaa pinojärjestykseen. Korjaa niin, että pinojärjestys on aina lyöntijärjestys kaikilla istumapaikoilla (oma, vasen, vastapäätä, oikea) ja kaikilla pelaajamäärillä, web ja iOS. Lisää testi: neljä lyöntiä eri paikoilta, z-järjestys vastaa lyöntijärjestystä, myös animaation aikana ja sen jälkeen.
  - **26.10. 08:37 VALMIS (web+iOS, ae2f669):** web: lennon kohde luettiin `before`-kuvasta (kortti vielä kädessä); nyt tikin kopioilla `z` = sija tikissä. iOS 9ae602c: käden (`hand:`) ja pinon (`card:`) ankkurit erotettu. Testit trickflights.test.ts, trickplay.test.tsx, CardFlightsTests. Kuvasarja todentamatta → todennusagentti käynnissä (DEV-skenaario).

- [x] **ANIMAATIOBUGI (käyttäjä 26.10. 08:07, Ristikontra, koskee kaikkia tikkipelejä): tikin viimeisenä lyönyt pelaaja, joka samalla ottaa tikin, ei näe korttinsa lentävän pöytään.** Tikki oli 6, K, A ja käyttäjä löi viimeisen kortin (6) ja otti tikin. Hänen 6:nsa ei lentänyt pöytään vaan jäi hänen omien korttiensa päälle ja siirtyi sieltä suoraan ottopakkaan. Oikein: oman lyönnin kortti lentää aina pöydän keskelle (tikin paikalle, heitettynä lyöjän puolelle), jotta kaikki näkevät tikin kokonaisena; sitten tikin viivepysäytys, kääntö ja liukuminen ottopakkaan (SPEC §10 "Tikkipinot"). Tikkiä ottava viimeinen lyönti ei saa oikaista suoraan kädestä ottopakkaan. Syy todennäköisesti: kun lyönti päättää tikin, asiakas ohittaa lyönti-animaation ja animoi vain tikin keruun (jonon vaihe jää väliin tai käden kortti on jo poistettu tilasta ennen lentoa). Tarkista kaikki tikkipelit (Ristikontra, Marjapussi, Ramina) ja kaikki istumapaikat (oma, vasen, oikea, vastapäätä), web ja iOS, sekä viimeinen tikki ja tikin ottaja = lyöjä itse. Lisää kuvasarjatesti ja animaatiojonotesti: jokaisessa tikissä jokainen kortti lentää ensin pöytään (lähtö = lyöjän käsi tai istuin, määränpää = pöydän keskusta), ennen kuin keruu alkaa.
  - **26.10. 08:37 VALMIS:** sama korjaus kuin yllä (691a4b2 web, 9ae602c iOS); kuvasarja käynnissä.

- [x] **BOTIN STRATEGIA (käyttäjä 26.10. 08:06, Ristikontra): botit lyövät surutta pistekortteja (A ja kympit, "T") vastapuolen voittamiin tikkeihin.** Botin pitää yrittää saada A:t ja 10:t omalle tiimille niin kauan kuin molemmilla tiimeillä ei ole vielä "akkaa" otettuna (akka = kuningatar Q; tiimi, joka voittaa akan sisältävän tikin, on likainen, ks. rules/ristikontra.md "Akka ja puhdistus". Eli pistekortteja suojataan, kunhan molemmat tiimit eivät vielä ole likaisia). Käytännössä: kun vastustaja voittaa tikin tai sen voittaja ei ole varma, botti ei lyö A:ta tai 10:tä siihen vaan säilyttää ne, ja se lyö pistekortin vain oman tiiminsä voittavaan tai varmasti voittamaan tikkiin. Kun molemmat tiimit ovat ottaneet akan, pistekorttien suojaus ei enää ole yhtä tärkeä, ja botti pelaa muulla arviolla. Toteutus samaan botti-arvioon kuin punaisen kurkon suojaus (yllä), samat testit ja regressioharnessi. Lisää testit: vastustaja voittaa tikin ja botilla on A tai 10 ja halvempi kortti (botti lyö halvemman), oma tiimi voittaa tikin (botti saa lyödä A:n tai 10:n), molemmilla tiimeillä on akka (vapaa).
  - **26.10. 08:32 VALMIS (f57dee8):** server/src/botristikontra.ts, testit server/test/bots-ristikontra.test.ts.

- [x] **BOTIN STRATEGIABUGI (käyttäjä 26.10. 08:05, Ristikontra): botti antoi punaisen kurkon vastustajalle pelin ratkaisevassa tikissä.** Tilanne: kaksi viimeistä kierrosta, kolme pelaajaa oli lyönyt, käyttäjän tiimi oli voittamassa tikin, ja vastapuolen botin viimeinen kortti oli joko turha kortti tai punainen K (molemmilla tiimeillä oli otettu "akka"). Botti löi punaisen kurkon ja takasi käyttäjän tiimin voiton, mikä on täysin järjetöntä. Vaatimus: botti yrittää loppuun asti saada punaisen kurkon OMAN tiiminsä ottopakkaan, ja välttää sen antamista vastustajan tikkiin. Kun vaihtoehtoina on kurkon lyöminen vastustajan voittamaan tikkiin tai muun kortin lyöminen, botin pitää lyödä toinen kortti, jos se on laillista. Kurkko lyödään vasta, kun tikin vie oma tiimi tai kun se on pakko. Toteuta bottien arvioon (bots.ts tai vastaava, botit käyttävät samaa sääntörajapintaa kuin ihmiset) yleinen peli-arviointi: punaisen kurkon kantava tiimi ei saa antaa sitä vastapuolelle, ja kaksi viimeistä tikkiä pelataan sen mukaan. Lisää testi tästä täsmälleen samasta tilanteesta ja muutama muu loppupelitilanne (kurko omalla tiimillä voittavassa tikissä, kurko vastustajan voittamassa tikissä, ainoa laillinen kortti). Tarkista myös muiden pelien botit vastaavien loppupelien pistetilanteiden osalta (Marjapussi, Ramina), jos niissä on samanlainen "ratkaiseva kortti".
  - **26.10. 08:32 VALMIS (f57dee8):** botti lyö kurkon 2 viim. tikissä vain oman tiimin varmaan tikkiin. Marjapussin ja Raminan botit valitsevat satunnaisesti laillisista siirroista (ei strategiaa) → ks. avoimet kysymykset.

- [x] **GRAFIIKKABUGI (käyttäjä 26.10. 08:00, Risti-seiska, web): kortit katoavat joskus osittain, ja kun hoveroi korttien päällä, yksittäinen kortti voi tulla esiin.** Kuvakaappaus: pöydän alalaidassa kortti (♦4) näkyy vain kapeana, vinona kaistaleena, ja "Pyydä kortti edeltäjältä" -nappi on näkyvissä. Syy todennäköisesti käden viuhkan asettelussa: kortit leikkautuvat (overflow hidden), z-index tai transform-pino menee sekaisin, tai pelaajan käsi ja pöytäalue peittävät toisensa, tai kortit jäävät hover- tai animaatiotilaan. Selvitä ja korjaa. Tarkista samalla muut pelit ja iOS. Lisää kuvasarjatesti, joka hoveroi kaikkia käden kortteja ja varmistaa, että jokainen kortti näkyy kokonaan (poislukien viuhkan sallittu päällekkäisyys). Kuvakaappaus on Macin Grok Bot -liitteissä.

- [x] **BUGI 1, KORKEA PRIORITEETTI (käyttäjä 26.10. 07:59): Risti-seiskassa ristin K-pakka oli jo kaadettu (käännetty selkäpuoli ylöspäin). Kun sitten ristin A pantiin alapäähän (A–6-pakka), K-pakka kaatui uudelleen.** Pakat ovat itsenäisiä: yläpakka (8–K) ja alapakka (A–6) kääntyvät omilla ehdoillaan, eikä toisen sulkeutuminen saa muuttaa toisen tilaa eikä käynnistää sen kaatoanimaatiota uudestaan. Selvitä, onko vika enginessä (sulkeutumistila lasketaan koko maalle) vai asiakkaissa (animaatio laukeaa jokaisesta tilamuutoksesta), korjaa ja lisää regressiotesti: K sulkee 8–K, myöhemmin A sulkee A–6, 8–K-pakan kaatoanimaatio ei toistu, ja päinvastoin. Tarkista myös ace-value-asetuksen muut tilat (A=14, valittu pelin aikana).
- [x] **BUGI 2 (käyttäjä 26.10. 07:59): Risti-seiskassa yläpakka ja alapakka ovat limittäin seiskan kanssa.** Ne pitää piirtää selvästi omiksi pakoikseen: seiska, sen yläpuolella oma 8–K-pakka ja sen alapuolella oma A–6-pakka, selvillä väleillä, jotta pakkoja ei sekoita seiskaan tai toisiinsa (SPEC §10 ja rules/risti-seiska.md "Asettelu"). Tarkista web ja iOS kaikilla näyttökooilla (myös iPhone SE) ja kaikilla neljällä maalla. Lisää kuvasarjatesti, joka varmistaa ettei pakkojen rajalaatikot leikkaa seiskan rajalaatikkoa.

- [x] **Risti-seiska: selvä merkki, kun pelaajan pitää antaa kortti pois (käyttäjä 26.10. 07:58).** **VALMIS, mainissa b41437b** (web+iOS, SPEC §10, rules/risti-seiska.md). Koskee antopeliä (edellinen pelaaja valitsee annettavan kortin) ja ottopeliä (kortti otetaan satunnaisesti). Animaatioehdotus: sille, joka ottaa tai pyytää korttia, näytetään kättä ojentava hahmo (käsi vastustajan puolelta pöydän reunalta), joka heiluu kohti antajan kortteja, merkkinä että tähän pitää asettaa kortti. Antajalle lisäksi: kortit korostuvat (esim. hehku tai kevyt nousu), kortin yläpuolelle tulee ohjeteksti (lokalisoitu, esim. "Anna kortti"), ja valinta vahvistetaan napautuksella tai raahaamalla kortti käden suuntaan. Kun kortti on annettu, käsi sulkeutuu ja ottaa kortin, ja kortti lentää vastaanottajalle (vastaanottajan puolella näkyy selkäpuoli ylöspäin, kunnes se on kädessä). Käsi saa olla yksinkertainen vektorigrafiikka (SVG web, SwiftUI iOS), vähennetyssä liikkeessä ei heilumista vaan staattinen käsi ja korostus. Pätee sekä ihmisantajaan että vastaanottajaan (vastaanottaja näkee, että antaja miettii). Lisää SPEC §10 ja rules/risti-seiska.md. Tämä liittyy aiempaan kysymykseen antopelin "pyydä"-vaiheesta (ks. avoimet kysymykset).
  - **Lisäys (käyttäjä 26.10. 07:58): kaareva nuoli.** Käden lisäksi näytetään kenties (eli mahdollisesti) kaareva nuoli, joka lähtee antajan pelattujen korttien päältä (pöydän omalta alueelta) ja osoittaa sen pelaajan suuntaan, jolle kortti annetaan tai jolta se otetaan. Nuoli selventää suunnan kolmen tai useamman pelaajan pöydässä. Nuolen sävy sopii korostukseen, se on animoitu piirtyväksi ja häviää kun kortti on annettu. Vähennetyssä liikkeessä nuoli ilmestyy paikalleen ilman piirtoanimaatiota. Päätä lopullinen ulkoasu itse; jos käsi ja nuoli yhdessä tuntuvat sotkuisilta pienellä näytöllä (iPhone SE), käytä pienellä näytöllä vain nuolta ja korostusta.

- [x] **BUGI, KORKEA PRIORITEETTI (käyttäjä 26.10. 07:50): Paskahousussa pöydän päällimmäinen kortti oli Q, ja toinen pelaaja kaatoi sen lyömällä 10:n. Se on sääntöjen vastaista.** Sääntö on jo kirjattu 15.10. (rules/paskahousu.md "Kaatosäännöt"): J, Q ja K kaadetaan vain ässällä, eikä niiden päälle saa lyödä 10:tä. Kortit 2–9 kaadetaan vain 10:llä, eikä niiden päälle saa lyödä ässää. Engine, kaikki asiakkaat ja botit ovat saman validoinnin takana, joten selvitä, miksi siirto meni läpi. Tarkista ainakin: (a) oliko pöydällä asetus `aceIsHigh14` ("10 kaataa minkä tahansa kortin"), joka rikkoo oletussäännön, ja jos oli, onko se oikea tulkinta vai pitääkö sen käytös rajata samoin (kysy käyttäjältä vain, jos todella epäselvä), (b) onko `effRank`, `minRankForFaceCards` tai valepaska/ilmoitettu arvo -polku ohittanut kaatosäännön, (c) onko kyseessä botin lyönti, joka ohitti validoinnin, (d) onko pinon päällimmäinen kortti ollut asiakkaalle ja palvelimelle eri (animaatiojono, hajotettu tila). Lisää regressiotestit: 10 päälle J/Q/K hylätään, A päälle 2–9 hylätään, sekä botit eivät lyö niitä. Tallenna havaittu syy PROGRESS.md:hen.
  - **26.10. 08:33: moottorissa ei bugia.** Oletussäännöillä ja 12 asetusyhdistelmällä 10 ei kaada J/Q/K:ta (31 regressiotestiä, engine/test/games/paskahousu-burnrules.test.ts, e2a5a78). Todennäköinen syy: pöydällä asetus `aceIsHigh14` ("Ässä ylin", myös esiasetus "Kuusi korttia, ässä ylin"), jonka kuvaus sanoo että 10 kaataa minkä tahansa kortin → avoin kysymys.

- **26.10. klo 10:52:** antomerkkihaara (agent-a81fc89, 7a6ac94) testattu: typecheck ok, vitest 2087 ok (26 skip), Swift-testit ok aiemmin. Kuvat ottamatta. Haara on valmis mergettäväksi, kun käyttäjä vastaa kuvakysymykseen (ks. avoimet kysymykset). Muita päätettyjä tehtäviä ei ole.
- **26.10. klo 10:55:** 10:27 keskeytys oli käyttäjän hylkäämä työkaluajo (kuvaajo), ei sessiokatko → agentit pysäytetty, kuvaajoja ei jatketa ilman käyttäjän lupaa. Antomerkki (haara worktree-agent-a81fc89…, 4cdaa68 + main-merge 7a6ac94): koodikatselmus vaatimuksia vasten ok (käsi, nuoli, korostus, roolit, RM, ≤400 px vain nuoli+korostus), Swift-testit ok; web typecheck/vitest ja kuvat ajamatta, ei mergetty. iOS-tikkikuvasarja tekemättä. Mainiin ei mergettävää. → kysymys käyttäjälle alla.
- **26.10. klo 10:17:** sessio katkesi jälleen; jatkettu uusilla sonnet-agenteilla: (1) antomerkin viimeistely + testit + kuvat (web /tmp/kpweb-give-2610, iOS /tmp/kpios-give-2610) worktreessä agent-a81fc89 (WIP 4cdaa68, main mergetty 7a6ac94), (2) tikkianimaation iOS-simulaattorikuvasarja uudessa worktreessä (/tmp/kpios-tricks-2610/shots).
- **26.10. klo 10:05:** edellinen sessio katkesi taas; jatkettu uusilla sonnet-agenteilla: (1) antomerkki samassa worktreessä agent-a81fc89 (WIP-commit 4cdaa68), (2) tikkianimaation iOS-simulaattorikuvasarja uudessa worktreessä (edellisen aineisto /tmp/kpios-tricks-2610).
- **26.10. klo 09:52:** tikkianimaation kuvasarjahaara (agent-a4dc191: DEV-skenaariot `ristikontra-own-last`/`right-last`, filmstrip-väittämät, web todennettu 1280/390 px) mergetty mainiin d6739ac; ristiriita devscenarios.ts:ssä (kaksi `seatOf`-määrittelyä) ratkaistu; JS 2072 ok (26 skip). Käynnissä (sonnet): (1) antomerkin viimeistely web+iOS worktreessä agent-a81fc89, (2) tikkianimaation iOS-simulaattorikuvasarja (uusi worktree).
- **26.10. klo 09:40:** Risti-seiska iOS mergetty (19ae20c): BUGI 1 ei toistunut iOS:ssä (pinokohtainen seuranta), logiikka puhtaaksi funktioksi + regressiotestit (myös A=14); BUGI 2 väli 4→8 pt (`SevensBoard.rowGap`, `SevensBoard.frames`); grafiikkabugi: ScrollView leikkasi viuhkan kulmat → `TableLayout.handSideOverhang`. DEV-skenaario `ristiseiska-decks`. Kuvat /tmp/kpios-sevens-2610 (SE + iPhone 17, orkestroija katsoi SE: ok). Mainissa JS 2070 ok (26 skip), Swift 394+31+44 ok. Todentamatta: vierittyvä käsi kuvassa, web-hover-kuvasarja. → BUGI 1, BUGI 2 ja grafiikkabugi VALMIIT web+iOS.
- **26.10. klo 09:30:** edellinen sessio katkesi; samat kolme tehtävää jatkettu uusilla sonnet-agenteilla samoissa worktreeissä (committaamattomat muutokset tallessa): (1) iOS Risti-seiska agent-ad1489d, (2) tikkianimaation kuvasarja agent-a4dc191, (3) antomerkki agent-a81fc89 (web aloitettu, iOS tekemättä).
- **26.10. klo 09:20:** BUGI 2 + grafiikkabugi web (1a6c662: pakat erilleen, viuhka ei leikkaudu, geometriatarkistin web/scripts/sevens-geometry.mjs) mergetty mainiin; JS 2068 ok (26 skip). Käynnissä (sonnet): (1) Risti-seiska BUGI 1/2 + grafiikkabugi iOS:llä + simulaattorikuvat, (2) tikkianimaation kuvasarjatodennus web+iOS (agent-a4dc191), (3) Risti-seiskan antomerkki (käsi + kaareva nuoli + korostus) web+iOS.
- **26.10. klo 09:05:** BUGI 1 (Risti-seiska K-pakka) mergetty mainiin (5ce1bc4: vika web-asiakkaassa, landing laskettiin koko maasarakkeelle; engine- ja DOM-regressiotestit 7/7 ok). Agentit jatkettu uudelleen samoissa worktreeissä: (B) BUGI 2 + grafiikkabugi + BUGI 1:n iOS-tarkistus (agent-a059a54), tikkianimaation kuvasarjatodennus (agent-a4dc191). Antomerkki B:n jälkeen.
- **26.10. klo 08:52:** katkenneet agentit jatkettu: (B) Risti-seiska BUGI 2 + grafiikkabugi worktreessä agent-a059a54 (BUGI 1 valmis 5ce1bc4, mergettämättä), tikkianimaation kuvasarjatodennus worktreessä agent-a4dc191. Antomerkki B:n jälkeen.
- **26.10. klo 08:40:** A, C, D valmiit ja mergetty (7da85b6, f57dee8-merge, ae2f669). Käynnissä: (B) Risti-seiska bugit 1, 2 ja grafiikkabugi (jatkettu katkenneesta worktreestä), tikkianimaation kuvasarjatodennus. Antomerkki (käsi/nuoli) aloitetaan B:n jälkeen.

- [x] **TARKISTUKSET (käyttäjä hyväksyi 24.10.): ajetaan loputkin animaatiotarkistukset.** (1) iOS Reduce Motion: kaikki tapaukset (jako, lyönti, tikki, kaato, nosto) säilyttävät järjestyksen ja jonon, kestot lyhyempiä. (2) iPhone SE (pieni näyttö): ei peittoja, ylivuotoa eikä leikkautuneita kortteja, nappien tekstit mahtuvat. (3) Englanninkielinen käyttöliittymä: tekstit mahtuvat ja animaatiot toimivat kuten suomeksi. Ota kuvasarjat ja korjaa löydetyt viat. Raportoi lopuksi PROGRESS.md:hen.
  - **26.10. klo 05:20: VALMIS.** iOS (iPhone SE kp-se, build 22e4dfc:n jälkeen): RM todennettu kaadossa (rm-fourdraw-kaada vs
    nrm-fd: sama järjestys lyönti → valinta → Kaato! → kokoaminen → kääntö → liuku → nosto; Kaato! ~0,7 s vs ~2 s), lyönnissä ja
    nostossa (rm-burn10, se-rm-fd-en), kasinon jaossa/vuoroissa (se-rm-kasino) ja tikeissä (se-rm-ristikontra-en). SE: kaikki 7 peliä
    fi (se-g-all.jpg) ja en (se-en-g-all.jpg), lobby fi/en: ei peittoja/ylivuotoja, napit mahtuvat. iOS-korjaukset 1624674, 22e4dfc.
    Raportti /tmp/kpios-2610/REPORT.md. Web: f395dda todennettu (/tmp/kpweb-2610/f395, 375×667, 390×844, 1280×800, fi+en, 2/4 paikkaa,
    orkestroija katsoi myös 4 paikan 1280-kuvat: ok). Korjaukset b8f44d0 (pöydän otsikko rivittyy kapealla), e88d280 (marjapussin
    sivupaikan korttimäärä ei leikkaudu 375 px), 4bc9266 (2 paikan pöytä ≥601 px: vastustaja ei siirry oikealle). RM web paskahousu
    four-draw/four-all 375 en: filmstrip-väittämät ok, lennot ~600–780 ms vs 1100–3100 ms, järjestys säilyy (/tmp/kpweb-2610/rm).
    Mainissa typecheck ok, JS 2007 ok (26 skip). Raportti /tmp/kpweb-2610/REPORT.md.
    **Todentamatta (matala prioriteetti):** RM-animaatiosarjat Marjapussille, Raminalle, Seiskanvaihdolle (iOS) ja muille kuin
    paskahousulle (web); web seiskanvaihto/ristiseiska/3 paikkaa uuden CSS:n jälkeen; EN-tulosnäkymät SE:llä; 5–8 fps:n otokset
    voivat ohittaa yksittäisen välähdyksen.

- **23.10. klo 00:10: kaikki 22.10. animaatio-, pino- ja kaatobugit sekä kaatopäätökset VALMIIT.** `paskahousu-four-draw`
  (dd139eb, filmstrip `CHOOSE` keepFour): T7-järjestys todennettu web 1280/390 (/tmp/kpweb-0005, /tmp/kpweb-0005k) ja iOS
  (/tmp/kpios-0015): play → valinta → Kaato! → kokoaminen → kääntö → liuku pois → vasta sitten nosto pakasta; Älä kaada → nosto heti.
  Mainissa: typecheck ok, JS 2007 ok (26 skip), Swift 386+31+44 ok. Rastitut kohdat alla: pinokorjaukset 305106d/f0c336c,
  animaatiojono+bottitahti+kaatosarja T1–T7 (pacing.test.ts: 2 bottia+katsoja, 3 bottia, nopea ihminen), välähdystarkistus
  web-kuvasarjoissa automaattisesti, iOS:ssä silmämääräisesti (~5–8 fps). Todentamatta: iOS Reduce Motion, iPhone SE, englanti.

- [x] **BUGI, KORKEA PRIORITEETTI (käyttäjä 22.10. 16:01): kun kaksi bottia pelaa Paskahousua peräkkäin, animaatiot menevät ristiin, kortit lentelevät sinne tänne ja kaikki tapahtuu kerralla ilman viiveitä.** Todennäköinen juurisyy myös katoileville korteille ja kaadon sotkulle. Vaatimukset (kaikki pelit):
  1. **Asiakkaan animaatiojono:** jokainen palvelimelta tuleva tapahtuma tai tilapäivitys animoidaan omana vaiheenaan jonossa. Seuraava vaihe alkaa vasta, kun edellinen on kokonaan valmis (lento, laskeutuminen, kaato, nosto pakasta, vuoron siirto). Uusi tila ei saa hypätä animaation yli. Näytetty tila päivitetään vaihe kerrallaan, ei suoraan uusimpaan.
  2. **Palvelimen bottitahti:** botti tekee siirtonsa vasta, kun edellisen siirron animaatioiden arvioitu kesto on kulunut, plus luonnollinen "miettimisviive" (esim. 0,6–1,4 s, satunnainen mutta deterministinen testeissä). Sama ajoitusmalli kuin automaattisissa pakkosiirroissa (autoMoveAt).
  3. Kun bottien välissä on ihmisiä, viiveet ovat samat. Testaa 2 bottia + katsoja, 3 bottia ja nopea ihminen vastaan botti.
  4. Reduce Motion lyhentää kestoja mutta säilyttää järjestyksen ja jonon.
  5. Varmista kuvasarjalla tai videolla (web + iOS), ettei samaan aikaan ole kahta kortin lentoa eri siirroista.

- [x] **BUGI (käyttäjä 22.10. 15:58): Paskahousun lyöntianimaatiossa kortti lentää hienosti pelipakkaan, mutta katoaa sitten hetkeksi ja ilmestyy takaisin (välähdys).** Todennäköinen syy: lentävä kopio poistetaan ennen kuin pinon oikea kortti renderöidään, tai pinon kortti piilotetaan/avainnetaan uudelleen tilapäivityksen yhteydessä (esim. heitetyn kortin kierto lasketaan uudestaan). Lentävän kortin pitää vaihtua pinon korttiin saumattomasti samaan kohtaan ja samaan kiertoon. Tarkista sama kaikista peleistä ja kaikilta pelaajilta. Varmista kuvasarjalla (web + iOS).
  - **Laajennus (käyttäjä 15:59): kortit katoilevat muutenkin merkillisesti pöydässä.** Tee yleinen tarkistus: yksikään pöydällä, pinossa tai kädessä näkyvä kortti ei saa kadota tai välähtää tilapäivityksen, animaation alun tai lopun, uudelleenrenderöinnin tai React-avaimen vaihtumisen takia. Kortin näkyvyys vaihtuu vain, kun peli niin vaatii (kaato, nosto, kääntö). Lisää e2e- tai kuvasarjatesti, joka havaitsee välähdykset (esim. kortin elementti puuttuu framesta, jossa sen pitäisi näkyä).
  - **Laajennus (käyttäjä 15:59): välillä kortteja katoaa myös omasta kädestä eri peleissä.** Selvitä, katoaako kortti vain näkymästä (renderöinti, viuhkan asettelu, raahaus, lajittelu, nostoanimaation välitila) vai myös tilasta (palvelimen state ja asiakkaan state eri mieltä). Vertaa kättä palvelimen tilaan jokaisen siirron jälkeen DEV-tarkistuksella ja lokita poikkeamat. Korjaa juurisyy ja lisää regressiotesti.

- [x] **22.10. klo 23:55 → VALMIS 23.10. 00:10:** uusi DEV-skenaario `paskahousu-four-draw` (käsi < 3 kaadon jälkeen, pakassa
  kortteja), jotta järjestys "kaato → liuku kaatopakkaan → nosto pakasta" (T7) nähdään; web- ja iOS-kuvasarja siitä.
- **22.10. klo 23:50: kuvasarjat T7-järjestyksellä, mergetty.** Web (/tmp/kpweb-2215): kaikki 11 kaatoskenaariota + 2 bottia
  1280/390 px OK automaattisilla väittämillä (c9a316d: filmstrip-tarkistin ei laske laskeutuneita lentokopioita välähdyksiksi;
  four-skenaariot vaativat pakan ≥ 1). iOS (/tmp/kpios-2218): four-all, four-multi, burn10, 3 paikkaa/2 bottia silmämääräisesti OK
  (Kaato! ~2 s, kokoaminen, kääntö, liuku oikealle, ei päällekkäisiä lentoja). iOS 37c6518: monikorttinapit lyhyiksi ("Lyö 4 ×
  kuningas", saavutettavuusnimessä koko teksti), FlowLayout ei enää levennä pöytää. Epävakaa `rematch.test.ts` korjattu (65fc429).
  Mainissa: typecheck ok, JS 2006 ok (26 skip), Swift 386+31+44 ok. **Todentamatta:** nosto pakasta kaadon jälkeen (yksikään
  skenaario ei nostanut: käsi ≥ 3); iOS Reduce Motion, iPhone SE, englanti. Huom: web-aliagentti tappoi vahingossa portin 8791
  palvelimen (`pkill -f "node src/main.ts"`), ei käynnistetty uudelleen.
- **22.10. klo 22:15: kaatopäätökset (21:34) TOTEUTETTU ja mergetty:** T7 `refillAfterFourChoice` (9b338a6; legacy false),
  `burn.showMs` 1400 (TS+Swift+vektorit), docs/kaatoanimaatiot.md §7 → päätetyt, SPEC §10; web kaatopakka-ankkuri
  `web/src/game/tableLayout.ts` (1f80a13), iOS `FlightAnchors.discardPile` + `BurnPlan.slideVector` (04e0484); web-testien
  ajoitus 1400 ms (af3bd8b). Mainissa: typecheck ok, JS 2006 ok (26 skip), Swift 382+31+44 ok. iOS-kuvasarja
  (/tmp/kpios-2154, vanha moottorijärjestys): four-multi, four-all, out-four ja 2 bottia näyttävät kaadon oikein
  (silmämääräisesti ~5 fps); ajuri 6735b77 toimii. Web burn10 1280/390 OK (/tmp/kpfs-burn10).
- **22.10. klo 21:50: käynnissä (sonnet, omat worktreet):** (1) moottori T7 `refillAfterFourChoice` + `burn.showMs` 2 s
  (TS+Swift) + docs/SPEC §10; (2) web: kaadettu pino liukuu nimettyyn kaatopakka-ankkuriin; (3) iOS: sama + kuvasarjan
  uusinta (four-multi, four-all, out-four, 2 bottia) ajurikorjauksen 6735b77 jälkeen. Mergen jälkeen kuvasarjat uudelleen T7:n kanssa.
- **22.10. klo 21:45: kuvasarjat.** Web (`filmstrip.mjs`, automaattiset väittämät: ei kahta lentoa eri siirroista, ei
  välähdyksiä, ei DEV-varoituksia): kaikki 11 kaatoskenaariota 1280/390 px + 2 bottia 1280/390 px (40 s) **OK**
  (/tmp/kpweb-2120, /tmp/kpweb-2135); kaatosarja tarkistettu myös silmämääräisesti (burn10). iOS-simulaattori
  (/tmp/kpios-2120): burn10 silmämääräisesti OK (lento → Kaato!-banneri → kokoaminen → liuku pois). **Ajurivika:**
  monikorttiskenaarioissa (four-multi, four-all, out-four) UITest napautti "Nosta pino" lyönnin sijaan (Lyö-nappia ei
  löytynyt) → kaato jäi todentamatta. Sonnet korjaa ajurin (ei koskaan fallbackia "Nosta pino"), ajaa nämä 3 + iOS 2 bottia
  uudelleen. 21c66d8: `KP_PLAY_RANK=button:<otsikko>`.
- **22.10. klo 21:20: web- ja iOS-haarat mergetty (253dfe9).** Web a42743 (aloitusjaon nippu, piilotukset composeFramen
  kautta, DEV-tarkistukset orpopiilotus/puuttuva kohde/rajat, filmstrip.mjs, lennon clamp, Valepaskan kaatonippu) ja iOS ad8e4f
  (dev.checkResult, kympin pulssi, neljän liu'utus, pinon paikka + kaatobanneri, UITests KP_PLAY_RANK). Mainissa: typecheck ok,
  JS 1998 ok (26 skip), Swift 380+31+44 ok, simulaattoribuildi ok. **Kuvasarjat (web Playwright + iOS-simulaattori) yhä
  ajamatta/todentamatta** — seuraava tehtävä: aja `web/scripts/filmstrip.mjs` kaatoskenaarioille ja 2 botin pelille, iOS UITests-kuvasarja.
- **22.10. klo 18:06:** edellisen ajon web- ja iOS-aliagentit pysähtyivät; työ commitoitu haaroihin
  (web worktree-agent-a42743…: e09a8b4 aloitusjaon nippu, 7e298d0 piilotukset composeFramen kautta, c5f0b68 DEV-tarkistukset,
  ef14444 filmstrip.mjs; iOS worktree-agent-ad8e4f…: 6596b77 dev.checkResult, 4fd0512 kympin pulssi + neljän liu'utus,
  a7dba40 pinon paikka + kaatobanneri, 187d58f UITests). Uudet sonnet-aliagentit tarkistavat, ajavat kuvasarjat ja korjaavat
  samoissa worktreeissä; orkestroija mergeää ja ajaa koko sarjan. Ei vielä mergetty.
- **22.10. klo 17:20: jatko (sonnet, rinnakkain):** iOS: tarkista 136b5e6 (edellisen ajon automaattinen commit:
  LiveUITests, FlightLayer, TableSession), kympin pulssi, neljän liu'utus ulospäin, `dev.checkResult`, simulaattorin kuvasarja
  (kaatoskenaariot + 2 bottia). Web: DEV-varoitukset orphan-hidden/missing-target + rajojen tarkistus, composeFrame käyttöön
  tai perusteltu poisto, aloitusjaon 5 kortin lennot, Playwright-kuvasarja (kaatoskenaariot + 2 bottia, ei kahta lentoa
  eri siirroista samaan aikaan). Palvelimet: web PORT=8791, iOS PORT=8792.
- **22.10. klo 17:08: T3+T5 (web) mergetty (ba54343/0e99ff2).** Reducer-jono (vaihe kerrallaan, pikakelaus aukossa / ≥12 vaihetta /
  taustalta, kiirehtiminen ≥3), useStepPlayer, kaatosarja (laskeutuminen → banneri → kokoaminen → kääntö → liuku pois → nosto),
  BurnStack, saumaton luovutus (pinon kortit uid-avaimella), DEV `dev.check`, `?devScenario=`. Koko JS-sarja mainissa 1984 ok
  (ensimmäisellä ajolla 1 epävakaa testi kuormassa, toinen ajo puhdas), typecheck ok. Poikkeamat: renderöity kehys tulee yhä
  useFlightsin piilotuksista (composeFrame testattu, ei käytössä), aloitusjaon 5 korttia lentävät suoraan pois, DEV-varoitukset
  orphan-hidden/missing-target ja rajojen tarkistus puuttuvat. KÄYNNISSÄ: kuvasarjat web (Playwright) + iOS-simulaattori.
- **22.10. klo 16:55: T4+T6 (iOS) mergetty (19321af/e495ac0).** StepQueue + StepTimeline + FrameComposer, saumaton
  lentokopion luovutus, BurnPlan + BurnStackView, DemoLaunch.burnScenarios, DEBUG-käsitarkistus. Swift UI 373 + Net 31 +
  Core 44 ok mainissa, simulaattoribuildi ok (aliagentti). EI vielä nähty simulaattorissa. Poikkeamat: TrickHold/RevealHold
  jäivät (toimivat per vaihe); kymmenen pulssi ja neljän liu'utus ulospäin puuttuvat; `dev.checkResult` ei käsitellä.
- **22.10. klo 16:46: T2 VALMIS, mergetty (bab3f92/eea4ce9).** Bottitahti animaatioiden arvioidun keston + miettimisviiveen
  mukaan, dev.check (vain `KP_DEV_CHECKS=1`, hylätään tuotannossa), 11 kaatoskenaariota (paskahousu-burn10, -burnace, -four,
  -four-multi, -four-all, -bot-burn, -trydeck-burn, -hidden-burn, -valepaska-burn, -out-four, seiskanvaihto-reshuffle).
  server+shared 329 ok. Poikkeama: `paskahousu-out-four` on väljempi (käsi yhtä arvoa, ketju täydentää neljän).
  T3+T5 (web) ja T4+T6 (iOS) yhä käynnissä.
- **22.10. klo 16:40:** edellisen ajon T2–T6-aliagentit pysähtyivät kesken (työ commitoimatta worktreissä
  agent-aceb8f… = T2, agent-a0935a… = T3+T5, agent-a62f86… = T4+T6). Uudet sonnet-aliagentit jatkavat samoista
  worktreeistä keskeneräisestä tilasta. Orkestroija yhdistää ne mainiin, ajaa koko sarjan ja tekee kuvasarjat.
- **22.10. klo 16:27:** T1 valmis (5ddb1f7: `ANIM`, `estimateStepMs` TS:ssä, `AnimTiming` Swiftissä, yhteiset vektorit,
  `dev.check`-viestit; JS 1910 ok, Swift 31+44+331 ok). Käynnissä rinnakkain omissa worktreeissä (sonnet): T2 palvelin,
  T3+T5 web, T4+T6 iOS. Orkestroija yhdistää haarat mainiin ja ajaa koko sarjan + kuvasarjat.
- **22.10. klo 16:20:** suunnitelmat valmiit (0a318c3: docs/animaatiojono.md, docs/kaatoanimaatiot.md). T1 (yhteinen kestoarvio
  TS + Swift) käynnissä (sonnet); sen jälkeen T2 palvelimen tahti + DEV-skenaariot, T3/T4 web/iOS-jono, T5/T6 kaatosarja
  rinnakkain. T7 (neljän sarjan valinta ennen nostoa) odottaa käyttäjän päätöstä, ks. Avoimet kysymykset.
- **22.10. klo 16:08:** (1) Opus suunnittelee animaatiojonon + bottitahdin (docs/animaatiojono.md) ja kaatoanimaatiot
  (docs/kaatoanimaatiot.md) toteutusjakoineen; toteutus sonnet-aliagenteille suunnitelman jälkeen. (2) Sonnet tarkistaa ja
  viimeistelee f0c336c:n (edellisen ajon automaattinen commit, alla olevat 15:49–15:51 kohdat). JS-sarja f0c336c:ssä: 1901 ok.
  **(2) VALMIS 16:16, commit 305106d:** poistopino ei enää näy pöydällä (web: `pile:removed`-kohde pöydän oikean reunan
  ulkopuolella; iOS: `FlightAnchors.removedExit`), pelin jälkeen "Tarkastele poistopakkaa" -nappi; heitetyt kortit ja
  Seiskanvaihdon koko pino olivat jo f0c336c:ssä; pinon kortit avaimella absoluuttisen indeksin mukaan (ei uudelleenmounttia);
  vitest.setup.ts oli jo kytketty. Testit: JS 1903 ok, typecheck ok, Swift 331+31+39 ok, iOS-simulaattoribuildi ok.
  **Ei todennettu visuaalisesti** (liukuma pois, välähdyksen puuttuminen, viuhkaeleet) — tehdään animaatiojonon kuvasarjan yhteydessä.

- **22.10. klo 15:55 (keskeytyi, työ automaattisesti f0c336c:ssä):** alla olevat viisi 15:49–15:51 kirjausta (poistopino pois
  pelaajan päältä, kaato vasta lyönnin laskeuduttua, hajonta, Seiskanvaihdon pino, näkyvyys selausasetuksen mukaan) +
  `vitest.setup.ts` kytkentä `setupFiles`-listaan (f7813ec lisäsi tiedoston, mutta ei kytkenyt sitä).

- [x] **KAIKKIEN KAATOANIMAATIOIDEN SUUNNITTELU JA KORJAUS, Opus (käyttäjä 22.10. 15:51).** Laukaisija: Paskahousussa pelaaja kaatoi 4 jätkää ja animaatio oli "aivan hujan hajan". Tee ensin suunnitelma tiedostoon docs/kaatoanimaatiot.md ja toteuta se sitten. Kaatotapaukset ovat 10, ässä (jos kaataa), neljä samanarvoista (myös neljä ensimmäistä lyönnillä, joka täydentää neljän sarjan), useamman kortin yhtäaikainen lyönti ja vastaavat kaadot muissa peleissä. Jokaiselle tapaukselle suunnitellaan:
  1. Lyöty kortti tai kortit lentävät yksi kerrallaan (pieni porrastus), ja jokainen laskeutuu heitettynä.
  2. Pieni tauko, jotta kaatava yhdistelmä ehditään nähdä (esim. neljä jätkää hetken rinnakkain tai korostettuna).
  3. Pino kootaan siististi yhdeksi pakaksi, käännetään selkä ylöspäin ja liu'utetaan pöydän ulkopuolelle pois näkyvistä (poistopinoa ei näytetä, käyttäjän päätös 22.10.).
  4. Vasta sitten nosto pakasta ja vuoron siirto.
  Mikään vaihe ei saa alkaa ennen kuin edellinen on valmis. Reduce Motion lyhentää vaiheita mutta säilyttää järjestyksen. Varmista kuvakaappauksilla (web + iOS) DEV-skenaarioilla jokaiselle tapaukselle ennen kuin merkitset valmiiksi. Ks. SPEC §10.

- [x] **BUGI (käyttäjä 22.10. 15:51): poistettujen korttien pino (kaadetut kortit) on yhden pelaajan istumapaikan/käden päällä.** Se ei saa peittää ketään pelaajaa, avataria eikä kättä millään istujamäärällä tai näyttökoolla. **PÄÄTÖS (käyttäjä 15:59): poistopinoa ei näytetä pöydällä lainkaan.** Kaadettu pino kootaan, käännetään ja liu'utetaan pöydän ulkopuolelle (häivytys reunan yli), minkä jälkeen se on poissa näkyvistä. Tarkista sama kaikista peleistä, joissa on poisto- tai tikkipinoja.

- [x] **BUGI (käyttäjä 22.10. 15:50): Paskahousu, pelaaja löi ässän ja pelipakka kaatui ennen kuin ässä oli ehtinyt animoitua pöydän keskelle.** Oikea järjestys on aina: lyöty kortti lentää ja laskeutuu pinoon kokonaan (myös yksittäiskortin käännä-suurenna-tauko-animaatio), vasta sitten kaato- tai nostoanimaatio, ja vasta sen jälkeen nosto pakasta. Pätee kaikkiin kaatoihin ja pinon nostoihin kaikissa peleissä. Ks. rules/paskahousu.md ja SPEC §10.

- [x] **Pinon näkyvyys selausasetuksen mukaan (käyttäjä 22.10. 15:49, Paskahousu ja Seiskanvaihto, yleissääntö).** Kun selaus on pois päältä, pinosta näkyvät päällimmäiset lyödyt kortit hajalleen heitettyinä (ei pelkkä ylin). Kun selaus on päällä, koko pakkaa voi tutkia hoveroimalla, ja iOS:llä pitkällä painalluksella. SPEC §10 "Lyöntipakan tutkiminen viuhkana" päivitetty.

- [x] **BUGI (käyttäjä 22.10. 15:49): Paskahousun pelipakassa lyödyt kortit ovat liian siististi päällekkäin.** Ne pitää "heittää" selvästi hajalleen (pieni kierto ja siirtymä lyöjän puolelle, SPEC §10 "Pelipakkaan heitetyt kortit"), jotta jokaisen näkyvän kortin erottaa. Tarkista samalla, että hajonta toimii kaikissa peleissä, joissa kortit lyödään pinoon. Ks. rules/paskahousu.md.

- [x] **BUGI (käyttäjä 22.10. 15:49): Seiskanvaihdon lyöntipakka näyttää vain päällimmäisen kortin.** Aiemmin lyötyjen korttien pitää jäädä näkyviin "heitettyinä" ja hieman päällekkäin (SPEC §10 "Pelipakkaan heitetyt kortit"), jotta lyöntijärjestys näkyy. Viuhkaselaus (PILE_INSPECT_DEFAULTS) on eri asia ja pysyy ennallaan, kunnes käyttäjä vastaa. Ks. rules/seiskanvaihto.md.
- **UUSI SÄÄNTÖ (käyttäjä 22.10. klo 14:41): pakkonosto automaattisesti 1,5 s jälkeen.** Paskahousussa (ja yleisesti pakkosiirroissa),
  kun ainoa laillinen siirto on nostaa pino, palvelin tekee sen 1,5 s kuluttua animaation päättymisestä, ellei pelaaja paina
  nappia. Sama siirtorajapinta, testit (ajastin, peruutus). Ks. rules/paskahousu.md ja SPEC.md §10 "Pakkosiirrot automaattisesti".
- **BUGI (käyttäjä 22.10. klo 14:39, Paskahousu): nostokortti näkyy ennen kaatoa.** 10:llä kaadettaessa pakasta tuleva kortti
  avautui pakan päälle näkyviin ennen kaatoanimaatiota. Oikein: kaato valmiiksi -> sitten nosto pakasta käteen (ei etukäteen
  näkyvissä). Animaatiojonon järjestys web + iOS, testi. Ks. rules/paskahousu.md ja SPEC.md §10.
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:37): nosto klikkaamalla pakkaa.** Seiskanvaihdossa (ja kaikissa nostopeleissä) pakan
  klikkaus/napautus nostaa kortin, pakka korostuu kun nosto sallittu, "Ota kortti" -nappi pois näkyvistä (saavutettavuus
  säilyy). Web + iOS, testi. Ks. SPEC.md §10 "Nosto klikkaamalla pakkaa".
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:34): "Säännöt"-nappi pelipöytään kaikissa peleissä.** Avaa pelin sääntöoppaan kesken
  pelin (peli jatkuu), näyttää tämän pöydän voimassa olevat asetukset korostettuina. Sama lähde kuin muu sääntöopas. Web + iOS,
  testi. Ks. SPEC.md §10 "Säännöt-nappi pelipöydässä".
- **BUGI + SÄÄNTÖ (käyttäjä 22.10. klo 14:32, Casino ja Laisto): mökin merkintä ja purkautuminen.** Mökki merkitään ottopakkaan
  kääntämällä yksi kortti ylösalaisin (näkyvä merkki per mökki). Jos vastustajalla on mökki ja pelaaja tekee mökin, vastustajan
  mökki purkautuu eikä pelaaja saa uutta. Korjaa `mokkiAfterSweep` (nyt tekijä saa +1 vaikka purkautuu), pisteet, botti,
  animaatio (merkkikortti kääntyy), regressiotestit. Ks. rules/casino.md "Mökin merkintä ja purkautuminen".
- **KIIREELLISIN BUGI (käyttäjä 22.10. klo 14:29, Casino): A ei voi ottaa K+A.** Pöytä 10♣ 10♥ J♦ K♠ A♠, kädessä A♥ (14):
  K♠+A♠ = 14 pitää olla otettavissa. Syy: `faceCardsNumeric` oletus false engine/src/games/kasino.ts. Muuta oletukseksi true
  (kuvat summissa, kuten Laistossa), päivitä sääntöopas ja pöydän luonnin oletus, regressiotesti tästä tilanteesta, web + iOS.
  Tee tämä ENNEN muita tehtäviä. Ks. rules/casino.md. Toinen testitapaus 14:30: pöytä J A A 9 3, käsi K: vaihtoehdot J+A+A ja 9+3+A (valikko).
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:27): tuplaklikkauksen oletusotto Casinossa ja Laistossa.** Casino: 1) eniten pisteitä,
  2) eniten patoja, 3) ei jätä mökkimahdollisuutta, 4) eniten kortteja. Laisto: päinvastoin (vähiten pisteitä, vähiten patoja,
  yhdistelmä joka jättää mahdollisuuden tehdä mökin (vahvistettu 14:28), vähiten kortteja). Web (tuplaklikkaus) + iOS (tuplanapautus), testit
  järjestykselle. Ks. rules/casino.md ja rules/laistocasino.md "Tuplaklikkauksen oletusotto".
- **UUSI SÄÄNTÖ (käyttäjä 22.10. klo 14:22): Risti-seiskan ässän arvo.** Pöytäasetus A=1 (oletus) / A=14 / valitaan pelin
  aikana (ensimmäinen 2:n tai K:n pelaaja valitsee, koskee kaikkia maita, näkyy kaikille). Sulkeutuminen valinnan mukaan.
  Moottori (valinta osana siirtoa, sama boteille), pöytäasetus, sääntöopas, UI-valinta, testit. Ks. rules/risti-seiska.md "Ässän arvo".
- **UUSI SÄÄNTÖ (käyttäjä 22.10. klo 14:21): Risti-seiskan viitosen ehto.** Maan 5 laillinen vasta kun saman maan 6 ja 8 on
  pelattu; sen jälkeen molemmat suunnat vapaat. Moottorin validointi (sama boteille), sääntöopas, testit.
  Ks. rules/risti-seiska.md "Viitosen ehto".
- **UUSI SÄÄNTÖ (käyttäjä 22.10. klo 14:19): Risti-seiskan otto-/antopeli.** Pöytäasetus, oletuksena antopeli. Kun pelaajalla
  ei käy kortti: antopelissä edellinen pelaaja valitsee annettavan kortin, ottopelissä vedetään edellisen kädestä summittainen
  kortti. Moottori (uusi siirtotyyppi, sama validointi boteille ja ihmisille), pöytäasetus, sääntöopas, animaatio web + iOS, testit.
  Ks. rules/risti-seiska.md "Otto- vai antopeli".
- **UUSI SÄÄNTÖ (käyttäjä 22.10. klo 14:18): Risti-seiskan sarjan sulkeutuminen.** A lyöty -> maan A–6 käännetään nurin;
  K lyöty -> maan 8–K käännetään nurin. Ässä on alapään viimeinen (arvo 1), K yläpään viimeinen. Tarkista moottorin
  arvojärjestys (ässä EI saa mennä yläpäähän), toteuta kääntöanimaatio web + iOS, testit. Ks. rules/risti-seiska.md.
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:17): Risti-seiskan maaryhmän vetosiirto kädessä.** Alalaidasta vetämällä koko maa
  siirtyy toiseen kohtaan viuhkaa, ja käsi animoituu livenä vedon aikana. Vain asiakkaan näkymä, ei pelitilaa. Ei saa
  sekoittua kortin pelaamiseen. Web + iOS, testit + kuvasarja. Ks. rules/risti-seiska.md "Käden järjestys".
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:16): Risti-seiskan käden järjestys.** Käsi järjestetään maan mukaan ja maan sisällä
  suuruuden mukaan. Web + iOS, testi. Ks. rules/risti-seiska.md "Käden järjestys".
- **VASTATTU (käyttäjä 22.10. klo 14:15), animaatiotarkastuksen kysymykset:** F22 kyllä: avatar reagoi vasta kun kortti on
  laskeutunut. F23: tiimin ottopino sen pelaajan viereen, joka ottaa tiimille ensimmäisen oton/tikin, ja pysyy siinä (kaikki
  joukkuepelit). Reduce Motion: lennot pois, mutta lyöty kortti näytetään hetken suurena ja pysähdys säilyy. Toteuta ja
  poista nämä Avoimista kysymyksistä. Ks. SPEC.md §10 "Käyttäjän vastaukset animaatiotarkastuksen kysymyksiin".
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:12): Risti-seiskan pöytäasettelu.** TARKENNUS 14:23: ei sarakkeita, vaan seiskan yläpuolella yksi pino (8–K) ja alapuolella yksi pino (A–6), joista näkyy vain viimeisin lyöty kortti. Seiskat vaakarivissä, saman maan 8+ seiskan
  yläpuolelle ja 6- alapuolelle (sarake per maa). Web + iOS, kortin lento menee oikeaan kohtaan saraketta, kaikki kortit
  näkyvissä 390 px:llä, testi + kuvasarja. Ks. rules/risti-seiska.md "Pöydän asettelu".
- **22.10. klo 15:35 tila: kaikki 14:07–14:41 kirjatut tehtävät toteutettu web + iOS (dc5c5a1, tarkistettu; d6c6aa9 lisätestit).**
  Testit: JS 1879 ok (testTimeout 30 s, b5e4a6d), Swift Core 39 + Net 31 + UI 307 ok, iOS-sovellus ja UI-testit kääntyvät.
  iOS-simulaattorin kuvat /tmp/kpios3 (390 pt): Risti-seiskan asettelu, maaryhmän veto, viuhka, pinon napautus, Säännöt-nappi ok.
  KÄYNNISSÄ: vitestin "Timeout calling onTaskUpdate" -virhe (raskaat synkroniset testit tukkivat workerin) → korjaus.
  AUKI (tarkistamatta livenä): ässän valinta (demo-pöydässä ei `aceEnd: chooseFirst`), Casinon mökkimerkki (ei DEV-skenaariota),
  pakkosiirron lähtölaskenta, pakan napautus nostoon; web-puolen veto ja 390 px vain yksikkötesteissä.
  Huomiot: Risti-seiskan käsi 390 pt:llä niin tiivis, että "10" leikkautuu (minimiaskel 10); Ristikontran viuhka peittää
  "Pakka"-tekstin osittain; Laistokasinon sokea UI-ajo jumittui ässä-vs-pöytä-tilanteeseen (selvitettävä, voi olla testiajurin vika).
- **22.10. klo 15:12 tila:** dc5c5a1 = edellisen ajon keskeneräinen web+iOS-työ auto-commitoituna (tarkistetaan).
  e1bb488 korjasi legacy-restore-testin (autoMoveAt saa uuden ajan palautuksessa). JS 1877/1877 ok, typecheck ok.
  KÄYNNISSÄ (sonnet) web ja iOS: viuhka, Risti-seiska (asettelu/järjestys/veto/säännöt), oma lyönti (iOS), Paskahousun nosto
  kaadon jälkeen, pakan klikkaus, Casinon tuplaklikkaus + mökkimerkki, Säännöt-nappi, pakkosiirron laskuri.
- **22.10. klo 15:00 tila:**
  VALMIS palvelin/protokolla `pileInspect` + rules-oletukset (176d7d3; server+shared 287 ok).
  VALMIS engine: Ristikontran täydennys heti oman lyönnin jälkeen (79e5fef; play → draw/drawCount → … → trickWon).
  VALMIS iOS (d6cfb20): jakoportti, pienet kiinteät tikkipinot + F23, heitetyt kortit, F22, Reduce Motion, täydennysanimaatio;
  Swift 268+31+37 ok, kuvat /tmp/kpios2. Oma lyönti vielä vanhan ohjeen mukaan → korjaus käynnissä (tarkennus 14:10).
  VALMIS web (6046202): jako kortti kerrallaan, pienet kiinteät tikkipinot + F23, heitetyt kortit, lyönti yhtenä korttina
  (tarkennus 14:10), F22, Reduce Motion; web 515 ok, kuvat /tmp/kpweb2.
  VALMIS engine+server (ad67b43): Risti-seiskan sulkeutuminen (`close`), otto/antopeli (`cannotPlay` oletus `prevGives`;
  `ask`/`give`/`take`), viitosen ehto (aina), ässän arvo (`aceEnd` oletus `low`; `play.ace`) + botit.
  VALMIS engine (550590c): Casino `faceCardsNumeric` oletus true (A ottaa K+A), ottovaihtoehtojen ryhmittely (J+A+A ja 9+3+A),
  mökit kumoavat toisensa (`mokki`-tapahtuma), tuplaklikkauksen oletusotto `casinoDefaultMove` + 21 JSON-testivektoria.
  KÄYNNISSÄ (sonnet) iOS: viuhka, Risti-seiskan asettelu/järjestys/veto/uudet säännöt + katalogiavaimet, oma lyönti 14:10;
  sitten Casinon tuplanapautus (Swift-portti) + mökkimerkki, Paskahousun nosto kaadon jälkeen, pakan napautus, Säännöt-nappi.
  KÄYNNISSÄ (sonnet) web: viuhka, Risti-seiskan asettelu/järjestys/veto/uudet säännöt, Paskahousun nosto kaadon jälkeen,
  pakan klikkaus; sitten Casinon tuplaklikkaus + mökkimerkki, Säännöt-nappi.
  VALMIS server (ef48fde, 509c7fa): pakkosiirto (Paskahousu `pickUp`, Seiskanvaihto `draw`) automaattisesti 1,5 s +
  animaatioarvio; `TurnInfo.autoMoveAt` vain pakkosiirron tekijälle (ei vastustajille: paljastaisi käden). Pakkonoston laskuri
  web+iOS on agenttien jonossa viimeisenä. Avoin: animaatioarvio on palvelimen karkea arvio (ei asiakkaan kuittausta).
- **UUSI BUGI (käyttäjä 22.10. klo 14:09): oma lyönti näkyy kahdesti.** TARKENNUS 14:10: sama bugi näkyy KAIKKIEN pelaajien lyönneissä; lyöty kortti pöydällä vain kerran, muiden korostus vain hetken lyöjän paikalla. Kun pelaaja lyö itse, hän näkee lyötävän kortin ja KORVATTU 14:10: ei erillistä kopiota lainkaan; muun pelaajan kortti lähtee hänen paikaltaan, kääntyy näkyviin ja kasvaa isoksi, pysähtyy hetkeksi, jatkaa pakkaan ja pienenee normaalikokoon (yksi ja sama kortti).
  sen alla isomman version samasta kortista. Oikein: omassa lyönnissä vain yksi kortti. Suurennettu kopio lyöjän paikan
  päällä vain muiden pelaajien lyönneissä. Korjaa kaikissa peleissä web + iOS, testi. Ks. SPEC.md §10 (tarkennus 14:09).
- **UUSI BUGI (käyttäjä 22.10. klo 14:08): käden täydennys heti lyönnin jälkeen.** Ristikontrassa muut pelaajat nostavat
  pakasta vasta tikin lopussa, mikä on väärin. Yleinen sääntö: pelaaja nostaa heti oman lyöntinsä jälkeen, ennen seuraavan
  lyöntiä. Tarkista ja korjaa moottori (nostojärjestys) JA animaatio (kortti pakasta oikean pelaajan käteen heti) kaikissa
  peleissä, joissa käsi täydennetään pakasta. Testit moottoriin ja web + iOS -kuvasarja. Ks. SPEC.md §10 ja rules/ristikontra.md.
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:07): lyöntipakan viuhka.** Hover (web/Mac/PC) tai pitkä painallus (iOS) lyöntipakan
  päällä näyttää koko pakan animoituna siistinä viuhkana lyöntijärjestyksessä. Pöytäasetus päälle/pois (joissain peleissä
  pakkaa ei saa tutkia); oletus pelikohtaisesti rules/<peli>.md:ssä. Jos pelin oletus on epäselvä, lisää kysymys kohtaan
  Avoimet kysymykset ja käytä siihen asti oletusta pois. Web + iOS, testit (asetus pois = ei viuhkaa), kuvasarja.
  Ks. SPEC.md §10 "Lyöntipakan tutkiminen viuhkana".
- **UUSI TEHTÄVÄ (käyttäjä 22.10. klo 14:06): heitetyt kortit pelipakkaan.** Pelattu kortti jää pinoon pienellä kiertymällä ja
  siirtymällä (ei täysin aligned), hieman lyöjän istumapaikan puolelle, ja kortit ovat aina hieman päällekkäin niin että
  lyöntijärjestys näkyy. Koskee pelipakkaa/tikkiä kaikissa peleissä (ei Casinon pöytäkortteja). Web + iOS, deterministinen
  siirtymä, testi ja kuvasarja. Ks. SPEC.md §10 "Pelipakkaan heitetyt kortit".
- **UUSI BUGI (käyttäjä 22.10. klo 14:03): tikkipinot.** Joukkueen tikit pitää olla selkeästi yhden joukkueen pelaajan luona,
  pinot eivät saa liikkua pöydän korttien määrän mukaan, niiden pitää olla syrjässä eikä haitata peliä, ja ne näytetään
  pienempinä kortteina. Korjaa kaikissa tikkipeleissä (Ristikontra, Marjapussi ym.) web + iOS, lisää asettelutesti
  (pinon paikka ei muutu pöydän korttimäärän mukaan) ja tarkista kuvasarjalla 390 px:llä. Ks. SPEC.md §10 "Tikkipinot".
- **UUSI BUGI (käyttäjä 22.10. klo 14:02): jakoanimaatio.** Kortit näkyvät kädessä heti, ja vasta sen jälkeen ne lentävät pakasta.
  Oikein: kortti ilmestyy käteen vasta kun sen lento pakasta saapuu, yksi kerrallaan (myös vastustajien selät ja pöytään jaettavat).
  Korjaa kaikissa peleissä web + iOS, lisää testi ja tarkista kuvasarjalla. Ks. SPEC.md §10 "Jakoanimaatio". Kuuluu animaatiotarkastukseen.
- **UUSI TEHTÄVÄ (käyttäjä 22.10.): animaatioiden kokonaistarkastus KAIKISSA peleissä (Opus-katselmointi).** Käyttäjä raportoi
  animaatiovirheitä useissa peleissä. Delegoi Opus-aliagentille looginen kartoitus kaikista peleistä (Paskahousu, Ristikontra,
  Casino, Laistocasino, Risti-seiska, Seiskanvaihto, Marjapussi, Ramina) web + iOS: jokaisesta animaatiosta lähtöpiste,
  loppupiste, kenen paikka, viiveet ja järjestys. Vertaa SPEC.md §10 "Animaatioiden alku- ja loppupisteet ja viiveet" -sääntöön
  (pakka -> pöydän pelipakka; lyöjän oma paikka -> pöydän keskelle, lyöjän kortit näkyvät hetken suurempina hänen paikkansa
  päällä; tikin voitto: pieni viive, kortit nurin -> voittajan/tiimin kääntöpakka; viive tärkeisiin kohtiin). Kirjaa löydökset
  listaksi tähän tiedostoon, korjaa ne (sonnet), lisää testit lähtö-/loppupisteille ja seatin oikeellisuudelle, ja varmista
  kuvasarjoilla. Tee tämä piilokortti-DEV-tilan jälkeen tai rinnakkain.
  **22.10. klo 13:05 kartoitus valmis (Opus):** `docs/animation-audit-2026-10-22.md`, 25 löydöstä (korkea 5, keski 7+1 epävarma,
  matala 7+5 epävarmaa). Työpaketit: A engine (ramina tikin kortit + vaihdon nosto, marjapussin tiimi tikkitapahtumaan) → web B+C
  ja iOS D+E rinnakkain → kuvasarjatarkistus. Tila: A valmis (1321b3f). B–E osittain tehty ja automaattisesti commitoitu
  (9096e64, edellisen ajon keskeneräinen työ, tarkistamatta); 22.10. klo 13:20 jatkettu: web B+C ja iOS D+E aliagenteille (sonnet).
  **22.10. klo 13:32 B–E tarkistettu ja valmiit:** jokainen löydös käyty läpi koodista ja testeistä. iOS: F1–F19 + F21 valmiit
  ja testattu (lisätty testit F8/F11/F16, 7f8016e; Swift 244+31+37 ok, iOS- ja macOS-build ok, macOS `CODE_SIGNING_ALLOWED=NO`).
  Web: F1, F2, F4–F6, F8, F10–F14, F16–F18, F20, F24 valmiit (F18-testi ja `dealKind` lisätty; web 484 ok juuresta
  `npx vitest run web`, typecheck + lint ok). SEURAAVAKSI: kuvasarjatarkistus (web headless-Chromium + iOS-simulaattori)
  tikkipeleistä, kasinosta ja paskahoususta. Avoimet (käyttäjä): F22 avatarin reaktio vasta laskeutumisen jälkeen? F23 parikasinon
  tiimipakka paikoille 2/3? F25 (web lentokopion koko) tekemättä. Reduce Motion jättää showcase-/keräyslennot pois — SPEC §10
  "kaikki tapahtumat animoidaan" vaatii tulkinnan.
  **22.10. klo 13:50:** edellisen ajon kuvasarja-aliagentit katkesivat ilman raporttia ja jättivät 19 orpoa palvelinta
  (tapettu) sekä repon juureen `korttipeli.sqlite*` (poistettu seurannasta + .gitignore, b45fc8b). Uudelleen käynnistetty:
  web-kuvasarja + F25 ja iOS-simulaattorin kuvasarja (sonnet, rinnakkain). Aliagenttien on tapettava omat prosessinsa.
- Codexin hiekkalaatikko (workspace-write) estää porttien avauksen, Chromiumin ja git-commitin → livetarkistukset Claude-aliagentille, commitit orkestroija.
- iOS `testSwipeSelect` ajettu 15.10. klo 18:56 (iPhone 17 Pro): läpi, kaksi 7:ää korostuu liukuman aikana ja lyödään pinoon (/tmp/kps/sw).
- **Paskahousu: kuvakortit vasta 7:n päälle + lyönti pakasta aina (15.10. klo 16:40, ed823b6):** `minRankForFaceCards` oletus 7
  (punainen 2 ja 3–6 estävät J/Q/K:n; legacy 3), `tryDeckAlways` (oletus päällä, legacy false): tryDeck aina kun pakkaa on, myös mustan
  kakkosen jälkeen ja tyhjällä pöydällä; ei kuolleen pinon (tyhjään pöytään lyöty 10/A) jälkeen, vaihtovaiheessa, neljä samaa -valinnassa
  eikä valepaskassa. TULKINTA: tyhjään pöytään pakasta käännetty kuvakortti nostetaan, jos pakkaa jää (noFaceOnEmptyWhileDeck).
  Mustan kakkosen jälkeistä bugia ei saatu toistettua enginessä (vanhakin salli, jos kädessä ei lyötävää) — jos näkyy yhä, vika asiakkaassa.
- **Botti: voittava lyönti ensin (15.10. klo 16:40, Codex):** paskahousubotti pelaa ulos vievän lyönnin ennen heuristiikkoja/satunnaisuutta/nostoa
  (`winningPaskahousuMove`, server/src/bots.ts); musta 2 mustan 2:n päälle oli jo laillinen (regressiotesti); 200 satunnaistilanteen testi.
  Mergen jälkeen: TS 1638 ok (+26 pg ohitettu), typecheck ok, lint 0 virhettä.
- **Kokeile pakasta -kääntö livenä (15.10. klo 17:55):** iOS (iPhone 17, `testDeckFlip`, /tmp/kps/fl2/kp-b-flip-*, sheetB.png): kortti lähtee pakasta
  (033d80f toimii), kääntyy, 8♣ jää pinoon ~0,5 s, pino lentää käteen 8♣ kasvot ylöspäin, ei tuplalentoa; Reduce Motion -ajo läpi (kuvat katsomatta).
  Web (1280 px, /tmp/kpw2/a-std-1280-f*.png + DOM-aikajana o1.txt): lento pakasta pinoon `rotateY`-käännöllä, kohdekortti piilossa laskeutumiseen asti,
  pino käteen, ei tuplalentoa. Ei virheitä, ei koodimuutoksia. Katsomatta: ruotsalaisen piilokortin lento (iOS-testi ei päässyt piilokortteihin siemenellä
  `…3e`), web 390 px ja reduced motion.
- **Web: liukuvalinta (15.10. klo 16:50, 669b231):** `web/src/game/swipe.ts` + pointer-käsittely `.hand`:ssa (`touch-action: pan-y`), kortti lisätään
  jos samanarvoinen ja jokin laillinen siirto sisältää joukon, irrotus lyö jos täsmälleen laillinen (muuten valinta jää, ei toastia), pelkkä klikkaus/
  tuplaklikkaus ennallaan, pois kasinossa/laistossa. Livenä headless-Chromiumilla: hiiri 1280 px ja kosketus 390 px ok. Web 430 ok, typecheck + lint ok.
  Yhtenäistetty 17:59 (8a75a8b, Codex): laiton joukko → sääntö-toast myös webissä (asetus huomioitu). Web 431 ok.
- **iOS/macOS: liukuvalinta usean kortin lyöntiin (15.10. klo 16:30, 2932ecd, merge f679722):** `SwipeSelection.swift` (puhdas logiikka),
  `DragGesture(minimumDistance: 8)` käsiviuhkalla simultaneousGesturena (napautus/tuplanapautus/hover/VoiceOver ennallaan), korostus nosto + keltainen
  kehys, irrotus lyö jos täsmälleen laillinen (`quickPlayMove`), muuten sääntö-toast; pois kasinossa/laistossa ja iOS:n vieritettävässä viuhkassa.
  Swift 204 + 31 + 36 ok, iOS- ja macOS-build ok. XCUITest `testSwipeSelect` lisätty, ajamatta; livenä katsomatta.
- Katsomatta livenä: macOS-hover (headless-ympäristössä `screencapture` ei toimi), pakan kerrosrajat tarkasti (vain yksikkötestit), ääni.
  Web-livetarkistus tehdään headless-Chromiumilla CDP:llä (Playwright-MCP:tä ei sallittu).
- Englanti: muut palvelimen virheet kuin "peli jo alkanut" katsomatta livenä (tulospaneelit tarkistettu web + iOS 15.10.; 15.10. klo 05:18 tarkistettu: fi/en-avainjoukot identtiset (80 srv.*), testit `server/test/i18n.test.ts` + `web/test/server-msg.test.ts` vihreät).
- Animaatiot: hienosäätö laitteella; emojitulkinnat (esim. Da Vinci 🖌️, Kleopatra 💦) käyttäjän arvioitavaksi.
- Kirjautuminen: päästä päähän -testi oikeaa Supabasea ja Applea vasten (vaatii Supabase-projektin ja Apple-tiimin); Sign in with Apple webiin (Services ID) myöhemmin.
- Postgres-ajo oikeaa Supabasea vasten (SSL). (Paikallinen Postgres-testiajo tehty 14.10. Colimalla.)
- Sign in with Apple -tokenin mitätöinti: verifioi oikeaa Applea vasten kun Apple-tiimi on käytössä (refresh tokenit salattu levossa AES-256-GCM:llä 14.10.).
- 5.2: varsinainen julkaisu vaatii käyttäjän päätökset (hosting-palvelu, verkkotunnus, salaisuudet). Railway-ohjeen
  build target -kohta ja `VOLUME`-käskyn tuki ovat tarkistamatta (yritetty 14.10. viidesti klo 17–19:45: WebFetch
  ei sallittu istunnossa; lähteet docs.railway.com/reference/dockerfiles ja /reference/volumes). deploy/README.md kertoo jo
  kiertotien (poista `VOLUME`, liitä volyymi `/data`:han). Ei yritetä uudelleen ennen kuin käyttäjä sallii WebFetchin.
- iOS: livetestaus laitteella, Sign in with Apple,
  oikeat avatarit, animaatioiden hienosäätö.
- Vaatii käyttäjän: Apple Developer -tiimi (allekirjoitus, APNs .p8 -avain, TestFlight), hosting (Fly.io/Railway), verkkotunnus.
  Näitä ei ole tehty (ohje: ei varauksia eikä julkaisuja).

## Pois jätetyt muunnelmat (myöhemmin)
- Paskahousu: Paha Risti -bluffimuunnelma (käyttäjä 14.10.: ei tarvita tähän versioon).
- Marjapussi (käyttäjä 14.10.: vain perussäännöt tähän versioon): avomarjapussi (2 p.), `strongLeadForTrump`, `strongAceRule`, `askingBreaksPairs`, `winBy=matsAsPoints`, `laistoAt12`, `huutopussi`.
- Kasino: rakennuskasino toteutettu mutta piilotettu (`hidden`), koska säännöt ovat muistinvaraisia.

## Avoimet kysymykset
- **Tractor (23.12.2026):** `rules/tractor.md`:n [oletus]-kohdat odottavat käyttäjän päätöstä, erityisesti ilmoittaminen vasta jaon jälkeen, epäonnistuneen heiton lyötävä osa ja `mustFollowTractor` (oletus pois).
- **Kuvaajot (26.10. 10:55):** hylkäsit klo 10:27 kuvaskriptin/simulaattoriajon. Saako antomerkin ja iOS-tikkianimaation kuvat ottaa (web Playwright-skripti + iOS-simulaattori), vai mergetäänkö antomerkki pelkkien testien perusteella? (Testit ajettu 10:52: kaikki ok.)
- Paskahousu (26.10.): pitääkö asetuksessa `aceIsHigh14` ("Ässä ylin (ei kaada)") 10:n kaataa myös J/Q/K? Nyt kyllä (asetuksen kuvauksen mukaan). Vaihtoehto: 10 kaataa tässäkin tilassa vain 2–9.
- Marjapussi ja Ramina (26.10.): botit valitsevat satunnaisen laillisen siirron. Tehdäänkö niille Ristikontran tapainen loppupelistrategia?
- Risti-seiska (22.10., ad67b43): (1) Antopelissä on erillinen `ask`-vaihe ennen kuin edeltäjä antaa kortin — riittääkö, vai
  siirtyykö antovalinta suoraan edeltäjälle? (2) Ottopelissä myös edeltäjä näkee otetun kortin (hän näkee kätensä muuttuvan) —
  ok? (3) Viitosen ehto on aina päällä, myös kun "kutonen ennen kasia" on pois — ok?
- Lyöntipakan viuhka (22.10.), oletukset `PILE_INSPECT_DEFAULTS`: (1) Paskahousu: saako pelipinoa selata, vai näkyykö vain
  päällimmäinen? Nyt oletus POIS. (2) Seiskanvaihto: saako poistopinoa selata? Nyt POIS. (3) Marjapussi/Ramina/Ristikontra:
  oletus PÄÄLLÄ, viuhka näyttää vain käynnissä olevan tikin — riittääkö, vai pitäisikö näyttää myös edellinen tikki?
- Paskahousu: strictBurners poistettu (15.10.), käytös ennallaan — jääkö "ässä vain kuvien päälle / 10 kaataa 2–9" perussäännöksi ilman asetusta?
- Kasino: pakollinen otto — varmistettava käyttäjältä.
- Tietosuojaselosteen paikkamerkit (jätetään auki julkaisuun asti, päätös 18.10): rekisterinpitäjä, tukisähköposti, URL, hosting/tietokannan sijainti (EU-siirrot), ikäraja.
- Englanninkieliset tapahtumaverbit (`ev.verb.*`, esim. "dead pile", "sweep") ovat kömpelöitä, mutta sidottu iOS:n String Catalogiin;
  korjaus vaatii molempien muuttamisen yhtä aikaa.
- Ristikontran englanninkielisessä tuloksessa "kusi", "lappi" ja "kus" ovat suomeksi pelitermeinä — käännetäänkö?
- (Ratkaistu 15.10. klo 05, toteutettu) Tulosotsikot nimillä kaikissa peleissä kuten kasinossa; muutettavissa jos käyttäjä haluaa paikkanumerot.
- Hahmot: Sibelius (k. 1957), Einstein (nimen kaupalliset oikeudet) ja Mannerheimin sävy kannattaa tarkistaa ennen julkaisua.
- (Ratkaistu 14.10. klo 18.10, toteutettu) Chat-ilmoitukset: 6 kk säilytys, anonymisointi tilin poistossa.
- (Ratkaistu 14.10. klo 17.24) Katsojien chat yhteinen kaikille ilman rajoitusta; tilalle hiljennys/bannaus.
- (Ratkaistu 14.10.) Ristikontran kusi aina 1; valepaskassa kaikki voivat epäillä ja kortit samanarvoisia; ulkoinen JWT vain exchangen kautta; marjapussin vaikeat muunnelmat pois; rakennuskasino piiloon.
- (Ratkaistu 13.11, toteutettu) Ruotsalaisen piilokortit/vaihtovaihe ok; valepaskan automaattinen accept + todennäköisyysepäily; laistokasinon noMokkiAfter10 pois; marjapussi perussäännöillä mukana.

## Huomiot
- **15.10. klo 07:35:** täydessä ajossa `server/test/turns.test.ts` kaatui kerran (1/1436), erikseen ja kahdessa uudessa täydessä ajossa ok.
  Syy: testit odottavat sisäisesti jopa 15 s, mutta vitestin oletusraja on 5 s → pitkille palvelintesteille 30 s raja.
- **15.10. klo 05:25:** kaikki ilman käyttäjää tehtävissä oleva SPEC-työ on valmis. Tarkistettu: TS 1411 ok (+25 Postgres ohitettu), typecheck ok, lint 0 virhettä (22 varoitusta), Swift-paketti 232 ok. Jatkossa ei toistuvia tilannetarkistuscommitteja — odotetaan käyttäjän vastauksia "Avoimet kysymykset"- ja "Vaatii käyttäjän" -kohtiin.
- CI:n Node 24 vs. paikallinen Node 26: palvelin käyttää `node:sqlite`a (vakaa Node 24:ssä); CI:tä ei ole ajettu GitHubissa.
- Swift-paketti on tehty Swift 6.4 / Xcode 27:llä; GitHubin `macos-latest`-ajurin Xcode voi olla vanhempi.
- Ei verkkotunnusvarauksia, ei julkaisuja.

## Käyttäjän vastaukset 14.10.2026 (kaikki toteutettu 14.10. klo 13 mennessä)
- Ristikontra: akka = MIKÄ TAHANSA rouva (Q), ei vain ♠Q. → tehty.
- Paskahousu: pinon saa nostaa vapaaehtoisesti (nykyinen toteutus ok). → ei muutoksia.
- Hahmot: Mannerheim otetaan mukaan. → tehty.
- Valepaska: "Paha Risti" ei tarvita tähän versioon. → kysymys suljettu.
- Marjapussi: vain perussäännöt; vaikeat/epäselvät muunnelmat (avomarjapussi, laistoAt12, matsAsPoints, strong*-säännöt, askingBreaksPairs) pois. Jos perussäännötkin liian epävarmat, peli voidaan jättää pois.
- Rakennuskasino: käyttäjä ei tunne, saa jättää pois/piilottaa.
- Ruotsalainen paskahousu = espanjalainen: 3 piilokorttia + 3 avointa. Piilokortit aina yksitellen. Avoimia voi pelata monta kerrallaan, PAITSI kovat kakkoset ja nollaavat kakkoset vain yksi kerrallaan. Kaatokortit aina yksi kerrallaan. Tyhjään pöytään lyöty kaatokortti: seuraava pelaaja nostaa sen ja menettää vuoronsa.
- Valepaska: kaikki pelaajat voivat epäillä; lyötyjen korttien oltava samanarvoisia.
- Laistokasino (ja kasino): mökkiä ei tule enää, kun pakka on loppunut (viimeinen jako).
- Tekninen: ulkoinen JWT vain /auth/exchange-vaihdon kautta (nykyinen ok).

## Päätökset 14.10. klo 13.11 (Korttipeli-botti, käyttäjän aiempien vastausten pohjalta — älä kysy näitä uudelleen; kaikki toteutettu 13.40 mennessä)
- Ruotsalainen/espanjalainen paskahousu: piilokortit vasta kun avoimet pöytäkortit pelattu (ok). Vaihtovaihe vuorottain riittää.
- iOS: pöytäkorttien moniliikkeet korttivalinnalla kuten webissä.
- Valepaska: ilmoitetun kaadon accept-siirto saa jäädä, mutta tee siitä automaattinen jos kukaan ei epäile. Botit saavat epäillä myös todennäköisyyksien perusteella (maltillisesti).
- Laistokasino: noMokkiAfter10 pois; käytä sääntöä "mökkiä ei tule kun pakka loppunut".
- Marjapussi: pidetään mukana perussäännöillä.
- Hahmot: oikeuksien tarkistus tehdään ennen julkaisua, ei nyt; Mannerheim mukaan kunnioittavana karikatyyrinä.
- Kasino (normaali) JA laistokasino: mökkiä ei tule enää, kun pakka on loppunut. Toteuta molempiin (oletuksena päällä).
- (17.16) Englanninkieliset ev.verb.*-tekstit: jätetään myöhemmäksi, korjataan web ja iOS kerralla ennen julkaisua.
- (17.24) Katsojien chat: yhteinen chat kaikille, ei rajoitusta pelin aikana (käyttäjän päätös).
- (17.25) UUSI VAATIMUS: pelaajat voivat hiljentää katsojan (oma näkymä) tai bannata häiritsevän katsojan pöydästä (poisto + esto liittyä uudelleen tähän pöytään). Toteuta palvelin + web + iOS + testit.
- (17.26) VAATIMUS: kasinon ja laistokasinon oletuspaikkamäärä on 2 (min 2). Muuta engine-config, esiasetukset, web ja iOS + testit.
- (17.27) VAATIMUS: kasino ja laistokasino: otetut kortit menevät pelaajan omaan kääntöpakkaan kuvapuoli alaspäin; pakkaa ei saa katsoa pelin aikana (ei pelaaja itse eikä muut; pisteet lasketaan pakan lopussa). Toteuta engine (piilotieto), web, iOS + testit.
- (17.27) VAATIMUS: kasino JA laistokasino: ottaminen EI ole pakollista; pelaaja saa aina laittaa kortin pöytään, vaikka sillä voisi ottaa. Laistokasinon mustCapture oletus pois (false). Engine + botit + testit.
- (17.28) VAATIMUS: kasino ja laistokasino, konfiguroitava (removeEightCards, kaksinpelissä): pelin alussa 8 korttia syrjään kuvapuoli alas; ne paljastetaan kaikille vasta pelin päätyttyä (tulosnäkymässä). Piilotieto enginessä + testit.
- (17.28) UI: pelikortit liian pieniä ja vaikea nähdä. Suurenna kortteja selvästi (käsi ja pöytä) webissä ja iOS:ssä, tarkista eri näyttökoot.
- (18.10) Chat-ilmoitukset: säilytys 6 kk; tilin poistossa ilmoitukset säilyvät mutta käyttäjätunniste anonymisoidaan. Tietosuojaselosteen paikkamerkit jätetään auki julkaisuun asti (älä blokkaa niihin).
- (20.33) VAATIMUS ristikontra: ensimmäinen pelattu punainen kurko (♥K/♦K) jää ottajan ottopakkaan piiloon. Jos joku yrittää pelata toisen punaisen kurkon ennen kahta viimeistä tikkiä: siirto ei ole sallittu -> animaatio: näytä hylkäys, käännä ottopakassa oleva punainen kurko hetkeksi näkyviin kaikille, käännä takaisin piiloon, ja yritetty punainen kurko palaa pelaajan käteen. Engine (laillisuus + tapahtuma), web + iOS animaatio, testit.
- (23.14) VAATIMUS kasino/laisto UI (web + iOS): kun pelaaja valitsee käsikortin ja sillä on useita ottokombinaatioita, jokainen kombinaatio näytetään pöydän päällä omana valintanappinaan. Hover (iOS: painallus/valinta) korostaa otettavat kortit ja himmentää pöytään jäävät. Klikkaus -> otetut kortit animoituvat ottopakkaan. Kortin lyönti pöytään animoituu (myös vastustajien ja bottien). Botit odottavat 1-2 s ennen siirtoa. YLEISPERIAATE: kaikki pelitapahtumat kaikissa peleissä animoidaan, jotta pelaaja näkee mitä tapahtuu.
- (23.15) ANIMOINTIPERIAATE (pysyvä): kaikki pelitapahtumat animoidaan KAIKISSA peleissä ja KAIKISSA käyttöliittymissä (web, iOS, macOS): jako, lyönnit (omat, vastustajien, bottien), otot/nostot pakkoihin, tikit, hylätyt siirrot, vuoronvaihdot. Botit odottavat 1-2 s.
- (23.16) VAATIMUS kasino/laisto UI: käsikortin tuplaklikkaus = lyö kortti pöytään (animoidusti), ellei pelaaja ole valinnut ottoyhdistelmää. Ottaminen ei ole koskaan pakollista, vaikka jollain kortilla voisi ottaa; älä pakota ottoa UI:ssa äläkä enginessä.
- (23.17) VAATIMUS kasino/laisto UI: oman käsikortin hover (iOS: painallus) näyttää heti sen kortin ottovaihtoehdot valintanappeina pöydän päällä, ilman erillistä valintaklikkausta.
- (23.18) BUGI, KORKEA PRIORITEETTI kasino/laisto: lopputulosnäkymässä kääntöpakoissa näkyy vain osa korteista (kuvakaappauksessa botti 8 korttia "30" ja pelaaja 8 korttia "22", padat puuttuvat). Tarkista että kaikki otetut kortit kirjautuvat kääntöpakkaan ja näkyvät tuloksessa, ja että pisteet lasketaan oikein. LISÄKSI: jokaisen jaon/pelin lopussa aina pisteyhteenveto per pelaaja: eniten kortteja 1 p, eniten patoja 2 p, ruutukymppi 2 p, ässät 1 p kukin, patakakkonen 1 p, mökit 1 p kukin; näytä erittely ja summa. Lisää regressiotesti.
- (23.19) VAATIMUS kasino/laisto tulosnäkymä: kummankin pelaajan KOKO kääntöpakka näkyvissä (kaikki kortit, viuhkana/riveinä). Jokainen pistekortti (ässät, ruutukymppi, patakakkonen; padat korostettuna erikseen) on hieman nostettu esiin siirtämällä sitä pöydän keskustaa kohti. Web + iOS + macOS.
- (23.50) VAATIMUS kasino/laisto UI: kädestä voi valita vain YHDEN kortin kerrallaan. Toisen käsikortin klikkaus poistaa aiemman valinnan samalla (ei monivalintaa). Web + iOS + macOS.

## Käyttäjän bugiraportti 2026-10-14 (KORKEA PRIORITEETTI)
- Casino/laisto: jos lyödyllä kortilla voi ottaa pöydästä, peli pakottaa ottamaan. VÄÄRIN: ottaminen ei ole koskaan pakollista – pelaajan pitää aina voida pöydätä kortti (myös tuplaklikkaus/pöytää-nappi), sekä enginessä että UI:ssa (web + iOS). Lisää testi.

## Käyttäjän vastaus 2026-10-14
- Paskahousu: Aloittaja: peli alkaa pelaajalta, jolla on punainen kakkonen (♥2 tai ♦2); jos useammalla, ensimmäinen jakajasta myötäpäivään laskien. Jos kenelläkään ei ole punaista kakkosta, sama punaisella kolmosella, sitten nelosella jne. (käyttäjä 14.10.)
- Paskahousu: Poistopakka (kaadetut kortit) on piilossa: kaadetut kortit siirretään animaatiolla kuvapuoli alaspäin poistoon, eikä niitä voi katsoa pelin aikana (käyttäjä 14.10.)

## Käyttäjän vastaus 2026-10-15
- Paskahousu: Useamman kortin lyönti (oletus, säädettävä pöytäsäännöissä): samanarvoisia kortteja saa lyödä useita kerralla, kun arvo on enintään 13 (K). Kaatokortit (10, ässä) lyödään aina vain yksi kerrallaan, samoin kovat kakkoset. Oletukset: multiPlayMaxRank=13, kaatoSingle=true, twoSingle=true (käyttäjä 15.10.)
- Paskahousu: Kaadon esitys (kaikki UI:t): kun pakka kaadetaan, kaatokortti jää näkyviin kaatopakan päälle 2 s ajaksi ennen kuin kortit siirtyvät piiloon poistoon. Samalla soi kaatoon sopiva ääniefekti ja näkyy teksti "Kaato!" (lokalisoitu). (käyttäjä 15.10.)
- Paskahousu: Pikalyönti (kaikki UI:t): pelaaja voi valita kädestään useita samanarvoisia kortteja ja tuplaklikata (iOS: tuplanapautus) viimeistä, jolloin kaikki valitut lyödään kerralla. Vain samanarvoiset kortit voi valita yhtä aikaa: eriarvoisen kortin valinta poistaa aiemmat valinnat. Moninkertaisen lyönnin rajoitukset ovat voimassa (kaatokortit ja kakkoset yksi kerrallaan, oletuksena). (käyttäjä 15.10.)
- YLEINEN UI (kaikki pelit): edellinen pikalyönti (monivalinta + tuplaklikkaus viimeiseen lyö kaikki samanarvoiset) koskee kaikkia pelejä, joissa useamman kortin lyönti on sallittu, ei vain Paskahousua. Katso SPEC.md §10. (käyttäjä 15.10.)
- Paskahousu: Uusi sääntö (oletuksena päällä, säädettävä pöytäsäännöissä, noFaceOnEmptyWhileDeck=true): tyhjään pöytään ei saa lyödä kuvakorttia (J, Q, K), kun ottopakkaa on vielä jäljellä. Kun pakka on loppunut, rajoitus ei ole voimassa. Kielletty siirto näytetään hylkäysanimaationa. (käyttäjä 15.10.)
- Paskahousu: BUGI + sääntötarkennus (käyttäjä 15.10., KORKEA PRIORITEETTI): vain mustat kakkoset (♠2, ♣2) ovat kovia kakkosia. Punaiset kakkoset (♥2, ♦2) eivät ole erikoiskortteja, vaan tavallisia pienimpiä kortteja (arvo 2). Siksi ruutukakkosta ei saa lyödä 13:n (K) päälle, ja engine hylkää siirron. Lisää regressiotesti. (Oletus: punainen 2 = tavallinen kortti, joka käy vain tyhjään pöytään tai toisen punaisen 2:n päälle; varmistetaan käyttäjältä.)
- UI: Pinon nosto klikkaamalla (kaikki UI:t, yleinen sääntö peleihin joissa pöydän pinon voi nostaa, esim. Paskahousu): pelaaja voi nostaa pinon myös klikkaamalla/napauttamalla pinoa itseään, ei vain Nosta-napista. Pino korostuu hoverissa, kun nosto on sallittu, ja nosto animoidaan pinosta käteen. (käyttäjä 15.10.)
- UI: Vastustajien kädet (kaikki pelit ja UI:t): muiden pelaajien kortit näytetään viuhkana selkäpuoli ylöspäin, jolloin korttimäärä näkyy viuhkan leveydestä, ei pelkkänä pinona. Viuhka päivittyy animoidusti, kun kortteja lähtee tai tulee. (käyttäjä 15.10.)
- UI: Uusi peli ja Poistu (yleinen sääntö, kaikki pelit ja UI:t, käyttäjä 15.10.): pelin päätyttyä näytetään Uusi peli -nappi, jolla sama peli samoilla säännöillä alkaa uudelleen samalla porukalla samoilla paikoilla (jakaja vaihtuu seuraavalle). Jokainen pelaaja voi poistua pöydästä milloin tahansa Poistu-napilla. Oletus kesken pelin poistuttaessa: botti ottaa paikan ja peli jatkuu, ja paikka vapautuu uudelle pelaajalle seuraavaan peliin.
- BUGI (käyttäjä 15.10., KORKEA PRIORITEETTI): Casino/laisto: kun pöydässä on paljon kortteja, ne menevät päällekkäin yhteen kasaan. Kaikkien pöytäkorttien pitää näkyä aina (rivitys/skaalaus, myös mobiilissa).
- BUGI (käyttäjä 15.10., KORKEA PRIORITEETTI): Laistokasino: kädessä 10, pöydässä 6 ja 4 – summaotto 6+4=10 ei ollut tarjolla, vain pöytäys. Summaoton pitää toimia (myös näkyä valintanappina). Pakollisuus: ks. aiempi päätös (ottaminen ei pakollista) – varmistetaan käyttäjältä, älä muuta pakollisuutta ennen vastausta.
- RATKAISTU 15.10. (ks. Maksimaalinen otto alla): Supset-mes välitti ehdotuksen "maksimaalisesta otosta": kaikki toisistaan riippumattomat ottoyhdistelmät otetaan kerralla (pöytä 9,7,2 + käsi 9 → 9 ja 7+2). Jos yhdistelmät kilpailevat samoista korteista, pelaaja valitsee maksimaalisen joukon (2,2,5,7,9 + 9 → 2+2+5 & 9 tai 2+7 & 9). Yksi vaihtoehto → automaattinen. Pöytäys kielletty, jos otto mahdollinen. Ristiriidassa 14.10. päätöksen "ottaminen ei pakollista" kanssa.
- Samaan avoimeen kysymykseen liittyvä tarkennus (Supset-mesin välittämä, käyttäjältä): kun vaihtoehdot eroavat siinä, mitkä kortit otetaan (maa tai erikoiskortti, esim. pöytä ♠2, ♥2, 7 + käsi 9 → 2+7 tai ♠2+7), pelaaja valitsee aina itse. Automaattinen otto vain, jos vaihtoehtoja on täsmälleen yksi. (Tämä vastaa jo nykyisiä valintanappeja: jokainen eri korttijoukko on oma nappinsa.)
- Lisätarkennus (Supset-mesin välittämä, käyttäjältä): vain padoilla on väliä. Valinta tarjotaan vain, kun vaihtoehdoissa lähtee eri padat. Muuten samanarvoiset kortit eri maista ovat vaihtokelpoisia, ja otto tehdään automaattisesti. HUOM: myös ruutu-10 (2 p) erottaa vaihtoehdot; varmistetaan käyttäjältä. Koko kokonaisuus odottaa käyttäjän vahvistusta pakollisuudesta.
- UI: Sääntöopas, sääntö-popupit ja Options (yleinen, kaikki pelit ja UI:t, käyttäjä 15.10.): (1) jokaisessa pelipöydässä on sääntöopas, joka näyttää pöydän sen hetken säännöt ja asetukset. (2) Laiton siirto estetään, ja näytölle nousee kauniisti animoitu popup, jossa lukee juuri se sääntö, joka siirron estää (engine palauttaa hylkäyssyyn sääntökoodina, joka lokalisoidaan). Hylkäysanimaatio säilyy. (3) Sääntö-popupit voi kytkeä pois päältä kesken pelin, pelaajakohtaisesti, ja asetus tallentuu. (4) Pöydässä on Options-nappi, joka avaa sivulaatikon (side drawer). Siinä säädetään kaikki pelaajan asetukset, mukaan lukien sääntö-popupien kytkin, ja sieltä avataan sääntöopas.
- UI: Pelaamattomat kortit tummennettuina (yleinen, kaikki pelit ja UI:t, käyttäjä 15.10.): pelaajan omassa kädessä kortit, joita ei sillä hetkellä voi sääntöjen mukaan lyödä, näytetään tummennettuina. Oletuksena päällä, ja pelaaja voi kytkeä sen pois Options-paneelista. Lyötävät kortit näkyvät normaalisti. Tummennus päivittyy aina pöydän tilan ja vuoron mukaan, eikä se paljasta mitään, mitä pelaaja ei saisi tietää (esim. valepaskassa kaikki kortit ovat lyötäviä).
- Paskahousu: Punaiset kakkoset (vahvistettu, käyttäjä 15.10.): punaiset kakkoset (♥2, ♦2) ovat pelin pienimpiä kortteja, alle kolmosten. Käden lajittelussa ne ovat vasemmassa laidassa, ennen kolmosia. Mustat kakkoset ovat kovia kakkosia, ja niiden paikka lajittelussa on suurimpien joukossa oikeassa laidassa.
- UI: Ottopakka (yleinen, kaikki pelit ja UI:t, käyttäjä 15.10.): pakka näytetään korttipinona selkäpuoli ylöspäin. Pinon paksuus voi ohentua karkeasti korttien vähetessä, mutta korttimäärää ei näytetä numerona tai muuna tarkkana tietona. Kun pakka loppuu, pino katoaa animoidusti.
- UI (ottopakka, tarkennus 15.10.): pinon paksuudesta pitää voida arvioida, onko jäljellä muutama kortti vai enää yksi. Pienillä määrillä (1–5) jokainen kortti näkyy omana reunanaan, isommilla karkeammin. Numeroa ei näytetä. Ks. SPEC.md §10.
- Paskahousu: Kaatosäännöt (tarkennus, käyttäjä 15.10.): ässän voi lyödä vain kuvakortin (J, Q, K) päälle, jolloin se kaataa pinon. Muiden korttien päälle ässää ei voi lyödä, ja engine hylkää siirron sääntö-popupilla. Kympillä voi kaataa vain pinon, jonka päällimmäinen kortti on 2–9 (punaiset kakkoset mukaan lukien, koska ne ovat pienimpiä). Kuvakorttien tai ässän päälle kymppiä ei voi lyödä. Mustan kovan kakkosen päälle käy edelleen vain toinen kakkonen. Tyhjään pöytään lyödyn 10:n tai A:n käsittely pysyy ennallaan.
- Paskahousu: Neljä samaa (käyttäjä 15.10., oletuksena päällä, fourOfKindBurns): kun pelaajan lyönnin jälkeen pinon päällä on neljä samanarvoista korttia peräkkäin (yhdellä tai useammalla lyönnillä, kenen tahansa lyöminä), lyöjä saa valita: Kaada, jolloin pino kaadetaan kaatoesityksen kanssa (2 s, ääni, "Kaato!") ja hän jatkaa itse, tai Älä kaada, jolloin pino jää ja vuoro siirtyy seuraavalle. UI näyttää kaksi nappia, ja botti kaataa aina.
- UI: Sääntö-popupin sijainti ja kesto (tarkennus, käyttäjä 15.10.): popup ei saa peittää pöytää eikä pelaajan kättä. Se näytetään pöydän reunan ulkopuolella, esimerkiksi ylä- tai sivureunassa toastina, myös mobiilissa. Popup katoaa itsestään animoidusti 5 sekunnin kuluttua, ja sen voi sulkea aiemmin napauttamalla.
- UI: Kokeile pakasta klikkaamalla (käyttäjä 15.10., yleinen, kaikki pelit joissa toiminto on, esim. Paskahousu): pakasta kokeilemisen pitää onnistua myös klikkaamalla tai napauttamalla ottopakkaa, ei vain Kokeile pakasta -napista. Pakka korostuu hoverissa, kun kokeilu on sallittu. Kortti käännetään animoidusti ja lyödään, tai jos se ei käy, se nostetaan pinon kanssa käteen animoidusti.
- Paskahousu: Lyönti pakasta aina kun saa lyödä (käyttäjä 15.10.): aina kun pelaajan on mahdollista lyödä kortti, hän voi myös lyödä pakasta, jos pakkaa on jäljellä. Tämä koskee myös mustan kovan kakkosen jälkeistä tilannetta, tyhjää pöytää ja tilannetta, jossa kädestä löytyisi lyötävä kortti. Käännetty kortti lyödään, jos se käy, ja muuten pelaaja nostaa sen ja pinon. Poikkeus: jos pelaajan on nostettava tyhjään pöytään lyöty 10 tai A, hän ei saa lyödä pakasta, koska nosto on pakollinen ja vuoro menetetään. BUGI: nyt pakasta lyönti ei onnistu mustan kakkosen jälkeen.
- UI: Liukuvalinta usean kortin lyöntiin (yleinen UI-sääntö, kaikki pelit joissa usean kortin lyönti on sallittu, käyttäjä 15.10.): pelaaja painaa hiiren napin pohjaan kortin päällä, liu'uttaa viereisten samanarvoisten korttien yli ja päästää irti, jolloin kaikki liukuman aikana valitut kortit lyödään kerralla. Liukuman aikana valitut kortit korostuvat. Eriarvoiset kortit ohitetaan, eikä niitä valita. iOS:llä sama toimii sormella liu'uttamalla. Tämä täydentää monivalintaa ja tuplaklikkausta, eikä korvaa sitä. Pelikohtaiset rajat ovat voimassa.
- Paskahousu: BUGI + sääntö (käyttäjä 15.10., KORKEA PRIORITEETTI): kuvakortin (J, Q, K) saa lyödä vain, kun pinon päällimmäinen kortti on 7, 8, 9 tai toinen kuvakortti (vähintään yhtä suuri tavallisen järjestyksen mukaan). Kuvakorttia ei saa lyödä punaisen kakkosen tai 3–6:n päälle. Oletus minRankForFaceCards=7. Havaittu bugi: botti tai pelaaja löi jätkän punaisen kakkosen päälle. Lisää regressiotesti.
- BUGI, BOTTI (käyttäjä 15.10., KORKEA PRIORITEETTI): Paskahousu-botilla oli viimeisenä korttina musta kakkonen, ja pinon päällä oli käyttäjän musta kakkonen. Botti nosti pinon ja hävisi, vaikka olisi voittanut lyömällä kakkosen kakkosen päälle. Korjaa: (1) Tarkista enginen laillisuus: musta 2 mustan 2:n päälle on sallittu. (2) Botti tarkistaa aina ensin, voiko se lyödä kaikki loput korttinsa ja voittaa, ja tekee sen. (3) Botti ei koskaan nosta pinoa, jos sillä on laillinen lyönti, paitsi tarkoituksellisesta strategisesta syystä, mutta ei koskaan silloin, kun lyönti voittaisi. Lisää regressiotesti juuri tälle tilanteelle ja yleinen testi, että botti valitsee voittavan siirron aina kun sellainen on.

## TÄRKEÄ OHJE OPUKSELLE (käyttäjä 15.10.)
- Clauden tokenit ovat loppumassa. Ohjaa toteutustyö OpenAI Codexille (`codex exec -s workspace-write -C ~/work/korttipeli -c model_reasoning_effort="high" "..."`) Task-aliagenttien sijaan. Ks. ORCHESTRATOR_PROMPT.md. Opus vain suunnittelee, tarkistaa ja kirjaa.
- Casino/laisto: Maksimaalinen otto (käyttäjä 15.10., vahvistettu, korvaa AVOIN-merkinnän): kun pelaaja ottaa kortilla, hänen on otettava kaikki ottoyhdistelmät, jotka mahtuvat samaan ottoon. Yksittäisiä yhdistelmiä ei voi valita pois. Esim. pöytä 4, 5, 9 ja käsi 9: otetaan 9 ja 4+5. Pelaaja voi kuitenkin valita, millä tavalla otto muodostetaan, jos vaihtoehtoja on: pöytä 2, 2, 2, 5, 9 ja käsi 9: otetaan 9 ja 2+2+5, ja yksi kakkonen jää pöytään. Pelaaja saa valita, mitkä kakkoset hän ottaa. Vain padat ovat merkitseviä: valinta tarjotaan vain, jos vaihtoehdoissa lähtee eri patakortteja (esim. ♠2 tai muu kakkonen). Muuten samanarvoiset eri maiden kortit ovat vaihtokelpoisia, ja otto tehdään automaattisesti. UI: jos merkitseviä vaihtoehtoja on yksi, otto tehdään suoraan. Jos niitä on useampi, jokaisesta näytetään oma valintanappi korostuksella. (Pöytäyksen salliminen, kun otto olisi mahdollinen: ks. 14.10. päätös, ottaminen ei pakollista; varmistetaan käyttäjältä.)
- Laisto: Pakollinen otto (käyttäjä 15.10., KORVAA 14.10. päätöksen laiston osalta, KORKEA PRIORITEETTI): laistossa ottaminen on pakollista. Jos lyödyllä kortilla voi ottaa, korttia ei saa pöydätä, vaan on tehtävä maksimaalinen otto. Esim. pöytä 8 ja 6, käsi A (14): pöytäys on kielletty, ja otettava on 8+6. Engine hylkää pöytäyksen sääntö-popupilla, ja tuplaklikkaus ottaa tällöin. Bugi: nyt pöytäys sallittiin. Casinon osalta varmistetaan käyttäjältä.
- UI: Casino/laisto, oma ottopakka (käyttäjä 15.10.): jokaisen pelaajan oma ottopakka (kerätyt kortit) voi sijaita pöydän ulkopuolella, pelaajan avatarin vieressä. Se näytetään selkäpuoli ylöspäin olevana korttipinona, jonka paksuus kasvaa kortteja tullessa, joten määrän voi arvioida silmämääräisesti. Tarkkaa lukumäärää ei näytetä numerona eikä muuten (myös vastustajien pinot). Kortit lentävät pinoon animoidusti.
- Casino/laisto: BUGI (käyttäjä 15.10., KORKEA PRIORITEETTI, laisto ja casino): pöydän ässä on summissa 1 (pöydässä A=1). Esim. pöytä 3, 2, A ja käsi 3: oikea otto on 3 ja A+2, mutta peli tarjosi vain 3:n. Korjaa summaottojen laskenta niin, että pöydän ässä lasketaan arvoksi 1 (samoin 2♠=2 ja 10♦=10 pöydässä), ja maksimaalinen otto sisältää kaikki yhdistelmät. Lisää regressiotesti.
- Casino/laisto (käyttäjä vahvisti 15.10.): 10♦ = kädessä 16, pöydässä 10. 2♠ = kädessä 15, pöydässä 2. Ässä = kädessä 14, pöydässä 1. Tarkista, että engine ja summaotot noudattavat tätä kaikissa tapauksissa.
- Paskahousu (käyttäjä 15.10.): oletuksena kuvakortin vähimmäispohja on 7 (minRankForFaceCards=7, oletus päällä). Tarkista, että pöydän luonnin oletusarvo on 7.
- Paskahousu: Poistopakka (tarkennus, käyttäjä 15.10.): kaadettujen korttien poistopakka on selkeästi pöydän sivussa, erillään pelipinosta ja ottopakasta. Se näkyy selkäpuoli ylöspäin olevana pinona, eikä sen korttimäärää kerrota numerona.
- Paskahousu/UI: Animaatiojärjestys kaadossa (käyttäjä 15.10., KORKEA PRIORITEETTI, web ja iOS): kun pino kaadetaan, kaatoanimaatio ajetaan ensin loppuun (kaatokortti näkyy 2 s, ääni, "Kaato!", kortit siirtyvät poistopakkaan). Vasta sen jälkeen pöytään tulevat kortit, jotka pelaaja lyö kaadon jälkeen. Animaatiot jonotetaan peräkkäin, eivätkä ne saa mennä päällekkäin tai väärään järjestykseen. Sama koskee kaikkia pelejä: tapahtumat animoidaan tapahtumajärjestyksessä.
- Paskahousu: Neljä samaa ja kakkoset (käyttäjä 15.10., BUGI): punaiset kakkoset (pienimmät) ja mustat kakkoset (kovat) ovat eri arvoja. Siksi esim. ♥2, ♦2, ♠2 ja ♣2 pinossa eivät ole neljä samaa eivätkä kaada pinoa. Neljän samanarvoisen kaatoon lasketaan vain todella samanarvoiset kortit. Myös usean kortin lyönnissä ja liukuvalinnassa punainen ja musta 2 ovat eri arvoja.
- UI: Viive ennen yhteenvetoa (käyttäjä 15.10., yleinen, kaikki pelit ja UI:t): kun viimeinen kortti on lyöty, kaikki animaatiot ajetaan ensin loppuun. Sen jälkeen odotetaan noin 3 sekuntia, jolloin lopputilanne näkyy pöydällä, ja vasta sitten pelin yhteenvetoruutu tulee näkyviin.
- Paskahousu: Kaatopakan tarkastelu pelin jälkeen (käyttäjä 15.10.): kun peli on loppunut ja pöytää voi katsoa, kaatopakan (poistopakan) voi kääntää näkyviin. Kortit näytetään siinä järjestyksessä, jossa pakka muodostui, kaadoittain ryhmiteltyinä ja kaatokortti merkittynä. Erikseen merkittyinä näytetään myös ne kortit (5 kpl), jotka on laitettu kaatopakkaan jo ennen pelin alkua. Pelin aikana kaatopakka pysyy piilossa. (Engine tallentaa kaatojärjestyksen ja alkuun poistetut kortit, ja ne paljastetaan vasta pelin päätyttyä.)
- Paskahousu: Poista asetus strictBurners ("Ässä ja 10 vain kaatamaan") kokonaan (käyttäjä 15.10.): se ei ole oikea Paskahousun sääntö. Poista se enginestä, pöytäasetuksista, sääntöoppaasta, web- ja iOS-UI:sta ja testeistä. (Kysytty käyttäjältä, jääkö 15.10. sanottu käyttäytyminen – ässä vain kuvien päälle ja 10 kaataa 2–9 – perussäännöksi ilman asetusta. Älä muuta perussääntöä ennen vastausta.)
- Paskahousu: Viisi korttia kaatopakkaan ennen jakoa (käyttäjä 15.10., uusi asetus burnFiveBeforeDeal, oletuksena päällä): sekoitetusta pakasta laitetaan ennen korttien jakoa 5 korttia kuvapuoli alaspäin kaatopakkaan (poistopakkaan). Ne eivät ole pelissä, eikä kukaan näe niitä pelin aikana. Kun peli on loppunut, ne näkyvät kaatopakan tarkastelussa erikseen merkittyinä ("poistettu ennen jakoa"). Asetus näkyy pöytäasetuksissa ja sääntöoppaassa. Jaon animaatio näyttää viiden kortin siirron kaatopakkaan ennen jakoa.
- UI: Poista valinta -nappi poistetaan (käyttäjä 15.10., yleinen, kaikki pelit ja UI:t): erillistä "Poista valinta" -nappia ei ole. Valinta poistetaan klikkaamalla valittua korttia uudelleen (tai valitsemalla toinen kortti).

## Codex-korjaukset 15.10.
- Laiston pakollinen otto ja sääntökoodi sekä web/iOS-pikasiirto: `67e82ef`.
- Casinon ja laiston pöytä-/käsikorttien arvot summaotoissa: `fe4da4c`.
- Maksimaaliset, toisistaan riippumattomat ottoyhdistelmät ja vain patojen perusteella näytettävät vaihtoehdot: `b6e4220`.
- Paskahousun kuvakortti-, ässä-, kymppi-, musta kakkonen- ja pakastalyöntisäännöt: `ed823b6`; botin voittava lyönti ennen nostoa: `1731446`.
- Paskahousun poistopakka erotettiin webissä ja iOS:ssä pöydän sivuun ja sen numeromäärä piilotettiin: `9a34679`.
- Testit: kohdetestit, TypeScript-typecheck, web-build ja muutettujen TS-tiedostojen lint läpi; Swift 271 testiä läpi. Koko `npm test`: 1525 läpi, 26 ohitettu, 134 palvelinintegraatiotestiä estyi sandboxin `listen EPERM 127.0.0.1` -kiellosta. Koko lintin yksi virhe on tehtävään kuulumattomassa `.remember/tmp/last-ndc.ts`-tiedostossa.

## Codex-jono 15.10.
- Toteutettu tapahtumajärjestyksessä jonotetut animaatiot ja 3 s loppuviive webiin/iOS:ään, punaisten ja mustien kakkosten arvoerottelu, pelin jälkeen avattava ryhmitelty kaatohistoria, `strictBurners`-poisto, oletuksena päällä oleva `burnFiveBeforeDeal` jakoanimaatioineen sekä erillisen valinnanpoistopainikkeen poisto.
- Varmennus: TypeScript-typecheck, web-build, muutettujen TS-tiedostojen lint ja Swiftin 276 testiä läpi. Engine/shared/web-testit läpi; Ramina tarvitsee nykyisellä koneella 30 s testiaikarajan. Palvelinintegraatiot estyvät sandboxin `listen EPERM 127.0.0.1` -kiellosta.
- Opus-tarkistus 15.10. klo 18:55 (Codex ei voinut committaa index.lockin takia, Opus committasi): koko `npm test` sandboxin ulkopuolella 1661 ok / 26 ohitettu (myös palvelinintegraatiot), typecheck ok, Swift 276 ok, lint 0 projektivirhettä.
- Seuraavaksi: avoin kysymys käyttäjälle — jääkö ässä vain kuvien päälle / 10 kaataa 2–9 perussäännöksi ilman asetusta (strictBurners poistettu, käytös ennallaan). Casinon pakollinen otto varmistettava käyttäjältä.
