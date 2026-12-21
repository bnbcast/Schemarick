/* Configurable retention policy model (hardening 0998).
 *
 * One typed policy per data class, with hard safety limits, persistence
 * helpers, an expiry predicate, and a human-readable summary. The diagnostic
 * log ring is wired end-to-end here via setLogRetention(); the autosave,
 * capture, and collaborative-history stores can call resolveRetention() from
 * their own modules without changing this model.
 */
import { getLogRetention, pruneLogs, setLogRetention } from './diagnostics.ts';

export type RetentionDataClass = 'autosave' | 'diagnostic_logs' | 'captures' | 'collab_history';

export const RETENTION_DATA_CLASSES: readonly RetentionDataClass[] = Object.freeze([
  'autosave',
  'diagnostic_logs',
  'captures',
  'collab_history'
]);

export interface RetentionPolicy {
  /** Delete records older than this many days; null keeps them until the user deletes them. */
  maxAgeDays: number | null;
  /** Keep at most this many records; null means no entry cap. */
  maxEntries: number | null;
}

export interface RetentionSettings {
  schemaVersion: number;
  policies: Record<RetentionDataClass, RetentionPolicy>;
}

export interface RetentionLimits {
  minAgeDays: number;
  maxAgeDays: number;
  /** Whether maxAgeDays may be null (keep until deleted). */
  allowUnlimitedAge: boolean;
  minEntries: number;
  maxEntries: number;
  /** Whether maxEntries may be null (no entry cap). */
  allowUnlimitedEntries: boolean;
}

export interface RetentionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const RETENTION_SETTINGS_KEY = 'schemarick:retention-settings:v1';
export const RETENTION_SETTINGS_SCHEMA = 'schemarick-retention-settings';
export const RETENTION_SETTINGS_SCHEMA_VERSION = 1;

export const RETENTION_LIMITS: Readonly<Record<RetentionDataClass, RetentionLimits>> = Object.freeze({
  autosave: { minAgeDays: 1, maxAgeDays: 3650, allowUnlimitedAge: true, minEntries: 1, maxEntries: 10000, allowUnlimitedEntries: true },
  diagnostic_logs: { minAgeDays: 1, maxAgeDays: 365, allowUnlimitedAge: true, minEntries: 10, maxEntries: 1000, allowUnlimitedEntries: false },
  captures: { minAgeDays: 1, maxAgeDays: 3650, allowUnlimitedAge: true, minEntries: 1, maxEntries: 10000, allowUnlimitedEntries: true },
  collab_history: { minAgeDays: 1, maxAgeDays: 3650, allowUnlimitedAge: true, minEntries: 1, maxEntries: 100000, allowUnlimitedEntries: true }
});

export const DEFAULT_RETENTION_SETTINGS: Readonly<RetentionSettings> = Object.freeze({
  schemaVersion: RETENTION_SETTINGS_SCHEMA_VERSION,
  policies: Object.freeze({
    autosave: Object.freeze({ maxAgeDays: null, maxEntries: 50 }),
    diagnostic_logs: Object.freeze({ maxAgeDays: null, maxEntries: 200 }),
    captures: Object.freeze({ maxAgeDays: null, maxEntries: null }),
    collab_history: Object.freeze({ maxAgeDays: 90, maxEntries: null })
  }) as Record<RetentionDataClass, RetentionPolicy>
});

function isDataClass(value: string): value is RetentionDataClass {
  return (RETENTION_DATA_CLASSES as readonly string[]).includes(value);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function sanitizePolicy(dataClass: RetentionDataClass, raw: unknown): RetentionPolicy {
  const limits = RETENTION_LIMITS[dataClass];
  const fallback = DEFAULT_RETENTION_SETTINGS.policies[dataClass];
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const ageRaw = src.maxAgeDays;
  const entriesRaw = src.maxEntries;
  let maxAgeDays: number | null;
  if (ageRaw === null) {
    maxAgeDays = limits.allowUnlimitedAge ? null : fallback.maxAgeDays ?? limits.maxAgeDays;
  } else if (ageRaw === undefined) {
    maxAgeDays = fallback.maxAgeDays;
  } else {
    maxAgeDays = clampInt(ageRaw, limits.minAgeDays, limits.maxAgeDays, fallback.maxAgeDays ?? limits.maxAgeDays);
  }
  let maxEntries: number | null;
  if (entriesRaw === null) {
    maxEntries = limits.allowUnlimitedEntries ? null : fallback.maxEntries ?? limits.maxEntries;
  } else if (entriesRaw === undefined) {
    maxEntries = fallback.maxEntries;
  } else {
    maxEntries = clampInt(entriesRaw, limits.minEntries, limits.maxEntries, fallback.maxEntries ?? limits.maxEntries);
  }
  return { maxAgeDays, maxEntries };
}

/** Coerce persisted settings to the typed shape, clamping every value to its limits. */
export function sanitizeRetentionSettings(raw: unknown): RetentionSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const policiesRaw = src.policies && typeof src.policies === 'object' ? (src.policies as Record<string, unknown>) : src;
  const policies = {} as Record<RetentionDataClass, RetentionPolicy>;
  for (const dataClass of RETENTION_DATA_CLASSES) {
    if (!isDataClass(dataClass)) continue;
    policies[dataClass] = sanitizePolicy(dataClass, policiesRaw[dataClass]);
  }
  return { schemaVersion: RETENTION_SETTINGS_SCHEMA_VERSION, policies };
}

export function loadRetentionSettings(storage: RetentionStorage | null | undefined): RetentionSettings {
  if (!storage) return sanitizeRetentionSettings(DEFAULT_RETENTION_SETTINGS);
  try {
    const raw = storage.getItem(RETENTION_SETTINGS_KEY);
    return raw ? sanitizeRetentionSettings(JSON.parse(raw)) : sanitizeRetentionSettings(DEFAULT_RETENTION_SETTINGS);
  } catch {
    return sanitizeRetentionSettings(DEFAULT_RETENTION_SETTINGS);
  }
}

export function saveRetentionSettings(storage: RetentionStorage | null | undefined, settings: RetentionSettings): boolean {
  if (!storage) return false;
  try {
    storage.setItem(RETENTION_SETTINGS_KEY, JSON.stringify({ schema: RETENTION_SETTINGS_SCHEMA, ...sanitizeRetentionSettings(settings) }));
    return true;
  } catch {
    return false;
  }
}

export interface ResolvedRetention extends RetentionPolicy {
  dataClass: RetentionDataClass;
  source: 'default' | 'configured';
}

/** Effective policy for a data class, with the default fallback made explicit. */
export function resolveRetention(dataClass: RetentionDataClass, settings: RetentionSettings = DEFAULT_RETENTION_SETTINGS): ResolvedRetention {
  const clean = sanitizeRetentionSettings(settings);
  const policy = clean.policies[dataClass];
  const fallback = DEFAULT_RETENTION_SETTINGS.policies[dataClass];
  const configured = policy.maxAgeDays !== fallback.maxAgeDays || policy.maxEntries !== fallback.maxEntries;
  return { dataClass, ...policy, source: configured ? 'configured' : 'default' };
}

/** True when a record created at createdAtMs is older than the policy's age limit. */
export function isRetentionExpired(createdAtMs: number, maxAgeDays: number | null, nowMs: number = Date.now()): boolean {
  if (maxAgeDays === null) return false;
  if (!Number.isFinite(createdAtMs) || !Number.isFinite(nowMs)) return false;
  return nowMs - createdAtMs > maxAgeDays * 24 * 60 * 60 * 1000;
}

/** Trim a list to the policy's entry cap (oldest first) and age limit. */
export function applyRetentionToEntries<T>(
  entries: readonly T[],
  policy: RetentionPolicy,
  timestampOf: (entry: T) => number,
  nowMs: number = Date.now()
): T[] {
  return splitRetention(entries, policy, timestampOf, nowMs).keep;
}

export interface RetentionSplit<T> {
  keep: T[];
  remove: T[];
}

/**
 * Split entries into kept and removed according to the policy. Entries are
 * assumed oldest-first; the newest N survive the entry cap.
 */
export function splitRetention<T>(
  entries: readonly T[],
  policy: RetentionPolicy,
  timestampOf: (entry: T) => number,
  nowMs: number = Date.now()
): RetentionSplit<T> {
  const freshIndices: number[] = [];
  entries.forEach((entry, index) => {
    if (!isRetentionExpired(timestampOf(entry), policy.maxAgeDays, nowMs)) freshIndices.push(index);
  });
  const keepIndices = policy.maxEntries === null
    ? freshIndices
    : freshIndices.slice(Math.max(0, freshIndices.length - policy.maxEntries));
  const keepSet = new Set(keepIndices);
  const keep: T[] = [];
  for (const index of keepIndices) {
    const entry = entries[index];
    if (entry !== undefined) keep.push(entry);
  }
  const remove = entries.filter((_entry, index) => !keepSet.has(index));
  return { keep, remove };
}

/** Wire the diagnostic log ring (the one in-scope store) to the policy. */
export function applyRetentionSettings(settings: RetentionSettings): { logEntries: number; prunedLogs: number } {
  const resolved = resolveRetention('diagnostic_logs', settings);
  setLogRetention(resolved.maxEntries ?? getLogRetention());
  return { logEntries: getLogRetention(), prunedLogs: pruneLogs(resolved.maxAgeDays) };
}

/* ------------------------------------------------------------------ *
 * Store-agnostic controller: register one adapter per data class and
 * run the configured policy against all of them.
 * ------------------------------------------------------------------ */

export interface RetentionStoreAdapter<T = unknown> {
  dataClass: RetentionDataClass;
  /** Entries oldest-first. */
  list(): readonly T[];
  timestampOf(entry: T): number;
  remove(entries: readonly T[]): void;
}

export interface RetentionRunResult {
  dataClass: RetentionDataClass;
  policy: ResolvedRetention;
  inspected: number;
  kept: number;
  removed: number;
  skipped: boolean;
  error?: string;
}

export class RetentionController {
  private settings: RetentionSettings;
  private adapters = new Map<RetentionDataClass, RetentionStoreAdapter>();

  constructor(settings: RetentionSettings = DEFAULT_RETENTION_SETTINGS) {
    this.settings = sanitizeRetentionSettings(settings);
  }

  setSettings(settings: RetentionSettings): void {
    this.settings = sanitizeRetentionSettings(settings);
  }

  getSettings(): RetentionSettings {
    return sanitizeRetentionSettings(this.settings);
  }

  /** Register (or replace) the adapter for its data class; returns an unregister function. */
  register<T>(adapter: RetentionStoreAdapter<T>): () => void {
    const stored = adapter as RetentionStoreAdapter;
    this.adapters.set(adapter.dataClass, stored);
    return () => {
      if (this.adapters.get(adapter.dataClass) === stored) this.adapters.delete(adapter.dataClass);
    };
  }

  /** Apply every policy. Unregistered stores are reported as skipped, never silently ignored. */
  run(nowMs: number = Date.now()): RetentionRunResult[] {
    return RETENTION_DATA_CLASSES.map((dataClass) => {
      const policy = resolveRetention(dataClass, this.settings);
      const adapter = this.adapters.get(dataClass);
      if (!adapter) {
        return { dataClass, policy, inspected: 0, kept: 0, removed: 0, skipped: true };
      }
      try {
        const entries = adapter.list();
        const split = splitRetention(entries, policy, (entry) => adapter.timestampOf(entry), nowMs);
        if (split.remove.length) adapter.remove(split.remove);
        return { dataClass, policy, inspected: entries.length, kept: split.keep.length, removed: split.remove.length, skipped: false };
      } catch (error) {
        return {
          dataClass,
          policy,
          inspected: 0,
          kept: 0,
          removed: 0,
          skipped: false,
          error: error instanceof Error ? error.message : String(error)
        };
      }
    });
  }
}

/** Short human-readable summary used by the Settings UI. */
export function describeRetentionSettings(settings: RetentionSettings): string {
  const clean = sanitizeRetentionSettings(settings);
  return RETENTION_DATA_CLASSES.map((dataClass) => {
    const policy = clean.policies[dataClass];
    const age = policy.maxAgeDays === null ? 'until deleted' : `${policy.maxAgeDays} days`;
    const entries = policy.maxEntries === null ? 'no entry cap' : `max ${policy.maxEntries} entries`;
    return `${dataClass}: ${age}, ${entries}`;
  }).join('\n');
}
