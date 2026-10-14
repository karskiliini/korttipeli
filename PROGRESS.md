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
  1.1 paskahousu · 1.2 kasino · 1.3 laistokasino · 1.4 ristiseiska · 1.5 seiskanvaihto · 1.6 ristikontra · 1.7 marjapussi (3–4 p.) · 1.8 ramina.
  Pelikohtaiset tulkinnat on kirjattu kunkin `engine/src/games/<peli>.ts`:n alkuun ("Tulkinnat:").
- **[O] Katselmointi vaihe 1:** ei vakavia sääntövirheitä; korjattu paskahousun 10/2-säännöt, config-täydennys
  initissä, 1-pohjaiset paikkanumerot, laistokasinon vajaa jako; `engine/test/core/registry.test.ts` (kaikki pelit).
- **2.1–2.2 Palvelin (`server/`):** vieraskirjautuminen (HMAC-token + sessio kannassa), `Store`-rajapinta + node:sqlite,
  lobby + WS (`/ws?token=`), pelisessio (siirrot jonossa, event log ennen lähetystä, replay käynnistyksessä),
  uudelleenyhdistys, chat, botit. Ks. `server/README.md`.
- **Protokolla:** `shared/protocol/src/index.ts` (WS-viestit, lobby/pöytä/vuoro-tyypit, REST-tyypit).

## Käynnissä
- 2.4 katsojaviive, 2.5 vuoroaikaraja + APNs + kesken pelin poistuminen (botti jatkaa), 2.6 botit kaikille peleille.
- 3.1–3.3 SwiftUI-asiakas: KorttipeliKit (Core/Net/UI), kirjautuminen, lobby + sääntöpopover, sääntöeditori skeemasta.

## Seuraavaksi
- 3.4 pöytänäkymä (pyöreä huopa, paikat, kortit, animaatiot), 3.5 toimintopainikkeet/lokalisaatio, 3.6 push + deep link.
- Postgres/Supabase-toteutus `Store`-rajapinnalle, Sign in with Apple / Supabase Auth -verifier (vaatii tilit → käyttäjä).

## Pois jätetyt muunnelmat (myöhemmin)
- Paskahousu: `faceDownTableCards`, `bluffMode`.
- Kasino: `buildingCasino`.
- Laistokasino: kasinon muunnelmat (`mokkiMode`, `partnership`, `exactTarget` ym.) — käyttää kasinon oletuksia.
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
