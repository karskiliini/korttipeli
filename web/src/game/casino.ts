// Casino/Laistocasino: tuplaklikkauksen oletusotto (moottorin casinoDefaultMove näkymästä koottuna syötteenä) ja
// mökkimerkit ottopakassa (yksi kuvapuoli ylös käännetty kortti per voimassa oleva mökki, SPEC/rules/casino.md 22.10.).

import { casinoDefaultMove } from '@korttipeli/engine';
import type { BaseView, GameEvent, LabeledMove } from '@korttipeli/engine';
import { cardsOf, takeOf } from './moves.ts';
import { isCard } from './cards.ts';

type MokkiMode = 'normal' | 'none' | 'onlyOne';

/** Yksikkö: pareittain parit 0+2 / 1+3, muuten paikka (peilaa moottorin unitOf). */
const unitOf = (cfg: { partnership: boolean }, seat: number): number => (cfg.partnership ? seat % 2 : seat);

/** Pöydän täydet säännöt (table.variantConfig) -> casinoDefaultMove-syötteen config. */
function configOf(game: 'kasino' | 'laistokasino', variant: Record<string, unknown> | undefined): { mokkiMode: MokkiMode; mokkiInLastDeal: boolean; noMokkiAfter10: boolean; faceCardsNumeric: boolean; partnership: boolean } {
  const v = variant ?? {};
  const mode = v.mokkiMode === 'none' || v.mokkiMode === 'onlyOne' ? v.mokkiMode : 'normal';
  return {
    mokkiMode: mode,
    mokkiInLastDeal: v.mokkiInLastDeal === true,
    noMokkiAfter10: v.noMokkiAfter10 === true,
    faceCardsNumeric: game === 'laistokasino' ? true : v.faceCardsNumeric !== false,
    partnership: v.partnership === true,
  };
}

/** Yksikön mökkimäärät: näkymän `mokit` (jos moottori antaa), muuten paikkojen `info['Mökit']` yksiköittäin. */
export function mokitOf(view: BaseView, partnership: boolean): number[] {
  const direct = (view as { mokit?: unknown }).mokit;
  if (Array.isArray(direct) && direct.every((x) => typeof x === 'number')) return [...(direct as number[])];
  const units = partnership ? 2 : view.players.length;
  const out = Array.from({ length: units }, () => 0);
  view.players.forEach((p, seat) => {
    const n = (p.info as Record<string, unknown> | undefined)?.['Mökit'];
    if (typeof n === 'number') out[unitOf({ partnership }, seat)] = n;
  });
  return out;
}

/**
 * Tuplaklikkauksen oletussiirto kädessä olevalle kortille (moottorin casinoDefaultMove). Syöte koostetaan näkymästä ja
 * pöydän säännöistä; jaon alun pisteet = unitScores (pisteet päivittyvät vain jaon lopussa). null jos kortilla ei ole
 * yhtään siirtoa tai syöte ei ole saatavilla.
 */
export function casinoDoubleClickMove(args: { game: 'kasino' | 'laistokasino'; card: string; view: BaseView; mySeat: number; variant: Record<string, unknown> | undefined; moves: readonly LabeledMove[] }): LabeledMove | null {
  const { game, card, view, mySeat, variant, moves } = args;
  const hand = view.players[mySeat]?.hand;
  if (!Array.isArray(hand) || !hand.includes(card)) return null;
  const cfg = configOf(game, variant);
  const table = view.piles.find((p) => p.id === 'table')?.cards ?? [];
  const deckCount = view.piles.find((p) => p.id === 'deck')?.count ?? 0;
  const unitScores = (view as { unitScores?: unknown }).unitScores;
  const wrapped = moves.map((m) => ({ type: String(m.move.type), cards: cardsOf(m), take: takeOf(m), lm: m }));
  const best = casinoDefaultMove({
    game,
    card,
    hand,
    table,
    moves: wrapped,
    config: { mokkiMode: cfg.mokkiMode, mokkiInLastDeal: cfg.mokkiInLastDeal, noMokkiAfter10: cfg.noMokkiAfter10, faceCardsNumeric: cfg.faceCardsNumeric },
    mokit: mokitOf(view, cfg.partnership),
    unit: unitOf(cfg, mySeat),
    nextUnit: unitOf(cfg, (mySeat + 1) % view.numPlayers),
    deckCount,
    ...(Array.isArray(unitScores) ? { scoresAtDealStart: unitScores as number[] } : {}),
  });
  return best?.lm ?? null;
}

const int = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);

/**
 * Mökkimerkkikortit yksiköittäin: yksi merkintä per voimassa oleva mökki (`counts` näkymästä). Kortin tunnus on mökin
 * tehneen oton lyöty kortti tapahtumahistoriasta (kuvapuoli ylös), tai null jos historiaa ei ole (näytetään selkäpuoli).
 * Purkautuva mökki poistaa yksikön viimeisimmän merkin; uusi jako nollaa.
 */
export function mokkiMarkers(events: readonly GameEvent[] | undefined, counts: readonly number[], partnership: boolean): (string | null)[][] {
  const stacks: (string | null)[][] = counts.map(() => []);
  const lastCard = new Map<number, string>();
  for (const ev of events ?? []) {
    const p = int(ev.player);
    if (ev.type === 'newDeal' || ev.type === 'newRound') {
      stacks.forEach((s) => { s.length = 0; });
    } else if (ev.type === 'capture' && p !== undefined && typeof ev.card === 'string' && isCard(ev.card)) {
      lastCard.set(p, ev.card);
    } else if (ev.type === 'mokki' && p !== undefined) {
      const u = unitOf({ partnership }, p);
      if (ev.made === true && stacks[u]) stacks[u].push(lastCard.get(p) ?? null);
      if (Array.isArray(ev.cancelled)) for (const c of ev.cancelled) { const i = int(c); if (i !== undefined) stacks[i]?.pop(); }
    }
  }
  return counts.map((n, u) => {
    const s = stacks[u];
    const list = s.slice(-n);
    while (list.length < n) list.unshift(null);
    return list;
  });
}
