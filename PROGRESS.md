# PROGRESS

Päivitetty: 2026-10-14

## Tehty
- **0.1 Monorepo:** npm workspaces (`engine/`, `shared/protocol/`, `server/`; `ios/` ja `web/` varattu),
  TypeScript strict + vitest, CI (`.github/workflows/ci.yml`: typecheck + testit). TS ajetaan Nodella
  suoraan (type stripping), ei käännösvaihetta.
- **0.2 Kortit ja RNG:** `engine/src/core/cards.ts`, `rng.ts` (ChaCha20-avainvirta, tila = avain + laskuri; tuotannossa 256-bittinen CSPRNG-siemen) + testit.
- **0.3 Engine-rajapinta:** `GameModule` (`types.ts`), VariantConfig-skeema + `resolveConfig` /
  `summarizeConfig` (`config.ts`), `requireLegal` / `clientView` (`moves.ts`), invarianttivaljastus
  satunnaispeleille (`testing.ts`). Ohje toteuttajille: `engine/README.md`.
- **Vaihe 1 (engine), rekisteröity `registry.ts`:ään, kukin testeineen (`engine/test/games/`):**
  1.1 paskahousu · 1.2 kasino · 1.4 ristiseiska · 1.5 seiskanvaihto · 1.6 ristikontra · 1.7 marjapussi (3–4 p.) · 1.8 ramina.
  Pelikohtaiset tulkinnat on kirjattu kunkin `engine/src/games/<peli>.ts`:n alkuun ("Tulkinnat:").
- **Protokolla:** `shared/protocol/src/index.ts` (WS-viestit, lobby/pöytä/vuoro-tyypit, REST-tyypit).

## Käynnissä
- 1.3 laistokasino (kasinon pohjalta).
- [O] katselmointi vaiheen 1 peleille.
- 2.1–2.2 palvelimen perusta (auth, store/sqlite, lobby, WS, pelisessio, botit).

## Seuraavaksi
- Vaihe 2 loppuun: 2.3 event log/uudelleenyhdistys (osin perustassa), 2.4 katsojanäkymä, 2.5 APNs + vuoroaikaraja, 2.6 botit.
- Vaihe 3: SwiftUI-asiakas (`ios/`).

## Pois jätetyt muunnelmat (myöhemmin)
- Paskahousu: `faceDownTableCards`, `bluffMode`.
- Kasino: `buildingCasino`.
- Marjapussi: 2 pelaajaa (avomarjapussi), `strongLeadForTrump`, `strongAceRule`, `askingBreaksPairs`, `winBy=matsAsPoints`, `laistoAt12`, `huutopussi`.

## Avoimet kysymykset
- Ristikontra: "akka" toteutettu pata-rouvana (♠Q). Vahvista, tarkoitetaanko vain ♠Q:ta vai mitä tahansa rouvaa.
- Marjapussi: mitä `strongLeadForTrump`, `strongAceRule` ja `askingBreaksPairs` tarkoittavat täsmälleen?
- Paskahousu: täysin satunnainen pelaaja ei saa peliä päättymään (vapaaehtoinen pinon nosto) → botit suosivat
  muita siirtoja. Tarvitaanko sääntöön rajoitus (esim. pinon saa nostaa vapaaehtoisesti vain jos ei voi lyödä)?
- (Ratkaistu 13.10.) Ristikontran tikki- ja tappiosäännöt, ks. rules/ristikontra.md.

## Huomiot
- Lint = `tsc --noEmit` toistaiseksi (ei ESLintiä).
- Ei verkkotunnusvarauksia, ei julkaisuja.
