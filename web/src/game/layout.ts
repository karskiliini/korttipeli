// Pöytänäkymän geometria ja paikkojen näyttötiedot (peilaa iOS:n TableLayout / SeatDisplay / TurnTimer).

import type { BaseView, Msg } from '@korttipeli/engine';
import { namedResultMsg } from '@korttipeli/engine';
import type { SeatInfo, TableSummary } from '@korttipeli/protocol';
import { getLocale, t, tMsg, translateMsg } from '../i18n/index.ts';

/** Paikkaindeksit näyttöjärjestyksessä: slotti 0 = oma paikka (alhaalla), seuraavat myötäpäivään. */
export function displayOrder(count: number, mySeat: number | null): number[] {
  if (count <= 0) return [];
  const start = mySeat !== null && mySeat >= 0 && mySeat < count ? mySeat : 0;
  return Array.from({ length: count }, (_, i) => (start + i) % count);
}

export function slotOf(seat: number, count: number, mySeat: number | null): number {
  const i = displayOrder(count, mySeat).indexOf(seat);
  return i < 0 ? 0 : i;
}

/**
 * Tikkipelien tikkipino (Ristikontra won0/won1, Marjapussi taken0/1/2, Ramina won): paikka, jonka luona pino on.
 * Paikka on kiinteä: riippuu vain pelistä, pinosta, pelaajamäärästä ja omasta paikasta, ei pöydän korttimäärästä
 * eikä asettelusta (SPEC §10 Tikkipinot). Joukkueen pino on oman joukkueen jäsenen (itse) tai muuten joukkueen
 * pienimmän paikan luona; null = pino ei ole tikkipino.
 */
export function trickPileSeat(game: string, pileId: string, numPlayers: number, mySeat: number | null): number | null {
  const me = mySeat !== null && mySeat >= 0 && mySeat < numPlayers ? mySeat : null;
  if (game === 'ramina') return pileId === 'won' ? (me ?? 0) : null;
  const m = /^(won|taken)(\d+)$/.exec(pileId);
  if (!m) return null;
  if ((game === 'ristikontra' && m[1] !== 'won') || (game === 'marjapussi' && m[1] !== 'taken') || (game !== 'ristikontra' && game !== 'marjapussi')) return null;
  const team = Number(m[2]);
  const teams = game === 'marjapussi' && numPlayers !== 4 ? numPlayers : 2;
  if (team >= teams) return null;
  if (me !== null && me % teams === team) return me;
  return team < numPlayers ? team : null;
}

/**
 * Kääntö-/tikkipinon paikka paikan avatariin nähden. Ylä- ja alapaikalla (vaakasuunnassa keskellä) pino on avatarin
 * vieressä; sivupaikoilla se on avatarin yläpuolella, jottei se mene kapealla näytöllä pöydän keskialueen päälle.
 */
export function capturedSide(left: number, slot: number): 'left' | 'right' | 'above' {
  if (Math.abs(left - 50) > 15) return 'above';
  return left > 50 || (left === 50 && slot === 0) ? 'left' : 'right';
}

/** Kulma radiaaneina: 0 = alhaalla, kasvaa myötäpäivään (alhaalta vasemmalle, ylös, oikealle). */
export function angle(slot: number, count: number): number {
  return count > 0 ? (2 * Math.PI * slot) / count : 0;
}

/** Paikan keskipiste prosentteina pöytäalueesta (0–100) soikiolla; rx/ry = soikion puoliakselit prosentteina. */
export function seatPosition(slot: number, count: number, rx = 43, ry = 41): { left: number; top: number } {
  const a = angle(slot, count);
  return { left: 50 - rx * Math.sin(a), top: 50 + ry * Math.cos(a) };
}

/**
 * Kasino/laisto: pöydän irtokorttien koon kerroin. Kortit ovat rivittyvänä ruudukkona (ei päällekkäin), ja
 * kun kortteja on paljon, ne pienenevät, jotta kaikki mahtuvat näkyviin myös kapealla (390 px) näytöllä.
 */
export function spreadScale(count: number): number {
  if (count <= 8) return 1;
  if (count <= 12) return 0.82;
  if (count <= 18) return 0.66;
  return 0.54;
}

/** Käsiviuhkan kulmat asteina (symmetrinen). */
export function fanAngles(count: number, step = 3, maxTotal = 30): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const s = Math.min(step, maxTotal / (count - 1));
  const mid = (count - 1) / 2;
  return Array.from({ length: count }, (_, i) => (i - mid) * s);
}

/** Vastustajan käsiviuhkan enimmäiskorttimäärä, jonka jälkeen viuhka tiivistyy samaan leveyteen. */
export const OPP_FAN_MAX = 13;
/** Korttien väli viuhkassa kortin leveyksinä. */
export const OPP_FAN_STEP = 0.3;

export interface OpponentFan {
  /** Viuhkan kokonaisleveys kortin leveyksinä (kasvaa korttimäärän mukana, rajattu OPP_FAN_MAX:iin). */
  width: number;
  /** Korttien vasen reuna kortin leveyksinä viuhkan vasemmasta reunasta. */
  lefts: number[];
  /** Korttien kallistus asteina. */
  angles: number[];
}

/** Vastustajan käden viuhka (selkäpuoli ylöspäin): leveys kertoo korttimäärän; yli OPP_FAN_MAX korttia tiivistyy. */
export function opponentFan(count: number): OpponentFan {
  if (count <= 0) return { width: 0, lefts: [], angles: [] };
  const step = count <= OPP_FAN_MAX ? OPP_FAN_STEP : (OPP_FAN_STEP * (OPP_FAN_MAX - 1)) / (count - 1);
  return {
    width: 1 + (count - 1) * step,
    lefts: Array.from({ length: count }, (_, i) => i * step),
    angles: fanAngles(count, 4, 36),
  };
}

export interface SeatDisplay {
  index: number;
  name: string;
  avatarId: string | null;
  isBot: boolean;
  connected: boolean;
  autopilot: boolean;
  isFree: boolean;
  handCount: number;
  scoreText: string | null;
  infoLines: string[];
  isActive: boolean;
  isMe: boolean;
}

export function scoreText(v: number): string {
  return Number.isInteger(v) ? String(v) : String(v);
}

export function infoLine(key: string, value: string | number | boolean): string | null {
  if (typeof value === 'boolean') return value ? key : null;
  return `${key}: ${value}`;
}

export function makeSeatDisplays(args: {
  table: TableSummary | null;
  base: BaseView | null;
  activeSeats: number[];
  mySeat: number | null;
  playing?: boolean;
}): SeatDisplay[] {
  const { table, base, activeSeats, mySeat } = args;
  const playing = args.playing ?? true;
  const count = base?.numPlayers ?? table?.seats.length ?? 0;
  // Useampi botti samassa pöydässä numeroidaan paikkajärjestyksessä ("Botti 1", "Botti 2"), jotta nimet erottuvat.
  const botSeats = (table?.seats ?? []).filter((s) => s.isBot && !s.user).map((s) => s.index).sort((a, b) => a - b);
  return Array.from({ length: count }, (_, i) => {
    const seat: SeatInfo | undefined = table?.seats.find((s) => s.index === i);
    const pv = base && i < base.players.length ? base.players[i] : undefined;
    let name = t('seat.name', { n: i + 1 });
    let isFree = false;
    if (seat?.user) name = seat.user.displayName;
    else if (seat?.isBot) name = botSeats.length > 1 ? t('seat.botN', { n: botSeats.indexOf(i) + 1 }) : t('seat.bot');
    else if (seat) {
      name = t('seat.free');
      isFree = true;
    }
    const info = pv?.info ?? {};
    return {
      index: i,
      name,
      avatarId: seat?.user?.avatarId ?? (seat?.isBot ? (seat.botAvatarId ?? null) : null),
      isBot: seat?.isBot ?? false,
      connected: seat ? seat.isBot || seat.user === null || seat.connected : true,
      autopilot: seat?.autopilot ?? false,
      isFree,
      handCount: pv?.handCount ?? 0,
      scoreText: pv?.score !== undefined ? scoreText(pv.score) : null,
      infoLines: Object.keys(info)
        .sort()
        .flatMap((k) => infoLine(tMsg(pv?.infoMsg?.[k], k), pv?.infoValueMsg?.[k] ? tMsg(pv.infoValueMsg[k], String(info[k])) : info[k]) ?? []),
      isActive: playing && activeSeats.includes(i),
      isMe: mySeat === i,
    };
  });
}

/** Paikan pelaajan nimi näyttöä varten; null jos paikalla ei ole pelaajaa (vapaa tai tuntematon). */
export function playerName(seats: SeatDisplay[], index: number): string | null {
  const s = seats.find((x) => x.index === index);
  return s && !s.isFree ? s.name : null;
}

const TURN_STATUS = /^Paikan (\d+) vuoro: ([\s\S]*)$/;

/**
 * Pelin tilarivin "Paikan N vuoro: …" -alku käännetään: oma vuoro → "Sinun vuorosi: …",
 * muu paikka → "Vuorossa <nimi>: …" jos nimi tiedossa, muuten teksti sellaisenaan.
 */
export function turnStatusText(status: string, mySeat: number | null, nameOf: (seat: number) => string | null): string {
  const m = TURN_STATUS.exec(status);
  if (!m) return status;
  const seat = Number(m[1]) - 1;
  const rest = m[2];
  if (seat === mySeat) return t('status.yourTurn', { rest });
  const name = nameOf(seat);
  return name ? t('status.turnOf', { name, rest }) : status;
}

/**
 * Pelin tilarivi nykyisellä kielellä. Rakenteisesta viestistä (statusMsg): `turn`-parametri (1-pohjainen paikka)
 * muotoillaan kuten turnStatusText: oma vuoro → "Sinun vuorosi: …", muu paikka → "Vuorossa <nimi>: …" jos nimi tiedossa,
 * muuten moottorin oma "Paikan N vuoro: …" -muoto. Ilman statusMsg:tä käytetään suomenkielistä status-tekstiä.
 */
export function statusLine(base: { status?: string; statusMsg?: Msg }, mySeat: number | null, nameOf: (seat: number) => string | null): string | null {
  const m = base.statusMsg;
  if (!m) return base.status ? turnStatusText(base.status, mySeat, nameOf) : null;
  const turn = m.params?.turn;
  if (typeof turn !== 'number') {
    // Pelin päätyttyä tilarivi = tulosviesti: paikkanumerot nimillä kuten tulosikkunassa.
    const named = namedResultMsg(m, (i) => nameOf(i) ?? t('seat.name', { n: i + 1 }));
    return translateMsg(getLocale(), named ?? m);
  }
  const { turn: _turn, ...rest } = m.params ?? {};
  void _turn;
  const restText = translateMsg(getLocale(), { key: m.key, params: rest });
  if (turn - 1 === mySeat) return t('status.yourTurn', { rest: restText });
  const name = nameOf(turn - 1);
  return name ? t('status.turnOf', { name, rest: restText }) : translateMsg(getLocale(), m);
}

/** Valepaskan automaattisen hyväksynnän vihje (nykyisellä kielellä). */
export function autoAcceptHint(): string {
  return t('status.autoAccept');
}

/** Valepaska: ilmoitettu kaato odottaa (vuorossa olevalla on sekä challenge että accept) → palvelin hyväksyy sen itsestään. */
export function showAutoAcceptHint(moves: ReadonlyArray<{ move: { type?: unknown } }>): boolean {
  const has = (t: string) => moves.some((m) => m.move.type === t);
  return has('accept') && has('challenge');
}

/** Jäljellä oleva aika millisekunteina (null = ei rajaa). */
export function remainingMs(deadline: string | null, nowMs: number): number | null {
  if (!deadline) return null;
  const t = Date.parse(deadline);
  return Number.isNaN(t) ? null : Math.max(0, t - nowMs);
}

/** 1 = täysi aika jäljellä, 0 = loppu. */
export function timerProgress(remaining: number, totalMs: number): number {
  return totalMs > 0 ? Math.min(1, Math.max(0, remaining / totalMs)) : 1;
}

export function timerText(remainingMsValue: number): string {
  const s = Math.ceil(remainingMsValue / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`;
}
