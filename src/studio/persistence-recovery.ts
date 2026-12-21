/* Persistence recovery: QuotaExceeded handling with instant backup (0505),
 * explicit save-status model (0524) and bounded exponential-backoff retries
 * for transient IndexedDB failures (0525).
 */
import { idbSetAtomic, type IdbWriteResult } from './idb-store.ts';

/* ------------------------------------------------------------------------- *
 * 0505 - QuotaExceededError: keep the in-memory project, offer a backup      *
 * ------------------------------------------------------------------------- */

export interface ProjectBackupFile {
  name: string;
  mime: string;
  content: string;
  bytes: number;
}

export interface QuotaRecoveryResult {
  ok: boolean;
  quotaExceeded: boolean;
  /** The caller's in-memory value is never mutated or discarded by this helper. */
  inMemoryIntact: boolean;
  backup: ProjectBackupFile | null;
  error?: string;
}

/** Sanitize a project name for a filename while preserving Unicode (emoji/CJK). */
export function safeBackupFileName(name: string, now = Date.now()): string {
  const base = String(name || 'project')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .trim()
    .slice(0, 80) || 'project';
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
  return `${base}-${stamp}.schemarick-backup.json`;
}

/** Build an instant download backup of the active in-memory project. */
export function buildProjectBackupFile(
  project: { id?: string; name: string; data: unknown },
  now = Date.now()
): ProjectBackupFile {
  const content = JSON.stringify(
    {
      schema: 'schemarick-project-backup',
      schemaVersion: 1,
      exportedAt: new Date(now).toISOString(),
      projectId: typeof project.id === 'string' ? project.id : null,
      name: String(project.name || 'Untitled'),
      data: project.data
    },
    null,
    2
  );
  return {
    name: safeBackupFileName(project.name, now),
    mime: 'application/json',
    content,
    bytes: new TextEncoder().encode(content).length
  };
}

/**
 * Persist a project, and on QuotaExceededError return a ready-to-download
 * backup instead of throwing away the active in-memory project. The `write`
 * hook is injectable so the quota branch is testable without filling a disk.
 */
export async function saveProjectWithQuotaRecovery(
  key: string,
  project: { id?: string; name: string; data: unknown },
  write: (key: string, value: unknown) => Promise<IdbWriteResult> = idbSetAtomic,
  now = Date.now()
): Promise<QuotaRecoveryResult> {
  const frozen = project.data;
  let res: IdbWriteResult;
  try {
    res = await write(key, project.data);
  } catch (err) {
    const quota = err instanceof Error && err.name === 'QuotaExceededError';
    res = { ok: false, quotaExceeded: quota, error: err instanceof Error ? err.message : String(err) };
  }
  if (res.ok) return { ok: true, quotaExceeded: false, inMemoryIntact: true, backup: null };
  // Defensive: even a buggy writer must not mutate the caller's object.
  const intact = Object.is(project.data, frozen);
  const backup = res.quotaExceeded ? buildProjectBackupFile(project, now) : null;
  return {
    ok: false,
    quotaExceeded: !!res.quotaExceeded,
    inMemoryIntact: intact,
    backup,
    error: res.error ?? (res.quotaExceeded ? 'Storage quota exceeded; download a backup and free space.' : 'Save failed.')
  };
}

/* ------------------------------------------------------------------------- *
 * 0524 - Explicit save-status model                                          *
 * ------------------------------------------------------------------------- */

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

export interface SaveStatusState {
  status: SaveStatus;
  lastSavedAt: number | null;
  error: string | null;
  retryCount: number;
}

export const SAVE_STATUS_LABELS: Readonly<Record<SaveStatus, string>> = Object.freeze({
  saved: 'Saved locally',
  saving: 'Saving…',
  dirty: 'Unsaved changes',
  error: 'Save failed - Retry'
});

export interface SaveStatusMachine {
  get(): SaveStatusState;
  label(): string;
  markDirty(): SaveStatusState;
  startSave(): SaveStatusState;
  saveSucceeded(): SaveStatusState;
  saveFailed(error: string): SaveStatusState;
  retryScheduled(): SaveStatusState;
  canRetry(): boolean;
  reset(): SaveStatusState;
}

export function createSaveStatusMachine(now: () => number = Date.now): SaveStatusMachine {
  let state: SaveStatusState = { status: 'saved', lastSavedAt: null, error: null, retryCount: 0 };
  const set = (patch: Partial<SaveStatusState>): SaveStatusState => {
    state = { ...state, ...patch };
    return { ...state };
  };
  return {
    get: () => ({ ...state }),
    label: () => SAVE_STATUS_LABELS[state.status],
    markDirty: () => (state.status === 'saving' ? { ...state } : set({ status: 'dirty' })),
    startSave: () => set({ status: 'saving', error: null }),
    saveSucceeded: () => set({ status: 'saved', lastSavedAt: now(), error: null, retryCount: 0 }),
    saveFailed: (error: string) => set({ status: 'error', error: String(error || 'Save failed'), retryCount: state.retryCount + 1 }),
    retryScheduled: () => set({ status: 'saving', error: state.error }),
    canRetry: () => state.status === 'error',
    reset: () => {
      state = { status: 'saved', lastSavedAt: null, error: null, retryCount: 0 };
      return { ...state };
    }
  };
}

/* ------------------------------------------------------------------------- *
 * 0525 - Bounded exponential backoff                                        *
 * ------------------------------------------------------------------------- */

export interface BackoffOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** 0..1 fraction applied deterministically from the attempt number by default. */
  jitter?: number;
}

/** Delay for a 1-based attempt: base * 2^(attempt-1), capped, plus bounded jitter. */
export function computeBackoffDelay(attempt: number, opts: BackoffOptions = {}): number {
  const base = Math.max(1, opts.baseDelayMs ?? 100);
  const max = Math.max(base, opts.maxDelayMs ?? 5000);
  const exp = Math.min(max, base * Math.pow(2, Math.max(0, Math.floor(attempt) - 1)));
  const jitter = Math.min(1, Math.max(0, opts.jitter ?? 0));
  // Deterministic pseudo-jitter derived from the attempt (no Math.random in tests).
  const factor = 1 + jitter * (((attempt * 2654435761) % 1000) / 1000);
  return Math.min(max, Math.round(exp * factor));
}

export interface RetryOptions extends BackoffOptions {
  attempts?: number;
  sleep?: (ms: number) => Promise<void>;
  isTransient?: (error: unknown) => boolean;
}

export type RetryResult<T> =
  | { ok: true; value: T; attempts: number; delays: number[] }
  | { ok: false; error: unknown; attempts: number; delays: number[] };

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Run `fn` with bounded exponential backoff. Non-transient errors abort immediately. */
export async function withBoundedRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryOptions = {}
): Promise<RetryResult<T>> {
  const attempts = Math.max(1, Math.min(10, Math.floor(opts.attempts ?? 4)));
  const sleep = opts.sleep ?? defaultSleep;
  const isTransient = opts.isTransient ?? (() => true);
  const delays: number[] = [];
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const value = await fn(attempt);
      return { ok: true, value, attempts: attempt, delays };
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isTransient(error)) {
        return { ok: false, error, attempts: attempt, delays };
      }
      const delay = computeBackoffDelay(attempt, opts);
      delays.push(delay);
      await sleep(delay);
    }
  }
  return { ok: false, error: lastError, attempts, delays };
}

/** True for errors worth retrying (transient IndexedDB failures), false for quota/validation. */
export function isTransientIdbError(error: unknown): boolean {
  if (!error) return false;
  const name = typeof error === 'object' && error && 'name' in error ? String((error as { name: unknown }).name) : '';
  if (name === 'QuotaExceededError' || name === 'ConstraintError' || name === 'DataError' || name === 'VersionError') return false;
  return /^(AbortError|TimeoutError|UnknownError|InvalidStateError|TransactionInactiveError)$/.test(name) || name === '';
}
