import test from 'node:test';
import assert from 'node:assert/strict';
import { HistoryManager } from '../src/studio/history.ts';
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
