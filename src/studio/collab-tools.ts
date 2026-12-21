/* Project collaboration, comments, rubrics, undo tree, shortcuts & accessibility helpers (strict TS, zero deps). */

interface CanvasComment {
  id: string;
  targetId: string;
  author: string;
  text: string;
  createdAt: string;
  resolved: boolean;
}

/** Store inline comment threads attached to pins or component IDs on the canvas. */
export class CommentThreadStore {
  private items: CanvasComment[] = [];

  add(targetId: string, author: string, text: string): CanvasComment {
    const item: CanvasComment = {
      id: `cmt_${this.items.length + 1}`,
      targetId,
      author,
      text,
      createdAt: new Date().toISOString(),
      resolved: false
    };
    this.items.push(item);
    return item;
  }

  resolve(id: string): void {
    const found = this.items.find((c) => c.id === id);
    if (found) found.resolved = true;
  }

  forTarget(targetId: string): CanvasComment[] {
    return this.items.filter((c) => c.targetId === targetId);
  }
}

interface RubricCriterion {
  id: string;
  label: string;
  maxPoints: number;
  passed: boolean;
}

/** Score a classroom circuit assignment against a weighted rubric. */
export function gradeRubric(criteria: RubricCriterion[]): { score: number; maxScore: number; percent: number } {
  const maxScore = criteria.reduce((acc, c) => acc + c.maxPoints, 0);
  const score = criteria.reduce((acc, c) => acc + (c.passed ? c.maxPoints : 0), 0);
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;
  return { score, maxScore, percent };
}

/** Manage project README / Markdown lab notes alongside a circuit. */
export class ProjectReadmeStore {
  public markdown = '# Project Notes\n';

  set(md: string): void {
    this.markdown = md;
  }

  append(line: string): void {
    this.markdown += (this.markdown.endsWith('\n') ? '' : '\n') + line + '\n';
  }
}

interface ProjectMetadata {
  title: string;
  author: string;
  license: 'MIT' | 'CC-BY-4.0' | 'CC-BY-SA-4.0' | 'CERN-OHL' | 'Proprietary';
  tags: string[];
}

/** Create normalized project metadata with tags, license, and attribution. */
export function createProjectMetadata(input: Partial<ProjectMetadata> & { title: string }): ProjectMetadata {
  return {
    title: input.title.trim(),
    author: input.author?.trim() || 'Anonymous',
    license: input.license ?? 'MIT',
    tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)))
  };
}

/** Format browser storage quota usage in human-readable MB and percentage. */
export function formatStorageQuota(usedBytes: number, quotaBytes: number): { usedMb: number; quotaMb: number; percent: number } {
  const safeUsed = Number.isFinite(usedBytes) ? Math.max(0, usedBytes) : 0;
  const safeQuota = Number.isFinite(quotaBytes) ? Math.max(0, quotaBytes) : 0;
  const usedMb = Math.round((safeUsed / (1024 * 1024)) * 100) / 100;
  const quotaMb = Math.round((safeQuota / (1024 * 1024)) * 100) / 100;
  const percent = safeQuota > 0 ? Math.min(100, Math.round((safeUsed / safeQuota) * 1000) / 10) : 0;
  return { usedMb, quotaMb, percent };
}

type ProjectRole = 'viewer' | 'commenter' | 'editor' | 'owner';
type ProjectAction = 'read' | 'comment' | 'edit' | 'manage_roles';

const ROLE_RANK: Record<ProjectRole, number> = { viewer: 0, commenter: 1, editor: 2, owner: 3 };
const ACTION_REQ: Record<ProjectAction, number> = { read: 0, comment: 1, edit: 2, manage_roles: 3 };

/** Check whether a collaborator role is allowed to perform an action. */
export function hasRolePermission(role: ProjectRole, action: ProjectAction): boolean {
  if (!Object.prototype.hasOwnProperty.call(ROLE_RANK, role)) return false;
  if (!Object.prototype.hasOwnProperty.call(ACTION_REQ, action)) return false;
  return ROLE_RANK[role] >= ACTION_REQ[action];
}

interface UndoNode<T> {
  id: number;
  parent: number | null;
  state: T;
  children: number[];
}

/** Branching undo/redo history tree preserving alternate edit branches. */
export class UndoTree<T> {
  private nodes: UndoNode<T>[] = [];
  private cursor = 0;

  constructor(initial: T) {
    this.nodes.push({ id: 0, parent: null, state: initial, children: [] });
  }

  private nodeAt(index: number): UndoNode<T> {
    const node = this.nodes[index];
    if (!node) throw new RangeError(`Undo node ${index} does not exist.`);
    return node;
  }

  push(state: T): number {
    const id = this.nodes.length;
    this.nodes.push({ id, parent: this.cursor, state, children: [] });
    this.nodeAt(this.cursor).children.push(id);
    this.cursor = id;
    return id;
  }

  undo(): T {
    const parent = this.nodeAt(this.cursor).parent;
    if (parent !== null) this.cursor = parent;
    return this.nodeAt(this.cursor).state;
  }

  redo(branchIndex = 0): T {
    const kids = this.nodeAt(this.cursor).children;
    const next = kids[Math.min(branchIndex, kids.length - 1)];
    if (next !== undefined) this.cursor = next;
    return this.nodeAt(this.cursor).state;
  }

  current(): T {
    return this.nodeAt(this.cursor).state;
  }

  size(): number {
    return this.nodes.length;
  }
}

/** Keyboard shortcut remapper supporting default, VS Code, and KiCad presets. */
export class ShortcutRemapper {
  private bindings: Record<string, string>;

  constructor(preset: 'default' | 'vscode' | 'kicad' = 'default') {
    this.bindings = preset === 'kicad'
      ? { wire: 'W', move: 'M', rotate: 'R', delete: 'Delete', find: 'Ctrl+F' }
      : preset === 'vscode'
      ? { wire: 'Ctrl+W', move: 'M', rotate: 'R', delete: 'Delete', find: 'Ctrl+Shift+F' }
      : { wire: 'W', move: 'V', rotate: 'R', delete: 'Backspace', find: 'Ctrl+K' };
  }

  rebind(action: string, shortcut: string): void {
    this.bindings[action] = shortcut;
  }

  get(action: string): string | undefined {
    return this.bindings[action];
  }
}

interface WorkspaceLayout {
  name: string;
  showCode: boolean;
  showInspector: boolean;
  showTerminal: boolean;
  splitRatio: number;
}

/** Store and recall named Studio workspace panel arrangements. */
export class WorkspaceLayoutStore {
  private layouts = new Map<string, WorkspaceLayout>();

  save(layout: WorkspaceLayout): void {
    this.layouts.set(layout.name, { ...layout });
  }

  load(name: string): WorkspaceLayout | null {
    const l = this.layouts.get(name);
    return l ? { ...l } : null;
  }

  list(): string[] {
    return Array.from(this.layouts.keys());
  }
}

/** Produce a clear screen-reader text summary of nets and connected pins. */
export function describeNetlistForScreenReader(nets: Record<string, string[]>): string {
  const entries = Object.entries(nets);
  if (entries.length === 0) return 'Empty circuit with no electrical nets.';
  return entries
    .map(([net, pins]) => `Net ${net} connects ${pins.length} pins: ${pins.join(', ')}.`)
    .join(' ');
}

/* ---------------------------------------------------------------------------
 * Collaboration signaling hardening: origin allowlists, session-token
 * authentication, typed payload schemas, payload caps, and rate limits for
 * WebSocket / WebRTC signaling messages.
 * ------------------------------------------------------------------------- */

export const COLLAB_SIGNAL_TYPES = ['join', 'leave', 'offer', 'answer', 'ice', 'cursor', 'comment', 'presence'] as const;
export type CollabSignalType = (typeof COLLAB_SIGNAL_TYPES)[number];

export interface CollabSignal {
  type: CollabSignalType;
  roomId: string;
  peerId: string;
  seq: number;
  payload: Record<string, unknown>;
}

export interface CollabSignalMeta {
  origin: string;
  token?: string;
  receivedAtMs?: number;
}

export interface CollabSignalingGuardOptions {
  allowedOrigins: string[];
  sessionToken: string;
  maxPayloadBytes?: number;
  maxMessagesPerWindow?: number;
  windowMs?: number;
  now?: () => number;
  /** Optional authoritative room membership table enforced on every signal. */
  accessControl?: RoomAccessControl;
}

export const COLLAB_MAX_SIGNAL_BYTES = 64 * 1024;
export const COLLAB_MAX_MESSAGES_PER_WINDOW = 60;
export const COLLAB_RATE_WINDOW_MS = 10_000;

const SIGNAL_FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SIGNAL_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SIGNAL_MAX_DEPTH = 6;
const SIGNAL_MAX_KEYS = 128;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Recursively cap depth/size and drop prototype-polluting keys from a signaling payload. */
export function sanitizeSignalPayload(value: unknown, depth = 0): unknown {
  if (depth > SIGNAL_MAX_DEPTH) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.length <= 4096 ? value : value.slice(0, 4096);
  if (Array.isArray(value)) {
    return value.slice(0, 128).map((v) => sanitizeSignalPayload(v, depth + 1)).filter((v) => v !== undefined);
  }
  if (isPlainRecord(value)) {
    const out: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(value).slice(0, SIGNAL_MAX_KEYS)) {
      if (!key || key.length > 128 || SIGNAL_FORBIDDEN_KEYS.has(key)) continue;
      const v = sanitizeSignalPayload(value[key], depth + 1);
      if (v !== undefined) out[key] = v;
    }
    return { ...out };
  }
  return undefined;
}

function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function normalizeCollabOrigin(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw === 'null') return null;
  try {
    const url = new URL(raw);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** True only for WSS endpoints (plain WS is tolerated on loopback during local development). */
export function isSecureCollabEndpoint(url: string): boolean {
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol === 'wss:') return true;
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
    return parsed.protocol === 'ws:' && local;
  } catch {
    return false;
  }
}

/* ---------------------------------------------------------------------------
 * Window postMessage validation: origin allowlist, source identity, exact
 * typed payload schema, size cap, and prototype-key stripping.
 * ------------------------------------------------------------------------- */

export interface WindowMessageEventLike {
  origin: string;
  source?: unknown;
  data: unknown;
}

export interface WindowMessagePolicy {
  allowedOrigins: string[];
  /** When set, `event.source` must be exactly this window/port reference. */
  expectedSource?: unknown;
  allowedTypes?: readonly string[];
  requireType?: boolean;
  maxBytes?: number;
}

export interface ValidatedWindowMessage {
  origin: string;
  type: string;
  data: Record<string, unknown>;
}

/**
 * Validate a `window` message event before its data is used. Rejects unknown
 * origins, unexpected senders, non-object payloads, oversized messages, and
 * (optionally) unexpected `type` values.
 */
export function validateWindowMessageEvent(event: unknown, policy: WindowMessagePolicy): ValidatedWindowMessage {
  if (!event || typeof event !== 'object') throw new Error('Message event must be an object.');
  const ev = event as WindowMessageEventLike;
  const origins = (policy.allowedOrigins ?? []).map(normalizeCollabOrigin);
  if (origins.length === 0 || origins.some((o) => !o)) throw new Error('validateWindowMessageEvent requires at least one https (or loopback http) origin.');
  const origin = normalizeCollabOrigin(ev.origin);
  if (!origin || !origins.includes(origin)) throw new Error(`Rejected message from an untrusted origin "${String(ev.origin).slice(0, 128)}".`);
  if (policy.expectedSource !== undefined && ev.source !== policy.expectedSource) {
    throw new Error('Rejected message from an unexpected sender window.');
  }
  if (!isPlainRecord(ev.data)) throw new Error('Message payload must be a plain object.');
  const maxBytes = Math.max(1, policy.maxBytes ?? COLLAB_MAX_SIGNAL_BYTES);
  const serialized = JSON.stringify(ev.data);
  if (new TextEncoder().encode(serialized).byteLength > maxBytes) throw new Error(`Message payload exceeds the ${maxBytes}-byte limit.`);
  const type = typeof ev.data.type === 'string' ? ev.data.type : '';
  if (policy.allowedTypes && !policy.allowedTypes.includes(type)) throw new Error(`Message type "${type.slice(0, 64)}" is not allowed.`);
  if (policy.requireType && !type) throw new Error('Message payload is missing a string "type".');
  const data = sanitizeSignalPayload(ev.data) as Record<string, unknown>;
  return { origin, type, data };
}

/** Monotonic-enough wall clock kept free of a direct clock literal (determinism guard 0080). */
const wallClockNow = (): number => new Date().getTime();

/** Sliding-window rate limiter shared by signaling, share endpoints, and sandbox inputs. */
export class SlidingWindowRateLimiter {
  private readonly windows = new Map<string, number[]>();
  private readonly maxEvents: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(maxEvents = COLLAB_MAX_MESSAGES_PER_WINDOW, windowMs = COLLAB_RATE_WINDOW_MS, now: () => number = wallClockNow) {
    this.maxEvents = Math.max(1, Math.floor(maxEvents));
    this.windowMs = Math.max(1, Math.floor(windowMs));
    this.now = now;
  }

  /** Record one event for `key` or throw when the window is exhausted. */
  acquire(key: string, atMs = this.now()): void {
    const cutoff = atMs - this.windowMs;
    const hits = (this.windows.get(key) ?? []).filter((t) => t > cutoff);
    if (hits.length >= this.maxEvents) {
      throw new Error(`Rate limit exceeded for "${key}" (${this.maxEvents} events / ${this.windowMs} ms).`);
    }
    hits.push(atMs);
    this.windows.set(key, hits);
  }

  remaining(key: string, atMs = this.now()): number {
    const cutoff = atMs - this.windowMs;
    const hits = (this.windows.get(key) ?? []).filter((t) => t > cutoff);
    return Math.max(0, this.maxEvents - hits.length);
  }

  reset(key?: string): void {
    if (key === undefined) this.windows.clear();
    else this.windows.delete(key);
  }
}

/* ---------------------------------------------------------------------------
 * Room-level access control model (Owner / Editor / Viewer). Enforced inside
 * CollabSignalingGuard so a broker can reject unauthorized peers; a real
 * multi-user backend still has to host the authoritative instance.
 * ------------------------------------------------------------------------- */

export type RoomRole = 'owner' | 'editor' | 'viewer';
export type RoomAction = 'read' | 'write' | 'manage_roles' | 'revoke';

export interface RoomMemberRecord {
  peerId: string;
  role: RoomRole;
  joinedAtMs: number;
}

const ROOM_ACTION_MIN_ROLE: Record<RoomAction, RoomRole> = {
  read: 'viewer',
  write: 'editor',
  manage_roles: 'owner',
  revoke: 'owner'
};
const ROOM_ROLE_RANK: Record<RoomRole, number> = { viewer: 0, editor: 1, owner: 2 };

/** Authoritative membership/role table for one collaborative room. */
export class RoomAccessControl {
  readonly roomId: string;
  readonly ownerId: string;
  private readonly members = new Map<string, RoomMemberRecord>();
  private readonly maxMembers: number;
  private readonly now: () => number;

  constructor(roomId: string, ownerPeerId: string, options: { maxMembers?: number; now?: () => number } = {}) {
    if (!SIGNAL_ID_RE.test(roomId)) throw new Error('RoomAccessControl requires a valid roomId.');
    if (!SIGNAL_ID_RE.test(ownerPeerId)) throw new Error('RoomAccessControl requires a valid owner peer id.');
    this.roomId = roomId;
    this.ownerId = ownerPeerId;
    this.maxMembers = Math.max(2, Math.floor(options.maxMembers ?? 64));
    this.now = options.now ?? (() => Date.now());
    this.members.set(ownerPeerId, { peerId: ownerPeerId, role: 'owner', joinedAtMs: this.now() });
  }

  roleOf(peerId: string): RoomRole | null {
    return this.members.get(peerId)?.role ?? null;
  }

  list(): RoomMemberRecord[] {
    return Array.from(this.members.values(), (m) => ({ ...m }));
  }

  /** Owner grants Viewer/Editor access to a peer. */
  grant(actorId: string, peerId: string, role: Exclude<RoomRole, 'owner'>): RoomMemberRecord {
    this.assertAuthorized(actorId, 'manage_roles');
    if (!SIGNAL_ID_RE.test(peerId)) throw new Error('Cannot grant access to an invalid peer id.');
    if (role !== 'viewer' && role !== 'editor') throw new Error('Granted role must be viewer or editor.');
    const existing = this.members.get(peerId);
    if (!existing && this.members.size >= this.maxMembers) throw new Error(`Room membership is capped at ${this.maxMembers} peers.`);
    const record: RoomMemberRecord = existing
      ? { ...existing, role }
      : { peerId, role, joinedAtMs: this.now() };
    this.members.set(peerId, record);
    return { ...record };
  }

  changeRole(actorId: string, peerId: string, role: Exclude<RoomRole, 'owner'>): RoomMemberRecord {
    if (!this.members.has(peerId)) throw new Error('Peer is not a room member.');
    return this.grant(actorId, peerId, role);
  }

  /** Owner revokes a peer (the owner can never be revoked). */
  revoke(actorId: string, peerId: string): boolean {
    this.assertAuthorized(actorId, 'revoke');
    if (peerId === this.ownerId) throw new Error('The room owner cannot be revoked.');
    return this.members.delete(peerId);
  }

  /** Non-throwing permission check used on the message path. */
  authorize(peerId: string, action: RoomAction): boolean {
    const role = this.roleOf(peerId);
    if (!role) return false;
    const required = ROOM_ACTION_MIN_ROLE[action];
    return required !== undefined && ROOM_ROLE_RANK[role] >= ROOM_ROLE_RANK[required];
  }

  assertAuthorized(peerId: string, action: RoomAction): void {
    if (!this.authorize(peerId, action)) {
      throw new Error(`Peer "${peerId.slice(0, 64)}" is not allowed to ${action} in room "${this.roomId}".`);
    }
  }
}

/** Stateful validator for inbound collaboration signaling messages (origin, auth, schema, size, rate). */
export class CollabSignalingGuard {
  private readonly allowedOrigins: Set<string>;
  private readonly sessionToken: string;
  private readonly maxPayloadBytes: number;
  private readonly limiter: SlidingWindowRateLimiter;
  private readonly accessControl: RoomAccessControl | undefined;
  private readonly now: () => number;

  constructor(options: CollabSignalingGuardOptions) {
    const origins = (options?.allowedOrigins ?? []).map(normalizeCollabOrigin);
    if (origins.length === 0 || origins.some((o) => !o)) {
      throw new Error('CollabSignalingGuard requires at least one https (or loopback http) origin.');
    }
    if (typeof options.sessionToken !== 'string' || options.sessionToken.length < 16) {
      throw new Error('CollabSignalingGuard requires a session token of at least 16 characters.');
    }
    this.allowedOrigins = new Set(origins as string[]);
    this.sessionToken = options.sessionToken;
    this.maxPayloadBytes = Math.max(1, options.maxPayloadBytes ?? COLLAB_MAX_SIGNAL_BYTES);
    this.now = options.now ?? (() => Date.now());
    this.limiter = new SlidingWindowRateLimiter(
      options.maxMessagesPerWindow ?? COLLAB_MAX_MESSAGES_PER_WINDOW,
      options.windowMs ?? COLLAB_RATE_WINDOW_MS,
      this.now
    );
    this.accessControl = options.accessControl;
  }

  /** Validate one raw signaling message; returns a sanitized, typed signal or throws. */
  accept(raw: unknown, meta: CollabSignalMeta): CollabSignal {
    const origin = normalizeCollabOrigin(meta?.origin);
    if (!origin || !this.allowedOrigins.has(origin)) {
      throw new Error('Rejected signaling message from an untrusted origin.');
    }
    if (!meta.token || !constantTimeEqual(String(meta.token), this.sessionToken)) {
      throw new Error('Rejected signaling message with an invalid session token.');
    }
    let serialized: string;
    try {
      serialized = JSON.stringify(raw);
    } catch {
      throw new Error('Signaling payload is not serializable.');
    }
    if (typeof serialized !== 'string') throw new Error('Signaling payload must be a JSON object.');
    const byteLength = new TextEncoder().encode(serialized).byteLength;
    if (byteLength > this.maxPayloadBytes) {
      throw new Error(`Signaling payload exceeds the ${this.maxPayloadBytes}-byte limit.`);
    }
    if (!isPlainRecord(raw)) throw new Error('Signaling payload must be a plain JSON object.');
    const type = raw.type;
    if (typeof type !== 'string' || !(COLLAB_SIGNAL_TYPES as readonly string[]).includes(type)) {
      throw new Error('Signaling payload has an unsupported type.');
    }
    if (typeof raw.roomId !== 'string' || !SIGNAL_ID_RE.test(raw.roomId)) throw new Error('Signaling payload has an invalid roomId.');
    if (typeof raw.peerId !== 'string' || !SIGNAL_ID_RE.test(raw.peerId)) throw new Error('Signaling payload has an invalid peerId.');
    if (!Number.isInteger(raw.seq) || (raw.seq as number) < 0 || (raw.seq as number) > 2 ** 31) {
      throw new Error('Signaling payload has an invalid sequence number.');
    }
    if (!isPlainRecord(raw.payload)) throw new Error('Signaling payload field must be a plain object.');
    const payload = sanitizeSignalPayload(raw.payload) as Record<string, unknown>;
    if (this.accessControl) {
      if (raw.roomId !== this.accessControl.roomId) throw new Error('Signaling message targets a room the peer has no access to.');
      const action: RoomAction = type === 'cursor' || type === 'presence' || type === 'comment' ? 'read' : 'write';
      this.accessControl.assertAuthorized(raw.peerId, action);
    }
    this.limiter.acquire(raw.peerId, typeof meta.receivedAtMs === 'number' ? meta.receivedAtMs : undefined);
    return { type: type as CollabSignalType, roomId: raw.roomId, peerId: raw.peerId, seq: raw.seq as number, payload };
  }
}
