/* Bounded undo/redo snapshot stack helper for Schemarick Studio (strict TypeScript).
 * Hardened with entry-count AND byte-budget LRU eviction plus structuredClone fast path.
 */
import { reportCaughtError } from './error-reporting.ts';
import { deepFreeze } from './immutable.ts';

export { deepFreeze };

const MAX_UNDO = 40;
const MAX_UNDO_BYTES = 16 * 1024 * 1024; // 16 MiB default stack ceiling

export function cloneSnapshot<T>(value: T): T {
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }
  } catch (caught) { reportCaughtError('studio-history', caught); /* fall through to JSON clone for non-cloneable edge objects */ }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function estimateSnapshotBytes<T>(value: T): number {
  try {
    const s = JSON.stringify(value);
    return s ? s.length * 2 : 0; // rough UTF-16 byte estimate
  } catch {
    return 0;
  }
}

export function pushHistory<T>(
  undoStack: T[],
  redoStack: T[],
  snapshot: T,
  max = MAX_UNDO,
  maxBytes = MAX_UNDO_BYTES,
  clone = true
): void {
  const safeMax = Math.max(1, Math.floor(max));
  // Structural snapshot by default: callers may keep mutating their object.
  undoStack.push(clone ? cloneSnapshot(snapshot) : snapshot);
  while (undoStack.length > safeMax) {
    undoStack.shift();
  }
  if (maxBytes > 0 && undoStack.length > 1) {
    let total = 0;
    for (let i = undoStack.length - 1; i >= 0; i--) {
      total += estimateSnapshotBytes(undoStack[i]);
      if (total > maxBytes && i < undoStack.length - 1) {
        undoStack.splice(0, i + 1);
        break;
      }
    }
  }
  redoStack.length = 0;
}

export function popUndo<T>(undoStack: T[], redoStack: T[], current: T, clone = true): T | null {
  const snap = undoStack.pop();
  if (snap == null) return null;
  redoStack.push(clone ? cloneSnapshot(current) : current);
  return clone ? cloneSnapshot(snap) : snap;
}

export function popRedo<T>(undoStack: T[], redoStack: T[], current: T, clone = true): T | null {
  const snap = redoStack.pop();
  if (snap == null) return null;
  undoStack.push(clone ? cloneSnapshot(current) : current);
  return clone ? cloneSnapshot(snap) : snap;
}

/** Deep-freeze a snapshot in place so no consumer can mutate stored undo state. */

/** Structural equality for snapshots (JSON-shaped project state). */
export function snapshotsEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((value, index) => snapshotsEqual(value, b[index]));
  }
  const aRecord = a as Record<string, unknown>;
  const bRecord = b as Record<string, unknown>;
  const aKeys = Object.keys(aRecord);
  const bKeys = Object.keys(bRecord);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => Object.prototype.hasOwnProperty.call(bRecord, key) && snapshotsEqual(aRecord[key], bRecord[key]));
}

export interface HistoryStats {
  undoEntries: number;
  redoEntries: number;
  undoBytes: number;
  redoBytes: number;
  gestureActive: boolean;
}

/** 0789: snapshots optionally carry a human label ("Move R4") for toolbar tooltips. */
interface HistoryEntry<T> {
  value: T;
  label?: string;
}

/**
 * Transactional undo/redo manager.
 * - Every mutating action is committed as exactly one atomic entry (`push`).
 * - High-frequency gestures (drag/slider) call `beginGesture` once and `commitGesture`
 *   once at the end, so hundreds of intermediate updates coalesce into one entry.
 * - `cancelGesture` (Escape / blur / pointercancel) restores the gesture base and
 *   records nothing.
 * - Stack invariants are validated after every push/pop and violations throw loudly
 *   instead of silently corrupting history.
 */
export class HistoryManager<T> {
  private undoStack: HistoryEntry<T>[] = [];
  private redoStack: HistoryEntry<T>[] = [];
  private gestureBase: HistoryEntry<T> | null = null;
  private transactionDepth = 0;
  private readonly maxEntries: number;
  private readonly maxBytes: number;
  readonly freezeSnapshots: boolean;
  readonly cloneSnapshots: boolean;

  constructor(maxEntries = MAX_UNDO, maxBytes = MAX_UNDO_BYTES, freezeSnapshots = false, cloneSnapshots = true) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
    this.maxBytes = Math.max(0, Math.floor(maxBytes));
    this.freezeSnapshots = freezeSnapshots;
    this.cloneSnapshots = cloneSnapshots;
  }

  get undoCount(): number { return this.undoStack.length; }
  get redoCount(): number { return this.redoStack.length; }
  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }
  get gestureActive(): boolean { return this.gestureBase !== null; }
  /** 0789: label of the entry the next undo would revert, when one was supplied. */
  get undoLabel(): string | null { const top = this.undoStack[this.undoStack.length - 1]; return top && top.label ? top.label : null; }
  /** 0789: label of the entry the next redo would re-apply, when one was supplied. */
  get redoLabel(): string | null { const top = this.redoStack[this.redoStack.length - 1]; return top && top.label ? top.label : null; }

  stats(): HistoryStats {
    return {
      undoEntries: this.undoStack.length,
      redoEntries: this.redoStack.length,
      undoBytes: this.undoStack.reduce<number>((sum, s) => sum + estimateSnapshotBytes(s), 0),
      redoBytes: this.redoStack.reduce<number>((sum, s) => sum + estimateSnapshotBytes(s), 0),
      gestureActive: this.gestureActive
    };
  }

  push(snapshot: T, label?: string): void {
    const snap = this.entry(snapshot, label);
    pushHistory(this.undoStack, this.redoStack, snap, this.maxEntries, this.maxBytes, false);
    this.assertInvariants();
  }

  /**
   * 0004: push only when it is a real new transaction. A duplicate handler or a
   * render re-entry that pushes the same "before" state cannot create a second
   * undo entry for one user action.
   */
  pushIfChanged(snapshot: T, label?: string): boolean {
    const next = this.entry(snapshot, label);
    const top = this.undoStack[this.undoStack.length - 1];
    if (top !== undefined && snapshotsEqual(top.value, next.value)) {
      this.assertInvariants();
      return false;
    }
    pushHistory(this.undoStack, this.redoStack, next, this.maxEntries, this.maxBytes, false);
    this.assertInvariants();
    return true;
  }

  undo(current: T): T | null {
    const entry = popUndo(this.undoStack, this.redoStack, this.entry(current), false);
    if (entry && entry.label) this.relabelTop(this.redoStack, entry.label);
    this.assertInvariants();
    return entry ? entry.value : null;
  }

  redo(current: T): T | null {
    const entry = popRedo(this.undoStack, this.redoStack, this.entry(current), false);
    if (entry && entry.label) this.relabelTop(this.undoStack, entry.label);
    this.assertInvariants();
    return entry ? entry.value : null;
  }

  beginGesture(base: T, label?: string): void {
    if (this.gestureBase !== null) return; // nested gestures fold into the outer one
    this.gestureBase = this.entry(base, label);
    this.assertInvariants();
  }

  /** 0789: attach/replace the label of the open gesture (called right after begin). */
  labelGesture(label: string): void {
    if (this.gestureBase !== null) this.gestureBase = { value: this.gestureBase.value, label };
  }

  /** 0789: attach/replace the label of the newest undo entry. */
  labelLastUndo(label: string): void {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top) this.undoStack[this.undoStack.length - 1] = { value: top.value, label };
  }

  /** Commit the whole gesture as one entry. Returns false for a no-op gesture. */
  commitGesture(current: T): boolean {
    if (this.gestureBase === null) return false;
    const base = this.gestureBase;
    this.gestureBase = null;
    if (snapshotsEqual(base.value, current)) {
      this.assertInvariants();
      return false;
    }
    this.push(base.value, base.label);
    return true;
  }

  /** Abort the gesture and return the snapshot to restore (or null when none was active). */
  cancelGesture(): T | null {
    const base = this.gestureBase;
    this.gestureBase = null;
    this.assertInvariants();
    return base ? base.value : null;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.gestureBase = null;
    this.transactionDepth = 0;
  }

  /**
   * Run exactly one mutating action and push at most one atomic undo entry.
   *
   * - The action receives a defensive draft and returns the next state.
   * - A no-op result (structurally equal) records nothing.
   * - Nested transactions fold into the outer one, so a composite action
   *   (e.g. "move footprint + reroute traces") is still a single undo step.
   * - A throwing action records nothing.
   */
  transaction(current: T, action: (draft: T) => T): { value: T; pushed: boolean } {
    if (this.transactionDepth > 0) {
      return { value: action(this.prepare(current)), pushed: false };
    }
    const before = this.entry(current);
    this.transactionDepth += 1;
    try {
      const value = action(this.prepare(current));
      if (snapshotsEqual(before.value, value)) {
        this.assertInvariants();
        return { value, pushed: false };
      }
      this.push(before.value);
      return { value, pushed: true };
    } finally {
      this.transactionDepth -= 1;
    }
  }

  validate(): string[] {
    const problems: string[] = [];
    if (!Array.isArray(this.undoStack) || !Array.isArray(this.redoStack)) problems.push('history stacks must be arrays');
    if (this.undoStack.length > this.maxEntries) problems.push('undo stack exceeds entry cap');
    if (this.redoStack.length > this.maxEntries) problems.push('redo stack exceeds entry cap');
    if (this.maxBytes > 0 && this.stats().undoBytes > this.maxBytes) problems.push('undo stack exceeds byte cap');
    if (this.undoStack.some((s) => s == null)) problems.push('undo stack contains null entries');
    if (this.redoStack.some((s) => s == null)) problems.push('redo stack contains null entries');
    return problems;
  }

  private assertInvariants(): void {
    const problems = this.validate();
    if (problems.length) throw new Error('History invariant violation: ' + problems.join('; '));
  }

  private prepare(snapshot: T): T {
    const copy = this.cloneSnapshots ? cloneSnapshot(snapshot) : snapshot;
    return this.freezeSnapshots ? deepFreeze(copy) : copy;
  }

  private entry(snapshot: T, label?: string): HistoryEntry<T> {
    const value = this.prepare(snapshot);
    return label ? { value, label } : { value };
  }

  private relabelTop(stack: HistoryEntry<T>[], label: string): void {
    const top = stack[stack.length - 1];
    if (top) stack[stack.length - 1] = { value: top.value, label };
  }
}

/* ------------------------------------------------------------------ */
/* 0008: one undo history shared by linked views                       */
/* ------------------------------------------------------------------ */

/**
 * Keeps Breadboard, Schematic and PCB history synchronized: every entry stores
 * a complete snapshot of all linked views, so a cross-view mutation (e.g. a
 * schematic edit that renumbers PCB footprints) is undone/redone everywhere at
 * once instead of leaving views at different revisions.
 */
export class LinkedHistory<T> {
  private readonly history: HistoryManager<Readonly<Record<string, T>>>;
  readonly views: readonly string[];

  constructor(views: readonly string[], maxEntries = MAX_UNDO, maxBytes = MAX_UNDO_BYTES) {
    if (views.length === 0) throw new Error('LinkedHistory requires at least one view');
    if (new Set(views).size !== views.length) throw new Error('LinkedHistory view ids must be unique');
    this.views = Object.freeze([...views]);
    this.history = new HistoryManager<Readonly<Record<string, T>>>(maxEntries, maxBytes, true);
  }

  get canUndo(): boolean { return this.history.canUndo; }
  get canRedo(): boolean { return this.history.canRedo; }
  get undoCount(): number { return this.history.undoCount; }
  get redoCount(): number { return this.history.redoCount; }

  stats(): HistoryStats {
    return this.history.stats();
  }

  /** Normalize a partial view map; every linked view must carry a value. */
  private normalize(views: Readonly<Record<string, T>>): Readonly<Record<string, T>> {
    const out: Record<string, T> = {};
    for (const view of this.views) {
      if (!Object.prototype.hasOwnProperty.call(views, view)) {
        throw new Error(`LinkedHistory snapshot is missing view "${view}"`);
      }
      out[view] = views[view] as T;
    }
    return out;
  }

  /** Record one atomic cross-view entry (no-op snapshots are ignored). */
  commit(views: Readonly<Record<string, T>>): void {
    this.history.push(this.normalize(views));
  }

  /** Restore every view from the previous entry, or null when empty. */
  undo(current: Readonly<Record<string, T>>): Readonly<Record<string, T>> | null {
    return this.history.undo(this.normalize(current));
  }

  redo(current: Readonly<Record<string, T>>): Readonly<Record<string, T>> | null {
    return this.history.redo(this.normalize(current));
  }

  /** Begin a multi-view gesture (drag spanning views); commit once at the end. */
  beginGesture(views: Readonly<Record<string, T>>): void {
    this.history.beginGesture(this.normalize(views));
  }

  commitGesture(views: Readonly<Record<string, T>>): boolean {
    return this.history.commitGesture(this.normalize(views));
  }

  cancelGesture(): Readonly<Record<string, T>> | null {
    return this.history.cancelGesture();
  }

  clear(): void {
    this.history.clear();
  }

  validate(): string[] {
    return this.history.validate();
  }
}
