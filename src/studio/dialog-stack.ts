import { reportCaughtError } from './error-reporting.ts';
/* Centralized dialog stack + draft isolation (hardening 0034/0035).
 *
 * Modals used to coordinate through ad-hoc booleans, which allowed two
 * dialogs to be "open" at once, Escape to close the wrong one, and edits to
 * leak into the document before the user pressed Apply. This module gives
 * every dialog a unique stack entry (LIFO), routes Escape to exactly the top
 * entry, records where focus should return, and keeps uncommitted edits in a
 * `DialogDraft` that only leaves the dialog on explicit commit.
 */

export interface DialogStackEntry {
  /** Unique per open dialog instance; pushing the same id updates/moves it. */
  id: string;
  /** Optional semantic kind (`settings`, `library`, `confirm`, ...) for tests/debugging. */
  kind?: string;
  /** Element id (or CSS selector) that should receive focus when this closes. */
  restoreFocusTo?: string;
  /** Modal entries block the layers below them; non-modal ones do not. */
  modal?: boolean;
  /** Caller payload; the stack never mutates it. */
  payload?: unknown;
}

export type DialogStackChangeType = 'push' | 'update' | 'pop' | 'remove' | 'clear';

export interface DialogStackChange {
  type: DialogStackChangeType;
  entry?: DialogStackEntry;
  /** Why the entry left the stack (`escape`, `commit`, `cancel`, ...). */
  reason?: string;
  depth: number;
}

export type DialogStackListener = (change: DialogStackChange) => void;

export interface EscapeResult {
  /** False when the stack was empty. */
  handled: boolean;
  closed?: DialogStackEntry;
  /** Where focus should go after the close. */
  restoreFocusTo?: string;
  /** True when the closed dialog was modal (lower layers stay inert until focus lands). */
  wasModal?: boolean;
}

export class DialogStack {
  private entries: DialogStackEntry[] = [];
  private readonly listeners = new Set<DialogStackListener>();

  get depth(): number {
    return this.entries.length;
  }

  top(): DialogStackEntry | undefined {
    return this.entries[this.entries.length - 1];
  }

  has(id: string): boolean {
    return this.entries.some((entry) => entry.id === id);
  }

  isTop(id: string): boolean {
    return this.top()?.id === id;
  }

  /** Bottom-to-top snapshot (never the live array). */
  list(): DialogStackEntry[] {
    return this.entries.map((entry) => ({ ...entry }));
  }

  /** Open (or re-focus) a dialog. Re-pushing an id updates it and moves it to the top. */
  push(entry: DialogStackEntry): DialogStackEntry {
    if (!entry.id) throw new Error('DialogStack.push requires a non-empty id');
    const copy = { ...entry };
    const existing = this.entries.findIndex((item) => item.id === entry.id);
    if (existing >= 0) {
      this.entries.splice(existing, 1);
      this.entries.push(copy);
      this.emit({ type: 'update', entry: copy, depth: this.entries.length });
    } else {
      this.entries.push(copy);
      this.emit({ type: 'push', entry: copy, depth: this.entries.length });
    }
    return { ...copy };
  }

  /** Remove a specific dialog (rare; Escape and normal close use `closeTop`). */
  remove(id: string, reason = 'remove'): DialogStackEntry | undefined {
    const index = this.entries.findIndex((entry) => entry.id === id);
    if (index < 0) return undefined;
    const removed = this.entries[index];
    if (!removed) return undefined;
    this.entries.splice(index, 1);
    this.emit({ type: 'remove', entry: removed, reason, depth: this.entries.length });
    return removed;
  }

  /** Close the top dialog and report where focus should return. */
  closeTop(reason = 'close'): EscapeResult {
    const closed = this.entries.pop();
    if (!closed) return { handled: false };
    this.emit({ type: 'pop', entry: closed, reason, depth: this.entries.length });
    const restoreFocusTo = closed.restoreFocusTo ?? this.top()?.restoreFocusTo;
    return {
      handled: true,
      closed: { ...closed },
      ...(restoreFocusTo !== undefined ? { restoreFocusTo } : {}),
      wasModal: closed.modal ?? true
    };
  }

  /** Escape key routing: exactly the top dialog closes, never a background one. */
  escape(): EscapeResult {
    return this.closeTop('escape');
  }

  clear(reason = 'clear'): void {
    if (this.entries.length === 0) return;
    this.entries = [];
    this.emit({ type: 'clear', reason, depth: 0 });
  }

  subscribe(listener: DialogStackListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Structural invariants checked by tests and dev builds. */
  validate(): string[] {
    const problems: string[] = [];
    const ids = new Set<string>();
    for (const entry of this.entries) {
      if (!entry.id) problems.push('dialog entry with empty id');
      if (ids.has(entry.id)) problems.push(`duplicate dialog id: ${entry.id}`);
      ids.add(entry.id);
    }
    if (this.entries.some((entry) => entry.modal === false) && this.entries.some((entry) => entry.modal === true)) {
      // Mixed modal/non-modal stacks are legal but the top must be the only interactive one.
      const top = this.top();
      if (top && top.modal === false && this.entries.some((entry) => entry.modal === true && entry !== top)) {
        problems.push('non-modal dialog on top of a modal dialog');
      }
    }
    return problems;
  }

  private emit(change: DialogStackChange): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(change);
      } catch (caught) { reportCaughtError('studio-dialog-stack', caught); /* a throwing listener must not corrupt the stack */ }
    }
  }
}

/* ------------------------------------------------------------------ */
/* 0034: draft isolation until explicit commit                         */
/* ------------------------------------------------------------------ */

export interface DialogDraftOptions<T> {
  /** Structural equality used to decide whether the draft is dirty. */
  equals?: (a: T, b: T) => boolean;
  /** Defensive copy on every read/write (defaults to structuredClone when available). */
  clone?: (value: T) => T;
}

function defaultClone<T>(value: T): T {
  try {
    return typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

function defaultEquals<T>(a: T, b: T): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return Object.is(a, b);
  }
}

/**
 * Holds an in-progress edit for a dialog. `value` is what the dialog renders;
 * `commit()` returns it for the caller to apply; `discard()` restores the last
 * committed baseline. No document state is touched implicitly.
 */
export class DialogDraft<T> {
  private baseline: T;
  private current: T;
  private readonly equals: (a: T, b: T) => boolean;
  private readonly clone: (value: T) => T;

  constructor(initial: T, options: DialogDraftOptions<T> = {}) {
    this.equals = options.equals ?? defaultEquals;
    this.clone = options.clone ?? defaultClone;
    this.baseline = this.clone(initial);
    this.current = this.clone(initial);
  }

  get value(): T {
    return this.clone(this.current);
  }

  get initial(): T {
    return this.clone(this.baseline);
  }

  get dirty(): boolean {
    return !this.equals(this.baseline, this.current);
  }

  update(next: T | ((current: T) => T)): T {
    const value = typeof next === 'function' ? (next as (current: T) => T)(this.clone(this.current)) : next;
    this.current = this.clone(value);
    return this.value;
  }

  /** Accept the draft as the new baseline and return it (dialog closes). */
  commit(): T {
    this.baseline = this.clone(this.current);
    return this.value;
  }

  /** Throw the draft away and return the baseline (dialog closes). */
  discard(): T {
    this.current = this.clone(this.baseline);
    return this.value;
  }

  /** Replace both baseline and draft (e.g. switching the edited entity). */
  reset(next: T): void {
    this.baseline = this.clone(next);
    this.current = this.clone(next);
  }
}

/**
 * Lifecycle wrapper for a modal edit: `reset()` when the dialog opens,
 * `commit()` only from the explicit Apply/Place action, `discard()` from
 * Cancel/Escape/outside-click. The dialog never mutates the document itself.
 */
export class DialogDraftSession<T> {
  private readonly draft: DialogDraft<T>;

  constructor(initial: T, options: DialogDraftOptions<T> = {}) {
    this.draft = new DialogDraft(initial, options);
  }

  get value(): T { return this.draft.value; }
  get initial(): T { return this.draft.initial; }
  get dirty(): boolean { return this.draft.dirty; }

  update(next: T | ((current: T) => T)): T { return this.draft.update(next); }

  /** Explicit commit: the returned value is what the caller may apply. */
  commit(): T { return this.draft.commit(); }

  /** Cancel/Escape/outside click: returns the untouched baseline. */
  discard(): T { return this.draft.discard(); }

  /** Re-baseline when the dialog opens (or switches the edited entity). */
  reset(next: T): void { this.draft.reset(next); }
}
