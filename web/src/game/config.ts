// Sääntöeditorin logiikka: esiasetukset ja pöytäkortin apufunktiot. Käyttää enginen
// defaultConfig/summarizeConfig-funktioita (sama skeema kuin palvelimella ja iOS:llä).

import { defaultConfig, gameName, summarizeConfig } from '@korttipeli/engine';
import type { ConfigProperty } from '@korttipeli/engine';
import type { GameInfo, TableSummary } from '@korttipeli/protocol';
import { getLocale, t } from '../i18n/index.ts';
import type { Locale } from '../i18n/index.ts';
import type { MessageKey } from '../i18n/index.ts';

export type ConfigValues = Record<string, boolean | number | string>;

export const DEFAULT_PRESET = '__default';
export const CUSTOM_PRESET = '__custom';

export const TIMEOUTS: readonly { sec: number; labelKey: MessageKey }[] = [
  { sec: 0, labelKey: 'timeout.none' },
  { sec: 30, labelKey: 'timeout.30s' },
  { sec: 60, labelKey: 'timeout.1m' },
  { sec: 120, labelKey: 'timeout.2m' },
  { sec: 300, labelKey: 'timeout.5m' },
  { sec: 900, labelKey: 'timeout.15m' },
  { sec: 3600, labelKey: 'timeout.1h' },
  { sec: 86400, labelKey: 'timeout.24h' },
];

/** Pelin oletukset, joiden päälle esiasetus (tai ei mitään) levitetään. */
export function configFor(game: GameInfo, presetId: string | null): ConfigValues {
  const base = defaultConfig<ConfigValues>(game.configSchema);
  const preset = presetId ? game.presets.find((p) => p.id === presetId) : undefined;
  return { ...base, ...(preset?.config as ConfigValues | undefined) };
}

function sameConfig(a: ConfigValues, b: ConfigValues): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
}

/** Paikkamäärä, johon asetukset lukitsevat pöydän (kasinon 8 syrjään pantua korttia: vain kaksinpeli), tai null. */
export function lockedSeats(game: GameInfo, values: ConfigValues): number | null {
  if (game.id === 'kasino' && values.removeEightCards === true && game.minPlayers <= 2 && game.maxPlayers >= 2) return 2;
  return null;
}

/** Mikä esiasetus vastaa nykyisiä arvoja (DEFAULT_PRESET, esiasetuksen id tai CUSTOM_PRESET). */
export function currentPreset(game: GameInfo, values: ConfigValues): string {
  if (sameConfig(values, configFor(game, null))) return DEFAULT_PRESET;
  const hit = game.presets.find((p) => sameConfig(values, configFor(game, p.id)));
  return hit ? hit.id : CUSTOM_PRESET;
}

/** Uuden pöydän oletuspaikkamäärä: esiasetuksen players, pelin defaultPlayers tai min(4, max); rajattuna sallittuun. */
export function defaultSeats(game: GameInfo, presetId: string | null): number {
  const preset = presetId ? game.presets.find((p) => p.id === presetId) : undefined;
  const n = preset?.players ?? game.defaultPlayers ?? Math.min(4, game.maxPlayers);
  return Math.min(game.maxPlayers, Math.max(game.minPlayers, n));
}

export function seatRange(game: GameInfo): { min: number; max: number } {
  return { min: game.minPlayers, max: game.maxPlayers };
}

/**
 * Rivit "Kova kakkonen: kyllä" pöydälle. Lasketaan asiakkaalla skeemasta ja pöydän asetuksista valitulla kielellä
 * (palvelimen configSummary on aina suomeksi); se on varalla vain jos pelin skeemaa ei tunneta.
 */
export function summaryLines(table: TableSummary, game: GameInfo | undefined, locale: Locale = getLocale()): string[] {
  if (game && Object.keys(game.configSchema.properties).length > 0) return summarizeConfig(game.configSchema, table.variantConfig, locale);
  return table.configSummary;
}

/** Pelin näyttönimi valitulla kielellä; tuntemattomalle pelille `fallback` (palvelimen suomenkielinen nimi). */
export function gameLabel(game: Pick<GameInfo, 'name' | 'nameEn'> | undefined, fallback: string, locale: Locale = getLocale()): string {
  return game ? gameName(game, locale) : fallback;
}

export function filledSeats(table: TableSummary): number {
  return table.seats.filter((s) => s.user !== null || s.isBot).length;
}

export function hasFreeSeat(table: TableSummary): boolean {
  return table.seats.some((s) => s.user === null && !s.isBot);
}

export function isSeated(table: TableSummary, userId: string | undefined): boolean {
  return !!userId && table.seats.some((s) => s.user?.id === userId);
}

/** Arvon asettaminen kentälle (booleanit, kokonaisluvut, enumit). */
export function coerceValue(prop: ConfigProperty, raw: string | boolean): boolean | number | string {
  if (prop.type === 'boolean') return raw === true || raw === 'true';
  if (prop.type === 'integer') return Number(raw);
  return String(raw);
}

export function statusText(status: TableSummary['status']): string {
  return status === 'waiting' ? t('status.waiting') : status === 'playing' ? t('status.playing') : t('status.finished');
}
