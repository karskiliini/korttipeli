# Seiskanvaihto
**Tila:** vahvistettu: seiskanvaihto = Seiska (lappu), jossa seiskalla vaihdetaan maata. Lähteet: https://fi.wikipedia.org/wiki/Seiska_(korttipeli) , https://korttipeli.info/seiska/ , https://paskahousu.fi/seiska/
- **Pelaajat:** 2–6+ (6+: kaksi pakkaa). **Pakka:** 52.
- **Jako:** 7 kullekin, aloituskortti pöytään.
- **Vuoro:** Lyö samaa maata tai samaa numeroa (samoja numeroita useita kerralla). **7 = maanvaihto**: käy minkä tahansa päälle (ei 7:n), pelaaja nimeää maan; seiskoja yksi kerrallaan, seiskalla ei saa lopettaa. **Ässä:** muut nostavat 1. Jos ei sopivaa: nosta enintään 3, sitten "Ohi" (taktinen ohi sallittu, seiskaa ei saa pantata 3 noston jälkeen).
- **Lappu:** yksi kortti jäljellä → sanottava "Lappu" tai nostaa 5 (tai 3).
- **Loppu:** ensimmäisenä kortit pois voittaa. Nostopakan loputtua poistopino sekoitetaan.
## Muunnelmat
`maxDraws` 3|5|untilPlayable · `aceEffect` none|allDraw1|nextDraws1|nextDraws3 · `lappuPenalty` 3|5 · `mustEndWithSingle` · `canEndWithSeven` · `queenReverses` · `twoDecks`.

## Lyöntipakan tutkiminen (pöytäasetus `pileInspect`, SPEC §10)
- **Oletus: POIS.** Poistopinosta näkyy säännöissä vain päällimmäinen kortti ja pino sekoitetaan nostopakaksi; selaamisen sallittavuus epäselvä -> pois (avoin kysymys käyttäjälle).
- Pelikohtainen oletus: `PILE_INSPECT_DEFAULTS` (shared/protocol); pöydän luoja voi ohittaa sen `table.create`-viestin kentällä `pileInspect`.


## Lyöntipakan näkyvyys (käyttäjä 22.10.)
- BUGI: lyöntipakka näyttää vain päällimmäisen kortin. Aiemmin lyötyjen korttien pitää näkyä heitettyinä ja hieman päällekkäin, kuten SPEC §10:n kohdassa "Pelipakkaan heitetyt kortit".
