/* Base class for every custom Schemarick error.
 *
 * Errors carry a machine-readable `code`, structured `context` and a `recoverable`
 * flag so callers (and the diagnostics panel) can branch on them without parsing
 * human-readable messages.
 */

export type SchemarickErrorContext = Readonly<Record<string, unknown>>;

export interface SchemarickErrorOptions {
  /** Structured, machine-readable details about what failed. */
  context?: SchemarickErrorContext;
  /** True when retrying or correcting input can succeed (the default). */
  recoverable?: boolean;
  /** Underlying error/value that caused this one. */
  cause?: unknown;
}

/** Serializable shape used by diagnostics and log exporters. */
export interface SchemarickErrorJson {
  name: string;
  code: string;
  message: string;
  context: SchemarickErrorContext;
  recoverable: boolean;
}

export class SchemarickError extends Error {
  readonly code: string;
  readonly context: SchemarickErrorContext;
  readonly recoverable: boolean;

  constructor(code: string, message: string, options: SchemarickErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'SchemarickError';
    this.code = code;
    this.context = Object.freeze({ ...options.context });
    this.recoverable = options.recoverable ?? true;
  }

  toJSON(): SchemarickErrorJson {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      context: this.context,
      recoverable: this.recoverable
    };
  }
}

/** True when `value` is any SchemarickError (including subclasses). */
export function isSchemarickError(value: unknown): value is SchemarickError {
  return value instanceof SchemarickError;
}

/* ------------------------------------------------------------------ */
/* 0039: typed error categorization and structured reporting           */
/* ------------------------------------------------------------------ */

/** Stable, machine-readable buckets every failure is sorted into. */
export type ErrorCategory =
  | 'cancelled'
  | 'timeout'
  | 'network'
  | 'storage'
  | 'permission'
  | 'user-input'
  | 'validation'
  | 'wasm'
  | 'simulation'
  | 'invariant'
  | 'unknown';

export interface ErrorCategoryInfo {
  category: ErrorCategory;
  /** Human-readable label for the diagnostics panel. */
  label: string;
  /** True when retrying the same operation can plausibly succeed. */
  recoverable: boolean;
}

export const ERROR_CATEGORIES: Readonly<Record<ErrorCategory, ErrorCategoryInfo>> = Object.freeze({
  cancelled: { category: 'cancelled', label: 'Cancelled', recoverable: true },
  timeout: { category: 'timeout', label: 'Timed out', recoverable: true },
  network: { category: 'network', label: 'Network', recoverable: true },
  storage: { category: 'storage', label: 'Storage', recoverable: true },
  permission: { category: 'permission', label: 'Permission', recoverable: false },
  'user-input': { category: 'user-input', label: 'User input', recoverable: true },
  validation: { category: 'validation', label: 'Validation', recoverable: true },
  wasm: { category: 'wasm', label: 'WASM core', recoverable: true },
  simulation: { category: 'simulation', label: 'Simulation', recoverable: true },
  invariant: { category: 'invariant', label: 'Invariant violation', recoverable: false },
  unknown: { category: 'unknown', label: 'Unknown', recoverable: false }
});

/** Serializable error shape for logs, crash reports and the diagnostics bundle. */
export interface StructuredError {
  name: string;
  code: string;
  message: string;
  category: ErrorCategory;
  recoverable: boolean;
  context: SchemarickErrorContext;
}

const CODE_CATEGORY_RULES: ReadonlyArray<readonly [RegExp, ErrorCategory]> = Object.freeze([
  [/^(ABORT|CANCEL)/i, 'cancelled'],
  [/^TIMEOUT/i, 'timeout'],
  [/^(NET|HTTP|FETCH|OFFLINE)/i, 'network'],
  [/^(STORAGE|IDB|INDEXEDDB|QUOTA|PERSIST)/i, 'storage'],
  [/^(PERM|AUTH|FORBIDDEN)/i, 'permission'],
  [/^(INPUT|USER)/i, 'user-input'],
  [/^(VALID|SCHEMA|PARSE|FORMAT)/i, 'validation'],
  [/^(WASM|SIMCORE|SIM_CORE)/i, 'wasm'],
  [/^(SIM|SOLVER|CONVERGE)/i, 'simulation'],
  [/^INVARIANT/i, 'invariant']
] as const);

/** True for AbortController/AbortSignal cancellation (DOMException or wrapped Error). */
export function isAbortError(value: unknown): boolean {
  if (value instanceof Error && (value.name === 'AbortError' || value.name === 'CancelledError')) return true;
  return !!value && typeof value === 'object'
    && (value as { name?: unknown }).name === 'AbortError';
}

/** True for timeout-style errors (AbortSignal.timeout or TimeoutError). */
export function isTimeoutError(value: unknown): boolean {
  return !!value && typeof value === 'object' && (value as { name?: unknown }).name === 'TimeoutError';
}

/**
 * Classify an arbitrary thrown value. Order matters: cancellation and timeout
 * are recognised before message heuristics so an aborted fetch is never
 * reported as a network failure.
 */
export function categorizeError(value: unknown): ErrorCategory {
  if (isAbortError(value)) return 'cancelled';
  if (isTimeoutError(value)) return 'timeout';
  if (isSchemarickError(value)) {
    for (const [pattern, category] of CODE_CATEGORY_RULES) {
      if (pattern.test(value.code)) return category;
    }
  }
  const name = value instanceof Error ? value.name : '';
  const message = value instanceof Error ? value.message : String(value ?? '');
  const haystack = `${name} ${message}`;
  if (/abort|cancel/i.test(haystack)) return 'cancelled';
  if (/timeout|timed out/i.test(haystack)) return 'timeout';
  if (/quota|storage|indexeddb|idb|localstorage/i.test(haystack)) return 'storage';
  if (/network|fetch|offline|ECONN|ENET|socket/i.test(haystack)) return 'network';
  if (/permission|denied|not allowed|forbidden/i.test(haystack)) return 'permission';
  if (/wasm|webassembly|sim-core/i.test(haystack)) return 'wasm';
  if (/solver|converge|simulation/i.test(haystack)) return 'simulation';
  if (/invariant|assert/i.test(haystack)) return 'invariant';
  if (/invalid|expected|must be|required/i.test(haystack)) return 'validation';
  return 'unknown';
}

/** Best-effort machine code for a thrown value (never throws). */
export function errorCodeOf(value: unknown, fallback = 'UNKNOWN'): string {
  if (isSchemarickError(value)) return value.code;
  if (value && typeof value === 'object') {
    const code = (value as { code?: unknown }).code;
    if (typeof code === 'string' && code) return code;
    const name = (value as { name?: unknown }).name;
    if (typeof name === 'string' && name && name !== 'Error') {
      return name
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_');
    }
  }
  return fallback;
}

/** Normalize any thrown value into a serializable, categorized record. */
export function toStructuredError(
  value: unknown,
  options: { code?: string; context?: SchemarickErrorContext; category?: ErrorCategory } = {}
): StructuredError {
  const category = options.category ?? categorizeError(value);
  const info = ERROR_CATEGORIES[category];
  if (isSchemarickError(value)) {
    return {
      name: value.name,
      code: options.code ?? value.code,
      message: value.message,
      category,
      recoverable: value.recoverable,
      context: { ...value.context, ...options.context }
    };
  }
  const error = value instanceof Error ? value : null;
  return {
    name: error?.name ?? typeof value,
    code: options.code ?? errorCodeOf(value),
    message: error?.message ?? String(value ?? 'Unknown error'),
    category,
    recoverable: info.recoverable,
    context: { ...options.context }
  };
}

/**
 * Structured reporting entry point: normalize the failure, hand it to the
 * caller-provided sink (diagnostics logger, telemetry, test spy) and return the
 * record so the catch site can still branch on it. Never throws.
 */
export function reportError(
  value: unknown,
  sink?: (entry: StructuredError) => void,
  options: { code?: string; context?: SchemarickErrorContext; category?: ErrorCategory } = {}
): StructuredError {
  const entry = toStructuredError(value, options);
  if (sink) {
    try {
      sink(entry);
    } catch {
      /* a broken reporter must never mask the original failure */
    }
  }
  return entry;
}

/** One-line human description used in status bars and test failure messages. */
export function describeError(value: unknown): string {
  const entry = toStructuredError(value);
  return `[${entry.category}] ${entry.code}: ${entry.message}`;
}

/** Typed error for operations that exceeded their deadline. */
export class TimeoutError extends SchemarickError {
  constructor(message: string, options: SchemarickErrorOptions = {}) {
    super('TIMEOUT', message, { recoverable: true, ...options });
    this.name = 'TimeoutError';
  }
}

/** Typed error for work cancelled through an AbortSignal. */
export class CancelledError extends SchemarickError {
  constructor(message = 'Operation cancelled', options: SchemarickErrorOptions = {}) {
    super('CANCELLED', message, { recoverable: true, ...options });
    this.name = 'CancelledError';
  }
}
