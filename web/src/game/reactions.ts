// Avatarien reaktiot: puhdas funktio tapahtuma/tulos → reaktio. Animaatiot ovat CSS:ssä (styles.css, .react-*).

import type { GameEvent, GameResult } from '@korttipeli/engine';
import { t } from '../i18n/index.ts';
import type { MessageKey } from '../i18n/index.ts';

/** win = pomppu + pyörähdys + kultainen hehku; lose = tärinä + harmaannus (häviö, paskahousu, pinon nosto). */
export type ReactionKind = 'win' | 'lose';

export interface Reaction {
  seat: number;
  kind: ReactionKind;
}

/** Yksittäinen pelitapahtuma → reaktio (tai null). Pinon nosto (pickUp) = tärinä; pelistä pääsy (out) = pomppu. */
export function reactionForEvent(ev: GameEvent): Reaction | null {
  if (typeof ev.type !== 'string' || typeof ev.player !== 'number' || !Number.isInteger(ev.player)) return null;
  switch (ev.type) {
    case 'pickUp':
      return { seat: ev.player, kind: 'lose' };
    case 'out':
    case 'trickWon':
      return { seat: ev.player, kind: 'win' };
    default:
      return null;
  }
}

/** Pelin lopputulos → reaktiot voittajille ja häviäjille (paskahousu on häviäjä). */
export function reactionsForResult(result: Pick<GameResult, 'winners' | 'losers'>): Reaction[] {
  return [
    ...result.winners.map((seat): Reaction => ({ seat, kind: 'win' })),
    ...result.losers.map((seat): Reaction => ({ seat, kind: 'lose' })),
  ];
}

/** Tapahtumat `last`:n jälkeen (identiteetillä). Jos `last` on null tai pudonnut listasta, kaikki. */
export function eventsAfter(events: readonly GameEvent[], last: GameEvent | null): GameEvent[] {
  const i = last === null ? -1 : events.lastIndexOf(last);
  return i < 0 ? [...events] : events.slice(i + 1);
}

/** Uudet tapahtumat → reaktiot, enintään yksi per paikka (viimeisin voittaa). */
export function reactionsForEvents(events: readonly GameEvent[]): Reaction[] {
  const bySeat = new Map<number, Reaction>();
  for (const ev of events) {
    const r = reactionForEvent(ev);
    if (r) bySeat.set(r.seat, r);
  }
  return [...bySeat.values()];
}

/** Liiketyyppi (CSS-luokka `m-<tyyppi>` styles.css:ssä; sama lista kuin iOS:n ReactionMotionStyle). */
export type ReactionMotion = 'spin' | 'hop' | 'shake' | 'bow' | 'rise';

/** Rekvisiittakupla avatarin päällä: emoji tai lyhyt teksti (taulukossa suomeksi = iOS-avain; näytetään käännettynä, ks. bubbleContent). */
export interface CharacterReaction {
  motion: ReactionMotion;
  emoji?: string;
  text?: string;
}

/**
 * Hahmokohtaiset reaktiot (docs/characters.md). Pidä synkassa iOS:n CharacterReactions.swift:n kanssa
 * (web/test/characterReactions.test.ts vertaa taulukoita). Id:t = AVATAR_IDS.
 */
export const CHARACTER_REACTIONS: Readonly<Record<string, { win: CharacterReaction; lose: CharacterReaction }>> = {
  napoleon: { win: { motion: 'hop', emoji: '🗺️' }, lose: { motion: 'bow', emoji: '🎩' } },
  kleopatra: { win: { motion: 'hop', emoji: '🪙' }, lose: { motion: 'shake', emoji: '💦' } },
  sibelius: { win: { motion: 'rise', emoji: '🦢🦢' }, lose: { motion: 'bow', emoji: '☕' } },
  einstein: { win: { motion: 'hop', text: 'E=mc²' }, lose: { motion: 'shake', emoji: '😛' } },
  'da-vinci': { win: { motion: 'bow', emoji: '🖼️' }, lose: { motion: 'shake', emoji: '🖌️' } },
  mozart: { win: { motion: 'bow', emoji: '🎼' }, lose: { motion: 'rise', emoji: '💨' } },
  canth: { win: { motion: 'hop', emoji: '📕' }, lose: { motion: 'shake', emoji: '🧴' } },
  curie: { win: { motion: 'hop', emoji: '🧪' }, lose: { motion: 'shake', emoji: '🌫️' } },
  elisabet: { win: { motion: 'hop', emoji: '⚜️' }, lose: { motion: 'bow', emoji: '👑' } },
  kivi: { win: { motion: 'rise', emoji: '🧢' }, lose: { motion: 'shake', text: 'Ei, ei, ei!' } },
  shakespeare: { win: { motion: 'bow', emoji: '🎭' }, lose: { motion: 'bow', text: 'Olla vai ei…' } },
  tesla: { win: { motion: 'spin', emoji: '⚡' }, lose: { motion: 'shake', emoji: '✨' } },
  mannerheim: { win: { motion: 'bow', emoji: '🫡' }, lose: { motion: 'shake', emoji: '😳' } },
};

/** Kuplatekstin (suomenkielinen lähde, sama kuin iOS:n String Catalogin avain) käännösavain. Emojit eivät tarvitse käännöstä. */
export const BUBBLE_TEXT_KEYS: Readonly<Record<string, MessageKey>> = {
  'E=mc²': 'bubble.emc2',
  'Ei, ei, ei!': 'bubble.noNoNo',
  'Olla vai ei…': 'bubble.toBe',
};

/** Kuplan sisältö nykyisellä kielellä: emoji sellaisenaan, teksti käännettynä (tuntematon teksti sellaisenaan). */
export function bubbleContent(r: CharacterReaction): string | undefined {
  if (r.emoji) return r.emoji;
  if (!r.text) return undefined;
  const key = BUBBLE_TEXT_KEYS[r.text];
  return key ? t(key) : r.text;
}

/** Yleinen reaktio (fallback tuntemattomalle/puuttuvalle avatarille): ei rekvisiittaa. */
export function genericReaction(kind: ReactionKind): CharacterReaction {
  return { motion: kind === 'win' ? 'spin' : 'shake' };
}

/** Hahmon reaktio; tuntematon tai puuttuva avatarId → yleinen. */
export function characterReaction(avatarId: string | null | undefined, kind: ReactionKind): CharacterReaction {
  const pair = avatarId && Object.hasOwn(CHARACTER_REACTIONS, avatarId) ? CHARACTER_REACTIONS[avatarId] : undefined;
  return pair ? pair[kind] : genericReaction(kind);
}

/** CSS-luokat: `react-<kind>` (hehku/harmaannus) + `m-<liike>` kun hahmo tunnetaan (yleinen = pelkkä oletusanimaatio). */
export function reactionClass(kind: ReactionKind | undefined, avatarId?: string | null): string {
  if (!kind) return '';
  const known = avatarId && Object.hasOwn(CHARACTER_REACTIONS, avatarId);
  return known ? `react-${kind} m-${characterReaction(avatarId, kind).motion}` : `react-${kind}`;
}
