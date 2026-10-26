# Ristiseiska (seiska, kiusa, pihistys, fan-tan)
**Tila:** löytyi. Lähteet: https://fi.wikipedia.org/wiki/Ristiseiska , https://korttipeliopas.fi/ristiseiska
- **Pelaajat:** 2+ (3–7 hyvä). **Pakka:** 52, kaikki jaetaan.
- **Vuoro:** ♣7 aloittaa. Seiskat keskelle; maittain alas 6→2(A) ja ylös 8→K(A). Seiskan jälkeen ensin saman maan 6, vasta sitten 8, sitten jatko molempiin suuntiin. Ensimmäinen K:lla tai 2:lla päättävä valitsee kumpaan päähän ässä tulee.
- **Jos ei voi pelata:** muunnelmasta riippuen pantti (25 p) / ota kortti edeltäjältä / edeltäjä antaa kortin; usein pelattava jos voi.
- **Loppu:** Ensimmäisenä kortit pois voittaa. Pisteversio: muilta käsikorttien arvot (A=1) + pantti.
## Muunnelmat
`sixBeforeEight` bool · `aceEnd` chooseFirst|low|high · `cannotPlay` pass|pledge25|takeFromPrev|prevGives · `scoring` bool · `kingOrAceFlipsAndContinue` bool.

## Lyöntipakan tutkiminen (pöytäasetus `pileInspect`, SPEC §10)
- **Oletus: POIS.** Ei lyöntipakkaa: pelatut kortit ovat avoimina riveinä pöydällä.
- Pelikohtainen oletus: `PILE_INSPECT_DEFAULTS` (shared/protocol); pöydän luoja voi ohittaa sen `table.create`-viestin kentällä `pileInspect`.

## Pöydän asettelu (käyttäjä 22.10. klo 14:12)
- Seiskat ovat pöydällä **vaakarivissä** (yksi sarake per maa).
- Kunkin seiskan **yläpuolelle** pelataan saman maan 8 ja suuremmat (8, 9, 10, J, Q, K ylöspäin; K on yläpään viimeinen kortti).
- Kunkin seiskan **alapuolelle** pelataan saman maan 6 ja pienemmät (6, 5, 4, 3, 2, A alaspäin; ässä on alapään viimeinen kortti, arvo 1).
- Kaikki pöydän kortit näkyvät (yleinen sääntö), sarakkeet skaalautuvat tarvittaessa, eikä mitään piiloteta.

## Käden järjestys (käyttäjä 22.10. klo 14:16)
- Pelaajan kädessä kortit järjestetään ensin **maan mukaan** (maat ryhmiksi) ja kunkin maan sisällä **suuruuden mukaan**.
  Järjestys päivittyy automaattisesti, kun kortteja pelataan tai nostetaan.
- **Maaryhmän siirto vetämällä (käyttäjä 22.10. klo 14:17):** pelaaja voi tarttua maaryhmään käden korttiviuhkan alalaidasta
  ja vetää (drag) koko maan toiseen kohtaan kättä. Vedon aikana käsi animoituu livenä: muut maaryhmät siirtyvät sulavasti
  tilaa tehden, niin että näkyy koko ajan, miltä käsi näyttää pudotuksen jälkeen. Pudotus vahvistaa uuden maajärjestyksen,
  ja maan sisäinen suuruusjärjestys säilyy. Valittu maajärjestys pysyy voimassa jaon ajan (uudet kortit asettuvat oman
  maansa ryhmään). Pelkkä näkymäasetus: ei vaikuta pelitilaan eikä näy muille. Web/Mac/PC hiirellä, iOS kosketusvedolla.
  Vetäminen ei saa vahingossa pelata korttia (kortin valinta/pelaaminen = napautus kortin yläosaan, veto = alalaidasta).

## Sarjan sulkeutuminen (käyttäjä 22.10. klo 14:18)
- Kun maan alapäähän lyödään **A**, sen maan alapuolen kortit **A–6** käännetään nurin (kuvapuoli alas): sarja on valmis.
- Kun maan yläpäähän lyödään **K**, sen maan yläpuolen kortit **8–K** kaadetaan/käännetään nurin: sarja on valmis.
- Seiska jää näkyviin. Kääntö animoidaan (ässän/kuninkaan laskeuduttua pieni viive, sitten kortit kääntyvät pinoksi nurin),
  eikä sille puolelle voi enää pelata.

## Otto- vai antopeli (pöytäasetus, käyttäjä 22.10. klo 14:19–14:20)
- Kun pelaajalla ei ole pelattavaa korttia, hän saa kortin edelliseltä pelaajalta. Pöytäasetus valitsee tavan:
  - **Antopeli (OLETUS):** edellinen pelaaja valitsee itse, minkä kortin hän antaa pois.
  - **Ottopeli:** pelaaja vetää edellisen pelaajan kädestä summittaisen kortin (kortit kuvapuoli alaspäin, satunnainen valinta).
- Siirto animoidaan antajan kädestä saajan käteen. Kortti näkyy vain saajalle (ja antopelissä antajalle). Botit noudattavat
  samaa rajapintaa ja validointia: botti valitsee annettavan kortin antopelissä samalla siirtotyypillä kuin ihminen.

## Viitosen ehto (käyttäjä 22.10. klo 14:21)
- Maan **5** saa lyödä vasta, kun saman maan **6 ja 8** on molemmat pelattu. Sen jälkeen molemmat suunnat ovat vapaat:
  alapäätä (5, 4, ... A) ja yläpäätä (9, ... K) voi jatkaa toisistaan riippumatta.
- Ennen ehdon täyttymistä 5 ei ole laillinen siirto (moottori hylkää sen ja käyttöliittymä ei korosta sitä pelattavaksi).

## Ässän arvo (pöytäasetus, käyttäjä 22.10. klo 14:22, tarkentaa edellisiä ässäkohtia)
- Pöytäasetus "Ässän arvo": **A = 1** (OLETUS, käyttäjä 22.10. 14:18 "A on 1 tässä pelissä"), **A = 14** tai
  **valitaan pelin aikana**.
- A = 1: ässä on alapään viimeinen (… 2, A); A sulkee A–6, K sulkee 8–K.
- A = 14: ässä on yläpään viimeinen (… K, A); A sulkee 8–A, ja 2 sulkee alapään 2–6.
- Valitaan pelin aikana: ensimmäinen pelaaja, joka pelaa minkä tahansa maan **2:n tai K:n**, valitsee samalla siirrolla,
  onko ässä 1 vai 14. Valinta koskee kaikkia maita loppupelin ajan ja näytetään kaikille pelaajille selvästi (ilmoitus
  + pysyvä merkintä pöydällä). Ennen valintaa ässää ei voi pelata. Botit tekevät valinnan saman rajapinnan kautta.
- Sarjan sulkeutumis- ja viitosen ehto -säännöt toimivat valitun ässän arvon mukaan.

## Pöydän asettelu, TARKENNUS (käyttäjä 22.10. klo 14:23, korvaa "kaikki kortit näkyvät" tämän pelin osalta)
- Seiskat näkyvät **vierekkäin** rivissä.
- Kunkin seiskan **yläpuolella on yksi pino**, johon kertyvät saman maan 8–K (A=14-asetuksella 8–A), ja **alapuolella
  toinen pino** korteille A–6 (A=14-asetuksella 2–6).
- Pinoista näkyy vain **viimeisin lyöty kortti** päällimmäisenä; kaikkia kortteja ei tarvitse näyttää. Pinot ovat
  kompakteja (ei sarakkeita, jotka kasvavat).
- Tämä on Risti-seiskan poikkeus yleisestä "kaikki pöydän kortit näkyvissä" -säännöstä (SPEC.md §10), koska jonon järjestys
  on yksiselitteinen.


## Antamisen merkki (käyttäjä 26.10.)
- Kun pelaajan pitää antaa kortti pois (antopeli), vastustajan puolelta ojentuu käsi, joka heiluu kohti antajan kortteja merkkinä siitä, että tähän pitää asettaa kortti. Antajan kortit korostuvat ja ohjeteksti näkyy. Vähennetyssä liikkeessä käsi on paikallaan.
- Lisäksi kaareva, piirtyvä nuoli lähtee antajan paikalta vastaanottajan suuntaan (selkeyttää suunnan 3+ pelaajan pöydässä) ja häviää, kun kortti on annettu. Merkki näkyy vain antopelissä, kun kortin pyytäjä odottaa. Vähennetyssä liikkeessä nuoli ja käsi ovat paikallaan ilman piirtoa/heilumista; kapealla näytöllä (<= 400) vain nuoli, korostus ja ohjeteksti. Ohjeteksti: "Anna kortti – valitse käsistäsi kortti, jonka annat {nimi}". Tarkempi kuvaus SPEC §10.


## Pakat ovat itsenäisiä, selvä asettelu (käyttäjä 26.10.)
- BUGI: kun ristin K oli sulkenut 8–K-pakan ja sen jälkeen A suljettiin alapäähän, K-pakka kaatui uudelleen. Yläpakka (8–K) ja alapakka (A–6) ovat itsenäisiä, eikä toisen sulkeminen vaikuta toiseen.
- BUGI: pakat olivat limittäin seiskan kanssa. Seiskan ja pakkojen pitää olla selvästi erillään.
