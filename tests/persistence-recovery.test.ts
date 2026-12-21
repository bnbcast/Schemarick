import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  idbBeginSession,
  idbEndSession,
  idbGet,
  idbGetStorageQuota,
  idbGetValidated,
  idbListQuarantined,
  idbPushRecoverySnapshot,
  idbQuarantineCorruptRecords,
  idbRequestPersistence,
  idbRestoreLatestRecovery,
  idbRestoreQuarantined,
  idbSet,
  idbSetAtomic,
  idbSetDetailed,
  idbSetVerified,
  idbVerifyKey
} from '../src/studio/idb-store.ts';
import {
  buildProjectBackupFile,
  computeBackoffDelay,
  createSaveStatusMachine,
  isTransientIdbError,
  safeBackupFileName,
  saveProjectWithQuotaRecovery,
  withBoundedRetry
} from '../src/studio/persistence-recovery.ts';

test('backoff is exponential, capped and deterministic', () => {
  const opts = { baseDelayMs: 100, maxDelayMs: 500 };
  assert.equal(computeBackoffDelay(1, opts), 100);
  assert.equal(computeBackoffDelay(2, opts), 200);
  assert.equal(computeBackoffDelay(3, opts), 400);
  assert.equal(computeBackoffDelay(4, opts), 500); // capped
  assert.equal(computeBackoffDelay(9, opts), 500);
  // Jitter stays bounded between the exponential delay and 1.5x.
  for (let attempt = 1; attempt <= 5; attempt++) {
    const base = computeBackoffDelay(attempt, opts);
    const jittered = computeBackoffDelay(attempt, { ...opts, jitter: 0.5 });
    assert.ok(jittered >= base && jittered <= Math.min(500, Math.round(base * 1.5)));
  }
});

test('retries transient failures a bounded number of times before surfacing the error', async () => {
  const sleeps: number[] = [];
  let calls = 0;
  const result = await withBoundedRetry(async () => {
    calls++;
    if (calls < 3) throw new DOMException('temporarily unavailable', 'UnknownError');
    return 'done';
  }, { attempts: 4, baseDelayMs: 100, sleep: async (ms) => { sleeps.push(ms); } });
  assert.equal(result.ok, true);
  assert.equal(result.ok && result.value, 'done');
  assert.equal(result.attempts, 3);
  assert.deepEqual(sleeps, [100, 200]);

  const exhausted = await withBoundedRetry(async () => { throw new Error('still broken'); }, { attempts: 4, baseDelayMs: 10, sleep: async () => {} });
  assert.equal(exhausted.ok, false);
  assert.equal(exhausted.attempts, 4);
  assert.deepEqual(exhausted.delays, [10, 20, 40]);
});

test('non-transient errors abort immediately without sleeping', async () => {
  const sleeps: number[] = [];
  let calls = 0;
  const result = await withBoundedRetry(async () => {
    calls++;
    throw new DOMException('quota', 'QuotaExceededError');
  }, { attempts: 5, sleep: async (ms) => { sleeps.push(ms); }, isTransient: isTransientIdbError });
  assert.equal(calls, 1);
  assert.equal(result.ok, false);
  assert.deepEqual(sleeps, []);
  assert.equal(isTransientIdbError(new DOMException('x', 'UnknownError')), true);
  assert.equal(isTransientIdbError(new DOMException('x', 'QuotaExceededError')), false);
});

test('save status model reports Saved / Saving / Unsaved / Failed-Retry explicitly', () => {
  let clock = 1000;
  const machine = createSaveStatusMachine(() => clock);
  assert.equal(machine.get().status, 'saved');
  assert.equal(machine.label(), 'Saved locally');
  assert.equal(machine.markDirty().status, 'dirty');
  assert.equal(machine.label(), 'Unsaved changes');
  assert.equal(machine.startSave().status, 'saving');
  assert.equal(machine.label(), 'Saving…');
  // Edits during an in-flight save keep the saving state.
  assert.equal(machine.markDirty().status, 'saving');
  const failed = machine.saveFailed('disk full');
  assert.equal(failed.status, 'error');
  assert.equal(machine.label(), 'Save failed - Retry');
  assert.equal(failed.retryCount, 1);
  assert.equal(machine.canRetry(), true);
  assert.equal(machine.retryScheduled().status, 'saving');
  clock = 2000;
  const saved = machine.saveSucceeded();
  assert.equal(saved.status, 'saved');
  assert.equal(saved.lastSavedAt, 2000);
  assert.equal(saved.retryCount, 0);
  assert.equal(machine.reset().lastSavedAt, null);
});

test('QuotaExceeded keeps the in-memory project and produces an instant backup file', async () => {
  const project = { id: 'p-quota', name: 'Big 电路 🔌 board', data: { instances: [{ id: 'u1' }], nets: 3 } };
  const before = JSON.stringify(project);
  const result = await saveProjectWithQuotaRecovery('project:quota', project, async () => ({ ok: false, quotaExceeded: true, error: 'quota' }));
  assert.equal(result.ok, false);
  assert.equal(result.quotaExceeded, true);
  assert.equal(result.inMemoryIntact, true);
  assert.equal(JSON.stringify(project), before, 'in-memory project is untouched');
  assert.ok(result.backup);
  const parsed = JSON.parse(result.backup.content);
  assert.deepEqual(parsed.data, project.data);
  assert.equal(parsed.name, project.name);
  assert.match(result.backup.name, /\.schemarick-backup\.json$/);
  assert.ok(result.backup.bytes > 0);
});

test('backup filenames keep Unicode but strip filesystem-hostile characters', () => {
  const name = safeBackupFileName('电路板 🔌 / rev:2 * final', 0);
  assert.match(name, /电路板 🔌/);
  assert.ok(!/[\\/:*?"<>|]/.test(name.replace(/\.schemarick-backup\.json$/, '')));
  assert.match(name, /\.schemarick-backup\.json$/);
  const file = buildProjectBackupFile({ name: 'Δelta 😀', data: [1, 2] }, 0);
  assert.equal(JSON.parse(file.content).data.length, 2);
});

test('non-quota save failures do not offer a backup and succeed cleanly otherwise', async () => {
  const generic = await saveProjectWithQuotaRecovery('k', { name: 'n', data: 1 }, async () => ({ ok: false, error: 'disk error' }));
  assert.equal(generic.backup, null);
  assert.equal(generic.error, 'disk error');
  const ok = await saveProjectWithQuotaRecovery('k', { name: 'n', data: 1 }, async () => ({ ok: true }));
  assert.deepEqual(ok, { ok: true, quotaExceeded: false, inMemoryIntact: true, backup: null });
});

test('simulated quota exhaustion: the write fails with quotaExceeded, the backup path runs, other writes still work', async () => {
  const originalPut = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
    if (String(args[1] ?? '').startsWith('quota:')) throw new DOMException('Quota exceeded', 'QuotaExceededError');
    return originalPut.apply(this, args);
  } as typeof originalPut;
  try {
    const direct = await idbSetDetailed('quota:direct', { x: 1 });
    assert.equal(direct.ok, false);
    assert.equal(direct.quotaExceeded, true);

    const project = { name: 'Quota board', data: { kept: true } };
    const recovered = await saveProjectWithQuotaRecovery('quota:project', project, idbSetAtomic);
    assert.equal(recovered.ok, false);
    assert.equal(recovered.quotaExceeded, true);
    assert.ok(recovered.backup);
    assert.deepEqual(JSON.parse(recovered.backup.content).data, { kept: true });
    assert.deepEqual(project.data, { kept: true });
    // The staging key was cleaned up and unrelated writes still succeed.
    assert.deepEqual(await idbGet('quota:project'), null);
    assert.equal(await idbSet('after:quota', 'works'), true);
  } finally {
    IDBObjectStore.prototype.put = originalPut;
  }
});

test('corrupt payload injection never reaches callers and can be quarantined', async () => {
  await idbSetDetailed('corrupt:record', { __schemarick: 'schemarick-idb-envelope-v1', checksum: 123456, compression: 'none', payload: '{"evil":true}' });
  assert.equal(await idbVerifyKey('corrupt:record'), 'corrupt');
  assert.equal(await idbGet('corrupt:record'), null);

  const moved = await idbQuarantineCorruptRecords();
  assert.ok(moved.includes('corrupt:record'));
  assert.equal(await idbGet('corrupt:record'), null);
  const quarantined = await idbListQuarantined();
  assert.ok(quarantined.length >= 1);
});

test('schema-invalid records are quarantined before hydration and can be restored', async () => {
  await idbSet('project:bad-schema', { name: 42 });
  const guard = (v: unknown): v is { name: string } => !!v && typeof (v as { name?: unknown }).name === 'string';
  assert.equal(await idbGetValidated('project:bad-schema', guard), null);
  assert.equal(await idbGet('project:bad-schema'), null);
  const qKeys = (await idbListQuarantined()).filter((k) => k.includes('project:bad-schema'));
  assert.equal(qKeys.length, 1);
  assert.equal(await idbRestoreQuarantined(qKeys[0] ?? ''), true);
  assert.deepEqual(await idbGet('project:bad-schema'), { name: 42 });
  assert.equal(await idbGetValidated('project:bad-schema', guard), null);
});

test('simulated tab kill: recovery snapshot survives and the next launch flags the crash', async () => {
  assert.equal((await idbBeginSession('tab-1')).unclean, false);
  await idbPushRecoverySnapshot('crash-proj', { edits: ['a'] });
  await idbPushRecoverySnapshot('crash-proj', { edits: ['a', 'b'] });
  // Tab is killed: no idbEndSession call.
  const next = await idbBeginSession('tab-2');
  assert.equal(next.unclean, true);
  assert.equal(next.previousSessionId, 'tab-1');
  assert.deepEqual(await idbRestoreLatestRecovery('crash-proj'), { edits: ['a', 'b'] });
  await idbEndSession();
  assert.equal((await idbBeginSession('tab-3')).unclean, false);
  await idbEndSession();
});

test('verified atomic writes still work alongside the failure-path tests', async () => {
  assert.deepEqual(await idbSetVerified('final:check', { ok: 1 }), { ok: true });
  assert.equal(await idbVerifyKey('final:check'), 'ok');
});

test('quota pressure warns at 80% and 95%, and persistence requests degrade gracefully (0503/0504)', async () => {
  interface NavigatorStorageLike {
    estimate?: () => Promise<{ usage?: number; quota?: number }>;
    persist?: () => Promise<boolean>;
  }
  const nav = (globalThis as unknown as { navigator?: { storage?: NavigatorStorageLike } }).navigator;
  assert.ok(nav);
  const original = Object.getOwnPropertyDescriptor(nav, 'storage');
  const install = (storage: unknown): void => {
    Object.defineProperty(nav, 'storage', { value: storage, configurable: true });
  };
  try {
    install({ estimate: async () => ({ usage: 50, quota: 100 }) });
    assert.equal((await idbGetStorageQuota()).pressure, 'OK');
    install({ estimate: async () => ({ usage: 80, quota: 100 }) });
    const warn = await idbGetStorageQuota();
    assert.equal(warn.pressure, 'WARN');
    assert.equal(warn.utilizationPct, 80);
    install({ estimate: async () => ({ usage: 95, quota: 100 }) });
    assert.equal((await idbGetStorageQuota()).pressure, 'CRITICAL');
    install({ estimate: async () => ({ usage: 10, quota: 0 }) });
    assert.equal((await idbGetStorageQuota()).pressure, 'UNKNOWN');
    install({ estimate: async () => { throw new Error('denied'); } });
    assert.equal((await idbGetStorageQuota()).pressure, 'UNKNOWN');

    install({ persist: async () => true });
    assert.equal(await idbRequestPersistence(), true);
    install({ persist: async () => false });
    assert.equal(await idbRequestPersistence(), false);
    install({ persist: async () => { throw new Error('denied'); } });
    assert.equal(await idbRequestPersistence(), false);
    install({});
    assert.equal(await idbRequestPersistence(), false);
  } finally {
    if (original) Object.defineProperty(nav, 'storage', original);
    else delete (nav as { storage?: unknown }).storage;
  }
});
