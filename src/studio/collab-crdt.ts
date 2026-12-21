/* Collaborative CRDT core for Schemarick Studio (strict TS, zero deps).
 *
 * Mirrors the LWW-Map semantics of `crates/sim-core/src/crdt.rs` and adds the
 * pieces a multiplayer EDA session needs: Hybrid Logical Clocks (HLC), field
 * level circuit registers, deterministic delete-vs-modify reconciliation for
 * wires/traces, tombstone compaction with snapshot checkpoints, a bounded
 * offline operation queue persisted through IndexedDB, strict remote op schema
 * validation, oversized/malformed peer message rejection, a 30-minute network
 * partition merge helper, and a seeded 5-client convergence simulation.
 */

/* ========================================================================== */
/* 0661. Hybrid Logical Clocks (HLC)                                           */
/* ========================================================================== */

export interface HlcTimestamp {
  wallMs: number;
  counter: number;
  peerId: string;
}

const HLC_PEER_RE = /^[A-Za-z0-9:_-]{1,64}$/;

export function isHlcTimestamp(value: unknown): value is HlcTimestamp {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.wallMs === 'number' &&
    Number.isSafeInteger(v.wallMs) &&
    (v.wallMs as number) >= 0 &&
    typeof v.counter === 'number' &&
    Number.isSafeInteger(v.counter) &&
    (v.counter as number) >= 0 &&
    typeof v.peerId === 'string' &&
    HLC_PEER_RE.test(v.peerId)
  );
}

/** Total order over HLC timestamps: wall time, then logical counter, then peer id. */
export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): number {
  if (a.wallMs !== b.wallMs) return a.wallMs < b.wallMs ? -1 : 1;
  if (a.counter !== b.counter) return a.counter < b.counter ? -1 : 1;
  if (a.peerId === b.peerId) return 0;
  return a.peerId < b.peerId ? -1 : 1;
}

export function maxHlc(a: HlcTimestamp, b: HlcTimestamp): HlcTimestamp {
  return compareHlc(a, b) >= 0 ? { ...a } : { ...b };
}

/**
 * Hybrid Logical Clock: keeps timestamps monotonic even when wall clocks skew
 * backwards, and bounds how far a malicious remote clock can push us forward.
 */
export class HybridLogicalClock {
  private last: HlcTimestamp;
  readonly peerId: string;
  private readonly now: () => number;
  private readonly maxRemoteDriftMs: number;

  constructor(peerId: string, now: () => number = () => Date.now(), maxRemoteDriftMs: number = 5 * 60_000) {
    if (!HLC_PEER_RE.test(peerId)) throw new Error(`Invalid HLC peer id "${peerId}".`);
    this.peerId = peerId;
    this.now = now;
    this.maxRemoteDriftMs = maxRemoteDriftMs;
    this.last = { wallMs: Math.max(0, Math.floor(this.now())), counter: 0, peerId };
  }

  /** Timestamp for a locally generated event. */
  tick(): HlcTimestamp {
    const nowMs = Math.max(0, Math.floor(this.now()));
    this.last =
      nowMs > this.last.wallMs
        ? { wallMs: nowMs, counter: 0, peerId: this.peerId }
        : { wallMs: this.last.wallMs, counter: this.last.counter + 1, peerId: this.peerId };
    return { ...this.last };
  }

  /** Merge an incoming remote timestamp; returns the updated local timestamp. */
  receive(remote: HlcTimestamp): HlcTimestamp {
    if (!isHlcTimestamp(remote)) throw new Error('Invalid HLC timestamp.');
    const nowMs = Math.max(0, Math.floor(this.now()));
    // Never trust a remote wall clock beyond the drift bound.
    const remoteWall = Math.min(remote.wallMs, nowMs + this.maxRemoteDriftMs);
    const maxWall = Math.max(nowMs, this.last.wallMs, remoteWall);
    let counter: number;
    if (maxWall === this.last.wallMs && maxWall === remoteWall) {
      counter = Math.max(this.last.counter, remote.counter) + 1;
    } else if (maxWall === this.last.wallMs) {
      counter = this.last.counter + 1;
    } else if (maxWall === remoteWall) {
      counter = remote.counter + 1;
    } else {
      counter = 0;
    }
    this.last = { wallMs: maxWall, counter, peerId: this.peerId };
    return { ...this.last };
  }

  peek(): HlcTimestamp {
    return { ...this.last };
  }
}

/* ========================================================================== */
/* TS mirror of crdt.rs: Last-Write-Wins map with Lamport clocks               */
/* ========================================================================== */

export interface LwwEntry {
  clock: number;
  peerId: string;
  /** `null` is a tombstone deletion, matching `value: Option<String>` in crdt.rs. */
  value: string | null;
}

/** Same `(clock, peer_id)` lexicographic ordering as crdt.rs. */
export function compareLwwEntries(a: LwwEntry, b: LwwEntry): number {
  if (a.clock !== b.clock) return a.clock < b.clock ? -1 : 1;
  if (a.peerId === b.peerId) return 0;
  return a.peerId < b.peerId ? -1 : 1;
}

/** TS mirror of `LwwMap` from crates/sim-core/src/crdt.rs. */
export class LwwMap {
  private clock = 0;
  private entries = new Map<string, LwwEntry>();
  readonly peerId: string;

  constructor(peerId: string) {
    this.peerId = peerId;
  }

  set(key: string, value: string): [string, LwwEntry] {
    this.clock += 1;
    const entry: LwwEntry = { clock: this.clock, peerId: this.peerId, value };
    this.entries.set(key, entry);
    return [key, { ...entry }];
  }

  delete(key: string): [string, LwwEntry] {
    this.clock += 1;
    const entry: LwwEntry = { clock: this.clock, peerId: this.peerId, value: null };
    this.entries.set(key, entry);
    return [key, { ...entry }];
  }

  get(key: string): string | undefined {
    const entry = this.entries.get(key);
    return entry?.value ?? undefined;
  }

  apply(key: string, remote: LwwEntry): boolean {
    this.clock = Math.max(this.clock, remote.clock);
    const local = this.entries.get(key);
    if (local && compareLwwEntries(remote, local) <= 0) return false;
    this.entries.set(key, { ...remote });
    return true;
  }

  merge(other: LwwMap): void {
    for (const [key, entry] of other.entries) this.apply(key, entry);
  }

  snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const key of [...this.entries.keys()].sort()) {
      const value = this.entries.get(key)?.value;
      if (value !== null && value !== undefined) out[key] = value;
    }
    return out;
  }

  tombstoneCount(): number {
    let n = 0;
    for (const entry of this.entries.values()) if (entry.value === null) n++;
    return n;
  }

  entriesSorted(): Array<[string, LwwEntry]> {
    return [...this.entries.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, { ...v }]);
  }
}

/* ========================================================================== */
/* 0653 / 0654. Field-level circuit CRDT with wire cascade resolution           */
/* ========================================================================== */

export type CircuitEntityKind = 'part' | 'wire';
export const CRDT_DELETED_FIELD = '__deleted__';

export interface CrdtOp {
  id: string;
  hlc: HlcTimestamp;
  entityId: string;
  kind: CircuitEntityKind;
  field: string;
  value: unknown;
}

const ENTITY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
const FIELD_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasForbiddenKeys(value: unknown, depth = 0): boolean {
  if (depth > 8 || !value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((v) => hasForbiddenKeys(v, depth + 1));
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenKeys((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function registerKey(entityId: string, field: string): string {
  return `${entityId}\u0000${field}`;
}

export function makeCrdtOpId(hlc: HlcTimestamp, entityId: string, field: string): string {
  return `${hlc.peerId}@${hlc.wallMs}:${hlc.counter}:${entityId}:${field}`;
}

export interface CrdtOpShapeResult {
  ok: boolean;
  reason?: string;
}

/** Structural validation shared by local and remote ops (schema checks are separate). */
export function validateCrdtOpShape(raw: unknown): CrdtOpShapeResult {
  if (!isPlainRecord(raw)) return { ok: false, reason: 'operation must be a plain object' };
  if (hasForbiddenKeys(raw)) return { ok: false, reason: 'operation contains prototype-polluting keys' };
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 192) return { ok: false, reason: 'operation id is invalid' };
  if (!isHlcTimestamp(raw.hlc)) return { ok: false, reason: 'operation HLC timestamp is invalid' };
  if (typeof raw.entityId !== 'string' || !ENTITY_ID_RE.test(raw.entityId)) return { ok: false, reason: 'operation entity id is invalid' };
  if (raw.kind !== 'part' && raw.kind !== 'wire') return { ok: false, reason: 'operation entity kind is invalid' };
  if (typeof raw.field !== 'string' || !FIELD_RE.test(raw.field)) return { ok: false, reason: 'operation field is invalid' };
  if (raw.value === undefined) return { ok: false, reason: 'operation value is missing' };
  if (typeof raw.value === 'function' || typeof raw.value === 'symbol' || typeof raw.value === 'bigint') {
    return { ok: false, reason: 'operation value type is not serializable' };
  }
  return { ok: true };
}

export interface CrdtCheckpoint {
  version: 1;
  floor: HlcTimestamp;
  createdAtMs: number;
  /** Registers kept at compaction time (live values plus tombstones newer than the floor). */
  registers: CrdtOp[];
  state: CircuitCrdtSnapshot;
}

export interface CircuitCrdtSnapshot {
  version: 1;
  parts: Array<{ id: string; fields: Record<string, unknown> }>;
  wires: Array<{ id: string; fields: Record<string, unknown> }>;
}

export interface CrdtApplyResult {
  applied: boolean;
  reason?: 'invalid' | 'stale' | 'below-checkpoint';
}

/** One CRDT document per project. Every (entity, field) pair is an LWW register ordered by HLC. */
export class CircuitCrdtDocument {
  private registers = new Map<string, CrdtOp>();
  private opLog: CrdtOp[] = [];
  private checkpointFloor: HlcTimestamp | null = null;
  readonly localPeerId: string;
  private readonly clock: HybridLogicalClock;

  constructor(localPeerId: string, clock: HybridLogicalClock = new HybridLogicalClock(localPeerId)) {
    this.localPeerId = localPeerId;
    this.clock = clock;
  }

  localSet(entityId: string, kind: CircuitEntityKind, field: string, value: unknown): CrdtOp {
    const hlc = this.clock.tick();
    const op: CrdtOp = { id: makeCrdtOpId(hlc, entityId, field), hlc, entityId, kind, field, value };
    const res = this.apply(op);
    if (!res.applied) throw new Error(`Local CRDT op was rejected: ${res.reason ?? 'unknown'}`);
    return op;
  }

  localDelete(entityId: string, kind: CircuitEntityKind): CrdtOp {
    return this.localSet(entityId, kind, CRDT_DELETED_FIELD, true);
  }

  apply(remote: CrdtOp): CrdtApplyResult {
    const shape = validateCrdtOpShape(remote);
    if (!shape.ok) return { applied: false, reason: 'invalid' };
    if (this.checkpointFloor && compareHlc(remote.hlc, this.checkpointFloor) < 0) {
      return { applied: false, reason: 'below-checkpoint' };
    }
    try {
      this.clock.receive(remote.hlc);
    } catch {
      return { applied: false, reason: 'invalid' };
    }
    const key = registerKey(remote.entityId, remote.field);
    const current = this.registers.get(key);
    if (current && compareHlc(remote.hlc, current.hlc) <= 0) return { applied: false, reason: 'stale' };
    this.registers.set(key, { ...remote, hlc: { ...remote.hlc } });
    this.opLog.push({ ...remote, hlc: { ...remote.hlc } });
    return { applied: true };
  }

  /** Entity fields, or `null` when the entity is deleted / unknown. */
  getEntity(entityId: string): { kind: CircuitEntityKind; fields: Record<string, unknown> } | null {
    let kind: CircuitEntityKind | null = null;
    const fields: Record<string, unknown> = {};
    let deleted = false;
    for (const [key, op] of this.registers) {
      if (!key.startsWith(`${entityId}\u0000`)) continue;
      kind = op.kind;
      if (op.field === CRDT_DELETED_FIELD) deleted = op.value === true;
      else fields[op.field] = op.value;
    }
    if (!kind || deleted) return null;
    return { kind, fields };
  }

  isDeleted(entityId: string): boolean {
    const op = this.registers.get(registerKey(entityId, CRDT_DELETED_FIELD));
    return op?.value === true;
  }

  entityIds(): string[] {
    const ids = new Set<string>();
    for (const op of this.registers.values()) ids.add(op.entityId);
    return [...ids].sort();
  }

  snapshot(): CircuitCrdtSnapshot {
    const parts: CircuitCrdtSnapshot['parts'] = [];
    const wires: CircuitCrdtSnapshot['wires'] = [];
    for (const id of this.entityIds()) {
      const entity = this.getEntity(id);
      if (!entity) continue;
      const fields: Record<string, unknown> = {};
      for (const key of Object.keys(entity.fields).sort()) fields[key] = entity.fields[key];
      if (entity.kind === 'part') parts.push({ id, fields });
      else wires.push({ id, fields });
    }
    return { version: 1, parts, wires };
  }

  exportOps(): CrdtOp[] {
    return this.opLog.map((op) => ({ ...op, hlc: { ...op.hlc } }));
  }

  registerOps(): CrdtOp[] {
    return [...this.registers.values()].map((op) => ({ ...op, hlc: { ...op.hlc } }));
  }

  importOps(ops: ReadonlyArray<CrdtOp>): { applied: number; rejected: number } {
    let applied = 0;
    let rejected = 0;
    for (const op of ops) {
      if (this.apply(op).applied) applied++;
      else rejected++;
    }
    return { applied, rejected };
  }

  lastHlc(): HlcTimestamp {
    return this.clock.peek();
  }

  checkpointFloorHlc(): HlcTimestamp | null {
    return this.checkpointFloor ? { ...this.checkpointFloor } : null;
  }

  /** Install a compacted checkpoint; ops below the floor are ignored afterwards. */
  installCheckpoint(checkpoint: CrdtCheckpoint): void {
    if (checkpoint.version !== 1 || !isHlcTimestamp(checkpoint.floor)) throw new Error('Invalid CRDT checkpoint.');
    this.checkpointFloor = { ...checkpoint.floor };
    this.registers.clear();
    this.opLog = [];
    for (const op of checkpoint.registers) {
      const key = registerKey(op.entityId, op.field);
      const current = this.registers.get(key);
      if (!current || compareHlc(op.hlc, current.hlc) > 0) this.registers.set(key, { ...op, hlc: { ...op.hlc } });
    }
  }

  tombstoneCount(): number {
    let n = 0;
    for (const op of this.registers.values()) {
      if (op.field === CRDT_DELETED_FIELD || op.value === null) n++;
    }
    return n;
  }
}

/** Canonical JSON with recursively sorted object keys (stable snapshots and diffs). */
export function canonicalJson(value: unknown): string {
  const seen = new Set<object>();
  const walk = (v: unknown): string => {
    if (v === null) return 'null';
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'string') return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map(walk).join(',')}]`;
    if (v && typeof v === 'object') {
      if (seen.has(v)) throw new Error('Cannot canonicalize a cyclic structure.');
      seen.add(v);
      const entries = Object.keys(v as Record<string, unknown>)
        .filter((k) => !FORBIDDEN_KEYS.has(k) && (v as Record<string, unknown>)[k] !== undefined)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${walk((v as Record<string, unknown>)[k])}`);
      seen.delete(v);
      return `{${entries.join(',')}}`;
    }
    return 'null';
  };
  return walk(value);
}

export function serializeCircuitCrdt(doc: CircuitCrdtDocument): string {
  return canonicalJson({
    version: 1,
    peerId: doc.localPeerId,
    floor: doc.checkpointFloorHlc(),
    registers: doc.registerOps()
  });
}

export function deserializeCircuitCrdt(serialized: string, peerId: string): CircuitCrdtDocument {
  const doc = new CircuitCrdtDocument(peerId);
  const parsed = JSON.parse(serialized) as { version?: number; registers?: unknown };
  if (parsed.version !== 1 || !Array.isArray(parsed.registers)) throw new Error('Invalid serialized CRDT document.');
  doc.importOps(parsed.registers as CrdtOp[]);
  return doc;
}

/* ========================================================================== */
/* 0654. Reference reconciliation: no dangling wires after part deletion       */
/* ========================================================================== */

export interface WireEndpoint {
  partId: string;
  pin?: string | undefined;
}

function readEndpoints(fields: Record<string, unknown>): WireEndpoint[] {
  const raw = fields.endpoints ?? fields.ends ?? fields.a;
  const out: WireEndpoint[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!isPlainRecord(item)) continue;
      const partId = typeof item.partId === 'string' ? item.partId : typeof item.part === 'string' ? item.part : typeof item.k === 'string' ? item.k : '';
      if (partId) out.push({ partId, pin: typeof item.pin === 'string' ? item.pin : undefined });
    }
  } else if (isPlainRecord(raw) && typeof raw.k === 'string') {
    out.push({ partId: raw.k, pin: typeof raw.pin === 'string' ? raw.pin : undefined });
  }
  return out;
}

/**
 * Cascade-delete wires whose endpoint parts no longer exist. Deletion is a real
 * CRDT tombstone derived from the maximum of the part deletion and wire edit
 * timestamps, so every peer reaches the same result regardless of op order.
 */
export function reconcileCircuitReferences(doc: CircuitCrdtDocument): { removedWires: string[]; keptWires: number } {
  const removedWires: string[] = [];
  const deletedParts = new Map<string, HlcTimestamp>();
  for (const id of doc.entityIds()) {
    if (doc.isDeleted(id)) {
      const del = doc.registerOps().find((op) => op.entityId === id && op.field === CRDT_DELETED_FIELD);
      if (del) deletedParts.set(id, del.hlc);
    }
  }
  if (deletedParts.size === 0) {
    return { removedWires, keptWires: doc.entityIds().filter((id) => doc.getEntity(id)?.kind === 'wire').length };
  }
  for (const id of doc.entityIds()) {
    const entity = doc.getEntity(id);
    if (!entity || entity.kind !== 'wire') continue;
    const endpoints = readEndpoints(entity.fields);
    let base: HlcTimestamp | null = null;
    for (const endpoint of endpoints) {
      const partDelete = deletedParts.get(endpoint.partId);
      if (partDelete && (!base || compareHlc(partDelete, base) > 0)) base = partDelete;
    }
    if (!base) continue;
    const wireRegs = doc.registerOps().filter((op) => op.entityId === id);
    for (const reg of wireRegs) if (compareHlc(reg.hlc, base) > 0) base = reg.hlc;
    const cascadeHlc: HlcTimestamp = { wallMs: base.wallMs, counter: base.counter + 1, peerId: 'zz-cascade' };
    const op: CrdtOp = {
      id: makeCrdtOpId(cascadeHlc, id, CRDT_DELETED_FIELD),
      hlc: cascadeHlc,
      entityId: id,
      kind: 'wire',
      field: CRDT_DELETED_FIELD,
      value: true
    };
    if (doc.apply(op).applied) removedWires.push(id);
  }
  return { removedWires, keptWires: doc.entityIds().filter((id) => doc.getEntity(id)?.kind === 'wire').length };
}

/* ========================================================================== */
/* 0655. Tombstone compaction with snapshot checkpoints                       */
/* ========================================================================== */

export interface CompactionOptions {
  /** Last seen HLC of every peer. Compaction never drops tombstones above the minimum ack. */
  peerAcks: HlcTimestamp[];
  nowMs?: number;
}

export interface CompactionResult {
  document: CircuitCrdtDocument;
  checkpoint: CrdtCheckpoint;
  droppedTombstones: number;
  keptTombstones: number;
}

/** Compact tombstones/history only up to the oldest acknowledged peer timestamp. */
export function compactCircuitCrdt(doc: CircuitCrdtDocument, options: CompactionOptions): CompactionResult {
  const acks = options.peerAcks.filter(isHlcTimestamp);
  if (acks.length === 0) throw new Error('Compaction requires at least one peer acknowledgement.');
  const floor = acks.reduce((acc, ack) => (compareHlc(ack, acc) < 0 ? ack : acc));
  let dropped = 0;
  let kept = 0;
  const registers = doc.registerOps();
  // A dropped tombstone must take its superseded registers with it, otherwise
  // the entity would look alive again after compaction.
  const dropKeys = new Set<string>();
  for (const op of registers) {
    const isTombstone = op.field === CRDT_DELETED_FIELD || op.value === null;
    if (isTombstone && compareHlc(op.hlc, floor) <= 0) {
      dropped++;
      for (const other of registers) {
        if (other.entityId === op.entityId && compareHlc(other.hlc, op.hlc) <= 0) {
          dropKeys.add(`${other.entityId}\u0000${other.field}`);
        }
      }
    }
  }
  const keptRegisters: CrdtOp[] = [];
  for (const op of registers) {
    const isTombstone = op.field === CRDT_DELETED_FIELD || op.value === null;
    if (dropKeys.has(`${op.entityId}\u0000${op.field}`)) continue;
    if (isTombstone) kept++;
    keptRegisters.push(op);
  }
  const checkpoint: CrdtCheckpoint = {
    version: 1,
    floor: { ...floor },
    createdAtMs: options.nowMs ?? Date.now(),
    registers: keptRegisters.map((op) => ({ ...op, hlc: { ...op.hlc } })),
    state: doc.snapshot()
  };
  const next = new CircuitCrdtDocument(doc.localPeerId);
  next.installCheckpoint(checkpoint);
  return { document: next, checkpoint, droppedTombstones: dropped, keptTombstones: kept };
}

/** True when a peer's last seen timestamp predates the checkpoint and must resync from a snapshot. */
export function needsSnapshotResync(peerLastSeen: HlcTimestamp, checkpoint: CrdtCheckpoint): boolean {
  return compareHlc(peerLastSeen, checkpoint.floor) < 0;
}

/* ========================================================================== */
/* 0656. Bounded offline op queue persisted until acknowledged                */
/* ========================================================================== */

export interface QueuedCrdtOp {
  id: string;
  op: CrdtOp;
  queuedAtMs: number;
}

export interface OfflineQueuePersistence {
  load(): Promise<QueuedCrdtOp[]>;
  save(ops: QueuedCrdtOp[]): Promise<void>;
}

export interface OfflineQueueOptions {
  maxOps?: number;
  persistence?: OfflineQueuePersistence;
  now?: () => number;
}

export interface EnqueueResult {
  accepted: boolean;
  coalesced: number;
  evicted: QueuedCrdtOp[];
}

/** FIFO queue that coalesces superseded ops for the same register and caps total size. */
export class OfflineOpQueue {
  private ops: QueuedCrdtOp[] = [];
  private readonly maxOps: number;
  private readonly persistence: OfflineQueuePersistence | undefined;
  private readonly now: () => number;

  constructor(options: OfflineQueueOptions = {}) {
    this.maxOps = Math.max(1, Math.floor(options.maxOps ?? 500));
    this.persistence = options.persistence;
    this.now = options.now ?? (() => Date.now());
  }

  get size(): number {
    return this.ops.length;
  }

  enqueue(op: CrdtOp): EnqueueResult {
    let coalesced = 0;
    let supersededByQueued = false;
    const key = registerKey(op.entityId, op.field);
    this.ops = this.ops.filter((queued) => {
      if (registerKey(queued.op.entityId, queued.op.field) !== key) return true;
      coalesced++;
      if (compareHlc(queued.op.hlc, op.hlc) > 0) {
        supersededByQueued = true;
        return true; // a newer op for this register is already queued
      }
      return false;
    });
    if (!supersededByQueued) this.ops.push({ id: op.id, op, queuedAtMs: this.now() });
    const evicted: QueuedCrdtOp[] = [];
    while (this.ops.length > this.maxOps) {
      const oldest = this.ops.shift();
      if (oldest) evicted.push(oldest);
    }
    return { accepted: !supersededByQueued && evicted.every((e) => e.id !== op.id), coalesced, evicted };
  }

  ack(ids: ReadonlyArray<string>): number {
    const ackSet = new Set(ids);
    const before = this.ops.length;
    this.ops = this.ops.filter((queued) => !ackSet.has(queued.id));
    return before - this.ops.length;
  }

  pending(): QueuedCrdtOp[] {
    return this.ops.map((queued) => ({ ...queued, op: { ...queued.op, hlc: { ...queued.op.hlc } } }));
  }

  async load(): Promise<number> {
    if (!this.persistence) return 0;
    const stored = await this.persistence.load();
    this.ops = stored.filter((queued) => queued && queued.op && validateCrdtOpShape(queued.op).ok).slice(-this.maxOps);
    return this.ops.length;
  }

  async flush(): Promise<number> {
    if (!this.persistence) return 0;
    await this.persistence.save(this.pending());
    return this.ops.length;
  }
}

/** IndexedDB-backed persistence for the offline op queue. */
export function createIndexedDbOfflineQueuePersistence(
  key = 'schemarick:collab:offline-ops'
): OfflineQueuePersistence {
  return {
    async load(): Promise<QueuedCrdtOp[]> {
      const { idbGet } = await import('./idb-store.ts');
      const stored = await idbGet<QueuedCrdtOp[]>(key);
      return Array.isArray(stored) ? stored : [];
    },
    async save(ops: QueuedCrdtOp[]): Promise<void> {
      const { idbSet } = await import('./idb-store.ts');
      const ok = await idbSet(key, ops);
      if (!ok) throw new Error('Could not persist pending collaboration operations to IndexedDB.');
    }
  };
}

/* ========================================================================== */
/* 0662. Remote op schema validation                                          */
/* ========================================================================== */

export type CrdtFieldType = 'number' | 'string' | 'boolean' | 'string-array' | 'json';

export interface CircuitOpSchema {
  parts: Record<string, Record<string, CrdtFieldType>>;
  wires: Record<string, Record<string, CrdtFieldType>>;
  maxValueBytes?: number;
}

export type RemoteOpValidation = { ok: true; op: CrdtOp } | { ok: false; reason: string };

function valueMatchesType(value: unknown, type: CrdtFieldType): boolean {
  switch (type) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
      return typeof value === 'string';
    case 'boolean':
      return typeof value === 'boolean';
    case 'string-array':
      return Array.isArray(value) && value.every((v) => typeof v === 'string');
    case 'json':
      return value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || Array.isArray(value) || isPlainRecord(value);
  }
}

/** Validate a remote op against the project schema before it can touch local state. */
export function validateRemoteOp(raw: unknown, schema: CircuitOpSchema): RemoteOpValidation {
  const shape = validateCrdtOpShape(raw);
  if (!shape.ok || !isPlainRecord(raw)) return { ok: false, reason: shape.reason ?? 'invalid operation' };
  const entityId = raw.entityId as string;
  const kind = raw.kind as CircuitEntityKind;
  const field = raw.field as string;
  const registry = kind === 'part' ? schema.parts : schema.wires;
  if (!Object.prototype.hasOwnProperty.call(registry, entityId)) {
    return { ok: false, reason: `unknown ${kind} entity "${entityId}"` };
  }
  if (field !== CRDT_DELETED_FIELD) {
    const fields = registry[entityId];
    if (!fields) return { ok: false, reason: `unknown ${kind} entity "${entityId}"` };
    if (!Object.prototype.hasOwnProperty.call(fields, field)) {
      return { ok: false, reason: `unknown field "${field}" for ${kind} "${entityId}"` };
    }
    const fieldType = fields[field];
    if (!fieldType || !valueMatchesType(raw.value, fieldType)) {
      return { ok: false, reason: `field "${field}" on ${kind} "${entityId}" has the wrong type` };
    }
  } else if (raw.value !== true) {
    return { ok: false, reason: 'delete tombstones must carry value true' };
  }
  let bytes: number;
  try {
    bytes = new TextEncoder().encode(JSON.stringify(raw.value)).byteLength;
  } catch {
    return { ok: false, reason: 'operation value is not serializable' };
  }
  if (bytes > (schema.maxValueBytes ?? 64 * 1024)) return { ok: false, reason: 'operation value exceeds the size limit' };
  return {
    ok: true,
    op: {
      id: String(raw.id),
      hlc: { ...(raw.hlc as HlcTimestamp) },
      entityId,
      kind,
      field,
      value: raw.value
    }
  };
}

/* ========================================================================== */
/* 0663. Oversized / malformed peer messages: reject and disconnect           */
/* ========================================================================== */

export const COLLAB_MAX_MESSAGE_BYTES = 256 * 1024;
export const COLLAB_MAX_OPS_PER_MESSAGE = 512;
export const COLLAB_MAX_PEER_STRIKES = 3;

export interface CollabPeerEnvelope {
  type: 'ops' | 'presence' | 'cursor' | 'ack' | 'snapshot-request' | 'snapshot';
  peerId: string;
  seq: number;
  ops?: CrdtOp[];
  payload?: Record<string, unknown>;
}

export interface PeerGuardDecision {
  ok: boolean;
  reason?: string;
  disconnect: boolean;
  strikes: number;
  duplicate: boolean;
  envelope?: CollabPeerEnvelope;
}

export interface PeerGuardOptions {
  maxMessageBytes?: number;
  maxOpsPerMessage?: number;
  maxStrikes?: number;
  schema?: CircuitOpSchema;
}

export class PeerMessageGuard {
  private readonly strikes = new Map<string, number>();
  private readonly lastSeq = new Map<string, number>();
  private readonly maxBytes: number;
  private readonly maxOps: number;
  private readonly maxStrikes: number;
  private readonly schema: CircuitOpSchema | undefined;

  constructor(options: PeerGuardOptions = {}) {
    this.maxBytes = Math.max(1, options.maxMessageBytes ?? COLLAB_MAX_MESSAGE_BYTES);
    this.maxOps = Math.max(1, options.maxOpsPerMessage ?? COLLAB_MAX_OPS_PER_MESSAGE);
    this.maxStrikes = Math.max(1, options.maxStrikes ?? COLLAB_MAX_PEER_STRIKES);
    this.schema = options.schema;
  }

  inspect(transportPeerId: string, raw: unknown): PeerGuardDecision {
    const reject = (peerId: string, reason: string): PeerGuardDecision => {
      const strikes = (this.strikes.get(peerId) ?? 0) + 1;
      this.strikes.set(peerId, strikes);
      return { ok: false, reason, disconnect: strikes >= this.maxStrikes, strikes, duplicate: false };
    };
    if (typeof transportPeerId !== 'string' || !HLC_PEER_RE.test(transportPeerId)) {
      return { ok: false, reason: 'invalid peer id', disconnect: true, strikes: this.maxStrikes, duplicate: false };
    }
    let serialized: string;
    try {
      serialized = JSON.stringify(raw);
    } catch {
      return reject(transportPeerId, 'message is not serializable');
    }
    if (typeof serialized !== 'string') return reject(transportPeerId, 'message is not JSON');
    if (new TextEncoder().encode(serialized).byteLength > this.maxBytes) {
      return reject(transportPeerId, `message exceeds ${this.maxBytes} bytes`);
    }
    if (!isPlainRecord(raw) || hasForbiddenKeys(raw)) return reject(transportPeerId, 'message is not a plain object');
    if (raw.peerId !== transportPeerId) return reject(transportPeerId, 'message peer id does not match the transport');
    if (!Number.isInteger(raw.seq) || (raw.seq as number) < 0) return reject(transportPeerId, 'message sequence is invalid');
    const allowed = ['ops', 'presence', 'cursor', 'ack', 'snapshot-request', 'snapshot'] as const;
    if (typeof raw.type !== 'string' || !(allowed as readonly string[]).includes(raw.type)) {
      return reject(transportPeerId, 'message type is unsupported');
    }
    const seq = raw.seq as number;
    const last = this.lastSeq.get(transportPeerId);
    if (last !== undefined && seq <= last) {
      return { ok: false, reason: 'duplicate sequence', disconnect: false, strikes: this.strikes.get(transportPeerId) ?? 0, duplicate: true };
    }
    this.lastSeq.set(transportPeerId, seq);

    let ops: CrdtOp[] | undefined;
    if (raw.type === 'ops') {
      if (!Array.isArray(raw.ops) || raw.ops.length === 0) return reject(transportPeerId, 'ops message has no operations');
      if (raw.ops.length > this.maxOps) return reject(transportPeerId, `ops message exceeds ${this.maxOps} operations`);
      ops = [];
      for (const candidate of raw.ops) {
        if (this.schema) {
          const validated = validateRemoteOp(candidate, this.schema);
          if (!validated.ok) return reject(transportPeerId, validated.reason);
          ops.push(validated.op);
        } else {
          const shape = validateCrdtOpShape(candidate);
          if (!shape.ok || !isPlainRecord(candidate)) return reject(transportPeerId, shape.reason ?? 'invalid operation');
          ops.push(candidate as unknown as CrdtOp);
        }
      }
    }
    const payload = isPlainRecord(raw.payload) && !hasForbiddenKeys(raw.payload) ? raw.payload : undefined;
    if ((raw.type === 'presence' || raw.type === 'cursor') && !payload) {
      return reject(transportPeerId, `${raw.type} message needs a plain payload`);
    }
    this.strikes.set(transportPeerId, 0);
    return {
      ok: true,
      disconnect: false,
      strikes: 0,
      duplicate: false,
      envelope: {
        type: raw.type as CollabPeerEnvelope['type'],
        peerId: transportPeerId,
        seq,
        ...(ops ? { ops } : {}),
        ...(payload ? { payload } : {})
      }
    };
  }

  strikesFor(peerId: string): number {
    return this.strikes.get(peerId) ?? 0;
  }

  reset(peerId: string): void {
    this.strikes.delete(peerId);
    this.lastSeq.delete(peerId);
  }
}

/* ========================================================================== */
/* 0682. 30-minute network partition merge                                    */
/* ========================================================================== */

export const PARTITION_MERGE_WINDOW_MS = 30 * 60_000;

export interface PartitionMergeResult {
  merged: CircuitCrdtDocument;
  partitionMs: number;
  localOps: number;
  remoteOps: number;
  conflicts: number;
  converged: boolean;
}

/**
 * Merge two peers that edited independently during a partition. The HLC keeps
 * logical time monotonic across the gap, and register LWW ordering makes the
 * merge independent of which side is merged first.
 */
export function mergeAfterPartition(
  local: CircuitCrdtDocument,
  remote: CircuitCrdtDocument,
  partitionMs: number = PARTITION_MERGE_WINDOW_MS
): PartitionMergeResult {
  const localOps = local.exportOps();
  const remoteOps = remote.exportOps();
  const merged = new CircuitCrdtDocument(local.localPeerId);
  merged.importOps([...localOps, ...remoteOps]);
  const remoteFirst = new CircuitCrdtDocument(remote.localPeerId);
  remoteFirst.importOps([...remoteOps, ...localOps]);
  const a = canonicalJson(merged.snapshot());
  const b = canonicalJson(remoteFirst.snapshot());
  const writers = new Map<string, Set<string>>();
  for (const op of [...localOps, ...remoteOps]) {
    const key = `${op.entityId}\u0000${op.field}`;
    const set = writers.get(key) ?? new Set<string>();
    set.add(op.id);
    writers.set(key, set);
  }
  let conflicts = 0;
  for (const set of writers.values()) if (set.size > 1) conflicts++;
  return {
    merged,
    partitionMs,
    localOps: localOps.length,
    remoteOps: remoteOps.length,
    conflicts,
    converged: a === b
  };
}

/* ========================================================================== */
/* 0690. Five-client concurrent PCB edit simulation (pure model)              */
/* ========================================================================== */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MultiClientSimOptions {
  clients?: number;
  rounds?: number;
  seed?: number;
  duplicateRate?: number;
}

export interface MultiClientSimResult {
  clients: number;
  rounds: number;
  totalOps: number;
  deliveredOps: number;
  duplicates: number;
  converged: boolean;
  conflicts: number;
}

/** Simulates N editors making conflicting part/wire edits with reordered, duplicated delivery. */
export function simulateMultiClientPcbEdits(options: MultiClientSimOptions = {}): MultiClientSimResult {
  const clientCount = Math.max(2, Math.floor(options.clients ?? 5));
  const rounds = Math.max(1, Math.floor(options.rounds ?? 60));
  const duplicateRate = Math.max(0, Math.min(1, options.duplicateRate ?? 0.25));
  const random = mulberry32(options.seed ?? 0x5eed);
  const docs: CircuitCrdtDocument[] = [];
  for (let i = 0; i < clientCount; i++) docs.push(new CircuitCrdtDocument(`peer-${i}`));
  const inbox: CrdtOp[][] = Array.from({ length: clientCount }, () => []);

  for (let round = 0; round < rounds; round++) {
    const author = Math.floor(random() * clientCount);
    const doc = docs[author];
    if (!doc) continue;
    const partId = `U${1 + Math.floor(random() * 3)}`;
    const fieldPick = Math.floor(random() * 4);
    const op =
      fieldPick === 0
        ? doc.localSet(partId, 'part', 'x', Math.round(random() * 100))
        : fieldPick === 1
        ? doc.localSet(partId, 'part', 'y', Math.round(random() * 100))
        : fieldPick === 2
        ? doc.localSet(partId, 'part', 'value', `${Math.round(random() * 10)}k`)
        : doc.localSet(partId, 'part', 'net', `N${Math.floor(random() * 3)}`);
    for (let target = 0; target < clientCount; target++) {
      if (target === author) continue;
      const targetInbox = inbox[target];
      if (!targetInbox) continue;
      targetInbox.push(op);
      if (random() < duplicateRate) targetInbox.push(op);
    }
  }

  let delivered = 0;
  let duplicates = 0;
  const registerWriters = new Map<string, Set<string>>();
  const noteOp = (op: CrdtOp): void => {
    const key = `${op.entityId}\u0000${op.field}`;
    const writers = registerWriters.get(key) ?? new Set<string>();
    writers.add(op.id);
    registerWriters.set(key, writers);
  };
  for (let target = 0; target < clientCount; target++) {
    const queue = inbox[target];
    const targetDoc = docs[target];
    if (!queue || !targetDoc) continue;
    // Fisher-Yates reordering to emulate an unreliable network.
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const a = queue[i];
      const b = queue[j];
      if (a === undefined || b === undefined) continue;
      queue[i] = b;
      queue[j] = a;
    }
    const seen = new Set<string>();
    for (const op of queue) {
      if (seen.has(op.id)) {
        duplicates++;
        continue;
      }
      seen.add(op.id);
      noteOp(op);
      if (targetDoc.apply(op).applied) delivered++;
    }
  }

  // Anti-entropy: everyone merges everyone else until stable.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < clientCount; i++) {
      const dest = docs[i];
      for (let j = 0; j < clientCount; j++) {
        if (i === j) continue;
        const source = docs[j];
        if (!dest || !source) continue;
        dest.importOps(source.exportOps());
      }
    }
  }
  const firstDoc = docs[0];
  const first = firstDoc ? canonicalJson(firstDoc.snapshot()) : '';
  const converged = docs.every((doc) => canonicalJson(doc.snapshot()) === first);
  let conflicts = 0;
  for (const writers of registerWriters.values()) if (writers.size > 1) conflicts++;
  return {
    clients: clientCount,
    rounds,
    totalOps: rounds,
    deliveredOps: delivered,
    duplicates,
    converged,
    conflicts
  };
}

/* ========================================================================== */
/* 0698. Conflict rules, offline guarantees, and Git interop documentation     */
/* ========================================================================== */

export const COLLAB_CONFLICT_RULES_MD = `# Schemarick collaboration rules

## Ordering
- Every operation carries a Hybrid Logical Clock (HLC): wall time, logical
  counter, and peer id. HLCs are totally ordered and stay monotonic even when a
  peer's wall clock jumps backwards or far forwards (remote clocks are clamped).
- Each (entity, field) pair is an independent last-write-wins register. The
  higher HLC wins; equal clocks break ties by peer id. Merges are commutative,
  associative, and idempotent, so delivery order and duplicates do not matter.

## Concurrent edits
- Part position, value, net assignment, and wire bendpoints are separate
  registers: moving a part never overwrites a concurrent value edit.
- Deleting an entity writes a tombstone register. A later edit does not
  resurrect it; an explicit upsert with a higher HLC does.
- Wires whose endpoint part is gone are cascade-deleted with a deterministic
  tombstone derived from the highest involved HLC, so no peer ever observes a
  dangling wire reference.

## Offline sync
- Unacknowledged operations are queued in IndexedDB, coalesced per register,
  and capped (oldest operations are evicted first; evictions are reported).
- On reconnect, the client sends its HLC and queued ops. Ops below a peer's
  snapshot checkpoint are ignored because the checkpoint already contains them.
- Tombstones are only compacted up to the minimum acknowledged peer HLC, so an
  offline peer can always catch up without losing deletions.

## Git interop
- The workspace is committed as canonical JSON with sorted keys so diffs only
  show meaningful hardware changes.
- Git bundles export commits with snapshots; patch bundles export unified diffs
  for GitHub/GitLab review.
- Unresolved conflict markers block committing in the UI until resolved.
`;

export const GIT_INTEROP_WORKFLOW_MD = `# Git interop workflow

1. Stage Board/Schematic/PCB/firmware changes in the Git modal.
2. Commit to the current branch (author + non-empty message required).
3. Export a Git bundle (full snapshots) or a patch bundle (unified diffs).
4. Import the bundle in another workspace or push the patches to GitHub/GitLab.
5. Merge branches in the modal; checkout and merge are atomic and roll back on
   failure, and branch deletion refuses unmerged commits unless forced.
`;
