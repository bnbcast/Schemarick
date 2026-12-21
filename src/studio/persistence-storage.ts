/* Storage observability and cleanup: per-category disk usage (0539), Safari
 * ITP eviction warnings (0540), chunked capture flushing (0542), storage
 * health export (0547) and cascading project deletion (0548).
 */
import { idbDelete, idbDeleteByPrefix, idbListKeys, idbRawEntries, type IdbHealthReport } from './idb-store.ts';

/* ------------------------------------------------------------------------- *
 * 0539 - Disk usage breakdown                                               *
 * ------------------------------------------------------------------------- */

export type StorageCategory = 'projects' | 'snapshots' | 'captures' | 'parts' | 'assets' | 'trash' | 'quarantine' | 'profile' | 'other';

export const STORAGE_CATEGORIES: readonly StorageCategory[] = Object.freeze([
  'projects', 'snapshots', 'captures', 'parts', 'assets', 'trash', 'quarantine', 'profile', 'other'
]);

/** Serialized byte size of a stored value (UTF-8 text, typed arrays, Blobs). */
export function byteSizeOfValue(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === 'string') return new TextEncoder().encode(value).length;
  if (value instanceof Uint8Array) return value.byteLength;
  if (value instanceof ArrayBuffer) return value.byteLength;
  if (ArrayBuffer.isView(value)) return value.byteLength;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return value.size;
  try {
    return new TextEncoder().encode(JSON.stringify(value) ?? '').length;
  } catch {
    return 0;
  }
}

export function categorizeStorageKey(key: string): StorageCategory {
  const k = String(key ?? '');
  if (k.startsWith('project:') || k.startsWith('thumbnail:') || k.startsWith('schemarick:projects')) return 'projects';
  if (k.startsWith('recovery:')) return 'snapshots';
  if (k.startsWith('capture:') || k.startsWith('captures:') || k.startsWith('schemarick:captures')) return 'captures';
  if (k.startsWith('part:') || k.startsWith('custom-part:')) return 'parts';
  if (k.startsWith('asset:')) return 'assets';
  if (k.startsWith('trash:')) return 'trash';
  if (k.startsWith('quarantine:')) return 'quarantine';
  if (k.startsWith('schemarick:profile') || k.startsWith('schemarick:pinned') || k.startsWith('schemarick:photos') || k.startsWith('schemarick:workspace-settings')) return 'profile';
  return 'other';
}

export interface StorageCategoryUsage {
  keys: number;
  bytes: number;
  percent: number;
}

export interface StorageBreakdown {
  totalBytes: number;
  totalKeys: number;
  categories: Record<StorageCategory, StorageCategoryUsage>;
  largest: StorageCategory | null;
}

export function computeStorageBreakdown(entries: ReadonlyArray<{ key: string; bytes: number }>): StorageBreakdown {
  const categories = Object.fromEntries(STORAGE_CATEGORIES.map((c) => [c, { keys: 0, bytes: 0, percent: 0 }])) as Record<StorageCategory, StorageCategoryUsage>;
  let totalBytes = 0;
  for (const entry of entries) {
    const category = categorizeStorageKey(entry.key);
    const bytes = Number.isFinite(entry.bytes) ? Math.max(0, entry.bytes) : 0;
    categories[category].keys++;
    categories[category].bytes += bytes;
    totalBytes += bytes;
  }
  let largest: StorageCategory | null = null;
  for (const category of STORAGE_CATEGORIES) {
    categories[category].percent = totalBytes > 0 ? Math.round((categories[category].bytes / totalBytes) * 1000) / 10 : 0;
    if (categories[category].bytes > 0 && (!largest || categories[category].bytes > categories[largest].bytes)) largest = category;
  }
  return { totalBytes, totalKeys: entries.length, categories, largest };
}

/** Live breakdown of every IndexedDB record by category. */
export async function idbStorageBreakdown(): Promise<StorageBreakdown & { available: boolean }> {
  const raw = await idbRawEntries();
  return { available: raw.length > 0, ...computeStorageBreakdown(raw.map((e) => ({ key: e.key, bytes: byteSizeOfValue(e.value) }))) };
}

/* ------------------------------------------------------------------------- *
 * 0540 - Safari ITP / 7-day eviction warning                                 *
 * ------------------------------------------------------------------------- */

export const ITP_EVICTION_MS = 7 * 24 * 60 * 60 * 1000;
/** Timestamp of the last successful workspace backup export (ITP prompting, 0540). */
export const LAST_BACKUP_AT_KEY = 'schemarick:last-backup-at';

export interface BackupTimestampStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** localStorage when it is usable, null under private browsing / enterprise policy (0517). */
export function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function recordBackupExported(storage: BackupTimestampStorage | null | undefined, now = Date.now()): boolean {
  try {
    storage?.setItem(LAST_BACKUP_AT_KEY, String(now));
    return !!storage;
  } catch {
    return false;
  }
}

export function readLastBackupAt(storage: BackupTimestampStorage | null | undefined): number | null {
  try {
    const raw = Number(storage?.getItem(LAST_BACKUP_AT_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  } catch {
    return null;
  }
}

export interface ItpAssessment {
  safari: boolean;
  itpRisk: boolean;
  reason: string;
  recommendation: string;
  backupOverdue: boolean;
  daysSinceBackup: number | null;
}

export function isSafariUserAgent(userAgent: string): boolean {
  const ua = String(userAgent || '');
  if (!/Safari\//.test(ua)) return false;
  // iOS/iPadOS browsers are all WebKit under the hood (ITP applies to all of them).
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  return !/Chrome\/|Chromium\/|CriOS\/|Edg\/|EdgA\/|Firefox\/|FxiOS\/|OPR\/|Opera/.test(ua);
}

/**
 * Assess eviction risk. Safari's ITP deletes script-writable storage after
 * seven days without interaction even when persisted, so a periodic backup is
 * the only real protection.
 */
export function detectSafariItp(opts: { userAgent?: string; persisted?: boolean | null; lastBackupAt?: number | null; now?: number } = {}): ItpAssessment {
  const now = opts.now ?? Date.now();
  const safari = isSafariUserAgent(opts.userAgent ?? '');
  const daysSinceBackup = typeof opts.lastBackupAt === 'number' && opts.lastBackupAt > 0 ? Math.floor((now - opts.lastBackupAt) / (24 * 60 * 60 * 1000)) : null;
  const backupOverdue = safari && (daysSinceBackup == null || now - (opts.lastBackupAt ?? 0) >= ITP_EVICTION_MS);
  const itpRisk = safari;
  return {
    safari,
    itpRisk,
    reason: safari
      ? 'Safari may evict local storage after seven days without site interaction (ITP).'
      : 'Browser does not apply Safari ITP eviction.',
    recommendation: safari
      ? backupOverdue
        ? 'Export a workspace backup now and keep it outside the browser.'
        : 'Keep exporting a workspace backup at least weekly.'
      : 'No Safari-specific action needed.',
    backupOverdue,
    daysSinceBackup
  };
}

/* ------------------------------------------------------------------------- *
 * 0542 - Chunked capture flush                                              *
 * ------------------------------------------------------------------------- */

export interface ChunkedCaptureOptions<T> {
  chunkSize: number;
  flush: (chunk: T[]) => void | Promise<void>;
  /** Hard cap on buffered samples when a flush is slow. Oldest are dropped. */
  maxPending?: number;
  onOverflow?: (dropped: number) => void;
}

export interface ChunkedCaptureBuffer<T> {
  push(sample: T): Promise<{ flushed: number; pending: number }>;
  flushNow(): Promise<number>;
  pendingCount(): number;
  totalPushed(): number;
  totalFlushed(): number;
  totalDropped(): number;
}

/**
 * Bounded capture buffer: samples are flushed in fixed chunks so memory never
 * grows with capture length. Flushes are serialized in order.
 */
export function createChunkedCaptureBuffer<T>(options: ChunkedCaptureOptions<T>): ChunkedCaptureBuffer<T> {
  const chunkSize = Math.max(1, Math.floor(options.chunkSize));
  const maxPending = Math.max(chunkSize, Math.floor(options.maxPending ?? chunkSize * 2));
  let pending: T[] = [];
  let chain: Promise<void> = Promise.resolve();
  let inFlight = 0;
  let pushed = 0;
  let flushed = 0;
  let dropped = 0;

  const scheduleChunk = (chunk: T[]): void => {
    inFlight += chunk.length;
    flushed += chunk.length;
    chain = chain
      .then(() => options.flush(chunk))
      .finally(() => { inFlight -= chunk.length; });
  };

  const dropOne = (): void => {
    pending.shift();
    dropped++;
    options.onOverflow?.(1);
  };

  /** Move full chunks out of the buffer while bounding memory across pending + in-flight samples. */
  const drain = async (): Promise<void> => {
    const waits: Promise<void>[] = [];
    while (pending.length >= chunkSize) {
      if (inFlight + chunkSize > maxPending) {
        dropOne();
        continue;
      }
      scheduleChunk(pending.splice(0, chunkSize));
      waits.push(chain);
    }
    await Promise.all(waits);
  };

  return {
    async push(sample: T) {
      pushed++;
      pending.push(sample);
      if (pending.length > maxPending) dropOne();
      let flushedNow = 0;
      if (pending.length >= chunkSize) {
        const before = flushed;
        await drain();
        flushedNow = flushed - before;
      }
      return { flushed: flushedNow, pending: pending.length };
    },
    async flushNow() {
      const before = flushed;
      if (pending.length) {
        const rest = pending;
        pending = [];
        scheduleChunk(rest);
      }
      await chain;
      return flushed - before;
    },
    pendingCount: () => pending.length,
    totalPushed: () => pushed,
    totalFlushed: () => flushed,
    totalDropped: () => dropped
  };
}

/* ------------------------------------------------------------------------- *
 * 0547 - Storage health export                                              *
 * ------------------------------------------------------------------------- */

export interface StorageHealthExportMeta {
  appVersion?: string;
  exportedAt?: number;
}

/** Serialize the storage health report for a support ticket / bug report. */
export function exportStorageHealthReport(report: IdbHealthReport, meta: StorageHealthExportMeta = {}): string {
  return JSON.stringify(
    {
      schema: 'schemarick-storage-health',
      schemaVersion: 1,
      exportedAt: new Date(meta.exportedAt ?? Date.now()).toISOString(),
      appVersion: meta.appVersion ?? '0.0.0',
      available: report.available,
      dbVersion: report.dbVersion,
      quota: report.quota,
      keyCount: report.keyCount,
      prefixes: report.prefixes,
      corruptKeys: report.corruptKeys,
      quarantinedCount: report.quarantinedCount
    },
    null,
    2
  );
}

/* ------------------------------------------------------------------------- *
 * 0548 - Cascading project deletion                                         *
 * ------------------------------------------------------------------------- */

export interface DeleteCascadeResult {
  deletedKeys: string[];
  deletedAssets: string[];
}

/**
 * Delete a project plus every associated snapshot, thumbnail, capture and
 * asset. Matching is on exact key segments so `project:p1` never deletes
 * `project:p10`.
 */
export async function deleteProjectDataCascade(
  projectId: string,
  opts: { assetNames?: string[]; extraPrefixes?: string[] } = {}
): Promise<DeleteCascadeResult> {
  const id = String(projectId ?? '');
  const prefixes = [`project:${id}`, `recovery:${id}`, `thumbnail:${id}`, `capture:${id}`, `trash:${id}`, ...(opts.extraPrefixes ?? [])];
  const keys = await idbListKeys();
  const doomed = keys.filter((key) => prefixes.some((prefix) => key === prefix || key.startsWith(prefix + ':') || key.startsWith(prefix + '/')));
  const deletedKeys: string[] = [];
  for (const key of doomed) {
    if (await idbDelete(key)) deletedKeys.push(key);
  }
  // A failed project delete must not report success for its staging copy.
  await idbDeleteByPrefix(`project:${id}:tmp`);
  const deletedAssets: string[] = [];
  for (const name of opts.assetNames ?? []) {
    if (await idbDelete('asset:' + name)) deletedAssets.push(name);
  }
  return { deletedKeys: deletedKeys.sort(), deletedAssets: deletedAssets.sort() };
}
