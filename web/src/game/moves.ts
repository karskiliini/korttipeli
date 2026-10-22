// Valittujen korttien ja laillisten siirtojen yhdistäminen (puhdas logiikka, peilaa iOS:n MoveSelection).

import type { LabeledMove } from '@korttipeli/engine';

export function cardsOf(move: LabeledMove): string[] {
  const c = (move.move as { cards?: unknown }).cards;
  return Array.isArray(c) ? c.filter((x): x is string => typeof x === 'string') : [];
}

/**
 * Pöytäkorttisiirron (paskahousu playTable) kortit: `tableCards` (useampi) tai `card` (yksi).
 * Muilla siirroilla tyhjä.
 */
export function tableCardsOf(move: LabeledMove): string[] {
  const m = move.move as { type?: string; card?: unknown; tableCards?: unknown };
  if (m.type !== 'playTable') return [];
  if (Array.isArray(m.tableCards)) return m.tableCards.filter((x): x is string => typeof x === 'string');
  return typeof m.card === 'string' ? [m.card] : [];
}

/** Sama korttimultijoukko järjestyksestä riippumatta. */
export function sameCards(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((v, i) => v === y[i]);
}

/** Ei valintaa: siirrot ilman kortteja; muuten siirrot, joiden kortit == valinta. */
export function matchingMoves(moves: readonly LabeledMove[], selected: readonly string[], selectedTable: readonly string[] = []): LabeledMove[] {
  if (selected.length === 0 && selectedTable.length === 0) return moves.filter((m) => cardsOf(m).length === 0 && tableCardsOf(m).length === 0);
  return moves.filter((m) => sameCards(cardsOf(m), selected) && sameCards(tableCardsOf(m), selectedTable));
}

export function hasCardMoves(moves: readonly LabeledMove[]): boolean {
  return moves.some((m) => cardsOf(m).length > 0 || tableCardsOf(m).length > 0);
}

/** Omat avoimet pöytäkortit, jotka esiintyvät jossain laillisessa pöytäkorttisiirrossa (valittavissa). */
export function playableTableCards(moves: readonly LabeledMove[]): Set<string> {
  return new Set(moves.flatMap(tableCardsOf));
}

/** Kortit, jotka esiintyvät jossain laillisessa siirrossa. */
export function playableCards(moves: readonly LabeledMove[]): Set<string> {
  return new Set(moves.flatMap(cardsOf));
}

/** Himmennetäänkö kortti: vain omalla vuorolla ja kun laillisia siirtoja on. */
export function isDimmed(card: string, moves: readonly LabeledMove[], myTurn: boolean): boolean {
  if (!myTurn || moves.length === 0) return false;
  return !playableCards(moves).has(card);
}

/** Siirto, jonka voi pelata kortin kaksoisnapsautuksella: täsmälleen yksi siirto, jonka kortit == [kortti]. */
export function quickMove(card: string, moves: readonly LabeledMove[]): LabeledMove | null {
  const m = moves.filter((x) => sameCards(cardsOf(x), [card]));
  return m.length === 1 ? m[0] : null;
}

/**
 * Siirtopainikkeet nykyiselle valinnalle. Jos valinta ei vastaa mitään siirtoa mutta
 * siirtoja on, palautetaan tyhjä lista (UI näyttää vihjeen).
 */
export function moveButtons(moves: readonly LabeledMove[], selected: readonly string[], selectedTable: readonly string[] = []): LabeledMove[] {
  return matchingMoves(moves, selected, selectedTable).filter((m) => !isTryRedKing(m));
}

/** Ristikontran yritys pelata kielletty punainen kurko (ei erillistä painiketta: kortin napsautus lähettää sen). */
export function isTryRedKing(move: LabeledMove): boolean {
  return (move.move as { type?: unknown }).type === 'tryRedKing';
}

/** Jos kortin ainoa siirto on tryRedKing, palautetaan se (kielletty punainen kurko). */
export function tryRedKingMove(card: string, moves: readonly LabeledMove[]): LabeledMove | null {
  const withCard = moves.filter((m) => cardsOf(m).includes(card));
  return withCard.length > 0 && withCard.every(isTryRedKing) ? withCard[0] : null;
}

/** Kasino: kortin lyönti pöytään (trail), jos laillinen. */
export function trailMove(card: string, moves: readonly LabeledMove[]): LabeledMove | null {
  return moves.find((m) => (m.move as { type?: unknown }).type === 'trail' && sameCards(cardsOf(m), [card])) ?? null;
}

/** Casino pöytää tuplanapsautuksella; laisto tekee ainoan pakollisen oton suoraan. */
export function casinoQuickMove(card: string, moves: readonly LabeledMove[]): LabeledMove | null {
  return trailMove(card, moves) ?? quickMove(card, moves);
}

/** Kasinon capture-siirron otettavat pöytäkortit (`take`); muilla siirroilla tyhjä. */
export function takeOf(move: LabeledMove): string[] {
  const m = move.move as { type?: string; take?: unknown };
  if (m.type !== 'capture' || !Array.isArray(m.take)) return [];
  return m.take.filter((x): x is string => typeof x === 'string');
}

/** Enginen julkinen esitysmetadata: maksimioton erilliset summaryhmät. Vanha palvelin -> yksi ryhmä. */
export function captureGroupsOf(move: LabeledMove): string[][] {
  const raw = move.details?.captureGroups;
  if (!Array.isArray(raw)) {
    const take = takeOf(move);
    return take.length > 0 ? [take] : [];
  }
  const groups = raw
    .filter(Array.isArray)
    .map((group) => group.filter((card): card is string => typeof card === 'string'))
    .filter((group) => group.length > 0);
  return groups.length > 0 ? groups : [takeOf(move)].filter((group) => group.length > 0);
}

export function captureMakesMokki(move: LabeledMove): boolean {
  return move.details?.mokki === true;
}

export interface TakeOptions {
  /** Ottokombinaatiot (vähintään yksi), kukin omana valintanaan. */
  captures: LabeledMove[];
  /** Lyönti pöytään, jos laillinen. */
  trail: LabeledMove | null;
}

/**
 * Kasino/laistokasino: valitulla käsikortilla useita ottokombinaatioita -> ne näytetään pöydän päällä omina
 * valintanappeinaan. Myös yksittäinen otto näytetään aina: casinossa pöytäyksen rinnalla ja laistossa
 * pakollisen oton selkeänä esikatseluna. Palauttaa null vain jos ottoa ei ole.
 */
export function takeOptions(buttons: readonly LabeledMove[]): TakeOptions | null {
  const captures = buttons.filter((m) => takeOf(m).length > 0);
  if (captures.length < 1) return null;
  const trail = buttons.find((m) => (m.move as { type?: unknown }).type === 'trail') ?? null;
  return { captures, trail };
}

/** Laiston ainoa pakollinen otto: pikatoiminnon (esim. tuplaklikkauksen) kohde. */
export function automaticCapture(buttons: readonly LabeledMove[]): LabeledMove | null {
  const captures = buttons.filter((m) => takeOf(m).length > 0);
  const hasTrail = buttons.some((m) => (m.move as { type?: unknown }).type === 'trail');
  return captures.length === 1 && !hasTrail ? captures[0] : null;
}

/** Tunniste, joka erottaa toistuvat kortit: "7H#0", "7H#1". */
export function uniqueIds(cards: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return cards.map((c) => {
    const n = seen.get(c) ?? 0;
    seen.set(c, n + 1);
    return `${c}#${n}`;
  });
}

/** Onko `sub` (multijoukko) kokonaan `all`:n sisällä. */
function isSubMultiset(sub: readonly string[], all: readonly string[]): boolean {
  const left = [...all];
  for (const c of sub) {
    const i = left.indexOf(c);
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

/**
 * Käsikortin valinnan vaihto. Kasino/laisto (singleSelect): vain yksi kortti kerrallaan – toisen kortin valinta
 * korvaa aiemman, saman uudelleen valinta poistaa valinnan.
 * Muut pelit: monivalinta, mutta kun `hand` ja `moves` tunnetaan (oma vuoro), uusi kortti lisätään valintaan vain jos
 * jokin laillinen siirto sisältää koko valinnan + uuden kortin (käytännössä: samanarvoiset kortit, pelin omat
 * rajoitukset huomioiden). Muuten aiemmat valinnat poistuvat ja valituksi jää vain uusi kortti.
 */
export function toggleHandSelection(cur: readonly number[], i: number, singleSelect: boolean, hand?: readonly string[], moves?: readonly LabeledMove[]): number[] {
  if (cur.includes(i)) return cur.filter((x) => x !== i);
  if (singleSelect) return [i];
  const next = [...cur, i].sort((a, b) => a - b);
  if (hand && moves && moves.some((m) => cardsOf(m).length > 0) && cur.length > 0) {
    const cards = next.map((x) => hand[x]);
    if (!moves.some((m) => isSubMultiset(cards, cardsOf(m)))) return [i];
  }
  return next;
}

/**
 * Pikalyönti: valitut kortit (+ kaksoisnapsautettu kortti) lyödään kerralla, jos täsmälleen yksi laillinen siirto
 * vastaa tätä korttijoukkoa. Yhdelle kortille sama kuin quickMove.
 */
export function quickPlayMove(cards: readonly string[], moves: readonly LabeledMove[]): LabeledMove | null {
  if (cards.length === 0) return null;
  if (cards.length === 1) return quickMove(cards[0], moves);
  const m = moves.filter((x) => tableCardsOf(x).length === 0 && sameCards(cardsOf(x), cards));
  return m.length === 1 ? m[0] : null;
}

/** Pinon nosto (paskahousun pickUp), jos laillinen. */
export function pickUpMove(moves: readonly LabeledMove[]): LabeledMove | null {
  return moves.find((m) => (m.move as { type?: unknown }).type === 'pickUp') ?? null;
}

/**
 * Pakkaan liittyvä siirto (paskahousun tryDeck, ristikontran playFromDeck, nostopelien `draw`): täsmälleen yksi laillinen ->
 * klikattava pakka (SPEC 22.10.: nosto klikkaamalla pakkaa).
 */
export function deckMove(moves: readonly LabeledMove[]): LabeledMove | null {
  const isDeck = (x: LabeledMove): boolean => {
    const type = String((x.move as { type?: unknown }).type ?? '');
    return (/deck/i.test(type) || type === 'draw') && cardsOf(x).length === 0;
  };
  const m = moves.filter(isDeck);
  return m.length === 1 ? m[0] : null;
}

/** Paskahousun "Neljä samaa" -valinta: siirrot burnFour (Kaada) ja keepFour (Älä kaada), jos laillisia. */
export function fourChoice(moves: readonly LabeledMove[]): { burn: LabeledMove | null; keep: LabeledMove | null } | null {
  const burn = moves.find((m) => m.move.type === 'burnFour') ?? null;
  const keep = moves.find((m) => m.move.type === 'keepFour') ?? null;
  return burn || keep ? { burn, keep } : null;
}

export function isFourChoiceMove(m: LabeledMove): boolean {
  return m.move.type === 'burnFour' || m.move.type === 'keepFour';
}

/**
 * Paskahousun käden lajittelu: punaiset kakkoset (hertta, ruutu) ovat pienimpiä, joten ne siirretään vasempaan laitaan
 * ennen kolmosia (kun redTwoOrdinary on päällä). Muu järjestys (engine: 3…K, A, mustat 2) säilyy.
 */
export function sortHandRedTwos(hand: readonly string[], redTwoOrdinary: boolean): string[] {
  if (!redTwoOrdinary) return [...hand];
  const isRedTwo = (c: string): boolean => c[0] === '2' && (c[1] === 'H' || c[1] === 'D');
  return [...hand.filter(isRedTwo), ...hand.filter((c) => !isRedTwo(c))];
}
