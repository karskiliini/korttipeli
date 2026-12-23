# Korttipelit

Suomalaisten korttipelien verkkomoninpeli: yhteinen sääntömoottori ja palvelin (TypeScript, Node 24), selainasiakas (React) ja iOS/macOS-asiakas (SwiftUI).

## Käynnistys

```bash
npm ci
npm start -w server          # palvelin, portti 8080
npm run dev -w web           # selain, http://localhost:5173
```

Vieraana pääsee sisään pelkällä nimellä. Tyhjät paikat voi täyttää boteilla.

## Rakenne

| Hakemisto | Sisältö |
|---|---|
| `rules/` | Pelien säännöt. Näiden mukaan koodi tehdään |
| `engine/` | Puhdas, deterministinen sääntömoottori, yksi moduuli per peli |
| `server/` | Auktoritatiivinen pelipalvelin, botit, tallennus |
| `shared/protocol/` | Palvelimen ja asiakkaiden viestit |
| `web/`, `ios/` | Asiakkaat |
| `SPEC.md`, `PROGRESS.md` | Määrittely ja työtilanne |

## Kehittäminen

Työtavat ovat tiedostossa [AGENTS.md](AGENTS.md). Koodiagentit lukevat sen automaattisesti, ja tarkemmat ohjeet ovat hakemistossa `.claude/skills/`.
