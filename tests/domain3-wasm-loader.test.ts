/* Domain 3 (0124/0147): streaming WASM compile with MIME fallback and
 * SHA-256/SRI integrity verification for the sim-core loader. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  compileWasmStreaming,
  instantiateWasmStreaming,
  verifyWasmIntegrity,
  SIM_CORE_ERROR_CODES,
  createCancellationHandle,
  routeAstarCancellableWasm,
  type WasmCancellationHandle
} from '../src/wasm/sim-core-loader.ts';
import { cleanupTempDir, makeTempDir, writeTree } from './domain18-helpers.ts';
import type { SimCoreWorkerCrashInfo, WasmMemoryStats } from '../src/wasm/sim-core-loader.ts';

const LOADER_SOURCE = new URL('../src/wasm/sim-core-loader.ts', import.meta.url);

const ERROR_RS = new URL('../crates/sim-core/src/error.rs', import.meta.url);

// Smallest valid WASM module: magic + version, no sections.
const EMPTY_WASM = Uint8Array.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
const WASM_DATA_URL = `data:application/wasm;base64,${Buffer.from(EMPTY_WASM).toString('base64')}`;
const TEXT_DATA_URL = `data:text/plain;base64,${Buffer.from(EMPTY_WASM).toString('base64')}`;

test('0147 verifyWasmIntegrity accepts hex and SRI sha256 digests', async () => {
  const bytes = new Uint8Array(EMPTY_WASM).buffer as ArrayBuffer;
  const hex = createHash('sha256').update(EMPTY_WASM).digest('hex');
  const b64 = createHash('sha256').update(EMPTY_WASM).digest('base64');
  assert.equal(await verifyWasmIntegrity(bytes, hex), true);
  assert.equal(await verifyWasmIntegrity(bytes, hex.toUpperCase()), true);
  assert.equal(await verifyWasmIntegrity(bytes, `sha256-${b64}`), true);
  assert.equal(await verifyWasmIntegrity(bytes, '00'.repeat(32)), false);
});

test('0124 compileWasmStreaming streams correct MIME and falls back on wrong MIME', async () => {
  const streamed = await compileWasmStreaming(WASM_DATA_URL);
  assert.ok(streamed instanceof WebAssembly.Module);
  const fallback = await compileWasmStreaming(TEXT_DATA_URL);
  assert.ok(fallback instanceof WebAssembly.Module);
});

test('0124 compileWasmStreaming surfaces fetch failures', async () => {
  await assert.rejects(compileWasmStreaming('data:application/wasm;base64,!!!'));
});

test('0140 Rust and TypeScript error codes are identical', () => {
  const rust = readFileSync(ERROR_RS, 'utf8');
  const rustCodes = [...new Set([...rust.matchAll(/"(SIM_CORE_[A-Z_]+)"/g)].map((m) => m[1]))].sort();
  const tsCodes = [...new Set(Object.values(SIM_CORE_ERROR_CODES))].sort();
  assert.deepEqual(rustCodes, tsCodes);
});

test('0124 instantiateWasmStreaming streams correct MIME and falls back to buffered instantiation', async () => {
  assert.match(readFileSync(LOADER_SOURCE, 'utf8'), /WebAssembly\.instantiateStreaming\(/);
  const streamed = await instantiateWasmStreaming(WASM_DATA_URL);
  assert.ok(streamed instanceof WebAssembly.Instance);
  const fallback = await instantiateWasmStreaming(TEXT_DATA_URL);
  assert.ok(fallback instanceof WebAssembly.Instance, 'wrong MIME falls back to WebAssembly.instantiate');
  await assert.rejects(instantiateWasmStreaming('data:application/wasm;base64,!!!'));
});

test('0114 cancellation handle cancels and resets cooperative routing across JS/WASM', () => {
  class FakeCancellationHandle implements WasmCancellationHandle {
    cancelled = false;
    cancel(): void { this.cancelled = true; }
    is_cancelled(): boolean { return this.cancelled; }
    reset(): void { this.cancelled = false; }
    route_astar_cancellable(width: number, height: number, blocked: Uint8Array, sx: number, sy: number, gx: number, gy: number): Int32Array {
      if (this.cancelled) return new Int32Array(0);
      const flat: number[] = [];
      for (let x = sx; x <= gx; x++) flat.push(x, sy);
      for (let y = sy + 1; y <= gy; y++) flat.push(gx, y);
      assert.equal(blocked.length, width * height);
      return Int32Array.from(flat);
    }
  }
  const mod = { CancellationHandle: FakeCancellationHandle };
  const handle = createCancellationHandle(mod);
  assert.ok(handle, 'handle is created from the module class');
  assert.equal(createCancellationHandle({}), null, 'missing class degrades to null');
  assert.equal(createCancellationHandle(null), null);
  const throwing = createCancellationHandle({ CancellationHandle: class { constructor() { throw new Error('nope'); } } as unknown as new () => WasmCancellationHandle });
  assert.equal(throwing, null, 'constructor failure degrades to null');

  const blocked = new Uint8Array(16);
  let result = routeAstarCancellableWasm(handle, 4, 4, blocked, [0, 0], [3, 3]);
  assert.equal(result?.cancelled, false);
  assert.equal(result?.path?.length, 7);
  assert.deepEqual(result?.path?.[0], [0, 0]);
  assert.deepEqual(result?.path?.[6], [3, 3]);

  assert.equal(routeAstarCancellableWasm(handle, 4, 4, new Uint8Array(3), [0, 0], [3, 3]), null, 'blocked grid length must match');
  assert.equal(routeAstarCancellableWasm(handle, 4, 4, blocked, [0, 0], [4, 0]), null, 'goal out of range rejected');
  assert.equal(routeAstarCancellableWasm(handle, 0, 4, blocked, [0, 0], [0, 0]), null, 'non-positive size rejected');

  handle.cancel();
  result = routeAstarCancellableWasm(handle, 4, 4, blocked, [0, 0], [3, 3]);
  assert.equal(result?.cancelled, true);
  assert.equal(result?.path, null);
  handle.reset();
  assert.equal(routeAstarCancellableWasm(handle, 4, 4, blocked, [0, 0], [3, 3])?.path?.length, 7);
});

test('0125 WASM linear-memory growth is tracked and scratch buffers are reused across solves', async () => {
  const dir = makeTempDir('wasm-mem');
  const source = `
    let bytes = 65536;
    globalThis.__setWasmMemory = (next) => { bytes = next; };
    export default async function init() {}
    export function memory_bytes_wasm() { return bytes; }
    export function solve_nodal_wasm(n, ea, eb, eo, fi, fv) {
      const out = new Float64Array(n);
      out[0] = fv[0] ?? 0;
      if (n > 1) out[1] = (fv[0] ?? 0) / 2;
      if (n > 2) out[2] = fv[1] ?? 0;
      return out;
    }
  `;
  writeTree(dir, { 'wasm/schemarick_sim_core.js': source });
  const base = pathToFileURL(join(dir, 'wasm')).href.replace(/\/wasm$/, '');
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  type Solver = (n: number, edges: Array<{ a: number; b: number; ohms: number }>, fixed: Map<number, number>) => { volts: Array<number | null>; short: boolean } | null;
  const captured: { solver: Solver | null } = { solver: null };
  Object.defineProperty(globalThis, 'window', { value: { SchemarickLogic: { setNodalWasmSolver: (fn: Solver | null) => { captured.solver = fn; } } }, configurable: true });
  const loader = await import(`../src/wasm/sim-core-loader.ts?memory=${Date.now()}`) as unknown as {
    initSimCoreWasm(base?: string): Promise<unknown>;
    setSimCoreLogSink(sink: ((level: string, module: string, message: string) => void) | null): void;
    getWasmMemoryStats(): WasmMemoryStats;
    solveNodalOffThread(n: number, e: Array<{ a: number; b: number; ohms: number }>, f: Map<number, number>): Promise<Array<number | null>>;
    warmUpSimCoreWorker(): Promise<{ offThread: boolean; detail: string }>;
    setSimCoreWorkerCrashHook(hook: ((info: SimCoreWorkerCrashInfo) => void) | null): void;
    disposeSimCoreWorker(): void;
  };
  const logs: string[] = [];
  loader.setSimCoreLogSink((level, module, message) => logs.push(`${level} ${module}: ${message}`));
  try {
    assert.ok(await loader.initSimCoreWasm(base));
    const solver = captured.solver;
    assert.ok(solver);
    const edges = [{ a: 0, b: 1, ohms: 1000 }, { a: 1, b: 2, ohms: 1000 }];
    const fixed = new Map([[0, 10]]);
    assert.deepEqual(loader.getWasmMemoryStats(), {
      currentBytes: 65536, peakBytes: 65536, growthEvents: 0, totalGrownBytes: 0,
      pressureWarnings: 0, scratchAllocations: 0, scratchReuses: 0
    });
    solver(3, edges, fixed);
    const afterFirst = loader.getWasmMemoryStats();
    assert.equal(afterFirst.scratchAllocations, 5, 'ea/eb/eo/fi/fv allocated once');
    solver(3, edges, fixed);
    const afterSecond = loader.getWasmMemoryStats();
    assert.equal(afterSecond.scratchAllocations, 5, 'second solve allocates no new buffers');
    assert.ok(afterSecond.scratchReuses >= 5, 'second solve reuses the pooled buffers');

    (globalThis as { __setWasmMemory?: (next: number) => void }).__setWasmMemory?.(65536 + 9 * 1024 * 1024);
    solver(3, edges, fixed);
    const afterGrowth = loader.getWasmMemoryStats();
    assert.equal(afterGrowth.growthEvents, 1);
    assert.equal(afterGrowth.totalGrownBytes, 9 * 1024 * 1024);
    assert.equal(afterGrowth.currentBytes, 65536 + 9 * 1024 * 1024);
    assert.equal(afterGrowth.peakBytes, afterGrowth.currentBytes);
    assert.equal(afterGrowth.pressureWarnings, 1, 'sustained growth emits a memory-pressure warning');
    assert.ok(logs.some((line) => /WARN wasm\.sim-core: WASM linear memory grew by 9\.0 MiB/.test(line)), logs.join('\n'));

    // A very large dense solve triggers the estimated-workspace pressure warning.
    solver(2100, [], new Map([[0, 1]]));
    assert.equal(loader.getWasmMemoryStats().pressureWarnings, 2);
    assert.ok(logs.some((line) => /WARN wasm\.sim-core: Large dense solve/.test(line)), logs.join('\n'));

    // 0137: off-thread API degrades to the main-thread WASM solver when Node has no Worker.
    assert.deepEqual(await loader.solveNodalOffThread(3, edges, fixed), [10, 5, 0]);
    const warm = await loader.warmUpSimCoreWorker();
    assert.equal(warm.offThread, false);
    assert.match(warm.detail, /Web Worker unavailable|main-thread/);
    const finalStats: WasmMemoryStats = loader.getWasmMemoryStats();
    assert.ok(finalStats.peakBytes >= finalStats.currentBytes);
    let lastCrash: SimCoreWorkerCrashInfo | null = null;
    loader.setSimCoreWorkerCrashHook((info: SimCoreWorkerCrashInfo) => { lastCrash = info; });
    loader.setSimCoreWorkerCrashHook(null);
    assert.equal(lastCrash, null, 'no crash is reported when the main-thread fallback serves solves');
    loader.disposeSimCoreWorker();
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { __setWasmMemory?: (next: number) => void }).__setWasmMemory;
    cleanupTempDir(dir);
  }
});
