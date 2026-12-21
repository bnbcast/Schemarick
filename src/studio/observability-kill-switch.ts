/* Emergency kill-switch registry for experimental features (hardening 0966).
 *
 * Resolution order (first source that mentions a feature wins, and a disable
 * always beats an enable):
 *   1. URL override        ?disable=drc-fast-path,auto-route-v2  /  ?enable=...
 *   2. Persisted override  localStorage['schemarick:killswitch:v1']
 *   3. Remote config       pre-fetched JSON object (optional, offline-safe)
 *   4. Compiled default    from the typed feature registry below
 *
 * Fail-safe rules: unparseable overrides are ignored (never "disable
 * everything"), unknown feature ids resolve disabled, and no network request
 * is ever made by this module. The registry is self-contained so it can be
 * adopted by the central feature-flag registry (item 0014) without changes.
 */

export type KillSwitchSource =
  | 'url-disable'
  | 'url-enable'
  | 'stored-disable'
  | 'stored-enable'
  | 'remote-disable'
  | 'remote-enable'
  | 'default';

export interface FeatureDefinition {
  /** Stable, lowercase id (letters, digits, dot, dash, underscore). */
  id: string;
  description: string;
  defaultEnabled: boolean;
  /** Team or role accountable for removing the flag. */
  owner: string;
  /** ISO date after which the flag should be deleted. */
  expiresOn?: string;
  experimental?: boolean;
}

export interface FeatureResolution {
  id: string;
  known: boolean;
  enabled: boolean;
  defaultEnabled: boolean;
  source: KillSwitchSource;
  reason: string;
}

export interface KillSwitchConfig {
  disable: string[];
  enable: string[];
}

export interface KillSwitchSources {
  /** `location.search`, e.g. `?disable=autoroute-v2`. */
  search?: string;
  /** Raw persisted JSON (localStorage value). */
  stored?: string | null;
  /** Already-fetched remote config object. */
  remote?: unknown;
}

export interface KillSwitchStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const KILL_SWITCH_STORAGE_KEY = 'schemarick:killswitch:v1';
export const KILL_SWITCH_SCHEMA_VERSION = 1;

const MAX_ID_LENGTH = 64;
const FEATURE_ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

/** Trim, validate, and canonicalize a feature id; returns null for junk. */
export function normalizeFeatureId(raw: unknown): string | null {
  const id = String(raw ?? '').trim().slice(0, MAX_ID_LENGTH);
  return FEATURE_ID_PATTERN.test(id) ? id.toLowerCase() : null;
}

function pushIds(target: Set<string>, value: unknown): void {
  if (Array.isArray(value)) {
    for (const entry of value) pushIds(target, entry);
    return;
  }
  if (typeof value !== 'string') return;
  for (const part of value.split(',')) {
    const id = normalizeFeatureId(part);
    if (id) target.add(id);
  }
}

function emptyConfig(): KillSwitchConfig {
  return { disable: [], enable: [] };
}

/** Parse a kill-switch config object (`{disable, enable}`); invalid input is ignored. */
export function parseKillSwitchConfig(raw: unknown): KillSwitchConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyConfig();
  const src = raw as Record<string, unknown>;
  const disable = new Set<string>();
  const enable = new Set<string>();
  pushIds(disable, src.disable ?? src.disabled ?? src.kill);
  pushIds(enable, src.enable ?? src.enabled);
  return { disable: [...disable].sort(), enable: [...enable].sort() };
}

/** Parse `?disable=a,b&enable=c` (repeatable parameters, `kill` is an alias). */
export function parseKillSwitchQuery(search: string | null | undefined): KillSwitchConfig {
  const text = String(search ?? '').replace(/^\?/, '');
  const disable = new Set<string>();
  const enable = new Set<string>();
  for (const pair of text.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    const key = (eq >= 0 ? pair.slice(0, eq) : pair).toLowerCase();
    const rawValue = eq >= 0 ? pair.slice(eq + 1) : '';
    let value = rawValue;
    try {
      value = decodeURIComponent(rawValue.replace(/\+/g, ' '));
    } catch {
      value = rawValue;
    }
    if (key === 'disable' || key === 'kill') pushIds(disable, value);
    else if (key === 'enable') pushIds(enable, value);
  }
  return { disable: [...disable].sort(), enable: [...enable].sort() };
}

/** Read the persisted override; corrupt JSON or storage errors fall back to none. */
export function loadKillSwitchConfig(storage: KillSwitchStorage | null | undefined): KillSwitchConfig {
  if (!storage) return emptyConfig();
  try {
    const raw = storage.getItem(KILL_SWITCH_STORAGE_KEY);
    return raw ? parseKillSwitchConfig(JSON.parse(raw)) : emptyConfig();
  } catch {
    return emptyConfig();
  }
}

/** Persist an override; an empty config removes the key. Returns false on storage failure. */
export function saveKillSwitchConfig(storage: KillSwitchStorage | null | undefined, config: KillSwitchConfig): boolean {
  if (!storage) return false;
  const clean = parseKillSwitchConfig(config);
  try {
    if (!clean.disable.length && !clean.enable.length) storage.removeItem(KILL_SWITCH_STORAGE_KEY);
    else storage.setItem(KILL_SWITCH_STORAGE_KEY, JSON.stringify({ schemaVersion: KILL_SWITCH_SCHEMA_VERSION, ...clean }));
    return true;
  } catch {
    return false;
  }
}

/** Disable (or re-enable) one feature in persisted overrides; returns the new config. */
export function setFeatureKilled(
  storage: KillSwitchStorage | null | undefined,
  id: string,
  disabled: boolean
): KillSwitchConfig {
  const featureId = normalizeFeatureId(id);
  const current = loadKillSwitchConfig(storage);
  if (!featureId) return current;
  const disable = new Set(current.disable);
  const enable = new Set(current.enable);
  if (disabled) {
    disable.add(featureId);
    enable.delete(featureId);
  } else {
    disable.delete(featureId);
    enable.delete(featureId);
  }
  const next: KillSwitchConfig = { disable: [...disable].sort(), enable: [...enable].sort() };
  saveKillSwitchConfig(storage, next);
  return next;
}

function parseStored(stored: string | null | undefined): KillSwitchConfig {
  if (!stored) return emptyConfig();
  try {
    return parseKillSwitchConfig(JSON.parse(stored));
  } catch {
    return emptyConfig();
  }
}

export class KillSwitchRegistry {
  private definitions = new Map<string, FeatureDefinition>();

  constructor(definitions: readonly FeatureDefinition[] = []) {
    for (const definition of definitions) this.register(definition);
  }

  /** Register a feature. Invalid or duplicate ids are programmer errors and throw. */
  register(definition: FeatureDefinition): void {
    const id = normalizeFeatureId(definition.id);
    if (!id) throw new Error(`Invalid feature id "${definition.id}".`);
    if (this.definitions.has(id)) throw new Error(`Duplicate feature id "${id}".`);
    this.definitions.set(id, { ...definition, id });
  }

  get(id: string): FeatureDefinition | undefined {
    const key = normalizeFeatureId(id);
    return key ? this.definitions.get(key) : undefined;
  }

  list(): FeatureDefinition[] {
    return [...this.definitions.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  resolve(id: string, sources: KillSwitchSources = {}): FeatureResolution {
    const key = normalizeFeatureId(id);
    const definition = key ? this.definitions.get(key) : undefined;
    if (!definition || !key) {
      return {
        id: String(id ?? ''),
        known: false,
        enabled: false,
        defaultEnabled: false,
        source: 'default',
        reason: 'Unregistered feature id; disabled (fail closed).'
      };
    }
    const layers: Array<{ prefix: 'url' | 'stored' | 'remote'; config: KillSwitchConfig }> = [
      { prefix: 'url', config: parseKillSwitchQuery(sources.search) },
      { prefix: 'stored', config: parseStored(sources.stored) },
      { prefix: 'remote', config: parseKillSwitchConfig(sources.remote) }
    ];
    // Disable always wins, regardless of which layer carries it.
    for (const layer of layers) {
      if (layer.config.disable.includes(key)) {
        const source = `${layer.prefix}-disable` as KillSwitchSource;
        return {
          id: key,
          known: true,
          enabled: false,
          defaultEnabled: definition.defaultEnabled,
          source,
          reason: `Disabled by ${layer.prefix} override.`
        };
      }
    }
    for (const layer of layers) {
      if (layer.config.enable.includes(key)) {
        const source = `${layer.prefix}-enable` as KillSwitchSource;
        return {
          id: key,
          known: true,
          enabled: true,
          defaultEnabled: definition.defaultEnabled,
          source,
          reason: `Enabled by ${layer.prefix} override.`
        };
      }
    }
    return {
      id: key,
      known: true,
      enabled: definition.defaultEnabled,
      defaultEnabled: definition.defaultEnabled,
      source: 'default',
      reason: `Compiled default (${definition.defaultEnabled ? 'enabled' : 'disabled'}).`
    };
  }

  snapshot(sources: KillSwitchSources = {}): FeatureResolution[] {
    return this.list().map((definition) => this.resolve(definition.id, sources));
  }

  /** Flags whose expiry date has passed and should be removed in the next release. */
  expired(now: Date = new Date()): FeatureDefinition[] {
    const at = now.getTime();
    return this.list().filter((definition) => {
      if (!definition.expiresOn) return false;
      const expires = Date.parse(definition.expiresOn);
      return Number.isFinite(expires) && expires < at;
    });
  }
}

/** Features currently governed by the kill switch. Keep ids forever; remove expired ones. */
export const DEFAULT_FEATURES: readonly FeatureDefinition[] = Object.freeze([
  {
    id: 'telemetry.error-tracking',
    description: 'Forward sanitized crash/error reports to the configured telemetry sink.',
    defaultEnabled: true,
    owner: 'observability',
    expiresOn: '2027-12-31',
    experimental: true
  },
  {
    id: 'telemetry.performance-metrics',
    description: 'Forward numeric latency/count metrics to the telemetry sink.',
    defaultEnabled: true,
    owner: 'observability',
    expiresOn: '2027-12-31',
    experimental: true
  },
  {
    id: 'telemetry.usage-events',
    description: 'Forward coarse feature-usage event names to the telemetry sink.',
    defaultEnabled: true,
    owner: 'observability',
    expiresOn: '2027-12-31',
    experimental: true
  },
  {
    id: 'pcb.fast-drc',
    description: 'BVH-accelerated DRC fast path.',
    defaultEnabled: true,
    owner: 'pcb',
    expiresOn: '2027-06-30'
  },
  {
    id: 'studio.autoroute-v2',
    description: 'Next-generation autorouter experiment (off by default).',
    defaultEnabled: false,
    owner: 'pcb',
    expiresOn: '2027-06-30',
    experimental: true
  },
  {
    id: 'wasm.shared-memory',
    description: 'SharedArrayBuffer-backed solver memory when cross-origin isolation allows it.',
    defaultEnabled: true,
    owner: 'sim-core',
    expiresOn: '2027-06-30'
  }
]);

export const defaultKillSwitchRegistry = new KillSwitchRegistry(DEFAULT_FEATURES);

function globalKillSwitchStorage(): KillSwitchStorage | null {
  try {
    const storage = (globalThis as { localStorage?: KillSwitchStorage }).localStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

/** Collect the overrides available in the current environment (no network). */
export function defaultKillSwitchSources(): KillSwitchSources {
  let search = '';
  try {
    const location = (globalThis as { location?: { search?: string } }).location;
    search = location?.search ?? '';
  } catch {
    search = '';
  }
  const storage = globalKillSwitchStorage();
  let stored: string | null = null;
  try {
    stored = storage ? storage.getItem(KILL_SWITCH_STORAGE_KEY) : null;
  } catch {
    stored = null;
  }
  return { search, stored };
}

/** True only when a registered feature resolves disabled. Unknown ids are not governed. */
export function isFeatureKilled(id: string, sources: KillSwitchSources = defaultKillSwitchSources()): boolean {
  const resolution = defaultKillSwitchRegistry.resolve(id, sources);
  return resolution.known && !resolution.enabled;
}

/** Registered feature state; unknown ids are treated as enabled (not governed). */
export function isFeatureEnabled(id: string, sources: KillSwitchSources = defaultKillSwitchSources()): boolean {
  const resolution = defaultKillSwitchRegistry.resolve(id, sources);
  return resolution.known ? resolution.enabled : true;
}
