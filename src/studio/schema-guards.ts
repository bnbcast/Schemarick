// SPDX-License-Identifier: MIT
/* Runtime schema guards for external JSON (hardening 0066).
 *
 * Everything crossing a trust boundary - localStorage, IndexedDB, URL hashes,
 * postMessage, imported files - must be validated before it is cast to an
 * application type. These combinators are dependency-free and return an
 * explicit Result instead of throwing on malformed input.
 *
 *   const point = objectOf({ x: isFiniteNumber, y: isFiniteNumber });
 *   const parsed = parseJsonWith(point, localStorage.getItem('pt'), 'point');
 *   if (parsed.ok) use(parsed.value);
 */
import { Err, Ok, type Result } from './result.ts';

/** A type predicate that proves an unknown value has shape T. */
export type Guard<T> = (value: unknown) => value is T;

interface GuardOptions {
  /** Reject arrays/records longer than this (zip-bomb and quota protection). */
  readonly maxLength?: number;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

/** Literal union guard: only the listed values pass. */
export function oneOf<T extends string | number>(values: readonly T[]): Guard<T> {
  const allowed = new Set<unknown>(values);
  return (value: unknown): value is T => allowed.has(value);
}

/** Array guard with an optional length cap. */
export function arrayOf<T>(item: Guard<T>, options: GuardOptions = {}): Guard<T[]> {
  const max = options.maxLength ?? Number.POSITIVE_INFINITY;
  return (value: unknown): value is T[] =>
    Array.isArray(value) && value.length <= max && value.every((entry) => item(entry));
}

/** Record guard whose values all pass `item`, with an optional key cap. */
export function recordOf<T>(item: Guard<T>, options: GuardOptions = {}): Guard<Record<string, T>> {
  const max = options.maxLength ?? Number.POSITIVE_INFINITY;
  return (value: unknown): value is Record<string, T> => {
    if (!isRecord(value)) return false;
    const keys = Object.keys(value);
    if (keys.length > max) return false;
    return keys.every((key) => item(value[key]));
  };
}

/** Object guard for a required shape; every field in `shape` must pass. */
export function objectOf<T extends object>(
  shape: { readonly [K in keyof T]: Guard<T[K]> }
): Guard<T> {
  const fields = Object.entries(shape) as Array<[string, Guard<unknown>]>;
  return (value: unknown): value is T => {
    if (!isRecord(value)) return false;
    return fields.every(([key, guard]) => guard(value[key]));
  };
}

/** Accept a missing key (or undefined) in addition to the guarded values. */
export function optional<T>(guard: Guard<T>): Guard<T | undefined> {
  return (value: unknown): value is T | undefined => value === undefined || guard(value);
}

/** Validate a parsed value, returning the typed Result or a labelled error. */
export function parseWith<T>(guard: Guard<T>, value: unknown, label = 'value'): Result<T, Error> {
  return guard(value) ? Ok(value) : Err(new Error(`${label}: JSON value does not match the expected schema`));
}

/** Parse JSON text (null/empty allowed) and validate it against a guard. */
export function parseJsonWith<T>(guard: Guard<T>, text: string | null | undefined, label = 'value'): Result<T, Error> {
  if (text === null || text === undefined || text === '') return Err(new Error(`${label}: no stored JSON`));
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return Err(new Error(`${label}: malformed JSON (${error instanceof Error ? error.message : String(error)})`));
  }
  return parseWith(guard, parsed, label);
}
