/* Pure helpers behind the System Health panel (hardening 0961-0962):
 * health summarization, storage formatting, and clipboard copy with fallback.
 * Kept free of React/DOM so they run in Node tests.
 */
import { reportCaughtError } from './error-reporting.ts';
import type { AnomalyCategory, CapabilityState, LatencySummary, SystemHealthSnapshot, WorkerHealthReport } from './diagnostics.ts';

export type HealthTone = 'ok' | 'warn' | 'bad';

export interface HealthCheckRow {
  id: string;
  label: string;
  tone: HealthTone;
  detail: string;
}

export interface SystemHealthSummary {
  overall: HealthTone;
  checks: HealthCheckRow[];
}

const TONE_RANK: Record<HealthTone, number> = { ok: 0, warn: 1, bad: 2 };

function worstTone(tones: readonly HealthTone[]): HealthTone {
  let worst: HealthTone = 'ok';
  for (const tone of tones) if (TONE_RANK[tone] > TONE_RANK[worst]) worst = tone;
  return worst;
}

function capabilityDetail(state: CapabilityState, available: string, missing: string): string {
  return state === 'available' ? available : missing;
}

/** Aggregate a raw snapshot into display rows; overall is the worst row tone. */
export function summarizeSystemHealth(snapshot: SystemHealthSnapshot): SystemHealthSummary {
  const checks: HealthCheckRow[] = [];
  const add = (id: string, label: string, tone: HealthTone, detail: string): void => {
    checks.push({ id, label, tone, detail });
  };

  const caps = snapshot.capabilities;
  add('wasm', 'WebAssembly', caps.wasm === 'available' ? 'ok' : 'warn',
    capabilityDetail(caps.wasm, `available (${snapshot.build.wasmMode})`, 'unavailable - JS fallback'));
  add('webgl2', 'WebGL2', caps.webgl2 === 'available' ? 'ok' : 'warn',
    capabilityDetail(caps.webgl2, 'available', 'unavailable - 2D views still work'));
  add('webgpu', 'WebGPU', 'ok',
    capabilityDetail(caps.webgpu, 'available', 'unavailable - optional'));
  add('webserial', 'WebSerial', 'ok',
    capabilityDetail(caps.webSerial, 'available', 'unavailable - hardware bridge disabled'));
  add('shared-array-buffer', 'SharedArrayBuffer', 'ok',
    capabilityDetail(caps.sharedArrayBuffer, 'available', 'unavailable - single-thread solver'));
  add('offscreen-canvas', 'OffscreenCanvas', 'ok',
    capabilityDetail(caps.offscreenCanvas, 'available', 'unavailable - main-thread rendering'));
  add('service-worker', 'Service Worker', caps.serviceWorker === 'available' ? 'ok' : 'warn',
    capabilityDetail(caps.serviceWorker, 'available', 'unavailable - no offline cache'));
  add('indexeddb', 'IndexedDB', caps.indexedDb === 'available' ? 'ok' : 'warn',
    capabilityDetail(caps.indexedDb, 'available', 'unavailable - project persistence degraded'));
  add('web-worker', 'Web Worker', caps.webWorker === 'available' ? 'ok' : 'warn',
    capabilityDetail(caps.webWorker, 'available', 'unavailable - main thread only'));

  if (snapshot.browser.online) add('online', 'Connectivity', 'ok', 'online');
  else add('online', 'Connectivity', 'warn', 'offline - local editing continues');

  const workers = snapshot.workers ?? [];
  const failed = workers.filter((w) => w.state === 'failed');
  const degraded = workers.filter((w) => w.state === 'degraded');
  if (failed.length) add('workers', 'Worker health', 'bad', `${failed.length} failed: ${failed.map((w) => w.name).join(', ')}`);
  else if (degraded.length) add('workers', 'Worker health', 'warn', `${degraded.length} degraded: ${degraded.map((w) => w.name).join(', ')}`);
  else if (workers.length) add('workers', 'Worker health', 'ok', `${workers.length} reporting healthy`);
  else add('workers', 'Worker health', 'ok', 'no worker reports - main thread only');

  const storage = snapshot.storage;
  if (storage.quotaMb === null || storage.quotaMb <= 0) add('storage', 'Storage quota', 'warn', 'estimate unavailable');
  else {
    const usedPct = Math.min(100, Math.round(((storage.usageMb ?? 0) / storage.quotaMb) * 100));
    add('storage', 'Storage quota', usedPct >= 90 ? 'bad' : usedPct >= 75 ? 'warn' : 'ok',
      `${storage.usageMb ?? 0} / ${storage.quotaMb} MB (${usedPct}%)${storage.persisted === false ? ' - not persisted' : ''}`);
  }

  const anomalyTotal = Object.values(snapshot.anomalies).reduce((sum, n) => sum + n, 0);
  add('anomalies', 'Recent anomalies', anomalyTotal > 0 ? 'warn' : 'ok',
    anomalyTotal > 0 ? formatAnomalySummary(snapshot.anomalies) : 'none in the current window');

  add('build', 'Build', snapshot.build.gitCommit && snapshot.build.gitCommit !== 'unknown' ? 'ok' : 'warn',
    `${snapshot.build.appVersion} @ ${snapshot.build.gitCommit || 'unknown'}`);

  return { overall: worstTone(checks.map((row) => row.tone)), checks };
}

/** "quota 2, WASM trap 1" - categories with zero are omitted. */
export function formatAnomalySummary(anomalies: Record<AnomalyCategory, number>): string {
  const labels: Record<AnomalyCategory, string> = {
    quota_exceeded: 'quota',
    wasm_trap: 'WASM trap',
    webgl_context_lost: 'WebGL context loss'
  };
  const parts = (Object.keys(labels) as AnomalyCategory[])
    .filter((key) => (anomalies[key] ?? 0) > 0)
    .map((key) => `${labels[key]} ${anomalies[key]}`);
  return parts.length ? parts.join(', ') : 'none';
}

export function formatStorageSummary(storage: SystemHealthSnapshot['storage']): string {
  const usage = `${storage.usageMb === null ? '?' : storage.usageMb} MB`;
  const quota = `${storage.quotaMb === null ? '?' : storage.quotaMb} MB`;
  const persisted = storage.persisted === null ? 'unknown' : storage.persisted ? 'persisted' : 'best-effort';
  return `${usage} of ${quota} used - ${persisted}`;
}

/** One-line latency row: p50 / p95 / p99 / max plus sample count. */
export function formatLatencySummary(summary: LatencySummary): string {
  if (!summary.count) return 'no samples';
  return `p50 ${summary.p50} ms · p95 ${summary.p95} ms · p99 ${summary.p99} ms · max ${summary.max} ms (n=${summary.count})`;
}

export function formatWorkerHealth(workers: readonly WorkerHealthReport[]): string {
  if (!workers.length) return 'No worker reports.';
  return workers.map((w) => `${w.name}: ${w.state}${w.detail ? ` (${w.detail})` : ''}`).join('\n');
}

export function formatAge(isoTimestamp: string, nowMs: number = Date.now()): string {
  const then = Date.parse(isoTimestamp);
  if (!Number.isFinite(then)) return 'unknown';
  const seconds = Math.max(0, Math.round((nowMs - then) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

/**
 * Copy text using the async clipboard when available, falling back to a
 * caller-supplied legacy copy (e.g. a hidden textarea + execCommand). Returns
 * true only when one path succeeded.
 */
export async function copyTextToClipboard(
  text: string,
  clipboard?: ClipboardLike | null,
  legacyCopy?: ((text: string) => boolean) | null
): Promise<boolean> {
  const value = String(text ?? '');
  if (!value) return false;
  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(value);
      return true;
    } catch (caught) { reportCaughtError('studio-observability-support', caught); /* fall through to the legacy path */ }
  }
  if (legacyCopy) {
    try {
      return legacyCopy(value) === true;
    } catch {
      return false;
    }
  }
  return false;
}
