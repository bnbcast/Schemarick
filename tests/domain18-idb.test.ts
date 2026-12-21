/* Domain 18: fake-indexeddb persistence tests (0870) and idb-store concurrency/chaos
 * tests (0867). Only idb-store's public API is used; the module itself is not edited. */
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  closeIdbConnection,
  idbBeginSession,
  idbDelete,
  idbEndSession,
  idbGet,
  idbGetValidated,
  idbGetStorageQuota,
  idbListKeys,
  idbRequestPersistence,
  idbSet,
  idbSetAtomic,
  idbSetDetailed,
  idbSetVerified,
  idbStorageHealthReport,
  idbVerifyKey,
  withProjectLock
} from '../src/studio/idb-store.ts';
import {
  LATEST_SCHEMA_VERSION,
  META_STORE_NAME,
  PRE_MIGRATION_BACKUP_PREFIX,
  SCHEMA_VERSION_KEY,
  listPreMigrationBackups,
  readPreMigrationBackup
} from '../src/studio/persistence-migrations.ts';
import { REPO_ROOT, randomInt, rng } from './domain18-helpers.ts';

const DB_NAME = 'schemarick-local-db';
const KV_STORE = 'kv';
/** Node has no DOM navigator type; tests install/restore it structurally. */
const nodeGlobals = globalThis as unknown as { navigator?: unknown };

interface SchemaFixture {
  schemaVersion: number;
  records: Array<{ key: string; value: unknown }>;
  meta?: Array<{ key: string; value: unknown }>;
}

function loadFixture(name: string): SchemaFixture {
  return JSON.parse(readFileSync(join(REPO_ROOT, 'tests', 'fixtures', 'schema', name), 'utf8')) as SchemaFixture;
}

function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    // onblocked: deliberately wait - the connection close queued by closeIdbConnection()
    // will unblock this delete. Resolving early would leave the old schema in place.
  });
}

/** Yield one macrotask so a queued IDB close completes - deterministic, not a sleep. */
function tick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

async function resetDatabase(): Promise<void> {
  closeIdbConnection();
  await tick();
  await deleteDatabase();
}

/** Create a raw IndexedDB at an explicit version with stores, then seed records. */
function createRawDb(
  version: number,
  stores: string[],
  records: Array<{ store: string; key: string; value: unknown }> = []
): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, version);
    req.onupgradeneeded = () => {
      for (const store of stores) {
        if (!req.result.objectStoreNames.contains(store)) req.result.createObjectStore(store);
      }
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      if (!records.length) { db.close(); resolve(); return; }
      try {
        const tx = db.transaction([...new Set(records.map((r) => r.store))], 'readwrite');
        for (const rec of records) tx.objectStore(rec.store).put(rec.value, rec.key);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      } catch (err) {
        db.close();
        reject(err);
      }
    };
  });
}

/** Open the existing DB read-only (no upgrade) for white-box assertions on meta records. */
function openRawDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readStore<T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

test.after(async () => {
  closeIdbConnection();
  await tick();
});

test('0870: schema lifecycle - fresh create, reopen preserves data, reported version is latest', async () => {
  await resetDatabase();
  assert.equal(await idbSet('schema:a', { v: 1 }), true, 'fresh database is created with the kv store');
  closeIdbConnection();
  await tick();
  assert.deepEqual(await idbGet('schema:a'), { v: 1 }, 'data survives a close/reopen cycle');
  assert.equal(await idbSet('schema:b', 2), true, 'reopening an existing database works');
  assert.deepEqual(await idbGet('schema:b'), 2);
  assert.equal((await idbStorageHealthReport()).dbVersion, LATEST_SCHEMA_VERSION);
});

test('0870: a latest-version database lacking kv degrades to false instead of throwing', async () => {
  await resetDatabase();
  await createRawDb(LATEST_SCHEMA_VERSION, ['legacy']);
  assert.equal(await idbSet('legacy:a', 1), false, 'missing object store is reported, never thrown');
  assert.deepEqual(await idbListKeys(), []);
  await resetDatabase();
  assert.equal(await idbSet('legacy:a', 1), true);
});

test('0893 fixture: v1 database migrates to latest, keeps data, and commits a verified pre-migration backup', async () => {
  await resetDatabase();
  const fixture = loadFixture('v1-sample.json');
  assert.equal(fixture.schemaVersion, 1);
  await createRawDb(1, [KV_STORE], fixture.records.map((rec) => ({ store: KV_STORE, ...rec })));
  // First contact through the public API triggers the v1 -> latest upgrade.
  assert.deepEqual(await idbGet('project:demo-board'), fixture.records[0]?.value);
  assert.deepEqual(await idbGet('recovery:demo-board:000000001-0'), fixture.records[2]?.value);
  closeIdbConnection();
  await tick();
  const db = await openRawDb();
  try {
    assert.ok(db.objectStoreNames.contains(META_STORE_NAME), 'meta store was created by the migration');
    const versionRecord = await readStore<{ schemaVersion: number; fromVersion: number; notes: string[] }>(db, META_STORE_NAME, SCHEMA_VERSION_KEY);
    assert.equal(versionRecord?.schemaVersion, LATEST_SCHEMA_VERSION);
    assert.equal(versionRecord?.fromVersion, 1);
    assert.ok(Array.isArray(versionRecord?.notes));
    const backups = await listPreMigrationBackups(db);
    assert.equal(backups.length, 1, 'exactly one pre-migration backup exists');
    assert.ok(backups[0]?.startsWith(PRE_MIGRATION_BACKUP_PREFIX));
    const backup = await readPreMigrationBackup(db, backups[0] ?? '');
    assert.ok(backup, 'backup checksum verifies');
    assert.equal(backup.fromVersion, 1);
    assert.equal(backup.toVersion, LATEST_SCHEMA_VERSION);
    assert.equal(backup.entries.length, fixture.records.length, 'every kv record was backed up');
    assert.equal(backup.truncated, false);
  } finally {
    db.close();
  }
});

test('0893 fixture: a v2 database opens without re-running migrations and stays intact', async () => {
  if (LATEST_SCHEMA_VERSION < 2) return; // fixture only applies once v2 exists
  await resetDatabase();
  const fixture = loadFixture('v2-sample.json');
  assert.ok(fixture.meta && fixture.meta.length > 0);
  await createRawDb(
    2,
    [KV_STORE, META_STORE_NAME],
    [
      ...fixture.records.map((rec) => ({ store: KV_STORE, ...rec })),
      ...fixture.meta.map((rec) => ({ store: META_STORE_NAME, ...rec }))
    ]
  );
  assert.deepEqual(await idbGet('project:demo-board'), fixture.records[0]?.value);
  closeIdbConnection();
  await tick();
  const db = await openRawDb();
  try {
    assert.equal((await listPreMigrationBackups(db)).length, 0, 'no upgrade, no new backup');
    const versionRecord = await readStore<{ schemaVersion: number }>(db, META_STORE_NAME, SCHEMA_VERSION_KEY);
    assert.equal(versionRecord?.schemaVersion, 2);
  } finally {
    db.close();
  }
});

test('0870: quota-exceeded is surfaced as quotaExceeded instead of a generic failure', async () => {
  type PutFn = (...args: unknown[]) => unknown;
  const holder = globalThis as unknown as { IDBObjectStore: { prototype: { put: PutFn } } };
  const proto = holder.IDBObjectStore.prototype;
  const original = proto.put;
  proto.put = function quotaPut() {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  };
  try {
    const res = await idbSetDetailed('quota:a', { x: 1 });
    assert.equal(res.ok, false);
    assert.equal(res.quotaExceeded, true);
    assert.match(res.error ?? '', /quota/i);
    assert.equal(await idbSet('quota:a', { x: 1 }), false);
  } finally {
    proto.put = original;
  }
});

test('0870: a transaction abort is reported, and the previous value stays readable', async () => {
  await idbSet('abort:a', { keep: true });
  type PutFn = (...args: unknown[]) => unknown;
  const holder = globalThis as unknown as { IDBObjectStore: { prototype: { put: PutFn } } };
  const proto = holder.IDBObjectStore.prototype;
  const original = proto.put;
  proto.put = function abortingPut(this: { transaction: IDBTransaction }, ...args: unknown[]) {
    const req = original.apply(this, args);
    try { this.transaction.abort(); } catch { /* already finished */ }
    return req;
  };
  try {
    const res = await idbSetDetailed('abort:a', { keep: false });
    assert.equal(res.ok, false);
    assert.ok((res.error ?? '').length > 0, 'abort carries an error message');
  } finally {
    proto.put = original;
  }
  assert.deepEqual(await idbGet('abort:a'), { keep: true }, 'aborted write never replaced the record');
});

test('0870: corrupted records - bad checksum, bad JSON, plain legacy values and quarantined schema failures', async () => {
  // Valid envelope tag with a checksum that cannot match the payload.
  await idbSetDetailed('corrupt:checksum', { __schemarick: 'schemarick-idb-envelope-v1', checksum: 1, compression: 'none', payload: '{"a":1}' });
  assert.equal(await idbVerifyKey('corrupt:checksum'), 'corrupt');
  assert.equal(await idbGet('corrupt:checksum'), null);
  // Valid checksum but the payload is not JSON.
  const { crc32 } = await import('../src/studio/zip.ts');
  const badJson = 'not-json{';
  await idbSetDetailed('corrupt:json', { __schemarick: 'schemarick-idb-envelope-v1', checksum: crc32(new TextEncoder().encode(badJson)), compression: 'none', payload: badJson });
  assert.equal(await idbVerifyKey('corrupt:json'), 'corrupt');
  assert.equal(await idbGet('corrupt:json'), null);
  // Legacy plain value is returned as-is (forward compatibility).
  await idbSetDetailed('corrupt:plain', { legacy: true });
  assert.equal(await idbVerifyKey('corrupt:plain'), 'plain');
  assert.deepEqual(await idbGet('corrupt:plain'), { legacy: true });
  // Schema-invalid values are quarantined, not hydrated.
  await idbSet('corrupt:schema', { name: 42 });
  const guard = (v: unknown): v is { name: string } => !!v && typeof (v as { name?: unknown }).name === 'string';
  assert.equal(await idbGetValidated('corrupt:schema', guard), null);
  assert.equal(await idbGet('corrupt:schema'), null);
  const health = await idbStorageHealthReport();
  assert.equal(health.available, true);
  assert.ok(health.quarantinedCount >= 1);
});

test('0870: storage estimate drives quota pressure thresholds and persist() is bridged', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(nodeGlobals, 'navigator');
  const stub = (usage: number, quota: number) => {
    Object.defineProperty(nodeGlobals, 'navigator', {
      configurable: true,
      value: { storage: { estimate: async () => ({ usage, quota }), persist: async () => true } }
    });
  };
  try {
    stub(50, 100);
    assert.equal((await idbGetStorageQuota()).pressure, 'OK');
    stub(85, 100);
    assert.equal((await idbGetStorageQuota()).pressure, 'WARN');
    stub(96, 100);
    assert.equal((await idbGetStorageQuota()).pressure, 'CRITICAL');
    stub(1, 0);
    assert.equal((await idbGetStorageQuota()).pressure, 'UNKNOWN');
    assert.equal(await idbRequestPersistence(), true);
    Object.defineProperty(nodeGlobals, 'navigator', {
      configurable: true,
      value: { storage: { estimate: async () => { throw new Error('denied'); }, persist: async () => { throw new Error('denied'); } } }
    });
    const degraded = await idbGetStorageQuota();
    assert.equal(degraded.pressure, 'UNKNOWN');
    assert.equal(await idbRequestPersistence(), false);
  } finally {
    if (descriptor) Object.defineProperty(nodeGlobals, 'navigator', descriptor);
  }
});

test('0867: 40 concurrent writes and interleaved deletes never tear or cross keys', async () => {
  const writes = Array.from({ length: 40 }, (_, i) => idbSet(`conc:${i}`, { i }));
  const results = await Promise.all(writes);
  assert.ok(results.every(Boolean));
  const reads = await Promise.all(Array.from({ length: 40 }, (_, i) => idbGet<{ i: number }>(`conc:${i}`)));
  assert.deepEqual(reads, Array.from({ length: 40 }, (_, i) => ({ i })));
  await Promise.all(Array.from({ length: 20 }, (_, i) => idbDelete(`conc:${i}`)));
  const remaining = (await idbListKeys('conc:')).sort();
  assert.equal(remaining.length, 20);
  assert.equal(remaining[0], 'conc:20');
});

test('0867: withProjectLock is exclusive under contention and always releases', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const first = withProjectLock('board-chaos', async () => { await gate; return 'first'; });
  const blocked = await withProjectLock('board-chaos', async () => 'second', { onBlocked: () => {} });
  assert.equal(blocked.ok, false);
  release();
  assert.deepEqual(await first, { ok: true, value: 'first' });
  const after = await withProjectLock('board-chaos', async () => 'third');
  assert.deepEqual(after, { ok: true, value: 'third' });
  const thrown = await withProjectLock('board-chaos', async () => { throw new Error('boom'); });
  assert.equal(thrown.ok, false);
  assert.match(thrown.reason ?? '', /boom/);
  const reused = await withProjectLock('board-chaos', async () => 'reused');
  assert.equal(reused.value, 'reused', 'lock is released after a throw');
});

test('0867: randomized chaos sequence keeps idb-store invariants', async () => {
  const r = rng(0x1db);
  const model = new Map<string, number>();
  for (let step = 0; step < 150; step++) {
    const key = `chaos:${randomInt(r, 0, 9)}`;
    const op = randomInt(r, 0, 3);
    if (op === 0) {
      const value = randomInt(r, 0, 1e6);
      assert.equal(await idbSet(key, value), true);
      model.set(key, value);
    } else if (op === 1) {
      await idbDelete(key);
      model.delete(key);
    } else if (op === 2) {
      assert.equal(await idbGet<number>(key), model.get(key) ?? null);
    } else {
      const keys = (await idbListKeys('chaos:')).sort();
      assert.deepEqual(keys, [...model.keys()].sort());
    }
  }
  assert.deepEqual((await idbListKeys('chaos:')).sort(), [...model.keys()].sort());
});

test('0867: atomic writes under concurrent readers never expose a torn record', async () => {
  await idbSet('atomic:concurrent', { version: 0 });
  const readers = Array.from({ length: 25 }, async () => {
    const value = await idbGet<{ version: number }>('atomic:concurrent');
    return value?.version;
  });
  const writers = Array.from({ length: 25 }, (_, i) => idbSetAtomic('atomic:concurrent', { version: i + 1 }));
  const [readVersions, writeResults] = await Promise.all([Promise.all(readers), Promise.all(writers)]);
  assert.ok(writeResults.every((res) => res.ok));
  for (const v of readVersions) assert.ok(v === undefined || Number.isInteger(v), 'readers only ever see complete records');
  assert.deepEqual(await idbGet('atomic:concurrent'), { version: 25 });
  assert.equal((await idbListKeys('atomic:concurrent:tmp')).length, 0);
});

test('0867: the Web Locks branch is used when available and reports a lock held by another tab', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(nodeGlobals, 'navigator');
  let held = true;
  const calls: string[] = [];
  Object.defineProperty(nodeGlobals, 'navigator', {
    configurable: true,
    value: {
      locks: {
        request: async (name: string, options: { ifAvailable: boolean }, cb: (lock: unknown) => Promise<unknown>) => {
          calls.push(`${name}:${options.ifAvailable}`);
          return cb(held ? null : { name });
        }
      }
    }
  });
  try {
    let blocked = false;
    const denied = await withProjectLock('tab-lock', async () => 'x', { onBlocked: () => { blocked = true; } });
    assert.equal(denied.ok, false);
    assert.equal(blocked, true);
    held = false;
    assert.deepEqual(await withProjectLock('tab-lock', async () => 'x'), { ok: true, value: 'x' });
    assert.deepEqual(calls, ['schemarick:project:tab-lock:true', 'schemarick:project:tab-lock:true']);
  } finally {
    if (descriptor) Object.defineProperty(nodeGlobals, 'navigator', descriptor);
  }
});

test('0867: crash sentinel and verified writes stay consistent under repeated sessions', async () => {
  await idbSetVerified('session:verified', { ok: true });
  assert.equal(await idbVerifyKey('session:verified'), 'ok');
  const first = await idbBeginSession('chaos-1');
  await idbEndSession();
  const second = await idbBeginSession('chaos-2');
  await idbEndSession();
  assert.equal(first.unclean, false);
  assert.equal(second.unclean, false);
  assert.equal(second.previousSessionId, 'chaos-1');
});
