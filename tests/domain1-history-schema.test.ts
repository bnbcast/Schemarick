import test from 'node:test';
import assert from 'node:assert/strict';
import { HistoryManager, LinkedHistory, snapshotsEqual, pushHistory, popUndo, popRedo } from '../src/studio/history.ts';
import {
  migrateProjectDocument, serializeProjectDocument, parseProjectDocument, roundTripProjectDocument,
  projectRevision, withProjectRevision, bumpProjectRevision, checkProjectRevision, assertProjectRevision,
  ProjectRevisionSession, KNOWN_PROJECT_FIELDS
} from '../src/studio/project-schema.ts';

/* -------------------------- Immutable snapshots -------------------------- */

test('HistoryManager: snapshots are structural copies, later mutation cannot corrupt undo', () => {
  const h = new HistoryManager<{ n: number; nested: { v: number } }>(10, 0);
  const live = { n: 1, nested: { v: 1 } };
  h.push(live);
  live.n = 99;
  live.nested.v = 99;
  const restored = h.undo({ n: 2, nested: { v: 2 } });
  assert.deepEqual(restored, { n: 1, nested: { v: 1 } });
  // The value handed back is a copy too: mutating it does not touch redo.
  restored!.n = -1;
  assert.deepEqual(h.redo({ n: 3, nested: { v: 3 } }), { n: 2, nested: { v: 2 } });
});

test('pushHistory/popUndo/popRedo clone at the boundary by default', () => {
  const undo: Array<{ n: number }> = [];
  const redo: Array<{ n: number }> = [];
  const live = { n: 1 };
  pushHistory(undo, redo, live, 10, 0);
  live.n = 99;
  assert.deepEqual(undo[0], { n: 1 });
  const current = { n: 2 };
  const restored = popUndo(undo, redo, current);
  assert.deepEqual(restored, { n: 1 });
  current.n = 99;
  assert.deepEqual(redo[0], { n: 2 });
  const redone = popRedo(undo, redo, { n: 1 });
  assert.deepEqual(redone, { n: 2 });
  assert.equal(undo.length, 1);
});

test('snapshotsEqual: deep comparison independent of key order', () => {
  assert.equal(snapshotsEqual({ a: 1, b: [2, { c: 3 }] }, { b: [2, { c: 3 }], a: 1 }), true);
  assert.equal(snapshotsEqual({ a: 1 }, { a: 2 }), false);
  assert.equal(snapshotsEqual([1, 2], [1, 2, 3]), false);
  assert.equal(snapshotsEqual(NaN, NaN), true);
  assert.equal(snapshotsEqual(null, null), true);
});

/* --------------------------- Atomic transactions --------------------------- */

test('HistoryManager.transaction: exactly one entry per mutating action', () => {
  const h = new HistoryManager<{ n: number }>(10, 0);
  const result = h.transaction({ n: 0 }, (draft) => ({ ...draft, n: draft.n + 1 }));
  assert.deepEqual(result, { value: { n: 1 }, pushed: true });
  assert.equal(h.undoCount, 1);
  assert.deepEqual(h.undo({ n: 1 }), { n: 0 });
});

test('HistoryManager.transaction: nested calls fold into the outer entry', () => {
  const h = new HistoryManager<{ n: number }>(10, 0);
  const outer = h.transaction({ n: 0 }, (draft) => {
    const inner = h.transaction({ ...draft, n: 1 }, (innerDraft) => ({ ...innerDraft, n: innerDraft.n + 1 }));
    assert.equal(inner.pushed, false);
    return inner.value;
  });
  assert.equal(outer.pushed, true);
  assert.equal(h.undoCount, 1);
  assert.deepEqual(h.undo({ n: 2 }), { n: 0 });
});

test('HistoryManager.transaction: no-op and throwing actions record nothing', () => {
  const h = new HistoryManager<{ n: number }>(10, 0);
  assert.deepEqual(h.transaction({ n: 1 }, (draft) => ({ ...draft })), { value: { n: 1 }, pushed: false });
  assert.throws(() => h.transaction({ n: 1 }, () => { throw new Error('action failed'); }), /action failed/);
  assert.equal(h.undoCount, 0);
  assert.equal(h.gestureActive, false);
});

/* ----------------------------- Linked views ----------------------------- */

test('LinkedHistory: one entry restores Breadboard, Schematic and PCB together', () => {
  const h = new LinkedHistory<{ rev: number }>(['breadboard', 'schematic', 'pcb'], 10, 0);
  const start = { breadboard: { rev: 0 }, schematic: { rev: 0 }, pcb: { rev: 0 } };
  // Entries store the state *before* each mutation (same contract as HistoryManager.push).
  h.commit(start);
  h.commit({ breadboard: { rev: 0 }, schematic: { rev: 1 }, pcb: { rev: 0 } });
  assert.equal(h.stats().undoEntries, 2);
  const restored = h.undo({ breadboard: { rev: 1 }, schematic: { rev: 2 }, pcb: { rev: 1 } });
  assert.deepEqual(restored, { breadboard: { rev: 0 }, schematic: { rev: 1 }, pcb: { rev: 0 } });
  const redone = h.redo(restored!);
  assert.deepEqual(redone, { breadboard: { rev: 1 }, schematic: { rev: 2 }, pcb: { rev: 1 } });
  assert.throws(() => h.commit({ breadboard: start.breadboard }), /missing view/);
  assert.deepEqual(h.validate(), []);
});

test('LinkedHistory: gesture spanning views coalesces to one entry', () => {
  const h = new LinkedHistory<number>(['bb', 'sch', 'pcb'], 10, 0);
  h.beginGesture({ bb: 0, sch: 0, pcb: 0 });
  for (let i = 1; i <= 100; i++) {
    // intermediate frames do not touch the stack
  }
  assert.equal(h.commitGesture({ bb: 100, sch: 100, pcb: 100 }), true);
  assert.equal(h.stats().undoEntries, 1);
  assert.deepEqual(h.cancelGesture(), null);
});

/* ---------------------------- Project schema ---------------------------- */

test('Project schema: save/load round-trip preserves unknown future fields', () => {
  const doc = {
    schema: 'schemarick/circuit',
    version: 2,
    instances: [{ id: 'i1', slug: 'uno' }],
    wires: [],
    vendorExt: { keep: true, nested: [{ deep: 1 }] },
    futureFeature: 'enabled'
  };
  const result = roundTripProjectDocument(doc);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.preserved, ['futureFeature', 'vendorExt']);
  assert.deepEqual(result.document.vendorExt, { keep: true, nested: [{ deep: 1 }] });
  assert.equal(result.document.futureFeature, 'enabled');
  const text = result.text ?? '';
  assert.ok(text.indexOf('"schema"') < text.indexOf('"vendorExt"'), 'known fields serialize first');
});

test('Project schema: v1 migration keeps unknown fields and revisions', () => {
  const v1 = {
    schema: 'schemarick/circuit',
    version: 1,
    revision: 5,
    instances: [{ k: 'U1', slug: 'uno' }],
    code: 'void setup() {}',
    vendorExt: { preserved: true }
  };
  const result = migrateProjectDocument(v1);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.document.version, 2);
  assert.equal(result.document.revision, 5);
  assert.deepEqual(result.document.vendorExt, { preserved: true });
});

test('Project schema: serialization is deterministic and invalid JSON is rejected', () => {
  const doc = { version: 2, instances: [], b: 2, a: 1 };
  assert.equal(serializeProjectDocument(doc), serializeProjectDocument({ a: 1, b: 2, instances: [], version: 2 }));
  const bad = parseProjectDocument('{ not json');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.error, /invalid JSON/);
  assert.equal(KNOWN_PROJECT_FIELDS.includes('instances'), true);
});

test('Project revisions: monotonic bump, conflict detection and typed messages', () => {
  const doc = { version: 2, instances: [] };
  assert.equal(projectRevision(doc), 0);
  const bumped = bumpProjectRevision(doc, { writerId: 'tab-1' });
  assert.equal(projectRevision(bumped), 1);
  assert.equal(bumped.writerId, 'tab-1');
  assert.deepEqual(checkProjectRevision(bumped, 1), { ok: true, expected: 1, actual: 1 });

  const stale = checkProjectRevision(bumped, 0);
  assert.equal(stale.ok, false);
  if (!stale.ok) {
    assert.equal(stale.code, 'stale-write');
    assert.match(stale.message, /changed elsewhere/);
  }
  const future = checkProjectRevision(doc, 2);
  assert.equal(future.ok, false);
  if (!future.ok) {
    assert.equal(future.code, 'future-write');
    assert.match(future.message, /refusing to overwrite/);
  }
  const invalid = checkProjectRevision(doc, -1);
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.code, 'invalid-revision');

  assert.throws(() => assertProjectRevision(bumped, 0), /changed elsewhere/);
  assert.doesNotThrow(() => assertProjectRevision(bumped, 1));
  assert.throws(() => withProjectRevision(doc, -1), /Invalid project revision/);
  assert.deepEqual(withProjectRevision(doc, 7), { version: 2, instances: [], revision: 7 });
});

test('ProjectRevisionSession: commits bump once, stale commits leave the document untouched', () => {
  const session = new ProjectRevisionSession(
    { version: 2, instances: [], revision: 3 },
    { writerId: 'tab-7', now: () => new Date('2026-01-02T03:04:05.000Z') }
  );
  assert.equal(session.revision, 3);
  const committed = session.commit((current) => ({ ...current, code: 'v1' }), 3);
  assert.equal(committed.revision, 4);
  assert.equal(committed.writerId, 'tab-7');
  assert.equal(committed.updatedAt, '2026-01-02T03:04:05.000Z');
  assert.throws(() => session.commit((current) => ({ ...current, code: 'stale' }), 3), /changed elsewhere/);
  assert.equal(session.document.code, 'v1');
  assert.equal(session.revision, 4);

  const stale = session.tryCommit((current) => current, 0);
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.error.code, 'stale-write');
  const future = session.tryCommit((current) => current, 99);
  assert.equal(future.ok, false);
  if (!future.ok) assert.equal(future.error.code, 'future-write');
  const succeeded = session.tryCommit((current) => ({ ...current, code: 'v2' }), 4);
  assert.equal(succeeded.ok, true);
  if (succeeded.ok) assert.equal(succeeded.value.revision, 5);

  assert.equal(session.acceptRemote({ instances: [], revision: 5 }), false, 'equal revision is not newer');
  assert.equal(session.acceptRemote({ instances: [], revision: 6, remote: true }), true);
  assert.equal(session.revision, 6);
  assert.equal(session.document.remote, true);
});
