// SPDX-License-Identifier: MIT
/* Domain 2 (0067/0076): the sim-core WASM ABI is generated from one schema
 * (the Rust wasm_bindgen exports) and the loader exposes typed wrappers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseWasmExports,
  mapRustType,
  renderBindings,
  extractBindings,
  checkBindings,
  BEGIN_MARKER,
  END_MARKER,
  RUST_SOURCE,
  TS_TARGET
} from '../scripts/gen-wasm-bindings.ts';
import { runErcWasm, checkDrcWasm, getSimCoreWasm } from '../src/wasm/sim-core-loader.ts';

const rustSource = readFileSync(RUST_SOURCE, 'utf8');
const tsSource = readFileSync(TS_TARGET, 'utf8');

test('0067 Rust wasm_bindgen exports parse into typed TS signatures', () => {
  const exports = parseWasmExports(rustSource);
  assert.deepEqual(exports.map((e) => e.name).sort(), [
    'abi_version_wasm',
    'check_drc_wasm',
    'export_bom_csv_wasm',
    'lint_sketch_wasm',
    'memory_bytes_wasm',
    'route_manhattan_wasm',
    'run_erc_wasm',
    'search_parts_wasm',
    'solve_nodal_wasm'
  ]);
  const drc = exports.find((e) => e.name === 'check_drc_wasm');
  assert.deepEqual(drc, {
    name: 'check_drc_wasm',
    params: [
      { name: 'rectsFlat', tsType: 'Int32Array' },
      { name: 'minClearance', tsType: 'number' }
    ],
    returnType: 'string'
  });
  // Vec<i32> must map to Int32Array, not Float64Array.
  assert.equal(exports.find((e) => e.name === 'route_manhattan_wasm')?.returnType, 'Int32Array');
});

test('0067 Rust type mapping covers the ABI surface and rejects unknown types', () => {
  assert.equal(mapRustType('&[u32]'), 'Uint32Array');
  assert.equal(mapRustType('&[f64]'), 'Float64Array');
  assert.equal(mapRustType('Vec<i32>'), 'Int32Array');
  assert.equal(mapRustType('&str'), 'string');
  assert.equal(mapRustType('usize'), 'number');
  assert.throws(() => mapRustType('Option<Widget>'), /unmapped Rust type/);
});

test('0067 checked-in bindings are in sync with the Rust schema', () => {
  assert.deepEqual(checkBindings(rustSource, tsSource), []);
  const block = extractBindings(tsSource);
  assert.ok(block, 'generated markers present');
  assert.ok(block?.startsWith(BEGIN_MARKER));
  assert.ok(block?.endsWith(END_MARKER));
});

test('0067 drift in either direction is detected', () => {
  const driftedRust = rustSource.replace('pub fn check_drc_wasm(rects_flat: &[i32]', 'pub fn check_drc_wasm(rects_flat: &[f64]');
  assert.notEqual(driftedRust, rustSource);
  assert.match(checkBindings(driftedRust, tsSource).join('\n'), /stale/);

  const driftedTs = tsSource.replace('minClearance: number): string;', 'minClearance: bigint): string;');
  assert.notEqual(driftedTs, tsSource);
  assert.match(checkBindings(rustSource, driftedTs).join('\n'), /stale/);

  assert.match(checkBindings(rustSource, 'no markers here').join('\n'), /markers missing/);

  const removedExport = rustSource.replace(/pub fn lint_sketch_wasm[\s\S]*?\n}\n/, '');
  assert.match(checkBindings(removedExport, tsSource).join('\n'), /stale/);
});

test('0067 rendered interface is deterministic and marker-delimited', () => {
  const block = renderBindings(parseWasmExports(rustSource));
  assert.equal(block, renderBindings(parseWasmExports(rustSource)));
  assert.equal(countOccurrences(block, BEGIN_MARKER), 1);
});

test('0076 typed WASM wrappers degrade to null instead of touching an unloaded module', () => {
  assert.equal(getSimCoreWasm(), null, 'no WASM in plain Node');
  assert.equal(runErcWasm(new Uint32Array([1]), new Uint32Array([0]), new Uint32Array([2])), null);
  assert.equal(checkDrcWasm(new Int32Array([0, 0, 10, 10]), 4), null);
});

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}
