/* Regression tests for the noUncheckedIndexedAccess hardening pass (item 0052).
 * Each case covers a previously-throwing or undefined-propagating edge case that
 * now has an explicit guard. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLintFix } from '../src/studio/lint-helper.ts';
import { UndoTree } from '../src/studio/collab-tools.ts';
import { swapIcGatePins } from '../src/studio/pcb-ui-helpers.ts';

test('0052 computeLintFix appends to setup() even when the setup line has no opening brace', () => {
  const result = computeLintFix('void setup()\n', { line: 1, col: 1, kind: 'warn', message: 'x', fix: { type: 'pinMode', pin: '13' } });
  assert.ok(result);
  assert.match(result.code, /pinMode\(13, OUTPUT\);/);
});

test('0052 UndoTree redo at an empty branch keeps the cursor instead of reading an undefined node', () => {
  const tree = new UndoTree('initial');
  assert.equal(tree.current(), 'initial');
  assert.equal(tree.redo(), 'initial');
  assert.equal(tree.undo(), 'initial');
  tree.push('second');
  assert.equal(tree.current(), 'second');
  assert.equal(tree.undo(), 'initial');
  assert.equal(tree.redo(), 'second');
});

test('0052 swapIcGatePins leaves the map untouched when either pin is unknown', () => {
  assert.deepEqual(swapIcGatePins({ '1': 'A+', '2': 'A-' }, ['1'], ['2']), { '1': 'A-', '2': 'A+' });
  assert.deepEqual(swapIcGatePins({ '1': 'A+' }, ['1'], ['9']), { '1': 'A+' });
});
