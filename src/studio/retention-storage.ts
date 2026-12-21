/* Web-storage wiring for the retention policy model (hardening 0998).
 *
 * The model in observability-retention.ts is store-agnostic. This module adds
 * the concrete adapters used by the app's local stores:
 *   - autosave: the single crash-safe snapshot plus its write timestamp;
 *   - captures: the JSON array of oscilloscope captures (via profile-store);
 *   - collaborative history: JSON arrays carrying an HLC/timestamp field.
 *
 * Everything is storage-injectable so Node tests can run it without a browser.
 */
import { reportCaughtError } from './error-reporting.ts';
import {
  DEFAULT_RETENTION_SETTINGS,
  applyRetentionSettings,
  loadRetentionSettings,
  resolveRetention,
  sanitizeRetentionSettings,
  splitRetention,
  type ResolvedRetention,
  type RetentionDataClass,
  type RetentionSettings,
  type RetentionStorage
} from './observability-retention.ts';

export const AUTOSAVE_KEY = 'schemarick:autosave';
export const AUTOSAVE_TIMESTAMP_KEY = 'schemarick:autosave:timestamp';

/** Minimal Web Storage surface (localStorage, or an in-memory test double). */
export interface WebStorageLike extends RetentionStorage {
  key?(index: number): string | null;
  length?: number;
}

export interface JsonArrayStorageAdapterOptions<T> {
  dataClass: RetentionDataClass;
  storage: WebStorageLike;
  key: string;
  timestampOf(entry: T): number;
  /** Stable identity for matching entries across re-reads; defaults to JSON. */
  identityOf?(entry: T): string;
}

export interface JsonArrayStorageAdapter<T> {
  dataClass: RetentionDataClass;
  key: string;
  list(): T[];
  timestampOf(entry: T): number;
  remove(entries: readonly T[]): number;
}

function readJsonArray<T>(storage: WebStorageLike, key: string): T[] {
  try {
    const raw = JSON.parse(storage.getItem(key) || '[]');
    return Array.isArray(raw) ? (raw as T[]) : [];
  } catch (caught) {
    reportCaughtError('retention-storage', caught);
    return [];
  }
}

/**
 * Adapter over a JSON array in Web Storage. Entries are removed by identity from
 * the current list, and the pruned array is written back in one setItem.
 */
export function createJsonArrayStorageAdapter<T>(options: JsonArrayStorageAdapterOptions<T>): JsonArrayStorageAdapter<T> {
  const { storage, key, dataClass, timestampOf } = options;
  const identityOf = options.identityOf ?? ((entry: T) => JSON.stringify(entry) ?? String(entry));
  return {
    dataClass,
    key,
    list: () => readJsonArray<T>(storage, key),
    timestampOf,
    remove: (entries: readonly T[]) => {
      if (!entries.length) return 0;
      // list() re-parses, so match by stable identity (with multiplicity) rather than reference.
      const drop = new Map<string, number>();
      for (const entry of entries) {
        const id = identityOf(entry);
        drop.set(id, (drop.get(id) ?? 0) + 1);
      }
      const keep: T[] = [];
      let removed = 0;
      for (const entry of readJsonArray<T>(storage, key)) {
        const id = identityOf(entry);
        const pending = drop.get(id) ?? 0;
        if (pending > 0) {
          drop.set(id, pending - 1);
          removed++;
          continue;
        }
        keep.push(entry);
      }
      if (!removed) return 0;
      try {
        storage.setItem(key, JSON.stringify(keep));
      } catch (caught) {
        reportCaughtError('retention-storage', caught);
        return 0;
      }
      return removed;
    }
  };
}

/** Record that the autosave snapshot was just written (called by the autosave path). */
export function noteAutosaveTimestamp(storage: WebStorageLike | null | undefined, nowMs: number = Date.now()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(AUTOSAVE_TIMESTAMP_KEY, String(nowMs));
    return true;
  } catch (caught) {
    reportCaughtError('retention-storage', caught);
    return false;
  }
}

export interface AutosavePruneResult {
  pruned: boolean;
  ageDays: number | null;
  policy: ResolvedRetention;
}

/**
 * Drop the autosave snapshot when it is older than the configured autosave age
 * policy. With no timestamp (older builds) or an unlimited policy nothing is
 * removed - the snapshot is the user's crash recovery, so it is never guessed at.
 */
export function pruneAutosave(
  storage: WebStorageLike | null | undefined,
  settings: RetentionSettings = DEFAULT_RETENTION_SETTINGS,
  nowMs: number = Date.now()
): AutosavePruneResult {
  const policy = resolveRetention('autosave', sanitizeRetentionSettings(settings));
  if (!storage) return { pruned: false, ageDays: null, policy };
  let rawTs: string | null = null;
  try {
    rawTs = storage.getItem(AUTOSAVE_TIMESTAMP_KEY);
  } catch (caught) {
    reportCaughtError('retention-storage', caught);
    return { pruned: false, ageDays: null, policy };
  }
  const savedAt = rawTs === null ? Number.NaN : Number(rawTs);
  if (!Number.isFinite(savedAt) || savedAt <= 0) return { pruned: false, ageDays: null, policy };
  const ageDays = Math.round(((nowMs - savedAt) / (24 * 60 * 60 * 1000)) * 100) / 100;
  if (policy.maxAgeDays === null || !(nowMs - savedAt > policy.maxAgeDays * 24 * 60 * 60 * 1000)) {
    return { pruned: false, ageDays, policy };
  }
  try {
    storage.removeItem(AUTOSAVE_KEY);
    storage.removeItem(AUTOSAVE_TIMESTAMP_KEY);
  } catch (caught) {
    reportCaughtError('retention-storage', caught);
    return { pruned: false, ageDays, policy };
  }
  return { pruned: true, ageDays, policy };
}

export interface StartupRetentionResult {
  settings: RetentionSettings;
  logs: { logEntries: number; prunedLogs: number };
  autosave: AutosavePruneResult;
}

/**
 * Apply the persisted retention settings at startup: configure the diagnostic
 * log ring (entries + age) and prune a stale autosave snapshot. Store adapters
 * that need live objects (captures, collaborative history) resolve their policy
 * at write time through resolveRetention().
 */
export function applyStartupRetention(
  storage: WebStorageLike | null | undefined,
  nowMs: number = Date.now()
): StartupRetentionResult {
  const settings = loadRetentionSettings(storage ?? null);
  const logs = applyRetentionSettings(settings);
  return { settings, logs, autosave: pruneAutosave(storage, settings, nowMs) };
}

/** Convenience for stores that only have the raw localStorage reference. */
export function retentionPolicyFor(dataClass: RetentionDataClass, storage: WebStorageLike | null | undefined): ResolvedRetention {
  return resolveRetention(dataClass, loadRetentionSettings(storage ?? null));
}

/** Re-export so callers wire stores without importing two modules. */
export { splitRetention };
