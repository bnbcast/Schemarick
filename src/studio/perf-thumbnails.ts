/* 0739: background thumbnail generation.
 * Generating SVG thumbnails for every project card during render stalls the
 * first paint. ThumbnailQueue moves the work into idle callbacks, dedupes
 * repeated requests and drops thumbnails of closed projects. */
import { reportCaughtError } from './error-reporting.ts';

export interface IdleDeadlineLike {
  timeRemaining(): number;
  didTimeout?: boolean;
}

export interface IdleScheduler {
  request(callback: (deadline: IdleDeadlineLike) => void): unknown;
  cancel(handle: unknown): void;
}

interface IdleHost {
  requestIdleCallback?: (callback: (deadline: IdleDeadlineLike) => void) => unknown;
  cancelIdleCallback?: (handle: unknown) => void;
  setTimeout?: (callback: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
}

/**
 * Use `requestIdleCallback` where available and a macrotask fallback in older
 * browsers or Node tests. Handles are opaque so the same code works with
 * numeric DOM ids and Node's Timeout objects.
 */
export function createIdleScheduler(host: IdleHost = globalThis as IdleHost): IdleScheduler {
  const requestIdle = host.requestIdleCallback;
  const cancelIdle = host.cancelIdleCallback;
  const setTimeoutFn = host.setTimeout ?? ((callback: () => void, ms: number) => setTimeout(callback, ms));
  const clearTimeoutFn = host.clearTimeout ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  return {
    request: (callback) => {
      if (typeof requestIdle === 'function') {
        try {
          return requestIdle(callback);
        } catch (error) {
          reportCaughtError('thumbnail-idle', error);
        }
      }
      return setTimeoutFn(() => callback({ timeRemaining: () => 8, didTimeout: false }), 1);
    },
    cancel: (handle) => {
      if (typeof cancelIdle === 'function' && handle !== null && handle !== undefined) {
        try {
          cancelIdle(handle);
          return;
        } catch (error) {
          reportCaughtError('thumbnail-idle', error);
        }
      }
      clearTimeoutFn(handle);
    }
  };
}

interface ThumbnailTask {
  key: string;
  generate: () => string;
  onReady: (value: string) => void;
}

interface ThumbnailQueueStats {
  scheduled: number;
  generated: number;
  deduped: number;
  cancelled: number;
  failed: number;
  passes: number;
  maxPassMs: number;
}

/**
 * Cooperative FIFO of thumbnail jobs. Work only runs inside an idle callback
 * (or an explicit `drain` in tests), never during the render that queued it.
 */
export class ThumbnailQueue {
  private readonly scheduler: IdleScheduler;
  private readonly maxPassMs: number;
  private readonly tasks = new Map<string, ThumbnailTask>();
  private handle: unknown = null;
  private draining = false;
  readonly stats: ThumbnailQueueStats = { scheduled: 0, generated: 0, deduped: 0, cancelled: 0, failed: 0, passes: 0, maxPassMs: 0 };

  constructor(scheduler: IdleScheduler, opts: { maxPassMs?: number } = {}) {
    this.scheduler = scheduler;
    this.maxPassMs = Number.isFinite(opts.maxPassMs) ? Math.max(1, opts.maxPassMs as number) : 8;
  }

  get pendingCount(): number {
    return this.tasks.size;
  }

  has(key: string): boolean {
    return this.tasks.has(key);
  }

  /** Queue one thumbnail; duplicate keys while pending are ignored. */
  schedule(key: string, generate: () => string, onReady: (value: string) => void): 'queued' | 'deduped' {
    if (this.tasks.has(key)) {
      this.stats.deduped++;
      return 'deduped';
    }
    this.tasks.set(key, { key, generate, onReady });
    this.stats.scheduled++;
    this.ensureDrain();
    return 'queued';
  }

  /** Drop queued thumbnails whose key starts with `prefix` (e.g. a closed project). */
  cancel(prefix: string): number {
    let removed = 0;
    for (const key of [...this.tasks.keys()]) {
      if (key.startsWith(prefix)) {
        this.tasks.delete(key);
        removed++;
      }
    }
    this.stats.cancelled += removed;
    return removed;
  }

  /**
   * Process as many tasks as the deadline allows (at most one macrotask worth
   * of work). Returns the number of thumbnails generated in this pass.
   */
  drain(deadline: IdleDeadlineLike): number {
    if (this.draining) return 0;
    this.draining = true;
    const started = Date.now();
    let processed = 0;
    try {
      while (this.tasks.size > 0) {
        const timeLeft = typeof deadline.timeRemaining === 'function' ? deadline.timeRemaining() : 0;
        const elapsed = Date.now() - started;
        if (elapsed >= this.maxPassMs) break;
        if (processed > 0 && timeLeft <= 0 && deadline.didTimeout !== true) break;
        const next = this.tasks.entries().next();
        if (next.done) break;
        const [key, task] = next.value;
        this.tasks.delete(key);
        try {
          const value = task.generate();
          task.onReady(value);
          this.stats.generated++;
        } catch (error) {
          this.stats.failed++;
          reportCaughtError('thumbnail-queue', error, { thumbnail: key });
        }
        processed++;
      }
    } finally {
      this.draining = false;
      this.stats.passes++;
      this.stats.maxPassMs = Math.max(this.stats.maxPassMs, Date.now() - started);
      if (this.tasks.size > 0) this.ensureDrain();
    }
    return processed;
  }

  private ensureDrain(): void {
    if (this.handle !== null || this.draining) return;
    this.handle = this.scheduler.request((deadline) => {
      this.handle = null;
      return this.drain(deadline);
    });
  }
}
