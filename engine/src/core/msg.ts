// Rakenteinen näyttöviesti (Msg): moottori tuottaa suomenkielisen tekstin (taaksepäin yhteensopiva) ja
// rinnalle { key, params }, jonka asiakas kääntää omalla kielellään. Suomenkielinen teksti muodostetaan
// samasta mallista kuin Msg (ENG_FI), joten teksti ja avain eivät voi erkaantua.
//
// Parametrisopimus (asiakas muotoilee):
//  - paikat 1-pohjaisina numeroina, pisteet/määrät numeroina
//  - parametri jonka nimi päättyy `Card` = korttikoodi (esim. "7H"), `Suit` = maamerkki (C/D/H/S),
//    `Rank` = arvomerkki (A,2..9,T,J,Q,K); renderöijä muuntaa ne nimiksi (avaimet eng.card, eng.suit.*, eng.rank.*)
//    (jokereilla XR ja XB on omat avaimet eng.card.XR ja eng.card.XB)
//  - parametri jonka nimi päättyy `Cards` = korttikoodit pilkulla erotettuna ("7H,KS") -> nimet ", "-erotettuna;
//    `CardsSum` = sama " + "-erotettuna
//  - parametri jonka nimi päättyy `Key` = toisen katalogiavaimen nimi (esim. aceKey: 'eng.ristiseiska.ace.low'),
//    jonka renderöijä kääntää paikan päällä
//  - parametri jonka nimi päättyy `Seats` = paikkojen 1-pohjainen luettelo "1,3" -> "paikka 1, paikka 3"
//    (eng.common.seatLower)
//  - parametri `turn` (1-pohjainen paikka) = tilarivin alkuun tulee "Paikan N vuoro: " (eng.common.turn);
//    asiakas voi korvata sen omalla muotoilullaan (esim. "Sinun vuorosi: ")
//  - parametri `count` valitsee monikkomuodon (avain.one / avain.other, Intl.PluralRules)

import { isJoker } from './cards.ts';
import { ENG_EN } from '../i18n/msg-en.ts';
import { ENG_FI } from '../i18n/msg-fi.ts';

export type MsgParams = Record<string, string | number>;

export interface Msg {
  key: string;
  params?: MsgParams;
}

export type MsgLang = 'fi' | 'en';
export type Translate = (key: string, params?: MsgParams) => string;

export function msg(key: string, params?: MsgParams): Msg {
  return params === undefined ? { key } : { key, params };
}

export function interpolate(template: string, params: MsgParams | undefined): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

const rulesCache = new Map<string, Intl.PluralRules>();
function pluralCategory(lang: string, n: number): Intl.LDMLPluralRule {
  let r = rulesCache.get(lang);
  if (!r) rulesCache.set(lang, (r = new Intl.PluralRules(lang)));
  return r.select(n);
}

type Dict = Readonly<Record<string, string>>;

/** Malli annetulle sanakirjalle (monikko `avain.<luokka>`/`avain.other`, sitten `avain`). Puuttuva -> fi -> avain. */
function translateIn(dict: Dict, lang: string, key: string, params?: MsgParams): string {
  const count = params?.count;
  let tpl: string | undefined;
  if (typeof count === 'number') tpl = dict[`${key}.${pluralCategory(lang, count)}`] ?? dict[`${key}.other`];
  tpl ??= dict[key] ?? (ENG_FI as Dict)[key] ?? key;
  return interpolate(tpl, params);
}

/** Moottorin oma kääntäjä (fi/en). */
export function engineTranslate(lang: MsgLang): Translate {
  const dict: Dict = lang === 'en' ? ENG_EN : ENG_FI;
  return (key, params) => translateIn(dict, lang, key, params);
}

/** Korvaa `*Card`/`*Suit`/`*Rank`-parametrit nimillä annetulla kääntäjällä. */
export function expandParams(params: MsgParams | undefined, tr: Translate): MsgParams | undefined {
  if (!params) return params;
  const out: MsgParams = {};
  for (const [k, v] of Object.entries(params)) {
    const cardName = (c: string): string =>
      isJoker(c) ? tr(`eng.card.${c}`) : tr('eng.card', { suit: tr(`eng.suit.${c[1]}`), rank: tr(`eng.rank.${c[0]}`) });
    if (typeof v === 'string' && (k.endsWith('CardsSum') || k.endsWith('Cards'))) {
      out[k] = v === '' ? '' : v.split(',').map(cardName).join(k.endsWith('CardsSum') ? ' + ' : ', ');
    } else if (typeof v === 'string' && k.endsWith('Card') && v.length === 2) {
      out[k] = cardName(v);
    } else if (typeof v === 'string' && k.endsWith('Key')) out[k] = tr(v);
    else if (typeof v === 'string' && k.endsWith('Seats')) out[k] = v.split(',').map((n) => tr('eng.common.seatLower', { n })).join(', ');
    else if (typeof v === 'string' && v !== '' && k.endsWith('Suit')) out[k] = tr(`eng.suit.${v}`);
    else if (typeof v === 'string' && v !== '' && k.endsWith('Rank')) out[k] = tr(`eng.rank.${v}`);
    else out[k] = v;
  }
  return out;
}

/** Renderöi viestin kääntäjällä (huomioi `turn`-parametrin). */
export function renderMsgWith(m: Msg, tr: Translate): string {
  const { turn, ...rest } = m.params ?? {};
  const text = tr(m.key, expandParams(Object.keys(rest).length > 0 ? rest : undefined, tr));
  return typeof turn === 'number' ? tr('eng.common.turn', { seat: turn, rest: text }) : text;
}

export function renderMsg(m: Msg, lang: MsgLang = 'fi'): string {
  return renderMsgWith(m, engineTranslate(lang));
}

// ---- Apurit: suomenkielinen teksti + Msg samasta mallista ----

export function labelOf(key: string, params?: MsgParams): { label: string; labelMsg: Msg } {
  const m = msg(key, params);
  return { label: renderMsg(m), labelMsg: m };
}

export function statusOf(key: string, params?: MsgParams): { status: string; statusMsg: Msg } {
  const m = msg(key, params);
  return { status: renderMsg(m), statusMsg: m };
}

export function summaryOf(key: string, params?: MsgParams): { summary: string; summaryMsg: Msg } {
  const m = msg(key, params);
  return { summary: renderMsg(m), summaryMsg: m };
}

/** Pelin päättyessä tilarivi = tuloksen yhteenveto (tai oletusteksti, jos tulosta ei ole). */
export function finishedStatus(
  result: { summary: string; summaryMsg?: Msg } | null,
  fallbackKey = 'eng.common.gameEnded',
): { status: string; statusMsg?: Msg } {
  if (!result) return statusOf(fallbackKey);
  return result.summaryMsg ? { status: result.summary, statusMsg: result.summaryMsg } : { status: result.summary };
}

// ---- Tulosviesti pelaajien nimillä ----
// Tulosviestien perusmallit sanovat "Paikka 2 voitti" (moottori tuntee vain paikkanumerot). Asiakas voi näyttää nimet:
// jos avaimelle on `<avain>.named`-malli, sen paikkaparametrit korvataan nimillä.
// Taulukko: avain -> { paikkaparametri: nimiparametri }. Arvo on yksi paikka (1-pohjainen) tai luettelo "1,3" / pari "1+3".
// Luettelo-parametri (winnerSeats) tulee nimiparametriin `names`; mallit sanamuodoltaan yksikkö/monikko-neutraaleja.

const NAMED_SEATS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'eng.paskahousu.result.loser': { seat: 'seat' },
  'eng.ramina.result.win': { seat: 'seat' },
  'eng.ramina.result.winPot': { seat: 'seat' },
  'eng.ristiseiska.status.pending': { from: 'from', to: 'to' },
  'eng.ristiseiska.status.pending.ace': { from: 'from', to: 'to' },
  'eng.ristiseiska.status.start': { seat: 'seat' },
  'eng.ristiseiska.status.start.ace': { seat: 'seat' },
  'eng.ristiseiska.status.turn': { seat: 'seat' },
  'eng.ristiseiska.status.turn.ace': { seat: 'seat' },
  'eng.ristiseiska.result.win': { seat: 'seat' },
  'eng.ristiseiska.result.win.ace': { seat: 'seat' },
  'eng.ristiseiska.result.winScored': { seat: 'seat' },
  'eng.ristiseiska.result.winScored.ace': { seat: 'seat' },
  'eng.seiskanvaihto.result.win': { seat: 'seat' },
  'eng.seiskanvaihto.result.stalled': { winnerSeats: 'names' },
  'eng.marjapussi.result.pair.1': { a: 'a' },
  'eng.marjapussi.result.pair.2': { a: 'a', b: 'b' },
  'eng.marjapussi.result.seat.1': { a: 'a' },
  'eng.marjapussi.result.seat.2': { a: 'a', b: 'b' },
  'eng.marjapussi.result.seat.3': { a: 'a', b: 'b', c: 'c' },
  ...Object.fromEntries(['match', 'attackers', 'declarers'].map((k) => [`eng.tractor.result.${k}`, { w1: 'w1', w2: 'w2' }])),
  ...Object.fromEntries(
    ['kusilappi', 'lappi', 'kusi', 'lost'].map((k) => [`eng.ristikontra.result.${k}`, { w1: 'w1', w2: 'w2', l1: 'l1', l2: 'l2' }]),
  ),
};

/** Paikka(luettelo) nimiksi: 5 -> nimi, "1,3" -> "A, C", "1+3" -> "A + C". Tuntematon muoto jää ennalleen. */
function seatNames(v: string | number, name: (seat: number) => string): string {
  if (typeof v === 'number') return name(v - 1);
  const sep = v.includes('+') ? ' + ' : ', ';
  const parts = v.split(/[+,]/);
  return parts.every((p) => /^\d+$/.test(p)) ? parts.map((p) => name(Number(p) - 1)).join(sep) : v;
}

/**
 * Tulosviesti nimillä: `.named`-versio viestistä, jossa paikkanumerot on korvattu `name`-funktion nimillä (paikka 0-pohjainen),
 * tai undefined jos viestille ei ole nimettyä muotoa (kutsuja näyttää silloin alkuperäisen viestin).
 */
export function namedResultMsg(m: Msg | undefined, name: (seat: number) => string): Msg | undefined {
  const map = m && NAMED_SEATS[m.key];
  if (!m || !map) return undefined;
  const dict = ENG_FI as Dict;
  const params: MsgParams = { ...m.params };
  for (const [from, to] of Object.entries(map)) {
    const v = params[from];
    if (v === undefined) return undefined;
    delete params[from];
    params[to] = seatNames(v, name);
  }
  const key = `${m.key}.named`;
  if (!(key in dict)) return undefined;
  return { key, params };
}
