import test from 'node:test';
import assert from 'node:assert/strict';
import { tabTargetIndex, firstFocusableIndex, BodyScrollLock } from '../src/studio/a11y-dialog.ts';

test('tab cycling wraps in both directions', () => {
  assert.equal(tabTargetIndex(0, 4, false), 1);
  assert.equal(tabTargetIndex(3, 4, false), 0);
  assert.equal(tabTargetIndex(0, 4, true), 3);
  assert.equal(tabTargetIndex(2, 4, true), 1);
  assert.equal(tabTargetIndex(-1, 4, false), 0);
  assert.equal(tabTargetIndex(-1, 4, true), 3);
  assert.equal(tabTargetIndex(0, 0, false), -1);
});

test('first focusable skips disabled, hidden and tabindex=-1 entries', () => {
  assert.equal(firstFocusableIndex([{ disabled: true }, { hidden: true }, { tabIndex: -1 }, { tabIndex: 0 }]), 3);
  assert.equal(firstFocusableIndex([{ tabIndex: 0 }]), 0);
  assert.equal(firstFocusableIndex([]), -1);
});

test('body scroll lock is reference counted and restores original styles', () => {
  const body = { style: { overflow: 'auto', paddingRight: '4px' } };
  const lock = new BodyScrollLock(body, { viewportWidth: 1020, documentWidth: 1000 });
  assert.equal(lock.locked, false);

  const releaseFirst = lock.lock();
  assert.equal(lock.locked, true);
  assert.equal(lock.depth, 1);
  assert.equal(body.style.overflow, 'hidden');
  assert.equal(body.style.paddingRight, '20px');

  const releaseSecond = lock.lock();
  assert.equal(lock.depth, 2);
  releaseFirst();
  assert.equal(lock.depth, 1);
  assert.equal(body.style.overflow, 'hidden', 'still locked by the second dialog');

  releaseFirst();
  assert.equal(lock.depth, 1, 'double release is a no-op');

  releaseSecond();
  assert.equal(lock.locked, false);
  assert.equal(body.style.overflow, 'auto');
  assert.equal(body.style.paddingRight, '4px');
});

test('scroll lock leaves padding alone when there is no scrollbar', () => {
  const body = { style: { overflow: 'scroll', paddingRight: '' } };
  const lock = new BodyScrollLock(body, { viewportWidth: 1000, documentWidth: 1000 });
  const release = lock.lock();
  assert.equal(body.style.paddingRight, '');
  release();
  assert.equal(body.style.overflow, 'scroll');
});
