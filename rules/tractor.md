# Tractor (Traktori, 拖拉机, Sheng Ji, "80 pistettä")

Lähde: John McLeod, pagat.com, "Tractor" (https://www.pagat.com/kt5/tractor.html), luettu 23.12.2026. Tarkistuslähteenä Wikipedian "Sheng ji". Ristiriidoissa noudatetaan Pagatia. Tämän dokumentin kohdat merkitty **[oletus]** ovat toteutuksen valintoja, joista käyttäjä ei ole vielä päättänyt.

## Perusteet
- 4 pelaajaa, kaksi kiinteää joukkuetta: paikat 0+2 ja 1+3.
- Kaksi 52 kortin pakkaa ja neljä jokeria (2 punaista, 2 mustaa), yhteensä 108 korttia. Jokereiden korttikoodit: `XR` (punainen), `XB` (musta).
- Pistekortit: K = 10, 10 = 10, 5 = 5. Yhteensä 200.
- Kummallakin joukkueella on taso, joka alkaa 2:sta. Järjestys on 2, 3, …, 10, J, Q, K, A. Jaon **tasoarvo** on pelinviejäjoukkueen taso. Ensimmäisessä jaossa se on aloitustaso.
- Vuoro kiertää kuten muissakin tämän sovelluksen peleissä (paikasta p paikkaan p+1). Lähteen "oikealla oleva pelaaja" = seuraava paikka. **[oletus]**

## Jako ja valtin ilmoittaminen
- Jokainen saa 25 korttia, 8 korttia jää pohjaksi (kitty) nurin.
- Valtti määrätään näyttämällä: yksi tasoarvon kortti (sen maasta tulee valtti), kaksi samanlaista tasoarvon korttia, tai kaksi samanväristä jokeria (ei valttimaata, NT). Yksittäinen jokeri ei kelpaa.
- Ylitys: pari ylittää yksittäisen. Parin ylittää vain jokeripari. Jokeriparia ei voi ylittää. Pelaaja, jonka oma yksittäinen ilmoitus on voimassa, ei voi vaihtaa maata omalla parillaan. Parin saa näyttää myös ilman aiempaa ilmoitusta, ja joukkuetoverin yksittäisen saa ylittää.
- Oikeassa pelissä ilmoitetaan jaon aikana. Verkossa kaikki kortit jaetaan ensin ja sitten ilmoitetaan vuorotellen jakajasta seuraavasta alkaen: ilmoita tai passaa. Kierros päättyy, kun kolme muuta on passannut viimeisen ilmoituksen jälkeen, tai kaikki neljä ilman ilmoitusta. Myöhemmissä jaoissa ilmoittaminen alkaa jaon aloittajasta. **[oletus]**
- Kukaan ei ilmoita: ensimmäisessä jaossa kortit jaetaan uudelleen. Myöhemmissä jaoissa pohjakortteja käännetään yksi kerrallaan: ensimmäinen tasoarvon kortti määrää valttimaan ja kääntäminen loppuu. Jos sellaista ei ole, valtti on suurimman käännetyn kortin maa (jokereita ei lasketa, ässä suurin, tasatilanteessa ensin käännetty). Jos kaikki olisivat jokereita, NT.

## Aloittaja ja pohja
- Ensimmäisessä jaossa aloittaja on se, jonka ilmoitus jäi voimaan, ja hänen joukkueensa on pelinviejä.
- Myöhemmin: pelinviejien säilyttäessä vuoronsa aloittaja on edellisen aloittajan pari, muuten edellisestä aloittajasta seuraava paikka.
- Aloittaja ottaa pohjan 8 korttia käteensä, hautaa 8 korttia nurin ja aloittaa ensimmäisen tikin. Hautaamista ei ole rajoitettu. Haudatut kortit näkee vain aloittaja, kunnes jako on pelattu.

## Korttien järjestys
- Valtti on oma maansa. Siihen kuuluvat jokerit, kaikki tasoarvon kortit ja valttimaan kortit. Tasoarvon kortti ei kuulu painettuun maahansa.
- Suurimmasta pienimpään: punainen jokeri, musta jokeri, valttimaan tasoarvo, muiden maiden tasoarvot (keskenään yhtä suuria), valttimaan muut kortit A…2.
- NT: valtteja ovat vain jokerit ja tasoarvon kortit (kaikki tasoarvot yhtä suuria).
- Muut maat: A…2 ilman tasoarvoa.

## Aloituslyönnit
- **Yksittäinen** kortti.
- **Pari**: kaksi täsmälleen samaa korttia. ♥9 ja ♣9 eivät ole pari.
- **Traktori**: vähintään kaksi peräkkäistä paria samassa maassa (valtti lasketaan yhdeksi maaksi). Peräkkäisyys lasketaan yllä olevasta järjestyksestä ilman tasoarvoa: tasolla 4 parit 33-55 ovat traktori. Valttimaan ässä ja muun maan tasoarvo ovat peräkkäisiä, samoin muun maan tasoarvo ja valttimaan tasoarvo, valttimaan tasoarvo ja musta jokeri sekä musta ja punainen jokeri. Kaksi yhtä suurta paria (kahden muun maan tasoarvot) eivät ole peräkkäisiä. NT:ssä tasoarvo ja musta jokeri ovat peräkkäisiä.
- **Yhdistelmä** (heitto): useita yksittäisiä ja pareja samasta maasta, kun kukaan muu ei pysty voittamaan yhtäkään osaa. Jos jokin osa on voitettavissa, aloittajan on lyötävä vain se osa ja muut kortit palaavat käteen. Jokaisesta palautetusta kortista siirtyy 10 pistettä vastapuolelle. Pelaajan, joka pystyy voittamaan osan, on voitettava se.
  - Jos useampi osa on voitettavissa, lyödään pienin: ensin yksittäiset, sitten parit. Jos usea pelaaja voi voittaa, velvollisuus on ensimmäisellä vuorojärjestyksessä. **[oletus]**
  - Voittaminen tarkoittaa tässä voittamista samassa maassa: valtilla lyöminen ei estä heittoa. Yhdistelmään kuuluva traktori lasketaan erillisinä pareina. **[oletus]**

## Seuraaminen
Kaikki lyövät yhtä monta korttia kuin aloittaja.
- Aloitettua maata on seurattava niin pitkälle kuin riittää. Puuttuvat korvataan millä tahansa korteilla.
- Pariin on vastattava saman maan parilla, jos sellainen on. Muuten kahdella saman maan kortilla.
- Traktoriin on lyötävä niin monta saman maan paria kuin on ja tarvitaan. Niiden ei tarvitse olla peräkkäisiä, eikä traktoria ole pakko lyödä. Loput saman maan yksittäisinä, sitten mitä tahansa.
- Yhdistelmässä on lyötävä vähintään yhtä monta saman maan paria kuin aloituksessa, jos ne ovat kädessä.
- Asetus `mustFollowTractor`: traktoriin on vastattava samanpituisella tai pisimmällä mahdollisella traktorilla ennen muita pareja. Yleinen talon sääntö, ei Pagatin perussääntö. Oletus pois.

## Tikin voittaja
- Yksittäinen: suurin aloitetun maan kortti, tai suurin valtti, jos valtti on lyöty.
- Pari: suurin samanlainen pari aloitetussa maassa, tai suurin valttipari pelaajalta, jolta maa puuttuu. Kaksi erilaista korttia ei voita koskaan.
- Traktori: suurin samanpituinen traktori aloitetussa maassa, tai suurin samanpituinen valttitraktori. Irralliset parit eivät voita.
- Yhdistelmä: aloittaja voittaa, ellei pelaaja, jolta maa puuttuu, lyö pelkkiä valtteja, joissa on vähintään yhtä monta paria kuin aloituksessa. Näistä voittaa suurin valttipari, tai suurin valtti, jos aloituksessa ei ollut pareja.
- Yhtä suurista voittaa ensin lyöty. Voittaja aloittaa seuraavan tikin.

## Pisteet ja tasot
- Lasketaan vain puolustajien (ei-pelinviejien) tikeistään saamat pisteet.
- Jos puolustajat voittavat viimeisen tikin, he saavat myös haudattujen korttien pisteet kerrottuna. Kerroin on 2, jos tikki alkoi yhdellä kortilla, muuten 2 × aloituksen korttimäärä (pari 4, neljän kortin traktori 8). Jos pelinviejät voittavat sen, haudatuista ei tule pisteitä.
- Heiton rangaistuspisteet lisätään tai vähennetään puolustajien pisteistä. Alle nollan tulos käsitellään nollana.

| Puolustajien pisteet | Tulos |
|---|---|
| 0 | pelinviejät +3 tasoa |
| 5–35 | pelinviejät +2 |
| 40–75 | pelinviejät +1 |
| 80–115 | puolustajista tulee pelinviejiä, ei tasonnousua |
| 120–155 | puolustajista pelinviejiä, +1 |
| 160–195 | puolustajista pelinviejiä, +2 |
| 200–235 | puolustajista pelinviejiä, +3, ja siitä +1 jokaista 40 pistettä kohti |

- Ottelun voittaa joukkue, jonka taso nousee lopputason (oletus A) yli.
- Pakolliset tasot: nousu pysähtyy ensimmäiseen pakolliseen tasoon, jonka se ylittäisi. Siitä pääsee eteenpäin seuraavalla nousulla, vaikka joukkue olisi ollut siinä jaossa puolustaja. **[oletus]**

## Muunnelma-avaimet
| Avain | Arvot | Oletus |
|---|---|---|
| `matchMode` | `levels` (tasot loppuun) / `single` (yksi jako: puolustajat voittavat 80 pisteellä) | `levels` |
| `startLevel` | 2–14 (14 = A) | 2 |
| `endLevel` | 2–14 (14 = A), vähintään `startLevel` | 14 |
| `mandatoryLevels` | `none` / `tenKingAce` (10, K ja A on pelattava: nousu pysähtyy niihin) | `none` |
| `mustFollowTractor` | kyllä / ei | ei |

Esiasetukset: Perinteinen (2–A), Lyhyt (7–A: `startLevel` 7), Yksi jako (`matchMode` single).

Ei toteutettu: kolme pakkaa, kuusi pelaajaa, Zhao Pengyou (etsi ystävä), pohjan vaihtaminen (chao dipi), jätkän koukku.

## Sovelluksen valinnat
- `pileInspect` oletus **päällä**: käynnissä olevan tikin kortit ovat julkisia. Voitetut tikit ja pohja ovat nurin.
- Jakojen välissä uuden jaon aloittaja jatkaa siirrolla "Seuraava jako", jotta tulos ehtii näkyä.
