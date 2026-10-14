// VariantConfig-skeeman apufunktiot: oletukset, validointi ja sääntöyhteenveto.
// Sama skeema rakentaa asiakkaan sääntöeditorin ja lobbyn hover-yhteenvedon.

import type { ConfigProperty, ConfigSchema, GameModule } from './types.ts';
import { ConfigError } from './types.ts';

export function defaultConfig<C extends object>(schema: ConfigSchema): C {
  const out: Record<string, unknown> = {};
  for (const [key, prop] of Object.entries(schema.properties)) out[key] = prop.default;
  return out as C;
}

function checkValue(key: string, prop: ConfigProperty, value: unknown): void {
  const fail = (why: string): never => {
    throw new ConfigError(`Asetus "${key}": ${why}`);
  };
  if (prop.type === 'boolean') {
    if (typeof value !== 'boolean') fail('pitää olla true/false');
  } else if (prop.type === 'integer') {
    if (typeof value !== 'number' || !Number.isInteger(value)) fail('pitää olla kokonaisluku');
    const n = value as number;
    if (prop.minimum !== undefined && n < prop.minimum) fail(`vähintään ${prop.minimum}`);
    if (prop.maximum !== undefined && n > prop.maximum) fail(`enintään ${prop.maximum}`);
  } else if (prop.type === 'string') {
    if (typeof value !== 'string') fail('pitää olla merkkijono');
  } else {
    fail('tuntematon tyyppi skeemassa');
  }
  if (prop.enum && !prop.enum.includes(value as number | string)) {
    fail(`sallitut arvot: ${prop.enum.join(', ')}`);
  }
}

/**
 * Täydentää osittaisen configin oletuksilla ja validoi sen. Tuntemattomat avaimet
 * hylätään ("game"-avain sallitaan ja pudotetaan, koska SPEC:n esimerkeissä se on mukana).
 */
export function resolveConfig<C extends object>(schema: ConfigSchema, partial: object = {}): C {
  const out = defaultConfig<Record<string, unknown>>(schema);
  for (const [key, value] of Object.entries(partial)) {
    if (key === 'game') continue;
    const prop = Object.hasOwn(schema.properties, key) ? schema.properties[key] : undefined;
    if (!prop) throw new ConfigError(`Tuntematon asetus "${key}"`);
    if (prop.readOnly && value !== prop.default) {
      throw new ConfigError(`Asetus "${key}" on kiinteä`);
    }
    checkValue(key, prop, value);
    out[key] = value;
  }
  return out as C;
}

function formatValue(prop: ConfigProperty, value: unknown): string {
  if (prop.type === 'boolean') return value ? 'kyllä' : 'ei';
  if (prop.enum && prop.enumTitles) {
    const i = prop.enum.indexOf(value as number | string);
    if (i >= 0 && prop.enumTitles[i] !== undefined) return prop.enumTitles[i];
  }
  return String(value);
}

/** Rivit muotoa "Kova kakkonen: kyllä" lobbyn popoveriin. Piilotetut avaimet (hidden) ohitetaan. */
export function summarizeConfig(schema: ConfigSchema, config: object): string[] {
  const values = config as Record<string, unknown>;
  return Object.entries(schema.properties)
    .filter(([, prop]) => !prop.hidden)
    .map(([key, prop]) => `${prop.title}: ${formatValue(prop, values[key] ?? prop.default)}`);
}

export function checkPlayerCount(module: Pick<GameModule, 'name' | 'minPlayers' | 'maxPlayers'>, n: number): void {
  if (!Number.isInteger(n) || n < module.minPlayers || n > module.maxPlayers) {
    throw new ConfigError(`${module.name}: pelaajia pitää olla ${module.minPlayers}–${module.maxPlayers}, oli ${n}`);
  }
}
