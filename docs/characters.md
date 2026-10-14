# Hahmot ja tyyliopas (vaihe 4.1)

## Valintaperusteet
- Kuollut yli 70 vuotta sitten (ei henkilö- tai kuvaoikeusongelmia; teokset vapaita).
- Laajalti tunnettu Suomessa, tunnistettava 1–2 attribuutista (hattu, tukka, soitin…).
- Ei sotien, diktatuurien, uskonnon tai kansanmurhien kautta määrittyviä henkilöitä; ei
  poliittisesti jakavia kansallisia symboleja. **Mannerheim on mukana käyttäjän päätöksellä
  (14.10.2026)** (kuollut 1951 → oikeudellisesti sallittu, mutta poliittisesti latautunut). Hahmo on
  kevyt karikatyyri (valkoinen virkalakki, viikset, kultaiset olkalaatat) ilman sotaisaa tai
  poliittista sisältöä; **sävy kannattaa tarkistaa ennen julkaisua** (App Store -arviointi, yleisö).
- Huumori kohdistuu hahmon tunnettuun piirteeseen, ei etnisyyteen, sukupuoleen tai kehoon.
- Tasapaino: vähintään kolmannes naisia, mukana suomalaisia.

## Hahmolista (id = `avatarId`, pysyvä)
| id | Nimi | Kuoli | Tunnistepiirteet | Pääväri | Idle | Voitto | "Paskahousu"/häviö |
|---|---|---|---|---|---|---|---|
| napoleon | Napoleon | 1821 | kaksikolkkahattu, käsi takin sisällä | #1F4E9C | koputtaa hattua | osoittaa kartalle | hattu valahtaa silmille |
| kleopatra | Kleopatra | 30 eaa. | otsatukka, kultainen käärmediadeemi | #B8860B | viuhkoo palmunlehteä | heittää kultakolikon | meikki valuu |
| sibelius | Sibelius | 1957* | kalju, korkea kaulus, kahvikuppi | #2E7D6B | heiluttaa tahtipuikkoa | joutsenet lentävät | kuppi kaatuu |
| einstein | Einstein | 1955* | pörrötukka, viikset, liitutaulu | #7A4FB5 | raapii päätään | E=mc² kuplana | kieli ulos |
| da-vinci | Da Vinci | 1519 | pitkä parta, baretti, sivellin | #C0562B | luonnostelee | Mona Lisa vinkkaa | mustetahra naamalle |
| mozart | Mozart | 1791 | valkoinen peruukki, punainen frakki | #B03A6B | rummuttaa sormilla | trilli + kumarrus | peruukki lentää |
| curie | Marie Curie | 1934 | nuttura, laboratoriotakki, hehkuva koeputki | #3A8F9E | ravistaa koeputkea | putki hehkuu vihreänä | savupilvi |
| canth | Minna Canth | 1897 | korkea kaulus, silmälasit, kynä | #6B4E9C | kirjoittaa | lyö kirjan kiinni | mustepullo kaatuu |
| kivi | Aleksis Kivi | 1872 | viikset, harmaa takki, kirja "Seitsemän veljestä" | #5C6B2E | lukee | heittää lakin ilmaan | "Ei, ei, ei!" |
| shakespeare | Shakespeare | 1616 | kalju päälaki, röyhelökaulus, sulkakynä | #8C2F39 | pyörittää kalloa | kumarrus | "Olla vai ei…" -huokaus |
| tesla | Nikola Tesla | 1943 | jakaus, viikset, kipinät | #2F5D8C | kipinä sormissa | salama | hiukset pystyyn |
| elisabet | Elisabet I | 1603 | röyhelökaulus, punainen kihara tukka, kruunu | #A3342B | viuhka | valtikka ylös | kruunu vinoon |
| mannerheim | Mannerheim | 1951 | valkoinen virkalakki, valkoiset viikset, kultaiset olkalaatat | #4A5D6B | oikaisee lakin lippaa | kunnioittava tervehdys (sormet lippaan) | lakki valahtaa silmille, viikset värähtävät |

\* Sibelius ja Einstein ovat kuolleet alle 70 v sitten (2026: 69 ja 71 v). Hahmo on karikatyyri
eikä käytä valokuvia tai teoksia, mutta **Sibeliuksen nimen/kuvan kaupallinen käyttö kannattaa
tarkistaa** ennen julkaisua (avoin kysymys). Einstein-nimen kaupallisia oikeuksia on hallinnoinut
GreenLight; sama varaus.

## Tyyliopas
- **Tyyli:** litteä 2D-vektori, paksut (3–4 pt @ 128 px) tummat ääriviivat, iso pää / pieni
  vartalo (rintakuva), 2–3 sävyä per pinta, ei liukuvärejä hahmossa. Lämmin, leikkisä, ei ilkeä.
- **Kehys:** pyöreä avatar, pääväri taustana (taulukko), hahmo rajattu rintakuvaksi.
  Toimii 28 px:stä (lobby) 128 px:iin (tulosikkuna) → tunnistepiirre luettava 28 px:ssä.
- **Paletti:** taustat taulukon pääväreistä; iho #F2C9A0 / #D9A27A / #A86F4C; ääriviiva #1E1B18;
  huopa #1F6B3A (pöytä), kultaiset korostukset #E0B23A.
- **Reaktiot koodina (toteutettu):** voitto ja häviö ovat hahmokohtaisia: liiketyyppi (spin = pomppu+pyörähdys,
  hop = pomppu, shake = tärinä, bow = kumarrus, rise = nytkähdys ja rekvisiitta lentää ylös) + lyhyt rekvisiittakupla
  avatarin päällä (emoji tai teksti). Idle on kaikille yhteinen hento keinunta; tuntematon/puuttuva id -> yleinen
  reaktio (voitto spin, häviö shake, ei kuplaa). Reduce Motion / `prefers-reduced-motion`: ei liikettä, kupla näkyy
  staattisena ja häipyy. Lähteet: iOS `CharacterReactions.swift`, web `CHARACTER_REACTIONS` (`game/reactions.ts`);
  testi vertaa taulukoita keskenään ja protokollan `AVATAR_IDS`:ään. Tekstikuplat: iOS String Catalog fi + en,
  web vain suomeksi (webissä ei ole i18n:ää).

  | id | Voitto (liike + kupla) | Häviö (liike + kupla) |
  |---|---|---|
  | napoleon | hop 🗺️ | bow 🎩 |
  | kleopatra | hop 🪙 | shake 💦 |
  | sibelius | rise 🦢🦢 | bow ☕ |
  | einstein | hop "E=mc²" | shake 😛 |
  | da-vinci | bow 🖼️ | shake 🖌️ |
  | mozart | bow 🎼 | rise 💨 (peruukki lentää) |
  | canth | hop 📕 | shake 🧴 |
  | curie | hop 🧪 | shake 🌫️ |
  | elisabet | hop ⚜️ | bow 👑 |
  | kivi | rise 🧢 | shake "Ei, ei, ei!" / "No, no, no!" |
  | shakespeare | bow 🎭 | bow "Olla vai ei…" / "To be or not to be…" |
  | tesla | spin ⚡ | shake ✨ |
  | mannerheim | bow 🫡 | shake 😳 |

  Rive/Lottie-animaatiot (oikeat hahmokohtaiset idle-liikkeet) jäävät myöhemmäksi.
- **Tiedostot:** `assets/avatars/<id>.svg` (viewBox 0 0 128 128). Animaatiot myöhemmin
  (Rive/Lottie tai SwiftUI-transformit); ensimmäinen versio staattinen + reaktiot
  koodina (pomppu, pyörähdys, tärinä).
- **Kortit:** `assets/cards/` — ranskalainen pakka, selkeät isot indeksit, 4 väriä valinnainen
  (♠ musta, ♥ punainen, ♦ sininen, ♣ vihreä), selkäpuoli vihreä/kultainen ruutukuvio.
  Kuvakortit (J/Q/K) yksinkertaistettuina vektoreina. **Suomalaiset indeksit** (asetus):
  A→1, K→13, Q→12, J→11 (kulmaindeksi), kuvat ennallaan.
