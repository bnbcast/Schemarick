/* Result/Option primitives shared by pure engineering helpers (hardening 0040).
 *
 * The project uses `T | null` for "may be absent" at UI boundaries, but pure
 * helpers benefit from explicit tagged shapes: a `Result` distinguishes a real
 * value from a typed failure, and an `Option` distinguishes "absent" from
 * "present but null/undefined". Both are plain frozen-friendly objects with no
 * dependencies, so they run identically in Node tests and the browser.
 */

export type Result<T, E = Error> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export type Option<T> =
  | { readonly some: true; readonly value: T }
  | { readonly some: false };

/** Construct a successful Result. */
export function Ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

/** Construct a failed Result. */
export function Err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

/** Construct a present Option. */
export function Some<T>(value: T): Option<T> {
  return { some: true, value };
}

/** The absent Option (shared frozen singleton). */
export const None: Option<never> = Object.freeze({ some: false });

export function isOk<T, E>(result: Result<T, E>): result is { readonly ok: true; readonly value: T } {
  return result.ok;
}

export function isErr<T, E>(result: Result<T, E>): result is { readonly ok: false; readonly error: E } {
  return !result.ok;
}

export function isSome<T>(option: Option<T>): option is { readonly some: true; readonly value: T } {
  return option.some;
}

export function isNone<T>(option: Option<T>): option is { readonly some: false } {
  return !option.some;
}

/** Map the success branch, leaving failures untouched. */
export function mapResult<T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
  return result.ok ? Ok(fn(result.value)) : result;
}

/** Map the failure branch, leaving successes untouched. */
export function mapErr<T, E, F>(result: Result<T, E>, fn: (error: E) => F): Result<T, F> {
  return result.ok ? result : Err(fn(result.error));
}

/** Chain a fallible computation on the success branch (monadic bind). */
export function andThen<T, U, E>(result: Result<T, E>, fn: (value: T) => Result<U, E>): Result<U, E> {
  return result.ok ? fn(result.value) : result;
}

/** Extract the value or return a fallback. */
export function unwrapOr<T, E, U = T>(result: Result<T, E>, fallback: U): T | U {
  return result.ok ? result.value : fallback;
}

/** Extract the value or lazily compute a fallback from the error. */
export function unwrapOrElse<T, E, U = T>(result: Result<T, E>, fn: (error: E) => U): T | U {
  return result.ok ? result.value : fn(result.error);
}

/** Extract the value, throwing the error when failed. */
export function unwrap<T, E>(result: Result<T, E>): T {
  if (result.ok) return result.value;
  throw result.error instanceof Error ? result.error : new Error(String(result.error));
}

/** Collapse both branches into one value. */
export function matchResult<T, E, U>(
  result: Result<T, E>,
  onOk: (value: T) => U,
  onErr: (error: E) => U
): U {
  return result.ok ? onOk(result.value) : onErr(result.error);
}

/** Map the present branch of an Option. */
export function mapOption<T, U>(option: Option<T>, fn: (value: T) => U): Option<U> {
  return option.some ? Some(fn(option.value)) : None;
}

/** Chain an Option-returning computation on the present branch. */
export function andThenOption<T, U>(option: Option<T>, fn: (value: T) => Option<U>): Option<U> {
  return option.some ? fn(option.value) : None;
}

/** Extract an Option value or return a fallback. */
export function unwrapOptionOr<T, U = T>(option: Option<T>, fallback: U): T | U {
  return option.some ? option.value : fallback;
}

/** `null`/`undefined` become None; everything else (including 0, '', false) is Some. */
export function fromNullable<T>(value: T | null | undefined): Option<T> {
  return value === null || value === undefined ? None : Some(value);
}

export function toNullable<T>(option: Option<T>): T | null {
  return option.some ? option.value : null;
}

/** Run a throwing function and capture the failure as a Result. */
export function tryCatch<T>(fn: () => T): Result<T, Error> {
  try {
    return Ok(fn());
  } catch (error) {
    return Err(error instanceof Error ? error : new Error(String(error)));
  }
}

/** Await a promise and capture rejection as a Result. */
export async function tryCatchAsync<T>(fn: () => Promise<T>): Promise<Result<T, Error>> {
  try {
    return Ok(await fn());
  } catch (error) {
    return Err(error instanceof Error ? error : new Error(String(error)));
  }
}

/** Collect Results into a Result of an array; the first failure wins. */
export function allResults<T, E>(results: ReadonlyArray<Result<T, E>>): Result<T[], E> {
  const values: T[] = [];
  for (const result of results) {
    if (!result.ok) return result;
    values.push(result.value);
  }
  return Ok(values);
}

/** Split Results into their successes and failures, preserving order. */
export function partitionResults<T, E>(results: ReadonlyArray<Result<T, E>>): { values: T[]; errors: E[] } {
  const values: T[] = [];
  const errors: E[] = [];
  for (const result of results) {
    if (result.ok) values.push(result.value);
    else errors.push(result.error);
  }
  return { values, errors };
}
