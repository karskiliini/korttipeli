// Sääntöeditorin logiikka: esiasetukset ja pöytäkortin apufunktiot. Käyttää enginen
// defaultConfig/summarizeConfig-funktioita (sama skeema kuin palvelimella ja iOS:llä).

import { defaultConfig, summarizeConfig } from '@korttipeli/engine';
import type { ConfigProperty } from '@korttipeli/engine';
import type { GameInfo, TableSummary } from '@korttipeli/protocol';

export type ConfigValues = Record<string, boolean | number | string>;

export const DEFAULT_PRESET = '__default';
export const CUSTOM_PRESET = '__custom';

export const TIMEOUTS: readonly { sec: number; label: string }[] = [
  { sec: 0, label: 'Ei rajaa' },
  { sec: 30, label: '30 sekuntia' },
  { sec: 60, label: '1 minuutti' },
  { sec: 120, label: '2 minuuttia' },
  { sec: 300, label: '5 minuuttia' },
  { sec: 900, label: '15 minuuttia' },
  { sec: 3600, label: '1 tunti' },
  { sec: 86400, label: '24 tuntia' },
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

/** Mikä esiasetus vastaa nykyisiä arvoja (DEFAULT_PRESET, esiasetuksen id tai CUSTOM_PRESET). */
export function currentPreset(game: GameInfo, values: ConfigValues): string {
  if (sameConfig(values, configFor(game, null))) return DEFAULT_PRESET;
  const hit = game.presets.find((p) => sameConfig(values, configFor(game, p.id)));
  return hit ? hit.id : CUSTOM_PRESET;
}

export function seatRange(game: GameInfo): { min: number; max: number } {
  return { min: game.minPlayers, max: game.maxPlayers };
}

/** Rivit "Kova kakkonen: kyllä" pöydälle (palvelimen configSummary, tai laskettuna skeemasta). */
export function summaryLines(table: TableSummary, game: GameInfo | undefined): string[] {
  if (table.configSummary.length > 0) return table.configSummary;
  return game ? summarizeConfig(game.configSchema, table.variantConfig) : [];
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
  return status === 'waiting' ? 'Odottaa' : status === 'playing' ? 'Käynnissä' : 'Päättynyt';
}
