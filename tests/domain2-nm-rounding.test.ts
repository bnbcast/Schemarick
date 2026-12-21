// SPDX-License-Identifier: MIT
/* Domain 2 (0079): PCB geometry works in integer nanometers, and DRC
 * millimetre values are rounded explicitly at report boundaries.
 *
 * The property sweep fuzzes the conversion helpers with a deterministic PRNG:
 * every Nm-producing helper must return a safe integer for any input, so
 * repeated edits can never accumulate floating-point drift.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as G from '../src/studio/pcb-geometry-nm.ts';
import { roundMm } from '../src/studio/drc-util.ts';

/** Deterministic 32-bit LCG so failures are reproducible. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

test('0079 Nm conversions round half away from zero at the boundary', () => {
  assert.equal(G.mmToNm(0), 0);
  assert.equal(G.mmToNm(0.0000004), 0);
  assert.equal(G.mmToNm(0.0000005), 1);
  assert.equal(G.mmToNm(-0.0000005), -1);
  assert.equal(G.mmToNm(1.6), 1_600_000);
  assert.equal(G.milToNm(1), 25_400);
  assert.equal(G.normalizeNm(1.4), 1);
  assert.equal(G.normalizeNm(1.5), 2);
});

test('0079 every Nm-producing helper returns safe integers for fuzzed input', () => {
  const rnd = lcg(0x5eed);
  const inputs = [0, 1e-12, -1e-12, 0.00000049, 0.00000051, 1.6, -2.54, 1e9, -1e9, NaN, Infinity, -Infinity];
  for (let i = 0; i < 500; i++) inputs.push((rnd() - 0.5) * 1e7);
  for (const v of inputs) {
    const x = G.normalizeNm(v);
    const y = G.normalizeNm(-v);
    const outputs: Array<[string, number]> = [
      ['mmToNm', G.mmToNm(v)],
      ['milToNm', G.milToNm(v)],
      ['normalizeNm', x],
      ['snapNm', G.snapNm(v, 25400)],
      ['distanceNm', G.distanceNm({ x, y }, { x: y, y: x })],
      ['scaleNm', G.scaleNm({ x, y }, 1 / 3).x],
      ['rotatePointNm', G.rotatePointNm({ x, y }, { x: 0, y: 0 }, 37.5).y],
      ['bboxNm', G.bboxNm([{ x, y }, { x: y, y: x }])?.maxX ?? 0]
    ];
    for (const [name, out] of outputs) {
      assert.ok(Number.isSafeInteger(out), `${name}(${v}) = ${out} is not a safe integer`);
    }
  }
});

test('0079 DRC millimetre rounding is explicit and finite', () => {
  assert.equal(roundMm(1.23456), 1.2346);
  assert.equal(roundMm(1.23456, 3), 1.235);
  assert.equal(roundMm(-0.00004), 0);
  assert.equal(roundMm(1234.5678, 2), 1234.57);
  for (const bad of [NaN, Infinity, -Infinity]) assert.equal(roundMm(bad), 0, `roundMm(${bad}) must stay finite`);
});

test('0079 no ad-hoc mm-to-nm scaling outside pcb-geometry-nm.ts', () => {
  const files = readdirSync('src/studio').filter((f) => /^pcb-geometry-.*\.ts$/.test(f) && f !== 'pcb-geometry-nm.ts');
  assert.ok(files.length > 5, 'expected the pcb-geometry family');
  const offenders: string[] = [];
  for (const name of files) {
    const file = join('src/studio', name);
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      /* A bare * 1e6 is an mm->nm conversion; `/ 1e6` afterwards is display rounding. */
      if (/Math\.round\([^)]*\*\s*1e6\)/.test(line) && !/\/\s*1e6/.test(line)) {
        offenders.push(`${file.replace(/\\/g, '/')}:${i + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(offenders, [], 'use mmToNm() from pcb-geometry-nm.ts:\n' + offenders.join('\n'));
});
