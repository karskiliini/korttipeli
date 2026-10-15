# engine – deterministinen sääntömoottori

Puhdas TypeScript-kirjasto ilman riippuvuuksia. Ajetaan sellaisenaan Nodella (type stripping),
joten: ei `enum`/`namespace`/parametriominaisuuksia, suhteelliset importit `.ts`-päätteellä,
tyyppi-importit `import type`.

## Pelimoduulin sopimus (`src/core/types.ts`)
Jokainen peli on `src/games/<id>.ts`, joka vie `GameModule`-olion ja rekisteröidään `src/registry.ts`:ään.

- **Tila on pelkkää JSON-dataa** ja laajentaa `BaseState<C>`:tä. Ei `undefined`-arvoja, `Map`/`Set`:iä, luokkia.
- **Puhtaus:** `apply` ei koskaan muuta syötetilaa; palauttaa uuden tilan + tapahtumat.
- **Determinismi:** kaikki satunnaisuus `state.rng`:n kautta (`shuffle`, `randomInt` → talleta uusi rng-tila).
  Ei `Math.random`, ei `Date`.
- **Siirrot:** `legalMoves` palauttaa kaikki lailliset siirrot kanonisessa muodossa (korttilistat
  järjestettynä `sortCards`illa, ellei järjestyksellä ole merkitystä pelissä). `apply` kutsuu ensin
  `requireLegal(module, state, player, move)`. Vuorossa olevalla on aina vähintään yksi siirto.
- **Config:** `configSchema` (title suomeksi + `titleEn`, `description`/`descriptionEn`, `enumTitles`/`enumTitlesEn`,
  esiasetuksille `nameEn`, moduulille `nameEn`; default joka avaimelle; `summarizeConfig(schema, config, 'fi'|'en')`). `init` saa valmiiksi
  `resolveConfig`illa täydennetyn configin; `init` kutsuu `checkPlayerCount`.
- **Näkymä:** `view` palauttaa `BaseView`n (+ pelikohtaiset lisäkentät). Muiden käsikortit, pakan
  järjestys ja muu piilotieto eivät saa näkyä. `PileView.cards` = vain näkyvät kortit, `count` = kaikki.
- **Tapahtumat:** `GameEvent`; piilotieto (esim. nostettu kortti) merkitään `visibleTo`-kentällä.
- **Moninkertaiset jaot** (pistepelit) hoidetaan moduulin sisällä: uusi jako sekoitetaan `state.rng`:llä.
- Tekstit (nimet, `moveLabel`, `summary`, `status`) suomeksi. Asiakkaan kielivalintaa varten näyttötekstien rinnalla on
  rakenteinen `Msg` (`core/msg.ts`): `PileView.labelMsg`, `BaseView.statusMsg`, `GameResult.summaryMsg`,
  `PlayerView.infoMsg`/`infoValueMsg`, tapahtumissa `reasonMsg`/`summaryMsg`. Käytä apureita `labelOf`/`statusOf`/`summaryOf`:
  ne muodostavat suomenkielisen tekstin samasta mallista (`i18n/msg-fi.ts`) kuin Msg-avaimen, joten ne eivät voi erkaantua.
  Uusi teksti = uusi avain `eng.<peli|common>.<nimi>` sekä fi- että en-katalogiin (`i18n/msg-fi.ts`, `msg-en.ts`);
  `checkInvariants` (core/testing.ts) varmistaa jokaisessa satunnaispelin tilassa, että Msg on olemassa, fi-renderöinti
  täsmää vanhaan tekstiin ja englanninkielinen malli löytyy. Parametrisopimus: ks. `core/msg.ts`.

## Testit (`test/games/<id>.test.ts`, vitest)
1. `runStandardPlayouts(module, config, pelaajamäärät)` (`src/core/testing.ts`) oletuksilla ja
   jokaisella olennaisella muunnelmalla: korttien säilyvyys, ei-tyhjät lailliset siirrot, päättyminen,
   replay-determinismi, näkymien eheys.
2. Skriptatut tilanteet sääntödokumentista (`rules/<peli>.md`): rakenna tila käsin (levitä `init`in
   tulos ja korvaa kädet/pinot) ja tarkista jokainen sääntölause erikseen, myös laittomat siirrot.
3. Näkymätesti: toisen pelaajan käsikortit eivät näy.

Aja vain oma testitiedosto: `npx vitest run engine/test/games/<id>.test.ts --maxWorkers=2`
ja tyypit: `npx tsc -p engine`.

`GameModule.init(config, numPlayers, seed, dealer?)`: valinnainen `dealer` = ensimmäisen jaon jakaja (uusi peli samassa pöydässä); puuttuessa pelin oletusjakaja (`initialDealer`), joten vanhat replayt eivät muutu. Aloittaja on jakajan vasemmalla puolella.
