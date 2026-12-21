import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CursorThrottle,
  EchoLoopGuard,
  LocalOnlyUndoStack,
  PresenceRegistry,
  RegionLockManager,
  SimulationLockManager,
  SyncMetricsCollector,
  CollaborationSessionRegistry,
  applyPermissionChange,
  buildReconnectSchedule,
  computeReconnectDelay,
  describeConnectionState,
  regionsOverlap,
  resolveCollabMode
} from '../src/studio/collab-presence.ts';
import {
  canMutateThroughShareLink,
  enforceShareLinkPermission,
  resolveShareLinkAccess
} from '../src/studio/collab-extras.ts';

/* --------------------- 0657 reconnect backoff + jitter --------------------- */

test('0657 reconnect backoff grows exponentially, is jittered, and capped', () => {
  const noJitter = { baseMs: 500, maxMs: 3000, jitterRatio: 0, random: () => 0.5 };
  assert.deepEqual(buildReconnectSchedule(5, noJitter), [500, 1000, 2000, 3000, 3000]);
  assert.equal(computeReconnectDelay(-3, noJitter), 500);

  const low = computeReconnectDelay(3, { baseMs: 500, jitterRatio: 0.3, random: () => 0 });
  const mid = computeReconnectDelay(3, { baseMs: 500, jitterRatio: 0.3, random: () => 0.5 });
  const high = computeReconnectDelay(3, { baseMs: 500, jitterRatio: 0.3, random: () => 1 });
  assert.ok(low < mid && mid < high);
  assert.ok(high <= 4000 * 1.3);
  assert.ok(computeReconnectDelay(50, { baseMs: 500, maxMs: 30_000 }) <= 30_000);
});

/* --------------------- 0658 connection state display --------------------- */

test('0658 connection state labels are unambiguous for every mode', () => {
  assert.equal(describeConnectionState({ connected: true, pendingOps: 0, conflicts: 0, role: 'editor' }).label, 'Synced');
  assert.equal(describeConnectionState({ connected: true, pendingOps: 3, conflicts: 0, role: 'editor' }).label, 'Syncing (3)');
  assert.equal(describeConnectionState({ connected: false, pendingOps: 2, conflicts: 0, role: 'editor' }).label, 'Offline — queued 2 edits');
  assert.equal(describeConnectionState({ connected: false, pendingOps: 0, conflicts: 0, role: 'editor' }).label, 'Offline');
  assert.equal(describeConnectionState({ connected: true, pendingOps: 0, conflicts: 2, role: 'editor' }).label, 'Conflict (2)');
  const viewer = describeConnectionState({ connected: true, pendingOps: 0, conflicts: 0, role: 'viewer' });
  assert.equal(viewer.label, 'Read-only');
  assert.equal(viewer.canEdit, false);
  assert.equal(describeConnectionState({ connected: false, pendingOps: 1, conflicts: 0, role: 'editor' }).mode, 'offline');
});

/* ------------------- 0659 remote cursor throttling <= 20 Hz ------------------- */

test('0659 remote cursors are throttled to <= 20 Hz and never enter undo history', () => {
  let now = 0;
  const throttle = new CursorThrottle(50, () => now);
  let sends = 0;
  let last: { peerId: string; x: number; y: number } | null = null;
  for (let t = 0; t <= 1000; t++) {
    now = t;
    const cursor = { peerId: 'p', x: t, y: t };
    if (throttle.offer(cursor)) sends++;
    else if (throttle.flush()) sends++;
    last = cursor;
  }
  assert.ok(sends >= 20 && sends <= 21, `expected ~20 sends, got ${sends}`);
  assert.equal(throttle.sent(), sends);
  now = 1001;
  assert.equal(throttle.offer({ peerId: 'p', x: 1001, y: 1001 }), null);
  now = 1050;
  const trailing = throttle.flush();
  assert.ok(trailing, 'trailing cursor is delivered');
  assert.equal(trailing?.x, 1001);
  assert.equal(last?.x, 1000);

  const undo = new LocalOnlyUndoStack<string>('me');
  undo.record({ id: 'edit', peerId: 'me', origin: 'local', payload: 'B', inverse: 'A' });
  const cursorRecorded = undo.record({ id: 'cursor', peerId: 'p', origin: 'remote', payload: 'cursor', inverse: 'none' });
  assert.equal(cursorRecorded, false);
  assert.deepEqual(undo.depth(), { undo: 1, redo: 0 });
});

/* -------------------- 0660 undo scoped to the local user -------------------- */

test('0660 undo/redo only ever replays local operations', () => {
  const stack = new LocalOnlyUndoStack<string>('me');
  assert.equal(stack.record({ id: '1', peerId: 'me', origin: 'local', payload: 'A', inverse: 'A0' }), true);
  assert.equal(stack.record({ id: '2', peerId: 'other', origin: 'remote', payload: 'B', inverse: 'B0' }), false);
  assert.equal(stack.record({ id: '3', peerId: 'me', origin: 'remote', payload: 'C', inverse: 'C0' }), false);
  assert.equal(stack.record({ id: '4', peerId: 'other', origin: 'local', payload: 'D', inverse: 'D0' }), false);
  assert.deepEqual(stack.depth(), { undo: 1, redo: 0 });
  assert.equal(stack.undo(), 'A0');
  assert.deepEqual(stack.depth(), { undo: 0, redo: 1 });
  assert.equal(stack.redo(), 'A');
  assert.equal(stack.canUndo(), true);
});

/* ---------------------- 0665 presence timeout cleanup ---------------------- */

test('0665 stale presence entries expire after the TTL', () => {
  const presence = new PresenceRegistry(15_000);
  presence.heartbeat('p1', 0, 'Ada');
  presence.heartbeat('p2', 10_000, 'Bob');
  assert.deepEqual(presence.tick(14_000), []);
  assert.deepEqual(presence.tick(15_001), ['p1']);
  assert.equal(presence.isActive('p2', 15_001), true);
  assert.deepEqual(presence.tick(25_001), ['p2']);
  assert.deepEqual(presence.active(25_001), []);
  presence.heartbeat('p3', 1);
  assert.equal(presence.remove('p3'), true);
  assert.equal(presence.remove('p3'), false);
});

/* ----------------------------- 0685 sync metrics ----------------------------- */

test('0685 sync metrics track latency percentiles, pending ops, drops, and doc size', () => {
  const metrics = new SyncMetricsCollector();
  for (const ms of [100, 200, 300, 400]) metrics.recordLatency(ms);
  metrics.setPending(7);
  metrics.recordDropped(2);
  metrics.recordApplied(9);
  metrics.setDocSize(1234);
  const snap = metrics.snapshot();
  assert.equal(snap.latencyMsP50, 200);
  assert.equal(snap.latencyMsP95, 400);
  assert.equal(snap.pendingOps, 7);
  assert.equal(snap.droppedPackets, 2);
  assert.equal(snap.appliedOps, 9);
  assert.equal(snap.crdtDocBytes, 1234);
  assert.equal(snap.samples, 4);

  const capped = new SyncMetricsCollector(2);
  for (const ms of [1, 2, 3]) capped.recordLatency(ms);
  assert.equal(capped.snapshot().samples, 2);
  capped.reset();
  assert.equal(capped.snapshot().samples, 0);
});

/* ----------------------- 0686 echo / amplification guard ----------------------- */

test('0686 echo loops and amplification fan-out are dropped', () => {
  const guard = new EchoLoopGuard(1000, 2, 1000);
  assert.deepEqual(guard.decide('p', 'm1', 0), { forward: true, hops: 1 });
  assert.deepEqual(guard.decide('p', 'm1', 10), { forward: false, reason: 'echo', hops: 1 });
  assert.equal(guard.decide('p', 'm2', 20).forward, true);
  const amplified = guard.decide('p', 'm3', 30);
  assert.equal(amplified.forward, false);
  assert.equal(amplified.reason, 'amplification');
  assert.equal(guard.decide('q', 'm1', 40).forward, true);
  assert.equal(guard.decide('p', 'm4', 2000).forward, true);
});

/* ---------------------- 0688 permission revocation ---------------------- */

test('0688 permission changes immediately downgrade or disconnect peers', () => {
  const peer = { peerId: 'p1', role: 'editor' as const, connected: true, writesInFlight: 2 };
  const toViewer = applyPermissionChange(peer, 'viewer');
  assert.equal(toViewer.action, 'disconnect');
  assert.equal(toViewer.revokeWriteToken, true);
  assert.equal(toViewer.cancelInFlightWrites, 2);

  const toCommenter = applyPermissionChange(peer, 'commenter');
  assert.equal(toCommenter.action, 'downgrade');
  assert.equal(toCommenter.revokeWriteToken, true);
  assert.equal(toCommenter.cancelInFlightWrites, 2);

  const toOwner = applyPermissionChange(peer, 'owner');
  assert.equal(toOwner.action, 'none');
  assert.equal(toOwner.revokeWriteToken, false);

  const offline = applyPermissionChange({ ...peer, connected: false }, 'viewer');
  assert.equal(offline.action, 'none');
});

/* -------------------------- 0689 sheet/region locks -------------------------- */

test('0689 sheet region locks block overlapping edits and expire cleanly', () => {
  assert.equal(regionsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 2, h: 2 }), true);
  assert.equal(regionsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 5, h: 5 }), false);

  const locks = new RegionLockManager();
  const acquired = locks.acquire({ sheetId: 'sheet1', region: { x: 0, y: 0, w: 100, h: 100 }, ownerPeerId: 'p1', ownerName: 'Ada', nowMs: 1000, ttlMs: 5000 });
  assert.equal(acquired.ok, true);
  if (!acquired.ok) return;

  const overlap = locks.acquire({ sheetId: 'sheet1', region: { x: 50, y: 50, w: 10, h: 10 }, ownerPeerId: 'p2', ownerName: 'Bob', nowMs: 1100 });
  assert.equal(overlap.ok, false);
  if (!overlap.ok) assert.equal(overlap.conflict.ownerPeerId, 'p1');

  const elsewhere = locks.acquire({ sheetId: 'sheet1', region: { x: 200, y: 0, w: 10, h: 10 }, ownerPeerId: 'p2', ownerName: 'Bob', nowMs: 1200 });
  assert.equal(elsewhere.ok, true);

  assert.equal(locks.canEdit('p2', 'sheet1', { x: 10, y: 10, w: 5, h: 5 }, 1300), false);
  assert.equal(locks.canEdit('p1', 'sheet1', { x: 10, y: 10, w: 5, h: 5 }, 1300), true);
  assert.equal(locks.canEdit('p2', 'sheet2', { x: 10, y: 10, w: 5, h: 5 }, 1300), true);

  assert.equal(locks.release(acquired.lock.id, 'p2'), false);
  assert.equal(locks.release(acquired.lock.id, 'p1'), true);
  assert.equal(locks.activeLocks('sheet1', 100_000).length, 1);
  assert.deepEqual(locks.prune(400_000).length, 1);
  assert.deepEqual(locks.activeLocks('sheet1', 400_000), []);
});

/* --------------------- 0683 simulation lock ownership --------------------- */

test('0683 simulation controls have a single owner with expiry takeover', () => {
  const locks = new SimulationLockManager();
  const first = locks.acquire('p1', 1000, 5000);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const second = locks.acquire('p2', 2000);
  assert.equal(second.ok, false);
  if (!second.ok) assert.equal(second.heldBy.ownerPeerId, 'p1');
  assert.equal(locks.canControl('p1', 2000), true);
  assert.equal(locks.canControl('p2', 2000), false);
  assert.equal(locks.release(first.lock.id, 'p2'), false);
  assert.equal(locks.release(first.lock.id, 'p1'), true);

  const held = locks.acquire('p1', 10_000, 1000);
  assert.equal(held.ok, true);
  assert.equal(locks.stealIfExpired('p2', 11_500).ok, true);
  assert.equal(locks.canControl('p2', 11_500), true);
});

/* ---------------------- 0687 project switch teardown ---------------------- */

test('0687 switching projects tears down every room and presence channel', () => {
  const registry = new CollaborationSessionRegistry();
  registry.join('projA', 'room1', 'p1');
  registry.join('projA', 'room1', 'p2');
  registry.join('projA', 'room2', 'p3');
  registry.join('projB', 'room3', 'p4');
  assert.equal(registry.activeRooms().length, 3);
  const torn = registry.teardownProject('projA');
  assert.deepEqual(torn.closedRooms, ['room1', 'room2']);
  assert.equal(torn.removedPeers, 3);
  assert.deepEqual(registry.activeRooms().map((r) => r.roomId), ['room3']);
  assert.equal(registry.leave('room3', 'p4'), true);
  assert.equal(registry.activeRooms().length, 0);
});

/* ------------------------ 0684 graceful offline fallback ------------------------ */

test('0684 collaboration falls back to queued offline editing when the server is unreachable', () => {
  assert.equal(resolveCollabMode({ serverReachable: false, pendingOps: 0, role: 'editor', hasLocalProject: false }).mode, 'solo');
  assert.equal(resolveCollabMode({ serverReachable: true, pendingOps: 0, role: 'editor', hasLocalProject: true }).mode, 'collab');
  assert.equal(resolveCollabMode({ serverReachable: true, pendingOps: 0, role: 'viewer', hasLocalProject: true }).canEdit, false);
  const offline = resolveCollabMode({ serverReachable: false, pendingOps: 3, role: 'editor', hasLocalProject: true });
  assert.equal(offline.mode, 'offline-queue');
  assert.equal(offline.canEdit, true);
  assert.match(offline.notice, /3 queued/);
  const viewerOffline = resolveCollabMode({ serverReachable: false, pendingOps: 0, role: 'viewer', hasLocalProject: true });
  assert.equal(viewerOffline.canEdit, false);
  assert.equal(resolveCollabMode({ serverReachable: true, pendingOps: 0, role: 'solo', hasLocalProject: true }).canEdit, true);
});

/* ------------------- 0664 read-only share links / roles ------------------- */

test('0664 read-only share links and viewer roles cannot mutate the board', () => {
  const now = Date.parse('2026-01-01T00:00:00Z');
  const readOnly = resolveShareLinkAccess({ url: 'https://x/y', readOnly: true }, 'owner', now);
  assert.equal(readOnly.mode, 'view');
  assert.equal(canMutateThroughShareLink(readOnly), false);
  assert.equal(enforceShareLinkPermission(readOnly, 'edit').allowed, false);
  assert.equal(enforceShareLinkPermission(readOnly, 'read').allowed, true);

  const viewerWithEditLink = resolveShareLinkAccess({ url: 'https://x/y', readOnly: false, mode: 'edit' }, 'viewer', now);
  assert.equal(viewerWithEditLink.mode, 'view');
  assert.equal(enforceShareLinkPermission(viewerWithEditLink, 'edit').allowed, false);
  assert.equal(enforceShareLinkPermission(viewerWithEditLink, 'comment').allowed, false);

  const commenter = resolveShareLinkAccess({ url: 'https://x/y', readOnly: false, mode: 'edit' }, 'commenter', now);
  assert.equal(commenter.mode, 'comment');
  assert.equal(enforceShareLinkPermission(commenter, 'comment').allowed, true);
  assert.equal(enforceShareLinkPermission(commenter, 'edit').allowed, false);

  const editor = resolveShareLinkAccess({ url: 'https://x/y', readOnly: false, mode: 'edit' }, 'editor', now);
  assert.equal(canMutateThroughShareLink(editor), true);
  assert.equal(enforceShareLinkPermission(editor, 'edit').allowed, true);

  const expired = resolveShareLinkAccess({ url: 'https://x/y', readOnly: false, mode: 'edit', expiresAtIso: '2025-12-31T23:59:59Z' }, 'owner', now);
  assert.equal(expired.expired, true);
  assert.equal(enforceShareLinkPermission(expired, 'read').allowed, false);

  const commentLinkCappedByReadOnly = resolveShareLinkAccess({ url: 'https://x/y', readOnly: true, mode: 'comment' }, 'owner', now);
  assert.equal(commentLinkCappedByReadOnly.mode, 'view');
});
