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

// Peräkkäiset samat poikkeamat (sama tarkistus joka renderöinnillä) kirjataan vain kerran, kunnes tarkistus on taas puhdas.
const lastKeys = new Map<string, string>();
function reportOnce(kind: string, payload: unknown): void {
  const key = JSON.stringify(payload);
  if (lastKeys.get(kind) === key) return;
  reportDev(kind, payload); // strict-tilassa heittää: avainta ei merkitä, joten sama poikkeama raportoidaan uudelleen
  lastKeys.set(kind, key);
}
const clearKind = (kind: string): void => void lastKeys.delete(kind);

/** Näkyvä ruutu: lennon tai pinon kortin keskipiste saa olla enintään `margin` pikseliä ruudun ulkopuolella. */
export function outOfViewport(r: { cx: number; cy: number }, vp: { w: number; h: number }, margin: number): boolean {
  return r.cx < -margin || r.cy < -margin || r.cx > vp.w + margin || r.cy > vp.h + margin;
}

/**
 * Orpopiilotus (3.11 kohta 4): piilotettu pinon/käden kortti, jolle ei ole DOMissa lentokopiota (`.flying-card[data-card]`).
 * Piilotus kuuluu vain saapuvan lennon ajaksi; ilman kopiota kortti on näkymättömissä eikä sitä korvaa mikään (välähdys).
 */
export function checkOrphanHidden(root: ParentNode, tableId: string): void {
  const flying = new Set([...root.querySelectorAll<HTMLElement>('.flying-card')].map((el) => el.getAttribute('data-card') ?? ''));
  const orphans: string[] = [];
  root.querySelectorAll<HTMLElement>('[data-pcard], .hand-card[data-card-id]').forEach((el) => {
    if (el.style.visibility !== 'hidden') return;
    const code = el.getAttribute('data-pcard') ?? codeOf(el.getAttribute('data-card-id') ?? '');
    if (!flying.has(code)) orphans.push(el.getAttribute('data-uid') ?? el.getAttribute('data-card-id') ?? code);
  });
  if (orphans.length > 0) reportOnce('orphan-hidden', { tableId, cards: orphans.sort() });
  else clearKind('orphan-hidden');
}

/** Rajojen tarkistus levossa: pinon kortit ovat ruudulla (pöydän ulkopuolelle liukuva kaatonippu ei ole `[data-pcard]`). */
export function checkPileBounds(root: ParentNode, vp: { w: number; h: number }, tableId: string): void {
  if (vp.w <= 0 || vp.h <= 0) return;
  const out: string[] = [];
  root.querySelectorAll<HTMLElement>('[data-pcard]').forEach((el) => {
    const b = el.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) return; // ei asettelua (testiympäristö)
    if (outOfViewport({ cx: b.left + b.width / 2, cy: b.top + b.height / 2 }, vp, b.width / 2)) out.push(el.getAttribute('data-uid') ?? el.getAttribute('data-pcard') ?? '?');
  });
  if (out.length > 0) reportOnce('out-of-bounds', { tableId, where: 'pile', cards: out.sort() });
  else clearKind('out-of-bounds');
}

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
