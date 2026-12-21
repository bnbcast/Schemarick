/* Dedicated Web Worker protocol + client for heavy Rust/WASM solver calls
 * (hardening 0137/0138). SPDX-License-Identifier: MIT
 *
 * The main thread encodes typed-array inputs into a versioned envelope and
 * transfers their ArrayBuffers to the worker, so large networks are solved off
 * the UI thread with zero-copy handoff. The worker handler is pure and testable
 * under Node; `sim-core.worker.ts` wires it to the browser worker scope.
 *
 * Layering (0047): src/wasm must not import src/studio. Errors are surfaced to
 * the caller instead of being swallowed.
 */

export const SIM_CORE_WORKER_PROTOCOL_VERSION = 1;
export const SIM_CORE_WORKER_DEFAULT_TIMEOUT_MS = 30_000;

export interface SimCoreWorkerRequest {
  v: typeof SIM_CORE_WORKER_PROTOCOL_VERSION;
  id: number;
  kind: 'solve';
  nCount: number;
  edgeA: ArrayBuffer;
  edgeB: ArrayBuffer;
  edgeOhms: ArrayBuffer;
  fixedIdx: ArrayBuffer;
  fixedVal: ArrayBuffer;
}

export interface SimCoreWorkerSuccess {
  v: typeof SIM_CORE_WORKER_PROTOCOL_VERSION;
  id: number;
  ok: true;
  result: ArrayBuffer;
}

export interface SimCoreWorkerFailure {
  v: typeof SIM_CORE_WORKER_PROTOCOL_VERSION;
  id: number;
  ok: false;
  error: string;
}

export type SimCoreWorkerResponse = SimCoreWorkerSuccess | SimCoreWorkerFailure;

export interface SimCoreEdgeLike {
  a: number;
  b: number;
  ohms: number;
}

export type SimCoreWorkerSolver = (
  nCount: number,
  edgeA: Uint32Array,
  edgeB: Uint32Array,
  edgeOhms: Float64Array,
  fixedIdx: Uint32Array,
  fixedVal: Float64Array
) => Float64Array;

export interface EncodedSolve {
  message: SimCoreWorkerRequest;
  transfer: ArrayBuffer[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function ownedBuffer(view: ArrayBufferView): ArrayBuffer {
  if (view.buffer instanceof ArrayBuffer && view.byteOffset === 0 && view.byteLength === view.buffer.byteLength) {
    return view.buffer;
  }
  const copy = new Uint8Array(view.byteLength);
  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  return copy.buffer;
}

/** Validate solver inputs and build a transferable request envelope. */
export function encodeSolveRequest(
  id: number,
  nCount: number,
  edges: ReadonlyArray<SimCoreEdgeLike>,
  fixed: ReadonlyMap<number, number>
): EncodedSolve {
  if (!Number.isInteger(id) || id <= 0) throw new RangeError('Worker request id must be a positive integer.');
  if (!Number.isInteger(nCount) || nCount <= 0) throw new RangeError('nCount must be a positive integer.');
  const edgeA = new Uint32Array(edges.length);
  const edgeB = new Uint32Array(edges.length);
  const edgeOhms = new Float64Array(edges.length);
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    if (!edge) throw new RangeError(`Edge ${i} is missing.`);
    if (!Number.isInteger(edge.a) || !Number.isInteger(edge.b) || edge.a < 0 || edge.b < 0 || edge.a >= nCount || edge.b >= nCount) {
      throw new RangeError(`Edge ${i} references a net outside 0..${nCount - 1}.`);
    }
    if (!Number.isFinite(edge.ohms)) throw new RangeError(`Edge ${i} has a non-finite resistance.`);
    edgeA[i] = edge.a;
    edgeB[i] = edge.b;
    edgeOhms[i] = edge.ohms;
  }
  const fixedIdx = new Uint32Array(fixed.size);
  const fixedVal = new Float64Array(fixed.size);
  let k = 0;
  for (const [node, volts] of fixed.entries()) {
    if (!Number.isInteger(node) || node < 0 || node >= nCount) {
      throw new RangeError(`Fixed node ${String(node)} is outside 0..${nCount - 1}.`);
    }
    if (!Number.isFinite(volts)) throw new RangeError(`Fixed node ${node} has a non-finite voltage.`);
    fixedIdx[k] = node;
    fixedVal[k] = volts;
    k++;
  }
  const message: SimCoreWorkerRequest = {
    v: SIM_CORE_WORKER_PROTOCOL_VERSION,
    id,
    kind: 'solve',
    nCount,
    edgeA: ownedBuffer(edgeA),
    edgeB: ownedBuffer(edgeB),
    edgeOhms: ownedBuffer(edgeOhms),
    fixedIdx: ownedBuffer(fixedIdx),
    fixedVal: ownedBuffer(fixedVal)
  };
  return {
    message,
    transfer: [message.edgeA, message.edgeB, message.edgeOhms, message.fixedIdx, message.fixedVal]
  };
}

export interface DecodedSolveRequest {
  ok: true;
  id: number;
  nCount: number;
  edgeA: Uint32Array;
  edgeB: Uint32Array;
  edgeOhms: Float64Array;
  fixedIdx: Uint32Array;
  fixedVal: Float64Array;
}

export interface RejectedSolveRequest {
  ok: false;
  id: number;
  error: string;
}

function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return value instanceof ArrayBuffer || Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

/** Validate an untrusted worker message before touching typed-array views. */
export function decodeSolveRequest(raw: unknown): DecodedSolveRequest | RejectedSolveRequest {
  if (!isRecord(raw)) return { ok: false, id: 0, error: 'Worker message must be an object.' };
  const id = typeof raw.id === 'number' && Number.isFinite(raw.id) ? raw.id : 0;
  if (raw.v !== SIM_CORE_WORKER_PROTOCOL_VERSION) {
    return { ok: false, id, error: `Unsupported worker protocol version: ${String(raw.v)}.` };
  }
  if (raw.kind !== 'solve') return { ok: false, id, error: `Unknown worker task "${String(raw.kind)}".` };
  if (id <= 0 || !Number.isInteger(id)) return { ok: false, id, error: 'Worker message has no positive integer id.' };
  const nCount = raw.nCount;
  if (typeof nCount !== 'number' || !Number.isInteger(nCount) || nCount <= 0) {
    return { ok: false, id, error: 'nCount must be a positive integer.' };
  }
  for (const field of ['edgeA', 'edgeB', 'edgeOhms', 'fixedIdx', 'fixedVal'] as const) {
    if (!isArrayBuffer(raw[field])) return { ok: false, id, error: `Field ${field} must be an ArrayBuffer.` };
  }
  const edgeA = raw.edgeA as ArrayBuffer;
  const edgeB = raw.edgeB as ArrayBuffer;
  const edgeOhms = raw.edgeOhms as ArrayBuffer;
  const fixedIdx = raw.fixedIdx as ArrayBuffer;
  const fixedVal = raw.fixedVal as ArrayBuffer;
  if (edgeA.byteLength % 4 !== 0 || edgeB.byteLength % 4 !== 0 || fixedIdx.byteLength % 4 !== 0 || edgeOhms.byteLength % 8 !== 0 || fixedVal.byteLength % 8 !== 0) {
    return { ok: false, id, error: 'Typed-array buffers are misaligned.' };
  }
  if (edgeA.byteLength !== edgeB.byteLength || edgeA.byteLength !== edgeOhms.byteLength / 2) {
    return { ok: false, id, error: 'Edge buffers have mismatched lengths.' };
  }
  if (fixedIdx.byteLength !== fixedVal.byteLength / 2) return { ok: false, id, error: 'Fixed buffers have mismatched lengths.' };
  return {
    ok: true,
    id,
    nCount,
    edgeA: new Uint32Array(edgeA),
    edgeB: new Uint32Array(edgeB),
    edgeOhms: new Float64Array(edgeOhms),
    fixedIdx: new Uint32Array(fixedIdx),
    fixedVal: new Float64Array(fixedVal)
  };
}

/** Wrap a typed-array solver into a worker message handler returning a transfer list. */
export function createSimCoreWorkerHandler(solve: SimCoreWorkerSolver): (raw: unknown) => { message: SimCoreWorkerResponse; transfer: ArrayBuffer[] } {
  return (raw: unknown) => {
    const decoded = decodeSolveRequest(raw);
    if (!decoded.ok) {
      return {
        message: { v: SIM_CORE_WORKER_PROTOCOL_VERSION, id: decoded.id, ok: false, error: decoded.error },
        transfer: []
      };
    }
    try {
      const solved = solve(decoded.nCount, decoded.edgeA, decoded.edgeB, decoded.edgeOhms, decoded.fixedIdx, decoded.fixedVal);
      const result = ownedBuffer(solved);
      return {
        message: { v: SIM_CORE_WORKER_PROTOCOL_VERSION, id: decoded.id, ok: true, result },
        transfer: [result]
      };
    } catch (error) {
      return {
        message: { v: SIM_CORE_WORKER_PROTOCOL_VERSION, id: decoded.id, ok: false, error: errorMessage(error) },
        transfer: []
      };
    }
  };
}

export interface SimCoreWorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  terminate?(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror?: ((event: unknown) => void) | null;
}

export interface SimCoreWorkerClientOptions {
  /** Create the worker; return null when Workers are unavailable. */
  spawn: () => SimCoreWorkerLike | null;
  /** Optional in-process fallback used only when no Worker can be spawned. */
  fallbackSolve?: (nCount: number, edges: ReadonlyArray<SimCoreEdgeLike>, fixed: ReadonlyMap<number, number>) => Float64Array;
  timeoutMs?: number;
  /** Automatic restarts after an onerror crash before pending calls fail (default 2). */
  maxRestarts?: number;
  /** Called for each crash with the error text and whether a restart happened. */
  onCrash?: (info: { reason: string; restarts: number; willRestart: boolean }) => void;
}

export interface SimCoreLastKnownGood {
  nCount: number;
  result: Float64Array;
}

export interface SimCoreWorkerClient {
  /** Solve off the UI thread with transferable input/output buffers. */
  solve(nCount: number, edges: ReadonlyArray<SimCoreEdgeLike>, fixed: ReadonlyMap<number, number>): Promise<Float64Array>;
  /** Last successful solve result retained on the main thread across crashes. */
  lastKnownGood(): SimCoreLastKnownGood | null;
  /** True while a live dedicated Worker (not the in-process fallback) serves solves. */
  readonly usesWorker: boolean;
  readonly restartCount: number;
  readonly crashCount: number;
  dispose(): void;
}

interface PendingSolve {
  id: number;
  nCount: number;
  edges: SimCoreEdgeLike[];
  fixed: Array<[number, number]>;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: Float64Array) => void;
  reject: (error: Error) => void;
}

function decodeResponse(raw: unknown): { ok: true; id: number; result: Float64Array } | { ok: false; id: number; error: string } {
  if (!isRecord(raw)) return { ok: false, id: 0, error: 'Worker response must be an object.' };
  const id = typeof raw.id === 'number' ? raw.id : 0;
  if (raw.v !== SIM_CORE_WORKER_PROTOCOL_VERSION) return { ok: false, id, error: `Unsupported worker protocol version: ${String(raw.v)}.` };
  if (raw.ok !== true) return { ok: false, id, error: typeof raw.error === 'string' ? raw.error : 'Worker reported an unspecified failure.' };
  if (!isArrayBuffer(raw.result)) return { ok: false, id, error: 'Worker success response is missing its result ArrayBuffer.' };
  if (raw.result.byteLength % 8 !== 0) return { ok: false, id, error: 'Worker result buffer is not a Float64Array payload.' };
  return { ok: true, id, result: new Float64Array(raw.result) };
}

/**
 * Main-thread client for the dedicated sim-core worker. Buffers are transferred
 * (not copied) in both directions. When the worker fires `onerror`, the client
 * terminates it, spawns a replacement and replays pending requests, keeping the
 * last successful result available to the UI for recovery (0137/0138).
 */
export function createSimCoreWorkerClient(options: SimCoreWorkerClientOptions): SimCoreWorkerClient {
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.max(1, options.timeoutMs as number) : SIM_CORE_WORKER_DEFAULT_TIMEOUT_MS;
  const maxRestarts = Number.isFinite(options.maxRestarts) ? Math.max(0, Math.floor(options.maxRestarts as number)) : 2;
  const pending = new Map<number, PendingSolve>();
  let worker: SimCoreWorkerLike | null = null;
  let seq = 0;
  let restarts = 0;
  let crashes = 0;
  let disposed = false;
  let lastGood: SimCoreLastKnownGood | null = null;

  const rejectAll = (message: string): void => {
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      pending.delete(id);
      entry.reject(new Error(message));
    }
  };

  const postEntry = (active: SimCoreWorkerLike, entry: PendingSolve): void => {
    let encoded: EncodedSolve;
    try {
      encoded = encodeSolveRequest(entry.id, entry.nCount, entry.edges, new Map(entry.fixed));
    } catch (error) {
      clearTimeout(entry.timer);
      pending.delete(entry.id);
      entry.reject(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    try {
      active.postMessage(encoded.message, encoded.transfer);
    } catch (error) {
      clearTimeout(entry.timer);
      pending.delete(entry.id);
      entry.reject(new Error(`Could not post to sim-core worker: ${errorMessage(error)}`));
    }
  };

  const attach = (next: SimCoreWorkerLike): SimCoreWorkerLike => {
    next.onmessage = (event: { data: unknown }) => {
      const decoded = decodeResponse(event.data);
      const entry = pending.get(decoded.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(decoded.id);
      if (decoded.ok) {
        if (decoded.result.length !== entry.nCount) {
          entry.reject(new Error(`sim-core worker returned ${decoded.result.length} voltages for ${entry.nCount} nets.`));
          return;
        }
        lastGood = { nCount: entry.nCount, result: decoded.result.slice() };
        entry.resolve(decoded.result);
      } else {
        entry.reject(new Error(decoded.error));
      }
    };
    next.onerror = (event: unknown) => {
      let reason = event instanceof Error
        ? event.message
        : isRecord(event) && typeof event.message === 'string'
          ? event.message
          : 'sim-core worker crashed';
      crashes++;
      try {
        next.terminate?.();
      } catch (error) {
        reason = `${reason} (terminate failed: ${errorMessage(error)})`;
      }
      worker = null;
      const willRestart = !disposed && restarts < maxRestarts;
      options.onCrash?.({ reason, restarts, willRestart });
      if (!willRestart) {
        rejectAll(`sim-core worker crashed: ${reason}`);
        return;
      }
      restarts++;
      const replacement = ensureWorker();
      if (!replacement) {
        rejectAll(`sim-core worker crashed and could not restart: ${reason}`);
        return;
      }
      for (const entry of [...pending.values()]) postEntry(replacement, entry);
    };
    return next;
  };

  const ensureWorker = (): SimCoreWorkerLike | null => {
    if (disposed) return null;
    if (worker) return worker;
    let spawned: SimCoreWorkerLike | null = null;
    try {
      spawned = options.spawn();
    } catch (error) {
      spawned = null;
      options.onCrash?.({ reason: `spawn failed: ${errorMessage(error)}`, restarts, willRestart: false });
    }
    if (!spawned) return null;
    worker = attach(spawned);
    return worker;
  };

  return {
    solve(nCount: number, edges: ReadonlyArray<SimCoreEdgeLike>, fixed: ReadonlyMap<number, number>): Promise<Float64Array> {
      if (disposed) return Promise.reject(new Error('sim-core worker client was disposed.'));
      const active = ensureWorker();
      if (!active) {
        if (options.fallbackSolve) {
          try {
            return Promise.resolve(options.fallbackSolve(nCount, edges, fixed));
          } catch (error) {
            return Promise.reject(error instanceof Error ? error : new Error(String(error)));
          }
        }
        return Promise.reject(new Error('Web Workers are unavailable and no fallback solver was provided.'));
      }
      const id = ++seq;
      const snapshotEdges = edges.map((edge) => ({ a: edge.a, b: edge.b, ohms: edge.ohms }));
      const snapshotFixed: Array<[number, number]> = [...fixed.entries()];
      return new Promise<Float64Array>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`sim-core worker timed out after ${timeoutMs} ms.`));
        }, timeoutMs);
        const entry: PendingSolve = { id, nCount, edges: snapshotEdges, fixed: snapshotFixed, timer, resolve, reject };
        pending.set(id, entry);
        postEntry(active, entry);
      });
    },
    lastKnownGood(): SimCoreLastKnownGood | null {
      return lastGood ? { nCount: lastGood.nCount, result: lastGood.result.slice() } : null;
    },
    get usesWorker(): boolean {
      return worker !== null;
    },
    get restartCount(): number {
      return restarts;
    },
    get crashCount(): number {
      return crashes;
    },
    dispose(): void {
      disposed = true;
      rejectAll('sim-core worker client was disposed.');
      try {
        worker?.terminate?.();
      } catch (error) {
        // Termination errors are non-fatal during disposal; report via the crash hook.
        options.onCrash?.({ reason: `dispose terminate failed: ${errorMessage(error)}`, restarts, willRestart: false });
      }
      worker = null;
    }
  };
}

/** Spawn the bundled sim-core worker; null under Node or when Workers are unavailable. */
export function spawnSimCoreWorker(): SimCoreWorkerLike | null {
  if (typeof Worker === 'undefined') return null;
  try {
    return new Worker(new URL('./sim-core.worker.ts', import.meta.url), { type: 'module', name: 'sim-core' }) as unknown as SimCoreWorkerLike;
  } catch {
    return null;
  }
}
