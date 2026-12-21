/* Export job control: progressive streaming, clean cancellation and the project
 * release log (0441, 0442, 0449). No timers, no DOM: runs headless in Node.
 */

import { streamZip, type ZipEntry } from './zip.ts';
import { sha256Hex } from './git-hash.ts';
import { stableStringify } from './helpers.ts';
import { SchemarickError } from './errors.ts';

/* ------------------------------------------------------------------ */
/* 0442: cancellable export jobs                                      */
/* ------------------------------------------------------------------ */

export class ExportCancelledError extends SchemarickError {
  constructor(message = 'Export cancelled.') {
    super('EXPORT_CANCELLED', message, { recoverable: true });
    this.name = 'ExportCancelledError';
  }
}

export interface ExportJobProgress {
  jobId: string;
  entries: number;
  totalEntries: number;
  chunks: number;
  bytesWritten: number;
  percent: number;
  phase: 'preparing' | 'writing' | 'finalizing' | 'done';
}

export type ExportJobStatus = 'completed' | 'cancelled' | 'failed';

export interface ExportJobResult {
  jobId: string;
  status: ExportJobStatus;
  /** Complete archive chunks; empty when cancelled or failed. */
  chunks: Uint8Array[];
  bytes: number;
  /** Bytes produced before cancellation (discarded, never handed to the user). */
  discardedBytes: number;
  error?: string;
}

/** A single cancellable export job with cooperative abort checks between chunks. */
export class ExportJob {
  readonly id: string;
  private controller = new AbortController();
  private readonly startedAt: number;

  constructor(id: string) {
    this.id = id;
    this.startedAt = Date.now();
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get cancelled(): boolean {
    return this.controller.signal.aborted;
  }

  cancel(reason = 'Closed by user'): void {
    if (!this.cancelled) this.controller.abort(new ExportCancelledError(reason));
  }

  throwIfCancelled(): void {
    if (this.cancelled) {
      const reason = this.controller.signal.reason;
      throw reason instanceof Error ? reason : new ExportCancelledError();
    }
  }

  get elapsedMs(): number {
    return Date.now() - this.startedAt;
  }
}

/**
 * Consume the lazy ZIP stream, checking for cancellation between chunks.
 * On cancellation the partial archive is discarded and status is `cancelled`.
 * 0714: `yieldFn` lets the caller interleave real main-thread yields so a large
 * archive never becomes one long task.
 */
export async function runStreamingZipJob(
  job: ExportJob,
  entries: readonly ZipEntry[],
  onProgress?: (progress: ExportJobProgress) => void | Promise<void>,
  opts: { yieldFn?: () => Promise<void>; yieldEveryChunks?: number } = {}
): Promise<ExportJobResult> {
  const totalEntries = entries.length;
  const chunks: Uint8Array[] = [];
  const yieldEvery = Number.isFinite(opts.yieldEveryChunks) ? Math.max(1, Math.floor(opts.yieldEveryChunks as number)) : 8;
  let bytes = 0;
  let produced = 0;
  try {
    job.throwIfCancelled();
    for (const chunk of streamZip(entries, { deterministic: true })) {
      job.throwIfCancelled();
      chunks.push(chunk);
      bytes += chunk.length;
      produced = bytes;
      await onProgress?.({
        jobId: job.id,
        entries: totalEntries,
        totalEntries,
        chunks: chunks.length,
        bytesWritten: bytes,
        percent: 100,
        phase: 'writing'
      });
      if (opts.yieldFn && chunks.length % yieldEvery === 0) await opts.yieldFn();
    }
    job.throwIfCancelled();
    await onProgress?.({ jobId: job.id, entries: totalEntries, totalEntries, chunks: chunks.length, bytesWritten: bytes, percent: 100, phase: 'done' });
    return { jobId: job.id, status: 'completed', chunks, bytes, discardedBytes: 0 };
  } catch (err) {
    if (err instanceof ExportCancelledError || job.cancelled) {
      return { jobId: job.id, status: 'cancelled', chunks: [], bytes: 0, discardedBytes: produced };
    }
    return { jobId: job.id, status: 'failed', chunks: [], bytes: 0, discardedBytes: produced, error: err instanceof Error ? err.message : String(err) };
  }
}

/* ------------------------------------------------------------------ */
/* 0449: export job history / release log                              */
/* ------------------------------------------------------------------ */

export interface ExportHistoryArtifact {
  name: string;
  sha256: string;
  size: number;
  /** Opaque download token or URL resolved by the project release log. */
  downloadRef?: string;
}

export type ExportHistoryStatus = 'completed' | 'cancelled' | 'failed';

export interface ExportHistoryRecord {
  id: string;
  createdAt: string;
  revision: string;
  variant?: string;
  status: ExportHistoryStatus;
  toolVersion?: string;
  artifacts: ExportHistoryArtifact[];
  zipSha256?: string;
  zipSize?: number;
  manifestSha256?: string;
  notes?: string;
}

export interface ExportHistoryInput {
  id: string;
  createdAt: string;
  revision: string;
  variant?: string;
  status: ExportHistoryStatus;
  toolVersion?: string;
  artifacts?: readonly ExportHistoryArtifact[];
  zip?: Uint8Array;
  manifestJson?: string;
  notes?: string;
}

function assertIso(ts: string): string {
  if (Number.isNaN(Date.parse(ts))) throw new Error(`Invalid history timestamp "${ts}".`);
  return ts;
}

/** Build a validated release-log record (hashes the ZIP and manifest when supplied). */
export function createExportHistoryRecord(input: ExportHistoryInput): ExportHistoryRecord {
  if (!input.id.trim()) throw new Error('Export history record needs an id.');
  return {
    id: input.id,
    createdAt: assertIso(input.createdAt),
    revision: input.revision,
    ...(input.variant ? { variant: input.variant } : {}),
    status: input.status,
    ...(input.toolVersion ? { toolVersion: input.toolVersion } : {}),
    artifacts: [...(input.artifacts ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    ...(input.zip ? { zipSha256: sha256Hex(input.zip), zipSize: input.zip.byteLength } : {}),
    ...(input.manifestJson ? { manifestSha256: sha256Hex(input.manifestJson) } : {}),
    ...(input.notes ? { notes: input.notes } : {})
  };
}

/** Bounded, serializable export history (newest first). */
export class ExportHistoryStore {
  private records: ExportHistoryRecord[] = [];
  private readonly maxRecords: number;

  constructor(opts: { maxRecords?: number; records?: readonly ExportHistoryRecord[] } = {}) {
    this.maxRecords = Math.max(1, Math.floor(opts.maxRecords ?? 50));
    for (const r of opts.records ?? []) this.add(r);
  }

  get size(): number {
    return this.records.length;
  }

  add(record: ExportHistoryRecord): void {
    if (this.records.some((r) => r.id === record.id)) throw new Error(`Export history already contains "${record.id}".`);
    this.records.unshift(record);
    if (this.records.length > this.maxRecords) this.records.length = this.maxRecords;
  }

  list(): readonly ExportHistoryRecord[] {
    return this.records;
  }

  find(id: string): ExportHistoryRecord | undefined {
    return this.records.find((r) => r.id === id);
  }

  remove(id: string): boolean {
    const before = this.records.length;
    this.records = this.records.filter((r) => r.id !== id);
    return this.records.length !== before;
  }

  clear(): void {
    this.records = [];
  }

  toJson(): string {
    return stableStringify({ schema: 'schemarick.export-history.v1', records: this.records }) + '\n';
  }

  static fromJson(text: string): ExportHistoryStore {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('Export history JSON must be an object.');
    const obj = parsed as { schema?: unknown; records?: unknown };
    if (obj.schema !== 'schemarick.export-history.v1') throw new Error('Unsupported export history schema.');
    if (!Array.isArray(obj.records)) throw new Error('Export history records must be an array.');
    const records = obj.records as ExportHistoryRecord[];
    const store = new ExportHistoryStore({ maxRecords: Math.max(1, records.length) });
    // Records are stored newest-first; add() unshifts, so replay oldest-first to preserve order.
    for (const record of [...records].reverse()) store.add(record);
    return store;
  }
}
