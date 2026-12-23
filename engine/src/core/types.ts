// Sääntömoottorin yhteinen rajapinta. Jokainen peli on GameModule, joka on
// puhdas ja deterministinen: tila = init(config, pelaajat, siemen) + siirrot.
// Tilan on oltava JSON-serialisoitavaa dataa (ei luokkia, Map/Set, undefined-kenttiä
// joilla on merkitystä), jotta palvelin voi tallentaa ja toistaa sen.

import type { Card } from './cards.ts';
import type { Msg } from './msg.ts';
import type { RngState, Seed } from './rng.ts';

export type PlayerIndex = number;
export type Viewer = PlayerIndex | 'spectator';

// ---------- VariantConfig-skeema (JSON Schema -osajoukko) ----------

export interface ConfigProperty {
  type: 'boolean' | 'integer' | 'string';
  /** Lyhyt suomenkielinen nimi sääntöeditoriin ja hover-yhteenvetoon. */
  title: string;
  /** Englanninkielinen title (web/iOS käyttävät kun kieli on en; moottorin testi vaatii sen kaikille kentille). */
  titleEn?: string;
  description?: string;
  /** Englanninkielinen description (pakollinen kun description on annettu). */
  descriptionEn?: string;
  default: boolean | number | string;
  /** Sallitut arvot (integer/string). */
  enum?: readonly (number | string)[];
  /** enum-arvojen näyttönimet, sama järjestys kuin enum. */
  enumTitles?: readonly string[];
  /** Englanninkieliset enumTitles (sama järjestys). */
  enumTitlesEn?: readonly string[];
  minimum?: number;
  maximum?: number;
  /** true = näytetään editorissa mutta ei muokattavissa (esim. laistokasinon mustCapture). */
  readOnly?: boolean;
  /**
   * true = avain on skeemassa ja palvelin hyväksyy sen (yhteensopivuus), mutta sääntöeditori
   * ja sääntöyhteenveto eivät näytä sitä. Oletus false.
   */
  hidden?: boolean;
}

export interface ConfigSchema {
  type: 'object';
  properties: Record<string, ConfigProperty>;
}

export interface ConfigPreset<C> {
  id: string;
  /** Näyttönimi, esim. "Perinteinen". */
  name: string;
  /** Englanninkielinen näyttönimi. */
  nameEn: string;
  config: Partial<C>;
  /** Pöydän oletuspaikkamäärä tällä esiasetuksella (puuttuu = pelin defaultPlayers). */
  players?: number;
}

// ---------- Tila, siirrot, tapahtumat ----------

export interface GameResult {
  /** Voittajat (voi olla tyhjä peleissä, joissa on vain häviäjä). */
  winners: PlayerIndex[];
  /** Häviäjät (esim. paskahousu). */
  losers: PlayerIndex[];
  /** Pisteet paikoittain, jos pelissä on pisteet. */
  scores?: number[];
  /** Suomenkielinen yhden rivin kuvaus, esim. "Paikka 2 on paskahousu". */
  summary: string;
  /** Sama rakenteisena viestinä (asiakas kääntää; summary säilyy suomenkielisenä). */
  summaryMsg?: Msg;
  /** Pelikohtaiset lisätiedot (esim. ristikontran "kusilappi"). */
  details?: Record<string, unknown>;
}

export interface BaseState<C> {
  /** GameModule.id */
  game: string;
  config: C;
  numPlayers: number;
  /** RNG:n tila; kaikki satunnaisuus (jaot, uudelleensekoitukset) kulkee tämän kautta. */
  rng: RngState;
  phase: 'playing' | 'finished';
  result: GameResult | null;
}

export interface BaseMove {
  type: string;
  /** Sopimus: jos siirto koskee käsikortteja, ne ovat tässä kentässä. */
  cards?: Card[];
}

export interface GameEvent {
  type: string;
  player?: PlayerIndex;
  /** Jos annettu, tapahtuma näytetään vain näille paikoille (piilotettu tieto). Puuttuu = kaikille. */
  visibleTo?: PlayerIndex[];
  [key: string]: unknown;
}

export interface ApplyResult<S> {
  state: S;
  events: GameEvent[];
}

// ---------- Näkymä ----------

export interface PlayerView {
  /** Käsikorttien määrä (kaikille näkyvä). */
  handCount: number;
  /** Käsikortit; vain katsojan oma paikka (tai avoimet kädet). */
  hand?: Card[];
  score?: number;
  /** Pelikohtaiset näytettävät tiedot, esim. { mökit: 2, tikit: 3 }. */
  info?: Record<string, string | number | boolean>;
  /** info-avainten (suomenkielisten) rakenteiset nimet asiakkaan kääntämiseksi; avain = info-avain. */
  infoMsg?: Record<string, Msg>;
  /** Merkkijonomuotoisten info-arvojen rakenteiset vastineet (avain = info-avain), jos arvo on näyttöteksti. */
  infoValueMsg?: Record<string, Msg>;
}

export interface PileView {
  id: string;
  /** Suomenkielinen nimi, esim. "Pakka", "Pino", "Pöytä". */
  label: string;
  /** Sama rakenteisena viestinä (asiakas kääntää; label säilyy suomenkielisenä). */
  labelMsg?: Msg;
  /** Tälle katsojalle näkyvät kortit (järjestys pelikohtainen, viimeinen = päällimmäinen). */
  cards: Card[];
  /** Korttien kokonaismäärä pinossa, myös piilossa olevat. */
  count: number;
}

export interface BaseView {
  game: string;
  viewer: Viewer;
  numPlayers: number;
  phase: 'playing' | 'finished';
  result: GameResult | null;
  /** Paikat, joiden pitää toimia nyt (yleensä yksi). */
  activePlayers: PlayerIndex[];
  players: PlayerView[];
  piles: PileView[];
  /** Suomenkielinen tilarivi, esim. "Valtti: hertta". */
  status?: string;
  /** status rakenteisena viestinä (asiakas kääntää; status säilyy suomenkielisenä). */
  statusMsg?: Msg;
}

// ---------- Sääntökoodi (laittoman siirron syy) ----------

/**
 * Laittoman siirron syy sääntökoodina, jonka asiakkaat lokalisoivat (fi/en). `code` on muotoa `<peli|generic>.<nimi>`
 * (esim. `paskahousu.lowerRank`); käännösavain on `eng.rule.<code>` moottorin katalogeissa ja params noudattavat
 * Msg-parametrisopimusta (`*Rank` = arvomerkki, `*Suit` = maamerkki jne., ks. core/msg.ts). Koodi ja parametrit
 * saavat sisältää vain tiedon, jonka siirron yrittäjä jo tietää tai joka on julkista (ei muiden käsikortteja).
 */
export interface RuleCode {
  code: string;
  params?: Record<string, string | number>;
}

// ---------- Pelimoduuli ----------

export interface GameModule<
  C extends object = any,
  S extends BaseState<C> = any,
  M extends BaseMove = any,
  V extends BaseView = any,
> {
  id: string;
  /** Näyttönimi, esim. "Paskahousu". */
  name: string;
  /** Englanninkielinen näyttönimi. */
  nameEn: string;
  minPlayers: number;
  maxPlayers: number;
  /** Uuden pöydän oletuspaikkamäärä (puuttuu = vanha käytäntö: min(4, maxPlayers)). */
  defaultPlayers?: number;
  configSchema: ConfigSchema;
  presets: ConfigPreset<C>[];
  /**
   * Valinnainen: arvot asetuksille, jotka lisättiin schemaan sen jälkeen kun pöytä tallennettiin. Palvelin
   * täyttää ne restoressa puuttuviin avaimiin ennen replayta, jotta vanhat pelit toistuvat entisillä säännöillä
   * (uusi oletus ei muuta niiden laillisuutta).
   */
  legacyConfigDefaults?: Partial<C>;

  /** Koko pakka tällä konfiguraatiolla (korttien säilyvyystestiä varten). */
  fullDeck(config: C, numPlayers: number): Card[];
  /**
   * Heittää ConfigError-virheen, jos pelaajamäärä tai config ei kelpaa. Valinnainen `dealer` = ensimmäisen jaon jakaja
   * (paikka); puuttuessa pelin oletusjakaja (`initialDealer`), joten vanhat replayt toistuvat entisellään. Aloittaja on
   * jakajan vasemmalla puolella (dealer + 1), ellei pelin sääntö määrää aloittajaa muuten (esim. ristiseiska: ♣7).
   */
  init(config: C, numPlayers: number, seed: Seed, dealer?: PlayerIndex): S;
  /** Valinnainen: oletusjakaja, kun `init` kutsutaan ilman `dealer`ia (oletus: viimeinen paikka, jolloin paikka 0 aloittaa). */
  initialDealer?(numPlayers: number): PlayerIndex;
  /** Paikat, joilla on nyt siirtovuoro. Tyhjä vain kun phase === 'finished'. */
  activePlayers(state: S): PlayerIndex[];
  /**
   * Valinnainen: paikat, joiden vuoroa peli odottaa (vuoroaika, push, pakotettu aikakatkaisusiirto).
   * Oletus = activePlayers. Käytetään peleissä, joissa vuoron ulkopuolinen pelaaja voi myös tehdä siirron
   * (paskahousun valepaskan epäily): `turnPlayers` on osajoukko `activePlayers`ista.
   */
  turnPlayers?(state: S): PlayerIndex[];
  /**
   * Valinnainen, aikariippumaton vihje: siirto, jonka palvelin saa pelata `seat`-paikan puolesta, jos
   * kukaan ei tee mitään `delayMs` millisekunnin kuluessa (paskahousun valepaskassa ilmoitetun kaadon
   * automaattinen accept). Moottori ei itse mittaa aikaa; palvelin ajastaa ja pelaa siirron tavallisen
   * siirtojonon kautta (siirto tallentuu event logiin, joten replay pysyy samana).
   */
  autoMove?(state: S): { move: M; seat: PlayerIndex; delayMs: number } | null;
  /**
   * Kaikki lailliset siirrot kanonisessa muodossa (ks. canonicalMove). Aktiivisella
   * pelaajalla lista ei saa olla tyhjä: jos mitään ei voi tehdä, on oltava ohi-/nostosiirto.
   */
  legalMoves(state: S, player: PlayerIndex): M[];
  /**
   * Valinnainen: pelille, jonka kaikkia laillisia siirtoja ei voi luetella (Tractor). legalMoves on silloin edustava
   * otos: jokainen kortti, joka voi olla osa laillista siirtoa, on ainakin yhdessä listan siirrossa, ja listalla on
   * vähintään kaksi siirtoa, jos laillisia on useampi kuin yksi. matchMove hyväksyy myös otoksen ulkopuoliset
   * säännönmukaiset siirrot (korttien järjestyksellä ei ole väliä) ja palauttaa kanonisen siirron, tai null, jos siirto
   * on laiton. Syöte tulee asiakkaalta, joten sen muotoon ei saa luottaa. Kutsutaan vain aktiiviselle pelaajalle.
   */
  matchMove?(state: S, player: PlayerIndex, move: M): M | null;
  /**
   * Valinnainen: kun `move` on jo todettu laittomaksi aktiivisen pelaajan siirroksi (ei ole legalMoves-listassa),
   * palauttaa sen estävän säännön koodina; null = ei tunnistettu (yleinen `generic.illegal`). Ei saa vuotaa
   * piilotietoa (vain pelaajan omat kortit ja julkinen tila). Käytä `explainMove`a (core/moves.ts).
   */
  explainIllegal?(state: S, player: PlayerIndex, move: M): RuleCode | null;
  /** Ei muuta syötetilaa. Heittää IllegalMoveError, jos siirto ei ole legalMoves-listassa eikä matchMove hyväksy sitä. */
  apply(state: S, player: PlayerIndex, move: M): ApplyResult<S>;
  /** Katsojakohtainen näkymä; ei saa sisältää muiden käsikortteja eikä pakan järjestystä. */
  view(state: S, viewer: Viewer): V;
  /** Jokainen pelin kortti täsmälleen kerran (kädet, pinot, poistetut…) = fullDeck monijoukkona. */
  allCards(state: S): Card[];
  /** Suomenkielinen painikkeen teksti siirrolle, esim. "Nosta pino". */
  moveLabel(move: M): string;
  /** Sama rakenteisena viestinä (asiakas kääntää); moveLabel = renderMsg(moveMsg(move)). */
  moveMsg?(move: M): Msg;
  /** Julkinen, vain esitykseen tarkoitettu siirtometadata; ei ole osa asiakkaan lähettämää siirtoa. */
  moveDetails?(state: S, player: PlayerIndex, move: M): Record<string, unknown> | undefined;
}

export class IllegalMoveError extends Error {
  override name = 'IllegalMoveError';
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}
