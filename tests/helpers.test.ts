import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEngValue, stableStringify } from '../src/studio/helpers.ts';
import { resolveInitialTheme } from '../src/studio/ide-polish.ts';
import { normalizeAngleDeg, screenToMathAngleDeg, mathToScreenAngleDeg, windingFromSignedArea, arcSweepDeg } from '../src/studio/coordinate-conventions.ts';

test('stableStringify sorts object keys recursively but preserves array order', () => {
  const a = { z: 1, a: { d: 4, c: 3 }, list: [3, 1, 2] };
  const b = { list: [3, 1, 2], a: { c: 3, d: 4 }, z: 1 };
  assert.equal(stableStringify(a), '{"a":{"c":3,"d":4},"list":[3,1,2],"z":1}');
  assert.equal(stableStringify(a), stableStringify(b));
});

test('stableStringify matches JSON semantics for undefined, NaN and Infinity', () => {
  assert.equal(stableStringify({ a: undefined, b: NaN, c: Infinity, d: -Infinity }), '{"b":null,"c":null,"d":null}');
  assert.equal(stableStringify([undefined, NaN]), '[null,null]');
});

test('stableStringify rejects circular structures and BigInt instead of hanging', () => {
  const cyclic: Record<string, unknown> = { a: 1 };
  cyclic.self = cyclic;
  assert.throws(() => stableStringify(cyclic), /circular/i);
  assert.throws(() => stableStringify({ n: 10n }), /BigInt/);
});

test('parseEngValue keeps the SI case distinction: M is mega, m is milli', () => {  assert.equal(parseEngValue('1M'), 1e6);
  assert.equal(parseEngValue('4M7'), 4.7e6);
  assert.equal(parseEngValue('1m'), 1e-3);
  assert.equal(parseEngValue('2m2'), 2.2e-3);
  // Legacy ohms field keeps its historical "m means mega" behavior.
  assert.equal(parseEngValue('4m7', { id: 'ohms' }), 4.7e6);
  assert.ok(Math.abs((parseEngValue('100uF') as number) - 100e-6) < 1e-15);
  assert.equal(parseEngValue('2k2'), 2200);
});

test('coordinate conventions: frame conversion, winding and arc sweep', () => {
  assert.equal(normalizeAngleDeg(-90), 270);
  assert.equal(normalizeAngleDeg(450), 90);
  assert.equal(normalizeAngleDeg(180, 180), 0);
  assert.equal(normalizeAngleDeg(Number.NaN), 0);
  // Y-down screen angle 30° is Y-up math angle -30° (330°) and back.
  assert.equal(screenToMathAngleDeg(30), 330);
  assert.equal(mathToScreenAngleDeg(330), 30);
  // Shoelace sign means opposite windings in the two frames.
  assert.equal(windingFromSignedArea(4, 'up'), 'ccw');
  assert.equal(windingFromSignedArea(4, 'down'), 'cw');
  assert.equal(windingFromSignedArea(0), 'degenerate');
  // Arc sweeps: CCW 350→10 = 20°, CW 350→10 = -340°.
  assert.equal(arcSweepDeg(350, 10, 'ccw'), 20);
  assert.equal(arcSweepDeg(350, 10, 'cw'), -340);
  assert.equal(arcSweepDeg(10, 10, 'ccw'), 360);
});

test('resolveInitialTheme honors a saved choice over the OS scheme and defaults to it', () => {
  assert.equal(resolveInitialTheme('light', true), 'light');
  assert.equal(resolveInitialTheme('dark', false), 'dark');
  assert.equal(resolveInitialTheme(null, true), 'dark');
  assert.equal(resolveInitialTheme(null, false), 'light');
  assert.equal(resolveInitialTheme('bogus', false), 'light');
});
