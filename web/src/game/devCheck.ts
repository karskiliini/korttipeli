// DEV-tarkistus (docs/animaatiojono.md 3.11): käytössä vain kehityksessä (`import.meta.env.DEV`). Vertaa renderöityä kättä ja
// vastustajien kädenkokoja näytettyyn vaiheeseen. Poikkeama kirjataan `[KP-DEV] ...`; `strict` (testit) kaataa sen heti.

import type { ClientView } from '@korttipeli/engine';

export const devCheck = {
  /** Testeissä true: poikkeama heittää virheen. */
  strict: false,
  /** Kirjatut poikkeamat (testit varmistavat, että lista on tyhjä). */
  violations: [] as { kind: string; payload: unknown }[],
  enabled: (): boolean => import.meta.env.DEV === true,
};

export function reportDev(kind: string, payload: unknown): void {
  devCheck.violations.push({ kind, payload });
  console.warn(`[KP-DEV] ${kind}`, payload);
  if (devCheck.strict) throw new Error(`[KP-DEV] ${kind}: ${JSON.stringify(payload)}`);
}

const codeOf = (id: string): string => id.replace(/#\d+$/, '');

/** Renderöidyn käden (näkyvät kortit) ja näytetyn vaiheen käden vertailu monijoukkona. Palauttaa eron tai null. */
export function compareHand(rendered: readonly string[], expected: readonly string[]): { rendered: string[]; expected: string[] } | null {
  const a = [...rendered].map(codeOf).sort();
  const b = [...expected].map(codeOf).sort();
  return a.length === b.length && a.every((c, i) => c === b[i]) ? null : { rendered: a, expected: b };
}

/** DOM-tarkistus levossa: oma käsi ja vastustajien kädenkoot. Palauttaa renderöidyn käden (palvelinvertailuun) tai null. */
export function checkShownFrame(root: ParentNode, view: ClientView, mySeat: number | null, tableId: string): string[] | null {
  let hand: string[] | null = null;
  if (mySeat !== null) {
    hand = [...root.querySelectorAll<HTMLElement>('.hand-card[data-card-id]')]
      .filter((el) => el.style.visibility !== 'hidden')
      .map((el) => codeOf(el.getAttribute('data-card-id') ?? ''));
    const exp = (view.players[mySeat] as { hand?: string[] } | undefined)?.hand ?? [];
    const diff = compareHand(hand, exp);
    if (diff) reportDev('hand-mismatch', { tableId, seat: mySeat, ...diff });
  }
  root.querySelectorAll<HTMLElement>('[data-seat]').forEach((el) => {
    const seat = Number(el.getAttribute('data-seat'));
    if (seat === mySeat) return;
    const want = view.players[seat]?.handCount ?? 0;
    const shown = Number(el.querySelector('.seat-hand')?.getAttribute('data-count') ?? 0);
    if (want !== shown) reportDev('hand-count-mismatch', { tableId, seat, shown, want });
  });
  return hand;
}
