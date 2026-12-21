/* Worker isolation protocol for heavy format parsing. The UI can post these
 * messages to a Web Worker instead of parsing a 50 MB KiCad PCB on the main
 * thread; the handler is deterministic and testable without a DOM.
 * Strict TS, zero deps.
 */

export interface InteropWorkerRequest {
  id: number;
  kind: string;
  format?: string;
  payload?: unknown;
}

export interface InteropWorkerResponse {
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
  durationMs: number;
}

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
        return { id: Number(request?.id) || 0, ok: false, error: `Unknown interop worker task "${String(request?.kind)}".`, durationMs: Date.now() - started };
      }
      try {
        const result = handler(request.payload, request);
        return { id: Number(request?.id) || 0, ok: true, result, durationMs: Date.now() - started };
      } catch (error) {
        return { id: Number(request?.id) || 0, ok: false, error: error instanceof Error ? error.message : String(error), durationMs: Date.now() - started };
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
  message: InteropWorkerRequest | InteropWorkerResponse | null;
  errors: string[];
}

/** Encode a worker message with an explicit size cap. */
export function encodeWorkerMessage(message: InteropWorkerRequest | InteropWorkerResponse, maxChars = 64 * 1024 * 1024): { json: string; errors: string[] } {
  const errors: string[] = [];
  let json: string;
  try {
    json = JSON.stringify(message);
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
  const record = parsed as Record<string, unknown>;
  if (typeof record.id !== 'number' || !Number.isFinite(record.id)) errors.push('Worker message has no numeric id.');
  if (typeof record.kind !== 'string' && typeof record.ok !== 'boolean') errors.push('Worker message is neither a request (kind) nor a response (ok).');
  return { message: errors.length ? null : (record as unknown as InteropWorkerRequest | InteropWorkerResponse), errors };
}
