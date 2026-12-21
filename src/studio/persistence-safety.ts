/* Destructive-action safety: 30-day local Trash (0526), idempotent action
 * guards against double-clicks (0534), typed-confirmation factory reset
 * (0535) and read-only released revisions (0543).
 */
import { reportCaughtError } from './error-reporting.ts';
import type { KeyValueStorageLike } from './persistence-settings.ts';
import { SchemarickError } from './errors.ts';

/* ------------------------------------------------------------------------- *
 * 0526 - Trash with 30-day retention + mandatory confirmation               *
 * ------------------------------------------------------------------------- */

export const TRASH_KEY = 'schemarick:trash:v1';
export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const TRASH_MAX_ENTRIES = 100;

export interface TrashEntry {
  trashId: string;
  projectId: string;
  name: string;
  deletedAt: number;
  expiresAt: number;
  project: unknown;
}

export interface TrashOperationResult {
  ok: boolean;
  reason?: 'confirmation-required' | 'storage-failed' | 'not-found' | 'expired';
  entry?: TrashEntry;
}

let trashSeq = 0;

function isTrashEntry(v: unknown): v is TrashEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Partial<TrashEntry>;
  return typeof e.trashId === 'string' && typeof e.projectId === 'string' && typeof e.deletedAt === 'number' && typeof e.expiresAt === 'number';
}

function readTrash(storage: KeyValueStorageLike | null | undefined): TrashEntry[] {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(TRASH_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter(isTrashEntry) : [];
  } catch {
    return [];
  }
}

function writeTrash(storage: KeyValueStorageLike, list: TrashEntry[]): boolean {
  try {
    storage.setItem(TRASH_KEY, JSON.stringify(list.slice(0, TRASH_MAX_ENTRIES)));
    return true;
  } catch {
    return false;
  }
}

/** Un-expired trash entries, newest first. */
export function listTrash(storage: KeyValueStorageLike | null | undefined, now = Date.now()): TrashEntry[] {
  return readTrash(storage)
    .filter((e) => e.expiresAt > now)
    .sort((a, b) => b.deletedAt - a.deletedAt || (a.trashId < b.trashId ? 1 : -1));
}

/**
 * Soft-delete a project into the local Trash. Without explicit confirmation
 * nothing is removed from storage: deleting a user project always requires a
 * confirmation dialog first.
 */
export function moveProjectToTrash(
  storage: KeyValueStorageLike | null | undefined,
  project: { id: string; name: string; data?: unknown },
  opts: { confirmed: boolean; now?: number; retentionMs?: number }
): TrashOperationResult {
  if (!opts.confirmed) return { ok: false, reason: 'confirmation-required' };
  if (!storage) return { ok: false, reason: 'storage-failed' };
  const now = opts.now ?? Date.now();
  const retention = Math.max(0, opts.retentionMs ?? TRASH_RETENTION_MS);
  const entry: TrashEntry = {
    trashId: `t${now.toString(36)}-${(trashSeq++).toString(36).padStart(3, '0')}`,
    projectId: String(project.id || ''),
    name: String(project.name || 'Untitled'),
    deletedAt: now,
    expiresAt: now + retention,
    project: project.data ?? null
  };
  const next = [entry, ...readTrash(storage).filter((e) => e.trashId !== entry.trashId)];
  if (!writeTrash(storage, next)) return { ok: false, reason: 'storage-failed' };
  return { ok: true, entry };
}

export function restoreFromTrash(storage: KeyValueStorageLike | null | undefined, trashId: string, now = Date.now()): TrashOperationResult {
  const list = readTrash(storage);
  const entry = list.find((e) => e.trashId === trashId);
  if (!entry) return { ok: false, reason: 'not-found' };
  if (entry.expiresAt <= now) return { ok: false, reason: 'expired', entry };
  if (storage && !writeTrash(storage, list.filter((e) => e.trashId !== trashId))) return { ok: false, reason: 'storage-failed' };
  return { ok: true, entry };
}

/** Permanently remove entries older than the retention window. Returns removed trash ids. */
export function purgeExpiredTrash(storage: KeyValueStorageLike | null | undefined, now = Date.now()): string[] {
  const list = readTrash(storage);
  const expired = list.filter((e) => e.expiresAt <= now).map((e) => e.trashId);
  if (expired.length && storage) writeTrash(storage, list.filter((e) => e.expiresAt > now));
  return expired;
}

export function emptyTrash(storage: KeyValueStorageLike | null | undefined): number {
  const count = readTrash(storage).length;
  if (storage) {
    try { storage.removeItem(TRASH_KEY); } catch (caught) { reportCaughtError('studio-persistence-safety', caught); /* ignore */ }
  }
  return count;
}

/* ------------------------------------------------------------------------- *
 * 0534 - Idempotent action guards                                           *
 * ------------------------------------------------------------------------- */

export interface GuardedActionResult<T> {
  executed: boolean;
  value?: T;
}

export interface ActionGuard {
  run<T>(key: string, action: () => Promise<T> | T): Promise<GuardedActionResult<T>>;
  runOnce<T>(key: string, action: () => Promise<T> | T): Promise<GuardedActionResult<T>>;
  isRunning(key: string): boolean;
  hasCompleted(key: string): boolean;
  reset(key?: string): void;
}

/** One instance per UI surface: concurrent duplicate clicks share the key and only run once. */
export function createActionGuard(): ActionGuard {
  const inflight = new Set<string>();
  const completed = new Set<string>();
  return {
    async run<T>(key: string, action: () => Promise<T> | T): Promise<GuardedActionResult<T>> {
      if (inflight.has(key)) return { executed: false };
      inflight.add(key);
      try {
        const value = await action();
        return { executed: true, value };
      } finally {
        inflight.delete(key);
      }
    },
    async runOnce<T>(key: string, action: () => Promise<T> | T): Promise<GuardedActionResult<T>> {
      if (completed.has(key) || inflight.has(key)) return { executed: false };
      inflight.add(key);
      try {
        const value = await action();
        completed.add(key);
        return { executed: true, value };
      } finally {
        inflight.delete(key);
      }
    },
    isRunning: (key) => inflight.has(key),
    hasCompleted: (key) => completed.has(key),
    reset(key?: string): void {
      if (key == null) { inflight.clear(); completed.clear(); }
      else { inflight.delete(key); completed.delete(key); }
    }
  };
}

/* ------------------------------------------------------------------------- *
 * 0535 - Typed-confirmation factory reset                                   *
 * ------------------------------------------------------------------------- */

export const FACTORY_RESET_PHRASE = 'RESET ALL DATA';

/** Exact, case-sensitive match after trimming surrounding whitespace. */
export function verifyTypedConfirmation(input: string, expected: string = FACTORY_RESET_PHRASE): boolean {
  return String(input ?? '').trim() === expected;
}

export interface CacheStorageLike {
  keys(): Promise<string[]>;
  delete(name: string): Promise<boolean>;
}

export interface FactoryResetDeps {
  localStorage?: (KeyValueStorageLike & { readonly length?: number; key?(i: number): string | null }) | null;
  indexedDb?: { deleteDatabase(name: string): IDBOpenDBRequest } | null;
  databaseNames?: string[];
  cacheStorage?: CacheStorageLike | null;
  /** Close open DB connections before deleting the database. */
  beforeDelete?: () => void | Promise<void>;
}

export interface FactoryResetResult {
  ok: boolean;
  error?: string;
  deletedDatabases: string[];
  clearedStorageKeys: number;
  deletedCaches: string[];
}

function deleteDatabase(database: { deleteDatabase(name: string): IDBOpenDBRequest }, name: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const req = database.deleteDatabase(name);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Wipe IndexedDB, localStorage and Cache Storage, but only after the user
 * types the exact confirmation phrase. Wrong input changes nothing.
 */
export async function factoryReset(typedConfirmation: string, deps: FactoryResetDeps): Promise<FactoryResetResult> {
  const result: FactoryResetResult = { ok: false, deletedDatabases: [], clearedStorageKeys: 0, deletedCaches: [] };
  if (!verifyTypedConfirmation(typedConfirmation)) {
    result.error = `Type "${FACTORY_RESET_PHRASE}" exactly to confirm.`;
    return result;
  }
  const errors: string[] = [];
  try { await deps.beforeDelete?.(); } catch (caught) { reportCaughtError('studio-persistence-safety', caught); /* close errors are non-fatal */ }
  for (const name of deps.databaseNames ?? ['schemarick-local-db']) {
    if (!deps.indexedDb) break;
    if (await deleteDatabase(deps.indexedDb, name)) result.deletedDatabases.push(name);
    else errors.push(`Could not delete database "${name}".`);
  }
  const storage = deps.localStorage;
  if (storage) {
    try {
      let count = 0;
      if (typeof storage.length === 'number' && typeof storage.key === 'function') {
        const keys: string[] = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key != null) keys.push(key);
        }
        for (const key of keys) { storage.removeItem(key); count++; }
      }
      result.clearedStorageKeys = count;
    } catch {
      errors.push('Could not clear localStorage.');
    }
  }
  const cacheStorage = deps.cacheStorage;
  if (cacheStorage) {
    try {
      for (const name of await cacheStorage.keys()) {
        if (await cacheStorage.delete(name)) result.deletedCaches.push(name);
      }
    } catch {
      errors.push('Could not clear Cache Storage.');
    }
  }
  result.ok = errors.length === 0;
  if (errors.length) result.error = errors.join(' ');
  return result;
}

/* ------------------------------------------------------------------------- *
 * 0543 - Read-only released revisions                                      *
 * ------------------------------------------------------------------------- */

export type RevisionState = 'draft' | 'released' | 'archived';

export interface RevisionInfo {
  revision: string;
  state: RevisionState;
  releasedAt?: number | null;
}

export class RevisionLockedError extends SchemarickError {
  readonly revision: string;
  constructor(rev: RevisionInfo) {
    super('REVISION_LOCKED', `Revision "${rev.revision}" is ${rev.state} and read-only.`, { recoverable: false, context: { revision: rev.revision, state: rev.state } });
    this.name = 'RevisionLockedError';
    this.revision = rev.revision;
  }
}

export function revisionMode(rev: RevisionInfo): 'edit' | 'read-only' {
  return rev.state === 'draft' ? 'edit' : 'read-only';
}

export function isRevisionEditable(rev: RevisionInfo): boolean {
  return revisionMode(rev) === 'edit';
}

export function assertRevisionEditable(rev: RevisionInfo): void {
  if (!isRevisionEditable(rev)) throw new RevisionLockedError(rev);
}

export function releaseRevision(rev: RevisionInfo, now = Date.now()): RevisionInfo {
  if (rev.state === 'released' || rev.state === 'archived') return { ...rev };
  return { ...rev, state: 'released', releasedAt: now };
}

export function archiveRevision(rev: RevisionInfo): RevisionInfo {
  return { ...rev, state: 'archived' };
}
