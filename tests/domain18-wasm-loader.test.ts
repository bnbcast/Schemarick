/* Domain 18: failed WASM load and runtime-trap fallback (0871).
 * Each scenario imports a fresh copy of the loader (?case=...) because the real
 * module caches its first load promise for the lifetime of the page. */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { cleanupTempDir, makeTempDir, writeTree } from './domain18-helpers.ts';

interface LoaderModule {
  initSimCoreWasm(baseUrl?: string): Promise<unknown>;
  getWasmStatus(): { loaded: boolean; faultCount: number; disabledDueToFaults: boolean };
  setSimCoreLogSink(sink: ((level: string, module: string, message: string) => void) | null): void;
}

let caseId = 0;
async function freshLoader(): Promise<LoaderModule> {
  caseId++;
  return await import(`../src/wasm/sim-core-loader.ts?case=${caseId}`) as unknown as LoaderModule;
}

function fakeBrowser(logic: Record<string, unknown> = {}): () => void {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: { SchemarickLogic: logic }, configurable: true });
  return () => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  };
}

function wasmDir(source: string): { dir: string; base: string } {
  const dir = makeTempDir('wasm');
  writeTree(dir, { 'wasm/schemarick_sim_core.js': source });
  return { dir, base: pathToFileURL(join(dir, 'wasm')).href.replace(/\/wasm$/, '') };
}

test('0871: a WASM module whose init throws falls back to pure JS and reports it', async () => {
  const restore = fakeBrowser();
  const { dir, base } = wasmDir("export default async function init() { throw new Error('boom'); }");
  const loader = await freshLoader();
  const logs: string[] = [];
  loader.setSimCoreLogSink((level, module, message) => logs.push(`${level} ${module}: ${message}`));
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    assert.equal(await loader.initSimCoreWasm(base), null);
    assert.ok(logs.some((l) => /INFO wasm\.sim-core: Falling back to pure-JS solver: boom/.test(l)), logs.join('\n'));
    assert.deepEqual(loader.getWasmStatus(), { loaded: false, faultCount: 0, disabledDueToFaults: false });
  } finally {
    mock.timers.reset();
    restore();
    cleanupTempDir(dir);
  }
});

test('0871: a WASM module without solve_nodal_wasm is rejected cleanly', async () => {
  const restore = fakeBrowser();
  const { dir, base } = wasmDir('export default async function init() {}');
  const loader = await freshLoader();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    assert.equal(await loader.initSimCoreWasm(base), null);
    assert.equal(loader.getWasmStatus().loaded, false);
  } finally {
    mock.timers.reset();
    restore();
    cleanupTempDir(dir);
  }
});

test('0871: a loaded solver validates inputs, maps NaN to null, and disables itself after repeated traps', async () => {
  let trap = false;
  type Solver = (n: number, edges: Array<{ a: number; b: number; ohms: number }>, fixed: Map<number, number>) => { volts: Array<number | null>; short: boolean } | null;
  let captured: Solver | null = null;
  const logic = { setNodalWasmSolver: (fn: Solver | null) => { captured = fn; } };
  const restore = fakeBrowser(logic);
  const { dir, base } = wasmDir(`
    export default async function init() {}
    export function solve_nodal_wasm(n, ea, eb, eo, fi, fv) {
      if (globalThis.__trapWasm) throw new Error('gpu trap');
      const out = new Float64Array(n);
      for (let i = 0; i < n; i++) out[i] = i === 0 ? (fv[0] ?? 0) : (i === n - 1 ? 0 : fv[0] / 2);
      out[n - 1] = Number.NaN;
      return out;
    }
  `);
  const loader = await freshLoader();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    assert.ok(await loader.initSimCoreWasm(base));
    assert.ok(captured, 'the loader registered its solver on window.SchemarickLogic');
    const solver = captured as Solver;
    const solved = solver(3, [{ a: 0, b: 1, ohms: 1000 }, { a: 1, b: 2, ohms: 1000 }], new Map([[0, 10]]));
    assert.deepEqual(solved?.volts, [10, 5, null], 'NaN voltages become null (floating net)');
    assert.equal(solved?.short, false);

    assert.equal(solver(0, [], new Map()), null, 'non-positive node count');
    assert.equal(solver(2, [{ a: 0, b: 5, ohms: 1000 }], new Map()), null, 'edge outside the net range');
    assert.equal(solver(2, [{ a: 0, b: 1, ohms: Number.NaN }], new Map()), null, 'non-finite resistance');
    assert.equal(solver(2, [{ a: 0, b: 1, ohms: 1000 }], new Map([[7, 1]])), null, 'fixed net outside the net range');
    assert.equal(solver(2, [{ a: 0, b: 1, ohms: 1000 }], new Map([[0, Number.NaN]])), null, 'non-finite fixed voltage');

    (globalThis as { __trapWasm?: boolean }).__trapWasm = true;
    for (let i = 0; i < 3; i++) assert.equal(solver(2, [{ a: 0, b: 1, ohms: 1000 }], new Map()), null);
    assert.deepEqual(loader.getWasmStatus(), { loaded: true, faultCount: 3, disabledDueToFaults: true });
    assert.equal(solver(2, [{ a: 0, b: 1, ohms: 1000 }], new Map()), null, 'faulted solver is short-circuited');
    delete (globalThis as { __trapWasm?: boolean }).__trapWasm;
  } finally {
    mock.timers.reset();
    restore();
    cleanupTempDir(dir);
  }
});
