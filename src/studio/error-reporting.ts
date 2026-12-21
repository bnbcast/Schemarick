/* Structured reporting for caught errors (hardening 0039).
 * Every formerly-empty `catch` block routes through here instead of swallowing
 * failures silently: the value is categorized, dispatched to the registered
 * sink (diagnostics logger in the app, console by default) and returned as a
 * serializable record. Dependency-free so low layers and Node scripts can use
 * it without pulling browser modules. Never throws.
 */
import { reportError, type ErrorCategory, type SchemarickErrorContext, type StructuredError } from './errors.ts';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
export type CaughtErrorSink = (scope: string, entry: StructuredError) => void;

export const LEVEL_BY_CATEGORY: Readonly<Record<ErrorCategory, LogLevel>> = Object.freeze({
  cancelled: 'DEBUG',
  timeout: 'WARN',
  network: 'WARN',
  storage: 'WARN',
  permission: 'WARN',
  'user-input': 'INFO',
  validation: 'INFO',
  wasm: 'WARN',
  simulation: 'WARN',
  invariant: 'ERROR',
  unknown: 'WARN'
});

const consoleSink: CaughtErrorSink = (scope, entry) => {
  try {
    console.warn(`[schemarick:${scope}] ${entry.category}/${entry.code}: ${entry.message}`);
  } catch {
    /* console itself unavailable: nothing left to report to */
  }
};

let sink: CaughtErrorSink = consoleSink;

/** Route caught-error reports to the app's diagnostics logger (null restores the console sink). */
export function setCaughtErrorSink(next: CaughtErrorSink | null): void {
  sink = next ?? consoleSink;
}

/** Report a caught error from `scope` through the registered sink. */
export function reportCaughtError(scope: string, value: unknown, context?: SchemarickErrorContext): StructuredError {
  const safeScope = String(scope || 'app').replace(/[^\w.:-]/g, '_').slice(0, 48);
  const entry = reportError(value, undefined, context ? { context } : {});
  try {
    sink(safeScope, entry);
  } catch {
    /* a broken reporter must never mask the original failure */
  }
  return entry;
}
