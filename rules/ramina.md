# Ramina
**Tila:** löytyi. Lähteet: https://fi.wikipedia.org/wiki/Ramina , https://korttipeliopas.fi/ramina
- **Pelaajat:** 2–8 (paras 3–5). **Pakka:** 52.
- **Jako:** 5 kullekin (8 pelaajalla 4). Pakan päällimmäinen käännetään valtiksi (jakaja saa pitää sen – Wikipedia).
- **Osallistuminen:** etukädestä alkaen pelaa/huilaa. Pelaavat maksavat pottiin 1 merkin ja vaihtavat enintään 4 korttia. 9 pisteessä ei saa huilata, eikä kahdesti peräkkäin huilannut.
- **Tikit:** maantunnustus- ja valttipakko (korttipeliopas mainitsee myös ylimenopakon). Korkein / korkein valtti voittaa ja ajaa.
- **Pisteet:** 1/tikki; 10 p voittaa heti (kesken jaon) ja saa potin. Ilman tikkiä jäänyt "palaa": pisteet nollaan + maksaa 1 merkin.
- **Huom:** Sovelluksessa vain pelimerkit/pisteet, ei oikeaa rahaa (arpajaislaki).
## Muunnelmat
`maxExchange` 4|5 · `noRestAt9` · `maxConsecutiveRests` 2 · `mustOvertake` bool · `dealerKeepsTrumpCard` · `chipsMode`.

## Lyöntipakan tutkiminen (pöytäasetus `pileInspect`, SPEC §10)
- **Oletus: PÄÄLLÄ.** Vain käynnissä olevan tikin kortit lyöntijärjestyksessä; ne ovat julkisia, kerätyt tikit eivät näy.
- Pelikohtainen oletus: `PILE_INSPECT_DEFAULTS` (shared/protocol); pöydän luoja voi ohittaa sen `table.create`-viestin kentällä `pileInspect`.
