/* Domain 18: Rust harness items that cannot be compiled locally (0884/0885).
 * No cargo/rustc/gcc is installed in this checkout, so the suite verifies the
 * harness statically and checks that the compile gates degrade honestly.
 * CI (.github/workflows/rust-sim-core.yml) runs the real wasm and C builds. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  compileArgs,
  detectCompiler,
  findStaticLib,
  staticLibCandidates
} from '../scripts/check-c-header.ts';
import { REPO_ROOT, runNode } from './domain18-helpers.ts';
import {
  compareBenchmarks,
  countBenchFunctions,
  parseCriterionEstimate
} from '../scripts/check-rust-bench-regression.ts';

const CRATE = join(REPO_ROOT, 'crates', 'sim-core');

test('0885: the published header matches the Rust C ABI exports', () => {
  const header = readFileSync(join(CRATE, 'include', 'schemarick_sim_core.h'), 'utf8');
  const abi = readFileSync(join(CRATE, 'src', 'c_abi.rs'), 'utf8');
  for (const symbol of ['sch_solve_nodal_f64', 'sch_crc32']) {
    assert.equal(header.split(symbol).length - 1, 1, `${symbol} declared exactly once in the header`);
    assert.match(abi, new RegExp(`#\\[no_mangle\\][\\s\\S]{0,400}?extern "C" fn ${symbol}`), `${symbol} implemented with the C ABI`);
    assert.match(abi, new RegExp(`"${symbol}"`), `${symbol} listed in EXPORTED_C_SYMBOLS`);
  }
});

test('0885: the C smoke test compiles the header with warnings-as-errors and links the staticlib', () => {
  const c = readFileSync(join(CRATE, 'tests', 'c', 'header_smoke.c'), 'utf8');
  assert.match(c, /#include "schemarick_sim_core\.h"/);
  assert.match(c, /sch_solve_nodal_f64/);
  assert.match(c, /sch_crc32/);
  assert.match(c, /0xCBF43926u/);
  const manifest = readFileSync(join(CRATE, 'Cargo.toml'), 'utf8');
  assert.match(manifest, /crate-type = \[[^\]]*"staticlib"/);

  assert.equal(detectCompiler(['cc', 'gcc'], () => false), null, 'no compiler -> honest skip');
  assert.equal(detectCompiler(['cc', 'gcc'], (cmd) => cmd === 'gcc'), 'gcc');
  assert.ok(staticLibCandidates().some((p) => p.endsWith('libschemarick_sim_core.a')));
  const lib = findStaticLib('root', (p) => p.endsWith('libschemarick_sim_core.a') && p.includes('release'));
  assert.ok(lib);
  assert.match(lib.path, /target[\\/]release[\\/]libschemarick_sim_core\.a$/);
  const args = compileArgs('gcc', 'include', 'smoke.c', 'target/debug', 'out');
  for (const flag of ['-std=c11', '-Wall', '-Wextra', '-Werror', '-lschemarick_sim_core', '-lm']) assert.ok(args.includes(flag), `missing ${flag}`);
});

test('0885: without a compiler the check skips (or fails with --require), never claims a pass', () => {
  const plain = runNode('scripts/check-c-header.ts');
  const required = runNode('scripts/check-c-header.ts', ['--require']);
  if (/C HEADER SKIP/.test(plain.combined)) {
    assert.equal(plain.status, 0, 'a local skip is not a failure');
    assert.equal(required.status, 1, '--require turns the skip into a failure');
  } else {
    assert.equal(plain.status, 0, plain.combined);
  }
});

test('0884: wasm-bindgen tests exist and are gated to wasm32 with node runner', () => {
  const wasmTest = readFileSync(join(CRATE, 'tests', 'wasm_bindgen.rs'), 'utf8');
  assert.match(wasmTest, /#!\[cfg\(target_arch = "wasm32"\)\]/);
  // wasm-bindgen-test runs in Node by default; `run_in_node` is not a valid configure option.
  assert.doesNotMatch(wasmTest, /wasm_bindgen_test_configure!\(run_in_node\)/);
  assert.ok((wasmTest.match(/#\[wasm_bindgen_test\]/g) ?? []).length >= 4);
  const manifest = readFileSync(join(CRATE, 'Cargo.toml'), 'utf8');
  assert.match(manifest, /\[dev-dependencies\]/);
  assert.match(manifest, /wasm-bindgen-test = "0\.3"/);
  const lib = readFileSync(join(CRATE, 'src', 'lib.rs'), 'utf8');
  assert.match(lib, /#\[cfg\(not\(target_arch = "wasm32"\)\)\]\s*\n\s*#\[test\]\s*\n\s*fn concurrent_solver_instances_share_no_state/);
  const workflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'rust-sim-core.yml'), 'utf8');
  assert.match(workflow, /wasm-pack test --node crates\/sim-core --features wasm --locked/);
});

test('0886: the clean-install matrix covers Linux, macOS and Windows with npm ci + cargo test', () => {
  const workflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'clean-install.yml'), 'utf8');
  assert.match(workflow, /os: \[ubuntu-latest, macos-latest, windows-latest\]/);
  assert.match(workflow, /run: npm ci/);
  assert.match(workflow, /cargo test --locked --manifest-path crates\/sim-core\/Cargo\.toml/);
  assert.match(workflow, /run: npm test/);
  assert.match(workflow, /schedule:/);
});

test('0141: every Rust kernel has a Criterion benchmark and CI fails on >10% regressions', () => {
  const bench = readFileSync(join(CRATE, 'benches', 'solver_bench.rs'), 'utf8');
  const count = countBenchFunctions(bench);
  assert.ok(count >= 70, `expected broad kernel coverage, found ${count} benchmarks`);
  for (const kernel of [
    'solve_nodal', 'run_drc', 'run_erc', 'route_astar', 'lint_sketch', 'bom_json_to_csv',
    'encode_catalog', 'compress_block', 'build_zip', 'encode_rgba_png', 'run_isolated_jobs',
    'classify_net_class', 'lww_set_merge_snapshot', 'shove_parallel_traces', 'clip_polygon',
    'generate_meander', 'sanitize_svg', 'summarize_spice', 'format_kicad_netlist', 'crc32'
  ]) {
    assert.ok(bench.includes(kernel), `benchmark suite missing kernel: ${kernel}`);
  }
  const manifest = readFileSync(join(CRATE, 'Cargo.toml'), 'utf8');
  assert.match(manifest, /criterion = \{ version = "0\.8", default-features = false, features = \["cargo_bench_support"\] \}/);
  assert.match(manifest, /\[\[bench\]\]\s*\nname = "solver_bench"\s*\nharness = false/);
  const workflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'rust-sim-core.yml'), 'utf8');
  assert.match(workflow, /^ {2}bench:$/m);
  assert.match(workflow, /cargo bench --locked --manifest-path crates\/sim-core\/Cargo\.toml --bench solver_bench -- --save-baseline candidate/);
  assert.match(workflow, /scripts\/check-rust-bench-regression\.ts/);
  assert.match(workflow, /--threshold 0\.10/);
  assert.match(workflow, /criterion-baseline/);
  assert.match(workflow, /Persist benchmark baseline on main/);

  const baseline = new Map([['kernel_a', { mean: 1000, median: 990 }], ['kernel_b', { mean: 2000, median: 2000 }]]);
  const candidate = new Map([['kernel_a', { mean: 1110, median: 1100 }], ['kernel_b', { mean: 2150, median: 2140 }]]);
  const result = compareBenchmarks(baseline, candidate, 0.1);
  assert.deepEqual(result.regressions.map((r) => r.benchmark), ['kernel_a']);
  assert.ok(Math.abs(result.regressions[0]!.change - 0.11) < 1e-9);
  assert.ok(result.compared.some((r) => r.benchmark === 'kernel_b' && !r.regressed));
  assert.deepEqual(result.missing, []);
  const missing = compareBenchmarks(baseline, new Map([['kernel_a', { mean: 1000, median: 1000 }]]), 0.1);
  assert.deepEqual(missing.missing, ['kernel_b']);
  assert.equal(parseCriterionEstimate('{"mean":{"point_estimate":12},"median":{"point_estimate":11}}')?.mean, 12);
  assert.equal(parseCriterionEstimate('{"mean":{"point_estimate":0}}'), null);
});
