/* Collaboration session hardening: reconnect backoff, connection state display,
 * cursor throttling, local-only undo, presence timeouts, sync metrics, echo-loop
 * protection, permission revocation, region/simulation locks, project teardown,
 * and offline fallback (strict TS, zero deps).
 */

export type CollaborationRole = 'viewer' | 'commenter' | 'editor' | 'owner';

export const ROLE_RANK: Record<CollaborationRole, number> = { viewer: 0, commenter: 1, editor: 2, owner: 3 };

export function canWrite(role: CollaborationRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK.editor;
}

/* ========================================================================== */
/* 0657. Exponential backoff with jitter                                       */
/* ========================================================================== */

export interface BackoffOptions {
  baseMs?: number;
  maxMs?: number;
  jitterRatio?: number;
  random?: () => number;
}

/** Exponential backoff with symmetric jitter, capped at `maxMs`. */
export function computeReconnectDelay(attempt: number, options: BackoffOptions = {}): number {
  const base = Math.max(1, options.baseMs ?? 500);
  const max = Math.max(base, options.maxMs ?? 30_000);
  const jitter = Math.min(1, Math.max(0, options.jitterRatio ?? 0.3));
  const random = options.random ?? Math.random;
  const step = Math.max(0, Math.min(20, Math.floor(Number.isFinite(attempt) ? attempt : 0)));
  const raw = Math.min(max, base * 2 ** step);
  const spread = raw * jitter;
  const value = raw - spread + random() * spread * 2;
  return Math.round(Math.max(0, Math.min(max, value)));
}

/** Deterministic reconnect schedule used by tests and diagnostics. */
export function buildReconnectSchedule(attempts: number, options: BackoffOptions = {}): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(0, attempts); i++) out.push(computeReconnectDelay(i, options));
  return out;
}

/* ========================================================================== */
/* 0658. Connection state display model                                       */
/* ========================================================================== */

export type ConnectionMode = 'synced' | 'syncing' | 'offline' | 'conflict' | 'read-only';

export interface ConnectionStateInput {
  connected: boolean;
  pendingOps: number;
  conflicts: number;
  role: CollaborationRole;
  syncing?: boolean;
}

export interface ConnectionStateDisplay {
  mode: ConnectionMode;
  label: string;
  tone: 'ok' | 'busy' | 'warn' | 'danger' | 'muted';
  canEdit: boolean;
  pendingOps: number;
}

/** Unambiguous status line: Synced / Syncing / Offline — queued N edits / Conflict / Read-only. */
export function describeConnectionState(input: ConnectionStateInput): ConnectionStateDisplay {
  const pending = Math.max(0, Math.floor(input.pendingOps || 0));
  const conflicts = Math.max(0, Math.floor(input.conflicts || 0));
  const editable = canWrite(input.role);
  const base = { canEdit: editable, pendingOps: pending };
  if (!editable) return { ...base, mode: 'read-only', label: 'Read-only', tone: 'muted' };
  if (conflicts > 0) return { ...base, mode: 'conflict', label: `Conflict (${conflicts})`, tone: 'danger' };
  if (!input.connected) {
    return {
      ...base,
      mode: 'offline',
      label: pending > 0 ? `Offline — queued ${pending} edit${pending === 1 ? '' : 's'}` : 'Offline',
      tone: 'warn'
    };
  }
  if (input.syncing || pending > 0) return { ...base, mode: 'syncing', label: `Syncing (${pending})`, tone: 'busy' };
  return { ...base, mode: 'synced', label: 'Synced', tone: 'ok' };
}

/* ========================================================================== */
/* 0659. Remote cursor throttling (<= 20 Hz)                                   */
/* ========================================================================== */

export interface RemoteCursor {
  peerId: string;
  x: number;
  y: number;
  selection?: string[];
  color?: string;
}

export const REMOTE_CURSOR_MAX_HZ = 20;
export const REMOTE_CURSOR_MIN_INTERVAL_MS = 1000 / REMOTE_CURSOR_MAX_HZ;

/** Coalesces high-frequency remote cursor updates; the newest position is never lost. */
export class CursorThrottle {
  private lastSentMs = -Infinity;
  private pending: RemoteCursor | null = null;
  private sentCount = 0;
  private readonly minIntervalMs: number;
  private readonly now: () => number;

  constructor(minIntervalMs: number = REMOTE_CURSOR_MIN_INTERVAL_MS, now: () => number = () => Date.now()) {
    this.minIntervalMs = minIntervalMs;
    this.now = now;
  }

  offer(cursor: RemoteCursor): RemoteCursor | null {
    const ts = this.now();
    if (ts - this.lastSentMs >= this.minIntervalMs) {
      this.lastSentMs = ts;
      this.pending = null;
      this.sentCount++;
      return { ...cursor };
    }
    this.pending = { ...cursor };
    return null;
  }

  /** Call from an animation frame / timer to deliver the trailing update. */
  flush(): RemoteCursor | null {
    if (!this.pending) return null;
    const ts = this.now();
    if (ts - this.lastSentMs < this.minIntervalMs) return null;
    const cursor = this.pending;
    this.pending = null;
    this.lastSentMs = ts;
    this.sentCount++;
    return cursor;
  }

  sent(): number {
    return this.sentCount;
  }
}

/* ========================================================================== */
/* 0660. Undo/redo scoped strictly to the local user                           */
/* ========================================================================== */

export interface ScopedEdit<T> {
  id: string;
  peerId: string;
  origin: 'local' | 'remote';
  payload: T;
  inverse: T;
}

/** Undo stack that ignores remote operations entirely. */
export class LocalOnlyUndoStack<T> {
  private undoStack: ScopedEdit<T>[] = [];
  private redoStack: ScopedEdit<T>[] = [];
  private readonly localPeerId: string;

  constructor(localPeerId: string) {
    this.localPeerId = localPeerId;
  }

  record(edit: ScopedEdit<T>): boolean {
    if (edit.origin !== 'local' || edit.peerId !== this.localPeerId) return false;
    this.undoStack.push(edit);
    this.redoStack = [];
    return true;
  }

  undo(): T | null {
    const edit = this.undoStack.pop();
    if (!edit) return null;
    this.redoStack.push(edit);
    return edit.inverse;
  }

  redo(): T | null {
    const edit = this.redoStack.pop();
    if (!edit) return null;
    this.undoStack.push(edit);
    return edit.payload;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  depth(): { undo: number; redo: number } {
    return { undo: this.undoStack.length, redo: this.redoStack.length };
  }
}

/* ========================================================================== */
/* 0665. Presence timeouts / ghost cursor cleanup                              */
/* ========================================================================== */

export interface PresenceEntry {
  peerId: string;
  name?: string | undefined;
  lastSeenMs: number;
}

/** Tracks collaborator presence and expires ghost cursors after a TTL. */
export class PresenceRegistry {
  private peers = new Map<string, PresenceEntry>();
  private readonly ttlMs: number;

  constructor(ttlMs: number = 15_000) {
    this.ttlMs = ttlMs;
  }

  heartbeat(peerId: string, nowMs: number, name?: string): void {
    this.peers.set(peerId, { peerId, name, lastSeenMs: nowMs });
  }

  remove(peerId: string): boolean {
    return this.peers.delete(peerId);
  }

  /** Drops stale peers and returns the removed peer ids. */
  tick(nowMs: number): string[] {
    const removed: string[] = [];
    for (const [peerId, entry] of this.peers) {
      if (nowMs - entry.lastSeenMs > this.ttlMs) {
        this.peers.delete(peerId);
        removed.push(peerId);
      }
    }
    return removed.sort();
  }

  active(nowMs: number): PresenceEntry[] {
    return [...this.peers.values()]
      .filter((p) => nowMs - p.lastSeenMs <= this.ttlMs)
      .sort((a, b) => (a.peerId < b.peerId ? -1 : 1))
      .map((p) => ({ ...p }));
  }

  isActive(peerId: string, nowMs: number): boolean {
    const entry = this.peers.get(peerId);
    return Boolean(entry && nowMs - entry.lastSeenMs <= this.ttlMs);
  }
}

/* ========================================================================== */
/* 0685. Sync metrics                                                         */
/* ========================================================================== */

export interface SyncMetricsSnapshot {
  latencyMsP50: number;
  latencyMsP95: number;
  pendingOps: number;
  droppedPackets: number;
  crdtDocBytes: number;
  appliedOps: number;
  samples: number;
}

/** Bounded metric collector for latency, pending ops, dropped packets and doc size. */
export class SyncMetricsCollector {
  private latencies: number[] = [];
  private pending = 0;
  private dropped = 0;
  private docBytes = 0;
  private applied = 0;
  private readonly maxSamples: number;

  constructor(maxSamples: number = 256) {
    this.maxSamples = maxSamples;
  }

  recordLatency(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    this.latencies.push(ms);
    if (this.latencies.length > this.maxSamples) this.latencies.shift();
  }

  recordDropped(count = 1): void {
    this.dropped += Math.max(0, Math.floor(count));
  }

  recordApplied(count = 1): void {
    this.applied += Math.max(0, Math.floor(count));
  }

  setPending(count: number): void {
    this.pending = Math.max(0, Math.floor(count));
  }

  setDocSize(bytes: number): void {
    this.docBytes = Math.max(0, Math.floor(bytes));
  }

  snapshot(): SyncMetricsSnapshot {
    const sorted = [...this.latencies].sort((a, b) => a - b);
    const pct = (p: number): number => {
      if (sorted.length === 0) return 0;
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
      return Math.round((sorted[idx] ?? 0) * 100) / 100;
    };
    return {
      latencyMsP50: pct(50),
      latencyMsP95: pct(95),
      pendingOps: this.pending,
      droppedPackets: this.dropped,
      crdtDocBytes: this.docBytes,
      appliedOps: this.applied,
      samples: sorted.length
    };
  }

  reset(): void {
    this.latencies = [];
    this.pending = 0;
    this.dropped = 0;
    this.docBytes = 0;
    this.applied = 0;
  }
}

/* ========================================================================== */
/* 0686. Echo-loop / amplification protection                                  */
/* ========================================================================== */

export interface EchoDecision {
  forward: boolean;
  reason?: 'echo' | 'amplification';
  hops: number;
}

/** Drops replayed messages and rate-limits fan-out per origin peer. */
export class EchoLoopGuard {
  private seen = new Map<string, number>();
  private forwards = new Map<string, number[]>();
  private readonly ttlMs: number;
  private readonly maxForwardsPerOrigin: number;
  private readonly windowMs: number;

  constructor(ttlMs: number = 60_000, maxForwardsPerOrigin: number = 200, windowMs: number = 10_000) {
    this.ttlMs = ttlMs;
    this.maxForwardsPerOrigin = maxForwardsPerOrigin;
    this.windowMs = windowMs;
  }

  decide(originPeerId: string, messageId: string, nowMs: number): EchoDecision {
    for (const [key, ts] of this.seen) {
      if (nowMs - ts > this.ttlMs) this.seen.delete(key);
    }
    const key = `${originPeerId}:${messageId}`;
    const previous = this.seen.get(key);
    if (previous !== undefined) return { forward: false, reason: 'echo', hops: 1 };
    this.seen.set(key, nowMs);

    const cutoff = nowMs - this.windowMs;
    const hits = (this.forwards.get(originPeerId) ?? []).filter((ts) => ts > cutoff);
    if (hits.length >= this.maxForwardsPerOrigin) {
      return { forward: false, reason: 'amplification', hops: hits.length };
    }
    hits.push(nowMs);
    this.forwards.set(originPeerId, hits);
    return { forward: true, hops: hits.length };
  }

  size(): number {
    return this.seen.size;
  }
}

/* ========================================================================== */
/* 0688. Permission revocation                                                */
/* ========================================================================== */

export interface PeerSession {
  peerId: string;
  role: CollaborationRole;
  connected: boolean;
  writesInFlight: number;
}

export interface PermissionChangeResult {
  peerId: string;
  action: 'none' | 'downgrade' | 'disconnect';
  effectiveRole: CollaborationRole;
  revokeWriteToken: boolean;
  cancelInFlightWrites: number;
  notice: string;
}

/** Applies an immediate role change: writers are downgraded, viewers are disconnected. */
export function applyPermissionChange(peer: PeerSession, nextRole: CollaborationRole): PermissionChangeResult {
  if (!peer.connected) {
    return { peerId: peer.peerId, action: 'none', effectiveRole: nextRole, revokeWriteToken: false, cancelInFlightWrites: 0, notice: 'Peer already disconnected.' };
  }
  if (nextRole === 'viewer') {
    return {
      peerId: peer.peerId,
      action: 'disconnect',
      effectiveRole: 'viewer',
      revokeWriteToken: true,
      cancelInFlightWrites: peer.writesInFlight,
      notice: 'Revoked access: peer disconnected and write token invalidated.'
    };
  }
  const downgrade = ROLE_RANK[nextRole] < ROLE_RANK[peer.role];
  return {
    peerId: peer.peerId,
    action: downgrade ? 'downgrade' : 'none',
    effectiveRole: nextRole,
    revokeWriteToken: downgrade && !canWrite(nextRole),
    cancelInFlightWrites: downgrade && !canWrite(nextRole) ? peer.writesInFlight : 0,
    notice: downgrade ? `Peer downgraded to ${nextRole}.` : `Peer role set to ${nextRole}.`
  };
}

/* ========================================================================== */
/* 0689. Sheet / region locks                                                 */
/* ========================================================================== */

export interface RegionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RegionLock {
  id: string;
  sheetId: string;
  region: RegionRect;
  ownerPeerId: string;
  ownerName: string;
  acquiredAtMs: number;
  expiresAtMs: number;
  reason?: string | undefined;
}

function normalizeRect(rect: RegionRect): RegionRect {
  const x = Math.min(rect.x, rect.x + rect.w);
  const y = Math.min(rect.y, rect.y + rect.h);
  return { x, y, w: Math.abs(rect.w), h: Math.abs(rect.h) };
}

export function regionsOverlap(a: RegionRect, b: RegionRect): boolean {
  const ra = normalizeRect(a);
  const rb = normalizeRect(b);
  return ra.x < rb.x + rb.w && rb.x < ra.x + ra.w && ra.y < rb.y + rb.h && rb.y < ra.y + ra.h;
}

export type RegionLockResult = { ok: true; lock: RegionLock } | { ok: false; conflict: RegionLock };

/** Temporary locks for risky layout edits on a sheet or board region. */
export class RegionLockManager {
  private locks = new Map<string, RegionLock>();
  private counter = 0;

  acquire(input: {
    sheetId: string;
    region: RegionRect;
    ownerPeerId: string;
    ownerName: string;
    nowMs: number;
    ttlMs?: number;
    reason?: string;
  }): RegionLockResult {
    this.prune(input.nowMs);
    for (const existing of this.locks.values()) {
      if (existing.sheetId === input.sheetId && regionsOverlap(existing.region, input.region)) {
        return { ok: false, conflict: { ...existing } };
      }
    }
    const lock: RegionLock = {
      id: `lock_${++this.counter}`,
      sheetId: input.sheetId,
      region: normalizeRect(input.region),
      ownerPeerId: input.ownerPeerId,
      ownerName: input.ownerName,
      acquiredAtMs: input.nowMs,
      expiresAtMs: input.nowMs + Math.max(1_000, input.ttlMs ?? 5 * 60_000),
      reason: input.reason
    };
    this.locks.set(lock.id, lock);
    return { ok: true, lock: { ...lock } };
  }

  release(lockId: string, peerId: string): boolean {
    const lock = this.locks.get(lockId);
    if (!lock || lock.ownerPeerId !== peerId) return false;
    return this.locks.delete(lockId);
  }

  canEdit(peerId: string, sheetId: string, region: RegionRect, nowMs: number): boolean {
    this.prune(nowMs);
    for (const lock of this.locks.values()) {
      if (lock.sheetId !== sheetId) continue;
      if (lock.ownerPeerId === peerId) continue;
      if (regionsOverlap(lock.region, region)) return false;
    }
    return true;
  }

  activeLocks(sheetId: string, nowMs: number): RegionLock[] {
    this.prune(nowMs);
    return [...this.locks.values()].filter((l) => l.sheetId === sheetId).map((l) => ({ ...l }));
  }

  prune(nowMs: number): string[] {
    const removed: string[] = [];
    for (const [id, lock] of this.locks) {
      if (nowMs >= lock.expiresAtMs) {
        this.locks.delete(id);
        removed.push(id);
      }
    }
    return removed;
  }
}

/* ========================================================================== */
/* 0683. Collaborative simulation lock ownership                              */
/* ========================================================================== */

export interface SimulationLock {
  id: string;
  ownerPeerId: string;
  acquiredAtMs: number;
  expiresAtMs: number;
}

export type SimulationLockResult = { ok: true; lock: SimulationLock } | { ok: false; heldBy: SimulationLock };

/** Only one peer may start/stop/probe a shared simulation at a time. */
export class SimulationLockManager {
  private lock: SimulationLock | null = null;
  private counter = 0;

  acquire(ownerPeerId: string, nowMs: number, ttlMs = 10 * 60_000): SimulationLockResult {
    const current = this.current(nowMs);
    if (current && current.ownerPeerId !== ownerPeerId) return { ok: false, heldBy: { ...current } };
    const lock: SimulationLock = {
      id: `sim_${++this.counter}`,
      ownerPeerId,
      acquiredAtMs: nowMs,
      expiresAtMs: nowMs + Math.max(1_000, ttlMs)
    };
    this.lock = lock;
    return { ok: true, lock: { ...lock } };
  }

  release(lockId: string, peerId: string): boolean {
    if (!this.lock || this.lock.id !== lockId || this.lock.ownerPeerId !== peerId) return false;
    this.lock = null;
    return true;
  }

  /** Take over an expired lock (e.g. the owner's tab crashed). */
  stealIfExpired(ownerPeerId: string, nowMs: number, ttlMs?: number): SimulationLockResult {
    const current = this.current(nowMs);
    if (current) return { ok: false, heldBy: { ...current } };
    return this.acquire(ownerPeerId, nowMs, ttlMs);
  }

  canControl(peerId: string, nowMs: number): boolean {
    const current = this.current(nowMs);
    return !current || current.ownerPeerId === peerId;
  }

  current(nowMs: number): SimulationLock | null {
    if (this.lock && nowMs >= this.lock.expiresAtMs) this.lock = null;
    return this.lock ? { ...this.lock } : null;
  }
}

/* ========================================================================== */
/* 0687. Project switch teardown                                              */
/* ========================================================================== */

export interface CollaborationRoom {
  roomId: string;
  projectId: string;
  peers: Set<string>;
  presenceChannel: string;
  closed: boolean;
}

/** Tracks every room/presence channel so switching projects never leaks one. */
export class CollaborationSessionRegistry {
  private rooms = new Map<string, CollaborationRoom>();

  join(projectId: string, roomId: string, peerId: string): CollaborationRoom {
    let room = this.rooms.get(roomId);
    if (!room) {
      room = { roomId, projectId, peers: new Set(), presenceChannel: `presence:${roomId}`, closed: false };
      this.rooms.set(roomId, room);
    }
    room.peers.add(peerId);
    return room;
  }

  leave(roomId: string, peerId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    const removed = room.peers.delete(peerId);
    if (room.peers.size === 0) {
      room.closed = true;
      this.rooms.delete(roomId);
    }
    return removed;
  }

  activeRooms(): CollaborationRoom[] {
    return [...this.rooms.values()].filter((r) => !r.closed);
  }

  /** Closes every room and presence channel belonging to a project. */
  teardownProject(projectId: string): { closedRooms: string[]; removedPeers: number } {
    const closedRooms: string[] = [];
    let removedPeers = 0;
    for (const [roomId, room] of [...this.rooms]) {
      if (room.projectId !== projectId) continue;
      removedPeers += room.peers.size;
      room.peers.clear();
      room.closed = true;
      this.rooms.delete(roomId);
      closedRooms.push(roomId);
    }
    return { closedRooms: closedRooms.sort(), removedPeers };
  }
}

/* ========================================================================== */
/* 0684. Graceful solo/offline fallback                                        */
/* ========================================================================== */

export interface CollabModeInput {
  serverReachable: boolean;
  pendingOps: number;
  role: CollaborationRole | 'solo';
  hasLocalProject: boolean;
}

export interface CollabModeDecision {
  mode: 'collab' | 'offline-queue' | 'solo';
  canEdit: boolean;
  notice: string;
}

/** Falls back to queued offline editing (or plain solo editing) when the server is unreachable. */
export function resolveCollabMode(input: CollabModeInput): CollabModeDecision {
  if (!input.hasLocalProject) {
    return { mode: 'solo', canEdit: true, notice: 'No project loaded: solo editing.' };
  }
  const role: CollaborationRole = input.role === 'solo' ? 'owner' : input.role;
  if (input.serverReachable) {
    return {
      mode: 'collab',
      canEdit: canWrite(role),
      notice: canWrite(role) ? 'Collaboration connected.' : 'Connected read-only.'
    };
  }
  if (!canWrite(role)) {
    return { mode: 'solo', canEdit: false, notice: 'Server unreachable and your role is read-only: showing the cached copy.' };
  }
  return {
    mode: input.pendingOps > 0 ? 'offline-queue' : 'offline-queue',
    canEdit: true,
    notice: `Server unreachable: editing locally, ${Math.max(0, Math.floor(input.pendingOps))} queued edit(s) will sync on reconnect.`
  };
}
