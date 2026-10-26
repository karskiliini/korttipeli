// Risti-seiska: antamisen merkki (SPEC §10, rules/risti-seiska.md "Antamisen merkki"). Puhdas logiikka ja geometria.
// Antopelissä `ask` asettaa pendingFor = pyytäjä (vastaanottaja); antaja on edellinen pelaaja. Merkki näkyy, kunnes
// `give` on käsitelty (jonon näyttämä näkymä, pendingFor = null) -> korttilento hoitaa loppuliikkeen.

import type { BaseView } from '@korttipeli/engine';
import { sevensViewOf } from './sevens.ts';

export type GiveRole = 'giver' | 'receiver' | 'other';

export interface GiveSign {
  giver: number;
  receiver: number;
  /** Katsojan rooli: antaja (valitsee kortin), vastaanottaja (odottaa) tai muu (sivusta seuraaja / katsoja). */
  role: GiveRole;
}

/** Näkymän leveys (px), jonka alla käsi jätetään pois ja jäljelle jää vain nuoli ja korostus. */
export const GIVE_COMPACT_MAX_W = 400;

/** Antamisen merkki näytettävästä näkymästä: null, kun kenenkään ei tarvitse antaa korttia. */
export function giveSignOf(view: BaseView | null | undefined, mySeat: number | null): GiveSign | null {
  const v = sevensViewOf(view);
  if (!v || v.phase === 'finished' || v.pendingFor === null || v.pendingFor === undefined) return null;
  const n = v.numPlayers;
  if (n < 2) return null;
  const receiver = v.pendingFor;
  const giver = (receiver + n - 1) % n;
  const role: GiveRole = mySeat === giver ? 'giver' : mySeat === receiver ? 'receiver' : 'other';
  return { giver, receiver, role };
}

/** Kapea näkymä: vain nuoli ja korostus (ei kättä). */
export const isCompactSign = (width: number): boolean => width > 0 && width <= GIVE_COMPACT_MAX_W;

export interface Pt { x: number; y: number }

export interface GiveGeometry {
  start: Pt;
  ctrl: Pt;
  end: Pt;
  /** SVG-polku (neliöllinen Bézier-käyrä) antajan alueelta vastaanottajan suuntaan. */
  path: string;
  /** Nuolenkärki päätepisteessä: kärki ja kaksi siipeä. */
  head: [Pt, Pt, Pt];
  /** Käden keskipiste (vastaanottajan puolella) ja kulma asteina (0 = ylös) kohti antajaa. */
  hand: Pt;
  handAngle: number;
}

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/**
 * Geometria pikseleinä. `giver` ja `receiver` ovat paikkojen keskipisteet prosentteina pöydästä (seatPosition),
 * `w` x `h` pöytäalueen koko. Nuoli lähtee antajan paikalta pöydän keskustaa kohti ja kaartuu vastaanottajan suuntaan.
 */
export function giveGeometry(giver: { left: number; top: number }, receiver: { left: number; top: number }, w: number, h: number): GiveGeometry {
  const g: Pt = { x: (giver.left * w) / 100, y: (giver.top * h) / 100 };
  const r: Pt = { x: (receiver.left * w) / 100, y: (receiver.top * h) / 100 };
  const c: Pt = { x: w / 2, y: h / 2 };
  const start = lerp(g, c, 0.3);
  const end = lerp(r, c, 0.32);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  // Kaarevuus: sivuttain pois suoralta viivalta (suora ylös/alas -nuoli kaartuu oikealle).
  const sign = dx > 1 ? 1 : dx < -1 ? -1 : dy >= 0 ? -1 : 1;
  const nx = (-dy / len) * sign;
  const ny = (dx / len) * sign;
  const mid = lerp(start, end, 0.5);
  const bulge = 0.34 * len;
  const ctrl: Pt = { x: mid.x + nx * bulge, y: mid.y + ny * bulge };
  // Nuolenkärki: suunta käyrän päätepisteessä (ctrl -> end).
  const ex = end.x - ctrl.x;
  const ey = end.y - ctrl.y;
  const el = Math.hypot(ex, ey) || 1;
  const ux = ex / el;
  const uy = ey / el;
  const s = Math.min(18, Math.max(10, len * 0.07));
  const head: [Pt, Pt, Pt] = [
    end,
    { x: end.x - ux * s - uy * s * 0.6, y: end.y - uy * s + ux * s * 0.6 },
    { x: end.x - ux * s + uy * s * 0.6, y: end.y - uy * s - ux * s * 0.6 },
  ];
  const hand = lerp(r, g, 0.2);
  const handAngle = (Math.atan2(g.x - r.x, -(g.y - r.y)) * 180) / Math.PI;
  const f = (p: Pt): string => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  return { start, ctrl, end, path: `M ${f(start)} Q ${f(ctrl)} ${f(end)}`, head, hand, handAngle };
}
