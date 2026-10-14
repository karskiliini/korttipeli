// Pelikohtaiset tapahtumatekstit (game.event) suomeksi. Peilaa iOS:n EventText.swift.
// Tyyppi tulkitaan pelin id:n mukaan, koska sama tyyppinimi voi tarkoittaa eri asiaa eri peleissä.

import type { GameEvent } from '@korttipeli/engine';
import type { TableNoticeKind } from '@korttipeli/protocol';
import { isCard, suitName, symbolLabel } from './cards.ts';

type Namer = (seat: number) => string;

const VERBS: Record<string, string> = {
  play: 'pelasi', draw: 'nosti', drawn: 'nosti', pass: 'ohitti', pickUp: 'otti pinon', burn: 'poltti pinon',
  deadPile: 'kuolleen pino', trail: 'jätti pöytään', capture: 'otti', seven: 'pelasi seiskan', tryDeck: 'kokeili pakkaa',
  trickWon: 'voitti tikin', trick: 'tikki', out: 'pääsi pois', win: 'voitti', rest: 'lepäsi', exchange: 'vaihtoi',
  declare: 'ilmoitti', ask: 'kysyi', answer: 'vastasi', playFromDeck: 'pelasi pakasta', lappu: 'otti lapun',
  deal: 'jako', dealHand: 'jako', newDeal: 'uusi jako', newRound: 'uusi kierros', gameEnd: 'peli päättyi',
  gameOver: 'peli päättyi', reveal: 'paljasti', mokki: 'mökki',
};

export function cardsText(v: unknown): string | null {
  if (typeof v === 'string') return isCard(v) ? symbolLabel(v) : null;
  if (Array.isArray(v)) {
    const t = v.filter((x): x is string => typeof x === 'string' && isCard(x)).map(symbolLabel);
    return t.length > 0 ? t.join(' ') : null;
  }
  return null;
}

/** Yleinen muoto tuntemattomille peleille/tyypeille. */
export function genericLine(ev: GameEvent, name: Namer): string | null {
  if (typeof ev.type !== 'string') return null;
  const parts: string[] = [];
  if (typeof ev.player === 'number') parts.push(name(ev.player));
  parts.push(VERBS[ev.type] ?? ev.type);
  const c = cardsText(ev.cards) ?? cardsText(ev.card);
  if (c) parts.push(c);
  const take = cardsText(ev.take);
  if (take) parts.push(`(${take})`);
  if (ev.cards === undefined && ev.card === undefined && typeof ev.count === 'number') parts.push(`×${ev.count}`);
  return parts.join(' ');
}

class Ctx {
  readonly ev: GameEvent;
  readonly resolve: Namer;
  constructor(ev: GameEvent, resolve: Namer) {
    this.ev = ev;
    this.resolve = resolve;
  }
  int(k: string): number | undefined {
    const v = this.ev[k];
    return typeof v === 'number' && Number.isInteger(v) ? v : undefined;
  }
  str(k: string): string | undefined {
    const v = this.ev[k];
    return typeof v === 'string' ? v : undefined;
  }
  bool(k: string): boolean {
    return this.ev[k] === true;
  }
  get player(): string | undefined {
    const p = this.int('player');
    return p === undefined ? undefined : this.resolve(p);
  }
  get actor(): string {
    return this.player ?? 'Joku';
  }
  get isPrivate(): boolean {
    return this.ev.visibleTo !== undefined;
  }
  get cards(): string | undefined {
    return cardsText(this.ev.card) ?? cardsText(this.ev.cards) ?? undefined;
  }
  /** Kortit näytetään vain julkisissa tapahtumissa. */
  get card(): string | undefined {
    return this.isPrivate ? undefined : this.cards;
  }
  get count(): number | undefined {
    return this.int('count');
  }
  get suit(): string | undefined {
    const s = this.str('suit');
    return s === undefined ? undefined : suitName(s);
  }
  said(text: string, card?: string): string {
    return card ? `${this.actor} ${text} ${card}` : `${this.actor} ${text}`;
  }
  names(k: string): string[] {
    const v = this.ev[k];
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number').map(this.resolve) : [];
  }
}

function drawLine(c: Ctx, single = 'nosti kortin'): string {
  const n = c.count;
  return n === undefined ? c.said(single) : c.said(`nosti ${n} korttia`);
}

/** Valepaskan ilmoitettu arvo (rank-merkki A,2..9,T,J,Q,K) näytettäväksi. */
function claimLabel(ch: string | undefined): string {
  return ch === 'T' ? '10' : (ch ?? '?');
}

function paskahousu(type: string, c: Ctx): string | null {
  switch (type) {
    case 'play':
      if (c.bool('faceDown')) {
        const n = c.count;
        const claim = claimLabel(c.str('claim'));
        return n === 1 ? `${c.actor} löi kortin kuvapuoli alas: ${claim}` : `${c.actor} löi ${n ?? ''} korttia kuvapuoli alas: ${claim}`.replace('  ', ' ');
      }
      return c.said('pelasi', c.card);
    case 'challenge': {
      const t = c.int('target');
      const out = c.bool('outOfTurn') ? ' vuoron ulkopuolelta' : '';
      return t === undefined ? `${c.actor} epäili${out}: Valetta!` : `${c.actor} epäili${out} pelaajan ${c.resolve(t)} ilmoitusta: Valetta!`;
    }
    case 'accept': return c.said('ei epäillyt');
    case 'draw': return drawLine(c);
    case 'drawn': return c.said('nosti kortteja');
    case 'burn': return 'Pino kaatui!';
    case 'pickUp': return c.said('nosti pinon');
    case 'deadPile': return c.said('pelasi kuolleen pinon');
    case 'out': return c.said('pääsi pois');
    case 'reveal':
      if (typeof c.ev.lie === 'boolean') {
        return c.ev.lie ? `${c.actor} jäi kiinni valheesta: ${c.cards ?? ''}`.trim() : `${c.actor} puhui totta: ${c.cards ?? ''}`.trim();
      }
      return c.said('paljasti', c.card);
    case 'swap': {
      const cs = Array.isArray(c.ev.cards) ? c.ev.cards.map((x) => cardsText(x)) : [];
      return cs.length === 2 && cs[0] && cs[1] ? c.said(`vaihtoi ${cs[0]} ↔ ${cs[1]}`) : c.said('vaihtoi pöytäkortin');
    }
    case 'ready': return c.said('on valmis');
    default: return null;
  }
}

function ristikontra(type: string, c: Ctx): string | null {
  switch (type) {
    case 'play': return c.bool('fromDeck') ? c.said('pelasi pakasta', c.card) : c.said('pelasi', c.card);
    case 'trickWon': return c.said(`voitti tikin${c.cards ? `: ${c.cards}` : ''} (${c.int('points') ?? 0} p)`);
    case 'drawCount': return c.count === undefined ? c.said('nosti kortteja') : c.said(`nosti ${c.count} korttia`);
    case 'draw': return c.said('nosti kortteja');
    case 'gameOver': return c.str('summary') ? `Peli päättyi: ${c.str('summary')}` : 'Peli päättyi';
    default: return null;
  }
}

function ristiseiska(type: string, c: Ctx): string | null {
  switch (type) {
    case 'play': return c.said('pelasi', c.card);
    case 'aceEnd': return c.said(`asetti ässän ${c.str('end') === 'low' ? 'pieneksi' : 'suureksi'}`);
    case 'win': return c.said('voitti kierroksen');
    case 'continue': return c.said('jatkaa');
    default: return null;
  }
}

function seiskanvaihto(type: string, c: Ctx): string | null {
  switch (type) {
    case 'play': return c.said('pelasi', c.card);
    case 'seven': return c.suit ? c.said(`vaihtoi maaksi ${c.suit}`) : c.said('pelasi seiskan');
    case 'draw': return drawLine(c);
    case 'drawn': return c.said('nosti kortteja');
    case 'pass': return c.said('ohitti');
    case 'lappu': return c.said('otti lapun');
    case 'lappuPenalty': return c.count === undefined ? c.said('sai lapun rangaistuksen') : c.said(`sai ${c.count} korttia lapun rangaistuksena`);
    case 'reverse': return c.said('vaihtoi kierroksen suunnan');
    case 'reshuffle': return c.count === undefined ? 'Pakka sekoitettiin uudelleen' : `Pakka sekoitettiin uudelleen (${c.count} korttia)`;
    case 'finish': {
      const who = c.names('winners').join(', ');
      return who ? `Pääsi pois: ${who}` : 'Kierros päättyi';
    }
    default: return null;
  }
}

function marjapussi(type: string, c: Ctx): string | null {
  switch (type) {
    case 'deal': {
      const l = c.int('leader');
      return l === undefined ? 'Uusi jako' : `Uusi jako, aloittaja: ${c.resolve(l)}`;
    }
    case 'hand': return c.said('sai kätensä');
    case 'play': return c.said('pelasi', c.card);
    case 'declare': return c.said(`ilmoitti ${c.str('kind') === 'small' ? 'pikkuvaltin' : 'valtin'}: ${c.suit ?? '?'}`);
    case 'ask':
      return c.str('kind') === 'half'
        ? c.said(`kysyi maan ${c.suit ?? '?'} toista puolta`)
        : c.said('kysyi, onko parilla K ja Q samasta maasta');
    case 'answer': return c.suit ? c.said(`vastasi: kyllä (${c.suit})`) : c.said('vastasi: ei');
    case 'trick': {
      const w = c.int('winner');
      const winner = w === undefined ? 'Joku' : c.resolve(w);
      return c.cards ? `${winner} voitti tikin: ${c.cards}` : `${winner} voitti tikin`;
    }
    case 'deal_end': return 'Jako päättyi';
    default: return null;
  }
}

function ramina(type: string, c: Ctx): string | null {
  switch (type) {
    case 'deal': {
      const d = c.int('dealer');
      return d === undefined ? 'Uusi jako' : `Uusi jako, jakaja: ${c.resolve(d)}`;
    }
    case 'trump': return `Valtti: ${c.suit ?? '?'}`;
    case 'decision': return c.str('decision') === 'rest' ? c.said('huilaa') : c.said('osallistuu kierrokseen');
    case 'takeTrump': return c.said('otti valtin', c.card);
    case 'exchange': return c.count === undefined ? c.said('vaihtoi kortteja') : c.said(`vaihtoi ${c.count} korttia`);
    case 'draw': return c.said('nosti kortteja');
    case 'play': return c.said('pelasi', c.card);
    case 'trickWon': return c.said(`voitti tikin${c.int('score') !== undefined ? `, pisteet: ${c.int('score')}` : ''}`);
    case 'burn': return c.int('lostScore') === undefined ? c.said('paloi') : c.said(`paloi ja menetti ${c.int('lostScore')} pistettä`);
    case 'chip': {
      const reason = c.str('reason') ? ` (${c.str('reason')})` : '';
      const pot = c.int('pot') !== undefined ? `, potti ${c.int('pot')}` : '';
      return c.said(`maksoi potiin${reason}${pot}`);
    }
    case 'win': {
      if (c.bool('capped')) return `Peli päättyi, voittaja: ${c.player ?? '?'}`;
      const pot = (c.int('pot') ?? 0) > 0 ? `, potti ${c.int('pot')}` : '';
      return c.said(`voitti pelin${pot}`);
    }
    case 'voidDeal': return 'Jako mitätöitiin, kukaan ei osallistunut';
    case 'lonePlayer': return c.said(`oli ainoa osallistuja ja sai pisteen${c.int('score') !== undefined ? ` (yhteensä ${c.int('score')})` : ''}`);
    default: return null;
  }
}

function cardTable(type: string, c: Ctx): string | null {
  const deck = c.int('deckCount') !== undefined ? ` (pakassa ${c.int('deckCount')} korttia)` : '';
  switch (type) {
    case 'capture': {
      const take = cardsText(c.ev.take);
      return c.said('otti', c.card ? c.card + (take ? ` (${take})` : '') : undefined);
    }
    case 'trail': return c.said('jätti pöytään', c.card);
    case 'build': {
      const v = c.int('value');
      const what = c.ev.multi ? 'monirakennuksen' : 'rakennuksen';
      return c.said(`teki ${what}${v !== undefined ? ` ${v}` : ''}`, c.card);
    }
    case 'buildIncrease': {
      const v = c.int('value');
      return c.said(`korotti rakennuksen${v !== undefined ? ` arvoon ${v}` : ''}`, c.card);
    }
    case 'mokki': return c.said('teki mökin');
    case 'sweepRest': return c.said('korjasi pöydän');
    case 'draw': return c.said('nosti kortteja');
    case 'dealHand': return c.said('sai kortit');
    case 'newDeal': return `Uusi jako${deck}`;
    case 'newRound': return `Uusi kierros${deck}`;
    case 'dealMore': return `Jaettiin lisää kortteja${deck}`;
    case 'dealScore': return c.int('points') !== undefined ? `Jakopisteet: ${c.int('points')}` : 'Jako päättyi';
    case 'roundScore': return 'Kierros päättyi';
    case 'gameEnd': return 'Peli päättyi';
    default: return null;
  }
}

export function eventLine(game: string, ev: GameEvent, name: Namer): string | null {
  if (typeof ev.type !== 'string') return null;
  const c = new Ctx(ev, name);
  let specific: string | null = null;
  switch (game) {
    case 'paskahousu': specific = paskahousu(ev.type, c); break;
    case 'ristikontra': specific = ristikontra(ev.type, c); break;
    case 'ristiseiska': specific = ristiseiska(ev.type, c); break;
    case 'seiskanvaihto': specific = seiskanvaihto(ev.type, c); break;
    case 'marjapussi': specific = marjapussi(ev.type, c); break;
    case 'ramina': specific = ramina(ev.type, c); break;
    case 'kasino':
    case 'laistokasino': specific = cardTable(ev.type, c); break;
  }
  return specific ?? genericLine(ev, name);
}

export function eventLines(game: string, events: readonly GameEvent[], name: Namer, limit = 5): string[] {
  const lines = events.flatMap((e) => eventLine(game, e, name) ?? []);
  return lines.slice(-limit);
}

export function noticeText(kind: TableNoticeKind | string, fallback: string): string | null {
  switch (kind) {
    case 'turn_reminder': return 'Vuorosi odottaa – pian aikaraja!';
    case 'turn_timeout': return 'Aika loppui – botti pelasi siirtosi.';
    case 'autopilot_on': return 'Autopilotti päällä: botti pelaa puolestasi.';
    case 'autopilot_off': return 'Autopilotti pois päältä.';
    case 'replaced_by_bot': return 'Paikkasi siirtyi botille.';
    default: return fallback || null;
  }
}
