import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPopupPosition, clampContextMenu, menuIndexForKey, typeaheadMatch } from '../src/studio/a11y-popup.ts';

const viewport = { width: 1000, height: 800 };

test('popup flips above when there is no room below', () => {
  const result = clampPopupPosition({ left: 400, top: 700, width: 100, height: 20 }, { width: 200, height: 100 }, viewport);
  assert.equal(result.placement, 'top');
  assert.equal(result.top, 594);
  assert.equal(result.left, 350);
});

test('popup stays below and clamps to the viewport edges', () => {
  const below = clampPopupPosition({ left: 10, top: 10, width: 20, height: 20 }, { width: 200, height: 80 }, viewport);
  assert.equal(below.placement, 'bottom');
  assert.equal(below.left, 8);
  assert.equal(below.top, 36);

  const right = clampPopupPosition({ left: 900, top: 100, width: 50, height: 20 }, { width: 200, height: 80 }, viewport);
  assert.equal(right.left, 792);
});

test('oversized popups are capped to the padded viewport', () => {
  const result = clampPopupPosition({ left: 500, top: 400, width: 10, height: 10 }, { width: 5000, height: 5000 }, viewport, { padding: 12 });
  assert.equal(result.maxWidth, 976);
  assert.equal(result.maxHeight, 776);
  assert.ok(result.left >= 12 && result.left <= 1000 - 976 - 12);
  assert.ok(result.top >= 12 && result.top <= 800 - 776 - 12);
});

test('side placement flips when it would overflow', () => {
  const result = clampPopupPosition({ left: 950, top: 300, width: 40, height: 20 }, { width: 120, height: 60 }, viewport, { preferred: 'right' });
  assert.equal(result.placement, 'left');
  assert.equal(result.left, 824);
});

test('context menus clamp inside the viewport', () => {
  assert.deepEqual(clampContextMenu(500, 400, { width: 200, height: 150 }, viewport), { left: 500, top: 400 });
  assert.deepEqual(clampContextMenu(995, 795, { width: 200, height: 150 }, viewport), { left: 794, top: 644 });
  assert.deepEqual(clampContextMenu(-20, -20, { width: 200, height: 150 }, viewport), { left: 6, top: 6 });
});

test('menu navigation wraps and honors Home/End and pages', () => {
  assert.equal(menuIndexForKey(0, 5, 'ArrowDown'), 1);
  assert.equal(menuIndexForKey(4, 5, 'ArrowDown'), 0);
  assert.equal(menuIndexForKey(0, 5, 'ArrowUp'), 4);
  assert.equal(menuIndexForKey(4, 5, 'ArrowDown', { wrap: false }), 4);
  assert.equal(menuIndexForKey(0, 5, 'ArrowUp', { wrap: false }), 0);
  assert.equal(menuIndexForKey(3, 5, 'Home'), 0);
  assert.equal(menuIndexForKey(0, 5, 'End'), 4);
  assert.equal(menuIndexForKey(0, 10, 'PageDown', { pageSize: 3 }), 3);
  assert.equal(menuIndexForKey(1, 10, 'PageUp', { pageSize: 3 }), 8);
  assert.equal(menuIndexForKey(1, 10, 'PageUp', { pageSize: 3, wrap: false }), 0);
  assert.equal(menuIndexForKey(0, 5, 'Tab'), null);
  assert.equal(menuIndexForKey(0, 0, 'ArrowDown'), null);
});

test('typeahead matches case-insensitive prefixes from the current index', () => {
  const items = ['Apple', 'Banana', 'Apricot'];
  assert.equal(typeaheadMatch(items, 'ap'), 0);
  assert.equal(typeaheadMatch(items, 'ap', 1), 2);
  assert.equal(typeaheadMatch(items, 'ba'), 1);
  assert.equal(typeaheadMatch(items, 'zz'), -1);
  assert.equal(typeaheadMatch([], 'a'), -1);
});
