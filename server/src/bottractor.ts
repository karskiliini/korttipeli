// Tractorin botin siirtovalinta. Botti näkee pelin vain oman paikkansa näkymän (module.view) kautta, joten muiden kädet ja
// haudatut kortit eivät voi vaikuttaa valintaan. Sama arviointi kaikille boteille (myös autopilot/aikakatkaisu).
//
// - Ilmoitus: maa, jossa valtteja olisi keskimääräistä enemmän; oman parin ilmoitusta ei ylitetä turhaan.
// - Hautaaminen: pisteettömät pienet sivukortit, mieluiten lyhyistä maista. Valtit ja ässät pidetään, parit mahdollisuuksien mukaan.
// - Aloitus: sivumaan traktorit, suuret parit ja ässät; heittoa ei yritetä (epäonnistuminen maksaa pisteitä).
// - Seuraaminen: arvioidaan, kumpi joukkue tikin saa. Pisteet annetaan omalle voittajalle ja pidetään pois vastustajilta,
//   ja valtti tai suuri kortti käytetään vain, kun tikissä on pisteitä.

import type { BaseMove, BaseState, GameModule } from '@korttipeli/engine';
// Korttien järjestys lasketaan vain moottorissa (rules/tractor.md); paketin indeksi ei vie pelimoduulien apureita.
import { cardPoints, cardPower, effectiveSuit, leadShape, trickWinner } from '../../engine/src/games/tractor.ts';
import type { TractorMove, TractorView, Trump } from '../../engine/src/games/tractor.ts';

/** Sivumaan suurin voima (ässä, tai kuningas kun taso on ässä). */
const TOP_POWER = 11;
const RUFF_HOLD = 0.85;

type Order = { level: number; trump: Trump | null };

const isTrump = (c: string, o: Order): boolean => effectiveSuit(c, o.level, o.trump) === 'T';
const pointsOf = (cards: readonly string[]): number => cards.reduce((n, c) => n + cardPoints(c), 0);
const topPower = (cards: readonly string[], o: Order): number => Math.max(...cards.map((c) => cardPower(c, o.level, o.trump)));
const sameSuitCount = (hand: readonly string[], card: string, o: Order): number =>
  hand.filter((c) => effectiveSuit(c, o.level, o.trump) === effectiveSuit(card, o.level, o.trump)).length;

function best<T>(items: readonly T[], score: (x: T) => number, random: () => number): T {
  let top = items[0];
  let topScore = -Infinity;
  for (const x of items) {
    // Pieni satunnaisuus ratkaisee vain käytännössä samanarvoiset siirrot.
    const s = score(x) + random() * 0.5;
    if (s > topScore) {
      top = x;
      topScore = s;
    }
  }
  return top;
}

/** Kannattaako ilmoitus: valttien määrä suhteessa keskimääräiseen (25 kortista noin 8); null = ei. */
function declareScore(v: TractorView, hand: readonly string[], cards: readonly string[], seat: number): number | null {
  const trump: Trump = cards[0][0] === 'X' ? 'NT' : (cards[0][1] as Trump);
  const o: Order = { level: v.level, trump };
  const length = hand.filter((c) => isTrump(c, o)).length;
  if (trump === 'NT') return length >= 6 ? length + 3 : null;
  const partnerDeclared = v.declaration !== null && v.declaration.player % 2 === seat % 2;
  // Ensimmäisessä jaossa ilmoittaja saa pelinviennin, joten kynnys on matalampi.
  const need = (v.starter === null ? 8 : 9) - (cards.length - 1) + (partnerDeclared ? 3 : 0);
  return length >= need ? length + cards.length : null;
}

/** Kortin pitämisen arvo hautaamisessa: pienimmät haudataan. */
function keepValue(card: string, hand: readonly string[], o: Order): number {
  const power = cardPower(card, o.level, o.trump);
  if (isTrump(card, o)) return 1000 + power;
  let value = power * 2 + cardPoints(card) * 5;
  if (power === TOP_POWER) value += 60;
  if (hand.filter((c) => c === card).length === 2) value += 25 + power * 2;
  if (sameSuitCount(hand, card, o) <= 4) value -= 14;
  return value;
}

/** Listatuista hautauksista se, jonka kortit ovat yhteensä vähiten arvokkaita (lista on edustava otos). */
function chooseBury(moves: BaseMove[], hand: readonly string[], o: Order): BaseMove {
  const total = (m: BaseMove): number => (m.cards ?? []).reduce((n, c) => n + keepValue(c, hand, o), 0);
  return moves.reduce((a, b) => (total(b) < total(a) ? b : a));
}

function leadScore(cards: readonly string[], hand: readonly string[], v: TractorView, seat: number): number {
  const shape = leadShape(cards, v);
  if (!shape || shape.kind === 'throw') return -1000;
  const power = topPower(cards, v);
  const points = pointsOf(cards);
  if (shape.suit === 'T') {
    const trumps = hand.filter((c) => isTrump(c, v)).length;
    // Pelinviejä kerää valtteja pois, kun niitä on itsellä paljon.
    const drawTrumps = v.declarerTeam === seat % 2 && trumps >= 9 ? 12 : 0;
    if (shape.kind === 'tractor') return 55 + 4 * cards.length + power;
    if (shape.kind === 'pair') return 22 + drawTrumps + power - points / 2;
    return 6 + drawTrumps - power / 2 - points;
  }
  if (shape.kind === 'tractor') return 70 + 5 * cards.length + power;
  if (shape.kind === 'pair') return power >= TOP_POWER - 1 ? 60 + power : 24 + power - points;
  if (power === TOP_POWER) return 50;
  return 20 - points * 2 - power / 2 + (sameSuitCount(hand, cards[0], v) <= 2 ? 5 : 0);
}

/** Käytettyjen korttien hinta: valtit ja suuret kortit säästetään, pareja ei rikota turhaan. */
function spendCost(cards: readonly string[], hand: readonly string[], o: Order): number {
  return cards.reduce((sum, c) => {
    const power = cardPower(c, o.level, o.trump);
    const breaksPair = hand.filter((x) => x === c).length === 2 && cards.filter((x) => x === c).length === 1;
    return sum + (isTrump(c, o) ? 5 + power * 0.6 : power * 0.35) + (breaksPair ? 2 : 0);
  }, 0);
}

function followScore(cards: string[], hand: readonly string[], v: TractorView, seat: number): number {
  const plays = [...v.trickPlays, { player: seat, cards }];
  const winner = trickWinner(plays, v);
  const winning = plays.find((p) => p.player === winner)?.cards ?? cards;
  const led = effectiveSuit(plays[0].cards[0], v.level, v.trump);
  const ruffed = led !== 'T' && isTrump(winning[0], v);
  // Vielä lyömättä olevat vastustajat voivat viedä tikin, sitä todennäköisemmin mitä pienempi johtava kortti on.
  let opponentsLeft = 0;
  for (let i = plays.length; i < v.numPlayers; i++) if ((plays[0].player + i) % 2 !== seat % 2) opponentsLeft++;
  const partnerLeft = v.numPlayers - plays.length - opponentsLeft;
  const max = led === 'T' ? 15 : TOP_POWER;
  const hold = ruffed ? RUFF_HOLD : 0.3 + 0.6 * (topPower(winning, v) / max);
  const mine = winner % 2 === seat % 2;
  const win = mine ? hold ** opponentsLeft : partnerLeft > 0 ? 0.25 * (1 - hold) + 0.1 : 0;
  const points = pointsOf(v.trickPlays.flatMap((p) => p.cards)) + pointsOf(cards);
  return (2 * win - 1) * points + (winner === seat ? 3 * win : 0) - spendCost(cards, hand, v);
}

export function chooseTractorMove(module: GameModule, state: BaseState<any>, seat: number, moves: BaseMove[], random: () => number): BaseMove {
  if (moves.length === 1) return moves[0];
  const v = module.view(state, seat) as TractorView;
  const hand = v.players[seat].hand ?? [];
  const list = moves as TractorMove[];
  switch (v.stage) {
    case 'declare': {
      let choice: TractorMove = list.find((m) => m.type === 'pass') ?? list[0];
      let top = 0;
      for (const m of list) {
        if (m.type !== 'declare') continue;
        const score = declareScore(v, hand, m.cards, seat);
        if (score !== null && score > top) {
          top = score;
          choice = m;
        }
      }
      return choice;
    }
    case 'bury':
      return chooseBury(moves, hand, v);
    case 'play':
      return best(moves, (m) => (v.trickPlays.length === 0 ? leadScore : followScore)(m.cards ?? [], hand, v, seat), random);
    default:
      return moves[0];
  }
}
