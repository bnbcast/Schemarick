import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  closeIdbConnection,
  idbBeginSession,
  idbDelete,
  idbDeleteByPrefix,
  idbEndSession,
  idbGcOrphanedAssets,
  idbGet,
  idbGetValidated,
  idbListAssets,
  idbListKeys,
  idbListRecoverySnapshots,
  idbPushRecoverySnapshot,
  idbQuarantine,
  idbRestoreLatestRecovery,
  idbSet,
  idbSetAsset,
  idbSetAtomic,
  idbSetCompressed,
  idbSetDetailed,
  idbSetVerified,
  idbStorageHealthReport,
  idbVerifyKey,
  withProjectLock
} from '../src/studio/idb-store.ts';

test.after(() => closeIdbConnection());

test('idb-store CRUD round-trips through IndexedDB', async () => {
  assert.equal(await idbSet('crud:a', { x: 1 }), true);
  assert.deepEqual(await idbGet('crud:a'), { x: 1 });
  assert.ok((await idbListKeys('crud:')).includes('crud:a'));
  assert.equal(await idbDelete('crud:a'), true);
  assert.equal(await idbGet('crud:a'), null);
});

test('idbSetVerified detects corrupted envelopes instead of returning garbage', async () => {
  assert.deepEqual(await idbSetVerified('verified:a', { ok: true }), { ok: true });
  assert.equal(await idbVerifyKey('verified:a'), 'ok');
  // Overwrite with an envelope whose checksum cannot match its payload.
  await idbSetDetailed('verified:a', { __schemarick: 'schemarick-idb-envelope-v1', checksum: 0, compression: 'none', payload: '{"ok":false}' });
  assert.equal(await idbVerifyKey('verified:a'), 'corrupt');
  assert.equal(await idbGet('verified:a'), null);
});

test('idbSetAtomic swaps only verified records and leaves no temp key', async () => {
  await idbSet('atomic:a', { v: 1 });
  assert.deepEqual(await idbSetAtomic('atomic:a', { v: 2 }), { ok: true });
  assert.deepEqual(await idbGet('atomic:a'), { v: 2 });
  assert.equal((await idbListKeys('atomic:')).filter((k) => k.endsWith(':tmp')).length, 0);
});

test('idbSetCompressed round-trips large payloads and idbGet transparently decompresses', async () => {
  const big = { rows: Array.from({ length: 500 }, (_, i) => ({ i, label: 'row-' + i })) };
  assert.deepEqual(await idbSetCompressed('compressed:a', big), { ok: true });
  assert.deepEqual(await idbGet('compressed:a'), big);
});

test('recovery snapshots keep a bounded ring buffer and restore the newest entry', async () => {
  for (let n = 1; n <= 4; n++) {
    assert.ok(await idbPushRecoverySnapshot('proj-1', { n }, 2));
  }
  const keys = await idbListRecoverySnapshots('proj-1');
  assert.equal(keys.length, 2);
  assert.deepEqual(await idbRestoreLatestRecovery('proj-1'), { n: 4 });
  assert.equal(await idbRestoreLatestRecovery('proj-none'), null);
});

test('crash sentinel reports only genuinely unclean previous sessions', async () => {
  assert.equal((await idbBeginSession('s1')).unclean, false);
  await idbEndSession();
  assert.equal((await idbBeginSession('s2')).unclean, false);
  // s2 is never ended: the next launch must flag it.
  const afterCrash = await idbBeginSession('s3');
  assert.equal(afterCrash.unclean, true);
  assert.equal(afterCrash.previousSessionId, 's2');
  await idbEndSession();
});

test('withProjectLock refuses concurrent holders and releases cleanly', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const first = withProjectLock('board-1', async () => { await gate; return 'first'; });
  let blocked = false;
  const second = await withProjectLock('board-1', async () => 'second', { onBlocked: () => { blocked = true; } });
  assert.equal(second.ok, false);
  assert.equal(blocked, true);
  release();
  const firstResult = await first;
  assert.equal(firstResult.ok, true);
  assert.equal(firstResult.value, 'first');
  const third = await withProjectLock('board-1', async () => 'third');
  assert.equal(third.value, 'third');
});

test('asset helpers list and garbage-collect unreferenced blobs', async () => {
  assert.equal(await idbSetAsset('photo-1', new Uint8Array([1, 2, 3])), true);
  assert.equal(await idbSetAsset('photo-2', new Uint8Array([4, 5, 6])), true);
  assert.deepEqual((await idbListAssets()).sort(), ['photo-1', 'photo-2']);
  assert.deepEqual(await idbGcOrphanedAssets(['photo-1']), ['photo-2']);
  assert.deepEqual(await idbListAssets(), ['photo-1']);
});

test('idbGetValidated quarantines schema-invalid records instead of hydrating them', async () => {
  await idbSet('project:bad', { name: 42 });
  const guard = (v: unknown): v is { name: string } => !!v && typeof (v as { name?: unknown }).name === 'string';
  assert.equal(await idbGetValidated('project:bad', guard), null);
  assert.equal(await idbGet('project:bad'), null);
  assert.equal((await idbListKeys('quarantine:project:bad:')).length, 1);
});

test('idbQuarantine keeps the original payload recoverable', async () => {
  await idbSet('corrupt:me', { keep: true });
  const qKey = await idbQuarantine('corrupt:me', 'manual');
  assert.ok(qKey);
  const quarantined = await idbGet<{ key: string; value: unknown }>(qKey!);
  assert.equal(quarantined?.key, 'corrupt:me');
  assert.deepEqual(quarantined?.value, { keep: true });
});

test('idbStorageHealthReport surfaces quota, key breakdown and corrupt keys', async () => {
  await idbSet('health:good', { a: 1 });
  await idbSetDetailed('health:corrupt', { __schemarick: 'schemarick-idb-envelope-v1', checksum: 1, compression: 'none', payload: 'x' });
  const report = await idbStorageHealthReport();
  assert.equal(report.available, true);
  assert.ok(report.keyCount > 0);
  assert.ok(report.corruptKeys.includes('health:corrupt'));
  assert.ok((report.prefixes['health'] || 0) >= 2);
  assert.ok(report.quota.pressure);
});

test('idbDeleteByPrefix removes every associated key', async () => {
  await idbSet('gone:a', 1);
  await idbSet('gone:b', 2);
  await idbSet('kept:c', 3);
  assert.deepEqual((await idbDeleteByPrefix('gone:')).sort(), ['gone:a', 'gone:b']);
  assert.deepEqual(await idbListKeys('gone:'), []);
  assert.deepEqual(await idbListKeys('kept:'), ['kept:c']);
});
