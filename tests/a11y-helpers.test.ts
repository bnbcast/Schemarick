import test from 'node:test';
import assert from 'node:assert/strict';
import { copyTextToClipboard, clampPanelWidth, resizePanelWidthByKey } from '../src/studio/helpers.ts';
import type { ClipboardTextarea } from '../src/studio/helpers.ts';

function fakeTextarea(log: string[]): ClipboardTextarea {
  return {
    value: '',
    style: { position: '', left: '', top: '', opacity: '' },
    setAttribute(name, value) { log.push(`attr:${name}=${value}`); },
    select() { log.push('select'); },
    remove() { log.push('remove'); }
  };
}

test('clipboard prefers the async API', async () => {
  const copied: string[] = [];
  const result = await copyTextToClipboard('hello', { writeText: async (text) => { copied.push(text); } });
  assert.equal(result, 'clipboard');
  assert.deepEqual(copied, ['hello']);
});

test('clipboard falls back to execCommand when the API is denied', async () => {
  const log: string[] = [];
  const ta = fakeTextarea(log);
  const result = await copyTextToClipboard('fallback text', {
    writeText: async () => { throw new Error('denied'); },
    execCommand: (cmd) => { log.push(`exec:${cmd}`); return true; },
    createTextarea: () => ta,
    appendToBody: () => log.push('append')
  });
  assert.equal(result, 'fallback');
  assert.equal(ta.value, 'fallback text');
  assert.deepEqual(log, ['attr:readonly=', 'append', 'select', 'exec:copy', 'remove']);
  assert.equal(ta.style.position, 'fixed');
});

test('clipboard reports failure when both paths fail', async () => {
  const result = await copyTextToClipboard('x', {
    writeText: async () => { throw new Error('denied'); },
    execCommand: () => false,
    createTextarea: () => fakeTextarea([]),
    appendToBody: () => {}
  });
  assert.equal(result, 'failed');
  /* A throwing fallback never leaks the textarea. */
  const removed: string[] = [];
  const ta = fakeTextarea(removed);
  const second = await copyTextToClipboard('x', {
    execCommand: () => { throw new Error('nope'); },
    createTextarea: () => ta,
    appendToBody: () => {}
  });
  assert.equal(second, 'failed');
  assert.deepEqual(removed, ['attr:readonly=', 'select', 'remove']);
});

test('panel width clamping keeps sane min/max bounds', () => {
  assert.equal(clampPanelWidth(100, 180, 420), 180);
  assert.equal(clampPanelWidth(900, 180, 420), 420);
  assert.equal(clampPanelWidth(300, 180, 420), 300);
  assert.equal(clampPanelWidth(Number.NaN, 180, 420, 240), 240);
  assert.equal(clampPanelWidth(Number.NaN, 180, 420), 180);
  assert.equal(clampPanelWidth(50, -10, 100), 50);
  /* Inverted bounds collapse to the minimum instead of producing NaN. */
  assert.equal(clampPanelWidth(50, 200, 100), 200);
});

test('keyboard resizing moves the divider toward the panel', () => {
  const left = { side: 'left' as const, min: 100, max: 400 };
  assert.equal(resizePanelWidthByKey(200, 'ArrowRight', left), 210);
  assert.equal(resizePanelWidthByKey(200, 'ArrowLeft', left), 190);
  assert.equal(resizePanelWidthByKey(105, 'ArrowLeft', left), 100);
  assert.equal(resizePanelWidthByKey(200, 'PageDown', left), 250);
  assert.equal(resizePanelWidthByKey(200, 'Home', left), 100);
  assert.equal(resizePanelWidthByKey(200, 'End', left), 400);

  const right = { side: 'right' as const, min: 100, max: 400 };
  assert.equal(resizePanelWidthByKey(200, 'ArrowLeft', right), 210);
  assert.equal(resizePanelWidthByKey(200, 'ArrowRight', right), 190);
  assert.equal(resizePanelWidthByKey(200, 'PageUp', right), 150);
  assert.equal(resizePanelWidthByKey(200, 'Tab', right), null);
});
