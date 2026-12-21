// SPDX-License-Identifier: MIT
/* Generate the TypeScript types for the sim-core WASM ABI from its single
 * source of truth: the `#[wasm_bindgen] pub fn *_wasm` exports in
 * crates/sim-core/src/lib.rs (hardening 0067).
 *
 *   node --experimental-strip-types scripts/gen-wasm-bindings.ts          # rewrite the block
 *   node --experimental-strip-types scripts/gen-wasm-bindings.ts --check  # fail on drift
 *
 * The generated block lives in src/types/schemarick.d.ts between the markers
 * below. Never edit it by hand: change the Rust signature and re-run.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export const RUST_SOURCE = join(REPO_ROOT, 'crates', 'sim-core', 'src', 'lib.rs');
export const TS_TARGET = join(REPO_ROOT, 'src', 'types', 'schemarick.d.ts');
export const BEGIN_MARKER = '/* BEGIN GENERATED WASM BINDINGS - source: crates/sim-core/src/lib.rs (scripts/gen-wasm-bindings.ts) */';
export const END_MARKER = '/* END GENERATED WASM BINDINGS */';

export interface WasmExport {
  name: string;
  params: Array<{ name: string; tsType: string }>;
  returnType: string;
}

const PRIMITIVES: Readonly<Record<string, string>> = Object.freeze({
  usize: 'number',
  isize: 'number',
  u8: 'number',
  u16: 'number',
  u32: 'number',
  u64: 'number',
  i8: 'number',
  i16: 'number',
  i32: 'number',
  i64: 'number',
  f32: 'number',
  f64: 'number',
  bool: 'boolean',
  String: 'string'
});

const SLICE_TYPES: Readonly<Record<string, string>> = Object.freeze({
  '&[u32]': 'Uint32Array',
  '&[i32]': 'Int32Array',
  '&[f64]': 'Float64Array',
  '&[u8]': 'Uint8Array',
  '&str': 'string'
});

const VEC_TYPES: Readonly<Record<string, string>> = Object.freeze({
  'Vec<u32>': 'Uint32Array',
  'Vec<i32>': 'Int32Array',
  'Vec<f64>': 'Float64Array',
  'Vec<u8>': 'Uint8Array'
});

/** Map one Rust type token to its TypeScript representation. */
export function mapRustType(rustType: string): string {
  const t = rustType.trim();
  if (SLICE_TYPES[t]) return SLICE_TYPES[t];
  if (VEC_TYPES[t]) return VEC_TYPES[t];
  if (PRIMITIVES[t]) return PRIMITIVES[t];
  throw new Error(`gen-wasm-bindings: unmapped Rust type "${t}" - extend the mapping tables`);
}

export function toCamel(name: string): string {
  return name.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

/** Split a Rust parameter list on top-level commas (ignores commas inside <> or ()). */
function splitParams(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of list) {
    if (ch === '<' || ch === '(') depth += 1;
    else if (ch === '>' || ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Parse every `#[wasm_bindgen] pub fn <name>_wasm(...) -> <ret>` signature. */
export function parseWasmExports(rustSource: string): WasmExport[] {
  const exports: WasmExport[] = [];
  const re = /pub fn ([a-z0-9_]+_wasm)\s*\(([\s\S]*?)\)\s*->\s*([^{]+)\{/g;
  for (const match of rustSource.matchAll(re)) {
    const [, name, rawParams, rawReturn] = match;
    if (!name || rawParams === undefined || rawReturn === undefined) continue;
    const params = splitParams(rawParams).map((param) => {
      const colon = param.indexOf(':');
      if (colon < 0) throw new Error(`gen-wasm-bindings: malformed parameter "${param}" in ${name}`);
      const paramName = param.slice(0, colon).trim();
      return { name: toCamel(paramName), tsType: mapRustType(param.slice(colon + 1)) };
    });
    exports.push({ name, params, returnType: mapRustType(rawReturn) });
  }
  return exports;
}

function joinParams(params: WasmExport['params']): string {
  return params.map((p) => `${p.name}: ${p.tsType}`).join(', ');
}

/** Render the generated interface block (including markers). */
export function renderBindings(exports: readonly WasmExport[]): string {
  const lines = [
    BEGIN_MARKER,
    'export interface SimCoreWasmExports {',
    ...exports.map((e) => `  ${e.name}(${joinParams(e.params)}): ${e.returnType};`),
    '}',
    END_MARKER
  ];
  return lines.join('\n');
}

/** Current generated block inside a checked-in TypeScript file, or null when absent. */
export function extractBindings(tsSource: string): string | null {
  const begin = tsSource.indexOf(BEGIN_MARKER);
  const end = tsSource.indexOf(END_MARKER);
  if (begin < 0 || end < 0 || end < begin) return null;
  return tsSource.slice(begin, end + END_MARKER.length);
}

/** Drift report: empty when the checked-in block matches the Rust ABI. */
export function checkBindings(rustSource: string, tsSource: string): string[] {
  const expected = renderBindings(parseWasmExports(rustSource));
  const actual = extractBindings(tsSource);
  if (actual === null) return ['generated WASM binding markers missing from src/types/schemarick.d.ts'];
  if (actual !== expected) return ['generated WASM bindings are stale - run node --experimental-strip-types scripts/gen-wasm-bindings.ts'];
  return [];
}

function main(): void {
  const check = process.argv.includes('--check');
  const rust = readFileSync(RUST_SOURCE, 'utf8');
  const ts = readFileSync(TS_TARGET, 'utf8');
  const exports = parseWasmExports(rust);
  const block = renderBindings(exports);
  if (check) {
    const problems = checkBindings(rust, ts);
    for (const p of problems) console.error('FAIL ' + p);
    console.log(problems.length ? 'BINDINGS FAIL' : `BINDINGS PASS (${exports.length} WASM exports in sync)`);
    if (problems.length) process.exit(1);
    return;
  }
  const actual = extractBindings(ts);
  if (actual === null) {
    console.error('FAIL markers missing from src/types/schemarick.d.ts');
    process.exit(1);
  }
  writeFileSync(TS_TARGET, ts.replace(actual, block));
  console.log(`wrote ${exports.length} WASM exports to src/types/schemarick.d.ts`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
