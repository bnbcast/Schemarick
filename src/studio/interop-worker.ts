/* Worker isolation protocol for heavy format parsing. The UI can post these
 * messages to a Web Worker instead of parsing a 50 MB KiCad PCB on the main
 * thread; the handler is deterministic and testable without a DOM.
 * Strict TS, zero deps.
 */

import { reportCaughtError } from './error-reporting.ts';
import { WORKER_REQUEST_TIMEOUT_MS } from './engineering-constants.ts';

/** Wire protocol version; bump when request/response fields change incompatibly. */
export const INTEROP_WORKER_PROTOCOL_VERSION = 1;

export interface InteropWorkerRequest {
  /** Envelope version stamped by encodeWorkerMessage and the worker client. */
  v?: typeof INTEROP_WORKER_PROTOCOL_VERSION;
  id: number;
  kind: string;
  format?: string;
  payload?: unknown;
}

export interface InteropWorkerResponse {
  v?: typeof INTEROP_WORKER_PROTOCOL_VERSION;
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
  durationMs: number;
}

/** Versioned request/response envelope: discriminated by `kind` (request) vs `ok` (response). */
type InteropWorkerMessage = InteropWorkerRequest | InteropWorkerResponse;

export type InteropWorkerHandler = (payload: unknown, request: InteropWorkerRequest) => unknown;

export interface InteropWorkerHandle {
  handle(request: InteropWorkerRequest): InteropWorkerResponse;
  handled(): number;
}

/** Build a request dispatcher usable as `self.onmessage` inside a worker. */
export function createInteropWorkerHandler(handlers: Readonly<Record<string, InteropWorkerHandler>>): InteropWorkerHandle {
  let count = 0;
  return {
    handle(request: InteropWorkerRequest): InteropWorkerResponse {
      count++;
      const started = Date.now();
      const handler = handlers[String(request?.kind ?? '')];
      if (!handler) {
        return { v: INTEROP_WORKER_PROTOCOL_VERSION, id: Number(request?.id) || 0, ok: false, error: `Unknown interop worker task "${String(request?.kind)}".`, durationMs: Date.now() - started };
      }
      try {
        const result = handler(request.payload, request);
        return { v: INTEROP_WORKER_PROTOCOL_VERSION, id: Number(request?.id) || 0, ok: true, result, durationMs: Date.now() - started };
      } catch (error) {
        return { v: INTEROP_WORKER_PROTOCOL_VERSION, id: Number(request?.id) || 0, ok: false, error: error instanceof Error ? error.message : String(error), durationMs: Date.now() - started };
      }
    },
    handled: () => count
  };
}

/** Files above this size are parsed in a worker to keep the UI responsive. */
export const HEAVY_IMPORT_WORKER_THRESHOLD_BYTES = 2 * 1024 * 1024;

export function shouldUseImportWorker(byteLength: number): boolean {
  return Number.isFinite(byteLength) && byteLength >= HEAVY_IMPORT_WORKER_THRESHOLD_BYTES;
}

export interface WorkerMessageDecode {
  message: InteropWorkerMessage | null;
  errors: string[];
}

/** Validate one parsed envelope: version, numeric id, request-or-response discriminant. */
export function validateWorkerMessage(parsed: unknown): WorkerMessageDecode {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { message: null, errors: ['Worker message must be a JSON object.'] };
  const errors: string[] = [];
  const record = parsed as Record<string, unknown>;
  if (record.v !== INTEROP_WORKER_PROTOCOL_VERSION) errors.push(`Unsupported worker protocol version: ${String(record.v)} (expected ${INTEROP_WORKER_PROTOCOL_VERSION}).`);
  if (typeof record.id !== 'number' || !Number.isFinite(record.id)) errors.push('Worker message has no numeric id.');
  if (typeof record.kind !== 'string' && typeof record.ok !== 'boolean') errors.push('Worker message is neither a request (kind) nor a response (ok).');
  return { message: errors.length ? null : (record as unknown as InteropWorkerMessage), errors };
}

/** Encode a worker message with an explicit size cap and the current protocol version. */
export function encodeWorkerMessage(message: InteropWorkerMessage, maxChars = 64 * 1024 * 1024): { json: string; errors: string[] } {
  const errors: string[] = [];
  let json: string;
  try {
    json = JSON.stringify({ ...message, v: INTEROP_WORKER_PROTOCOL_VERSION });
  } catch (error) {
    return { json: '', errors: [`Worker message is not serializable: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (json.length > maxChars) errors.push(`Worker message (${json.length} chars) exceeds the ${maxChars}-char limit.`);
  return { json: errors.length ? '' : json, errors };
}

/** Decode a worker message, rejecting malformed envelopes. */
export function decodeWorkerMessage(text: string, maxChars = 64 * 1024 * 1024): WorkerMessageDecode {
  const errors: string[] = [];
  const raw = String(text ?? '');
  if (raw.length > maxChars) return { message: null, errors: [`Worker message exceeds the ${maxChars}-char limit.`] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return { message: null, errors: [`Malformed worker message: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { message: null, errors: ['Worker message must be a JSON object.'] };
  return validateWorkerMessage(parsed);
}

/* ------------------------------------------------------------------ *
 * Worker client (0493)                                                *
 * ------------------------------------------------------------------ */

/** Minimal Worker surface the client needs (real Worker or a test double). */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate?(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror?: ((event: unknown) => void) | null;
}

export interface InteropWorkerClientOptions {
  /** Create the worker; return null when Workers are unavailable. */
  spawn: () => WorkerLike | null;
  /** Handler table used for light payloads and when no worker can be spawned. */
  fallbackHandlers: Readonly<Record<string, InteropWorkerHandler>>;
  /** How long to wait for the worker before giving up (default 30 s). */
  timeoutMs?: number;
}

export interface InteropWorkerClient {
  /**
   * Parse `payload` off the main thread when it is heavy and a worker exists,
   * otherwise run the same handler in-process. An AbortSignal cancels the
   * pending request (and the timeout) with a typed error response.
   */
  run(kind: string, payload: unknown, byteLength: number, signal?: AbortSignal): Promise<InteropWorkerResponse>;
  /** Terminate the worker and fail any pending requests. */
  dispose(): void;
}

/**
 * Route heavy interop parsing to a Web Worker with a deterministic in-process
 * fallback. This is what keeps the UI responsive while a 50 MB `.kicad_pcb`
 * is imported: only the parsed result crosses back over `postMessage`.
 */
export function createInteropWorkerClient(options: InteropWorkerClientOptions): InteropWorkerClient {
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.max(1, options.timeoutMs as number) : WORKER_REQUEST_TIMEOUT_MS;
  const fallback = createInteropWorkerHandler(options.fallbackHandlers);
  const pending = new Map<number, { resolve: (response: InteropWorkerResponse) => void; timer: ReturnType<typeof setTimeout> }>();
  let worker: WorkerLike | null = null;
  let seq = 0;
  let disposed = false;

  const settleAll = (error: string): void => {
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      entry.resolve({ v: INTEROP_WORKER_PROTOCOL_VERSION, id, ok: false, error, durationMs: 0 });
    }
    pending.clear();
  };

  const ensureWorker = (): WorkerLike | null => {
    if (disposed) return null;
    if (worker) return worker;
    try {
      worker = options.spawn();
    } catch (error) {
      reportCaughtError('interop.worker.spawn', error);
      worker = null;
    }
    if (!worker) return null;
    worker.onmessage = (event: { data: unknown }) => {
      const decoded = typeof event.data === 'string'
        ? decodeWorkerMessage(event.data)
        : validateWorkerMessage(event.data);
      if (decoded.errors.length || !decoded.message) {
        settleAll(decoded.errors.join(' ') || 'Worker sent an empty message.');
        return;
      }
      const response = decoded.message as InteropWorkerResponse;
      const entry = pending.get(response.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(response.id);
      entry.resolve(response);
    };
    worker.onerror = (event: unknown) => {
      const message = event instanceof Error ? event.message : 'Interop worker crashed.';
      settleAll(message);
      worker?.terminate?.();
      worker = null;
    };
    return worker;
  };

  return {
    run(kind: string, payload: unknown, byteLength: number, signal?: AbortSignal): Promise<InteropWorkerResponse> {
      const local = (): InteropWorkerResponse => fallback.handle({ id: ++seq, kind, payload });
      if (signal?.aborted) {
        return Promise.resolve({ v: INTEROP_WORKER_PROTOCOL_VERSION, id: seq, ok: false, error: 'Interop worker request aborted.', durationMs: 0 });
      }
      if (disposed || !shouldUseImportWorker(byteLength)) return Promise.resolve(local());
      const active = ensureWorker();
      if (!active) return Promise.resolve(local());
      const id = ++seq;
      return new Promise<InteropWorkerResponse>((resolve) => {
        const finish = (response: InteropWorkerResponse): void => {
          signal?.removeEventListener('abort', onAbort);
          resolve(response);
        };
        const onAbort = (): void => {
          clearTimeout(timer);
          pending.delete(id);
          finish({ v: INTEROP_WORKER_PROTOCOL_VERSION, id, ok: false, error: 'Interop worker request aborted.', durationMs: 0 });
        };
        const timer = setTimeout(() => {
          pending.delete(id);
          finish({ v: INTEROP_WORKER_PROTOCOL_VERSION, id, ok: false, error: `Interop worker timed out after ${timeoutMs} ms.`, durationMs: timeoutMs });
        }, timeoutMs);
        pending.set(id, { resolve: finish, timer });
        signal?.addEventListener('abort', onAbort, { once: true });
        try {
          active.postMessage({ v: INTEROP_WORKER_PROTOCOL_VERSION, id, kind, payload });
        } catch (error) {
          clearTimeout(timer);
          pending.delete(id);
          reportCaughtError('interop.worker.post', error);
          finish({ v: INTEROP_WORKER_PROTOCOL_VERSION, id, ok: false, error: `Could not post to interop worker: ${error instanceof Error ? error.message : String(error)}`, durationMs: 0 });
        }
      });
    },
    dispose(): void {
      disposed = true;
      settleAll('Interop worker client was disposed.');
      worker?.terminate?.();
      worker = null;
    }
  };
}

/**
 * Spawn the bundled parse worker. Returns null under Node or when Workers are
 * unavailable, so callers fall back to in-process parsing.
 */
export function spawnInteropParseWorker(): WorkerLike | null {
  if (typeof Worker === 'undefined') return null;
  try {
    return new Worker(new URL('./interop-parse.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;
  } catch (error) {
    reportCaughtError('interop.worker.spawn', error);
    return null;
  }
}
