import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CircuitCrdtDocument,
  COLLAB_CONFLICT_RULES_MD,
  GIT_INTEROP_WORKFLOW_MD,
  HybridLogicalClock,
  LwwMap,
  OfflineOpQueue,
  PARTITION_MERGE_WINDOW_MS,
  PeerMessageGuard,
  canonicalJson,
  compareHlc,
  compactCircuitCrdt,
  createIndexedDbOfflineQueuePersistence,
  deserializeCircuitCrdt,
  makeCrdtOpId,
  mergeAfterPartition,
  needsSnapshotResync,
  reconcileCircuitReferences,
  serializeCircuitCrdt,
  simulateMultiClientPcbEdits,
  validateRemoteOp,
  type CircuitEntityKind,
  type CircuitOpSchema,
  type CrdtOp,
  type QueuedCrdtOp
} from '../src/studio/collab-crdt.ts';
import { compressTextToLz4Base64, decompressTextFromLz4Base64 } from '../src/studio/collab-lz4.ts';

function op(
  peer: string,
  wallMs: number,
  counter: number,
  entityId: string,
  kind: CircuitEntityKind,
  field: string,
  value: unknown
): CrdtOp {
  const hlc = { wallMs, counter, peerId: peer };
  return { id: makeCrdtOpId(hlc, entityId, field), hlc, entityId, kind, field, value };
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ 0661 HLC ------------------------------ */

test('0661 HLC stays monotonic when wall clocks jump backwards and clamps remote skew', () => {
  let now = 1000;
  const clock = new HybridLogicalClock('peer-a', () => now);
  const first = clock.tick();
  assert.equal(first.wallMs, 1000);
  now = 900;
  const second = clock.tick();
  assert.equal(second.wallMs, 1000);
  assert.ok(compareHlc(second, first) > 0);

  const merged = clock.receive({ wallMs: 5000, counter: 7, peerId: 'peer-b' });
  assert.equal(merged.wallMs, 5000);
  assert.equal(merged.counter, 8);

  const malicious = clock.receive({ wallMs: 10_000_000, counter: 0, peerId: 'peer-b' });
  assert.ok(malicious.wallMs <= 900 + 5 * 60_000);
  assert.ok(compareHlc(malicious, merged) > 0);
  assert.throws(() => clock.receive({ wallMs: -1, counter: 0, peerId: 'peer-b' } as never), /Invalid HLC/);
});

/* --------------------- TS mirror of crdt.rs (supporting) --------------------- */

test('TS LWW mirror merges commutatively, associatively, and idempotently', () => {
  const random = seeded(7);
  const keys = ['r1.ohms', 'r2.ohms', 'c1.uf', 'net:1'];
  const operations: Array<{ key: string; entry: { clock: number; peerId: string; value: string | null } }> = [];
  const peers = ['1', '2', '3', '4'];
  const clockByPeer = new Map<string, number>(peers.map((peer) => [peer, 0]));
  for (let i = 0; i < 60; i++) {
    const peer = peers[Math.floor(random() * peers.length)] ?? '1';
    const clock = (clockByPeer.get(peer) ?? 0) + 1;
    clockByPeer.set(peer, clock);
    const key = keys[Math.floor(random() * keys.length)] ?? '';
    const entry = random() < 0.2
      ? { clock, peerId: peer, value: null }
      : { clock, peerId: peer, value: `v${Math.floor(random() * 100)}` };
    operations.push({ key, entry });
  }

  const build = (order: number[]): LwwMap => {
    const map = new LwwMap('x');
    for (const idx of order) { const op = operations[idx]; if (op) map.apply(op.key, op.entry); }
    return map;
  };
  const identity = operations.map((_, i) => i);
  const forward = build(identity);
  const backward = build([...identity].reverse());
  const shuffled = build([...identity].sort(() => random() - 0.5));
  assert.deepEqual(forward.entriesSorted(), backward.entriesSorted());
  assert.deepEqual(forward.entriesSorted(), shuffled.entriesSorted());

  // Idempotency: re-applying every op changes nothing.
  const idempotent = build(identity);
  for (const idx of identity) { const op = operations[idx]; if (op) idempotent.apply(op.key, op.entry); }
  assert.deepEqual(idempotent.entriesSorted(), forward.entriesSorted());

  // Associativity: (A merge B) merge C === A merge (B merge C).
  const groups = [identity.slice(0, 20), identity.slice(20, 40), identity.slice(40)];
  const left = new LwwMap('x');
  left.merge(build(groups[0] ?? []));
  const bc = new LwwMap('y');
  bc.merge(build(groups[1] ?? []));
  bc.merge(build(groups[2] ?? []));
  left.merge(bc);
  const right = new LwwMap('x');
  const ab = new LwwMap('z');
  ab.merge(build(groups[0] ?? []));
  ab.merge(build(groups[1] ?? []));
  right.merge(ab);
  right.merge(build(groups[2] ?? []));
  assert.deepEqual(left.entriesSorted(), right.entriesSorted());
});

/* ---------------------- 0653 concurrent field edits ---------------------- */

test('0653 concurrent part position, value, net, and wire bendpoint edits converge deterministically', () => {
  const ops: CrdtOp[] = [
    op('a', 100, 1, 'U1', 'part', 'x', 10),
    op('b', 100, 1, 'U1', 'part', 'x', 20), // same clock, higher peer id wins
    op('b', 100, 2, 'U1', 'part', 'value', '10k'),
    op('a', 101, 1, 'U1', 'part', 'net', 'N1'),
    op('a', 102, 1, 'W1', 'wire', 'points', [[0, 0], [10, 10]]),
    op('b', 102, 1, 'W1', 'wire', 'points', [[0, 0], [20, 20]])
  ];
  const d1 = new CircuitCrdtDocument('peer-1');
  const d2 = new CircuitCrdtDocument('peer-2');
  d1.importOps(ops);
  d2.importOps([...ops].reverse());
  assert.equal(d1.getEntity('U1')?.fields.x, 20);
  assert.equal(d1.getEntity('U1')?.fields.value, '10k');
  assert.equal(d1.getEntity('U1')?.fields.net, 'N1');
  assert.deepEqual(d1.getEntity('W1')?.fields.points, [[0, 0], [20, 20]]);
  assert.deepEqual(d1.snapshot(), d2.snapshot());
});

/* ---------------- 0654 delete-vs-modify on connected wires ---------------- */

test('0654 wire endpoints never dangle after a concurrent part delete', () => {
  const sharedOps: CrdtOp[] = [
    op('a', 100, 1, 'U1', 'part', 'x', 5),
    op('a', 200, 1, 'U1', 'part', '__deleted__', true),
    op('b', 100, 1, 'W1', 'wire', 'endpoints', [{ partId: 'U1', pin: 'A' }, { partId: 'U2', pin: 'B' }]),
    op('b', 150, 1, 'W1', 'wire', 'color', 'red')
  ];
  const d1 = new CircuitCrdtDocument('peer-1');
  const d2 = new CircuitCrdtDocument('peer-2');
  d1.importOps(sharedOps);
  d2.importOps([...sharedOps].reverse());
  assert.deepEqual(reconcileCircuitReferences(d1).removedWires, ['W1']);
  assert.deepEqual(reconcileCircuitReferences(d2).removedWires, ['W1']);
  assert.equal(d1.getEntity('W1'), null);
  assert.deepEqual(d1.snapshot(), d2.snapshot());

  for (const wire of d1.snapshot().wires) {
    const endpoints = (wire.fields.endpoints as Array<{ partId: string }>) ?? [];
    for (const endpoint of endpoints) assert.ok(d1.getEntity(endpoint.partId), `dangling ${endpoint.partId}`);
  }

  // A wire edit newer than the part deletion still cannot leave a dangling reference.
  const d3 = new CircuitCrdtDocument('peer-3');
  d3.importOps([
    op('a', 200, 1, 'U1', 'part', '__deleted__', true),
    op('b', 250, 1, 'W1', 'wire', 'endpoints', [{ partId: 'U1', pin: 'A' }])
  ]);
  reconcileCircuitReferences(d3);
  const tombstone = d3.registerOps().find((o) => o.entityId === 'W1' && o.field === '__deleted__');
  assert.ok(tombstone);
  assert.ok(compareHlc(tombstone.hlc, { wallMs: 250, counter: 1, peerId: 'b' }) > 0);
  assert.equal(d3.getEntity('W1'), null);
});

/* --------------------- 0655 tombstone compaction --------------------- */

test('0655 compaction respects the oldest peer ack and offline peers resync instead of resurrecting', () => {
  const shared = [
    op('a', 100, 1, 'U1', 'part', 'x', 1),
    op('a', 150, 1, 'U1', 'part', '__deleted__', true),
    op('a', 160, 1, 'U2', 'part', 'x', 2)
  ];
  const a = new CircuitCrdtDocument('peer-a', new HybridLogicalClock('peer-a', () => 1000));
  const b = new CircuitCrdtDocument('peer-b', new HybridLogicalClock('peer-b', () => 1000));
  a.importOps(shared);
  b.importOps(shared);
  const ackA = a.lastHlc();
  const ackB = b.lastHlc();
  const result = compactCircuitCrdt(a, { peerAcks: [ackA, ackB], nowMs: 5000 });
  assert.equal(result.droppedTombstones, 1);
  assert.equal(result.document.tombstoneCount(), 0);
  assert.equal(result.checkpoint.state.parts.length, 1);

  // Stale ops from the offline peer are ignored; newer ops still apply.
  assert.equal(result.document.apply(op('b', 120, 1, 'U1', 'part', 'x', 99)).reason, 'below-checkpoint');
  assert.equal(result.document.getEntity('U1'), null);
  assert.equal(result.document.apply(op('b', 1200, 1, 'U2', 'part', 'value', 'new')).applied, true);
  assert.equal(needsSnapshotResync({ wallMs: 140, counter: 0, peerId: 'b' }, result.checkpoint), true);
  assert.equal(needsSnapshotResync({ wallMs: 1200, counter: 0, peerId: 'b' }, result.checkpoint), false);

  const merged = new CircuitCrdtDocument('peer-b');
  merged.installCheckpoint(result.checkpoint);
  merged.importOps(b.exportOps());
  merged.importOps(a.exportOps());
  merged.importOps([op('b', 1200, 1, 'U2', 'part', 'value', 'new')]);
  assert.equal(merged.getEntity('U1'), null);
  assert.equal(merged.getEntity('U2')?.fields.value, 'new');
});

/* -------------------- 0656 offline op queue + IndexedDB -------------------- */

test('0656 offline op queue coalesces registers, caps size, acks, and persists to IndexedDB', async () => {
  const q = new OfflineOpQueue({ maxOps: 3, now: () => 1000 });
  q.enqueue(op('a', 100, 1, 'U1', 'part', 'x', 1));
  const coalesced = q.enqueue(op('a', 100, 2, 'U1', 'part', 'x', 2));
  assert.equal(coalesced.coalesced, 1);
  assert.equal(q.size, 1);
  const staleInsert = q.enqueue(op('a', 90, 1, 'U1', 'part', 'x', 0));
  assert.equal(staleInsert.accepted, false);
  assert.equal(q.size, 1);
  assert.equal(q.pending()[0]?.op.value, 2);
  q.enqueue(op('a', 100, 3, 'U2', 'part', 'x', 1));
  q.enqueue(op('a', 100, 4, 'U3', 'part', 'x', 1));
  const capped = q.enqueue(op('a', 100, 5, 'U4', 'part', 'x', 1));
  assert.equal(q.size, 3);
  assert.equal(capped.evicted.length, 1);
  assert.equal(capped.evicted[0]?.op.entityId, 'U1');

  const firstId = q.pending()[0]?.id ?? '';
  assert.equal(q.ack([firstId]), 1);
  assert.equal(q.size, 2);

  const key = `collab-offline-test-${Date.now()}`;
  const queue = new OfflineOpQueue({ maxOps: 10, persistence: createIndexedDbOfflineQueuePersistence(key), now: () => 2000 });
  queue.enqueue(op('a', 200, 1, 'U9', 'part', 'x', 9));
  queue.enqueue(op('a', 200, 2, 'U9', 'part', 'x', 10));
  assert.equal(await queue.flush(), 1);

  const reloaded = new OfflineOpQueue({ maxOps: 10, persistence: createIndexedDbOfflineQueuePersistence(key), now: () => 3000 });
  assert.equal(await reloaded.load(), 1);
  assert.equal(reloaded.pending()[0]?.op.value, 10);
});

test('0656 offline queue also works with a pluggable persistence port', async () => {
  let disk: QueuedCrdtOp[] = [];
  const persistence = {
    async load(): Promise<QueuedCrdtOp[]> {
      return disk.slice();
    },
    async save(ops: QueuedCrdtOp[]): Promise<void> {
      disk = ops.slice();
    }
  };
  const q = new OfflineOpQueue({ persistence });
  q.enqueue(op('a', 1, 1, 'U1', 'part', 'x', 1));
  await q.flush();
  const q2 = new OfflineOpQueue({ persistence });
  await q2.load();
  assert.equal(q2.size, 1);
});

/* --------------------- 0662 remote op schema validation --------------------- */

test('0662 remote ops are validated against the project schema before applying', () => {
  const schema: CircuitOpSchema = {
    parts: { U1: { x: 'number', y: 'number', value: 'string', points: 'json' } },
    wires: { W1: { endpoints: 'json', color: 'string' } },
    maxValueBytes: 128
  };
  const good = op('a', 1, 1, 'U1', 'part', 'x', 12);
  assert.equal(validateRemoteOp(good, schema).ok, true);

  const wrongType = validateRemoteOp(op('a', 1, 2, 'U1', 'part', 'x', 'nope'), schema);
  assert.equal(wrongType.ok, false);
  assert.match((wrongType as { reason: string }).reason, /wrong type/);

  const unknownEntity = validateRemoteOp(op('a', 1, 3, 'U9', 'part', 'x', 1), schema);
  assert.equal(unknownEntity.ok, false);
  const unknownField = validateRemoteOp(op('a', 1, 4, 'U1', 'part', 'z', 1), schema);
  assert.equal(unknownField.ok, false);
  const badDelete = validateRemoteOp(op('a', 1, 5, 'U1', 'part', '__deleted__', false), schema);
  assert.equal(badDelete.ok, false);
  const huge = validateRemoteOp(op('a', 1, 6, 'U1', 'part', 'value', 'x'.repeat(500)), schema);
  assert.equal(huge.ok, false);
  const polluted = validateRemoteOp(op('a', 1, 7, 'U1', 'part', 'points', [{ ['__proto__']: { evil: true } }]), schema);
  assert.equal(polluted.ok, false);
});

/* -------------- 0663 oversized/malformed messages + disconnect -------------- */

test('0663 oversized or malformed peer messages are rejected and repeat offenders disconnected', () => {
  const schema: CircuitOpSchema = { parts: { U1: { x: 'number' } }, wires: {} };
  const guard = new PeerMessageGuard({ maxMessageBytes: 300, maxStrikes: 2, schema });
  const valid = guard.inspect('p1', { type: 'ops', peerId: 'p1', seq: 1, ops: [op('p1', 1, 1, 'U1', 'part', 'x', 1)] });
  assert.equal(valid.ok, true);

  const oversized = guard.inspect('p1', { type: 'presence', peerId: 'p1', seq: 2, payload: { blob: 'x'.repeat(400) } });
  assert.equal(oversized.ok, false);
  assert.equal(oversized.disconnect, false);
  assert.equal(oversized.strikes, 1);

  const malformed = guard.inspect('p1', { type: 'ops', peerId: 'p1', seq: 3, ops: [{ bogus: true }] });
  assert.equal(malformed.ok, false);
  assert.equal(malformed.disconnect, true);

  const mismatch = guard.inspect('p2', { type: 'presence', peerId: 'p1', seq: 4, payload: {} });
  assert.equal(mismatch.ok, false);

  const guard2 = new PeerMessageGuard({ schema });
  assert.equal(guard2.inspect('p1', { type: 'ops', peerId: 'p1', seq: 10, ops: [op('p1', 1, 1, 'U1', 'part', 'x', 1)] }).ok, true);
  const duplicate = guard2.inspect('p1', { type: 'ops', peerId: 'p1', seq: 10, ops: [op('p1', 1, 1, 'U1', 'part', 'x', 1)] });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.duplicate, true);
});

/* ----------------- 0682 30-minute partition merge ----------------- */

test('0682 a 30-minute partition merges cleanly and converges', () => {
  assert.equal(PARTITION_MERGE_WINDOW_MS, 30 * 60_000);
  const a = new CircuitCrdtDocument('peer-a', new HybridLogicalClock('peer-a', () => 1_000));
  const b = new CircuitCrdtDocument('peer-b', new HybridLogicalClock('peer-b', () => 1_000 + PARTITION_MERGE_WINDOW_MS));
  a.localSet('U1', 'part', 'x', 10);
  a.localSet('W1', 'wire', 'points', [[0, 0], [5, 5]]);
  b.localSet('U1', 'part', 'x', 20);
  b.localSet('U2', 'part', 'value', '330');
  b.localSet('W1', 'wire', 'points', [[0, 0], [9, 9]]);
  const result = mergeAfterPartition(a, b);
  assert.equal(result.partitionMs, PARTITION_MERGE_WINDOW_MS);
  assert.equal(result.converged, true);
  assert.ok(result.conflicts >= 2);
  assert.equal(result.merged.getEntity('U1')?.fields.x, 20);
  assert.equal(result.merged.getEntity('U2')?.fields.value, '330');
  assert.ok(result.merged.lastHlc().wallMs >= 1_000 + PARTITION_MERGE_WINDOW_MS);
});

/* ----------------- 0690 five-client concurrent simulation ----------------- */

test('0690 five concurrent editors making conflicting PCB edits converge', () => {
  const result = simulateMultiClientPcbEdits({ clients: 5, rounds: 80, seed: 42, duplicateRate: 0.3 });
  assert.equal(result.clients, 5);
  assert.equal(result.converged, true);
  assert.ok(result.deliveredOps > 0);
  assert.ok(result.duplicates > 0);
  assert.ok(result.conflicts > 0);
});

/* ------------------- LZ4 snapshot round-trip (supporting) ------------------- */

test('CRDT snapshot round-trips identically through the TS LZ4 mirror', () => {
  const doc = new CircuitCrdtDocument('peer-a');
  for (let i = 0; i < 40; i++) {
    doc.localSet(`U${i % 5}`, 'part', 'value', `resistor-220-${i}`);
    doc.localSet(`W${i % 3}`, 'wire', 'points', [[i, i], [i + 1, i + 1]]);
  }
  const serialized = serializeCircuitCrdt(doc);
  const packed = compressTextToLz4Base64(serialized);
  assert.ok(packed.length < serialized.length);
  const restored = decompressTextFromLz4Base64(packed);
  assert.equal(restored, serialized);
  const doc2 = deserializeCircuitCrdt(restored, 'peer-a');
  assert.equal(canonicalJson(doc2.snapshot()), canonicalJson(doc.snapshot()));
  assert.throws(() => decompressTextFromLz4Base64('not valid!!!'), /invalid lz4 payload/);
});

/* --------------------------- 0698 documentation --------------------------- */

test('0698 collaboration conflict rules and Git interop docs cover the guarantees', () => {
  assert.ok(COLLAB_CONFLICT_RULES_MD.length > 800);
  for (const keyword of ['HLC', 'last-write-wins', 'IndexedDB', 'checkpoint', 'cascade', 'Git interop']) {
    assert.ok(COLLAB_CONFLICT_RULES_MD.includes(keyword), `missing ${keyword}`);
  }
  assert.match(GIT_INTEROP_WORKFLOW_MD, /bundle/);
  assert.match(GIT_INTEROP_WORKFLOW_MD, /atomic/);
});
