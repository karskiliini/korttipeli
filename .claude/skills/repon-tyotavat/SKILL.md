---
name: repon-tyotavat
description: Korttipeli-repon työtavat. Käytä aina kun tässä repossa muutetaan, korjataan, lisätään, testataan, commitoidaan tai pusketaan jotain, myös pienissä muutoksissa ja silloin kun käyttäjä ei mainitse työtapoja. Kattaa haarat, testit, commitit, PROGRESS.md:n ja pull requestin.
---

# Repon työtavat

## Aloitus

1. `git fetch && git status`. Älä koske muutoksiin, joita et tehnyt.
2. Tee haara ajantasaisesta `main`ista: `git switch -c <aihe> origin/main`.
3. Lue `PROGRESS.md`:n kohdat "Seuraavaksi" ja "Avoimet kysymykset" sekä `SPEC.md`:n kohta, jota muutos koskee. `SPEC.md` §10 sisältää käyttäjän päätökset animaatioista ja pöydän asettelusta, ja ne sitovat kaikkia pelejä.
4. Pelimuutoksessa lue lisäksi skill `uusi-korttipeli` ja pelin `rules/*.md`.

## Muutos

- Pidä muutos rajattuna pyydettyyn asiaan. Kirjaa muu löytämäsi `PROGRESS.md`:hen.
- Bugissa kirjoita ensin testi, joka epäonnistuu bugin takia.
- Noudata lähimmän vastaavan tiedoston rakennetta ja nimeämistä.
- Uusi riippuvuus vaatii käyttäjän luvan.
- Web ja iOS näyttävät saman pelin. Jos toteutat vain toisen, kirjaa puute `PROGRESS.md`:hen.

## Testit

Kehityksen aikana aja vain kohdetestit:

```bash
npx vitest run engine/test/games/<peli>.test.ts
```

Ennen pushia aja kaikki: `npm run typecheck`, `npm run lint`, `npm test`. iOS-muutoksissa `swift test` hakemistossa `ios/KorttipeliKit`. Jos jotain ei voi ajaa koneellasi (esim. Swift Windowsissa), sano se pull requestissa; CI ajaa sen.

Näkyvä muutos katsotaan myös selaimessa: 1280 px ja 375 px leveä ikkuna.

## Commit ja pull request

- Yksi asia per commit. Viesti suomeksi muodossa `Alue: mitä muuttui`, esim. `Tractor: traktorin seuraamispakko`.
- Älä commitoi tiedostoja `*.sqlite`, `.env*`, `*.log` tai `dist/`.
- Päivitä `PROGRESS.md`: mitä tehtiin, mitä jäi, avoimet kysymykset. Lyhyesti ja päivämäärällä.
- Puske haara ja avaa pull request `main`iin. Kerro siinä mitä muuttui, mitä testattiin ja mitä jäi testaamatta.
- Älä puske suoraan `main`iin, älä käytä `--force`a yhteiseen haaraan äläkä yhdistä omaa pull requestiasi ilman omistajan hyväksyntää.
