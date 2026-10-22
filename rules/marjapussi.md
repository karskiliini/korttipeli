# Marjapussi
**Tila:** löytyi (lähteet eroavat pakan koosta: Wikipedia 36 korttia 6–A, pagat 32 korttia 7–A). Lähteet: https://fi.wikipedia.org/wiki/Marjapussi , https://www.pagat.com/marriage/marjapus.html , http://www.korttipelit.net/marjapussi
- **Pelaajat:** 4 pareittain (myös 3 yksin, pirunpakka 3 korttia; 2 = avomarjapussi). **Pakka:** 36 (2–5 pois). Arvo A>10>K>Q>J>9>8>7>6.
- **Jako:** kaikki tasan. Ensimmäisen jaon aloittaa ♣A:n saanut; sen jälkeen jakajana edellinen aloittaja.
- **Vuoro / pakot:** maantunnustus → ylimenopakko → valttipakko. Aloitus: ässäpakko, muuten patapakko. Korkein voittaa ja ajaa.
- **Valtti:** tikin voittaja voi ilmoittaa K+Q samaa maata (2 p); 4 pelaajalla kysytään parilta "kokonainen"/"puolikas". Pikkuvaltit (1 p) valtin jälkeen, pakko ajaa sitä maata.
- **Kierroksen pisteet:** valtti 2, pikkuvaltti 1, voitto 1 (eniten matteja = A ja 10; tasan → silmät K4 Q3 J2 A1; tasan → piste pakkaan), viimeinen tikki 1.
- **Peli:** tasan 12 p voittaa; yli → putoaa 7:ään; ilman tikkejä → Porvooseen (0). Laistokierros vaihtoehtona 12:ssa.
## Muunnelmat
`deck` 36|32 · `strongLeadForTrump` · `mustLeadTrump` · `strongAceRule` · `askingBreaksPairs` · `winBy` mats|eyes|matsAsPoints · `laistoAt12` · `players` 2|3|4 · `huutopussi` (huutovaihe, erillinen peli myöhemmin).

## Lyöntipakan tutkiminen (pöytäasetus `pileInspect`, SPEC §10)
- **Oletus: PÄÄLLÄ.** Vain käynnissä olevan tikin kortit levitetään lyöntijärjestyksessä; ne ovat kaikille näkyvissä muutenkin, joten viuhka ei paljasta mitään. Kerätyt tikit ja pirunpakka pysyvät nurin.
- Pelikohtainen oletus: `PILE_INSPECT_DEFAULTS` (shared/protocol); pöydän luoja voi ohittaa sen `table.create`-viestin kentällä `pileInspect`.
