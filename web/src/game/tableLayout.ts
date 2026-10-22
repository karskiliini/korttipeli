// Pöytäasettelun nimetyt ankkurit: yksi totuuden lähde. Kaatopakka (discard) on pöydän kaatokorttien määränpää.
// Päätös 22.10.: kaatopakka on toistaiseksi pöydän ulkopuolella (huovan oikean reunan yli); sen voi myöhemmin siirtää
// pöydälle muuttamalla vain `discardAnchorRect`-funktiota. Liukusuunta lasketaan aina pinon keskipisteestä tähän ankkuriin
// (ei kaatajan paikasta, ei kovakoodattua suuntaa).

export interface Point { cx: number; cy: number; w: number; h: number }

/** Kaatopakan ankkurin nimi RectMapissa. */
export const DISCARD_ANCHOR = 'offTable';

/** Etäisyys huovan oikeasta reunasta kaatopakan keskipisteeseen kortinleveyksinä. */
export const DISCARD_OFFSET_CARDS = 0.6;

/** Kaatopakan sijainti: huovan oikean reunan yli, huovan pystykeskellä (riippumaton pinosta ja kaatajasta). */
export function discardAnchorRect(felt: { cx: number; cy: number; w: number }, cardW: number): Point {
  return { cx: felt.cx + felt.w / 2 + DISCARD_OFFSET_CARDS * cardW, cy: felt.cy, w: 0, h: 0 };
}

/** Liukuvektori pinon keskipisteestä kaatopakkaan. */
export function slideVector(center: { cx: number; cy: number }, target: { cx: number; cy: number } | null): { dx: number; dy: number } {
  return target ? { dx: target.cx - center.cx, dy: target.cy - center.cy } : { dx: 0, dy: 0 };
}
