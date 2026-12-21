/* AbortController/AbortSignal helpers (hardening 0036).
 *
 * Async work in the Studio must never resolve into an unmounted view or a
 * newer operation's state. These helpers give every async task a cancellation
 * path: scopes can be nested and disposed as a tree, promises can be raced
 * against a signal or a deadline, and `StaleGuard` drops results from any run
 * that was superseded or aborted. Pure logic, so Node tests cover every branch.
 */
import {
  CancelledError,
  TimeoutError,
  isAbortError,
  toStructuredError,
  type StructuredError
} from './errors.ts';
import { Err, Ok, type Result } from './result.ts';

/** Reason carried by a signal, normalized to an Error. */
export function abortReason(signal: AbortSignal | undefined): unknown {
  const reason = signal ? (signal as AbortSignal & { reason?: unknown }).reason : undefined;
  // The platform's default reason is an untyped DOMException AbortError; use our
  // typed CancelledError instead so callers always get a SchemarickError.
  if (reason !== undefined && !(reason && typeof reason === 'object' && (reason as { name?: unknown }).name === 'AbortError')) {
    return reason;
  }
  return new CancelledError();
}

/** Throw the signal's reason when already aborted. */
export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortReason(signal);
}

export interface AbortScopeOptions {
  /** Parent scope or raw signal; aborting the parent aborts this scope. */
  parent?: AbortScope | AbortSignal;
  /** Message used when no explicit reason is supplied. */
  reason?: string;
}

/**
 * Nested cancellation scope. Disposing a scope detaches it from its parent and
 * aborts any children, so a pane unmount cannot leave timers/fetches running.
 */
export class AbortScope {
  private readonly controller = new AbortController();
  private readonly children = new Set<AbortScope>();
  private readonly parentCleanup: (() => void) | null = null;
  private readonly defaultReason: string;
  private disposed = false;

  constructor(options: AbortScopeOptions = {}) {
    this.defaultReason = options.reason ?? 'Operation cancelled';
    if (options.parent) {
      const parentSignal = options.parent instanceof AbortScope ? options.parent.signal : options.parent;
      if (parentSignal.aborted) {
        this.controller.abort(abortReason(parentSignal));
      } else {
        const onAbort = (): void => {
          this.abort(abortReason(parentSignal));
        };
        parentSignal.addEventListener('abort', onAbort, { once: true });
        this.parentCleanup = () => parentSignal.removeEventListener('abort', onAbort);
      }
    }
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get aborted(): boolean {
    return this.controller.signal.aborted;
  }

  get reason(): unknown {
    return this.aborted ? abortReason(this.controller.signal) : undefined;
  }

  /** Abort this scope and all children. Idempotent. */
  abort(reason?: unknown): void {
    if (this.controller.signal.aborted) return;
    this.controller.abort(reason ?? new CancelledError(this.defaultReason));
    for (const child of [...this.children]) child.abort(reason ?? new CancelledError(this.defaultReason));
  }

  /** Create a child scope that dies with this one. */
  child(reason?: string): AbortScope {
    const scope = new AbortScope({ parent: this, ...(reason !== undefined ? { reason } : {}) });
    this.children.add(scope);
    const originalAbort = scope.abort.bind(scope);
    scope.abort = (why?: unknown): void => {
      originalAbort(why);
      this.children.delete(scope);
    };
    return scope;
  }

  /** Detach from the parent and abort outstanding children. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.parentCleanup?.();
    this.abort();
    this.children.clear();
  }

  throwIfAborted(): void {
    throwIfAborted(this.signal);
  }
}

export function createAbortScope(parent?: AbortScope | AbortSignal, reason?: string): AbortScope {
  return new AbortScope({ ...(parent !== undefined ? { parent } : {}), ...(reason !== undefined ? { reason } : {}) });
}

/**
 * Race a promise against a signal. The underlying promise keeps running (JS
 * cannot cancel it) but its rejection is observed, so no unhandled rejection
 * escapes when the signal wins.
 */
export function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    void promise.catch(() => {
      /* result is intentionally discarded */
    });
    return Promise.reject(abortReason(signal));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      cleanup();
      reject(abortReason(signal));
    };
    const cleanup = (): void => signal.removeEventListener('abort', onAbort);
    signal.addEventListener('abort', onAbort, { once: true });
    void promise.then(
      (value) => { cleanup(); resolve(value); },
      (error) => { cleanup(); reject(error); }
    );
  });
}

export interface TimeoutOptions {
  signal?: AbortSignal;
  message?: string;
}

/** Reject with a typed TimeoutError after `ms` milliseconds (signal-aware). */
export function withTimeout<T>(promise: Promise<T>, ms: number, options: TimeoutOptions = {}): Promise<T> {
  const timeoutMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const signal = options.signal;
  if (signal?.aborted) {
    void promise.catch(() => {
      /* discarded */
    });
    return Promise.reject(abortReason(signal));
  }
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (): boolean => {
      if (settled) return false;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      return true;
    };
    const timer = setTimeout(() => {
      if (finish()) reject(new TimeoutError(options.message ?? `Operation timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    const onAbort = (): void => {
      if (finish()) reject(abortReason(signal));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    void promise.then(
      (value) => { if (finish()) resolve(value); },
      (error) => { if (finish()) reject(error); }
    );
  });
}

/** Merge signals into one; `dispose` detaches all listeners. */
export function linkSignals(...signals: Array<AbortSignal | undefined>): { signal: AbortSignal; dispose: () => void } {
  const controller = new AbortController();
  const cleanups: Array<() => void> = [];
  for (const signal of signals) {
    if (!signal) continue;
    if (signal.aborted) {
      controller.abort(abortReason(signal));
      break;
    }
    const onAbort = (): void => controller.abort(abortReason(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    cleanups.push(() => signal.removeEventListener('abort', onAbort));
  }
  return {
    signal: controller.signal,
    dispose: () => {
      for (const cleanup of cleanups) cleanup();
      cleanups.length = 0;
    }
  };
}

/** Sleep that rejects promptly when the signal aborts. */
export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return abortable(new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms))), signal);
}

/**
 * Drops stale async results: every `run` supersedes the previous one, and
 * aborted/superseded runs resolve to `undefined` instead of touching state.
 */
export class StaleGuard {
  private generation = 0;
  private readonly signal: AbortSignal | undefined;

  constructor(signal?: AbortSignal) {
    this.signal = signal;
  }

  get stale(): boolean {
    return this.signal?.aborted ?? false;
  }

  /** Invalidate every in-flight run without aborting the signal. */
  cancel(): void {
    this.generation += 1;
  }

  async run<T>(task: () => Promise<T>): Promise<T | undefined> {
    const generation = ++this.generation;
    if (this.signal?.aborted) return undefined;
    const value = await task();
    if (generation !== this.generation || this.signal?.aborted) return undefined;
    return value;
  }
}

/** Run an async task, capturing cancellation/failure as a categorized Result. */
export async function guardAsync<T>(
  signal: AbortSignal | undefined,
  task: () => Promise<T>
): Promise<Result<T, StructuredError>> {
  try {
    throwIfAborted(signal);
    const value = await abortable(task(), signal);
    return Ok(value);
  } catch (error) {
    return Err(toStructuredError(error));
  }
}

/** True when a caught value is cancellation (AbortController or our typed error). */
export function isCancellation(value: unknown): boolean {
  return isAbortError(value) || (value instanceof CancelledError);
}
