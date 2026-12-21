/* Optional browser loader for the Rust/WASM sim-core module (`crates/sim-core`).
   When `public/wasm/schemarick_sim_core.js` + `.wasm` are present, registers the typed-array
   `solve_nodal_wasm` accelerator on `window.SchemarickLogic`; otherwise falls back cleanly
   to the pure-JS `solveNodal` implementation. Hardened with input bounds validation, load timeout,
   and runtime trap fallback logging. */
import type { NodalEdge, SimCoreWasmModule } from '../types/schemarick.d.ts';
import { createSimCoreWorkerClient, spawnSimCoreWorker, type SimCoreWorkerClient, type SimCoreEdgeLike } from './sim-core-worker.ts';

/* Layering (hardening 0047): src/wasm must not import src/studio. The Studio's
   diagnostics logger installs itself through this injectable sink instead. */
export type SimCoreLogLevel = 'INFO' | 'WARN';
export type SimCoreLogSink = (level: SimCoreLogLevel, module: string, message: string) => void;

let _logSink: SimCoreLogSink | null = null;

export function setSimCoreLogSink(sink: SimCoreLogSink | null): void {
  _logSink = sink;
}

function logEvent(level: SimCoreLogLevel, module: string, message: string): void {
  try {
    _logSink?.(level, module, message);
  } catch {
    /* a broken log sink must never break the WASM loader */
  }
}

let _loadPromise: Promise<SimCoreWasmModule | null> | null = null;
let _mod: SimCoreWasmModule | null = null;
let _wasmFaultCount = 0;

const WASM_INIT_TIMEOUT_MS = 10_000;
const MAX_WASM_FAULTS = 3;
/** Must match `ABI_VERSION` in `crates/sim-core/src/lib.rs`. */
const ABI_VERSION = 1;
/** Must match `SimCoreError::code()` in `crates/sim-core/src/error.rs`. */
export const SIM_CORE_ERROR_CODES = Object.freeze({
  invalidArgument: 'SIM_CORE_INVALID_ARGUMENT',
  bufferTooShort: 'SIM_CORE_BUFFER_TOO_SHORT',
  badMagic: 'SIM_CORE_BAD_MAGIC',
  unsupportedVersion: 'SIM_CORE_UNSUPPORTED_VERSION',
  checksumMismatch: 'SIM_CORE_CHECKSUM_MISMATCH',
  allocationLimit: 'SIM_CORE_ALLOCATION_LIMIT',
  cancelled: 'SIM_CORE_CANCELLED',
  numericalFailure: 'SIM_CORE_NUMERICAL_FAILURE'
} as const);
type SimCoreErrorCode = (typeof SIM_CORE_ERROR_CODES)[keyof typeof SIM_CORE_ERROR_CODES];
/** Dense solve workspace above which we warn about WASM memory growth. */
const MAX_ESTIMATED_DENSE_BYTES = 32 * 1024 * 1024;
/** Actual WASM linear-memory thresholds for growth/pressure warnings. */
const MAX_WASM_MEMORY_BYTES = 128 * 1024 * 1024;
const WASM_GROWTH_WARN_BYTES = 8 * 1024 * 1024;

/** Cooperative cancellation handle exported by the Rust module (0114). */
export interface WasmCancellationHandle {
  cancel(): void;
  is_cancelled(): boolean;
  reset(): void;
  route_astar_cancellable(
    width: number,
    height: number,
    blocked: Uint8Array,
    startX: number,
    startY: number,
    goalX: number,
    goalY: number
  ): Int32Array;
}

/** Live linear-memory + buffer-pool counters (0125). */
export interface WasmMemoryStats {
  currentBytes: number;
  peakBytes: number;
  growthEvents: number;
  totalGrownBytes: number;
  pressureWarnings: number;
  scratchAllocations: number;
  scratchReuses: number;
}

const _memoryStats: WasmMemoryStats = {
  currentBytes: 0,
  peakBytes: 0,
  growthEvents: 0,
  totalGrownBytes: 0,
  pressureWarnings: 0,
  scratchAllocations: 0,
  scratchReuses: 0
};
let _growthWarned = false;
let _highMemoryWarned = false;

export function getWasmMemoryStats(): WasmMemoryStats {
  return { ..._memoryStats };
}

/* Scratch buffers are reused across solver calls so repeated JS↔WASM calls do
   not churn the allocator or grow linear memory. Every buffer is zeroed in a
   `finally` block so one project's data can never leak into the next run. */
interface ScratchPool {
  ea?: Uint32Array;
  eb?: Uint32Array;
  eo?: Float64Array;
  fi?: Uint32Array;
  fv?: Float64Array;
}
const _scratch: ScratchPool = {};
let _memoryPressureWarned = false;

function scratchU32(slot: 'ea' | 'eb' | 'fi', len: number): Uint32Array {
  const current = _scratch[slot];
  if (current && current.length >= len) {
    _memoryStats.scratchReuses++;
    return current.subarray(0, len);
  }
  _memoryStats.scratchAllocations++;
  const next = new Uint32Array(len);
  _scratch[slot] = next;
  return next;
}

function scratchF64(slot: 'eo' | 'fv', len: number): Float64Array {
  const current = _scratch[slot];
  if (current && current.length >= len) {
    _memoryStats.scratchReuses++;
    return current.subarray(0, len);
  }
  _memoryStats.scratchAllocations++;
  const next = new Float64Array(len);
  _scratch[slot] = next;
  return next;
}

function wipeScratch(): void {
  for (const buffer of Object.values(_scratch)) buffer?.fill(0);
}

function noteMemoryPressure(nCount: number): void {
  const denseBytes = nCount * nCount * 8 * 2; // matrix + rhs
  if (_memoryPressureWarned || !Number.isFinite(denseBytes) || denseBytes <= MAX_ESTIMATED_DENSE_BYTES) return;
  _memoryPressureWarned = true;
  _memoryStats.pressureWarnings++;
  logEvent('WARN', 'wasm.sim-core', `Large dense solve (${nCount} nets, ~${Math.round(denseBytes / 1048576)} MiB workspace): WASM memory will grow; consider the sparse solver.`);
}

interface WasmMemoryHolder {
  memory?: { buffer?: { byteLength?: unknown } };
}

function readMemoryBytes(mod: SimCoreWasmModule | null): number {
  if (!mod) return 0;
  const probe = mod.memory_bytes_wasm;
  if (typeof probe === 'function') {
    try {
      const bytes = probe();
      if (Number.isFinite(bytes) && bytes >= 0) return bytes;
    } catch (err) {
      logEvent('INFO', 'wasm.sim-core', `memory_bytes_wasm probe failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const direct = (mod as { memory?: unknown }).memory as WasmMemoryHolder['memory'];
  if (direct?.buffer && typeof direct.buffer.byteLength === 'number') return direct.buffer.byteLength;
  const nodeExports = (mod as { __wasm?: unknown }).__wasm as WasmMemoryHolder | undefined;
  const viaNode = nodeExports?.memory?.buffer;
  if (viaNode && typeof viaNode.byteLength === 'number') return viaNode.byteLength;
  return 0;
}

/** Record one linear-memory observation and warn on sustained growth (0125). */
function noteMemorySample(mod: SimCoreWasmModule, context: string): void {
  const bytes = readMemoryBytes(mod);
  if (!(bytes > 0)) return;
  if (_memoryStats.currentBytes === 0) {
    _memoryStats.currentBytes = bytes;
    _memoryStats.peakBytes = Math.max(_memoryStats.peakBytes, bytes);
    return;
  }
  if (bytes <= _memoryStats.currentBytes) {
    // Live WASM memory cannot shrink; a smaller reading means the module was swapped.
    _memoryStats.currentBytes = bytes;
    return;
  }
  const grown = bytes - _memoryStats.currentBytes;
  _memoryStats.currentBytes = bytes;
  _memoryStats.peakBytes = Math.max(_memoryStats.peakBytes, bytes);
  _memoryStats.growthEvents++;
  _memoryStats.totalGrownBytes += grown;
  logEvent('INFO', 'wasm.sim-core', `WASM linear memory grew by ${Math.round(grown / 1024)} KiB to ${(bytes / 1048576).toFixed(1)} MiB (${context}).`);
  if (!_growthWarned && _memoryStats.totalGrownBytes >= WASM_GROWTH_WARN_BYTES) {
    _growthWarned = true;
    _memoryStats.pressureWarnings++;
    logEvent('WARN', 'wasm.sim-core', `WASM linear memory grew by ${(_memoryStats.totalGrownBytes / 1048576).toFixed(1)} MiB across ${_memoryStats.growthEvents} events; check for leaks or use the sparse solver.`);
  }
  if (!_highMemoryWarned && bytes >= MAX_WASM_MEMORY_BYTES) {
    _highMemoryWarned = true;
    _memoryStats.pressureWarnings++;
    logEvent('WARN', 'wasm.sim-core', `WASM linear memory reached ${(bytes / 1048576).toFixed(1)} MiB; memory pressure is high.`);
  }
}

/**
 * Verify a WASM payload against a hex SHA-256 digest or an SRI `sha256-<base64>` string.
 * Returns false when WebCrypto is unavailable rather than silently accepting bytes.
 */
export async function verifyWasmIntegrity(bytes: ArrayBuffer, expected: string): Promise<boolean> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return false;
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
  const wanted = expected.trim();
  if (wanted.toLowerCase().startsWith('sha256-')) {
    if (typeof btoa !== 'function') return false;
    const b64 = btoa(String.fromCharCode(...digest));
    return wanted === `sha256-${b64}`;
  }
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  return wanted.toLowerCase() === hex;
}

/**
 * Compile a `.wasm` URL with `WebAssembly.compileStreaming` and fall back to a
 * buffered compile when streaming is unsupported or the server sends the wrong
 * MIME type (the classic `application/octet-stream` misconfiguration).
 */
export async function compileWasmStreaming(url: string, signal?: AbortSignal): Promise<WebAssembly.Module> {
  if (typeof WebAssembly.compileStreaming === 'function' && typeof fetch === 'function') {
    try {
      const response = await fetch(url, signal ? { signal } : {});
      if (response.ok) return await WebAssembly.compileStreaming(Promise.resolve(response));
    } catch (err) {
      logEvent('INFO', 'wasm.sim-core', `Streaming compile unavailable (${err instanceof Error ? err.message : String(err)}); using buffered compile.`);
    }
  }
  const response = await fetch(url, signal ? { signal } : {});
  if (!response.ok) throw new Error(`WASM fetch failed: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
}

/**
 * Instantiate a `.wasm` URL with `WebAssembly.instantiateStreaming` and fall
 * back to buffered `WebAssembly.instantiate` when streaming is unsupported or
 * the server sends the wrong MIME type (hardening 0124).
 */
export async function instantiateWasmStreaming(
  url: string,
  imports: WebAssembly.Imports = {},
  signal?: AbortSignal
): Promise<WebAssembly.Instance> {
  if (typeof WebAssembly.instantiateStreaming === 'function' && typeof fetch === 'function') {
    try {
      const response = await fetch(url, signal ? { signal } : {});
      if (response.ok) {
        const result = await WebAssembly.instantiateStreaming(Promise.resolve(response), imports);
        return result.instance;
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      logEvent('INFO', 'wasm.sim-core', `Streaming instantiate unavailable (${err instanceof Error ? err.message : String(err)}); using buffered instantiate.`);
    }
  }
  const response = await fetch(url, signal ? { signal } : {});
  if (!response.ok) throw new Error(`WASM fetch failed: ${response.status}`);
  const result = await WebAssembly.instantiate(await response.arrayBuffer(), imports);
  return result.instance;
}

export function getSimCoreWasm(): SimCoreWasmModule | null {
  return _mod;
}

/** Create a Rust-backed cooperative cancellation handle, or null without WASM (0114). */
export function createCancellationHandle(mod: SimCoreWasmModule | null = _mod): WasmCancellationHandle | null {
  const ctor = (mod as { CancellationHandle?: new () => WasmCancellationHandle } | null)?.CancellationHandle;
  if (typeof ctor !== 'function') return null;
  try {
    return new ctor();
  } catch (err) {
    logEvent('WARN', 'wasm.sim-core', `CancellationHandle unavailable: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

interface CancellableRouteResult {
  path: Array<[number, number]> | null;
  cancelled: boolean;
}

/**
 * Run the cancellable Rust A* router through a `CancellationHandle`. Inputs
 * are validated before crossing the WASM boundary; the path is returned as
 * `[x, y]` pairs, or null when cancelled/unroutable (0114).
 */
export function routeAstarCancellableWasm(
  handle: WasmCancellationHandle,
  width: number,
  height: number,
  blocked: Uint8Array,
  start: readonly [number, number],
  goal: readonly [number, number]
): CancellableRouteResult | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) return null;
  if (!(blocked instanceof Uint8Array) || blocked.length !== width * height) return null;
  for (const [x, y] of [start, goal]) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) return null;
  }
  const flat = handle.route_astar_cancellable(width, height, blocked, start[0], start[1], goal[0], goal[1]);
  const cancelled = handle.is_cancelled();
  if (!flat || flat.length === 0) return { path: null, cancelled };
  if (flat.length % 2 !== 0) return null;
  const path: Array<[number, number]> = [];
  for (let i = 0; i < flat.length; i += 2) {
    const x = flat[i];
    const y = flat[i + 1];
    if (x === undefined || y === undefined) return null;
    path.push([x, y]);
  }
  return { path, cancelled };
}

/** Run the Rust ERC kernel through its typed signature; null when WASM is unavailable. */
export function runErcWasm(railNets: Uint32Array, gndNets: Uint32Array, netPinCounts: Uint32Array): string | null {
  const fn = _mod?.run_erc_wasm;
  if (typeof fn !== 'function' || !_mod) return null;
  try {
    return fn(railNets, gndNets, netPinCounts);
  } finally {
    noteMemorySample(_mod, 'run_erc_wasm');
  }
}

/** Run the Rust DRC kernel on a flat [x, y, w, h] rect buffer; null when WASM is unavailable. */
export function checkDrcWasm(rectsFlat: Int32Array, minClearance: number): string | null {
  const fn = _mod?.check_drc_wasm;
  if (typeof fn !== 'function' || !_mod) return null;
  try {
    return fn(rectsFlat, minClearance);
  } finally {
    noteMemorySample(_mod, 'check_drc_wasm');
  }
}

export function getWasmStatus(): { loaded: boolean; faultCount: number; disabledDueToFaults: boolean } {
  return {
    loaded: _mod !== null,
    faultCount: _wasmFaultCount,
    disabledDueToFaults: _wasmFaultCount >= MAX_WASM_FAULTS
  };
}

/** Browser window or dedicated Worker global (not plain Node). */
function hasHostScope(): boolean {
  if (typeof WebAssembly === 'undefined') return false;
  if (typeof window !== 'undefined') return true;
  const candidate = (globalThis as { self?: unknown }).self;
  if (!candidate || typeof candidate !== 'object') return false;
  const scope = candidate as { postMessage?: unknown; document?: unknown };
  return typeof scope.postMessage === 'function' && scope.document === undefined;
}

/** Validate typed-array inputs and solve on the already-loaded main-thread WASM module. */
function solveNodalLocal(
  nCount: number,
  edges: ReadonlyArray<NodalEdge>,
  fixed: ReadonlyMap<number, number>
): { volts: Array<number | null>; short: boolean } | null {
  const mod = _mod;
  const solveWasm = mod?.solve_nodal_wasm;
  if (!mod || typeof solveWasm !== 'function') return null;
  if (_wasmFaultCount >= MAX_WASM_FAULTS) return null;
  if (!Number.isInteger(nCount) || nCount <= 0) return null;
  noteMemoryPressure(nCount);
  try {
    const eLen = edges.length;
    const ea = scratchU32('ea', eLen);
    const eb = scratchU32('eb', eLen);
    const eo = scratchF64('eo', eLen);
    for (let i = 0; i < eLen; i++) {
      const e = edges[i];
      if (!e) return null;
      if (!Number.isInteger(e.a) || !Number.isInteger(e.b) || e.a < 0 || e.b < 0 || e.a >= nCount || e.b >= nCount) {
        return null;
      }
      if (!Number.isFinite(e.ohms)) return null;
      ea[i] = e.a;
      eb[i] = e.b;
      eo[i] = e.ohms;
    }
    const fLen = fixed.size;
    const fi = scratchU32('fi', fLen);
    const fv = scratchF64('fv', fLen);
    let k = 0;
    for (const [idx, v] of fixed.entries()) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= nCount || !Number.isFinite(v)) return null;
      fi[k] = idx;
      fv[k] = v;
      k++;
    }
    const raw = solveWasm(nCount, ea, eb, eo, fi, fv);
    noteMemorySample(mod, 'solve_nodal_wasm');
    const volts: Array<number | null> = new Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      const v = raw[i];
      volts[i] = v !== undefined && Number.isFinite(v) ? v : null;
    }
    return { volts, short: false };
  } catch (err) {
    _wasmFaultCount++;
    logEvent('WARN', 'wasm.sim-core', `WASM solver trap (#${_wasmFaultCount}): ${err instanceof Error ? err.message : String(err)}`);
    return null;
  } finally {
    wipeScratch();
  }
}

/* ------------------------------------------------------------------ *
 * Dedicated worker client (0137/0138)                                 *
 * ------------------------------------------------------------------ */

export interface SimCoreWorkerCrashInfo {
  reason: string;
  restarts: number;
  willRestart: boolean;
}

let _workerClient: SimCoreWorkerClient | null = null;
let _workerCrashHook: ((info: SimCoreWorkerCrashInfo) => void) | null = null;

/** App-side hook (diagnostics health) notified whenever the worker crashes or restarts. */
export function setSimCoreWorkerCrashHook(hook: ((info: SimCoreWorkerCrashInfo) => void) | null): void {
  _workerCrashHook = hook;
}

function fallbackSolveLocal(
  nCount: number,
  edges: ReadonlyArray<SimCoreEdgeLike>,
  fixed: ReadonlyMap<number, number>
): Float64Array {
  const local = solveNodalLocal(nCount, edges, fixed);
  if (local) return Float64Array.from(local.volts, (v) => (v === null ? Number.NaN : v));
  const L = typeof window !== 'undefined' ? window.SchemarickLogic : undefined;
  const fallback = (L as { solveNodal?: (n: number, e: ReadonlyArray<SimCoreEdgeLike>, f: ReadonlyMap<number, number>) => { volts: Array<number | null> } } | undefined)?.solveNodal;
  if (typeof fallback === 'function') {
    const result = fallback(nCount, edges, fixed);
    return Float64Array.from(result.volts, (v) => (v === null ? Number.NaN : v));
  }
  throw new Error('sim-core worker is unavailable and no local solver is loaded.');
}

/** Lazily created singleton client for the dedicated sim-core Web Worker. */
export function getSimCoreWorkerClient(): SimCoreWorkerClient {
  if (_workerClient) return _workerClient;
  _workerClient = createSimCoreWorkerClient({
    spawn: spawnSimCoreWorker,
    fallbackSolve: fallbackSolveLocal,
    onCrash: (info) => {
      logEvent('WARN', 'wasm.sim-core', `sim-core worker ${info.willRestart ? 'restarting' : 'stopped'} after crash: ${info.reason} (restarts=${info.restarts})`);
      _workerCrashHook?.(info);
    }
  });
  return _workerClient;
}

/**
 * Solve a resistive network off the UI thread. Uses the dedicated worker with
 * transferable buffers when Workers are available, otherwise falls back to the
 * in-process WASM/JS solver. Non-finite voltages map back to null (floating).
 */
export async function solveNodalOffThread(
  nCount: number,
  edges: ReadonlyArray<NodalEdge>,
  fixed: ReadonlyMap<number, number>
): Promise<Array<number | null>> {
  const raw = await getSimCoreWorkerClient().solve(nCount, edges, fixed);
  return Array.from(raw, (v) => (Number.isFinite(v) ? v : null));
}

/**
 * Boot the worker and solve a trivial divider as a startup self-check. Reports
 * whether execution is truly off-thread so diagnostics can surface degraded mode.
 */
export async function warmUpSimCoreWorker(): Promise<{ offThread: boolean; detail: string }> {
  const client = getSimCoreWorkerClient();
  try {
    const volts = await client.solve(
      3,
      [{ a: 0, b: 1, ohms: 1000 }, { a: 1, b: 2, ohms: 1000 }],
      new Map([[0, 10], [2, 0]])
    );
    const mid = volts[1];
    if (!(typeof mid === 'number' && Math.abs(mid - 5) < 1e-9)) {
      return { offThread: false, detail: 'worker self-check returned an unexpected voltage' };
    }
    if (client.usesWorker) {
      logEvent('INFO', 'wasm.sim-core', 'Dedicated sim-core worker active (transferable buffers).');
      return { offThread: true, detail: 'dedicated worker active' };
    }
    return { offThread: false, detail: 'Web Worker unavailable; main-thread solver active' };
  } catch (err) {
    return { offThread: false, detail: `worker self-check failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Terminate the singleton worker and fail pending requests (tests/takedown). */
export function disposeSimCoreWorker(): void {
  _workerClient?.dispose();
  _workerClient = null;
}

export function initSimCoreWasm(baseUrl?: string, wasmIntegrity?: string, signal?: AbortSignal): Promise<SimCoreWasmModule | null> {
  if (_loadPromise) return _loadPromise;
  const base = String(baseUrl || (import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
  const jsUrl = base + '/wasm/schemarick_sim_core.js';
  const wasmUrl = base + '/wasm/schemarick_sim_core_bg.wasm';

  _loadPromise = (async () => {
    if (!hasHostScope()) return null;
    try {
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('WASM init timed out')), WASM_INIT_TIMEOUT_MS)
      );
      const load = (async () => {
        const mod = (await import(/* @vite-ignore */ jsUrl)) as SimCoreWasmModule;
        if (typeof mod.default === 'function') {
          if (wasmIntegrity) {
            // SRI path: fetch once, verify, then hand the glue a Blob URL with
            // the correct application/wasm MIME type so it can stream-compile.
            const response = await fetch(wasmUrl, signal ? { signal } : {});
            if (!response.ok) throw new Error(`WASM fetch failed: ${response.status}`);
            const bytes = await response.arrayBuffer();
            if (!(await verifyWasmIntegrity(bytes, wasmIntegrity))) {
              throw new Error('WASM integrity check failed (SHA-256 mismatch)');
            }
            const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }));
            try {
              await (mod.default as (arg?: unknown) => Promise<unknown>)({ module_or_path: blobUrl });
            } finally {
              URL.revokeObjectURL(blobUrl);
            }
          } else {
            // Passing the URL lets the wasm-bindgen glue fetch the binary and
            // instantiate it with WebAssembly.instantiateStreaming (MIME fallback included).
            await (mod.default as (arg?: unknown) => Promise<unknown>)({ module_or_path: wasmUrl });
          }
        }
        return mod;
      })();
      const mod = await Promise.race([load, timeout]);
      const solveWasm = mod.solve_nodal_wasm;
      if (typeof solveWasm !== 'function') return null;
      const abiVersion = mod.abi_version_wasm;
      if (typeof abiVersion === 'function') {
        const found = abiVersion();
        if (found !== ABI_VERSION) {
          logEvent('WARN', 'wasm.sim-core', `WASM ABI version ${found} != expected ${ABI_VERSION}; falling back to the JS solver.`);
          return null;
        }
      } else {
        logEvent('WARN', 'wasm.sim-core', 'WASM module has no ABI version export; assuming a pre-handshake build.');
      }

      _mod = mod;
      noteMemorySample(mod, 'init');
      const L = typeof window !== 'undefined' ? window.SchemarickLogic : undefined;
      if (L && typeof L.setNodalWasmSolver === 'function') {
        L.setNodalWasmSolver((nCount: number, edges: NodalEdge[], fixed: Map<number, number>) => solveNodalLocal(nCount, edges, fixed));
      }
      logEvent('INFO', 'wasm.sim-core', 'Rust/WASM sim-core loaded and active.');
      return mod;
    } catch (err) {
      logEvent('INFO', 'wasm.sim-core', `Falling back to pure-JS solver: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  })();

  return _loadPromise;
}
