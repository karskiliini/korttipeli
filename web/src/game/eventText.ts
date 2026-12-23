// Pelikohtaiset tapahtumatekstit (game.event), käännetty (i18n/fi.ts, en.ts: avaimet `ev.*`). Peilaa iOS:n EventText.swift.
// Tyyppi tulkitaan pelin id:n mukaan, koska sama tyyppinimi voi tarkoittaa eri asiaa eri peleissä.

import { namedResultMsg } from '@korttipeli/engine';
import type { GameEvent, Msg } from '@korttipeli/engine';
import type { TableNoticeKind } from '@korttipeli/protocol';
import { getLocale, hasMessage, t, translateMsg } from '../i18n/index.ts';
import type { MessageKey, Params } from '../i18n/index.ts';
import { isCard, suitName, symbolLabel } from './cards.ts';
import { levelText } from './tractor.ts';

type Namer = (seat: number) => string;

export function cardsText(v: unknown): string | null {
  if (typeof v === 'string') return isCard(v) ? symbolLabel(v) : null;
  if (Array.isArray(v)) {
    const labels = v.filter((x): x is string => typeof x === 'string' && isCard(x)).map(symbolLabel);
    return labels.length > 0 ? labels.join(' ') : null;
  }
  return null;
}

/** Yleinen muoto tuntemattomille peleille/tyypeille. */
export function genericLine(ev: GameEvent, name: Namer): string | null {
  if (typeof ev.type !== 'string') return null;
  const parts: string[] = [];
  if (typeof ev.player === 'number') parts.push(name(ev.player));
  const verbKey = `ev.verb.${ev.type}`;
  parts.push(hasMessage(verbKey) ? t(verbKey) : ev.type);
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
  /** Tekstikenttä k kielen mukaan: rakenteinen `<k>Msg` käännetään, muuten moottorin (suomenkielinen) merkkijono. */
  text(k: string, named = false): string | undefined {
    const m = this.ev[`${k}Msg`] as { key?: unknown; params?: unknown } | undefined;
    if (m && typeof m.key === 'string') return translateMsg(getLocale(), (named ? namedResultMsg(m as Msg, this.resolve) : undefined) ?? (m as Msg));
    return this.str(k);
  }
  bool(k: string): boolean {
    return this.ev[k] === true;
  }
  get player(): string | undefined {
    const p = this.int('player');
    return p === undefined ? undefined : this.resolve(p);
  }
  get actor(): string {
    return this.player ?? t('ev.someone');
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
  /** "<toimija> <teko>[ <kortit>]"; avain saa käyttää {actor}-paikkamerkkiä. */
  said(key: MessageKey, params: Params = {}, card?: string): string {
    const text = t(key, { actor: this.actor, ...params });
    return card ? `${text} ${card}` : text;
  }
  names(k: string): string[] {
    const v = this.ev[k];
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number').map(this.resolve) : [];
  }
}

function drawLine(c: Ctx): string {
  const n = c.count;
  return n === undefined ? c.said('ev.drewCard') : c.said('ev.drewCards', { count: n });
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
        return n === undefined ? c.said('ev.faceDownSome', { claim }) : c.said('ev.faceDown', { count: n, claim });
      }
      return c.said('ev.played', {}, c.card);
    case 'challenge': {
      const target = c.int('target');
      const out = c.bool('outOfTurn');
      if (target === undefined) return c.said(out ? 'ev.challengeOut' : 'ev.challenge');
      return c.said(out ? 'ev.challengeOutTarget' : 'ev.challengeTarget', { target: c.resolve(target) });
    }
    case 'accept': return c.said('ev.accept');
    case 'draw': return drawLine(c);
    case 'drawn': return c.said('ev.drewSome');
    case 'burn': return t('ev.pileBurned');
    case 'pickUp': return c.said('ev.pickedUpPile');
    case 'deadPile': return c.said('ev.deadPile');
    case 'out': return c.said('ev.gotOut');
    case 'reveal':
      if (typeof c.ev.lie === 'boolean') {
        return c.said(c.ev.lie ? 'ev.caughtLying' : 'ev.toldTruth', { cards: c.cards ?? '' }).trim();
      }
      return c.said('ev.revealed', {}, c.card);
    case 'swap': {
      const cs = Array.isArray(c.ev.cards) ? c.ev.cards.map((x) => cardsText(x)) : [];
      return cs.length === 2 && cs[0] && cs[1] ? c.said('ev.swapped', { a: cs[0], b: cs[1] }) : c.said('ev.swappedTable');
    }
    case 'ready': return c.said('ev.ready');
    case 'starter': return c.said('ev.starter', {}, c.card);
    default: return null;
  }
}

function ristikontra(type: string, c: Ctx): string | null {
  switch (type) {
    case 'play': return c.bool('fromDeck') ? c.said('ev.playedFromDeck', {}, c.card) : c.said('ev.played', {}, c.card);
    case 'trickWon': {
      const points = c.int('points') ?? 0;
      return c.cards ? c.said('ev.trickWonCardsPts', { cards: c.cards, points }) : c.said('ev.trickWonPts', { points });
    }
    case 'redKingRejected': {
      const rev = c.ev.revealed as { card?: unknown } | undefined;
      const revealed = cardsText(rev?.card);
      return c.said('ev.redKingRejected', { card: c.cards ?? '?', revealed: revealed ?? '?' });
    }
    case 'drawCount': return c.count === undefined ? c.said('ev.drewSome') : c.said('ev.drewCards', { count: c.count });
    case 'draw': return null; // yksityinen; julkinen drawCount kirjaa noston
    case 'gameOver': return c.text('summary', true) ? t('ev.gameOverSummary', { summary: c.text('summary', true) ?? '' }) : t('ev.gameOver');
    default: return null;
  }
}

function tractor(type: string, c: Ctx): string | null {
  const trump = (): string => {
    const s = c.str('trump');
    return s === undefined || s === 'NT' ? t('tractor.trumpNone') : suitName(s);
  };
  switch (type) {
    case 'declare': return c.said('ev.tractor.declared', { cards: c.cards ?? '', trump: trump() });
    case 'pass': return c.said('ev.passed');
    case 'redeal': return t('ev.tractor.redeal');
    case 'kittyReveal': return t('ev.tractor.kittyReveal', { cards: c.cards ?? '', trump: trump() });
    case 'kittyTaken': return c.said('ev.tractor.kittyTaken');
    case 'kittyCards': return c.cards ? t('ev.tractor.kittyCards', { cards: c.cards }) : null;
    case 'bury': return c.said('ev.tractor.buried', { n: c.count ?? 8 });
    case 'throwFailed': return c.said('ev.tractor.throwFailed', { attempted: cardsText(c.ev.attempted) ?? '', forced: cardsText(c.ev.forced) ?? '', penalty: c.int('penalty') ?? 0 });
    case 'play': return c.said('ev.played', {}, c.card);
    case 'trickWon': return c.said('ev.trickWonPts', { points: c.int('points') ?? 0 });
    case 'handResult': {
      const team = c.int('winnerTeam') ?? 0;
      const names = [team, team + 2].map(c.resolve).join(' + ');
      const gained = c.int('levelsGained') ?? 0;
      const outcome = gained > 0 ? t('tractor.gained', { team: names, count: gained }) : t('tractor.tookLead', { team: names });
      return t('ev.tractor.handResult', { points: c.int('attackerPoints') ?? 0, outcome });
    }
    case 'newHand': {
      const starter = c.int('starter');
      const params = { n: c.int('hand') ?? 1, level: levelText(c.int('level') ?? 2) };
      return starter === undefined ? t('ev.tractor.newHand', params) : t('ev.tractor.newHandStarter', { ...params, name: c.resolve(starter) });
    }
    case 'gameOver': return c.text('summary', true) ? t('ev.gameOverSummary', { summary: c.text('summary', true) ?? '' }) : t('ev.gameOver');
    default: return null;
  }
}

/** Tapahtumat, jotka näytetään myös hetkellisenä ilmoituksena pöydällä. */
export function tractorBanner(ev: GameEvent, name: Namer): string | null {
  return ev.type === 'throwFailed' || ev.type === 'kittyReveal' || ev.type === 'redeal' ? tractor(ev.type, new Ctx(ev, name)) : null;
}

function ristiseiska(type: string, c: Ctx): string | null {
  switch (type) {
    case 'play': return c.said('ev.played', {}, c.card);
    case 'aceEnd': return c.said(c.str('end') === 'low' ? 'ev.aceLow' : 'ev.aceHigh');
    case 'win': return c.said('ev.wonRound');
    case 'continue': return c.said('ev.continues');
    case 'close': return c.said('ev.closedSeries');
    case 'ask': return c.said('ev.asked');
    case 'give': return c.said('ev.gave');
    case 'take': return c.said('ev.tookFromPrev');
    case 'pledge': return c.said('ev.pledged');
    default: return null;
  }
}

function seiskanvaihto(type: string, c: Ctx): string | null {
  switch (type) {
    case 'play': return c.said('ev.played', {}, c.card);
    case 'seven': return c.suit ? c.said('ev.changedSuit', { suit: c.suit }) : c.said('ev.playedSeven');
    case 'draw': return drawLine(c);
    case 'drawn': return c.said('ev.drewSome');
    case 'pass': return c.said('ev.passed');
    case 'lappu': return c.said('ev.tookSlip');
    case 'lappuPenalty': return c.count === undefined ? c.said('ev.slipPenalty') : c.said('ev.slipPenaltyCards', { count: c.count });
    case 'reverse': return c.said('ev.reversed');
    case 'reshuffle': return c.count === undefined ? t('ev.reshuffled') : t('ev.reshuffledCount', { count: c.count });
    case 'finish': {
      const who = c.names('winners').join(', ');
      return who ? t('ev.finishOut', { names: who }) : t('ev.roundOver');
    }
    default: return null;
  }
}

function marjapussi(type: string, c: Ctx): string | null {
  switch (type) {
    case 'deal': {
      const l = c.int('leader');
      return l === undefined ? t('ev.newDeal') : t('ev.newDealLeader', { name: c.resolve(l) });
    }
    case 'hand': return c.said('ev.gotHand');
    case 'play': return c.said('ev.played', {}, c.card);
    case 'declare': return c.said(c.str('kind') === 'small' ? 'ev.declaredSmall' : 'ev.declared', { suit: c.suit ?? '?' });
    case 'ask':
      return c.str('kind') === 'half' ? c.said('ev.askedHalf', { suit: c.suit ?? '?' }) : c.said('ev.askedKQ');
    case 'answer': return c.suit ? c.said('ev.answeredYes', { suit: c.suit }) : c.said('ev.answeredNo');
    case 'trick': {
      const w = c.int('winner');
      const winner = w === undefined ? t('ev.someone') : c.resolve(w);
      return c.cards ? t('ev.trickWonCards', { actor: winner, cards: c.cards }) : t('ev.trickWon', { actor: winner });
    }
    case 'deal_end': return t('ev.dealOver');
    default: return null;
  }
}

function ramina(type: string, c: Ctx): string | null {
  switch (type) {
    case 'deal': {
      const d = c.int('dealer');
      return d === undefined ? t('ev.newDeal') : t('ev.newDealDealer', { name: c.resolve(d) });
    }
    case 'trump': return t('ev.trump', { suit: c.suit ?? '?' });
    case 'decision': return c.said(c.str('decision') === 'rest' ? 'ev.sitsOut' : 'ev.playsRound');
    case 'takeTrump': return c.said('ev.tookTrump', {}, c.card);
    case 'exchange': return c.count === undefined ? c.said('ev.exchangedSome') : c.said('ev.exchanged', { count: c.count });
    case 'draw': return null; // yksityinen; julkinen drawCount kirjaa noston
    case 'drawCount': return c.count === undefined ? c.said('ev.drewSome') : c.said('ev.drewCards', { count: c.count });
    case 'play': return c.said('ev.played', {}, c.card);
    case 'trickWon': {
      const score = c.int('score');
      return score === undefined ? c.said('ev.trickWon') : c.said('ev.trickWonScore', { score });
    }
    case 'burn': {
      const lost = c.int('lostScore');
      return lost === undefined ? c.said('ev.burned') : c.said('ev.burnedLost', { count: lost });
    }
    case 'chip': {
      const reason = c.text('reason');
      const pot = c.int('pot');
      if (reason && pot !== undefined) return c.said('ev.chipReasonPot', { reason, pot });
      if (reason) return c.said('ev.chipReason', { reason });
      if (pot !== undefined) return c.said('ev.chipPot', { pot });
      return c.said('ev.chip');
    }
    case 'win': {
      if (c.bool('capped')) return t('ev.gameOverWinner', { name: c.player ?? '?' });
      const pot = c.int('pot') ?? 0;
      return pot > 0 ? c.said('ev.wonGamePot', { pot }) : c.said('ev.wonGame');
    }
    case 'voidDeal': return t('ev.voidDeal');
    case 'lonePlayer': {
      const total = c.int('score');
      return total === undefined ? c.said('ev.lonePlayer') : c.said('ev.lonePlayerTotal', { total });
    }
    default: return null;
  }
}

function cardTable(type: string, c: Ctx): string | null {
  const deck = c.int('deckCount');
  switch (type) {
    case 'capture': {
      const take = cardsText(c.ev.take);
      return c.said('ev.took', {}, c.card ? c.card + (take ? ` (${take})` : '') : undefined);
    }
    case 'trail': return c.said('ev.trailed', {}, c.card);
    case 'build': {
      const value = c.int('value');
      const multi = !!c.ev.multi;
      const key: MessageKey = multi ? (value !== undefined ? 'ev.buildMultiValue' : 'ev.buildMulti') : value !== undefined ? 'ev.buildValue' : 'ev.build';
      return c.said(key, { value: value ?? 0 }, c.card);
    }
    case 'buildIncrease': {
      const value = c.int('value');
      return value !== undefined ? c.said('ev.buildRaisedTo', { value }, c.card) : c.said('ev.buildRaised', {}, c.card);
    }
    case 'mokki': return c.said('ev.sweep');
    case 'sweepRest': return c.said('ev.clearedTable');
    case 'draw': return c.said('ev.drewSome');
    case 'dealHand': return c.said('ev.gotCards');
    case 'newDeal': return deck !== undefined ? t('ev.newDealDeck', { count: deck }) : t('ev.newDeal');
    case 'newRound': return deck !== undefined ? t('ev.newRoundDeck', { count: deck }) : t('ev.newRound');
    case 'dealMore': return deck !== undefined ? t('ev.dealMoreDeck', { count: deck }) : t('ev.dealMore');
    case 'dealScore': {
      const points = c.int('points');
      return points !== undefined ? t('ev.dealPoints', { points }) : t('ev.dealOver');
    }
    case 'roundScore': return t('ev.roundOver');
    case 'gameEnd': return t('ev.gameOver');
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
    case 'tractor': specific = tractor(ev.type, c); break;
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
  const key = `notice.${kind}`;
  return hasMessage(key) ? t(key) : fallback || null;
}
