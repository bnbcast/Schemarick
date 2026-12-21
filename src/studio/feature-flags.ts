/* Central typed feature-flag registry (hardening 0014).
 *
 * One place lists every experimental toggle with a literal id, owner, default
 * and expiry date. Resolution reuses the kill-switch layering (URL override >
 * persisted override > remote config > compiled default, disable always wins)
 * while adding:
 *   - a literal `FeatureFlagId` union so misspelled flags fail at compile time,
 *   - subscription-friendly snapshots for React stores,
 *   - persistence helpers bound to a storage object (localStorage in the app).
 * No network access and no browser globals: Node tests inject storage.
 */
import { reportCaughtError } from './error-reporting.ts';
import {
  DEFAULT_FEATURES,
  KILL_SWITCH_STORAGE_KEY,
  KillSwitchRegistry,
  loadKillSwitchConfig,
  saveKillSwitchConfig,
  type FeatureDefinition,
  type FeatureResolution,
  type KillSwitchConfig,
  type KillSwitchSources,
  type KillSwitchSource,
  type KillSwitchStorage
} from './observability-kill-switch.ts';

/** Literal ids of every registered flag. Keep in sync with FEATURE_FLAGS (tested). */
export const FEATURE_FLAG_IDS = [
  'pcb.fast-drc',
  'studio.autoroute-v2',
  'telemetry.error-tracking',
  'telemetry.performance-metrics',
  'telemetry.usage-events',
  'wasm.shared-memory'
] as const;

export type FeatureFlagId = (typeof FEATURE_FLAG_IDS)[number];

export interface FeatureFlagDefinition extends FeatureDefinition {
  id: FeatureFlagId;
}

function isFeatureFlagId(id: string): id is FeatureFlagId {
  return (FEATURE_FLAG_IDS as readonly string[]).includes(id);
}

/** Compiled registry: mirrors DEFAULT_FEATURES with literal ids. */
export const FEATURE_FLAGS: readonly FeatureFlagDefinition[] = Object.freeze(
  DEFAULT_FEATURES
    .filter((definition) => isFeatureFlagId(definition.id))
    .map((definition) => ({ ...definition, id: definition.id as FeatureFlagId }))
);

export interface FeatureFlagSnapshot {
  id: FeatureFlagId;
  enabled: boolean;
  defaultEnabled: boolean;
  source: KillSwitchSource;
  /** True when an override (URL/stored/remote) decided the value. */
  overridden: boolean;
  reason: string;
}

export interface FeatureFlagRegistryOptions {
  storage?: KillSwitchStorage | null;
  sources?: KillSwitchSources;
}

export type FeatureFlagListener = (snapshot: readonly FeatureFlagSnapshot[]) => void;

/** Typed facade over the kill-switch registry with persistence and subscriptions. */
export class FeatureFlagRegistry {
  private readonly killSwitch: KillSwitchRegistry;
  private readonly storage: KillSwitchStorage | null;
  private sources: KillSwitchSources;
  private readonly listeners = new Set<FeatureFlagListener>();

  constructor(
    definitions: readonly FeatureFlagDefinition[] = FEATURE_FLAGS,
    options: FeatureFlagRegistryOptions = {}
  ) {
    this.killSwitch = new KillSwitchRegistry(definitions);
    this.storage = options.storage ?? null;
    // Persisted overrides are always layered in; explicit sources (URL/remote)
    // can still override the stored value for the same flag.
    this.sources = { ...this.storedSources(), ...options.sources };
  }

  private storedSources(): KillSwitchSources {
    if (!this.storage) return {};
    try {
      const stored = this.storage.getItem(KILL_SWITCH_STORAGE_KEY);
      return stored ? { stored } : {};
    } catch {
      return {};
    }
  }

  ids(): FeatureFlagId[] {
    return this.killSwitch.list().map((definition) => definition.id as FeatureFlagId);
  }

  definition(id: FeatureFlagId): FeatureDefinition | undefined {
    return this.killSwitch.get(id);
  }

  resolve(id: FeatureFlagId): FeatureResolution {
    return this.killSwitch.resolve(id, this.sources);
  }

  isEnabled(id: FeatureFlagId): boolean {
    return this.resolve(id).enabled;
  }

  snapshot(): FeatureFlagSnapshot[] {
    return this.ids().map((id) => {
      const resolution = this.resolve(id);
      return {
        id,
        enabled: resolution.enabled,
        defaultEnabled: resolution.defaultEnabled,
        source: resolution.source,
        overridden: resolution.source !== 'default',
        reason: resolution.reason
      };
    });
  }

  /** Current persisted overrides (disable/enable lists). */
  overrides(): KillSwitchConfig {
    return loadKillSwitchConfig(this.storage);
  }

  /**
   * Persist one override (`true` force-enable, `false` disable, `null` clear).
   * Returns the new config; notifies subscribers. Storage failure keeps memory state.
   */
  setOverride(id: FeatureFlagId, enabled: boolean | null): KillSwitchConfig {
    const current = this.overrides();
    const disable = new Set(current.disable);
    const enable = new Set(current.enable);
    disable.delete(id);
    enable.delete(id);
    if (enabled === true) enable.add(id);
    else if (enabled === false) disable.add(id);
    return this.setOverrides({ disable: [...disable].sort(), enable: [...enable].sort() });
  }

  setOverrides(config: KillSwitchConfig): KillSwitchConfig {
    saveKillSwitchConfig(this.storage, config);
    const stored = this.storedSources();
    const next: KillSwitchSources = { ...this.sources };
    if (stored.stored === undefined) delete next.stored;
    else next.stored = stored.stored;
    this.sources = next;
    this.notify();
    return this.overrides();
  }

  /** Replace the URL/remote inputs (stored overrides are re-read from storage). */
  refresh(sources: Omit<KillSwitchSources, 'stored'> = {}): void {
    this.sources = { ...sources, ...this.storedSources() };
    this.notify();
  }

  subscribe(listener: FeatureFlagListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Flags past their expiry date, for the release checklist. */
  expired(now: Date = new Date()): FeatureFlagDefinition[] {
    return this.killSwitch.expired(now) as FeatureFlagDefinition[];
  }

  private notify(): void {
    const snapshot = this.snapshot();
    for (const listener of [...this.listeners]) {
      try {
        listener(snapshot);
      } catch (caught) { reportCaughtError('studio-feature-flags', caught); /* subscriber errors must not break flag resolution */ }
    }
  }
}

/** Assert a string is a registered flag (use at persistence boundaries). */
export function assertFeatureFlagId(id: string): asserts id is FeatureFlagId {
  if (!isFeatureFlagId(id)) throw new Error(`Unknown feature flag: ${id}`);
}

/** Parse a boolean override from a URL/localStorage string (`0/false/off` are false). */
export function parseFlagOverride(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  if (['1', 'true', 'on', 'yes', 'enable', 'enabled'].includes(text)) return true;
  if (['0', 'false', 'off', 'no', 'disable', 'disabled'].includes(text)) return false;
  return null;
}
