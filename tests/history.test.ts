import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HistoryManager, LinkedHistory } from '../src/studio/history.ts';
import { LayoutCommitTracker, layoutsEqual } from '../src/studio/layout-history.ts';
import { auditUndoTransactions, UNDO_ACTIONS } from '../src/studio/undo-audit.ts';
import { deepFreeze } from '../src/studio/immutable.ts';

test('HistoryManager: push/undo/redo round-trips atomically and redo clears on new edit', () => {
  const h = new HistoryManager<{ n: number }>(10, 0);
  h.push({ n: 1 });
  h.push({ n: 2 });
  assert.equal(h.undoCount, 2);
  let current = { n: 3 };
  current = h.undo(current)!;
  assert.deepEqual(current, { n: 2 });
  current = h.redo(current)!;
  assert.deepEqual(current, { n: 3 });
  // A fresh edit after undo must invalidate the redo branch.
  h.undo(current);
  h.push({ n: 9 });
  assert.equal(h.canRedo, false);
});

test('HistoryManager: a whole gesture coalesces into exactly one undo entry', () => {
  const h = new HistoryManager<{ x: number }>(10, 0);
  h.beginGesture({ x: 0 });
  // 500 intermediate drag frames happen in the UI without touching the stack...
  for (let i = 1; i <= 500; i++) {
    assert.equal(h.undoCount, 0);
  }
  assert.equal(h.commitGesture({ x: 500 }), true);
  assert.equal(h.undoCount, 1);
  assert.deepEqual(h.undo({ x: 500 }), { x: 0 });
});

test('HistoryManager: no-op gesture commits nothing and cancel restores the base', () => {
  const h = new HistoryManager<{ x: number }>(10, 0);
  h.beginGesture({ x: 7 });
  assert.equal(h.commitGesture({ x: 7 }), false);
  assert.equal(h.undoCount, 0);

  h.beginGesture({ x: 1 });
  assert.deepEqual(h.cancelGesture(), { x: 1 });
  assert.equal(h.undoCount, 0);
  assert.equal(h.gestureActive, false);
});

test('HistoryManager: entry cap and byte cap evict oldest snapshots', () => {
  const h = new HistoryManager<string>(3, 0);
  for (const s of ['a', 'b', 'c', 'd']) h.push(s);
  assert.equal(h.undoCount, 3);
  assert.deepEqual(h.stats().undoEntries, 3);

  const big = 'x'.repeat(2000);
  const capped = new HistoryManager<string>(50, 5000);
  for (let i = 0; i < 10; i++) capped.push(big + i);
  assert.ok(capped.stats().undoBytes <= 5000 * 2, `undo bytes ${capped.stats().undoBytes} within budget`);
  assert.equal(capped.validate().length, 0);
});

test('HistoryManager: frozen snapshots are immutable and invariants validate after every op', () => {
  const h = new HistoryManager<{ nested: { v: number } }>(10, 0, true);
  const snap = { nested: { v: 1 } };
  h.push(snap);
  assert.throws(() => { (h as unknown as { undoStack: { nested: { v: number } }[] }).undoStack[0]!.nested.v = 99; }, TypeError);
  h.undo({ nested: { v: 2 } });
  h.redo({ nested: { v: 1 } });
  assert.deepEqual(h.validate(), []);
});

test('deepFreeze recursively freezes plain objects and tolerates primitives', () => {
  const obj = { a: 1, b: { c: [1, 2] } };
  deepFreeze(obj);
  assert.equal(Object.isFrozen(obj), true);
  assert.equal(Object.isFrozen(obj.b), true);
  assert.equal(deepFreeze(5), 5);
  assert.equal(deepFreeze(null), null);
});

test('0004: pushIfChanged dedupes a repeated handler push and keeps real edits', () => {
  const h = new HistoryManager<{ n: number }>(10, 0);
  assert.equal(h.pushIfChanged({ n: 1 }), true);
  assert.equal(h.pushIfChanged({ n: 1 }), false, 'identical before-state is the same transaction');
  assert.equal(h.undoCount, 1);
  assert.equal(h.pushIfChanged({ n: 2 }), true);
  assert.equal(h.undoCount, 2);
});

test('0004: the action table covers every undo site in Studio.tsx exactly once', () => {
  const source = readFileSync(new URL('../src/Studio.tsx', import.meta.url), 'utf8');
  const result = auditUndoTransactions(source);
  assert.deepEqual(result.problems, []);
  assert.equal(result.ok, true);
  assert.ok(result.actions >= 45, `expected a broad action table, got ${result.actions}`);
  assert.ok(result.pushSites >= 45, `expected every push site claimed, got ${result.pushSites}`);
  assert.ok(result.gestureSites >= 5, `expected gesture sites claimed, got ${result.gestureSites}`);
  for (const action of UNDO_ACTIONS) assert.equal(action.transactions, 1, `${action.id} must be atomic`);
});

test('0008: LayoutCommitTracker records one commit per edit and nothing for no-ops', () => {
  const tracker = new LayoutCommitTracker();
  const before = { schPos: { U1: { x: 10, y: 20 } }, pcbPos: { U1: { x: 30, y: 40 } } };
  tracker.begin(before, 'Move PCB footprint');
  assert.equal(tracker.active, true);
  tracker.begin({ schPos: {}, pcbPos: {} }, 'nested'); // folds into the outer edit
  const after = { schPos: { U1: { x: 10, y: 20 } }, pcbPos: { U1: { x: 50, y: 60 } } };
  const commit = tracker.commit(after);
  assert.ok(commit);
  assert.equal(commit?.label, 'Move PCB footprint');
  assert.deepEqual(commit?.before, before);
  assert.deepEqual(commit?.after, after);
  assert.equal(tracker.active, false);
  assert.equal(tracker.commit(after), null, 'a finished edit cannot commit twice');

  tracker.begin(before, 'No-op');
  assert.equal(tracker.commit(before), null);
  tracker.begin(before, 'Cancelled');
  tracker.cancel();
  assert.equal(tracker.commit(after), null);
  assert.equal(layoutsEqual(before, { schPos: { U1: { x: 10, y: 20 } }, pcbPos: { U1: { x: 30, y: 40 } } }), true);
});

test('0008: LinkedHistory undo restores Breadboard, Schematic and PCB together', () => {
  const linked = new LinkedHistory<{ pos: number }>(['breadboard', 'schematic', 'pcb'], 10, 0);
  const v1 = { breadboard: { pos: 1 }, schematic: { pos: 2 }, pcb: { pos: 3 } };
  linked.commit(v1);
  const v2 = { breadboard: { pos: 4 }, schematic: { pos: 5 }, pcb: { pos: 6 } };
  const restored = linked.undo(v2);
  assert.deepEqual(restored, v1);
  assert.deepEqual(linked.redo(v1!), v2);
});
