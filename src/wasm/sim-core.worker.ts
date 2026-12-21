/* Dedicated Web Worker entry for heavy Rust/WASM solver calls (hardening
 * 0137/0138). SPDX-License-Identifier: MIT
 *
 * The worker loads the same sim-core module as the main thread (browser Window
 * or Worker scope) and dispatches transferable solve requests through
 * `createSimCoreWorkerHandler`. Messages that arrive before the module is ready
 * are queued and answered in order. The bootstrap function is exported so the
 * protocol can be exercised under Node with a fake scope and loader.
 */
import { initSimCoreWasm } from './sim-core-loader.ts';
import {
  createSimCoreWorkerHandler,
  SIM_CORE_WORKER_PROTOCOL_VERSION,
  type SimCoreWorkerResponse,
  type SimCoreWorkerSolver
} from './sim-core-worker.ts';
import type { SimCoreWasmModule } from '../types/schemarick.d.ts';

/** Adapt a loaded WASM module to the worker solver contract. */
export function wasmModuleSolver(mod: SimCoreWasmModule | null): SimCoreWorkerSolver {
  const solve = mod?.solve_nodal_wasm;
  return (nCount, edgeA, edgeB, edgeOhms, fixedIdx, fixedVal) => {
    if (typeof solve !== 'function' || !mod) {
      throw new Error('sim-core WASM module is not loaded in the worker.');
    }
    const out = solve.call(mod, nCount, edgeA, edgeB, edgeOhms, fixedIdx, fixedVal);
    return out instanceof Float64Array ? out : Float64Array.from(out);
  };
}

export interface SimCoreWorkerScope {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requestId(raw: unknown): number {
  if (!isRecord(raw)) return 0;
  const id = raw.id;
  return typeof id === 'number' && Number.isFinite(id) ? id : 0;
}

/**
 * Wire a worker scope to a sim-core module loader. Returns a `ready` promise
 * that resolves once the module is loaded (or rejected with the reason), which
 * lets tests await startup deterministically.
 */
export function startSimCoreWorker(
  scope: SimCoreWorkerScope,
  load: () => Promise<SimCoreWasmModule | null> = () => initSimCoreWasm()
): { ready: Promise<void> } {
  let handler: ReturnType<typeof createSimCoreWorkerHandler> | null = null;
  let failure: string | null = null;
  const queue: unknown[] = [];

  const send = (response: { message: SimCoreWorkerResponse; transfer: ArrayBuffer[] }): void => {
    scope.postMessage(response.message, response.transfer);
  };

  const failureResponse = (raw: unknown): SimCoreWorkerResponse => ({
    v: SIM_CORE_WORKER_PROTOCOL_VERSION,
    id: requestId(raw),
    ok: false,
    error: failure ?? 'sim-core worker is still loading its WASM module.'
  });

  const drain = (): void => {
    while (queue.length > 0) {
      const data = queue.shift();
      if (handler) {
        send(handler(data));
      } else {
        scope.postMessage(failureResponse(data));
      }
    }
  };

  scope.onmessage = (event: { data: unknown }) => {
    if (handler) {
      send(handler(event.data));
    } else if (failure !== null) {
      scope.postMessage(failureResponse(event.data));
    } else {
      queue.push(event.data);
    }
  };

  const ready = load().then(
    (mod) => {
      if (mod) {
        handler = createSimCoreWorkerHandler(wasmModuleSolver(mod));
      } else {
        failure = 'sim-core WASM module is unavailable in the worker; main-thread solver fallback applies.';
      }
      drain();
    },
    (error: unknown) => {
      failure = `sim-core WASM module failed to load in the worker: ${error instanceof Error ? error.message : String(error)}`;
      drain();
    }
  );

  return { ready };
}

interface WorkerGlobalScopeLike extends SimCoreWorkerScope {
  document?: unknown;
}

/** The dedicated-worker global scope, or null on the main thread / under Node. */
function workerScope(): SimCoreWorkerScope | null {
  const candidate = (globalThis as { self?: unknown }).self;
  if (!candidate || typeof candidate !== 'object') return null;
  const scope = candidate as Partial<WorkerGlobalScopeLike>;
  if (scope.document !== undefined) return null;
  if (typeof scope.postMessage !== 'function') return null;
  return scope as SimCoreWorkerScope;
}

const scope = workerScope();
if (scope) startSimCoreWorker(scope);
