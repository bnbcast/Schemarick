import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_MARKER_KEY,
  beginSession,
  endSession,
  parseSessionMarker,
  readSessionMarker,
  shouldOfferCrashRecovery,
  writeSessionMarker
} from '../src/studio/session-guard.ts';

class MemoryStorage {
  private map = new Map<string, string>();
  throwOnWrite = false;
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string): void { if (this.throwOnWrite) throw new Error('quota'); this.map.set(k, v); }
  removeItem(k: string): void { this.map.delete(k); }
}

test('parseSessionMarker rejects malformed or impossible markers', () => {
  assert.equal(parseSessionMarker(null), null);
  assert.equal(parseSessionMarker('not json'), null);
  assert.equal(parseSessionMarker('{"id":"a"}'), null);
  assert.equal(parseSessionMarker('{"id":"a","startedAt":0,"clean":false}'), null);
  assert.equal(parseSessionMarker('{"id":"a","startedAt":1,"clean":"no"}'), null);
  assert.deepEqual(parseSessionMarker('{"id":"a","startedAt":1,"clean":true}'), { id: 'a', startedAt: 1, clean: true });
});

test('beginSession reports a crash only after an unclean previous session', () => {
  const store = new MemoryStorage();
  const first = beginSession(store, 'tab-1', 1000);
  assert.equal(first.crashed, false);
  assert.deepEqual(readSessionMarker(store), { id: 'tab-1', startedAt: 1000, clean: false });

  // Simulated crash: no endSession before the next launch.
  const second = beginSession(store, 'tab-2', 2000);
  assert.equal(second.crashed, true);
  assert.equal(second.previous?.id, 'tab-1');

  endSession(store, 'tab-2', 3000);
  const third = beginSession(store, 'tab-3', 4000);
  assert.equal(third.crashed, false);
});

test('endSession never clears a marker owned by another tab', () => {
  const store = new MemoryStorage();
  beginSession(store, 'owner-tab', 1000);
  assert.equal(endSession(store, 'other-tab', 2000), false);
  assert.equal(readSessionMarker(store)?.clean, false);
  assert.equal(shouldOfferCrashRecovery(readSessionMarker(store)), true);
});

test('storage failures degrade safely instead of throwing', () => {
  const store = new MemoryStorage();
  store.throwOnWrite = true;
  assert.equal(writeSessionMarker(store, { id: 'x', startedAt: 1, clean: false }), false);
  assert.equal(readSessionMarker(store), null);
  assert.doesNotThrow(() => endSession(store, 'x'));
  assert.equal(readSessionMarker(undefined), null);
  assert.equal(writeSessionMarker(null, { id: 'x', startedAt: 1, clean: true }), false);
  assert.equal(shouldOfferCrashRecovery(null), false);
});

test('the marker key is stable and namespaced', () => {
  assert.equal(SESSION_MARKER_KEY, 'schemarick:session-marker');
});
