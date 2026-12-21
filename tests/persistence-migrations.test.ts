import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IDB_DB_NAME,
  closeIdbConnection,
  idbGet,
  idbSet,
  idbSetAtomic,
  idbSetDetailed
} from '../src/studio/idb-store.ts';
import {
  META_STORE_NAME,
  SCHEMA_VERSION_KEY,
  backupChecksum,
  backupStoreBeforeMigration,
  listPreMigrationBackups,
  planMigrations,
  readPreMigrationBackup,
  serializeBackupEntries,
  type PreMigrationBackup,
  type SchemaMigration
} from '../src/studio/persistence-migrations.ts';

function openRaw(
  name: string,
  version?: number,
  upgrade?: (db: IDBDatabase, oldVersion: number) => void
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = version === undefined ? indexedDB.open(name) : indexedDB.open(name, version);
    req.onupgradeneeded = (event) => upgrade?.(req.result, (event as IDBVersionChangeEvent).oldVersion);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function rawWrite(db: IDBDatabase, store: string, entries: Array<[IDBValidKey, unknown]>): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    for (const [key, value] of entries) tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function rawRead(db: IDBDatabase, store: string, key: IDBValidKey): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

test('migration planning is ordered, gap-free and validated before anything runs', () => {
  const calls: number[] = [];
  const migration = (version: number): SchemaMigration => ({
    version,
    description: `m${version}`,
    apply: () => { calls.push(version); }
  });
  const registry = [migration(4), migration(2), migration(3)];
  const plan = planMigrations(registry, 1, 4);
  assert.deepEqual(plan.map((m) => m.version), [2, 3, 4]);
  // Deterministic regardless of registry order.
  assert.deepEqual(planMigrations(registry.slice().reverse(), 1, 4).map((m) => m.version), [2, 3, 4]);
  // Nothing to do when already current.
  assert.deepEqual(planMigrations(registry, 4, 4), []);
  // Duplicate versions and downgrades are rejected up front.
  assert.throws(() => planMigrations([migration(2), migration(2)], 1, 2), /Duplicate migration/);
  assert.throws(() => planMigrations(registry, 3, 1), /downgrade/i);
  assert.throws(() => planMigrations([{ version: 0, description: 'bad', apply: () => {} }], 0, 1), /Invalid migration/);

  const applied = planMigrations(registry, 1, 3).map((m) => {
    m.apply({ db: {} as IDBDatabase, tx: {} as IDBTransaction, fromVersion: 1, toVersion: 3 });
    return m.version;
  });
  assert.deepEqual(applied, [2, 3]);
  assert.deepEqual(calls, [2, 3]);
});

test('pre-migration backup checksum detects tampering and preserves binary values', async () => {
  const entries = [
    { key: 'project:a', value: { name: '电路 🔌', nested: [1, 2, 3] } },
    { key: 'asset:wave', value: new Uint8Array([0, 255, 128]) }
  ];
  const text = serializeBackupEntries(entries);
  assert.match(text, /"__u8":\[0,255,128\]/);
  assert.match(text, /电路 🔌/);
  const checksum = backupChecksum(entries);
  assert.equal(backupChecksum(entries), checksum, 'checksum is deterministic');
  const firstEntry = entries[0];
  assert.ok(firstEntry);
  assert.notEqual(backupChecksum([{ ...firstEntry, value: { name: 'tampered' } }]), checksum);
});

test('v1 database upgrades to latest: blocked tab handled, data preserved and backed up', async () => {
  const raw = await openRaw(IDB_DB_NAME, 1, (db) => { db.createObjectStore('kv'); });
  await rawWrite(raw, 'kv', [
    ['project:legacy', { name: 'Legacy 电路 🔌', parts: 3 }],
    ['asset:wave', new Uint8Array([9, 8, 7])]
  ]);

  // 0502/0518: an old tab holds v1 open, so the v2 upgrade must not hang forever.
  const blocked = await idbSetDetailed('after:blocked', 1, 300);
  assert.equal(blocked.ok, false);
  raw.close();

  // Now the upgrade proceeds through onupgradeneeded.
  assert.equal(await idbSet('after:migration', { ok: true }), true);
  assert.deepEqual(await idbGet('project:legacy'), { name: 'Legacy 电路 🔌', parts: 3 });
  assert.deepEqual(await idbGet('asset:wave'), new Uint8Array([9, 8, 7]));

  const db = await openRaw(IDB_DB_NAME);
  try {
    const backups = await listPreMigrationBackups(db);
    assert.equal(backups.length, 1);
    const backup = (await readPreMigrationBackup(db, backups[0] ?? '')) as PreMigrationBackup;
    assert.ok(backup);
    assert.equal(backup.fromVersion, 1);
    assert.equal(backup.toVersion, 2);
    assert.equal(backup.checksum, backupChecksum(backup.entries));
    const legacy = backup.entries.find((e) => e.key === 'project:legacy');
    assert.deepEqual(legacy?.value, { name: 'Legacy 电路 🔌', parts: 3 });
    const schemaMeta = (await rawRead(db, META_STORE_NAME, SCHEMA_VERSION_KEY)) as { schemaVersion: number };
    assert.equal(schemaMeta.schemaVersion, 2);
  } finally {
    db.close();
  }
});

test('pre-migration backup respects its byte budget and records skipped entries', async () => {
  const name = 'schemarick-backup-budget-test';
  const raw = await openRaw(name, 1, (db) => { db.createObjectStore('kv'); db.createObjectStore('meta'); });
  await rawWrite(raw, 'kv', [
    ['a', 'x'.repeat(40)],
    ['b', 'y'.repeat(40)],
    ['c', 'z'.repeat(40)]
  ]);
  raw.close();

  const outcome = await new Promise<{ key: string; entries: number; skipped: number; truncated: boolean }>((resolve, reject) => {
    const req = indexedDB.open(name, 2);
    let pending: { key: string; entries: number; skipped: number; truncated: boolean } | null = null;
    req.onupgradeneeded = () => {
      void backupStoreBeforeMigration(req.transaction as IDBTransaction, 'kv', 'meta', 1, 2, { maxBytes: 70, now: 123 }).then((res) => {
        pending = res;
      });
    };
    req.onsuccess = () => {
      req.result.close();
      if (pending) resolve(pending);
      else reject(new Error('backup did not run'));
    };
    req.onerror = () => reject(req.error);
  });
  assert.equal(outcome.entries, 1);
  assert.equal(outcome.skipped, 2);
  assert.equal(outcome.truncated, true);

  const db = await openRaw(name);
  try {
    const backup = (await readPreMigrationBackup(db, outcome.key)) as PreMigrationBackup;
    assert.equal(backup.truncated, true);
    assert.equal(backup.skippedEntries, 2);
    assert.equal(backup.entries.length, 1);
    assert.ok(backup.createdAt === 123);
  } finally {
    db.close();
  }
});

test('offline edits survive a simulated browser restart with zero loss', async () => {
  const project = { id: 'p1', name: 'Offline 电路 🔌', edits: [1, 2, 3], nested: { savedAt: 42 } };
  assert.deepEqual(await idbSetAtomic('project:offline', project), { ok: true });
  // "Restart": drop the cached connection; a fresh open reads committed data.
  closeIdbConnection();
  assert.deepEqual(await idbGet('project:offline'), project);
});

test('two app versions running concurrently: versionchange closes the old connection', async () => {
  // Ensure the cached connection exists at the current version.
  assert.equal(await idbSet('concurrent:marker', 'kept'), true);
  const upgraded = await openRaw(IDB_DB_NAME, 3, () => { /* no structural change */ });
  try {
    // The cached v2 connection received onversionchange and closed itself, so the
    // v3 upgrade was not blocked and existing records survived.
    assert.equal(await rawRead(upgraded, 'kv', 'concurrent:marker'), 'kept');
  } finally {
    upgraded.close();
    closeIdbConnection();
  }
});
