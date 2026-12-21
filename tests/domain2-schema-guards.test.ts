// SPDX-License-Identifier: MIT
/* Domain 2 (0066): runtime schema guards for external JSON, applied at the
 * Studio localStorage boundaries. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  arrayOf,
  isBoolean,
  isFiniteNumber,
  isRecord,
  isString,
  objectOf,
  oneOf,
  optional,
  parseJsonWith,
  parseWith,
  recordOf
} from '../src/studio/schema-guards.ts';

interface Point { x: number; y: number; label?: string }

const pointGuard = objectOf<Point>({ x: isFiniteNumber, y: isFiniteNumber, label: optional(isString) });

test('0066 primitive and literal guards', () => {
  assert.equal(isRecord({}), true);
  assert.equal(isRecord([]), false);
  assert.equal(isRecord(null), false);
  assert.equal(isFiniteNumber(1.5), true);
  assert.equal(isFiniteNumber(NaN), false);
  assert.equal(isFiniteNumber('1'), false);
  assert.equal(isBoolean(false), true);
  assert.equal(isString('x'), true);
  assert.equal(oneOf(['a', 'b'] as const)('a'), true);
  assert.equal(oneOf(['a', 'b'] as const)('c'), false);
});

test('0066 object, array and record guards compose', () => {
  assert.equal(pointGuard({ x: 1, y: 2 }), true);
  assert.equal(pointGuard({ x: 1, y: 2, label: 'p' }), true);
  assert.equal(pointGuard({ x: 1 }), false);
  assert.equal(pointGuard({ x: NaN, y: 2 }), false);
  assert.equal(pointGuard({ x: 1, y: 2, label: 3 }), false);
  assert.equal(pointGuard('1,2'), false);

  const points = arrayOf(pointGuard, { maxLength: 2 });
  assert.equal(points([{ x: 0, y: 0 }]), true);
  assert.equal(points([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }]), false, 'length cap rejects oversized payloads');
  assert.equal(points([{ x: 0, y: 0 }, { x: 'bad', y: 1 }]), false);

  const byId = recordOf(pointGuard, { maxLength: 1 });
  assert.equal(byId({ a: { x: 0, y: 0 } }), true);
  assert.equal(byId({ a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }), false);
  assert.equal(byId({ a: { x: 'bad', y: 0 } }), false);
});

test('0066 parseJsonWith returns typed Results instead of throwing', () => {
  assert.deepEqual(parseJsonWith(pointGuard, '{"x":1,"y":2}', 'point'), { ok: true, value: { x: 1, y: 2 } });
  for (const bad of [null, undefined, '', '{oops', '[]', '{"x":1}', '{"x":"1","y":2}']) {
    const result = parseJsonWith(pointGuard, bad, 'point');
    assert.equal(result.ok, false, String(bad));
  }
  assert.match(String(parseJsonWith(pointGuard, '{oops', 'point').ok === false ? 'err' : ''), /err/);
  const failure = parseJsonWith(pointGuard, '{oops', 'point');
  if (!failure.ok) assert.match(failure.error.message, /point: malformed JSON/);
  assert.equal(parseWith(isFiniteNumber, 3, 'n').ok, true);
  assert.equal(parseWith(isFiniteNumber, '3', 'n').ok, false);
});

test('0066 Studio localStorage readers validate instead of blind-casting', () => {
  const source = readFileSync('src/studio/SchemPcbView.tsx', 'utf8');
  assert.ok(source.includes('parseJsonWith('), 'SchemPcbView must validate stored JSON');
  assert.ok(source.includes('manualTraceGuard'));
  assert.ok(source.includes('posEntryGuard'));
  /* No remaining `JSON.parse(raw)` on a localStorage value. */
  assert.equal(/JSON\.parse\(\s*raw\s*\)/.test(source), false);
  assert.equal(/as Record<string, PosEntry>/.test(source), false);
});
