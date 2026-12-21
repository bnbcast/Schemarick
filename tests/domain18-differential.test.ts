/* Domain 18: randomized differential testing of the JS fallback nodal solver
 * against the Rust/WASM sim-core solver (0896).
 *
 * The JS side always runs: solveNodal (the production fallback) is compared with
 * an independent dense-conductance reference on seeded random networks. The
 * Rust/WASM side runs when a nodejs wasm-pack build is present (CI builds
 * crates/sim-core/target/pkg-node); locally it is skipped with an exact reason. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import L from '../src/core/logic.ts';
import { solveLinearSystem } from '../src/studio/sim-mna.ts';
import { REPO_ROOT, rng, randomInt } from './domain18-helpers.ts';

export interface NodalEdgeLike {
  a: number;
  b: number;
  ohms: number;
}

export interface NodalCase {
  n: number;
  edges: NodalEdgeLike[];
  fixed: Map<number, number>;
}

/** Deterministic random resistive networks: spanning tree to the fixed node plus extra edges. */
export function generateCases(seed: number, count: number): NodalCase[] {
  const r = rng(seed);
  const cases: NodalCase[] = [];
  for (let c = 0; c < count; c++) {
    const n = randomInt(r, 3, 8);
    const edges: NodalEdgeLike[] = [];
    for (let node = 1; node < n; node++) {
      edges.push({ a: randomInt(r, 0, node - 1), b: node, ohms: 10 ** randomInt(r, 0, 4) });
    }
    for (let extra = randomInt(r, 0, n); extra > 0; extra--) {
      const a = randomInt(r, 0, n - 1);
      let b = randomInt(r, 0, n - 1);
      if (a === b) b = (b + 1) % n;
      edges.push({ a, b, ohms: 10 ** randomInt(r, 0, 4) });
    }
    const fixed = new Map<number, number>([[0, randomInt(r, -5, 12)]]);
    if (r() < 0.5) fixed.set(n - 1, 0);
    cases.push({ n, edges, fixed });
  }
  return cases;
}

/** Independent reference: solve the conductance matrix with Dirichlet fixed nodes. */
export function solveReference(c: NodalCase): Array<number | null> {
  const G: number[][] = Array.from({ length: c.n }, () => new Array<number>(c.n).fill(0));
  for (const e of c.edges) {
    const g = 1 / e.ohms;
    G[e.a]![e.a] = (G[e.a]![e.a] ?? 0) + g;
    G[e.b]![e.b] = (G[e.b]![e.b] ?? 0) + g;
    G[e.a]![e.b] = (G[e.a]![e.b] ?? 0) - g;
    G[e.b]![e.a] = (G[e.b]![e.a] ?? 0) - g;
  }
  const free: number[] = [];
  for (let i = 0; i < c.n; i++) if (!c.fixed.has(i)) free.push(i);
  const out: Array<number | null> = new Array<number | null>(c.n).fill(null);
  for (const [node, v] of c.fixed) out[node] = v;
  if (free.length === 0) return out;
  const A = free.map((i) => free.map((j) => G[i]![j] ?? 0));
  const b = free.map((i) => {
    let sum = 0;
    for (const [node, v] of c.fixed) sum -= (G[i]![node] ?? 0) * v;
    return sum;
  });
  const sol = solveLinearSystem(A, b);
  assert.ok(sol.x, 'reference matrix must not be singular');
  free.forEach((node, i) => { out[node] = sol.x?.[i] ?? null; });
  return out;
}

/** Compare two nodal solutions; null/NaN both mean a floating net. */
export function compareSolvers(
  reference: ReadonlyArray<number | null>,
  candidate: ReadonlyArray<number | null>,
  tol = 1e-6
): string[] {
  const problems: string[] = [];
  if (reference.length !== candidate.length) return [`length ${reference.length} != ${candidate.length}`];
  for (let i = 0; i < reference.length; i++) {
    const a = reference[i] ?? null;
    const b = candidate[i] ?? null;
    const aFloat = a === null || Number.isNaN(a);
    const bFloat = b === null || Number.isNaN(b);
    if (aFloat || bFloat) {
      if (aFloat !== bFloat) problems.push(`net ${i}: ${String(a)} vs ${String(b)}`);
      continue;
    }
    const scale = Math.max(1, Math.abs(a), Math.abs(b));
    if (Math.abs(a - b) > tol * scale) problems.push(`net ${i}: ${a} vs ${b}`);
  }
  return problems;
}

const CASES = generateCases(0xd1ff, 200);

test('0896: the fallback solver matches an independent dense reference on 200 random networks', () => {
  for (const c of CASES) {
    const reference = solveReference(c);
    const fallback = L.solveNodal(c.n, c.edges, c.fixed) as { volts: Array<number | null> };
    assert.deepEqual(compareSolvers(reference, fallback.volts), [], `network n=${c.n} edges=${c.edges.length}`);
  }
});

test('0896: the comparator detects real mismatches instead of rubber-stamping', () => {
  assert.deepEqual(compareSolvers([1, null, 3], [1, null, 3]), []);
  assert.deepEqual(compareSolvers([1, null, 3], [1, Number.NaN, 3]), [], 'null and NaN both mean floating');
  assert.deepEqual(compareSolvers([1, 2], [1, 2.1]), ['net 1: 2 vs 2.1']);
  assert.deepEqual(compareSolvers([1], [1, 2]), ['length 1 != 2']);
  assert.deepEqual(compareSolvers([null], [0]), ['net 0: null vs 0']);
});

test('0896: JS fallback vs Rust/WASM sim-core differential', async (t) => {
  const wasmPath = process.env.SIM_CORE_NODE_MODULE ?? join('crates', 'sim-core', 'target', 'pkg-node', 'schemarick_sim_core.js');
  const absolute = join(REPO_ROOT, wasmPath);
  if (!existsSync(absolute)) {
    t.skip(`Rust/WASM sim-core not built in this checkout (${wasmPath} missing); rust-sim-core CI builds it with wasm-pack --target nodejs`);
    return;
  }
  const mod = await import(pathToFileURL(absolute).href) as { solve_nodal_wasm?: (...args: unknown[]) => Float64Array; default?: { solve_nodal_wasm?: (...args: unknown[]) => Float64Array } };
  const solveWasm = mod.solve_nodal_wasm ?? mod.default?.solve_nodal_wasm;
  assert.equal(typeof solveWasm, 'function', 'the wasm package must export solve_nodal_wasm');
  for (const c of CASES) {
    const ea = new Uint32Array(c.edges.map((e) => e.a));
    const eb = new Uint32Array(c.edges.map((e) => e.b));
    const eo = new Float64Array(c.edges.map((e) => e.ohms));
    const fi = new Uint32Array([...c.fixed.keys()]);
    const fv = new Float64Array([...c.fixed.values()]);
    const raw = solveWasm!(c.n, ea, eb, eo, fi, fv);
    const wasmVolts = Array.from(raw, (v) => (Number.isFinite(v) ? v : null));
    const fallback = L.solveNodal(c.n, c.edges, c.fixed) as { volts: Array<number | null> };
    assert.deepEqual(compareSolvers(fallback.volts, wasmVolts), [], `JS vs WASM network n=${c.n} edges=${c.edges.length}`);
  }
});

test('0126: 10,000 repeated JS↔WASM solver calls do not grow linear memory', async (t) => {
  const wasmPath = process.env.SIM_CORE_NODE_MODULE ?? join('crates', 'sim-core', 'target', 'pkg-node', 'schemarick_sim_core.js');
  const absolute = join(REPO_ROOT, wasmPath);
  if (!existsSync(absolute)) {
    t.skip(`Rust/WASM sim-core not built in this checkout (${wasmPath} missing); rust-sim-core CI builds it and runs this soak`);
    return;
  }
  const imported = await import(pathToFileURL(absolute).href) as Record<string, unknown> & { default?: Record<string, unknown> };
  const ns = (typeof imported.solve_nodal_wasm === 'function' ? imported : imported.default) as Record<string, unknown> | undefined;
  const solveWasm = ns?.solve_nodal_wasm as ((...args: unknown[]) => Float64Array) | undefined;
  const memoryProbe = ns?.memory_bytes_wasm as (() => number) | undefined;
  assert.equal(typeof solveWasm, 'function', 'the wasm package must export solve_nodal_wasm');
  assert.equal(typeof memoryProbe, 'function', 'the wasm package must export memory_bytes_wasm');

  const n = 3;
  const ea = new Uint32Array([0, 1]);
  const eb = new Uint32Array([1, 2]);
  const eo = new Float64Array([1000, 1000]);
  const fi = new Uint32Array([0, 2]);
  const fv = new Float64Array([10, 0]);
  const call = (): Float64Array => solveWasm!(n, ea, eb, eo, fi, fv);

  // Warm up allocator free lists and wasm-bindgen's result path.
  for (let i = 0; i < 200; i++) {
    const warm = call();
    assert.equal(warm.length, n);
    assert.ok(Math.abs((warm[1] ?? Number.NaN) - 5) < 1e-9, 'divider midpoint is 5 V');
  }
  const before = memoryProbe!();
  assert.ok(before > 0 && before % 65536 === 0, `memory size should be whole 64 KiB pages, got ${before}`);
  for (let i = 0; i < 10_000; i++) {
    const out = call();
    if (out.length !== n || Math.abs((out[1] ?? Number.NaN) - 5) > 1e-9) {
      assert.fail(`unexpected solve result at iteration ${i}: [${Array.from(out).join(', ')}]`);
    }
  }
  const after = memoryProbe!();
  assert.equal(after, before, `WASM linear memory grew from ${before} to ${after} bytes across 10,000 repeated calls`);
});
