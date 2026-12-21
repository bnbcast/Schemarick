/* 0789: HistoryManager carries optional action labels for descriptive Undo/Redo tooltips.
 * Labels are purely additive metadata; snapshots and their semantics are unchanged. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HistoryManager } from '../src/studio/history.ts';

test('0789: labels travel with undo and redo entries', () => {
  const h = new HistoryManager<{ n: number }>(10, 0);
  h.push({ n: 1 }, 'Add R1');
  h.push({ n: 2 }, 'Move R1');
  assert.equal(h.undoLabel, 'Move R1');
  assert.equal(h.redoLabel, null);

  let current = { n: 3 };
  current = h.undo(current)!;
  assert.deepEqual(current, { n: 2 });
  assert.equal(h.undoLabel, 'Add R1');
  assert.equal(h.redoLabel, 'Move R1');

  current = h.redo(current)!;
  assert.deepEqual(current, { n: 3 });
  assert.equal(h.undoLabel, 'Move R1');
  assert.equal(h.redoLabel, null);
});

test('0789: labels stay optional and backward compatible', () => {
  const h = new HistoryManager<number>(10, 0);
  h.push(1);
  h.push(2, 'Second');
  assert.equal(h.undoLabel, 'Second');
  let current = 3;
  current = h.undo(current)!;
  assert.equal(current, 2);
  assert.equal(h.undoLabel, null, 'unlabelled entry reports null, not an empty string');
  current = h.undo(current)!;
  assert.equal(current, 1);
  assert.equal(h.redoLabel, null, 'undoing an unlabelled entry leaves no redo label');
  current = h.redo(current)!;
  current = h.redo(current)!;
  assert.equal(current, 3);
});

test('0789: duplicate pushes keep the first label for the same transaction', () => {
  const h = new HistoryManager<{ v: string }>(10, 0);
  assert.equal(h.pushIfChanged({ v: 'a' }, 'Rotate R1'), true);
  assert.equal(h.pushIfChanged({ v: 'a' }, 'Duplicate R1'), false);
  assert.equal(h.undoCount, 1);
  assert.equal(h.undoLabel, 'Rotate R1');
});

test('0789: a gesture records one labelled entry and can be relabelled', () => {
  const h = new HistoryManager<{ x: number }>(10, 0);
  h.beginGesture({ x: 0 }, 'Move R4');
  assert.equal(h.gestureActive, true);
  h.labelGesture('Move R4 to the right');
  assert.equal(h.commitGesture({ x: 50 }), true);
  assert.equal(h.undoLabel, 'Move R4 to the right');
  assert.deepEqual(h.undo({ x: 50 }), { x: 0 });
  assert.equal(h.redoLabel, 'Move R4 to the right');
});

test('0789: labelLastUndo relabels the newest entry only', () => {
  const h = new HistoryManager<number>(10, 0);
  h.push(1);
  h.push(2);
  h.labelLastUndo('Delete C3');
  assert.equal(h.undoLabel, 'Delete C3');
  h.undo(3);
  assert.equal(h.undoLabel, null);
});

test('0789: labels survive entry-cap eviction without desynchronising the stack', () => {
  const h = new HistoryManager<number>(3, 0);
  for (let i = 0; i < 6; i++) h.push(i, 'Edit ' + i);
  assert.equal(h.undoCount, 3);
  assert.equal(h.undoLabel, 'Edit 5');
  let current = 99;
  current = h.undo(current)!;
  assert.equal(current, 5);
  assert.equal(h.undoLabel, 'Edit 4');
  assert.deepEqual(h.validate(), []);
});

test('0789: no-op gesture still commits nothing when relabelled', () => {
  const h = new HistoryManager<{ x: number }>(10, 0);
  h.beginGesture({ x: 7 });
  h.labelGesture('Move R2');
  assert.equal(h.commitGesture({ x: 7 }), false);
  assert.equal(h.undoCount, 0);
  assert.equal(h.undoLabel, null);
});
