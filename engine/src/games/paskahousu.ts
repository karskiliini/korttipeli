// Paskahousu – suomalainen häviäjäpeli: kortit pitää päästä eroon, viimeinen kortillinen häviää.
// Pelaajia 2–8 (suositus 3–6), 52 kortin pakka. Sääntödokumentti: rules/paskahousu.md.
//
// Tulkinnat:
// - Arvojärjestys 3 < … < K < A; kakkonen on erikoinen. Pinoon lyödään vähintään yhtä suuri kortti.
// - Aloittaja (käyttäjä 14.10.): peli alkaa pelaajalta, jolla on punainen kakkonen (hertta/ruutu 2). Jos
//   useammalla, voittaa ensimmäinen jakajasta myötäpäivään laskien. Jos kenelläkään ei ole punaista kakkosta,
//   sama punaisella kolmosella, sitten nelosella jne. (arvojärjestys 2, 3 … K, A). TULKINNAT: "kädessä" =
//   pelaajan käsikortit jaon jälkeen (ruotsalaisessa tilassa vain käsi, ei pöytä- eikä piilokortteja; jos
//   vaihtovaihe on käytössä, vaihdon jälkeinen käsi). Moottorilla ei ole jakajaa: jakaja on viimeinen paikka
//   (jako alkaa paikasta 1), joten "jakajasta myötäpäivään" = paikkajärjestys 1, 2, … Jos kädessä ei ole yhtään
//   punaista korttia (vain 2 pelaajaa, harvinaista), käytetään samaa arvojärjestystä mustilla korteilla
//   (risti ennen pataa). Kahdella pakalla sama sääntö; samalla paikalla ruutu ja hertta: hertta kelpaa
//   ensin (ei merkitystä, kortti vain ilmoitetaan). Aloittajan valintaperuste on julkinen tapahtuma
//   starter { player, card } (aloituskortti paljastetaan kaikille, myös valepaskassa), joka lähetetään
//   pelin ensimmäisen siirron tapahtumien kärjessä (vaihtovaiheessa viimeisen ready-siirron yhteydessä);
//   näkymän starter-kenttä kertoo saman. Sääntö ei vaadi aloituskortin lyömistä, joten aloittaja saa
//   lyödä minkä tahansa kortin (ei vaadita).
// - Poistopakka (käyttäjä 14.10.): kaadetut kortit menevät kuvapuoli alas poistoon, jota ei voi katsoa
//   pelin aikana: näkymä näyttää poistosta vain korttimäärän (cards [] kaikille ja katsojalle).
//   burn-tapahtuma kertoo vain määrän; pinon kortit olivat jo julkisia (paitsi valepaskassa, jossa pino on
//   kuvapuoli alas eikä niitä paljasteta). allCards sisältää poistetut (korttien säilyvyys).
// - Siirrot: play (yksi tai useampi samanarvoinen kortti), tryDeck (pakan päällimmäinen paljastetaan;
//   käy -> lyödään, muuten kortti ja pino nostetaan käteen) ja pickUp (nosta pino).
//   tryDeck on sallittu vain, jos kädessä ei ole yhtään sopivaa korttia ja pakkaa on jäljellä.
//   pickUp on aina sallittu, kun pinossa on kortteja (myös vapaaehtoisesti).
// - Käsi täydennetään handSize:en jokaisen pelatun kortin/kaadon jälkeen, kunnes pakka loppuu.
// - 10 kaataa, kun päällä on 3–9 (hardTwo=false: myös kakkonen, koska se on tällöin pienin kortti,
//   eli 10 kaataa 2–9; aceIsHigh14: 10 kaataa minkä tahansa kortin). Ässä kaataa, kun
//   päällä on kuvakortti J/Q/K (aceIsHigh14: ässä on tavallinen ylin kortti, arvo 14). Ässä ja 10
//   voi muuten pelata normaalin vähintään-yhtä-suuri-säännön mukaan (esim. ässä 3–9:n päälle ei kaada).
//   Kaadossa pino ja kaataja poistetaan ("Poistetut") ja kaataja jatkaa.
// - 10 (ja ässä, jos ei aceIsHigh14) tyhjään pöytään ei kaada: se jää pinoon ja seuraavan pelaajan
//   ainoa siirto on nostaa se (hän menettää vuoronsa, nosto päättää vuoron).
// - hardTwo (oletus): kakkonen käy minkä tahansa päälle paitsi elävän 10:n tai ässän (sääntödokumentin
//   "paitsi 10/A"; kaatajakorttien päälle ei lyödä kakkosta) ja sen päälle voi lyödä vain toisen kakkosen.
//   anyOnTwo: kakkosen päälle saa lyödä mitä tahansa (kakkonen on "nollaaja"). Ilman hardTwo:ta
//   kakkonen on tavallinen pienin kortti (arvo 2) eikä sillä ole erityisvoimia.
// - multiCardMaxRank: useita samanarvoisia kortteja saa lyödä kerralla, jos kortin arvo (3–13, ässä 14,
//   kakkonen 15) on enintään tämä; 15 = ei rajaa. Kaikki suitit-yhdistelmät ovat erillisiä siirtoja.
// - minRankForFaceCards: kuvakortin (J/Q/K) saa lyödä vain päälle, jonka arvo on vähintään tämä
//   (tyhjään pöytään saa aina). 3 = ei rajoitusta.
// - fourOfKindBurns: jos pinon neljä päällimmäistä korttia ovat samanarvoiset, pino poistetaan ja
//   viimeisen lyöjä jatkaa.
// - Peli päättyy, kun vain yksi pelaaja on vielä kortillinen: hän on paskahousu (losers), muut voittajia
//   (winners = tyhjäksi pääsyn järjestys). Tyhjäksi päässeet ohitetaan vuorossa.
// - faceDownTableCards (oletus pois, ruotsalainen "Shithead"): jaossa kullekin 3 piilokorttia (kuvapuoli
//   alas), niiden "päälle" 3 pöytäkorttia (kuvapuoli ylös, näkyvät kaikille) ja käsi (handSize).
//   Kun nostopakka ja käsi ovat tyhjät, pelataan pöytäkortit (siirto playTable { card }), ja kun ne
//   on pelattu, piilokortit sokkona (siirto playHidden { slot } – vain indeksi 0–2, kortti ei paljastu
//   ennen lyöntiä). Sopimaton piilokortti paljastetaan ja nostetaan käteen yhdessä pinon kanssa.
//   Pinon nosto (pickUp) tuo kortit käteen, jolloin käsi pelataan tyhjäksi ennen pöytä-/piilokortteja.
//   Pelaaja on "ulkona" vasta kun käsi, pakka, pöytä- ja piilokortit ovat kaikki loppu.
//   Käyttäjän säännöt 14.10. (ruotsalainen = espanjalainen):
//   1) Piilokortit pelataan aina yksitellen (playHidden { slot }).
//   2) Avoimia pöytäkortteja saa lyödä useita samanarvoisia kerralla kuten kädestä (multiCardMaxRank-raja).
//      Moniliike on playTable { tableCards: [..] } (k >= 2, sortCards-järjestyksessä); yhden kortin
//      muoto playTable { card } säilyy ennallaan (tallennetut pelit toistuvat). Kovat kakkoset (hardTwo)
//      ja nollaavat kakkoset (anyOnTwo) lyödään pöydältä vain yksi kerrallaan. Ilman hardTwo/anyOnTwo
//      kakkonen on tavallinen kortti eikä rajoitusta ole. Kädestä kakkosia koskee vain multiCardMaxRank.
//   3) Kaatokortit lyödään yksi kerrallaan. TULKINTA: koskee ruotsalaisessa tilassa sekä kättä että
//      pöytäkortteja. "Kaatokortti" = 10 tai ässä SILLÄ HETKELLÄ kun se kaataa pinon (burnKind 'burn':
//      10 päällä 3–9 [hardTwo: ei 2:n päällä], aceIsHigh14: 10 kaikkea; ässä päällä J/Q/K) tai kun se on
//      tyhjään pöytään lyötynä kuollut kaatokortti (burnKind 'dead', ks. 4). 10 tavallisena lyöntinä
//      (esim. 10:n päälle, tai ässä 3–9:n päälle jossa ässä ei kaada) ei ole kaato, joten niitä saa
//      lyödä useita multiCardMaxRank-rajan mukaan. Peruspelissä (ei faceDownTableCards) rajoitusta ei ole.
//      Neljän samaa -kaato (fourOfKindBurns) ei ole "kaatokortti" tässä mielessä.
//   4) Tyhjään pöytään lyöty kaatokortti on kuollut pino (state.dead): seuraava pelaaja nostaa sen
//      (ainoa siirto pickUp) ja menettää vuoronsa. Pätee kaikille lähteille: käsi, pöytäkortti ja
//      sokkona käännetty piilokortti (reveal + deadPile).
//   Muut rajaukset: piilokortit ovat pelattavissa vasta kun kaikki pöytäkortit on pelattu (ei
//   paikkakohtaista peittoa); pöytäkorttien aloittaja valitaan vain jaetuista käsikorteista (ilman
//   vaihtovaihetta) tai vaihdon jälkeisistä käsistä.
//   Jako vie 6+handSize korttia/pelaaja, joten pelaajia saa olla enintään 4 (52 kortin pakka).
// - tableCardSwap (oletus päällä, vaikuttaa vain faceDownTableCards-tilassa): jaon jälkeen on vaihtovaihe
//   ennen pelin alkua. Engine tukee vain yhtä vuorossa olevaa pelaajaa, joten vaihtovaihe on vuorotellen:
//   paikasta 1 alkaen kukin pelaaja vaihtaa vuorollaan 0..n kertaa (siirto swap { cards: [käsikortti],
//   table: pöytäkortti } – cards-kenttä on käsikortti, jotta asiakkaat valitsevat sen kuten pelattavan kortin – käsikortti ja avoin pöytäkortti vaihtavat paikkaa, pöytäkortin paikka säilyy) ja
//   päättää vuoronsa siirrolla ready, jonka jälkeen hän ei enää vaihda. Kun kaikki ovat ready, peli
//   alkaa normaalisti; aloittaja lasketaan vaihdon jälkeisistä käsistä (pienin kortti kuten ennenkin).
//   Vaihdot ovat julkisia tapahtumia (swap): vaihtoon laitettu käsikortti päätyy avoimeksi pöytäkortiksi
//   ja pöytäkortti oli jo avoin, joten muuta piilotietoa ei paljastu; view ei näytä muiden käsiä.
// - bluffMode = "valepaska" (oletus "none"; ei yhdistettävissä faceDownTableCards-tilaan): kortit lyödään
//   pinoon kuvapuoli alaspäin ja lyöjä ilmoittaa arvon (siirto play { cards, claim }, claim = arvomerkki
//   A,2..9,T,J,Q,K). Lyötävät kortit ovat aina samanarvoisia (todellinen arvo), ilmoitus voi poiketa siitä;
//   kaikki kortit ilmoitetaan samaksi arvoksi. Ilmoituksen pitää olla laillinen normaalisääntöjen mukaan
//   suhteessa pinon edelliseen ilmoitettuun arvoon (pino pitää kirjaa ilmoituksista, state.claims), ja
//   useita kortteja saa lyödä multiCardMaxRank-rajan mukaan ILMOITETUN arvon perusteella.
//   Jokainen hyväksytty muu sääntö (kova kakkonen, kuvakorttien pohja, 10/A:n kaato ja kuollut pino,
//   neljä samaa) lasketaan ilmoitetuista arvoista. tryDeck-siirtoa ei ole (ilmoituksella saa aina lyödä
//   minkä tahansa kortin, joten "kokeile pakasta" on tarpeeton); pickUp säilyy.
//   Epäily (käyttäjän sääntö 14.10.: KAIKKI pelaajat voivat epäillä, ei vain seuraava). MALLI "vuoron
//   ulkopuolinen epäily": kun kuvapuoli alas -lyönti on tehty, epäilyikkuna on auki (state.lastPlay !== null)
//   kunnes seuraava pelaaja tekee oman siirtonsa (lyönti, nosto tai kaatoilmoituksen hyväksyntä). Ikkunan
//   aikana jokainen muu kortillinen pelaaja (ei ulkona olevat, ei lyöjä itse) voi tehdä challenge-siirron
//   ("Valetta!"); ensimmäinen epäily ratkaisee. activePlayers = [vuorossa oleva, ...muut epäilyoikeutetut]
//   (vuorossa oleva ensin, sitten paikkajärjestyksessä); turnPlayers = [vuorossa oleva] (vuoroaika, push ja
//   pakotettu aikakatkaisusiirto koskevat vain häntä). Vuoron ulkopuolisen pelaajan ainoa siirto on
//   challenge (epäilemättä jättäminen = ei tee mitään; accept ja pickUp ovat vain vuorossa olevan siirtoja).
//   Rinnakkaiset siirrot sarjallistaa palvelimen jono: myöhässä tullut epäily kohtaa jo muuttuneen tilan
//   (seq vanhentunut / ikkuna sulkeutunut) ja hylätään laittomana siirtona. Valinnan perustelu: engine ja
//   palvelin tukivat jo useaa aktiivista paikkaa (GameModule.activePlayers on lista, requireLegal ja
//   clientView tarkistavat jäsenyyden listassa, jono sarjallistaa), joten varamallia (epäilykierros) ei tarvittu.
//   Viimeisin lyönti paljastetaan (julkinen tapahtuma reveal { cards, claim, lie }, challenge-tapahtuman
//   outOfTurn kertoo, epäilikö vuoron ulkopuolinen): jos jokin kortti poikkeaa ilmoitetusta arvosta,
//   valehtelija nostaa koko pinon ja EPÄILIJÄ (kuka tahansa) aloittaa tyhjään pöytään. Muuten epäilijä nostaa
//   pinon; jos epäilijä oli vuorossa oleva, vuoro siirtyy hänen jälkeensä (kuten pickUp), mutta jos hän
//   epäili vuoron ulkopuolelta, vuoro säilyy alkuperäisellä seuraavalla pelaajalla (väärä epäily ei kuluta
//   hänen vuoroaan). Epäilemättä jättäminen = seuraava tekee mikä tahansa muu siirto (lyönti tai nosto),
//   jolloin edellisen lyönnin ilmoitus jää voimaan eikä sitä voi enää epäillä (kenelläkään).
//   Kaato ja epäily: ilmoitettu kaataja (10, ässä, neljä samaa) ei kaada heti, koska kaatajan jatkaessa
//   kukaan ei ehtisi epäillä. Pino jää paikalleen (state.burnPending) ja seuraavalla pelaajalla on vain kaksi
//   siirtoa: challenge tai accept. accept: pino poistetaan ("Poistetut", edelleen kuvapuoli alaspäin ja
//   piilossa) ja kaataja jatkaa; challenge: epäily ratkeaa kuten yllä (kaato ei toteudu, pino nostetaan).
//   Kaatoilmoituksen voi epäillä myös vuoron ulkopuolelta, mutta accept on vain seuraavan pelaajan siirto.
//   Automaattinen accept: jos kukaan ei epäile BURN_AUTO_ACCEPT_MS (4 s) kuluessa, palvelin pelaa accept-siirron
//   vuorossa olevan puolesta (GameModule.autoMove-vihje; moottori itse on aikaton). Aikaraja ei ole tilassa:
//   accept kulkee palvelimen jonon ja event login kautta tavallisena siirtona, joten replay on identtinen.
//   Aiempi epäily tai manuaalinen accept mitätöi ajastimen (tila muuttuu). Käsin tehtävä accept säilyy.
//   Tyhjään pöytään ilmoitettu 10/ässä on edelleen kuollut pino (julkinen ilmoitus), jonka kuka tahansa
//   muu (ikkunan aikana) voi epäillä. Viimeisen kortin lyönti ei vielä vie ulos (state.pendingOut): pelaaja merkitään ulos vasta kun
//   seuraava pelaaja ei epäile (tai epäily epäonnistuu); näin ulospääsy ei paljasta lyönnin todenperäisyyttä.
//   Jos lyöjä jää kiinni valheesta, hän nostaa pinon ja jatkaa pelaajana.
//   Piilotieto: view ei näytä pinon eikä poistettujen kortteja (cards [] ja count); play-tapahtuma kertoo vain
//   määrän ja ilmoitetun arvon. Kortit paljastuvat vain epäilyssä (reveal).
// - twoDecks (oletus pois): pakka on kaksi tavallista 52 kortin pakkaa (104 korttia), joten samat
//   kortit (esim. kaksi pata-seiskaa) voivat esiintyä useaan kertaan. Korttien käsittely on monijoukkomaista:
//   käsistä/pöydältä poistetaan lyödessä vain yksi kappale per valittu kortti, ja identtiset siirrot
//   (esim. kaksi samaa korttia, joista valitaan yksi) esiintyvät siirtolistassa vain kerran. Pöytäkortin
//   vaihto/lyönti koskee vain yhtä kahdesta samasta pöytäkortista. Neljän samanarvoisen kortin kaato
//   (fourOfKindBurns) tulkitaan "pinon neljä päällimmäistä korttia ovat samanarvoiset" (maalla ei ole
//   väliä), joten kaato tulee heti kun neljäs samanarvoinen on pinon päällä, vaikka samanarvoisia
//   olisi kahdella pakalla yhteensä 8; useamman kortin lyönti voi ohittaa rajan (esim. 3 + 2 samaa
//   = viisi päällimmäistä samaa) ja silloinkin pino kaatuu. Pääasiallinen käyttö: ruotsalainen muunnelma
//   yli 4 pelaajalla (jako vie 6+handSize korttia/pelaaja; kaksi pakkaa riittää 8 pelaajalle, kun
//   handSize on 5: 8*11 = 88 <= 104). Valepaskassa epäilyn mahdottomuusraja on 8 (ei 4) kahdella pakalla.
// - Pois jätetty: Paha Risti (kusihousun/valepaskan erikoissääntö, avoin kysymys).

import type { Card } from '../core/cards.ts';
import { RANK_CHARS, cardName, groupByRank, rankOf, removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import { requireLegal } from '../core/moves.ts';
import { ConfigError } from '../core/types.ts';
import type { Seed } from '../core/rng.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  PileView,
  PlayerIndex,
  PlayerView,
  Viewer,
} from '../core/types.ts';

export interface PaskahousuConfig {
  handSize: number;
  aceIsHigh14: boolean;
  hardTwo: boolean;
  anyOnTwo: boolean;
  multiCardMaxRank: number;
  minRankForFaceCards: number;
  fourOfKindBurns: boolean;
  faceDownTableCards: boolean;
  tableCardSwap: boolean;
  bluffMode: 'none' | 'valepaska';
  twoDecks: boolean;
}

export interface PaskahousuState extends BaseState<PaskahousuConfig> {
  hands: Card[][];
  /** Nostopakka, päällimmäinen = viimeinen. */
  deck: Card[];
  /** Pelipino, päällimmäinen = viimeinen. */
  pile: Card[];
  /** Kaadetut kortit. */
  removed: Card[];
  current: PlayerIndex;
  /** Tyhjäksi päässeet. */
  out: boolean[];
  /** Tyhjäksi pääsyn järjestys. */
  finishOrder: PlayerIndex[];
  /** Pinon päällä on tyhjään pöytään lyöty 10/ässä: seuraavan on nostettava pino. */
  dead: boolean;
  /** Pöytäkortit (kuvapuoli ylös) paikoittain, 3 paikkaa/pelaaja; null = pelattu. Tyhjä lista ilman muunnelmaa. */
  tableUp: (Card | null)[][];
  /** Piilokortit (kuvapuoli alas) paikoittain; null = pelattu/nostettu. Tyhjä lista ilman muunnelmaa. */
  hidden: (Card | null)[][];
  /** Vaihtovaihe käynnissä (ennen pelin alkua); current = vaihtovuorossa oleva. */
  swapping: boolean;
  /** Pelaaja on ilmoittanut valmiiksi vaihtovaiheessa. */
  swapReady: boolean[];
  /** bluffMode: pinon korttien ilmoitetut arvot (1–13), rinnakkain pile-listan kanssa. Tyhjä ilman muunnelmaa. */
  claims: number[];
  /** bluffMode: viimeisin kuvapuoli alas lyönti (epäiltävissä): lyöjä ja korttien määrä pinon päällä. */
  lastPlay: { player: PlayerIndex; count: number } | null;
  /** bluffMode: ilmoitettu kaataja odottaa epäilyä (current = epäilijä; siirrot challenge/accept). */
  burnPending: boolean;
  /** bluffMode: käden tyhjentänyt pelaaja, joka merkitään ulos vasta kun epäilyn mahdollisuus on ohi. */
  pendingOut: PlayerIndex | null;
  /** Aloittaja ja aloituskortti (julkinen); null ennen vaihtovaiheen päättymistä. */
  starter: { player: PlayerIndex; card: Card } | null;
  /** Starter-tapahtuma on jo lähetetty. */
  starterAnnounced: boolean;
}

export type PaskahousuMove =
  | { type: 'play'; cards: Card[]; claim?: string }
  | { type: 'playTable'; card: Card }
  | { type: 'playTable'; tableCards: Card[] }
  | { type: 'playHidden'; slot: number }
  | { type: 'swap'; cards: [Card]; table: Card }
  | { type: 'ready' }
  | { type: 'tryDeck' }
  | { type: 'pickUp' }
  | { type: 'challenge' }
  | { type: 'accept' };

export interface PaskahousuView extends BaseView {
  current: PlayerIndex;
  /** Pinon päällä on kaatamaton 10/ässä, joka pitää nostaa. */
  dead: boolean;
  /** Pöytäkorttien vaihtovaihe käynnissä. */
  swapping: boolean;
  /** bluffMode: valepaska käytössä. */
  bluff: boolean;
  /** bluffMode: pinon päällimmäinen ilmoitettu arvo (A,2..9,T,J,Q,K) tai null. */
  claimed: string | null;
  /** bluffMode: viimeksi lyötyjen (kuvapuoli alas) korttien määrä. */
  claimedCount: number;
  /** Aloittaja ja aloituskortti (paljastettu kaikille) tai null, jos aloittajaa ei ole vielä valittu. */
  starter: { player: PlayerIndex; card: Card } | null;
}

export const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    handSize: {
      type: 'integer',
      title: 'Kädessä kortteja',
      description: 'Käsi täydennetään tähän määrään niin kauan kuin pakkaa riittää.',
      default: 5,
      enum: [5, 6],
      enumTitles: ['5 korttia', '6 korttia'],
    },
    aceIsHigh14: {
      type: 'boolean',
      title: 'Ässä ylin (ei kaada)',
      description: 'Ässä on tavallinen ylin kortti; 10 kaataa minkä tahansa kortin.',
      default: false,
    },
    hardTwo: {
      type: 'boolean',
      title: 'Kova kakkonen',
      description: 'Kakkonen käy minkä päälle tahansa; sen päälle vain toinen kakkonen. Muuten kakkonen on pienin kortti.',
      default: true,
    },
    anyOnTwo: {
      type: 'boolean',
      title: 'Kakkosen päälle mikä tahansa',
      description: 'Kova kakkonen ei estä muita kortteja: sen päälle saa lyödä mitä tahansa.',
      default: false,
    },
    multiCardMaxRank: {
      type: 'integer',
      title: 'Useat kortit enintään arvoon',
      description: 'Samanarvoisia kortteja saa lyödä kerralla, jos arvo on enintään tämä (J=11, Q=12, K=13, A=14, 15 = ei rajaa).',
      default: 7,
      minimum: 3,
      maximum: 15,
    },
    minRankForFaceCards: {
      type: 'integer',
      title: 'Kuvakortin vähimmäispohja',
      description: 'Kuvakortin saa lyödä vain vähintään tämänarvoisen kortin päälle (3 = ei rajoitusta).',
      default: 3,
      minimum: 3,
      maximum: 10,
    },
    fourOfKindBurns: {
      type: 'boolean',
      title: 'Neljä samaa kaataa',
      description: 'Neljä samanarvoista korttia peräkkäin pinon päällä poistaa pinon.',
      default: false,
    },
    faceDownTableCards: {
      type: 'boolean',
      title: 'Pöytä- ja piilokortit',
      description: 'Ruotsalainen tapa: jaossa kolme piilokorttia ja kolme avointa pöytäkorttia; ne pelataan käden ja pakan jälkeen (piilokortit sokkona yksitellen; avoimia pöytäkortteja saa lyödä useita samanarvoisia, kaatokortit ja kakkoset yksitellen). Enintään 4 pelaajaa, yli sen tarvitaan kaksi pakkaa.',
      default: false,
    },
    tableCardSwap: {
      type: 'boolean',
      title: 'Pöytäkorttien vaihto ennen alkua',
      description: 'Ruotsalaisen tavan vakiosääntö: jaon jälkeen kukin pelaaja saa vaihtaa käsikortteja avoimiin pöytäkortteihinsa ennen kuin peli alkaa. Vaikuttaa vain, kun pöytä- ja piilokortit ovat päällä.',
      default: true,
    },
    bluffMode: {
      type: 'string',
      title: 'Valepaska',
      description: 'Kortit lyödään kuvapuoli alas ja arvo ilmoitetaan; kuka tahansa muu pelaaja saa epäillä ("Valetta!") kunnes seuraava on siirtänyt. Valehtelija tai väärin epäillyt nostaa pinon. Ei yhdisty pöytä- ja piilokortteihin.',
      default: 'none',
      enum: ['none', 'valepaska'],
      enumTitles: ['Ei', 'Valepaska'],
    },
    twoDecks: {
      type: 'boolean',
      title: 'Kaksi pakkaa',
      description: 'Kaksi korttipakkaa (104 korttia); tarvitaan ruotsalaiseen tapaan yli 4 pelaajalla.',
      default: false,
    },
  },
};

export const presets: ConfigPreset<PaskahousuConfig>[] = [
  { id: 'perinteinen', name: 'Perinteinen', config: {} },
  { id: 'kuusi-korttia', name: 'Kuusi korttia, ässä ylin', config: { handSize: 6, aceIsHigh14: true } },
  { id: 'neloset', name: 'Neljä samaa kaataa', config: { fourOfKindBurns: true, multiCardMaxRank: 15 } },
  { id: 'ruotsalainen', name: 'Ruotsalainen', config: { faceDownTableCards: true } },
  { id: 'ruotsalainen-2-pakkaa', name: 'Ruotsalainen (2 pakkaa)', config: { faceDownTableCards: true, twoDecks: true } },
  { id: 'valepaska', name: 'Valepaska', config: { bluffMode: 'valepaska' } },
];

// ---------- Apufunktiot ----------

/** Käden/aloituksen järjestys: 3 … K, A, 2. */
function rankHandValue(r: number): number {
  return r === 1 ? 14 : r === 2 ? 15 : r;
}

function handValue(c: Card): number {
  return rankHandValue(rankOf(c));
}

function sortHand(cards: readonly Card[]): Card[] {
  return sortCards(cards, handValue);
}

/** Pinon päällimmäinen (bluffModessa ilmoitettu) arvo 1–13 tai null, jos pino on tyhjä. */
function topRank(s: Pick<PaskahousuState, 'config' | 'pile' | 'claims'>): number | null {
  if (s.config.bluffMode === 'valepaska') return s.claims.length === 0 ? null : s.claims[s.claims.length - 1];
  return s.pile.length === 0 ? null : rankOf(s.pile[s.pile.length - 1]);
}

/** Voiko tämän arvoisen kortin (tai ilmoituksen) lyödä pinon päälle, kun päällimmäinen arvo on `top`. */
function canPlayRank(cfg: PaskahousuConfig, top: number | null, dead: boolean, rank: number): boolean {
  if (dead) return false;
  if (top === null) return true;
  const topR = top;
  if (topR === 2 && cfg.hardTwo) return rank === 2 || cfg.anyOnTwo;
  // Kova kakkonen käy kaiken päälle paitsi 10:n ja ässän (kaatajakortit).
  if (rank === 2) return cfg.hardTwo ? topR !== 10 && topR !== 1 : topR === 2;
  if (rank === 10 && cfg.aceIsHigh14) return true;
  const v = rank === 1 ? 14 : rank;
  const tv = topR === 1 ? 14 : topR;
  if (v < tv) return false;
  if (rank >= 11 && rank <= 13 && tv < cfg.minRankForFaceCards) return false;
  return true;
}

/** Kaataako `rank` tämän päälle (burn), onko se kuollut pino (tyhjään pöytään kaataja) vai ei kumpaakaan. */
function burnKind(cfg: PaskahousuConfig, topBefore: number | null, rank: number): 'dead' | 'burn' | null {
  const burnerAce = rank === 1 && !cfg.aceIsHigh14;
  if (topBefore === null) return rank === 10 || burnerAce ? 'dead' : null;
  const tv = topBefore === 1 ? 14 : topBefore;
  if (rank === 10 && (cfg.aceIsHigh14 || (cfg.hardTwo ? topBefore !== 2 && tv >= 3 && tv <= 9 : tv >= 2 && tv <= 9))) return 'burn';
  if (burnerAce && topBefore >= 11 && topBefore <= 13) return 'burn';
  return null;
}

function multiAllowed(cfg: PaskahousuConfig, rank: number): boolean {
  const v = rank === 1 ? 14 : rank === 2 ? 15 : rank;
  return v <= cfg.multiCardMaxRank;
}

/** Kaikki k-kokoiset osajoukot (järjestys säilyy); identtiset osajoukot (kaksi pakkaa) vain kerran. */
function combinations(items: readonly Card[], k: number): Card[][] {
  const out: Card[][] = [];
  const seen = new Set<string>();
  const walk = (start: number, acc: Card[]): void => {
    if (acc.length === k) {
      const key = acc.join(',');
      if (!seen.has(key)) {
        seen.add(key);
        out.push([...acc]);
      }
      return;
    }
    for (let i = start; i < items.length; i++) {
      acc.push(items[i]);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}

/**
 * Aloittaja: punaisen kakkosen haltija (paikkajärjestys), muuten punainen kolmonen, nelonen jne.
 * (arvojärjestys 2, 3 … K, A). Ilman punaisia kortteja samalla tavalla mustilla.
 */
export function findStarter(hands: readonly (readonly Card[])[]): { player: PlayerIndex; card: Card } {
  const order = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1];
  for (const suits of [['H', 'D'], ['C', 'S']]) {
    for (const rank of order) {
      for (let p = 0; p < hands.length; p++) {
        for (const suit of suits) {
          const card = hands[p].find((c) => rankOf(c) === rank && suitOf(c) === suit);
          if (card !== undefined) return { player: p, card };
        }
      }
    }
  }
  return { player: 0, card: hands[0][0] };
}

function nextActive(s: PaskahousuState, from: PlayerIndex): PlayerIndex {
  for (let i = 1; i <= s.numPlayers; i++) {
    const p = (from + i) % s.numPlayers;
    if (!s.out[p]) return p;
  }
  return from;
}

const TABLE_SLOTS = 3;

/** Poistaa taulukosta (paikat) vain yhden kappaleen korttia; `replacement` tilalle (null = pelattu). */
function replaceSlot(slots: (Card | null)[], card: Card, replacement: Card | null): (Card | null)[] {
  const i = slots.indexOf(card);
  return slots.map((c, j) => (j === i ? replacement : c));
}

function uniqueCards(cards: readonly Card[]): Card[] {
  return [...new Set(cards)];
}

function liveCards(slots: readonly (Card | null)[] | undefined): Card[] {
  return (slots ?? []).filter((c): c is Card => c !== null);
}

/** Kaikki pelaajan kortit (käsi, pöytä, piilo) – pakkaa lukuun ottamatta. */
function cardsLeft(s: PaskahousuState, player: PlayerIndex): number {
  return s.hands[player].length + liveCards(s.tableUp[player]).length + liveCards(s.hidden[player]).length;
}

/** Pöytäkortit lyödään vasta kun käsi ja pakka ovat tyhjät. */
function tablePhase(s: PaskahousuState, player: PlayerIndex): boolean {
  return s.hands[player].length === 0 && s.deck.length === 0;
}

function playableFromHand(s: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
  const moves: PaskahousuMove[] = [];
  const groups = groupByRank(s.hands[player]);
  const ranks = [...groups.keys()].sort((a, b) => rankHandValue(a) - rankHandValue(b));
  for (const rank of ranks) {
    if (!canPlayRank(s.config, topRank(s), s.dead, rank)) continue;
    const cards = sortCards(groups.get(rank)!);
    const maxK = multiAllowed(s.config, rank) && !burnerSingleOnly(s, rank) ? cards.length : 1;
    for (let k = 1; k <= maxK; k++) {
      for (const combo of combinations(cards, k)) moves.push({ type: 'play', cards: combo });
    }
  }
  return moves;
}

/**
 * Ruotsalainen tila (faceDownTableCards): kaatokortti (10/ässä, kun se kaataa tai on tyhjään pöytään
 * lyötynä kuollut kaatokortti) lyödään aina yksin. Peruspelissä rajoitusta ei ole.
 */
function burnerSingleOnly(s: Pick<PaskahousuState, 'config' | 'pile' | 'claims' | 'dead'>, rank: number): boolean {
  return s.config.faceDownTableCards && burnKind(s.config, topRank(s), rank) !== null;
}

/** Avoimet pöytäkortit: samanarvoisia saa lyödä useita (multiCardMaxRank), mutta ei kakkosia eikä kaatokortteja. */
function playableFromTable(s: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
  const moves: PaskahousuMove[] = [];
  const groups = groupByRank(liveCards(s.tableUp[player]));
  const ranks = [...groups.keys()].sort((a, b) => rankHandValue(a) - rankHandValue(b));
  for (const rank of ranks) {
    if (!canPlayRank(s.config, topRank(s), s.dead, rank)) continue;
    const cards = sortCards(groups.get(rank)!);
    const twoSingle = rank === 2 && (s.config.hardTwo || s.config.anyOnTwo);
    const maxK = multiAllowed(s.config, rank) && !twoSingle && !burnerSingleOnly(s, rank) ? cards.length : 1;
    for (let k = 1; k <= maxK; k++) {
      for (const combo of combinations(cards, k)) {
        moves.push(k === 1 ? { type: 'playTable', card: combo[0] } : { type: 'playTable', tableCards: combo });
      }
    }
  }
  return moves;
}

// ---------- Moduuli ----------

function clone(s: PaskahousuState): PaskahousuState {
  return structuredClone(s);
}

function refill(s: PaskahousuState, player: PlayerIndex, events: GameEvent[]): void {
  const drawn: Card[] = [];
  while (s.hands[player].length + drawn.length < s.config.handSize && s.deck.length > 0) {
    drawn.push(s.deck.pop()!);
  }
  if (drawn.length === 0) return;
  s.hands[player] = sortHand([...s.hands[player], ...drawn]);
  events.push({ type: 'draw', player, count: drawn.length });
  events.push({ type: 'drawn', player, cards: drawn, visibleTo: [player] });
}

function finishGame(s: PaskahousuState): void {
  const left = s.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  s.phase = 'finished';
  const loser = left[0];
  s.result = {
    winners: [...s.finishOrder],
    losers: left,
    summary: left.length === 1 ? `Paikka ${loser + 1} on paskahousu` : 'Peli päättyi',
    details: { finishOrder: [...s.finishOrder] },
  };
}

/**
 * Lyö kortit pinoon (käsistä tai pakasta), käsittelee kaadot, täydennyksen, tyhjäksi pääsyn
 * ja vuoron siirron. `cards` on jo poistettu lähteestä.
 */
function resolvePlay(s: PaskahousuState, player: PlayerIndex, cards: Card[], events: GameEvent[]): void {
  const cfg = s.config;
  const rank = rankOf(cards[0]);
  const topBefore = topRank(s);
  s.pile.push(...cards);
  events.push({ type: 'play', player, cards });

  let burn = false;
  const kind = burnKind(cfg, topBefore, rank);
  if (kind === 'dead') {
    s.dead = true;
    events.push({ type: 'deadPile', player });
  } else if (kind === 'burn') burn = true;
  if (!burn && !s.dead && cfg.fourOfKindBurns && s.pile.length >= 4) {
    const last4 = s.pile.slice(-4);
    if (last4.every((c) => rankOf(c) === rank)) burn = true;
  }
  if (burn) {
    s.removed.push(...s.pile);
    events.push({ type: 'burn', player, count: s.pile.length });
    s.pile = [];
  }

  refill(s, player, events);
  if (s.deck.length === 0 && cardsLeft(s, player) === 0) {
    s.out[player] = true;
    s.finishOrder.push(player);
    events.push({ type: 'out', player });
  }
  if (s.out.filter((o) => !o).length <= 1) {
    finishGame(s);
    return;
  }
  s.current = burn && !s.out[player] ? player : nextActive(s, player);
}

function pickUpPile(s: PaskahousuState, player: PlayerIndex, extra: Card[], events: GameEvent[]): void {
  const taken = s.pile.length + extra.length;
  s.hands[player] = sortHand([...s.hands[player], ...s.pile, ...extra]);
  s.pile = [];
  s.claims = [];
  s.lastPlay = null;
  s.burnPending = false;
  s.dead = false;
  events.push({ type: 'pickUp', player, count: taken });
  s.current = nextActive(s, player);
}

// ---------- Valepaska (bluffMode) ----------

/** Vihje palvelimelle: ilmoitettu kaato hyväksytään automaattisesti, ellei kukaan epäile tässä ajassa (ms). */
export const BURN_AUTO_ACCEPT_MS = 4000;

const RANK_NAMES_FI = ['ässä', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jätkä', 'rouva', 'kuningas'];
const rankName = (rank: number): string => RANK_NAMES_FI[rank - 1];
const claimChar = (rank: number): string => RANK_CHARS[rank - 1];

function isBluff(s: Pick<PaskahousuState, 'config'>): boolean {
  return s.config.bluffMode === 'valepaska';
}

/**
 * Voiko pelaaja epäillä viimeisintä lyöntiä juuri nyt: epäilyikkuna on auki (viimeisin kuvapuoli alas -lyönti
 * on epäilemättä, eli seuraava pelaaja ei ole vielä siirtänyt), pelaaja on kortillinen eikä itse lyöjä.
 * Ikkuna on auki kaikille kortillisille, ei vain seuraavalle pelaajalle.
 */
function canChallenge(s: PaskahousuState, p: PlayerIndex): boolean {
  return (
    isBluff(s) &&
    s.phase === 'playing' &&
    s.lastPlay !== null &&
    s.lastPlay.player !== p &&
    !s.out[p] &&
    s.hands[p].length > 0
  );
}

/** Lailliset ilmoitettavat arvot (1–13) nykyisen pinon päälle, arvojärjestyksessä. */
function legalClaims(s: PaskahousuState): number[] {
  const top = topRank(s);
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].sort((a, b) => rankHandValue(a) - rankHandValue(b));
  return all.filter((r) => canPlayRank(s.config, top, s.dead, r));
}

function bluffMoves(s: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
  // Vuoron ulkopuolinen pelaaja voi vain epäillä (kun ikkuna on auki).
  if (player !== s.current) return canChallenge(s, player) ? [{ type: 'challenge' }] : [];
  if (s.burnPending) return [{ type: 'challenge' }, { type: 'accept' }];
  const moves: PaskahousuMove[] = [];
  if (!s.dead) {
    const claims = legalClaims(s);
    const groups = groupByRank(s.hands[player]);
    const ranks = [...groups.keys()].sort((a, b) => rankHandValue(a) - rankHandValue(b));
    for (const rank of ranks) {
      const cards = sortCards(groups.get(rank)!);
      for (const claim of claims) {
        const maxK = multiAllowed(s.config, claim) ? cards.length : 1;
        for (let k = 1; k <= maxK; k++) {
          for (const combo of combinations(cards, k)) moves.push({ type: 'play', cards: combo, claim: claimChar(claim) });
        }
      }
    }
  }
  if (canChallenge(s, player)) moves.push({ type: 'challenge' });
  if (s.pile.length > 0) moves.push({ type: 'pickUp' });
  return moves;
}

/** Merkitsee odottavan ulospääsyn toteutuneeksi. */
function finalizePendingOut(s: PaskahousuState, events: GameEvent[]): void {
  if (s.pendingOut === null) return;
  const p = s.pendingOut;
  s.pendingOut = null;
  s.out[p] = true;
  s.finishOrder.push(p);
  events.push({ type: 'out', player: p });
}

/** Päättää pelin, jos kortillisia on enää yksi. Palauttaa true, jos peli päättyi. */
function endIfDone(s: PaskahousuState): boolean {
  if (s.out.filter((o) => !o).length > 1) return false;
  finishGame(s);
  return true;
}

/** Lyö kortit kuvapuoli alas ilmoitetulla arvolla. Kaato jää odottamaan epäilyä (burnPending). */
function resolveClaim(s: PaskahousuState, player: PlayerIndex, cards: Card[], claim: number, events: GameEvent[]): void {
  const cfg = s.config;
  const topBefore = topRank(s);
  s.pile.push(...cards);
  for (let i = 0; i < cards.length; i++) s.claims.push(claim);
  s.lastPlay = { player, count: cards.length };
  events.push({ type: 'play', player, count: cards.length, claim: claimChar(claim), faceDown: true });
  let burn = false;
  const kind = burnKind(cfg, topBefore, claim);
  if (kind === 'dead') {
    s.dead = true;
    events.push({ type: 'deadPile', player, claim: claimChar(claim) });
  } else if (kind === 'burn') burn = true;
  if (!burn && !s.dead && cfg.fourOfKindBurns && s.claims.length >= 4 && s.claims.slice(-4).every((c) => c === claim)) burn = true;
  s.burnPending = burn;
  refill(s, player, events);
  if (s.deck.length === 0 && s.hands[player].length === 0) s.pendingOut = player;
  s.current = nextActive(s, player);
}

function applyBluff(s: PaskahousuState, player: PlayerIndex, m: PaskahousuMove, events: GameEvent[]): void {
  if (m.type === 'challenge') {
    const lp = s.lastPlay!;
    const cards = s.pile.slice(-lp.count);
    const claim = s.claims[s.claims.length - 1];
    const lie = cards.some((c) => rankOf(c) !== claim);
    const outOfTurn = player !== s.current;
    const resumeAt = s.current; // vuoro palaa tähän, jos vuoron ulkopuolinen epäily epäonnistuu
    events.push({ type: 'challenge', player, target: lp.player, outOfTurn });
    events.push({ type: 'reveal', player: lp.player, cards: [...cards], claim: claimChar(claim), lie });
    const taken = s.pile.length;
    const taker = lie ? lp.player : player;
    s.hands[taker] = sortHand([...s.hands[taker], ...s.pile]);
    s.pile = [];
    s.claims = [];
    s.lastPlay = null;
    s.burnPending = false;
    s.dead = false;
    events.push({ type: 'pickUp', player: taker, count: taken });
    if (lie) {
      if (s.pendingOut === lp.player) s.pendingOut = null;
      s.current = player;
    } else {
      finalizePendingOut(s, events);
      if (endIfDone(s)) return;
      // Vuoron ulkopuolinen väärä epäily ei kuluta seuraavan pelaajan vuoroa; vuorossa olevan oma
      // väärä epäily on hänen siirtonsa, ja vuoro siirtyy hänen jälkeensä.
      s.current = outOfTurn ? resumeAt : nextActive(s, player);
    }
    return;
  }
  if (m.type === 'accept') {
    const burner = s.lastPlay!.player;
    events.push({ type: 'accept', player });
    events.push({ type: 'burn', player: burner, count: s.pile.length });
    s.removed.push(...s.pile);
    s.pile = [];
    s.claims = [];
    s.lastPlay = null;
    s.burnPending = false;
    if (s.pendingOut === burner) finalizePendingOut(s, events);
    if (endIfDone(s)) return;
    s.current = s.out[burner] ? nextActive(s, burner) : burner;
    return;
  }
  // Muu siirto = ei epäillä: odottava ulospääsy toteutuu ensin.
  finalizePendingOut(s, events);
  if (endIfDone(s)) return;
  if (m.type === 'play') {
    s.hands[player] = removeCards(s.hands[player], m.cards);
    resolveClaim(s, player, [...m.cards], RANK_CHARS.indexOf(m.claim!) + 1, events);
  } else {
    pickUpPile(s, player, [], events);
  }
}

export const paskahousu: GameModule<PaskahousuConfig, PaskahousuState, PaskahousuMove, PaskahousuView> = {
  id: 'paskahousu',
  name: 'Paskahousu',
  minPlayers: 2,
  maxPlayers: 8,
  configSchema,
  presets,

  fullDeck(config: PaskahousuConfig): Card[] {
    return config.twoDecks ? [...standardDeck(), ...standardDeck()] : standardDeck();
  },

  init(config: PaskahousuConfig, numPlayers: number, seed: Seed): PaskahousuState {
    checkPlayerCount(paskahousu, numPlayers);
    const cfg = resolveConfig<PaskahousuConfig>(configSchema, config);
    const shuffled = shuffle(paskahousu.fullDeck(cfg, numPlayers), seedRng(seed));
    const deck = shuffled.items;
    if (cfg.faceDownTableCards && numPlayers * (2 * TABLE_SLOTS + cfg.handSize) > deck.length) {
      throw new ConfigError(
        `Paskahousu (pöytä- ja piilokortit): jako vaatii ${2 * TABLE_SLOTS + cfg.handSize} korttia/pelaaja, pakka riittää enintään ${Math.floor(deck.length / (2 * TABLE_SLOTS + cfg.handSize))} pelaajalle${cfg.twoDecks ? '' : ' (kokeile kahta pakkaa: twoDecks)'}`,
      );
    }
    if (cfg.bluffMode === 'valepaska' && cfg.faceDownTableCards) {
      throw new ConfigError('Paskahousu: valepaska (bluffMode) ei yhdisty pöytä- ja piilokortteihin');
    }
    const hands: Card[][] = [];
    const tableUp: (Card | null)[][] = [];
    const hidden: (Card | null)[][] = [];
    for (let p = 0; p < numPlayers; p++) {
      hidden.push(cfg.faceDownTableCards ? deck.splice(0, TABLE_SLOTS) : []);
      tableUp.push(cfg.faceDownTableCards ? deck.splice(0, TABLE_SLOTS) : []);
      hands.push(sortHand(deck.splice(0, cfg.handSize)));
    }
    const swapping = cfg.faceDownTableCards && cfg.tableCardSwap;
    const starter = swapping ? null : findStarter(hands);
    return {
      game: 'paskahousu',
      config: cfg,
      numPlayers,
      rng: shuffled.state,
      phase: 'playing',
      result: null,
      hands,
      deck,
      pile: [],
      removed: [],
      current: starter?.player ?? 0,
      out: hands.map(() => false),
      finishOrder: [],
      dead: false,
      tableUp,
      hidden,
      swapping,
      swapReady: hands.map(() => false),
      claims: [],
      lastPlay: null,
      burnPending: false,
      pendingOut: null,
      starter,
      starterAnnounced: false,
    };
  },

  activePlayers(state: PaskahousuState): PlayerIndex[] {
    if (state.phase === 'finished') return [];
    if (!isBluff(state) || state.swapping || state.lastPlay === null) return [state.current];
    // Valepaska: vuorossa olevan lisäksi kaikki muut kortilliset (paitsi lyöjä) voivat epäillä.
    const out = [state.current];
    for (let i = 1; i < state.numPlayers; i++) {
      const p = (state.current + i) % state.numPlayers;
      if (canChallenge(state, p)) out.push(p);
    }
    return out;
  },

  autoMove(state: PaskahousuState) {
    if (!isBluff(state) || state.phase !== 'playing' || !state.burnPending) return null;
    return { move: { type: 'accept' } as PaskahousuMove, seat: state.current, delayMs: BURN_AUTO_ACCEPT_MS };
  },

  turnPlayers(state: PaskahousuState): PlayerIndex[] {
    return state.phase === 'finished' ? [] : [state.current];
  },

  legalMoves(state: PaskahousuState, player: PlayerIndex): PaskahousuMove[] {
    if (state.phase === 'finished') return [];
    if (player !== state.current) return isBluff(state) ? bluffMoves(state, player) : [];
    if (state.swapping) {
      const swaps: PaskahousuMove[] = [];
      for (const h of uniqueCards(sortHand(state.hands[player]))) {
        for (const t of uniqueCards(sortHand(liveCards(state.tableUp[player])))) swaps.push({ type: 'swap', cards: [h], table: t });
      }
      swaps.push({ type: 'ready' });
      return swaps;
    }
    if (isBluff(state)) return bluffMoves(state, player);
    const moves = playableFromHand(state, player);
    if (state.config.faceDownTableCards && tablePhase(state, player) && !state.dead) {
      if (liveCards(state.tableUp[player]).length > 0) {
        moves.push(...playableFromTable(state, player));
      } else {
        state.hidden[player].forEach((c, slot) => {
          if (c !== null) moves.push({ type: 'playHidden', slot });
        });
      }
    }
    if (state.pile.length > 0) {
      if (moves.length === 0 && state.deck.length > 0 && !state.dead) moves.push({ type: 'tryDeck' });
      moves.push({ type: 'pickUp' });
    }
    return moves;
  },

  apply(state: PaskahousuState, player: PlayerIndex, move: PaskahousuMove): ApplyResult<PaskahousuState> {
    const m = requireLegal(paskahousu, state, player, move);
    const s = clone(state);
    const events: GameEvent[] = [];
    if (!s.starterAnnounced && s.starter !== null && !s.swapping) {
      s.starterAnnounced = true;
      events.push({ type: 'starter', player: s.starter.player, card: s.starter.card });
    }
    if (isBluff(s)) {
      applyBluff(s, player, m, events);
      return { state: s, events };
    }
    if (m.type === 'swap') {
      const h = m.cards[0];
      const t = m.table;
      s.hands[player] = sortHand([...removeCards(s.hands[player], [h]), t]);
      s.tableUp[player] = replaceSlot(s.tableUp[player], t, h);
      events.push({ type: 'swap', player, cards: [h, t] });
    } else if (m.type === 'ready') {
      s.swapReady[player] = true;
      events.push({ type: 'ready', player });
      const next = s.swapReady.findIndex((r) => !r);
      if (next < 0) {
        s.swapping = false;
        s.starter = findStarter(s.hands);
        s.current = s.starter.player;
        s.starterAnnounced = true;
        events.push({ type: 'starter', player: s.starter.player, card: s.starter.card });
      } else {
        // Seuraava vielä valmistumaton pelaaja kiertojärjestyksessä.
        for (let i = 1; i <= s.numPlayers; i++) {
          const p = (player + i) % s.numPlayers;
          if (!s.swapReady[p]) {
            s.current = p;
            break;
          }
        }
      }
    } else if (m.type === 'play') {
      s.hands[player] = removeCards(s.hands[player], m.cards);
      resolvePlay(s, player, [...m.cards], events);
    } else if (m.type === 'playTable') {
      const played = 'tableCards' in m ? [...m.tableCards] : [m.card];
      for (const c of played) s.tableUp[player] = replaceSlot(s.tableUp[player], c, null);
      resolvePlay(s, player, played, events);
    } else if (m.type === 'playHidden') {
      const c = s.hidden[player][m.slot]!;
      s.hidden[player][m.slot] = null;
      events.push({ type: 'reveal', player, card: c, hidden: true });
      if (canPlayRank(s.config, topRank(s), s.dead, rankOf(c))) resolvePlay(s, player, [c], events);
      else pickUpPile(s, player, [c], events);
    } else if (m.type === 'tryDeck') {
      const c = s.deck.pop()!;
      events.push({ type: 'reveal', player, card: c });
      if (canPlayRank(s.config, topRank(s), s.dead, rankOf(c))) {
        resolvePlay(s, player, [c], events);
      } else {
        pickUpPile(s, player, [c], events);
      }
    } else {
      pickUpPile(s, player, [], events);
    }
    return { state: s, events };
  },

  view(state: PaskahousuState, viewer: Viewer): PaskahousuView {
    const players: PlayerView[] = state.hands.map((h, i) => {
      const pv: PlayerView = { handCount: h.length, info: { ulkona: state.out[i] } };
      if (state.config.faceDownTableCards) {
        pv.info = { ...pv.info, pöytäkortteja: liveCards(state.tableUp[i]).length, piilokortteja: liveCards(state.hidden[i]).length };
      }
      if (viewer === i) pv.hand = [...h];
      return pv;
    });
    const bluff = isBluff(state);
    // Poistetut ovat aina kuvapuoli alas (ei katsottavissa): vain määrä. Valepaskassa myös pino on kuvapuoli alas.
    const piles: PileView[] = [
      { id: 'deck', label: 'Pakka', cards: [], count: state.deck.length },
      { id: 'pile', label: 'Pino', cards: bluff ? [] : [...state.pile], count: state.pile.length },
      { id: 'removed', label: 'Poistetut', cards: [], count: state.removed.length },
    ];
    const top = topRank(state);
    const claimedName = top === null ? '' : rankName(top);
    if (state.config.faceDownTableCards) {
      // Pöytäkortit näkyvät kaikille; piilokorteista vain lukumäärä (cards on tyhjä → asiakas piirtää selät).
      state.tableUp.forEach((_, i) => {
        const up = liveCards(state.tableUp[i]);
        piles.push({ id: `table-${i}`, label: `Pöytä · paikka ${i + 1}`, cards: up, count: up.length });
        piles.push({ id: `hidden-${i}`, label: `Piilo · paikka ${i + 1}`, cards: [], count: liveCards(state.hidden[i]).length });
      });
    }
    let status: string;
    if (state.phase === 'finished') status = state.result?.summary ?? 'Peli päättyi';
    else if (state.swapping) status = `Paikan ${state.current + 1} vuoro: vaihda käsikortteja pöytäkortteihin tai ilmoittaudu valmiiksi`;
    else if (bluff && state.burnPending) status = `Paikan ${state.current + 1} vuoro: pinon päälle ilmoitettiin kaataja (${claimedName}) – epäile vai hyväksy (muut voivat epäillä)`;
    else if (bluff && state.dead) status = `Paikan ${state.current + 1} vuoro: pinon päälle ilmoitettiin kaatamaton kaataja (${claimedName}); nosta pino tai epäile (muutkin voivat epäillä)`;
    else if (bluff && state.pile.length > 0) status = `Paikan ${state.current + 1} vuoro: ilmoitettu ${claimedName} (${state.lastPlay?.count ?? 0} korttia kuvapuoli alas, kuka tahansa muu voi epäillä)`;
    else if (state.dead) status = `Paikan ${state.current + 1} vuoro: pinon päällä kaatamaton kaataja, pino on nostettava`;
    else if (state.pile.length === 0) status = `Paikan ${state.current + 1} vuoro: pöytä tyhjä`;
    else status = `Paikan ${state.current + 1} vuoro: päällä ${cardName(state.pile[state.pile.length - 1])}`;
    return {
      game: state.game,
      viewer,
      numPlayers: state.numPlayers,
      phase: state.phase,
      result: state.result,
      activePlayers: paskahousu.activePlayers(state),
      players,
      piles,
      status,
      current: state.current,
      dead: state.dead,
      swapping: state.swapping,
      bluff,
      claimed: top === null || !bluff ? null : claimChar(top),
      claimedCount: bluff ? (state.lastPlay?.count ?? 0) : 0,
      starter: state.starter === null ? null : { ...state.starter },
    };
  },

  allCards(state: PaskahousuState): Card[] {
    return [
      ...state.hands.flat(),
      ...state.deck,
      ...state.pile,
      ...state.removed,
      ...state.tableUp.flatMap(liveCards),
      ...state.hidden.flatMap(liveCards),
    ];
  },

  moveLabel(move: PaskahousuMove): string {
    if (move.type === 'pickUp') return 'Nosta pino';
    if (move.type === 'tryDeck') return 'Kokeile pakasta';
    if (move.type === 'swap') return `Vaihda ${cardName(move.cards[0])} pöytäkorttiin ${cardName(move.table)}`;
    if (move.type === 'ready') return 'Valmis (ei enempää vaihtoja)';
    if (move.type === 'playTable') {
      return 'tableCards' in move ? `Lyö pöytäkortit ${move.tableCards.map(cardName).join(', ')}` : `Lyö pöytäkortti ${cardName(move.card)}`;
    }
    if (move.type === 'playHidden') return `Käännä piilokortti ${move.slot + 1}`;
    if (move.type === 'challenge') return 'Valetta! (epäile)';
    if (move.type === 'accept') return 'Hyväksy (ei epäilyä)';
    if (move.claim !== undefined) return `Lyö ${move.cards.map(cardName).join(', ')} kuvapuoli alas, ilmoita ${rankName(RANK_CHARS.indexOf(move.claim) + 1)}`;
    return `Lyö ${move.cards.map(cardName).join(', ')}`;
  },
};
