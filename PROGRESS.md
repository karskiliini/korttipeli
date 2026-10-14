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

## Seuraavaksi
- Vaihe 1: pelit yksi kerrallaan (1.1 paskahousu → 1.8 ramina), kukin testeineen.
- Vaihe 2: palvelin. Vaihe 3: SwiftUI-asiakas.

## Avoimet kysymykset
- (Ratkaistu 13.10.) Ristikontran tikki- ja tappiosäännöt, ks. rules/ristikontra.md.

## Huomiot
- Lint = `tsc --noEmit` toistaiseksi (ei ESLintiä).
- Ei verkkotunnusvarauksia, ei julkaisuja.
