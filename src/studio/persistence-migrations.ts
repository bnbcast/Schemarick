/* Deterministic IndexedDB schema migrations with pre-migration backups (0518/0519).
 *
 * The plan is an ordered, gap-free list of migrations keyed by the schema
 * version they produce. `planMigrations` validates the whole registry before
 * running anything so a duplicate or malformed entry can never produce a
 * half-migrated database. `backupStoreBeforeMigration` dumps raw records into a
 * meta store (bounded by a byte budget) inside the same versionchange
 * transaction, so the backup commits atomically with the upgrade or not at all.
 */
import { crc32 } from './zip.ts';

/** Latest IndexedDB schema version understood by this build. */
export const LATEST_SCHEMA_VERSION = 2;
export const KV_STORE_NAME = 'kv';
export const META_STORE_NAME = 'meta';
export const SCHEMA_VERSION_KEY = 'schema:version';
export const PRE_MIGRATION_BACKUP_PREFIX = 'pre-migration-backup:';
/** Default byte budget for the raw pre-migration backup (assets are large). */
export const DEFAULT_BACKUP_BUDGET_BYTES = 32 * 1024 * 1024;

export interface MigrationContext {
  db: IDBDatabase;
  tx: IDBTransaction;
  fromVersion: number;
  toVersion: number;
}

export interface SchemaMigration {
  /** Schema version produced by this migration (must be > 0 and unique). */
  version: number;
  description: string;
  /** Runs inside `onupgradeneeded`; must be synchronous IDB work only. */
  apply(ctx: MigrationContext): void;
}

/** Validate the registry and return the migrations that take `fromVersion` to `toVersion`, oldest first. */
export function planMigrations(
  migrations: readonly SchemaMigration[],
  fromVersion: number,
  toVersion: number
): SchemaMigration[] {
  const seen = new Set<number>();
  for (const m of migrations) {
    if (!m || !Number.isInteger(m.version) || m.version <= 0) {
      throw new Error(`Invalid migration version: ${String(m?.version)}.`);
    }
    if (seen.has(m.version)) throw new Error(`Duplicate migration for schema version ${m.version}.`);
    seen.add(m.version);
    if (typeof m.apply !== 'function') throw new Error(`Migration v${m.version} has no apply function.`);
  }
  const from = Math.max(0, Math.floor(fromVersion));
  const to = Math.max(0, Math.floor(toVersion));
  if (to < from) throw new Error(`Cannot downgrade schema from v${from} to v${to}.`);
  return migrations
    .filter((m) => m.version > from && m.version <= to)
    .sort((a, b) => a.version - b.version);
}

/** Apply every planned migration in order. Throws (so the caller can abort the upgrade) on any failure. */
export function applyMigrations(ctx: MigrationContext, migrations: readonly SchemaMigration[]): string[] {
  const plan = planMigrations(migrations, ctx.fromVersion, ctx.toVersion);
  const applied: string[] = [];
  for (const migration of plan) {
    migration.apply(ctx);
    applied.push(`v${migration.version}: ${migration.description}`);
  }
  return applied;
}

export interface PreMigrationBackupEntry {
  key: IDBValidKey;
  value: unknown;
}

export interface PreMigrationBackup {
  schema: 'schemarick-pre-migration-backup';
  schemaVersion: 1;
  fromVersion: number;
  toVersion: number;
  createdAt: number;
  entries: PreMigrationBackupEntry[];
  skippedEntries: number;
  truncated: boolean;
  checksum: number;
}

function checksumText(text: string): number {
  return crc32(new TextEncoder().encode(text));
}

/** Serialize values (including Uint8Array payloads) deterministically for checksumming. */
export function serializeBackupEntries(entries: readonly PreMigrationBackupEntry[]): string {
  const seen = new Set<object>();
  const render = (v: unknown): string => {
    if (v === null || typeof v === 'number' || typeof v === 'boolean') return JSON.stringify(v);
    if (typeof v === 'string') return JSON.stringify(v);
    if (v === undefined) return 'null';
    if (v instanceof Uint8Array) return `{"__u8":[${Array.from(v).join(',')}]}`;
    if (ArrayBuffer.isView(v)) return render(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    if (v instanceof ArrayBuffer) return render(new Uint8Array(v));
    if (Array.isArray(v)) return `[${v.map(render).join(',')}]`;
    if (typeof v === 'object') {
      if (seen.has(v)) return '"__circular"';
      seen.add(v);
      const obj = v as Record<string, unknown>;
      const out = `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${render(obj[k])}`).join(',')}}`;
      seen.delete(v);
      return out;
    }
    return 'null';
  };
  return render(entries);
}

export function backupChecksum(entries: readonly PreMigrationBackupEntry[]): number {
  return checksumText(serializeBackupEntries(entries));
}

/**
 * Copy raw records from `storeName` into `metaStoreName` inside an upgrade
 * transaction. Resolves with the backup key and entry count, or `entries: -1`
 * when the cursor failed (callers should then abort the upgrade).
 * Oversized records beyond `maxBytes` are skipped and counted, never silently
 * dropped without a trace.
 */
export function backupStoreBeforeMigration(
  tx: IDBTransaction,
  storeName: string,
  metaStoreName: string,
  fromVersion: number,
  toVersion: number,
  opts: { maxBytes?: number; now?: number } = {}
): Promise<{ key: string; entries: number; skipped: number; truncated: boolean }> {
  const maxBytes = opts.maxBytes ?? DEFAULT_BACKUP_BUDGET_BYTES;
  const now = opts.now ?? Date.now();
  return new Promise((resolve) => {
    let entries: PreMigrationBackupEntry[];
    let skipped = 0;
    let truncated = false;
    let usedBytes = 0;
    try {
      entries = [];
      const store = tx.objectStore(storeName);
      const cursorReq = store.openCursor();
      cursorReq.onerror = () => resolve({ key: '', entries: -1, skipped: 0, truncated: false });
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          const size = serializeBackupEntries([{ key: cursor.key, value: cursor.value }]).length;
          if (usedBytes + size <= maxBytes) {
            entries.push({ key: cursor.key, value: cursor.value });
            usedBytes += size;
          } else {
            skipped++;
            truncated = true;
          }
          cursor.continue();
          return;
        }
        const key = `${PRE_MIGRATION_BACKUP_PREFIX}v${fromVersion}-to-v${toVersion}:${now}`;
        const record: PreMigrationBackup = {
          schema: 'schemarick-pre-migration-backup',
          schemaVersion: 1,
          fromVersion,
          toVersion,
          createdAt: now,
          entries,
          skippedEntries: skipped,
          truncated,
          checksum: backupChecksum(entries)
        };
        try {
          tx.objectStore(metaStoreName).put(record, key);
          resolve({ key, entries: entries.length, skipped, truncated });
        } catch {
          resolve({ key: '', entries: -1, skipped, truncated });
        }
      };
    } catch {
      resolve({ key: '', entries: -1, skipped: 0, truncated: false });
    }
  });
}

/** List pre-migration backup keys from the meta store (newest last). */
export function listPreMigrationBackups(db: IDBDatabase): Promise<string[]> {
  return new Promise((resolve) => {
    try {
      if (!db.objectStoreNames.contains(META_STORE_NAME)) return resolve([]);
      const tx = db.transaction(META_STORE_NAME, 'readonly');
      const req = tx.objectStore(META_STORE_NAME).getAllKeys();
      req.onsuccess = () => {
        const keys = (req.result || []).map(String).filter((k) => k.startsWith(PRE_MIGRATION_BACKUP_PREFIX)).sort();
        resolve(keys);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

/** Read and verify a pre-migration backup record. Returns null on missing/corrupt data. */
export function readPreMigrationBackup(db: IDBDatabase, key: string): Promise<PreMigrationBackup | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(META_STORE_NAME, 'readonly');
      const req = tx.objectStore(META_STORE_NAME).get(key);
      req.onsuccess = () => {
        const rec = req.result as PreMigrationBackup | undefined;
        if (!rec || rec.schema !== 'schemarick-pre-migration-backup' || !Array.isArray(rec.entries)) return resolve(null);
        if (backupChecksum(rec.entries) !== rec.checksum) return resolve(null);
        resolve(rec);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/* ------------------------------------------------------------------------- *
 * The application's own migration registry.                                  *
 * ------------------------------------------------------------------------- */

/** v2 adds the meta store (schema version + migration backups) to the kv DB. */
export const APP_MIGRATIONS: readonly SchemaMigration[] = Object.freeze([
  {
    version: 2,
    description: 'Add meta store for schema version and migration backups',
    apply(ctx: MigrationContext) {
      if (!ctx.db.objectStoreNames.contains(META_STORE_NAME)) ctx.db.createObjectStore(META_STORE_NAME);
    }
  }
]);
