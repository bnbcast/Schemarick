import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACTORY_RESET_PHRASE,
  RevisionLockedError,
  archiveRevision,
  assertRevisionEditable,
  createActionGuard,
  emptyTrash,
  factoryReset,
  isRevisionEditable,
  listTrash,
  moveProjectToTrash,
  purgeExpiredTrash,
  releaseRevision,
  restoreFromTrash,
  revisionMode,
  verifyTypedConfirmation,
  type RevisionInfo
} from '../src/studio/persistence-safety.ts';
import { TRASH_RETENTION_MS } from '../src/studio/persistence-safety.ts';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string): void { this.map.set(k, String(v)); }
  removeItem(k: string): void { this.map.delete(k); }
  key(i: number): string | null { return [...this.map.keys()][i] ?? null; }
  get length(): number { return this.map.size; }
}

test('projects are never deleted without confirmation, and Trash keeps them for 30 days (0526)', () => {
  const storage = new MemoryStorage();
  const refused = moveProjectToTrash(storage, { id: 'p1', name: 'Blink', data: {} }, { confirmed: false });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'confirmation-required');
  assert.equal(storage.getItem('schemarick:trash:v1'), null);

  const now = 1_000_000;
  const moved = moveProjectToTrash(storage, { id: 'p1', name: 'Blink 🔌', data: { instances: [] } }, { confirmed: true, now });
  assert.equal(moved.ok, true);
  assert.equal(moved.entry?.expiresAt, now + TRASH_RETENTION_MS);
  assert.equal(moved.entry?.expiresAt, now + 30 * 24 * 60 * 60 * 1000);
  assert.equal(listTrash(storage, now).length, 1);
  assert.equal(listTrash(storage, now + TRASH_RETENTION_MS + 1).length, 0, 'expired entries are hidden');

  assert.deepEqual(purgeExpiredTrash(storage, now + TRASH_RETENTION_MS + 1), [moved.entry!.trashId]);
  assert.equal(listTrash(storage, now).length, 0);

  moveProjectToTrash(storage, { id: 'p2', name: 'Keep' }, { confirmed: true, now });
  const restored = restoreFromTrash(storage, listTrash(storage, now)[0]?.trashId ?? '', now);
  assert.equal(restored.ok, true);
  assert.equal(restored.entry?.projectId, 'p2');
  assert.equal(listTrash(storage, now).length, 0);

  moveProjectToTrash(storage, { id: 'p3', name: 'Gone' }, { confirmed: true, now });
  assert.equal(emptyTrash(storage), 1);
  assert.equal(storage.getItem('schemarick:trash:v1'), null);
});

test('double-click guards run an action at most once (0534)', async () => {
  const guard = createActionGuard();
  let runs = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const first = guard.run('duplicate', async () => { runs++; await gate; return 'first'; });
  const second = await guard.run('duplicate', async () => { runs++; return 'second'; });
  assert.deepEqual(second, { executed: false });
  assert.equal(guard.isRunning('duplicate'), true);
  release();
  assert.deepEqual(await first, { executed: true, value: 'first' });
  assert.equal(runs, 1);
  assert.equal(guard.isRunning('duplicate'), false);

  const once = createActionGuard();
  assert.deepEqual(await once.runOnce('delete-p1', () => 1), { executed: true, value: 1 });
  assert.deepEqual(await once.runOnce('delete-p1', () => 2), { executed: false });
  assert.equal(once.hasCompleted('delete-p1'), true);
  once.reset('delete-p1');
  assert.deepEqual(await once.runOnce('delete-p1', () => 3), { executed: true, value: 3 });

  // A failed action is never cached as completed, so the user can retry.
  const retryGuard = createActionGuard();
  await assert.rejects(retryGuard.runOnce('flaky', async () => { throw new Error('network'); }));
  assert.deepEqual(await retryGuard.runOnce('flaky', () => 'ok'), { executed: true, value: 'ok' });
});

test('factory reset demands the exact typed phrase and changes nothing otherwise (0535)', async () => {
  assert.equal(FACTORY_RESET_PHRASE, 'RESET ALL DATA');
  assert.equal(verifyTypedConfirmation('RESET ALL DATA'), true);
  assert.equal(verifyTypedConfirmation('  RESET ALL DATA  '), true);
  assert.equal(verifyTypedConfirmation('reset all data'), false);
  assert.equal(verifyTypedConfirmation('RESET'), false);

  const untouchedDeps = {
    indexedDb: { deleteDatabase: (): IDBOpenDBRequest => { throw new Error('must not delete'); } },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => { throw new Error('must not clear'); }, key: () => null, length: 0 },
    cacheStorage: { keys: async () => { throw new Error('must not list'); }, delete: async () => { throw new Error('must not delete'); } }
  };
  const refused = await factoryReset('nope', untouchedDeps);
  assert.equal(refused.ok, false);
  assert.deepEqual(refused.deletedDatabases, []);

  const storage = new MemoryStorage();
  storage.setItem('schemarick:projects:v1', '[]');
  storage.setItem('schemarick:profile:v1', '{}');
  const caches = new Map([['studio-v1', 1], ['assets-v2', 2]]);
  const dbName = 'factory-reset-integration-db';
  const raw = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = raw.transaction('kv', 'readwrite');
    tx.objectStore('kv').put('data', 'a');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  raw.close();

  const result = await factoryReset('RESET ALL DATA', {
    indexedDb: indexedDB,
    databaseNames: [dbName],
    localStorage: storage,
    cacheStorage: { keys: async () => [...caches.keys()], delete: async (name) => caches.delete(name) }
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.deletedDatabases, [dbName]);
  assert.equal(result.clearedStorageKeys, 2);
  assert.deepEqual(result.deletedCaches.sort(), ['assets-v2', 'studio-v1']);
  assert.equal(storage.length, 0);
  assert.equal(caches.size, 0);

  // The database was really deleted: reopening creates an empty store.
  const reopened = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const keys = await new Promise<IDBValidKey[]>((resolve) => {
    const req = reopened.transaction('kv', 'readonly').objectStore('kv').getAllKeys();
    req.onsuccess = () => resolve(req.result);
  });
  assert.deepEqual(keys, []);
  reopened.close();
});

test('released hardware revisions are read-only, drafts stay editable (0543)', () => {
  const draft: RevisionInfo = { revision: 'Rev 1.0', state: 'draft' };
  const released: RevisionInfo = releaseRevision(draft, 1234);
  const archived = archiveRevision(released);
  assert.equal(draft.state, 'draft');
  assert.equal(released.state, 'released');
  assert.equal(released.releasedAt, 1234);
  assert.deepEqual(releaseRevision(released, 9999), released, 'release is idempotent');

  assert.equal(isRevisionEditable(draft), true);
  assert.equal(revisionMode(draft), 'edit');
  assert.equal(isRevisionEditable(released), false);
  assert.equal(revisionMode(released), 'read-only');
  assert.equal(revisionMode(archived), 'read-only');
  assert.throws(() => assertRevisionEditable(released), RevisionLockedError);
  assert.throws(() => assertRevisionEditable({ revision: 'Rev 1.0 Released', state: 'released' }), /read-only/);
  assert.doesNotThrow(() => assertRevisionEditable(draft));
});
