// Kasino (suomalainen), 2–4 pelaajaa, 4 pelaajalla myös pareittain (paikat 0+2 ja 1+3).
// Moduulin yhteinen logiikka (arvot, otto-optiot, mökit, pisteytys, jako) on viety erikseen,
// jotta Laistokasino voi rakentua tämän päälle vaihtamalla ottopakon ja pisteytyksen suunnan.
//
// Tulkinnat:
// - removeEightCards (oletuksena pois, vain kaksinpelissä: 44 korttia jakautuu tasan 5 jakoon): jokaisen
//   jaon alussa 8 korttia pannaan syrjään kuvapuoli alas (state.removed, kuuluu allCardsiin). Näkymässä
//   pino `removed` näkyy vain korttimääränä; kortit paljastetaan kaikille vasta pelin päätyttyä (viimeisen
//   jaon pino, koska jokainen jako sekoitetaan uudelleen). Tapahtumat eivät mainitse niitä.
// - Kääntöpakka: otetut kortit (otto: käsikortti + otetut pöytäkortit, jäännös) menevät pelaajan omaan
//   pakkaan kuvapuoli alas, eikä sitä saa katsoa pelin aikana. view() ei paljasta otettujen korttien
//   identiteettejä kenellekään (ei omistajalle, vastustajalle eikä katsojalle) eikä johdettuja tietoja
//   (korttimäärä-ero ei ole sama kuin pakan koko: pakan koko näkyy kuten oikean pelin pinon paksuus,
//   mutta ei patoja, ässiä, isoja/pikkuja eikä alustavia pisteitä). Pelaajan `info` sisältää vain mökit
//   (mökki on julkinen tapahtuma). `score` ja `unitScores` ovat aiempien jakojen pisteet (julkisia, kun
//   jako on päättynyt). Tapahtumissa kortit näkyvät vain ottosiirrossa (käsikortti + otetut pöytäkortit
//   olivat julkisia sillä hetkellä). Jaon lopun dealScore-tapahtuma ja pelin päätyttyä pakat
//   (taken-pinojen cards) paljastetaan normaalisti. stopImmediately (oletuksena pois) päättää pelin kesken
//   jaon alustavilla pisteillä; se on vapaaehtoinen muunnelma ja paljastaa pakat vasta päättyessään.
// - Oletuspaikkamäärä on 2 (defaultPlayers); 3–4 valittavissa, parikasino vaatii 4.
// - Arvot: kädessä A=14, pata-2=15, ruutu-10=16, muut numerokortit omalla arvollaan, J/Q/K 11/12/13.
//   Pöydässä A=1, pata-2=2, ruutu-10=10. Ottoryhmän (yksi tai useampi pöytäkortti) summan pitää
//   olla täsmälleen pelatun käsikortin arvo. Käsiässä (14) ottaa siis pöydästä esim. 5+9.
// - faceCardsNumeric=true (oletus, käyttäjä 22.10.): kuvat toimivat summissa arvoillaan 11–13 (J+A = Q, K+A = 14).
//   false: pöydän kuvakortit eivät kuulu summiin, ne otetaan vain yksittäin samanarvoisella kuvalla.
// - Siirto "capture": cards=[käsikortti], take=otettavien pöytäkorttien joukko (sortCards-järjestys).
//   Siirron identiteetti on otettujen korttien joukko, ei ryhmittely. Sallittuja ovat kaikki joukot,
//   jotka voi osittaa erillisiin ryhmiin joiden summa = käsikortin arvo (osittaiset otot sallittu,
//   ottaminen ei ole pakollista; "trail" on aina sallittu).
// - Siirtolistan koko rajataan (MAX_CAPTURE_OPTIONS = 300 otettavaa joukkoa per käsikortti, ja
//   pöydältä huomioidaan enintään 30 ensimmäistä korttia). Raja ei käytännössä toteudu normaalipelissä.
// - Mökki: pöydän tyhjennys oton seurauksena. Jos kaikilla muilla (parikasinossa vastustajilla) on
//   vähintään yksi mökki, jokaiselta heistä poistuu yksi mökki (oton tekijä saa silti omansa).
//   Mökit lasketaan jaon lopussa 1 p/kpl. Viimeisessä kortinjaossa (pakka tyhjä) ei mökkejä, ellei
//   mokkiInLastDeal. mokkiMode: normal | none (ei mökkejä) | onlyOne (enintään yksi mökki per
//   pelaaja/joukkue jakoa kohti). noMokkiAfter10: yksikkö jolla on jakoa aloittaessa jo >= 10 p
//   ei saa mökkejä. Kun jaon viimeinen ottaja saa pöydän jäännöksen, se ei ole mökki; lastCaptureScores
//   antaa siitä +1 p (jos jäännöstä oli).
// - Jako: 4 korttia jokaiselle + 4 pöytään; kun kädet tyhjenevät, 4 lisää vain pelaajille.
//   2 p: 6 kierrosta, 3 p: 4, 4 p: 3. "Viimeinen kortinjako" = jako, jonka jälkeen pakka on tyhjä.
//   refillImmediately (pakkakasino): pelaajat nostavat kortin heti pelaamansa tilalle, "viimeinen
//   jako" alkaa kun pakka on tyhjä.
// - Pisteet: ruutu-10 2, pata-2 1, ässät 1/kpl, eniten kortteja 1, eniten patoja 2, mökit 1/kpl.
//   Tasapelissä kortti- tai patapiste siirtyy (kertyy) seuraavan jaon voittajalle; splitTies=true:
//   piste jaetaan, jokainen tasapelaaja saa täyden pisteen. Pareittain kortit ja mökit lasketaan
//   joukkueittain.
// - Peli päättyy jaon lopussa, kun joku yksikkö on saavuttanut targetScore. Suurin pistemäärä voittaa;
//   jos suurin on tasan useammalla, pelataan uusi jako. stopImmediately: peli päättyy heti kun
//   yksikön alustava pistemäärä (pisteet + ässät/ruutu-10/pata-2 + mökit otettuina) saavuttaa
//   tavoitteen (kortti- ja patapisteitä ei lasketa kesken jaon).
// - exactTarget: tavoite pitää osua tasan; jos jaon lopussa pistemäärä ylittää tavoitteen, se
//   pudotetaan arvoon tavoite − overshootPenalty (vähintään 0).
// - buildingCasino (rakennuskasino, lähde pagat.com/fishing/casino.html + rules/casino.md): lisäsiirrot
//   "build". Tulkinnat (pagat-sivua ei voitu hakea, säännöt pagatin Casino-säännöistä muistinvaraisesti):
//   * Rakennus = pöydällä oleva yhteen sidottu korttijoukko, jolla on arvo (pöytäarvojen summa) ja
//     omistaja (paikka). Rakennuksia ei voi purkaa; ne ovat state.builds-listassa, irtokortit state.table:ssa.
//     Näkymässä jokainen rakennus on oma pino `build-<omistajan paikka>` (kortit + arvo + omistaja otsikossa).
//   * Uusi rakennus: pelataan käsikortti (pöytäarvolla A=1, pata-2=2, ruutu-10=10) vähintään yhden
//     irtopöytäkortin päälle; summa on rakennuksen arvo V. Pelaajalla pitää jäädä käteen toinen kortti,
//     jonka käsiarvo = V (jolla rakennus voidaan kaapata). Kuvakortit ovat rakennussummissa vain jos
//     faceCardsNumeric. Rakennuksen arvo on enintään 16 (suurin käsiarvo).
//   * Monirakennus: omistaja voi lisätä oman rakennuksensa kanssa samanarvoisen uuden joukon (käsikortti +
//     irtokortit, summa = V); joukot yhdistyvät yhdeksi rakennukseksi (parts kasvaa). Vain omistaja voi
//     lisätä; vastustaja ei voi lisätä samanarvoista joukkoa toisen rakennukseen.
//   * Korotus: käsikortilla voi korottaa yksittäisen (parts=1) rakennuksen arvoa (V + pöytäarvo); toisen
//     rakennuksen korottaja ottaa omistajuuden. Monirakennusta ei voi korottaa. Omaakin yksittäistä
//     rakennusta voi korottaa. Korottajalla pitää jäädä käteen kortti uudella arvolla.
//   * Jokaisella paikalla on enintään yksi oma rakennus: omistaessaan rakennuksen ei voi tehdä eriarvoista
//     uutta rakennusta eikä korottaa toisen rakennusta.
//   * Kaappaus: käsikortti ottaa rakennuksen, jonka arvo = käsikortin arvo (kokonaisena; rakennus ei osallistu
//     summaan muun arvoisena), samalla siirrolla irtokorttien ottojoukkojen kanssa. Kuka tahansa voi kaapata
//     minkä tahansa rakennuksen.
//   * Omistajan pakko: jos pelaajalla on oma rakennus, hänen vuoronsa pitää kaapata se (ottosiirto joka
//     sisältää sen) tai laajentaa/korottaa sitä (monirakennus/korotus). Pöytääminen, muu otto ja toisen
//     rakennuksen korotus eivät ole sallittuja, joten rakennusta ei voi jättää heittämällä korttia.
//     Invariantti: omistajalla on aina kaappauskortti kädessä.
//   * Mökki syntyy vain jos sekä irtokortit että rakennukset loppuvat pöydältä.
//   * Pisteytys: eniten kortteja 3 p, eniten patoja 1 p (tasapelissä piste kertyy seuraavalle jaolle kuten
//     ennenkin, arvoina 3 ja 1), ässät 1, pata-2 1, ruutu-10 2, mökit 1 (kuten pagat: Big/Little Casino,
//     aces, sweeps). targetScore 21 tulee presetistä "Rakennuskasino" (poistettu); 16 on silti valittavissa.
//   * Rakennuskasino piilotettu käyttäjän päätöksellä 14.10., koodi säilyy (skeeman avain hidden: true,
//     esiasetus poistettu).
//   * Tapahtumat: build {player, card, take, value, multi}, buildIncrease {player, card, onto, value};
//     capture-tapahtumassa lisäkenttä builds (kaapattujen rakennusten määrä).

import type { Card } from '../core/cards.ts';
import { rankOf, removeCards, sortCards, standardDeck, suitOf } from '../core/cards.ts';
import { checkPlayerCount, resolveConfig } from '../core/config.ts';
import type { Msg } from '../core/msg.ts';
import { finishedStatus, labelOf, msg, renderMsg, statusOf, summaryOf } from '../core/msg.ts';
import { canonicalJson, requireLegal } from '../core/moves.ts';
import type { RngState, Seed } from '../core/rng.ts';
import { seedRng, shuffle } from '../core/rng.ts';
import type {
  ApplyResult,
  BaseMove,
  BaseState,
  BaseView,
  ConfigPreset,
  ConfigSchema,
  GameEvent,
  GameModule,
  RuleCode,
  PileView,
  PlayerIndex,
  PlayerView,
  Viewer,
} from '../core/types.ts';
import { ConfigError } from '../core/types.ts';

// ---------- Tyypit ----------

export type MokkiMode = 'normal' | 'none' | 'onlyOne';

export interface KasinoConfig {
  targetScore: number;
  stopImmediately: boolean;
  exactTarget: boolean;
  overshootPenalty: number;
  faceCardsNumeric: boolean;
  refillImmediately: boolean;
  lastCaptureScores: boolean;
  splitTies: boolean;
  mokkiMode: MokkiMode;
  mokkiInLastDeal: boolean;
  noMokkiAfter10: boolean;
  partnership: boolean;
  buildingCasino: boolean;
  removeEightCards: boolean;
}

export interface KasinoBuild {
  /** Rakennuksen kortit. */
  cards: Card[];
  /** Rakennuksen arvo (pöytäarvojen summa). */
  value: number;
  owner: PlayerIndex;
  /** Joukkojen määrä (>1 = monirakennus). */
  parts: number;
}

export interface KasinoMove extends BaseMove {
  type: 'capture' | 'trail' | 'build';
  /** Pelattu käsikortti (yksi kortti). */
  cards: Card[];
  /** Otettavat pöytäkortit (vain capture). */
  take?: Card[];
  /** build: rakennuksen arvo korttien lisäyksen jälkeen. */
  value?: number;
  /** build: korotettavan rakennuksen omistajan paikka (puuttuu = uusi rakennus / monirakennus). */
  onto?: PlayerIndex;
  /** build: true = lisäys omaan rakennukseen samalla arvolla (monirakennus). */
  multi?: true;
}

export interface KasinoState extends BaseState<KasinoConfig> {
  hands: Card[][];
  /** Irtokortit pöydällä (rakennukset erikseen builds-listassa). */
  table: Card[];
  /** Rakennukset (vain buildingCasino). */
  builds: KasinoBuild[];
  deck: Card[];
  /** Jaon alussa syrjään pantu 8 kortin pino kuvapuoli alas (removeEightCards); paljastetaan pelin päätyttyä. */
  removed?: Card[];
  /** Otetut kortit yksiköittäin (yksikkö = paikka tai parikasinossa joukkue seat % 2). */
  captured: Card[][];
  /** Tämän jaon mökit yksiköittäin. */
  mokit: number[];
  /** Jaon lopussa annettava lisäpiste (lastCaptureScores) yksiköittäin. */
  bonus: number[];
  /** Kertyneet pisteet yksiköittäin. */
  scores: number[];
  carryCards: number;
  carrySpades: number;
  dealer: PlayerIndex;
  current: PlayerIndex;
  lastCapturer: PlayerIndex | null;
  dealNo: number;
  /** Kortit joita kukaan ei saanut (jos kukaan ei ottanut koko jaon aikana). */
  dead: Card[];
  /** Yksiköiden pisteet jaon alussa (noMokkiAfter10). */
  scoresAtDealStart: number[];
  /** Päättyneiden jakojen pisteyhteenvedot (koko kääntöpakat); paljastetaan vasta jaon/pelin päätyttyä. */
  dealSummaries?: DealSummary[];
}

export interface KasinoView extends BaseView {
  dealNo: number;
  /** Pisteet yksiköittäin (pareittain 2 kpl). */
  unitScores: number[];
  /** Pöydän rakennukset (tyhjä jos muunnelma pois). */
  builds: KasinoBuild[];
}

// ---------- Yhteinen logiikka (uudelleenkäytettävä) ----------

export const MAX_CAPTURE_OPTIONS = 300;
const MAX_TABLE_CONSIDERED = 30;
export const HAND_SIZE = 4;
export const REMOVED_COUNT = 8;
export const TABLE_START = 4;

export function isFace(c: Card): boolean {
  return rankOf(c) >= 11;
}

/** Kortin arvo kädessä: A=14, pata-2=15, ruutu-10=16, muut 2–13. */
export function handValue(c: Card): number {
  if (c === '2S') return 15;
  if (c === 'TD') return 16;
  const r = rankOf(c);
  return r === 1 ? 14 : r;
}

/** Kortin arvo pöydässä: A=1, pata-2=2, ruutu-10=10, muut 2–13. */
export function tableValue(c: Card): number {
  if (c === '2S') return 2;
  return rankOf(c);
}

export interface CaptureOptionsConfig {
  faceCardsNumeric: boolean;
  maxOptions?: number;
}

/**
 * Maksimaaliset pöytäkorttien joukot, jotka käsikortti voi ottaa: joukon voi osittaa erillisiin ryhmiin,
 * joiden kunkin arvosumma = käsikortin arvo. Osittaista joukkoa ei palauteta, jos siihen voi lisätä
 * toisen erillisen ryhmän. Saman patakorttijoukon ottavat vaihtoehdot ovat pelillisesti vaihtokelpoisia,
 * joten niistä palautetaan yksi deterministinen edustaja.
 */
export function captureOptions(
  table: readonly Card[],
  handCard: Card,
  config: CaptureOptionsConfig,
): Card[][] {
  const maxOptions = config.maxOptions ?? MAX_CAPTURE_OPTIONS;
  const v = handValue(handCard);
  const cards = table.slice(0, MAX_TABLE_CONSIDERED);
  const n = cards.length;
  const vals = cards.map(tableValue);
  const groups: number[] = []; // bittimaskeja
  // Kuvakortit ilman faceCardsNumeric: vain yksittäin samanarvoisella.
  const usable: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!config.faceCardsNumeric && isFace(cards[i])) {
      if (vals[i] === v) groups.push(1 << i);
    } else {
      usable.push(i);
    }
  }
  const cap = maxOptions;
  // Ryhmät korttimäärän mukaan (1, 2, 3 … korttia): jos raja täyttyy, pois jäävät pisimmät summat,
  // eivät tavalliset otot kuten 6+4.
  const dfs = (pos: number, remaining: number, left: number, mask: number): void => {
    if (groups.length >= cap) return;
    if (left === 0) {
      if (remaining === 0) groups.push(mask);
      return;
    }
    for (let k = pos; k < usable.length; k++) {
      const i = usable[k];
      if (vals[i] <= remaining) dfs(k + 1, remaining - vals[i], left - 1, mask | (1 << i));
      if (groups.length >= cap) return;
    }
  };
  for (let size = 1; size <= usable.length && groups.length < cap; size++) dfs(0, v, size, 0);

  const seen = new Set<number>();
  const ordered: number[] = [];
  const add = (m: number): void => {
    if (!seen.has(m)) {
      seen.add(m);
      ordered.push(m);
    }
  };
  // Ensin kaikki yksittäiset ryhmät (summaotot), vasta sitten niiden yhdistelmät: muuten täysi pöytä
  // täyttäisi rajan yhdistelmillä ja yksittäinen laillinen otto (esim. 6+4 kympillä) putoaisi pois.
  for (const g of groups) {
    if (ordered.length >= cap) break;
    add(g);
  }
  const singles = [...ordered];
  for (const g of singles) {
    if (ordered.length >= cap) break;
    const snapshot = [...ordered];
    for (const m of snapshot) {
      if (ordered.length >= cap) break;
      if ((m & g) === 0) add(m | g);
    }
  }
  // Otto on maksimaalinen, jos mikään toinen muodostettu otto ei sisällä sitä aitona osajoukkona.
  const maximal = ordered.filter((m) => !ordered.some((other) => other !== m && (other & m) === m));
  const out = maximal.map((m) => {
    const picked: Card[] = [];
    for (let i = 0; i < n; i++) if (m & (1 << i)) picked.push(cards[i]);
    return sortCards(picked);
  });
  out.sort((a, b) => {
    const ka = canonicalJson(a);
    const kb = canonicalJson(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  const bySpades = new Map<string, Card[]>();
  for (const take of out) {
    // Vaihtokelpoisia ovat vain otot, joilla on samat padat, sama ruutu-10 -tilanne ja sama arvojen joukko.
    const key = canonicalJson([
      take.filter((c) => suitOf(c) === 'S'),
      take.includes('TD'),
      take.filter((c) => suitOf(c) !== 'S').map(rankOf).sort((a, b) => a - b),
    ]);
    if (!bySpades.has(key)) bySpades.set(key, take);
  }
  return [...bySpades.values()];
}

/**
 * Jakaa yhden laillisen oton näyttöä varten erillisiin ottoryhmiin. Siirron identiteetti pysyy
 * litteänä `take`-joukkona; tämä deterministinen ositus on vain julkisen capture-tapahtuman metadataa.
 */
export function captureGroups(
  take: readonly Card[],
  handCard: Card,
  config: Pick<CaptureOptionsConfig, 'faceCardsNumeric'>,
): Card[][] {
  const target = handValue(handCard);
  const remaining = sortCards([...take]);

  const solve = (cards: Card[]): Card[][] | null => {
    if (cards.length === 0) return [];
    const first = cards[0];
    const firstValue = tableValue(first);
    if (!config.faceCardsNumeric && isFace(first)) {
      if (firstValue !== target) return null;
      const rest = solve(cards.slice(1));
      return rest ? [[first], ...rest] : null;
    }

    let answer: Card[][] | null = null;
    const chosen = [0];
    const visit = (at: number, sum: number): void => {
      if (answer) return;
      if (sum === target) {
        const picked = new Set(chosen);
        const restCards = cards.filter((_, i) => !picked.has(i));
        const rest = solve(restCards);
        if (rest) answer = [chosen.map((i) => cards[i]), ...rest];
        return;
      }
      if (sum > target) return;
      for (let i = at; i < cards.length && !answer; i++) {
        if (!config.faceCardsNumeric && isFace(cards[i])) continue;
        const next = sum + tableValue(cards[i]);
        if (next > target) continue;
        chosen.push(i);
        visit(i + 1, next);
        chosen.pop();
      }
    };
    visit(1, firstValue);
    return answer;
  };

  // Laillisen capture-siirron pitää aina olla ositettavissa. Fallback säilyttää tapahtuman
  // renderöitävänä myös mahdollisen vanhan/virheellisen replay-datan kanssa.
  return solve(remaining) ?? (remaining.length > 0 ? [remaining] : []);
}

/**
 * Pelaajan (parikasinossa parin) kääntöpakka: otetut kortit ovat kuvapuoli alaspäin, eikä niitä saa
 * katsoa pelin aikana. Korttien identiteetit paljastetaan vasta kun peli on päättynyt; pakan koko näkyy.
 */
export function takenPileView(unit: number, cards: readonly Card[], partnership: boolean, reveal: boolean): PileView {
  return {
    id: `taken-${unit}`,
    ...labelOf(partnership ? 'eng.casino.pile.takenTeam' : 'eng.casino.pile.takenSeat', { n: unit + 1 }),
    cards: reveal ? [...cards] : [],
    count: cards.length,
  };
}

/** Syrjään pantu pino (removeEightCards): kuvapuoli alas, kortit paljastetaan vasta pelin päätyttyä. */
export function removedPileView(cards: readonly Card[], reveal: boolean): PileView | null {
  if (cards.length === 0) return null;
  return { id: 'removed', ...labelOf('eng.casino.pile.removed'), cards: reveal ? [...cards] : [], count: cards.length };
}

export interface MokkiOptions {
  mode: MokkiMode;
  /** true = mökkiä ei saa tässä tilanteessa (viimeinen jako, 10 pisteen raja). */
  blocked: boolean;
}

/**
 * Palauttaa uuden mökkitaulukon, kun yksikkö `unit` tyhjensi pöydän (käyttäjä 22.10.): jos kaikilla muilla yksiköillä
 * on mökki, jokaiselta heistä purkautuu yksi, eikä tekijä saa uutta mökkiä. Muuten tekijä saa +1.
 */
export function mokkiAfterSweep(mokit: readonly number[], unit: number, opts: MokkiOptions): number[] {
  const m = [...mokit];
  if (opts.mode === 'none' || opts.blocked) return m;
  if (opts.mode === 'onlyOne' && m[unit] >= 1) return m;
  const others = m.map((_, i) => i).filter((i) => i !== unit);
  if (others.length > 0 && others.every((i) => m[i] > 0)) {
    for (const i of others) m[i] -= 1;
    return m;
  }
  m[unit] += 1;
  return m;
}

/**
 * Mökki-tapahtuman kentät: `made` = tekijä sai uuden mökin (merkkikortti ylösalaisin ottopakkaan), `cancelled` =
 * yksiköt, joiden yksi mökki purkautui (merkkikortti takaisin nurin). Molemmat johdetaan ennen/jälkeen-taulukoista.
 */
export function mokkiChange(
  before: readonly number[],
  after: readonly number[],
  unit: number,
): { made: boolean; cancelled: number[] } {
  return {
    made: after[unit] > before[unit],
    cancelled: after.map((v, i) => (i !== unit && v < before[i] ? i : -1)).filter((i) => i >= 0),
  };
}

export interface RoundScoreInput {
  /** Otetut kortit yksiköittäin. */
  piles: readonly (readonly Card[])[];
  /** Mökit yksiköittäin (ei-negatiivinen). */
  mokit: readonly number[];
  /** Muut lisäpisteet yksiköittäin (esim. lastCaptureScores). */
  bonus?: readonly number[];
  carryCards: number;
  carrySpades: number;
  splitTies: boolean;
  /** Eniten kortteja -piste (oletus 1; rakennuskasino 3). */
  cardPoints?: number;
  /** Eniten patoja -piste (oletus 2; rakennuskasino 1). */
  spadePoints?: number;
}

export interface RoundScoreParts {
  tenOfDiamonds: number;
  twoOfSpades: number;
  aces: number;
  cards: number;
  spades: number;
  mokit: number;
  bonus: number;
}

export interface RoundScore {
  /** Pisteet yksiköittäin (summa osista). */
  points: number[];
  parts: RoundScoreParts[];
  carryCards: number;
  carrySpades: number;
}

// ---------- Pisteyhteenveto (jaon/kierroksen loppu) ----------

export type BreakdownKey = 'cards' | 'spades' | 'tenOfDiamonds' | 'twoOfSpades' | 'aces' | 'mokit' | 'bonus';

export interface BreakdownItem {
  key: BreakdownKey;
  /** Määrä jossa se on: kortit, padat, ässät, mökit (ruutu-10/pata-2: 0 tai 1). Puuttuu bonuksella. */
  count?: number;
  points: number;
}

/** Yhden yksikön (pelaaja tai pari) pisteyhteenveto yhdestä jaosta/kierroksesta. */
export interface UnitSummary {
  unit: number;
  /** Yksikön paikat (parikasinossa kaksi). */
  seats: PlayerIndex[];
  /** KOKO kääntöpakka (sortCards-järjestys). */
  pile: Card[];
  /** Pistekortit pakassa: ässät, ruutu-10, pata-2 (sortCards-järjestys). */
  pointCards: Card[];
  /** Aina samat rivit samassa järjestyksessä: cards, spades, tenOfDiamonds, twoOfSpades, aces, mokit, (bonus jos >0). */
  breakdown: BreakdownItem[];
  /** Jaon pisteet (breakdownin summa). */
  total: number;
  /** Kokonaispisteet jaon jälkeen. */
  cumulative: number;
}

export interface DealSummary {
  /** Jaon (kasino) tai kierroksen (laistokasino) numero. */
  dealNo: number;
  units: UnitSummary[];
  /** Syrjään pantu pino (removeEightCards), jaon omat kortit. */
  removed: Card[];
  /** Kortit joita kukaan ei saanut. */
  dead: Card[];
  /** false = peli päättyi kesken jaon (stopImmediately): kortti-/patapisteitä ei laskettu. */
  complete: boolean;
}

/** result.details-rakenne kasinossa ja laistokasinossa. */
export interface CasinoResultDetails {
  /** true = pieni pistemäärä on parempi (laistokasino). */
  lowerIsBetter: boolean;
  /** Kaikki jaot järjestyksessä; kunkin jaon pakat ovat oma 52 (tai 44) kortin sekoituksensa. */
  deals: DealSummary[];
}

export interface DealSummaryInput {
  dealNo: number;
  piles: readonly (readonly Card[])[];
  parts: readonly RoundScoreParts[];
  points: readonly number[];
  cumulative: readonly number[];
  removed: readonly Card[];
  dead: readonly Card[];
  config: Pick<KasinoConfig, 'partnership'>;
  numPlayers: number;
  complete?: boolean;
}

export function buildDealSummary(input: DealSummaryInput): DealSummary {
  const units: UnitSummary[] = input.piles.map((pile, u) => {
    const parts = input.parts[u];
    const breakdown: BreakdownItem[] = [
      { key: 'cards', count: pile.length, points: parts.cards },
      { key: 'spades', count: pile.filter((c) => suitOf(c) === 'S').length, points: parts.spades },
      { key: 'tenOfDiamonds', count: pile.includes('TD') ? 1 : 0, points: parts.tenOfDiamonds },
      { key: 'twoOfSpades', count: pile.includes('2S') ? 1 : 0, points: parts.twoOfSpades },
      { key: 'aces', count: parts.aces, points: parts.aces },
      { key: 'mokit', count: parts.mokit, points: parts.mokit },
    ];
    if (parts.bonus !== 0) breakdown.push({ key: 'bonus', points: parts.bonus });
    const seats: PlayerIndex[] = [];
    for (let p = 0; p < input.numPlayers; p++) if (unitOf(input.config, p) === u) seats.push(p);
    return {
      unit: u,
      seats,
      pile: sortCards([...pile]),
      pointCards: sortCards(pile.filter((c) => c === 'TD' || c === '2S' || rankOf(c) === 1)),
      breakdown,
      total: breakdown.reduce((a, b) => a + b.points, 0),
      cumulative: input.cumulative[u] ?? input.points[u],
    };
  });
  return {
    dealNo: input.dealNo,
    units,
    removed: [...input.removed],
    dead: [...input.dead],
    complete: input.complete ?? true,
  };
}

/** Alustavat (heti varmat) pisteet: ruutu-10, pata-2, ässät, mökit ja lisäpisteet. */
export function partialPoints(pile: readonly Card[], mokit: number, bonus = 0): number {
  let p = mokit + bonus;
  for (const c of pile) {
    if (c === 'TD') p += 2;
    else if (c === '2S') p += 1;
    else if (rankOf(c) === 1) p += 1;
  }
  return p;
}

function leaders(counts: readonly number[]): number[] {
  const max = Math.max(...counts);
  return max <= 0 ? [] : counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
}

/**
 * Jaon pisteytys. Palauttaa osapisteet erikseen, jotta toinen moduuli (Laistokasino) voi tulkita ne
 * omalla suunnallaan. Tasapelissä kortti-/patapiste kertyy carry-arvoon (tai jaetaan, jos splitTies).
 */
export function scoreRound(input: RoundScoreInput): RoundScore {
  const units = input.piles.length;
  const cardPts = input.cardPoints ?? 1;
  const spadePts = input.spadePoints ?? 2;
  const parts: RoundScoreParts[] = [];
  for (let u = 0; u < units; u++) {
    const pile = input.piles[u];
    parts.push({
      tenOfDiamonds: pile.includes('TD') ? 2 : 0,
      twoOfSpades: pile.includes('2S') ? 1 : 0,
      aces: pile.filter((c) => rankOf(c) === 1).length,
      cards: 0,
      spades: 0,
      mokit: input.mokit[u] ?? 0,
      bonus: input.bonus?.[u] ?? 0,
    });
  }
  let carryCards = input.carryCards;
  let carrySpades = input.carrySpades;
  const cardLeaders = leaders(input.piles.map((p) => p.length));
  if (cardLeaders.length === 1) {
    parts[cardLeaders[0]].cards = cardPts + carryCards;
    carryCards = 0;
  } else if (cardLeaders.length > 1) {
    if (input.splitTies) for (const u of cardLeaders) parts[u].cards = cardPts + carryCards;
    if (input.splitTies) carryCards = 0;
    else carryCards += cardPts;
  }
  const spadeLeaders = leaders(input.piles.map((p) => p.filter((c) => suitOf(c) === 'S').length));
  if (spadeLeaders.length === 1) {
    parts[spadeLeaders[0]].spades = spadePts + carrySpades;
    carrySpades = 0;
  } else if (spadeLeaders.length > 1) {
    if (input.splitTies) for (const u of spadeLeaders) parts[u].spades = spadePts + carrySpades;
    if (input.splitTies) carrySpades = 0;
    else carrySpades += 2;
  }
  const points = parts.map(
    (p) => p.tenOfDiamonds + p.twoOfSpades + p.aces + p.cards + p.spades + p.mokit + p.bonus,
  );
  return { points, parts, carryCards, carrySpades };
}

export interface DealResult {
  hands: Card[][];
  table: Card[];
  deck: Card[];
  rng: RngState;
}

/** Uusi sekoitus ja aloitusjako: handSize korttia jokaiselle + tableCards pöytään. */
export function dealNewDeal(
  rng: RngState,
  numPlayers: number,
  handSize = HAND_SIZE,
  tableCards = TABLE_START,
): DealResult {
  const sh = shuffle(standardDeck(), rng);
  const deck = sh.items;
  const hands: Card[][] = [];
  for (let p = 0; p < numPlayers; p++) hands.push(deck.splice(deck.length - handSize, handSize));
  const table = deck.splice(deck.length - tableCards, tableCards);
  return { hands, table, deck, rng: sh.state };
}

export function numUnits(config: Pick<KasinoConfig, 'partnership'>, numPlayers: number): number {
  return config.partnership ? 2 : numPlayers;
}

export function unitOf(config: Pick<KasinoConfig, 'partnership'>, seat: PlayerIndex): number {
  return config.partnership ? seat % 2 : seat;
}

// ---------- Konfiguraatio ----------

const configSchema: ConfigSchema = {
  type: 'object',
  properties: {
    targetScore: {
      type: 'integer',
      title: 'Tavoitepisteet',
      titleEn: 'Target score',
      description: 'Peli päättyy, kun joku saavuttaa tämän pistemäärän.',
      descriptionEn: 'The game ends when someone reaches this score.',
      default: 16,
      enum: [16, 21],
      enumTitles: ['16 pistettä', '21 pistettä'],
      enumTitlesEn: ['16 points', '21 points'],
    },
    stopImmediately: {
      type: 'boolean',
      title: 'Lopetus heti',
      titleEn: 'End immediately',
      description: 'Peli päättyy heti kun tavoite täyttyy, ei vasta jaon lopussa.',
      descriptionEn: 'The game ends as soon as the target is reached, not only at the end of the deal.',
      default: false,
    },
    exactTarget: {
      type: 'boolean',
      title: 'Tasan tavoitteeseen',
      titleEn: 'Exact target',
      description: 'Tavoite pitää osua tasan; ylitys pudottaa pisteet takaisin.',
      descriptionEn: 'The target must be hit exactly; overshooting drops the score back.',
      default: false,
    },
    overshootPenalty: {
      type: 'integer',
      title: 'Ylityksen rangaistus',
      titleEn: 'Overshoot penalty',
      description: 'Ylityksessä pisteet pudotetaan arvoon tavoite miinus tämä (vain tasan tavoitteeseen -tilassa).',
      descriptionEn: 'On overshoot the score drops to the target minus this value (only in exact target mode).',
      default: 5,
      minimum: 0,
      maximum: 15,
    },
    faceCardsNumeric: {
      type: 'boolean',
      title: 'Kuvat summissa',
      titleEn: 'Face cards as sums',
      description: 'Pöydän kuvakortit (J=11, Q=12, K=13) voi ottaa myös summana.',
      descriptionEn: 'Face cards on the table (J=11, Q=12, K=13) can also be captured as sums.',
      default: true,
    },
    refillImmediately: {
      type: 'boolean',
      title: 'Pakkakasino',
      titleEn: 'Deck casino',
      description: 'Pelaaja nostaa uuden kortin heti pelaamansa tilalle.',
      descriptionEn: 'A player draws a new card right away to replace the one played.',
      default: false,
    },
    lastCaptureScores: {
      type: 'boolean',
      title: 'Viimeinen otto pisteytetään',
      titleEn: 'Score the last capture',
      description: 'Pöydän jäännöksen ottaja saa siitä lisäpisteen.',
      descriptionEn: 'The player who takes the remaining table cards gets an extra point.',
      default: false,
    },
    splitTies: {
      type: 'boolean',
      title: 'Tasapelit jaetaan',
      titleEn: 'Split ties',
      description: 'Kortti- ja patapiste jaetaan tasapelissä sen sijaan, että se siirtyy seuraavaan jakoon.',
      descriptionEn: 'In a tie, the card and spade points are split instead of carrying over to the next deal.',
      default: false,
    },
    mokkiMode: {
      type: 'string',
      title: 'Mökit',
      titleEn: 'Sweeps',
      default: 'normal',
      enum: ['normal', 'none', 'onlyOne'],
      enumTitles: ['Normaali', 'Ei mökkejä', 'Enintään yksi jaossa'],
      enumTitlesEn: ['Normal', 'No sweeps', 'At most one per deal'],
    },
    mokkiInLastDeal: {
      type: 'boolean',
      title: 'Mökit viimeisessä jaossa',
      titleEn: 'Sweeps in the last deal',
      description: 'Pöydän tyhjennys lasketaan mökiksi myös viimeisessä kortinjaossa.',
      descriptionEn: 'Clearing the table counts as a sweep in the last deal of cards too.',
      default: false,
    },
    noMokkiAfter10: {
      type: 'boolean',
      title: 'Ei mökkejä 10 pisteen jälkeen',
      titleEn: 'No sweeps after 10 points',
      description: 'Pelaaja, jolla on jo 10 pistettä, ei saa mökkejä.',
      descriptionEn: 'A player who already has 10 points gets no sweeps.',
      default: false,
    },
    removeEightCards: {
      type: 'boolean',
      title: 'Kahdeksan korttia syrjään',
      titleEn: 'Set eight cards aside',
      description: 'Vain kaksinpelissä: jaon alussa 8 korttia pannaan syrjään kuvapuoli alas ja paljastetaan pelin päätyttyä.',
      descriptionEn: 'Two players only: at the start of the deal 8 cards are set aside face down and revealed when the game ends.',
      default: false,
    },
    partnership: {
      type: 'boolean',
      title: 'Pareittain',
      titleEn: 'Partnership',
      description: 'Vain 4 pelaajalla: paikat 1+3 ja 2+4 ovat pareja.',
      descriptionEn: '4 players only: seats 1+3 and 2+4 are partners.',
      default: false,
    },
    buildingCasino: {
      type: 'boolean',
      title: 'Rakennuskasino',
      titleEn: 'Building casino',
      description: 'Rakennukset käytössä: kortit 3 p, padat 1 p (perinteisesti peli 21 pisteeseen).',
      descriptionEn: 'Builds enabled: cards 3 pts, spades 1 pt (traditionally a game to 21 points).',
      default: false,
      // Piilotettu käyttäjän päätöksellä 14.10.; koodi säilyy, palvelin hyväksyy avaimen.
      hidden: true,
    },
  },
};

const presets: ConfigPreset<KasinoConfig>[] = [
  { id: 'traditional', name: 'Perinteinen', nameEn: 'Traditional', config: {} },
  { id: 'deck', name: 'Pakkakasino', nameEn: 'Deck casino', config: { refillImmediately: true } },
  { id: 'to21', name: '21 pisteeseen', nameEn: 'To 21 points', config: { targetScore: 21 } },
];

// ---------- Moduuli ----------

function clone(state: KasinoState): KasinoState {
  return JSON.parse(JSON.stringify(state)) as KasinoState;
}

function nextSeat(state: KasinoState, from: PlayerIndex): PlayerIndex {
  const n = state.numPlayers;
  for (let i = 1; i <= n; i++) {
    const p = (from + i) % n;
    if (state.hands[p].length > 0) return p;
  }
  return from;
}

function startDeal(state: KasinoState): void {
  const n = state.numPlayers;
  const d = dealNewDeal(state.rng, n);
  state.rng = d.rng;
  state.hands = d.hands;
  state.table = d.table;
  state.builds = [];
  state.deck = d.deck;
  state.removed = state.config.removeEightCards
    ? state.deck.splice(state.deck.length - REMOVED_COUNT, REMOVED_COUNT)
    : [];
  const u = numUnits(state.config, n);
  state.captured = Array.from({ length: u }, () => []);
  state.mokit = Array.from({ length: u }, () => 0);
  state.bonus = Array.from({ length: u }, () => 0);
  state.scoresAtDealStart = [...state.scores];
  state.lastCapturer = null;
  state.dead = [];
  state.current = (state.dealer + 1) % n;
}

function unitSeats(config: KasinoConfig, numPlayers: number, unit: number): PlayerIndex[] {
  const out: PlayerIndex[] = [];
  for (let p = 0; p < numPlayers; p++) if (unitOf(config, p) === unit) out.push(p);
  return out;
}

function finish(
  state: KasinoState,
  winnerUnits: number[],
  scores: number[],
  events: GameEvent[],
  partial?: DealSummary,
): void {
  const n = state.numPlayers;
  state.scores = [...scores];
  const winners: PlayerIndex[] = [];
  for (const u of winnerUnits) winners.push(...unitSeats(state.config, n, u));
  winners.sort((a, b) => a - b);
  const losers = Array.from({ length: n }, (_, i) => i).filter((p) => !winners.includes(p));
  const perSeat = Array.from({ length: n }, (_, p) => scores[unitOf(state.config, p)]);
  const win = summaryOf(state.config.partnership ? 'eng.kasino.result.winTeam' : 'eng.kasino.result.winSeat', {
    seats: state.config.partnership ? winners.map((p) => p + 1).join('+') : String(winners[0] + 1),
    points: perSeat[winners[0]],
  });
  state.phase = 'finished';
  state.result = {
    winners,
    losers,
    scores: perSeat,
    ...win,
    details: {
      lowerIsBetter: false,
      deals: [...(state.dealSummaries ?? []), ...(partial ? [partial] : [])],
    } satisfies CasinoResultDetails as unknown as Record<string, unknown>,
  };
  events.push({ type: 'gameEnd', winners, scores: perSeat });
}

function winnerUnits(scores: readonly number[], config: KasinoConfig): number[] | null {
  const target = config.targetScore;
  const reached = scores
    .map((s, u) => ({ s, u }))
    .filter(({ s }) => (config.exactTarget ? s === target : s >= target));
  if (reached.length === 0) return null;
  const max = Math.max(...reached.map((r) => r.s));
  const top = reached.filter((r) => r.s === max);
  return top.length === 1 ? [top[0].u] : null;
}

function endDeal(state: KasinoState, events: GameEvent[]): void {
  const cfg = state.config;
  const leftover = [...state.table, ...(state.builds ?? []).flatMap((b) => b.cards)];
  if (leftover.length > 0) {
    if (state.lastCapturer !== null) {
      const u = unitOf(cfg, state.lastCapturer);
      state.captured[u].push(...leftover);
      if (cfg.lastCaptureScores) state.bonus[u] += 1;
      events.push({ type: 'sweepRest', player: state.lastCapturer, cards: [...leftover] });
    } else {
      state.dead.push(...leftover);
    }
    state.table = [];
    state.builds = [];
  }
  const rs = scoreRound({
    piles: state.captured,
    mokit: state.mokit,
    bonus: state.bonus,
    carryCards: state.carryCards,
    carrySpades: state.carrySpades,
    splitTies: cfg.splitTies,
    ...(cfg.buildingCasino ? { cardPoints: 3, spadePoints: 1 } : {}),
  });
  state.carryCards = rs.carryCards;
  state.carrySpades = rs.carrySpades;
  const scores = state.scores.map((s, u) => {
    let v = s + rs.points[u];
    if (cfg.exactTarget && v > cfg.targetScore) v = Math.max(0, cfg.targetScore - cfg.overshootPenalty);
    return v;
  });
  const summary = buildDealSummary({
    dealNo: state.dealNo,
    piles: state.captured,
    parts: rs.parts,
    points: rs.points,
    cumulative: scores,
    removed: state.removed ?? [],
    dead: state.dead,
    config: cfg,
    numPlayers: state.numPlayers,
  });
  state.dealSummaries = [...(state.dealSummaries ?? []), summary];
  events.push({ type: 'dealScore', points: rs.points, parts: rs.parts, scores, summary });
  const win = winnerUnits(scores, cfg);
  if (win) {
    finish(state, win, scores, events);
    return;
  }
  state.scores = scores;
  state.dealNo += 1;
  state.dealer = (state.dealer + 1) % state.numPlayers;
  startDeal(state);
  events.push(...dealEvents(state));
}

function dealEvents(state: KasinoState): GameEvent[] {
  const ev: GameEvent[] = [{ type: 'newDeal', dealNo: state.dealNo, table: [...state.table], deckCount: state.deck.length }];
  state.hands.forEach((h, p) => ev.push({ type: 'dealHand', player: p, cards: [...h], visibleTo: [p] }));
  return ev;
}

const MAX_BUILD_VALUE = 16;
const MAX_BUILD_OPTIONS = 200;

/** Voiko kortin pöytäarvoa käyttää rakennussummassa. */
function summable(c: Card, cfg: KasinoConfig): boolean {
  return cfg.faceCardsNumeric || !isFace(c);
}

/** Irtokorttien epätyhjät joukot (sortCards-järjestys), joiden pöytäarvojen summa = target. */
function setsWithSum(table: readonly Card[], target: number, cfg: KasinoConfig): Card[][] {
  const cards = table.slice(0, MAX_TABLE_CONSIDERED).filter((c) => summable(c, cfg));
  const out: Card[][] = [];
  const dfs = (pos: number, remaining: number, picked: Card[]): void => {
    if (out.length >= MAX_BUILD_OPTIONS) return;
    if (remaining === 0) {
      if (picked.length > 0) out.push(sortCards(picked));
      return;
    }
    for (let k = pos; k < cards.length; k++) {
      const v = tableValue(cards[k]);
      if (v <= remaining) dfs(k + 1, remaining - v, [...picked, cards[k]]);
    }
  };
  dfs(0, target, []);
  return out;
}

function captureMoves(state: KasinoState, c: Card, ownBuild: KasinoBuild | undefined): KasinoMove[] {
  const builds = (state.builds ?? []).filter((b) => b.value === handValue(c));
  const loose = captureOptions(state.table, c, state.config);
  if (ownBuild && !builds.includes(ownBuild)) return [];
  if (builds.length === 0) return loose.map((take) => ({ type: 'capture', cards: [c], take }));
  // Jokainen samanarvoinen rakennus on oma erillinen ottoryhmänsä. Maksimiotossa ne kaikki sekä
  // yksi maksimaalinen irtokorttivaihtoehto otetaan samalla kertaa.
  const bcards = builds.flatMap((b) => b.cards);
  const options = (loose.length > 0 ? loose : [[]]).map((l) => sortCards([...bcards, ...l]));
  options.sort((a, b) => {
    const ka = canonicalJson(a);
    const kb = canonicalJson(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  return options.map((take) => ({ type: 'capture', cards: [c], take }));
}

function buildMoves(state: KasinoState, player: PlayerIndex, c: Card, ownBuild: KasinoBuild | undefined): KasinoMove[] {
  const cfg = state.config;
  if (!summable(c, cfg)) return [];
  const rest = state.hands[player].filter((x) => x !== c);
  const holds = (v: number): boolean => v <= MAX_BUILD_VALUE && rest.some((x) => handValue(x) === v);
  const tv = tableValue(c);
  const out: KasinoMove[] = [];
  // Uusi rakennus tai monirakennus irtokorteista.
  const values = ownBuild
    ? holds(ownBuild.value) ? [ownBuild.value] : []
    : [...new Set(rest.map(handValue))].sort((a, b) => a - b);
  for (const v of values) {
    if (v <= tv || v > MAX_BUILD_VALUE) continue;
    for (const take of setsWithSum(state.table, v - tv, cfg)) {
      const m: KasinoMove = { type: 'build', cards: [c], take, value: v };
      if (ownBuild) m.multi = true;
      out.push(m);
    }
  }
  // Korotus: yksittäinen rakennus (oma tai toisen); korottaja ei saa omistaa muuta rakennusta.
  for (const b of state.builds ?? []) {
    if (b.parts !== 1) continue;
    if (ownBuild && b !== ownBuild) continue;
    const nv = b.value + tv;
    if (holds(nv)) out.push({ type: 'build', cards: [c], value: nv, onto: b.owner });
  }
  return out;
}

function legal(state: KasinoState, player: PlayerIndex): KasinoMove[] {
  if (state.phase !== 'playing' || player !== state.current) return [];
  const out: KasinoMove[] = [];
  const building = state.config.buildingCasino;
  const ownBuild = building ? (state.builds ?? []).find((b) => b.owner === player) : undefined;
  for (const c of sortCards(state.hands[player])) {
    out.push(...captureMoves(state, c, ownBuild));
    if (building) out.push(...buildMoves(state, player, c, ownBuild));
    if (!ownBuild) out.push({ type: 'trail', cards: [c] });
  }
  return out;
}

/**
 * Laittoman kasino-/laistokasinosiirron selitys (sääntökoodit eng.rule.casino.*), yhteinen molemmille peleille.
 * `own` = pelaajan käsikortit, `table` = irtokortit pöydässä, `buildCards` = rakennuksissa olevat kortit.
 */
export function explainCasinoMove(
  move: { type: string; cards?: Card[]; take?: Card[] },
  own: readonly Card[],
  table: readonly Card[],
  buildCards: readonly Card[],
  config: CaptureOptionsConfig,
  extra: { ownBuild?: boolean; mustCapture?: boolean; hasCapture?: boolean; building?: boolean },
): RuleCode | null {
  const cards = move.cards;
  if (!Array.isArray(cards) || cards.length === 0) return null;
  if (cards.length > 1) return { code: 'casino.oneCardAtATime' };
  const c = cards[0];
  if (!own.includes(c)) return null;
  if (move.type === 'trail') {
    if (extra.ownBuild) return { code: 'casino.ownBuildFirst' };
    if (extra.mustCapture && extra.hasCapture) return { code: 'casino.mustCapture' };
    return null;
  }
  if (move.type === 'build') return extra.building ? null : { code: 'casino.noBuilding' };
  if (move.type === 'capture') {
    const take = move.take;
    if (!Array.isArray(take) || take.length === 0) return null;
    const pool = [...table, ...buildCards];
    if (!take.every((t) => pool.includes(t))) return null;
    const ok = captureOptions(table, c, config).some((o) => canonicalJson(o) === canonicalJson(sortCards(take)));
    return ok ? null : { code: 'casino.captureSum', params: { value: handValue(c) } };
  }
  return null;
}

function explainIllegal(state: KasinoState, player: PlayerIndex, move: KasinoMove): RuleCode | null {
  const building = state.config.buildingCasino;
  const ownBuild = building && (state.builds ?? []).some((b) => b.owner === player);
  return explainCasinoMove(move, state.hands[player], state.table, (state.builds ?? []).flatMap((b) => b.cards), state.config, { ownBuild, building });
}

function init(partialConfig: KasinoConfig, numPlayers: number, seed: Seed, dealer?: PlayerIndex): KasinoState {
  checkPlayerCount(kasino, numPlayers);
  const config = resolveConfig<KasinoConfig>(configSchema, partialConfig);
  if (config.partnership && numPlayers !== 4) {
    throw new ConfigError('Kasino: pareittain voi pelata vain neljällä pelaajalla');
  }
  if (config.removeEightCards && numPlayers !== 2) {
    throw new ConfigError('Kasino: kahdeksan syrjään pantua korttia vain kaksinpelissä');
  }
  const units = numUnits(config, numPlayers);
  const state: KasinoState = {
    game: 'kasino',
    config,
    numPlayers,
    rng: seedRng(seed),
    phase: 'playing',
    result: null,
    hands: [],
    table: [],
    builds: [],
    deck: [],
    removed: [],
    captured: [],
    mokit: [],
    bonus: [],
    scores: Array.from({ length: units }, () => 0),
    carryCards: 0,
    carrySpades: 0,
    dealer: dealer ?? numPlayers - 1,
    current: 0,
    lastCapturer: null,
    dealNo: 1,
    dead: [],
    scoresAtDealStart: [],
  };
  startDeal(state);
  return state;
}

function apply(state: KasinoState, player: PlayerIndex, move: KasinoMove): ApplyResult<KasinoState> {
  const m = requireLegal<KasinoConfig, KasinoState, KasinoMove>(kasino, state, player, move);
  const s = clone(state);
  const cfg = s.config;
  const events: GameEvent[] = [];
  const card = m.cards[0];
  s.hands[player] = removeCards(s.hands[player], [card]);
  const unit = unitOf(cfg, player);
  s.builds = s.builds ?? [];
  if (m.type === 'build') {
    if (m.onto !== undefined) {
      const b = s.builds.find((x) => x.owner === m.onto) as KasinoBuild;
      b.cards.push(card);
      b.value = m.value as number;
      b.owner = player;
      events.push({ type: 'buildIncrease', player, card, onto: m.onto, value: b.value });
    } else {
      const take = m.take as Card[];
      s.table = removeCards(s.table, take);
      const own = s.builds.find((x) => x.owner === player);
      if (own) {
        own.cards.push(card, ...take);
        own.parts += 1;
      } else {
        s.builds.push({ cards: [card, ...take], value: m.value as number, owner: player, parts: 1 });
      }
      events.push({ type: 'build', player, card, take: [...take], value: m.value as number, multi: own !== undefined });
    }
  } else if (m.type === 'trail') {
    s.table.push(card);
    events.push({ type: 'trail', player, card });
  } else {
    const take = m.take as Card[];
    const takenBuilds = s.builds.filter((b) => b.cards.every((x) => take.includes(x)));
    s.builds = s.builds.filter((b) => !takenBuilds.includes(b));
    s.table = removeCards(s.table, take.filter((x) => !takenBuilds.some((b) => b.cards.includes(x))));
    s.captured[unit].push(card, ...take);
    s.lastCapturer = player;
    events.push({
      type: 'capture',
      player,
      card,
      take: [...take],
      captureGroups: captureGroups(take, card, cfg),
      captureValue: handValue(card),
      ...(takenBuilds.length > 0 ? { builds: takenBuilds.length } : {}),
    });
    if (s.table.length === 0 && s.builds.length === 0) {
      const lastDeal = s.deck.length === 0;
      const blocked =
        (lastDeal && !cfg.mokkiInLastDeal) || (cfg.noMokkiAfter10 && s.scoresAtDealStart[unit] >= 10);
      const before = s.mokit;
      s.mokit = mokkiAfterSweep(s.mokit, unit, { mode: cfg.mokkiMode, blocked });
      if (s.mokit[unit] > before[unit] || s.mokit.some((v, i) => v !== before[i])) {
        events.push({ type: 'mokki', player, mokit: [...s.mokit], ...mokkiChange(before, s.mokit, unit) });
      }
    }
    if (cfg.stopImmediately) {
      const prov = partialPoints(s.captured[unit], s.mokit[unit], s.bonus[unit]) + s.scores[unit];
      const hit = cfg.exactTarget ? prov === cfg.targetScore : prov >= cfg.targetScore;
      if (hit) {
        const scores = [...s.scores];
        scores[unit] = prov;
        const rs = scoreRound({
          piles: s.captured,
          mokit: s.mokit,
          bonus: s.bonus,
          carryCards: 0,
          carrySpades: 0,
          splitTies: true,
          cardPoints: 0,
          spadePoints: 0,
        });
        const partial = buildDealSummary({
          dealNo: s.dealNo,
          piles: s.captured,
          parts: rs.parts,
          points: rs.points,
          cumulative: scores,
          removed: s.removed ?? [],
          dead: s.dead,
          config: cfg,
          numPlayers: s.numPlayers,
          complete: false,
        });
        finish(s, [unit], scores, events, partial);
        return { state: s, events };
      }
    }
  }
  if (cfg.refillImmediately && s.deck.length > 0) {
    const drawn = s.deck.pop() as Card;
    s.hands[player].push(drawn);
    events.push({ type: 'draw', player, card: drawn, visibleTo: [player] });
  }
  if (s.hands.every((h) => h.length === 0)) {
    if (s.deck.length > 0) {
      for (let p = 0; p < s.numPlayers; p++) {
        const dealt = s.deck.splice(s.deck.length - HAND_SIZE, HAND_SIZE);
        s.hands[p] = dealt;
        events.push({ type: 'dealHand', player: p, cards: [...dealt], visibleTo: [p] });
      }
      events.push({ type: 'dealMore', deckCount: s.deck.length });
      s.current = (s.dealer + 1) % s.numPlayers;
    } else {
      endDeal(s, events);
    }
  } else {
    s.current = nextSeat(s, player);
  }
  return { state: s, events };
}

function view(state: KasinoState, viewer: Viewer): KasinoView {
  const cfg = state.config;
  const players: PlayerView[] = state.hands.map((h, p) => {
    const u = unitOf(cfg, p);
    const pv: PlayerView = {
      handCount: h.length,
      score: state.scores[u],
      info: {
        'Mökit': state.mokit[u],
      },
      infoMsg: { 'Mökit': msg('eng.casino.info.sweeps') },
    };
    if (viewer === p) pv.hand = sortCards(h);
    return pv;
  });
  const piles: PileView[] = [
    { id: 'table', ...labelOf('eng.common.pile.table'), cards: [...state.table], count: state.table.length },
    { id: 'deck', ...labelOf('eng.common.pile.deck'), cards: [], count: state.deck.length },
  ];
  for (const b of state.builds ?? []) {
    piles.push({
      id: `build-${b.owner}`,
      ...labelOf(b.parts > 1 ? 'eng.kasino.pile.buildMulti' : 'eng.kasino.pile.build', { value: b.value, seat: b.owner + 1 }),
      cards: [...b.cards],
      count: b.cards.length,
    });
  }
  state.captured.forEach((cs, u) => {
    piles.push(takenPileView(u, cs, cfg.partnership, state.phase === 'finished'));
  });
  const removedPile = removedPileView(state.removed ?? [], state.phase === 'finished');
  if (removedPile) piles.push(removedPile);
  if (state.dead.length > 0) {
    piles.push({ id: 'dead', ...labelOf('eng.casino.pile.dead'), cards: [...state.dead], count: state.dead.length });
  }
  const status =
    state.phase === 'finished'
      ? finishedStatus(state.result)
      : statusOf('eng.kasino.status', {
          deal: state.dealNo,
          seat: state.current + 1,
          scores: state.scores.join(' – '),
          target: cfg.targetScore,
        });
  return {
    game: state.game,
    viewer,
    numPlayers: state.numPlayers,
    phase: state.phase,
    result: state.result,
    activePlayers: activePlayers(state),
    players,
    piles,
    ...status,
    dealNo: state.dealNo,
    unitScores: [...state.scores],
    builds: (state.builds ?? []).map((b) => ({ ...b, cards: [...b.cards] })),
  };
}

function activePlayers(state: KasinoState): PlayerIndex[] {
  return state.phase === 'playing' ? [state.current] : [];
}

function moveMsg(move: KasinoMove): Msg {
  if (move.type === 'trail') return msg('eng.casino.move.trail', { moveCard: move.cards[0] });
  if (move.type === 'build') {
    if (move.onto !== undefined) {
      return msg('eng.kasino.move.raise', { moveCard: move.cards[0], seat: move.onto + 1, value: move.value ?? 0 });
    }
    return msg(move.multi ? 'eng.kasino.move.buildMulti' : 'eng.kasino.move.build', {
      value: move.value ?? 0,
      partsCardsSum: [move.cards[0], ...(move.take ?? [])].join(','),
    });
  }
  return msg('eng.casino.move.capture', { moveCard: move.cards[0], takeCards: (move.take ?? []).join(',') });
}

function moveDetails(state: KasinoState, player: PlayerIndex, move: KasinoMove): Record<string, unknown> | undefined {
  if (move.type !== 'capture') return undefined;
  const take = move.take ?? [];
  const unit = unitOf(state.config, player);
  const clearsTable = take.length === state.table.length + (state.builds ?? []).flatMap((b) => b.cards).length;
  const lastDeal = state.deck.length === 0;
  const blocked =
    (lastDeal && !state.config.mokkiInLastDeal) ||
    (state.config.noMokkiAfter10 && state.scoresAtDealStart[unit] >= 10);
  const after = clearsTable
    ? mokkiAfterSweep(state.mokit, unit, { mode: state.config.mokkiMode, blocked })
    : state.mokit;
  return {
    captureGroups: captureGroups(take, move.cards[0], state.config),
    captureValue: handValue(move.cards[0]),
    mokki: after[unit] > state.mokit[unit],
    mokkiCancelled: mokkiChange(state.mokit, after, unit).cancelled,
  };
}

export const kasino: GameModule<KasinoConfig, KasinoState, KasinoMove, KasinoView> = {
  id: 'kasino',
  name: 'Kasino',
  nameEn: 'Casino',
  minPlayers: 2,
  maxPlayers: 4,
  defaultPlayers: 2,
  configSchema,
  presets,
  fullDeck: () => standardDeck(),
  init,
  activePlayers,
  legalMoves: legal,
  explainIllegal,
  apply,
  view,
  allCards: (state) => [
    ...state.hands.flat(),
    ...state.table,
    ...(state.builds ?? []).flatMap((b) => b.cards),
    ...state.deck,
    ...(state.removed ?? []),
    ...state.captured.flat(),
    ...state.dead,
  ],
  moveLabel: (move) => renderMsg(moveMsg(move)),
  moveMsg,
  moveDetails,
};
