/* Domain 18: collaboration reconnect/backoff chaos coverage for 0867
 * (complements the idb-store concurrency tests in domain18-idb.test.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReconnectSchedule,
  computeReconnectDelay,
  describeConnectionState
} from '../src/studio/collab-presence.ts';
import { CollabSignalingGuard } from '../src/studio/collab-tools.ts';
import { rng } from './domain18-helpers.ts';

test('0867: reconnect backoff grows exponentially, stays capped and tolerates junk attempts', () => {
  const schedule = buildReconnectSchedule(12, { baseMs: 500, maxMs: 30_000, jitterRatio: 0, random: () => 0.5 });
  assert.deepEqual(schedule.slice(0, 7), [500, 1000, 2000, 4000, 8000, 16000, 30000]);
  for (const delay of schedule) assert.ok(delay >= 0 && delay <= 30_000);
  for (const attempt of [-5, 0, 1, 2, 3, 100, Number.NaN, Number.POSITIVE_INFINITY]) {
    const delay = computeReconnectDelay(attempt, { baseMs: 100, maxMs: 5000, random: () => 0.5 });
    assert.ok(Number.isFinite(delay) && delay >= 0 && delay <= 5000, `attempt ${attempt} -> ${delay}`);
  }
  // Jitter is symmetric and bounded around the raw delay (raw = 16,000 ms at attempt 4).
  const r = rng(0x0c011ab);
  for (let i = 0; i < 100; i++) {
    const random = r();
    const delay = computeReconnectDelay(4, { baseMs: 1000, jitterRatio: 0.5, maxMs: 60_000, random: () => random });
    assert.ok(delay >= 8000 - 1 && delay <= 24_000 + 1, `jittered delay ${delay} out of bounds`);
  }
});

test('0867: offline/conflict/read-only states are unambiguous while reconnecting', () => {
  const offline = describeConnectionState({ connected: false, pendingOps: 3, conflicts: 0, role: 'editor' });
  assert.equal(offline.mode, 'offline');
  assert.match(offline.label, /queued 3 edits/);
  assert.equal(offline.canEdit, true);
  const conflict = describeConnectionState({ connected: true, pendingOps: 0, conflicts: 2, role: 'editor' });
  assert.equal(conflict.mode, 'conflict');
  assert.match(conflict.label, /2/);
  const readOnly = describeConnectionState({ connected: true, pendingOps: 0, conflicts: 3, role: 'viewer' });
  assert.equal(readOnly.mode, 'read-only', 'read-only wins over conflict for viewers');
  assert.equal(readOnly.canEdit, false);
  const synced = describeConnectionState({ connected: true, pendingOps: 0, conflicts: 0, role: 'owner' });
  assert.equal(synced.mode, 'synced');
});

test('0867: signaling guard rejects hostile messages and rate-limits a reconnecting peer', () => {
  let now = 1000;
  const guard = new CollabSignalingGuard({
    allowedOrigins: ['https://schemarick.app'],
    sessionToken: '0123456789abcdef',
    maxMessagesPerWindow: 3,
    windowMs: 1000,
    now: () => now
  });
  const signal = (seq: number, peerId = 'peer-1') => ({
    type: 'presence', roomId: 'room-1', peerId, seq, payload: { x: 1, y: 2 }
  });
  const meta = { origin: 'https://schemarick.app', token: '0123456789abcdef' };
  assert.equal(guard.accept(signal(1), meta).seq, 1);
  assert.throws(() => guard.accept(signal(2), { ...meta, token: 'wrong-token-0000' }), /session token/);
  assert.throws(() => guard.accept(signal(2), { ...meta, origin: 'https://evil.test' }), /untrusted origin/);
  assert.throws(() => guard.accept({ ...signal(2), seq: -1 }, meta), /sequence/);
  assert.throws(() => guard.accept({ ...signal(2), type: 'nope' }, meta), /unsupported type/);
  assert.throws(() => guard.accept({ ...signal(2), payload: { big: 'x'.repeat(70_000) } }, meta), /exceeds/);
  guard.accept(signal(2), meta);
  guard.accept(signal(3), meta);
  assert.throws(() => guard.accept(signal(4), meta), /Rate limit exceeded/);
  now += 2000; // window slides
  assert.equal(guard.accept(signal(5), meta).seq, 5, 'a reconnecting peer is accepted after the window');
  assert.throws(() => new CollabSignalingGuard({ allowedOrigins: [], sessionToken: '0123456789abcdef' }), /origin/);
  assert.throws(() => new CollabSignalingGuard({ allowedOrigins: ['https://schemarick.app'], sessionToken: 'short' }), /session token/);
});
