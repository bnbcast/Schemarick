/* Invariant validation helpers (hardening 0009/0023/0024 support).
 *
 * Runtime invariants should fail loudly in development and tests, and produce
 * an inspectable report instead of the first throw in production diagnostics.
 * This module keeps both styles dependency-free and typed:
 *   - `invariant` / `assertNever` throw a typed InvariantError immediately,
 *   - `runInvariantChecks` evaluates every check and collects all failures,
 *   - `assertValid` turns a report into a single aggregated throw.
 */
import { SchemarickError, type SchemarickErrorContext } from './errors.ts';

export class InvariantError extends SchemarickError {
  constructor(message: string, context: SchemarickErrorContext = {}) {
    super('INVARIANT_VIOLATION', message, { context, recoverable: false });
    this.name = 'InvariantError';
  }
}

/** Throw when `condition` is falsy; narrows the type for the caller. */
export function invariant(condition: unknown, message: string, context: SchemarickErrorContext = {}): asserts condition {
  if (!condition) throw new InvariantError(message, context);
}

/** Exhaustiveness guard for discriminated unions in switch statements. */
export function assertNever(value: never, message = 'Unexpected variant'): never {
  throw new InvariantError(`${message}: ${JSON.stringify(value)}`, { value });
}

export interface InvariantCheck {
  /** Stable id used in reports and test assertions. */
  id: string;
  /** Return true when the invariant holds; may also return a problem string. */
  test: () => boolean | string;
  /** Optional human description included in the report. */
  description?: string;
}

export interface InvariantFailure {
  id: string;
  detail: string;
  description?: string;
}

export interface InvariantReport {
  ok: boolean;
  checked: number;
  failures: InvariantFailure[];
}

/**
 * Run every check, collecting failures instead of stopping at the first one.
 * A check that throws is reported as a failure with the thrown message.
 */
export function runInvariantChecks(checks: ReadonlyArray<InvariantCheck>): InvariantReport {
  const failures: InvariantFailure[] = [];
  for (const check of checks) {
    let outcome: boolean | string;
    try {
      outcome = check.test();
    } catch (error) {
      outcome = error instanceof Error ? error.message : String(error);
    }
    if (outcome !== true) {
      failures.push({
        id: check.id,
        detail: typeof outcome === 'string' ? outcome : 'invariant returned false',
        ...(check.description !== undefined ? { description: check.description } : {})
      });
    }
  }
  return { ok: failures.length === 0, checked: checks.length, failures };
}

/** Throw one aggregated InvariantError when any check failed. */
export function assertValid(report: InvariantReport, label = 'Invariant check'): void {
  if (report.ok) return;
  throw new InvariantError(
    `${label} failed (${report.failures.length}/${report.checked}): ` +
      report.failures.map((f) => `${f.id}: ${f.detail}`).join('; '),
    { failures: report.failures }
  );
}

/** Validate required, non-empty string fields on a record. */
export function assertRecordFields(
  value: unknown,
  fields: ReadonlyArray<string>,
  label = 'record'
): asserts value is Record<string, unknown> {
  invariant(value !== null && typeof value === 'object' && !Array.isArray(value), `${label} must be an object`);
  for (const field of fields) {
    const fieldValue = (value as Record<string, unknown>)[field];
    invariant(typeof fieldValue === 'string' && fieldValue.length > 0, `${label}.${field} must be a non-empty string`, { field });
  }
}

/** Guard an array index, returning the element or throwing a typed invariant. */
export function checkedIndex<T>(items: ReadonlyArray<T>, index: number, label = 'index'): T {
  invariant(Number.isInteger(index) && index >= 0 && index < items.length, `${label} ${index} out of range [0, ${items.length})`, { index, length: items.length });
  return items[index] as T;
}

/** Guard a Map lookup by entity id. */
export function checkedGet<K, V>(map: ReadonlyMap<K, V>, key: K, label = 'entity'): V {
  const value = map.get(key);
  invariant(value !== undefined, `Missing ${label}: ${String(key)}`, { key: String(key) });
  return value;
}
