/* Dedicated Web Worker entry for heavy format parsing (0493).
 *
 * The UI spawns this worker through `spawnInteropParseWorker()` and posts
 * `InteropWorkerRequest` envelopes; a 50 MB `.kicad_pcb` is parsed here so the
 * main thread only receives the result. The handler table is exported so the
 * dispatch can be tested under Node without a real Worker.
 * Strict TS, zero deps.
 */

import { createInteropWorkerHandler, validateWorkerMessage, INTEROP_WORKER_PROTOCOL_VERSION, type InteropWorkerHandler, type InteropWorkerRequest } from './interop-worker.ts';
import { parseKicadDocument, parseSexp } from './interop-sexpr.ts';
import { parseDxfDocument } from './interop-dxf.ts';
import { parseEagleDocument } from './interop-pcb.ts';
import { parseFritzingFzp } from './interop-xml.ts';
import { parseGerberPreview } from './export-gerber.ts';
import { parseExcellonFile } from './export-excellon.ts';

interface TextPayload { text: string; name: string }

function textPayload(payload: unknown): TextPayload {
  if (typeof payload === 'string') return { text: payload, name: '' };
  if (payload && typeof payload === 'object') {
    const record = payload as { text?: unknown; content?: unknown; name?: unknown };
    const text = typeof record.text === 'string' ? record.text : typeof record.content === 'string' ? record.content : '';
    return { text, name: typeof record.name === 'string' ? record.name : '' };
  }
  return { text: '', name: '' };
}

/** Handler table for every external text format parsed off the main thread. */
export function buildInteropParseHandlers(): Record<string, InteropWorkerHandler> {
  return {
    kicad: (payload) => {
      const { text } = textPayload(payload);
      return parseKicadDocument(text);
    },
    sexpr: (payload) => parseSexp(textPayload(payload).text),
    dxf: (payload) => parseDxfDocument(textPayload(payload).text),
    eagle: (payload) => parseEagleDocument(textPayload(payload).text),
    fritzing: (payload) => parseFritzingFzp(textPayload(payload).text),
    gerber: (payload) => {
      const preview = parseGerberPreview(textPayload(payload).text);
      // Maps are not JSON-serializable, so the response uses plain arrays.
      return { unit: preview.unit, format: preview.format, apertures: [...preview.apertures.entries()], primitives: preview.primitives, errors: preview.errors };
    },
    excellon: (payload) => {
      const parsed = parseExcellonFile(textPayload(payload).text);
      return { ...parsed, tools: [...parsed.tools.entries()] };
    }
  };
}

interface WorkerScope {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: unknown): void;
}

/**
 * The dedicated-worker global scope, or null on the main thread / under Node.
 * `document` only exists on a Window, so its presence rules out the main thread.
 */
function workerScope(): WorkerScope | null {
  const candidate = (globalThis as { self?: unknown }).self;
  if (!candidate || typeof candidate !== 'object') return null;
  const scope = candidate as Partial<WorkerScope> & { document?: unknown };
  if (scope.document !== undefined) return null;
  if (typeof scope.postMessage !== 'function') return null;
  return scope as WorkerScope;
}

const scope = workerScope();
if (scope) {
  const handle = createInteropWorkerHandler(buildInteropParseHandlers());
  scope.onmessage = (event: { data: unknown }) => {
    const decoded = validateWorkerMessage(event.data);
    if (!decoded.message || decoded.errors.length) {
      scope.postMessage({
        v: INTEROP_WORKER_PROTOCOL_VERSION,
        id: 0,
        ok: false,
        error: decoded.errors.join(' ') || 'Empty worker message.',
        durationMs: 0
      });
      return;
    }
    scope.postMessage(handle.handle(decoded.message as InteropWorkerRequest));
  };
}
