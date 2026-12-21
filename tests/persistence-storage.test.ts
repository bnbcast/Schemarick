import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  closeIdbConnection,
  idbDeleteByPrefix,
  idbGcOrphanedAssets,
  idbGet,
  idbListAssets,
  idbRawEntries,
  idbSet,
  idbSetAsset,
  idbSetCompressed,
  idbStorageHealthReport
} from '../src/studio/idb-store.ts';
import {
  STARTER_EXAMPLES,
  cloneExampleForEdit,
  isCatalogExample,
  isEditableClone
} from '../src/studio/examples-catalog.ts';
import {
  createProjectEntry,
  duplicateProjectEntry,
  filterValidProjects,
  loadProjectsIndex,
  saveProjectsIndex,
  touchProjectOpened,
  updateProjectJson,
  remapProjectIdReferences,
  renameProjectEntry,
  projectByteSize
} from '../src/studio/projects.ts';
import {
  categorizeStorageKey,
  computeStorageBreakdown,
  createChunkedCaptureBuffer,
  deleteProjectDataCascade,
  detectSafariItp,
  exportStorageHealthReport,
  idbStorageBreakdown,
  isSafariUserAgent,
  readLastBackupAt,
  recordBackupExported,
  LAST_BACKUP_AT_KEY
} from '../src/studio/persistence-storage.ts';

test('large assets are stored separately from project metadata and orphan GC removes them (0514/0515)', async () => {
  assert.equal(await idbSetAsset('photo-1', new Uint8Array([1, 2, 3])), true);
  assert.equal(await idbSetAsset('photo-2', new Uint8Array([4, 5, 6])), true);
  assert.equal(await idbSetAsset('../evil name', new Uint8Array([7])), true);
  const listed = await idbListAssets();
  assert.ok(listed.includes('photo-1'));
  assert.ok(listed.includes('photo-2'));
  assert.ok(!listed.some((n) => n.includes('/')));
  assert.deepEqual((await idbGcOrphanedAssets(['photo-1'])).sort(), ['.._evil_name', 'photo-2']);
  assert.deepEqual(await idbListAssets(), ['photo-1']);
});

test('large autosave snapshots compress with CompressionStream and still read back (0516)', async () => {
  const big = { rows: Array.from({ length: 400 }, (_, i) => ({ i, label: `row-${i} 🔌` })) };
  assert.deepEqual(await idbSetCompressed('compressed:snapshot', big), { ok: true });
  assert.deepEqual(await idbGet('compressed:snapshot'), big);
  const raw = (await idbRawEntries()).find((e) => e.key === 'compressed:snapshot');
  assert.ok(raw);
  assert.equal((raw.value as { compression: string }).compression, 'gzip');
});

test('project timestamps and derived metadata stay accurate (0531)', () => {
  const entry = createProjectEntry('Meta board', 4, '{"a":1}');
  assert.ok(entry.createdAt && entry.updatedAt && entry.lastOpenedAt);
  assert.equal(entry.schemaVersion, 1);
  assert.equal(entry.byteSize, 7);
  assert.equal(entry.ts, entry.updatedAt);

  const renamed = renameProjectEntry([entry], entry.id, 'Renamed')[0];
  assert.ok(renamed);
  assert.equal(renamed.id, entry.id, 'rename keeps the identity');
  assert.equal(renamed.name, 'Renamed');
  assert.ok((renamed.updatedAt ?? 0) >= (entry.updatedAt ?? 0));
  assert.equal(renamed.createdAt, entry.createdAt);

  const openedAt = (entry.updatedAt ?? 0) + 10_000;
  const touched = touchProjectOpened([entry], entry.id, openedAt)[0];
  assert.ok(touched);
  assert.equal(touched.lastOpenedAt, openedAt);
  assert.equal(touched.updatedAt, entry.updatedAt, 'opening is not editing');

  const cjkJson = JSON.stringify({ name: '电路板 🔌' });
  const updated = updateProjectJson([entry], entry.id, cjkJson, 7)[0];
  assert.ok(updated);
  assert.equal(updated.byteSize, projectByteSize(cjkJson));
  assert.equal(updated.count, 7);
  assert.ok((updated.updatedAt ?? 0) >= (entry.updatedAt ?? 0));
});

test('duplicating a project creates a fresh UUID and remaps cross-references (0533)', () => {
  const source = createProjectEntry('Blink', 2, '{"x":1}');
  const list = [source];
  const first = duplicateProjectEntry(list, source.id, { now: 5000 });
  assert.ok(first.entry);
  assert.notEqual(first.entry.id, source.id);
  assert.match(first.entry.name, /\(copy\)$/);
  assert.equal(first.entry.createdAt, 5000);
  assert.equal(first.list.length, 2);
  const second = duplicateProjectEntry(first.list, source.id, { now: 5001 });
  assert.ok(second.entry);
  assert.notEqual(second.entry.id, first.entry.id, 'each duplicate gets its own UUID');
  assert.equal(duplicateProjectEntry(list, 'missing').entry, null);

  const refs = { [source.id]: true, other: [source.id, 'keep'], unrelated: 'x' };
  const remapped = remapProjectIdReferences(refs, source.id, first.entry.id);
  assert.equal(remapped.updatedKeys, 1);
  assert.equal(remapped.updatedValues, 1);
  assert.deepEqual(remapped.references[first.entry.id], true);
  assert.deepEqual(remapped.references.other, [first.entry.id, 'keep']);
  assert.equal(remapped.references[source.id], undefined);
  assert.equal(remapped.references.unrelated, 'x');
});

test('the example catalog is read-only and edits happen on a cloned copy (0538)', () => {
  assert.ok(Object.isFrozen(STARTER_EXAMPLES));
  const firstExample = STARTER_EXAMPLES[0];
  assert.ok(firstExample);
  assert.ok(Object.isFrozen(firstExample));
  assert.throws(() => { firstExample.title = 'mutated'; });
  const original = firstExample;
  const clone = cloneExampleForEdit(original);
  assert.notEqual(clone.id, original.id);
  assert.equal(isCatalogExample(original.id), true);
  assert.equal(isCatalogExample(clone.id), false);
  assert.equal(isEditableClone(clone.id), true);
  clone.pins.push('NEW_PIN');
  clone.tags.length = 0;
  clone.title = 'edited';
  assert.deepEqual(original.pins, [...original.pins].filter((p) => p !== 'NEW_PIN'));
  assert.ok(original.tags.length > 0);
  assert.notEqual(original.title, 'edited');
});

test('disk usage is broken down by projects, snapshots, captures, parts and assets (0539)', () => {
  assert.equal(categorizeStorageKey('project:p1'), 'projects');
  assert.equal(categorizeStorageKey('recovery:p1:abc'), 'snapshots');
  assert.equal(categorizeStorageKey('capture:p1:csv'), 'captures');
  assert.equal(categorizeStorageKey('part:custom-1'), 'parts');
  assert.equal(categorizeStorageKey('asset:wave'), 'assets');
  assert.equal(categorizeStorageKey('quarantine:project:x:1'), 'quarantine');
  assert.equal(categorizeStorageKey('unknown'), 'other');
  const breakdown = computeStorageBreakdown([
    { key: 'project:a', bytes: 100 },
    { key: 'project:b', bytes: 300 },
    { key: 'recovery:a:1', bytes: 200 },
    { key: 'capture:a:1', bytes: 50 },
    { key: 'part:x', bytes: 25 },
    { key: 'asset:y', bytes: 25 }
  ]);
  assert.equal(breakdown.totalBytes, 700);
  assert.equal(breakdown.totalKeys, 6);
  assert.equal(breakdown.categories.projects.bytes, 400);
  assert.equal(breakdown.categories.projects.keys, 2);
  assert.equal(breakdown.categories.projects.percent, 57.1);
  assert.equal(breakdown.largest, 'projects');
});

test('live IndexedDB breakdown reports every seeded category', async () => {
  await idbSet('project:breakdown', { big: 'x'.repeat(100) });
  await idbSet('recovery:breakdown:1', { s: 1 });
  await idbSet('capture:breakdown:1', 'csv,data');
  await idbSet('part:breakdown', { p: 1 });
  const live = await idbStorageBreakdown();
  assert.equal(live.available, true);
  assert.ok(live.categories.projects.bytes > 0);
  assert.ok(live.categories.snapshots.keys >= 1);
  assert.ok(live.categories.captures.keys >= 1);
  assert.ok(live.categories.parts.keys >= 1);
  assert.ok(live.totalBytes > 0);
});

test('Safari ITP detection warns and prompts periodic backups (0540)', () => {
  const safari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
  const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
  const iosChrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1';
  assert.equal(isSafariUserAgent(safari), true);
  assert.equal(isSafariUserAgent(chrome), false);
  assert.equal(isSafariUserAgent(iosChrome), true, 'all iOS browsers are WebKit');

  const now = 10 * 24 * 60 * 60 * 1000;
  const overdue = detectSafariItp({ userAgent: safari, lastBackupAt: 0, now });
  assert.equal(overdue.itpRisk, true);
  assert.equal(overdue.backupOverdue, true);
  assert.match(overdue.recommendation, /backup/i);
  const fresh = detectSafariItp({ userAgent: safari, lastBackupAt: now - 1000, now });
  assert.equal(fresh.backupOverdue, false);
  const never = detectSafariItp({ userAgent: safari, lastBackupAt: null, now });
  assert.equal(never.backupOverdue, true);
  assert.equal(never.daysSinceBackup, null);
  const notSafari = detectSafariItp({ userAgent: chrome, now });
  assert.equal(notSafari.itpRisk, false);
  assert.equal(notSafari.backupOverdue, false);
});

test('capture buffers flush in bounded chunks instead of growing without limit (0542)', async () => {
  const chunks: number[][] = [];
  const buffer = createChunkedCaptureBuffer<number>({ chunkSize: 100, flush: (chunk) => { chunks.push(chunk); } });
  for (let i = 0; i < 250; i++) await buffer.push(i);
  assert.deepEqual(chunks.map((c) => c.length), [100, 100]);
  assert.equal(buffer.pendingCount(), 50);
  assert.equal(await buffer.flushNow(), 50);
  assert.deepEqual(chunks.map((c) => c.length), [100, 100, 50]);
  assert.equal(buffer.totalPushed(), 250);
  assert.equal(buffer.totalFlushed(), 250);
  assert.equal(chunks.flat().join(','), Array.from({ length: 250 }, (_, i) => i).join(','));

  // Slow flush + fast producer: pending memory is capped and overflow is reported.
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const overflows: number[] = [];
  const slow = createChunkedCaptureBuffer<number>({
    chunkSize: 10,
    maxPending: 12,
    flush: async () => { await gate; },
    onOverflow: (n) => overflows.push(n)
  });
  const pendingPushes: Array<Promise<unknown>> = [];
  for (let i = 0; i < 30; i++) pendingPushes.push(slow.push(i));
  assert.ok(slow.pendingCount() <= 12, `pending ${slow.pendingCount()} exceeded the cap`);
  assert.ok(slow.totalDropped() > 0);
  assert.ok(overflows.length > 0);
  release();
  await Promise.all(pendingPushes);
  await slow.flushNow();
  assert.equal(slow.totalPushed(), 30);
});

test('storage health report exports DB version, quota, prefixes and corrupt keys (0547)', async () => {
  await idbSet('health:ok', { a: 1 });
  await idbSet('health:corrupt2', { __schemarick: 'schemarick-idb-envelope-v1', checksum: 1, compression: 'none', payload: 'nope' });
  const report = await idbStorageHealthReport();
  assert.equal(report.dbVersion, 2);
  const exported = JSON.parse(exportStorageHealthReport(report, { appVersion: '3.5.2', exportedAt: 0 }));
  assert.equal(exported.schema, 'schemarick-storage-health');
  assert.equal(exported.dbVersion, 2);
  assert.ok(exported.keyCount > 0);
  assert.ok(exported.corruptKeys.includes('health:corrupt2'));
  assert.ok(exported.prefixes.health >= 2);
  assert.equal(exported.appVersion, '3.5.2');
  assert.equal(exported.exportedAt, new Date(0).toISOString());
});

test('project deletion cascades to snapshots, thumbnails, captures and assets but not neighbors (0548)', async () => {
  const id = 'cascade-p1';
  for (const key of [`project:${id}`, `project:${id}:tmp`, `recovery:${id}:1`, `thumbnail:${id}`, `capture:${id}:csv`, `trash:${id}`]) {
    await idbSet(key, 'x');
  }
  await idbSet('project:cascade-p10', 'neighbor');
  await idbSetAsset('cascade-asset-1', new Uint8Array([1]));
  await idbSetAsset('cascade-asset-2', new Uint8Array([2]));
  const result = await deleteProjectDataCascade(id, { assetNames: ['cascade-asset-1'] });
  assert.deepEqual(result.deletedKeys, [`capture:${id}:csv`, `project:${id}`, `project:${id}:tmp`, `recovery:${id}:1`, `thumbnail:${id}`, `trash:${id}`].sort());
  assert.deepEqual(result.deletedAssets, ['cascade-asset-1']);
  assert.equal(await idbGet('project:cascade-p10'), 'neighbor');
  assert.ok((await idbListAssets()).includes('cascade-asset-2'));
  await idbDeleteByPrefix('project:cascade-p10');
});

test('UTF-8 emoji and CJK names round-trip identically through IndexedDB (0544)', async () => {
  const value = { name: '电路板 🔌 Rev-Δ', description: '日本語の説明 😀🚀 café', nested: ['Ω', '𝄞'] };
  assert.equal(await idbSet('unicode:项目🔌', value), true);
  assert.deepEqual(await idbGet('unicode:项目🔌'), value);
});

test('project index keeps Unicode names intact across save/load', () => {
  const map = new Map<string, string>();
  (globalThis as unknown as { localStorage: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void; removeItem: (k: string) => void } }).localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); }
  };
  try {
    const entry = createProjectEntry('电路板 🔌', 1, '{}');
    assert.equal(saveProjectsIndex([entry]), true);
    assert.deepEqual(loadProjectsIndex(), [entry]);
  } finally {
    (globalThis as unknown as { localStorage?: unknown }).localStorage = undefined;
  }
  closeIdbConnection();
});

test('backup timestamps feed the ITP prompt and restored project lists are validated', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => { map.set(k, v); }
  };
  assert.equal(readLastBackupAt(storage), null);
  assert.equal(recordBackupExported(storage, 12345), true);
  assert.equal(map.get(LAST_BACKUP_AT_KEY), '12345');
  assert.equal(readLastBackupAt(storage), 12345);
  assert.equal(readLastBackupAt(null), null);
  assert.equal(recordBackupExported(null), false);

  const good = createProjectEntry('Good 电路', 2, '{}');
  assert.deepEqual(filterValidProjects([good, { id: 'bad' }, null, 'x', 42]).map((p) => p.id), [good.id]);
  assert.deepEqual(filterValidProjects('not a list'), []);
});
