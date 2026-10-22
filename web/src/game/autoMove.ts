// Pakkosiirron laskuri (game.view.turn.autoMoveAt): palvelin tekee pakkosiirron (paskahousun pickUp, seiskanvaihdon draw)
// tähän ajankohtaan mennessä. Palvelin ei lähetä omaa kellonaikaansa, joten kestoa ei voi ankkuroida palvelimen arvioon;
// kesto lasketaan viestin saapumishetkellä (asiakkaan kello) ja laskuri animoidaan siitä alkaen omalla kellollaan.
// Kellojen ero ei siis kasva vaan vaikuttaa vain alkuhetken kestoon.

/** Pakkosiirron tavanomainen viive (palvelin: 1,5 s); käytetään, kun kellojen ero tekee laskennasta epäuskottavan. */
export const AUTO_MOVE_DEFAULT_MS = 1500;
/** Yli tämän kesto on epäuskottava (asiakkaan kello jäljessä): käytetään oletusta. */
export const AUTO_MOVE_MAX_MS = 5000;

/** Laskurin kesto millisekunteina viestin saapumishetkellä, tai null jos kenttä puuttuu / ei ole aikaleima. */
export function autoMoveTotalMs(autoMoveAt: string | null | undefined, arrivedAtMs: number): number | null {
  if (!autoMoveAt) return null;
  const at = Date.parse(autoMoveAt);
  if (!Number.isFinite(at)) return null;
  const ms = Math.max(0, at - arrivedAtMs);
  return ms > AUTO_MOVE_MAX_MS ? AUTO_MOVE_DEFAULT_MS : ms;
}
