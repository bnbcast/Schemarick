/* 0732/0733: retry-aware dynamic imports for lazily loaded Studio panes.
 * A failed chunk request (offline after a deploy, stale hashed file, flaky
 * network) must never leave a white screen: the controller keeps the error,
 * exposes a friendly message and lets the retry prompt start a fresh attempt.
 * Pure TypeScript so it runs unchanged in Node tests. */

export type LazyImportState = 'idle' | 'loading' | 'ready' | 'error';

export interface LazyImportSnapshot {
  state: LazyImportState;
  attempts: number;
  error: string | null;
  lastAttemptAt: number;
}

export interface ChunkLoadErrorInfo {
  message: string;
  /** True for transient/offline/stale-chunk failures worth retrying. */
  retryable: boolean;
  kind: 'offline' | 'stale-chunk' | 'unknown';
}

const STALE_CHUNK_PATTERNS: ReadonlyArray<RegExp> = Object.freeze([
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /chunkloaderror/i,
  /loading chunk \S+ failed/i,
  /mime type of "text\/html"/i
]);

const OFFLINE_PATTERNS: ReadonlyArray<RegExp> = Object.freeze([
  /failed to fetch/i,
  /networkerror/i,
  /network request failed/i,
  /err_internet_disconnected/i,
  /offline/i
]);

/** Classify a dynamic-import rejection so the retry prompt can explain it. */
export function describeChunkLoadError(error: unknown): ChunkLoadErrorInfo {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'The panel could not be loaded.';
  const text = `${message} ${error instanceof Error ? error.name : ''}`.trim();
  const stale = STALE_CHUNK_PATTERNS.some((pattern) => pattern.test(text));
  const offline = OFFLINE_PATTERNS.some((pattern) => pattern.test(text));
  if (stale) {
    return {
      message: 'This panel could not be loaded - the app may have been updated while it was open. Retry to fetch the latest version.',
      retryable: true,
      kind: 'stale-chunk'
    };
  }
  if (offline) {
    return {
      message: 'This panel could not be loaded because the connection failed. Check your connection and retry.',
      retryable: true,
      kind: 'offline'
    };
  }
  return { message: `This panel could not be loaded${message ? `: ${message}` : '.'}`, retryable: true, kind: 'unknown' };
}

/**
 * Deduplicates concurrent imports of one chunk and clears the cached failure
 * on rejection so a user-driven retry really re-requests the module.
 */
export class RetryableImport<T> {
  private readonly importer: () => Promise<T>;
  private readonly maxAttempts: number;
  private readonly now: () => number;
  private promise: Promise<T> | null = null;
  private result: T | null = null;
  private failure: unknown = null;
  private attempts = 0;
  private lastAttemptAt = 0;

  constructor(importer: () => Promise<T>, opts: { maxAttempts?: number; now?: () => number } = {}) {
    this.importer = importer;
    this.maxAttempts = Number.isFinite(opts.maxAttempts) ? Math.max(1, Math.floor(opts.maxAttempts as number)) : Number.POSITIVE_INFINITY;
    this.now = opts.now ?? (() => Date.now());
  }

  get snapshot(): LazyImportSnapshot {
    const state: LazyImportState = this.result !== null ? 'ready' : this.promise ? 'loading' : this.failure ? 'error' : 'idle';
    return {
      state,
      attempts: this.attempts,
      error: this.failure ? describeChunkLoadError(this.failure).message : null,
      lastAttemptAt: this.lastAttemptAt
    };
  }

  get canRetry(): boolean {
    return this.failure !== null && this.attempts < this.maxAttempts;
  }

  /** Load once, share the in-flight promise, and retry after a failure. */
  load(): Promise<T> {
    if (this.result !== null) return Promise.resolve(this.result);
    if (this.promise) return this.promise;
    if (this.failure !== null && this.attempts >= this.maxAttempts) {
      return Promise.reject(this.failure);
    }
    this.attempts++;
    this.lastAttemptAt = this.now();
    const attempt = this.importer().then(
      (value) => {
        this.result = value;
        this.failure = null;
        this.promise = null;
        return value;
      },
      (error: unknown) => {
        this.failure = error;
        this.promise = null;
        throw error;
      }
    );
    this.promise = attempt;
    return attempt;
  }

  /** Drop the cached failure/result so the next load starts from scratch. */
  reset(): void {
    this.promise = null;
    this.result = null;
    this.failure = null;
    this.attempts = 0;
    this.lastAttemptAt = 0;
  }
}
