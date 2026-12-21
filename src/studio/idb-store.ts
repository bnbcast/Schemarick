/* Offline-first IndexedDB persistence helper for large Studio projects, photos, and CSV captures.
 * Hardened with singleton connection reuse, onversionchange/onblocked handling, transaction timeout
 * guards, quota monitoring, persistent storage request, and structured error reporting.
 */
import { reportCaughtError } from './error-reporting.ts';
import { crc32 } from './zip.ts';
import {
  APP_MIGRATIONS,
  LATEST_SCHEMA_VERSION,
  META_STORE_NAME,
  SCHEMA_VERSION_KEY,
  applyMigrations,
  backupStoreBeforeMigration
} from './persistence-migrations.ts';

export const IDB_DB_NAME = 'schemarick-local-db';
export const IDB_STORE_NAME = 'kv';
const DB_NAME = IDB_DB_NAME;
const DB_VERSION = LATEST_SCHEMA_VERSION;
const STORE_NAME = IDB_STORE_NAME;
const DEFAULT_OP_TIMEOUT_MS = 5000;

export interface StorageQuotaInfo {
  usageBytes: number;
  quotaBytes: number;
  utilizationPct: number;
  pressure: 'OK' | 'WARN' | 'CRITICAL' | 'UNKNOWN';
}

export interface IdbWriteResult {
  ok: boolean;
  quotaExceeded?: boolean;
  error?: string;
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function resetCachedDb(): void {
  cachedDbPromise = null;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      if (!db) resetCachedDb();
      resolve(db);
    };

    const timer = setTimeout(() => finish(null), DEFAULT_OP_TIMEOUT_MS);

    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = req.result;
        const tx = req.transaction;
        const oldVersion = (event as IDBVersionChangeEvent).oldVersion ?? 0;
        try {
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
          // The meta store must exist before the pre-migration backup can be written into it.
          if (!db.objectStoreNames.contains(META_STORE_NAME)) db.createObjectStore(META_STORE_NAME);
        } catch (caught) { reportCaughtError('studio-idb-store', caught); /* store creation is retried by the migration below */ }
        const runMigrations = () => {
          if (!tx) return;
          try {
            const notes = applyMigrations({ db, tx, fromVersion: oldVersion, toVersion: DB_VERSION }, APP_MIGRATIONS);
            tx.objectStore(META_STORE_NAME).put(
              { schemaVersion: DB_VERSION, fromVersion: oldVersion, migratedAt: Date.now(), notes },
              SCHEMA_VERSION_KEY
            );
          } catch {
            try { tx.abort(); } catch (caught) { reportCaughtError('studio-idb-store', caught); /* already aborted */ }
          }
        };
        if (oldVersion >= 1 && tx && db.objectStoreNames.contains(STORE_NAME)) {
          // 0519: raw pre-migration backup commits in the same upgrade transaction.
          void backupStoreBeforeMigration(tx, STORE_NAME, META_STORE_NAME, oldVersion, DB_VERSION).then((res) => {
            if (res.entries < 0) {
              try { tx.abort(); } catch (caught) { reportCaughtError('studio-idb-store', caught); /* already aborted */ }
              return;
            }
            runMigrations();
          });
        } else {
          runMigrations();
        }
      };
      req.onblocked = () => {
        clearTimeout(timer);
        finish(null);
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        const db = req.result;
        if (settled) {
          // A blocked/timed-out open may still complete later: never leak that connection.
          try { db.close(); } catch (caught) { reportCaughtError('studio-idb-store', caught); /* ignore */ }
          return;
        }
        db.onversionchange = () => {
          db.close();
          resetCachedDb();
        };
        db.onclose = () => {
          resetCachedDb();
        };
        finish(db);
      };
      req.onerror = () => {
        clearTimeout(timer);
        finish(null);
      };
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });

  return cachedDbPromise;
}

export function closeIdbConnection(): void {
  if (!cachedDbPromise) return;
  const p = cachedDbPromise;
  resetCachedDb();
  void p.then((db) => {
    try { db?.close(); } catch (caught) { reportCaughtError('studio-idb-store', caught); /* ignore */ }
  });
}

export async function idbSetDetailed<T>(key: string, value: T, timeoutMs = DEFAULT_OP_TIMEOUT_MS): Promise<IdbWriteResult> {
  const db = await openDb();
  if (!db) return { ok: false, error: 'IndexedDB unavailable or blocked.' };

  return new Promise<IdbWriteResult>((resolve) => {
    let settled = false;
    const finish = (res: IdbWriteResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };
    const timer = setTimeout(() => finish({ ok: false, error: 'IndexedDB write timed out.' }), timeoutMs);

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => finish({ ok: true });
      tx.onabort = () => {
        const err = tx.error;
        const quotaExceeded = err?.name === 'QuotaExceededError';
        finish({ ok: false, quotaExceeded, error: err?.message || 'IndexedDB transaction aborted.' });
      };
      tx.onerror = () => {
        const err = tx.error;
        const quotaExceeded = err?.name === 'QuotaExceededError';
        finish({ ok: false, quotaExceeded, error: err?.message || 'IndexedDB write failed.' });
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const quotaExceeded = err instanceof Error && err.name === 'QuotaExceededError';
      finish({ ok: false, quotaExceeded, error: message });
    }
  });
}

export async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const res = await idbSetDetailed(key, value);
  return res.ok;
}

export async function idbGet<T>(key: string, timeoutMs = DEFAULT_OP_TIMEOUT_MS): Promise<T | null> {
  const raw = await idbGetRaw(key, timeoutMs);
  const value = await unwrapEnvelope(raw);
  return (value as T) ?? null;
}

async function idbGetRaw(key: string, timeoutMs = DEFAULT_OP_TIMEOUT_MS): Promise<unknown> {
  const db = await openDb();
  if (!db) return null;
  return new Promise<unknown>((resolve) => {
    let settled = false;
    const finish = (val: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => finish(req.result ?? null);
      req.onerror = () => finish(null);
      tx.onabort = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

export async function idbDelete(key: string, timeoutMs = DEFAULT_OP_TIMEOUT_MS): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => finish(true);
      tx.onerror = () => finish(false);
      tx.onabort = () => finish(false);
    } catch {
      finish(false);
    }
  });
}

export async function idbListKeys(prefix = ''): Promise<string[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise<string[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => {
        const keys = (req.result || []).map(String);
        resolve(prefix ? keys.filter((k) => k.startsWith(prefix)) : keys);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbEstimateBytes(): Promise<number> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return Math.round(est.usage || 0);
    }
  } catch (caught) { reportCaughtError('studio-idb-store', caught); /* ignore */ }
  return 0;
}

export async function idbGetStorageQuota(): Promise<StorageQuotaInfo> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      const usageBytes = Math.round(est.usage || 0);
      const quotaBytes = Math.round(est.quota || 0);
      const utilizationPct = quotaBytes > 0 ? Math.min(100, (usageBytes / quotaBytes) * 100) : 0;
      const pressure: StorageQuotaInfo['pressure'] = quotaBytes <= 0
        ? 'UNKNOWN'
        : utilizationPct >= 95
          ? 'CRITICAL'
          : utilizationPct >= 80
            ? 'WARN'
            : 'OK';
      return { usageBytes, quotaBytes, utilizationPct, pressure };
    }
  } catch (caught) { reportCaughtError('studio-idb-store', caught); /* ignore */ }
  return { usageBytes: 0, quotaBytes: 0, utilizationPct: 0, pressure: 'UNKNOWN' };
}

export async function idbRequestPersistence(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch (caught) { reportCaughtError('studio-idb-store', caught); /* ignore */ }
  return false;
}

/* -------------------------------------------------------------------------
 * Integrity envelopes, atomic writes, recovery snapshots, crash sentinel,
 * multi-tab locks, asset GC, compression and quarantine.
 * ----------------------------------------------------------------------- */
const ENVELOPE_TAG = 'schemarick-idb-envelope-v1';
const RECOVERY_PREFIX = 'recovery:';
const ASSET_PREFIX = 'asset:';
const QUARANTINE_PREFIX = 'quarantine:';
const SENTINEL_KEY = 'session:sentinel';

interface IdbEnvelope {
  __schemarick: typeof ENVELOPE_TAG;
  checksum: number;
  compression: 'none' | 'gzip';
  payload: string | Uint8Array;
}

function isEnvelope(v: unknown): v is IdbEnvelope {
  return !!v && typeof v === 'object' && (v as IdbEnvelope).__schemarick === ENVELOPE_TAG;
}

function textChecksum(text: string): number {
  return crc32(new TextEncoder().encode(text));
}

async function gzipText(text: string): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function gunzipText(bytes: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  } catch {
    return null;
  }
}

async function unwrapEnvelope(raw: unknown): Promise<unknown> {
  if (!isEnvelope(raw)) return raw;
  let text: string | null;
  if (raw.compression === 'gzip') {
    text = raw.payload instanceof Uint8Array ? await gunzipText(raw.payload) : null;
  } else {
    text = typeof raw.payload === 'string' ? raw.payload : null;
  }
  if (text == null || textChecksum(text) !== raw.checksum) return null; // corrupt record never reaches callers
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Verify a stored record's integrity: missing key, valid envelope, plain legacy value, or corruption. */
export async function idbVerifyKey(key: string): Promise<'missing' | 'ok' | 'plain' | 'corrupt'> {
  const raw = await idbGetRaw(key);
  if (raw == null) return 'missing';
  if (!isEnvelope(raw)) return 'plain';
  return (await unwrapEnvelope(raw)) == null ? 'corrupt' : 'ok';
}

/** Write a checksummed record and read it back to prove the persisted bytes are intact (0507). */
export async function idbSetVerified<T>(key: string, value: T): Promise<IdbWriteResult> {
  const text = JSON.stringify(value);
  if (text === undefined) return { ok: false, error: 'Value is not JSON-serializable.' };
  const envelope: IdbEnvelope = { __schemarick: ENVELOPE_TAG, checksum: textChecksum(text), compression: 'none', payload: text };
  const wrote = await idbSetDetailed(key, envelope);
  if (!wrote.ok) return wrote;
  const status = await idbVerifyKey(key);
  return status === 'ok' ? { ok: true } : { ok: false, error: `Checksum verification failed (${status}).` };
}

/** Write a gzip-compressed, checksummed record when CompressionStream exists (0516). */
export async function idbSetCompressed<T>(key: string, value: T): Promise<IdbWriteResult> {
  const text = JSON.stringify(value);
  if (text === undefined) return { ok: false, error: 'Value is not JSON-serializable.' };
  const gz = await gzipText(text);
  if (!gz) return idbSetVerified(key, value); // platform without CompressionStream: store plain
  const envelope: IdbEnvelope = { __schemarick: ENVELOPE_TAG, checksum: textChecksum(text), compression: 'gzip', payload: gz };
  const wrote = await idbSetDetailed(key, envelope);
  if (!wrote.ok) return wrote;
  const status = await idbVerifyKey(key);
  return status === 'ok' ? { ok: true } : { ok: false, error: `Compressed record verification failed (${status}).` };
}

/** Atomic write-ahead save: stage to `<key>:tmp`, verify, swap, verify again, delete temp.
 *  A failed swap restores the previous value so readers never observe a torn record (0506). */
export async function idbSetAtomic<T>(key: string, value: T): Promise<IdbWriteResult> {
  const tmpKey = key + ':tmp';
  const previous = await idbGetRaw(key);
  const staged = await idbSetVerified(tmpKey, value);
  if (!staged.ok) {
    await idbDelete(tmpKey);
    return staged;
  }
  const stagedRaw = await idbGetRaw(tmpKey);
  const wrote = await idbSetDetailed(key, stagedRaw);
  if (!wrote.ok) {
    await idbDelete(tmpKey);
    return wrote;
  }
  const status = await idbVerifyKey(key);
  await idbDelete(tmpKey);
  if (status !== 'ok') {
    if (previous != null) await idbSetDetailed(key, previous); // roll back to last good value
    else await idbDelete(key);
    return { ok: false, error: `Atomic swap verification failed (${status}).` };
  }
  return { ok: true };
}

/** Push a recovery snapshot and keep only the newest `maxEntries` for a project (0508). */
let recoverySeq = 0;
export async function idbPushRecoverySnapshot(projectId: string, data: unknown, maxEntries = 10): Promise<string | null> {
  const safeId = String(projectId || 'default').replace(/[^\w.-]/g, '_').slice(0, 64) || 'default';
  const seq = Date.now().toString(36).padStart(9, '0') + '-' + (recoverySeq++).toString(36).padStart(4, '0');
  const key = `${RECOVERY_PREFIX}${safeId}:${seq}`;
  const res = await idbSetVerified(key, data);
  if (!res.ok) return null;
  const keys = (await idbListKeys(`${RECOVERY_PREFIX}${safeId}:`)).sort();
  const keep = Math.max(1, Math.floor(maxEntries));
  for (const stale of keys.slice(0, Math.max(0, keys.length - keep))) await idbDelete(stale);
  return key;
}

export async function idbListRecoverySnapshots(projectId: string): Promise<string[]> {
  const safeId = String(projectId || 'default').replace(/[^\w.-]/g, '_').slice(0, 64) || 'default';
  return (await idbListKeys(`${RECOVERY_PREFIX}${safeId}:`)).sort();
}

/** Return the newest recovery snapshot for a project, or null when none exists. */
export async function idbRestoreLatestRecovery<T = unknown>(projectId: string): Promise<T | null> {
  const keys = await idbListRecoverySnapshots(projectId);
  const latest = keys[keys.length - 1];
  return latest !== undefined ? idbGet<T>(latest) : null;
}

export interface CrashRecoveryInfo {
  unclean: boolean;
  previousSessionId: string | null;
  previousStartedAt: number | null;
}

/** Mark a session as running (crash sentinel) and report whether the previous one ended uncleanly (0509). */
export async function idbBeginSession(sessionId: string): Promise<CrashRecoveryInfo> {
  const prev = await idbGet<{ sessionId?: string; clean?: boolean; startedAt?: number }>(SENTINEL_KEY);
  const info: CrashRecoveryInfo = {
    unclean: !!(prev && prev.clean === false),
    previousSessionId: prev?.sessionId ?? null,
    previousStartedAt: prev?.startedAt ?? null
  };
  await idbSet(SENTINEL_KEY, { sessionId: String(sessionId || ''), clean: false, startedAt: Date.now() });
  return info;
}

/** Mark the current session as cleanly finished so the next launch does not warn about a crash. */
export async function idbEndSession(): Promise<void> {
  const prev = await idbGet<{ sessionId?: string; clean?: boolean; startedAt?: number }>(SENTINEL_KEY);
  if (prev) await idbSet(SENTINEL_KEY, { ...prev, clean: true });
}

export interface ProjectLockResult<T> {
  ok: boolean;
  value?: T;
  reason?: string;
}

const localProjectLocks = new Map<string, Promise<unknown>>();

/** Acquire a cross-tab project lock (Web Locks when available, in-process fallback otherwise).
 *  Returns ok:false instead of queuing when another tab already holds it (0510/0511). */
export async function withProjectLock<T>(
  projectId: string,
  fn: () => Promise<T>,
  opts: { onBlocked?: () => void } = {}
): Promise<ProjectLockResult<T>> {
  const name = 'schemarick:project:' + String(projectId || 'default');
  const locks = typeof navigator !== 'undefined' ? (navigator as unknown as { locks?: { request(name: string, options: { ifAvailable: boolean }, cb: (lock: unknown) => Promise<ProjectLockResult<T>>): Promise<ProjectLockResult<T>> } }).locks : undefined;
  if (locks && typeof locks.request === 'function') {
    try {
      return await locks.request(name, { ifAvailable: true }, async (lock) => {
        if (!lock) {
          opts.onBlocked?.();
          return { ok: false, reason: 'Another tab holds this project lock.' };
        }
        return { ok: true, value: await fn() };
      });
    } catch (err) {
      return { ok: false, reason: err instanceof Error ? err.message : String(err) };
    }
  }
  if (localProjectLocks.has(name)) {
    opts.onBlocked?.();
    return { ok: false, reason: 'Another operation holds this project lock.' };
  }
  const running = fn().then(
    (value) => ({ ok: true, value }) as ProjectLockResult<T>,
    (err) => ({ ok: false, reason: err instanceof Error ? err.message : String(err) }) as ProjectLockResult<T>
  );
  localProjectLocks.set(name, running);
  try {
    return await running;
  } finally {
    localProjectLocks.delete(name);
  }
}

/** Store a binary/large asset separately from project metadata (0514). */
export async function idbSetAsset(name: string, data: unknown): Promise<boolean> {
  const safe = String(name || '').replace(/[^\w.-]/g, '_').slice(0, 128);
  return safe ? idbSet(ASSET_PREFIX + safe, data) : false;
}

export async function idbListAssets(): Promise<string[]> {
  return (await idbListKeys(ASSET_PREFIX)).map((k) => k.slice(ASSET_PREFIX.length));
}

/** Delete asset blobs no longer referenced by any project (0515). Returns removed asset names. */
export async function idbGcOrphanedAssets(referencedNames: string[]): Promise<string[]> {
  const referenced = new Set((referencedNames || []).map((n) => String(n).replace(/[^\w.-]/g, '_')));
  const removed: string[] = [];
  for (const name of await idbListAssets()) {
    if (!referenced.has(name) && (await idbDelete(ASSET_PREFIX + name))) removed.push(name);
  }
  return removed;
}

/** Delete every key with a prefix (project data cleanup: snapshots, thumbnails, captures) (0548). */
export async function idbDeleteByPrefix(prefix: string): Promise<string[]> {
  const deleted: string[] = [];
  for (const key of await idbListKeys(prefix)) {
    if (await idbDelete(key)) deleted.push(key);
  }
  return deleted;
}

let quarantineSeq = 0;

/** Move a bad record out of the live namespace so a corrupt value can never block startup (0521). */
export async function idbQuarantine(key: string, reason = 'invalid'): Promise<string | null> {
  const raw = await idbGetRaw(key);
  if (raw == null) return null;
  const qKey = `${QUARANTINE_PREFIX}${key}:${Date.now().toString(36)}-${(quarantineSeq++).toString(36)}`;
  const stored = await idbSetDetailed(qKey, { key, reason, at: Date.now(), value: raw });
  if (!stored.ok) return null;
  await idbDelete(key);
  return qKey;
}

/** Read a record and validate it with a runtime schema guard before hydrating React state (0520).
 *  Invalid records are quarantined and null is returned. */
export async function idbGetValidated<T>(key: string, guard: (value: unknown) => value is T): Promise<T | null> {
  const value = await idbGet<unknown>(key);
  if (value == null) return null;
  if (guard(value)) return value;
  await idbQuarantine(key, 'schema-validation-failed');
  return null;
}

/** Move every checksum-corrupt record into quarantine so startup never chokes on it (0521). */
export async function idbQuarantineCorruptRecords(): Promise<string[]> {
  const report = await idbStorageHealthReport();
  const moved: string[] = [];
  for (const key of report.corruptKeys) {
    if (await idbQuarantine(key, 'checksum-mismatch')) moved.push(key);
  }
  return moved;
}

/** Read every raw record (used for storage-usage breakdowns). */
export async function idbRawEntries(): Promise<Array<{ key: string; value: unknown }>> {
  const db = await openDb();
  if (!db) return [];
  return new Promise<Array<{ key: string; value: unknown }>>((resolve) => {
    const out: Array<{ key: string; value: unknown }> = [];
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          out.push({ key: String(cursor.key), value: cursor.value });
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => resolve(out);
      tx.onabort = () => resolve(out);
    } catch {
      resolve(out);
    }
  });
}

export interface IdbHealthReport {
  available: boolean;
  dbVersion: number;
  quota: StorageQuotaInfo;
  keyCount: number;
  prefixes: Record<string, number>;
  corruptKeys: string[];
  quarantinedCount: number;
}

/** Diagnostic storage-health report: DB availability, quota pressure, key breakdown and corrupt records (0547). */
export async function idbStorageHealthReport(): Promise<IdbHealthReport> {
  const quota = await idbGetStorageQuota();
  const db = await openDb();
  if (!db) return { available: false, dbVersion: 0, quota, keyCount: 0, prefixes: {}, corruptKeys: [], quarantinedCount: 0 };
  const keys = await idbListKeys();
  const prefixes: Record<string, number> = {};
  const corruptKeys: string[] = [];
  for (const key of keys) {
    const prefix = key.includes(':') ? key.slice(0, key.indexOf(':')) : 'other';
    prefixes[prefix] = (prefixes[prefix] || 0) + 1;
    const raw = await idbGetRaw(key);
    if (isEnvelope(raw) && (await unwrapEnvelope(raw)) == null) corruptKeys.push(key);
  }
  return { available: true, dbVersion: db.version, quota, keyCount: keys.length, prefixes, corruptKeys, quarantinedCount: prefixes[QUARANTINE_PREFIX.replace(':', '')] || 0 };
}

/** List quarantined record keys (newest last). */
export async function idbListQuarantined(): Promise<string[]> {
  return (await idbListKeys(QUARANTINE_PREFIX)).sort();
}

/** Restore a quarantined record to its original key and drop the quarantine copy. */
export async function idbRestoreQuarantined(quarantineKey: string): Promise<boolean> {
  if (!quarantineKey.startsWith(QUARANTINE_PREFIX)) return false;
  const rec = await idbGet<{ key?: unknown; value?: unknown }>(quarantineKey);
  if (!rec || typeof rec.key !== 'string') return false;
  const wrote = await idbSetDetailed(rec.key, rec.value);
  if (!wrote.ok) return false;
  await idbDelete(quarantineKey);
  return true;
}
