// SPDX-License-Identifier: MIT
/* Domain 2 (0072): clearances, grid pitches, tolerances and timeouts live in
 * one engineering-constants module instead of scattered literals. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ENGINEERING_CONSTANTS,
  NM_PER_MM,
  NM_PER_MIL,
  NM_PER_INCH,
  MM_PER_MIL,
  DEFAULT_GRID_MM,
  DEFAULT_CLEARANCE_MM,
  MM_REPORT_DECIMALS,
  WORKER_REQUEST_TIMEOUT_MS
} from '../src/studio/engineering-constants.ts';
import { NM_PER_MM as GEOMETRY_NM_PER_MM, NM_PER_MIL as GEOMETRY_NM_PER_MIL } from '../src/studio/pcb-geometry-nm.ts';
import { NM_PER_MM as BRANDED_NM_PER_MM } from '../src/studio/branded-units.ts';
import { nearlyEqual } from '../src/studio/numeric.ts';

test('0072 engineering constants are finite, positive and frozen', () => {
  assert.equal(Object.isFrozen(ENGINEERING_CONSTANTS), true);
  for (const [name, value] of Object.entries(ENGINEERING_CONSTANTS)) {
    assert.ok(Number.isFinite(value), `${name} must be finite`);
    assert.ok(value > 0, `${name} must be positive`);
  }
});

test('0072 unit conversions are exact by construction', () => {
  assert.equal(NM_PER_MM, 1_000_000);
  assert.equal(NM_PER_MIL, 25_400);
  assert.equal(NM_PER_INCH, 25_400_000);
  assert.ok(nearlyEqual(NM_PER_MM * MM_PER_MIL, NM_PER_MIL));
  assert.equal(NM_PER_INCH, NM_PER_MIL * 1000);
  assert.equal(GEOMETRY_NM_PER_MM, NM_PER_MM);
  assert.equal(GEOMETRY_NM_PER_MIL, NM_PER_MIL);
  assert.equal(BRANDED_NM_PER_MM, NM_PER_MM);
});

test('0072 defaults are sane engineering values', () => {
  assert.ok(DEFAULT_GRID_MM > 0 && DEFAULT_GRID_MM <= 1);
  assert.ok(DEFAULT_CLEARANCE_MM > 0 && DEFAULT_CLEARANCE_MM < 1);
  assert.equal(Number.isInteger(MM_REPORT_DECIMALS), true);
  assert.ok(WORKER_REQUEST_TIMEOUT_MS >= 1000);
});

test('0072 constants have a single owner (no redefined literals)', () => {
  const forbidden: ReadonlyArray<{ file: string; pattern: RegExp; hint: string }> = [
    { file: 'src/studio/pcb-geometry-nm.ts', pattern: /=\s*1_000_000\s*;/, hint: 'NM_PER_MM' },
    { file: 'src/studio/pcb-geometry-nm.ts', pattern: /=\s*25_400\s*;/, hint: 'NM_PER_MIL' },
    { file: 'src/studio/branded-units.ts', pattern: /=\s*1_000_000\s*;/, hint: 'NM_PER_MM' },
    { file: 'src/studio/branded-units.ts', pattern: /=\s*25_400\s*;/, hint: 'NM_PER_MIL' },
    { file: 'src/studio/branded-units.ts', pattern: /=\s*0\.0254\s*;/, hint: 'MM_PER_MIL' },
    { file: 'src/studio/drc-util.ts', pattern: /decimals\s*=\s*4\b/, hint: 'MM_REPORT_DECIMALS' },
    { file: 'src/studio/interop-worker.ts', pattern: /:\s*30_000\b/, hint: 'WORKER_REQUEST_TIMEOUT_MS' }
  ];
  for (const { file, pattern, hint } of forbidden) {
    const source = readFileSync(file, 'utf8');
    assert.equal(pattern.test(source), false, `${file} must import ${hint} from engineering-constants.ts instead of redefining it`);
  }
});
