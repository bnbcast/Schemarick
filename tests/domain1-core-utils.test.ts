import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Ok, Err, Some, None, isOk, isErr, isSome, isNone,
  mapResult, mapErr, andThen, unwrapOr, unwrapOrElse, unwrap, matchResult,
  mapOption, andThenOption, unwrapOptionOr, fromNullable, toNullable,
  tryCatch, tryCatchAsync, allResults, partitionResults
} from '../src/studio/result.ts';
import {
  SchemarickError, isSchemarickError, categorizeError, errorCodeOf,
  toStructuredError, reportError, describeError, isAbortError, isTimeoutError,
  TimeoutError, CancelledError
} from '../src/studio/errors.ts';
import {
  InvariantError, invariant, assertNever, runInvariantChecks, assertValid,
  assertRecordFields, checkedIndex, checkedGet
} from '../src/studio/invariants.ts';

/* ---------------------------- Result / Option ---------------------------- */

test('Result: constructors, maps, bind, unwrap and match', () => {
  assert.equal(isOk(Ok(2)), true);
  assert.equal(isErr(Err('bad')), true);
  assert.deepEqual(mapResult(Ok(2), (n) => n * 3), Ok(6));
  assert.deepEqual(mapResult(Err('x'), (n: number) => n * 3), Err('x'));
  assert.deepEqual(mapErr(Err('x'), (e) => e.toUpperCase()), Err('X'));
  assert.deepEqual(andThen(Ok(2), (n) => (n > 0 ? Ok(n + 1) : Err('neg'))), Ok(3));
  assert.deepEqual(andThen(Err('e'), (n: number) => Ok(n)), Err('e'));
  assert.equal(unwrapOr(Err('e'), 9), 9);
  assert.equal(unwrapOrElse(Err('e'), (e) => e.length), 1);
  assert.equal(unwrap(Ok('v')), 'v');
  assert.throws(() => unwrap(Err(new Error('boom'))), /boom/);
  assert.equal(matchResult(Ok(2), (n) => `ok ${n}`, () => 'err'), 'ok 2');
  assert.equal(matchResult(Err('x'), () => 'ok', (e) => `err ${e}`), 'err x');
});

test('Option: nullish conversion keeps falsy values present', () => {
  assert.deepEqual(Some(0), { some: true, value: 0 });
  assert.equal(isSome(Some(0)), true);
  assert.equal(isNone(None), true);
  assert.deepEqual(fromNullable(0), Some(0));
  assert.deepEqual(fromNullable(false), Some(false));
  assert.deepEqual(fromNullable(''), Some(''));
  assert.deepEqual(fromNullable(null), None);
  assert.deepEqual(fromNullable(undefined), None);
  assert.equal(toNullable(None), null);
  assert.equal(toNullable(Some('x')), 'x');
  assert.deepEqual(mapOption(Some(2), (n) => n + 1), Some(3));
  assert.deepEqual(mapOption(None, (n: number) => n + 1), None);
  assert.deepEqual(andThenOption(Some(2), (n) => (n > 1 ? Some(n) : None)), Some(2));
  assert.equal(unwrapOptionOr(None, 'fallback'), 'fallback');
});

test('Result: tryCatch, allResults and partitionResults preserve order', () => {
  assert.deepEqual(tryCatch(() => 1), Ok(1));
  const failed = tryCatch(() => { throw new Error('nope'); });
  assert.equal(failed.ok, false);
  assert.deepEqual(allResults([Ok(1), Ok(2)]), Ok([1, 2]));
  assert.deepEqual(allResults([Ok(1), Err('a'), Err('b')]), Err('a'));
  const split = partitionResults([Ok(1), Err('a'), Ok(2), Err('b')]);
  assert.deepEqual(split.values, [1, 2]);
  assert.deepEqual(split.errors, ['a', 'b']);
});

test('Result: tryCatchAsync captures rejection', async () => {
  assert.deepEqual(await tryCatchAsync(async () => 5), Ok(5));
  const res = await tryCatchAsync(async () => { throw new Error('async boom'); });
  assert.equal(res.ok, false);
});

/* ------------------------------- Errors ------------------------------- */

test('Errors: categorize abort, timeout, storage, network, wasm and unknown', () => {
  const abort = new DOMException('aborted', 'AbortError');
  assert.equal(isAbortError(abort), true);
  assert.equal(categorizeError(abort), 'cancelled');
  assert.equal(categorizeError(new TimeoutError('slow')), 'timeout');
  assert.equal(isTimeoutError(new DOMException('late', 'TimeoutError')), true);
  assert.equal(categorizeError(new SchemarickError('STORAGE_QUOTA', 'full')), 'storage');
  assert.equal(categorizeError(new SchemarickError('NETWORK_DOWN', 'offline')), 'network');
  assert.equal(categorizeError(new SchemarickError('WASM_TRAP', 'trap')), 'wasm');
  assert.equal(categorizeError(new Error('fetch failed')), 'network');
  assert.equal(categorizeError(new Error('IndexedDB unavailable')), 'storage');
  assert.equal(categorizeError(new Error('WebAssembly compile error')), 'wasm');
  assert.equal(categorizeError('just a string'), 'unknown');
});

test('Errors: structured records keep code, context and recoverability', () => {
  const err = new SchemarickError('VALIDATION_FAILED', 'bad input', { context: { field: 'x' }, recoverable: false });
  assert.equal(isSchemarickError(err), true);
  const record = toStructuredError(err, { context: { extra: 1 } });
  assert.equal(record.code, 'VALIDATION_FAILED');
  assert.equal(record.category, 'validation');
  assert.equal(record.recoverable, false);
  assert.deepEqual(record.context, { field: 'x', extra: 1 });
  assert.equal(errorCodeOf(err), 'VALIDATION_FAILED');
  assert.equal(errorCodeOf(new RangeError('r')), 'RANGE_ERROR');
  assert.match(describeError(err), /^\[validation\] VALIDATION_FAILED: bad input$/);
});

test('Errors: reportError invokes the sink and never lets a broken sink mask the failure', () => {
  const entries: string[] = [];
  const record = reportError(new Error('disk on fire'), (entry) => entries.push(entry.message));
  assert.equal(record.message, 'disk on fire');
  assert.deepEqual(entries, ['disk on fire']);
  const survived = reportError(new Error('second'), () => { throw new Error('sink broke'); });
  assert.equal(survived.message, 'second');
});

test('Errors: typed timeout and cancellation errors carry stable codes', () => {
  assert.equal(new TimeoutError('t').code, 'TIMEOUT');
  assert.equal(new CancelledError().code, 'CANCELLED');
  assert.equal(categorizeError(new CancelledError()), 'cancelled');
});

/* ----------------------------- Invariants ----------------------------- */

test('Invariants: invariant throws typed errors with context', () => {
  invariant(true, 'never');
  assert.throws(
    () => invariant(false, 'must hold', { id: 7 }),
    (error: unknown) => error instanceof InvariantError && error.code === 'INVARIANT_VIOLATION' && error.context.id === 7
  );
  assert.throws(() => assertNever('x' as never), InvariantError);
});

test('Invariants: reports collect every failure including throwing checks', () => {
  const report = runInvariantChecks([
    { id: 'a', test: () => true },
    { id: 'b', test: () => false, description: 'always fails' },
    { id: 'c', test: () => { throw new Error('exploded'); } },
    { id: 'd', test: () => 'custom detail' }
  ]);
  assert.equal(report.ok, false);
  assert.equal(report.checked, 4);
  assert.deepEqual(report.failures.map((f) => f.id), ['b', 'c', 'd']);
  assert.equal(report.failures[1]?.detail, 'exploded');
  assert.equal(report.failures[2]?.detail, 'custom detail');
  assert.throws(() => assertValid(report), /Invariant check failed \(3\/4\)/);
  assert.doesNotThrow(() => assertValid(runInvariantChecks([{ id: 'ok', test: () => true }])));
});

test('Invariants: guarded indexing and lookups reject dangling ids', () => {
  assert.equal(checkedIndex(['a', 'b'], 1), 'b');
  assert.throws(() => checkedIndex(['a'], 1), InvariantError);
  const map = new Map([['x', 1]]);
  assert.equal(checkedGet(map, 'x'), 1);
  assert.throws(() => checkedGet(map, 'missing'), /Missing entity: missing/);
  assert.throws(() => assertRecordFields({ a: '' }, ['a']), /non-empty string/);
  assert.doesNotThrow(() => assertRecordFields({ a: 'ok' }, ['a']));
});
